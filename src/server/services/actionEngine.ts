import { reddit } from '@devvit/web/server';
import type { Actor, ContentDecision } from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import { jsonGet, jsonSet, nowIso } from '../storage/redisRepository';
import { writeAuditLog, addTimelineEvent } from './auditLogService';
import { getDecision, updateDecision } from './decisionService';
import { getPolicy } from './policyService';

const realThingId = (contentId?: string) => {
  return Boolean(contentId && /^t[13]_[a-z0-9]+$/i.test(contentId));
};

const asThingId = (contentId: string) => {
  return contentId as `t1_${string}` | `t3_${string}`;
};

const warningKey = (author: string, category: string) => {
  return `${author.toLowerCase()}:${category}`;
};

export const canWarnUser = async (decision: ContentDecision) => {
  const policy = await getPolicy();
  const warnings = await jsonGet<Record<string, string>>(
    keys.warnings(policy.subredditId),
    {}
  );
  const previous = warnings[warningKey(decision.author, decision.category)];
  if (!previous) return true;

  return Date.now() - new Date(previous).getTime() >
    policy.warningCooldownMinutes * 60_000
    ? true
    : false;
};

export const rememberWarning = async (decision: ContentDecision) => {
  const policy = await getPolicy();
  const warnings = await jsonGet<Record<string, string>>(
    keys.warnings(policy.subredditId),
    {}
  );
  warnings[warningKey(decision.author, decision.category)] = nowIso();
  await jsonSet(keys.warnings(policy.subredditId), warnings);
};

export const performAction = async (
  decisionId: string,
  requestedAction: 'remove' | 'warn' | 'mark_safe' | 'false_positive' | 'reply',
  actor: Actor = 'moderator',
  replyText?: string
) => {
  const decision = await getDecision(decisionId);
  if (!decision) {
    throw new Error('Decision not found');
  }

  let actionType: string = requestedAction;
  let status: ContentDecision['status'] = decision.status;
  let actionTaken = decision.actionTaken;
  const errors: string[] = [];

  if (requestedAction === 'remove') {
    actionTaken = 'removed';
    status = 'active';
    if (realThingId(decision.contentId)) {
      try {
        await reddit.remove(asThingId(decision.contentId), decision.category.includes('spam'));
      } catch (error) {
        errors.push(error instanceof Error ? error.message : 'Reddit remove failed');
      }
    }
  }

  if (requestedAction === 'warn') {
    const allowed = await canWarnUser(decision);
    if (!allowed) {
      actionType = 'warn_skipped_cooldown';
      actionTaken = 'warning_cooldown_skipped';
    } else {
      actionTaken = 'warned';
      status = 'active';
      await rememberWarning(decision);
      if (realThingId(decision.contentId)) {
        try {
          await reddit.submitComment({
            id: asThingId(decision.contentId),
            text:
              replyText ??
              'Please keep the discussion civil. Your recent comment was flagged because it may contain a personal attack. You are welcome to disagree strongly, but avoid insulting other users directly.',
          });
        } catch (error) {
          errors.push(error instanceof Error ? error.message : 'Reddit warning reply failed');
        }
      }
    }
  }

  if (requestedAction === 'reply') {
    actionTaken = 'answered';
    status = 'active';
    if (realThingId(decision.contentId) && replyText) {
      try {
          await reddit.submitComment({ id: asThingId(decision.contentId), text: replyText });
      } catch (error) {
        errors.push(error instanceof Error ? error.message : 'Reddit reply failed');
      }
    }
  }

  if (requestedAction === 'mark_safe') {
    actionTaken = 'marked_safe';
    status = 'ignored';
  }

  if (requestedAction === 'false_positive') {
    actionTaken = 'false_positive';
    status = 'rolled_back';
  }

  const next = await updateDecision({
    ...decision,
    actionTaken,
    status,
    evidence: errors.length
      ? [...decision.evidence, `Reddit API note: ${errors.join('; ')}`]
      : decision.evidence,
  });

  await writeAuditLog({
    actionType,
    actor,
    contentId: decision.contentId,
    author: decision.author,
    riskScore: decision.riskScore,
    confidence: decision.confidence,
    category: decision.category,
    matchedRule: decision.matchedRule,
    evidence: next.evidence,
    status: status === 'rolled_back' ? 'rolled_back' : 'active',
    source: decision.source,
  });

  return next;
};

export const rollbackDecision = async (
  decisionId: string,
  reason: string,
  actor: Actor = 'moderator'
) => {
  const decision = await getDecision(decisionId);
  if (!decision) throw new Error('Decision not found');

  const next = await updateDecision({
    ...decision,
    status: 'rolled_back',
    actionTaken: 'rolled_back',
  });

  if (realThingId(decision.contentId)) {
    try {
      await reddit.approve(asThingId(decision.contentId));
    } catch {
      // Rollback is still recorded; approving may fail without target permissions.
    }
  }

  await writeAuditLog({
    actionType: 'rollback',
    actor,
    contentId: decision.contentId,
    author: decision.author,
    riskScore: decision.riskScore,
    confidence: decision.confidence,
    category: decision.category,
    matchedRule: decision.matchedRule,
    evidence: decision.evidence,
    status: 'rolled_back',
    rollbackReason: reason,
    source: decision.source,
  });

  await addTimelineEvent({
    title: 'Rollback recorded',
    detail: `${decision.contentId} restored or marked as rolled back: ${reason}`,
    severity: 'success',
    source: 'system',
  });

  return next;
};

export const applyAutomaticAction = async (decision: ContentDecision) => {
  const policy = await getPolicy();
  const allowAutoRemove =
    (policy.mode === 'autopilot' || policy.mode === 'emergency') &&
    decision.riskScore >= policy.toxicityAutoRemoveThreshold &&
    decision.confidence >= 0.88;
  const allowWarn =
    (policy.mode === 'warn' || policy.mode === 'autopilot' || policy.mode === 'emergency') &&
    decision.riskScore >= policy.warningThreshold;

  if (allowAutoRemove) {
    return performAction(decision.id, 'remove', 'ai');
  }

  if (allowWarn && decision.riskScore < policy.toxicityAutoRemoveThreshold) {
    return performAction(decision.id, 'warn', 'ai');
  }

  await writeAuditLog({
    actionType: decision.actionTaken,
    actor: 'ai',
    contentId: decision.contentId,
    author: decision.author,
    riskScore: decision.riskScore,
    confidence: decision.confidence,
    category: decision.category,
    matchedRule: decision.matchedRule,
    evidence: decision.evidence,
    status: 'active',
    source: decision.source,
  });

  return decision;
};

export const activateShieldAudit = async () => {
  const { subredditName } = getScope();
  await addTimelineEvent({
    title: 'Emergency Shield activated',
    detail: `Strict temporary thresholds are active for r/${subredditName}. Every automated action still writes evidence and rollback state.`,
    severity: 'danger',
    source: 'system',
  });
};
