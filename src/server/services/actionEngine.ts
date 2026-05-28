import { reddit } from '@devvit/web/server';
import type { Actor, ContentDecision } from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import { jsonGet, jsonSet, nowIso } from '../storage/redisRepository';
import { writeAuditLog, addTimelineEvent } from './auditLogService';
import { getDecision, updateDecision } from './decisionService';
import { getPolicy } from './policyService';
import { recordUserAction } from './userRiskService';
import { broadcastActionTaken } from './sseService';

const AUTO_ACTIONS_ENABLED = false;
const LIVE_REDDIT_REMOVALS_ENABLED = false;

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

// Build the best possible warning reply — uses LLM-generated personalized reply if available
const buildWarningReply = (decision: ContentDecision): string => {
  // Use LLM-generated personalized reply if available
  if (decision.safeWarningReply && decision.safeWarningReply.trim().length > 20) {
    return decision.safeWarningReply;
  }

  // Fallback: construct a rule-specific, personalized warning
  const rule = decision.matchedRule ?? 'community civility rule';
  const category = decision.category.replace(/_/g, ' ');
  return `Hey u/${decision.author} — your recent ${decision.contentType} was flagged under the ${rule}. This looks like a potential ${category} issue (risk signal: ${decision.riskScore}/100). You're welcome to disagree with people or ideas, but please keep it civil. If you think this was a mistake, message the moderators and we'll review it. Thanks for being part of the community.`;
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
    if (!LIVE_REDDIT_REMOVALS_ENABLED) {
      actionType = 'live_removal_blocked_guardrail';
      actionTaken = 'live_removal_blocked_guardrail';
      status = 'review';
      errors.push(
        'Live Reddit removals are disabled by the RedDefence safety kill switch'
      );
    } else if (realThingId(decision.contentId)) {
      try {
        await reddit.remove(asThingId(decision.contentId), decision.category.includes('spam'));
        actionTaken = 'removed';
        status = 'active';
      } catch (error) {
        errors.push(error instanceof Error ? error.message : 'Reddit remove failed');
      }
    } else {
      errors.push('Content ID is not a live Reddit thing ID');
    }
    if (errors.length) {
      actionType = 'remove_failed';
      actionTaken = 'remove_failed';
      status = 'review';
    }
  }

  if (requestedAction === 'warn') {
    const allowed = await canWarnUser(decision);
    if (!allowed) {
      actionType = 'warn_skipped_cooldown';
      actionTaken = 'warning_cooldown_skipped';
    } else {
      if (realThingId(decision.contentId)) {
        try {
          const warningText = replyText ?? buildWarningReply(decision);
          await reddit.submitComment({
            id: asThingId(decision.contentId),
            text: warningText,
          });
          actionTaken = 'warned';
          status = 'active';
          await rememberWarning(decision);
        } catch (error) {
          errors.push(error instanceof Error ? error.message : 'Reddit warning reply failed');
        }
      } else {
        errors.push('Content ID is not a live Reddit thing ID');
      }
      if (errors.length) {
        actionType = 'warn_failed';
        actionTaken = 'warn_failed';
        status = 'review';
      }
    }
  }

  if (requestedAction === 'reply') {
    if (realThingId(decision.contentId) && replyText) {
      try {
        await reddit.submitComment({ id: asThingId(decision.contentId), text: replyText });
        actionTaken = 'answered';
        status = 'active';
      } catch (error) {
        errors.push(error instanceof Error ? error.message : 'Reddit reply failed');
      }
    } else {
      errors.push('Reply requires a live Reddit thing ID and reply text');
    }
    if (errors.length) {
      actionType = 'reply_failed';
      actionTaken = 'reply_failed';
      status = 'review';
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

  // Broadcast SSE event for real-time dashboard update
  const { subredditId } = getScope();
  broadcastActionTaken(subredditId, decision.contentId, actionTaken, decision.author);

  if (actionTaken === 'warned') {
    await recordUserAction(next, 'warn');
  }
  if (actionTaken === 'removed') {
    await recordUserAction(next, 'remove');
  }
  if (requestedAction === 'mark_safe' || requestedAction === 'false_positive') {
    await recordUserAction(next, requestedAction);
  }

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
  await recordUserAction(next, 'rollback');

  await addTimelineEvent({
    title: 'Rollback recorded',
    detail: `${decision.contentId} restored or marked as rolled back: ${reason}`,
    severity: 'success',
    source: 'system',
  });

  const { subredditId } = getScope();
  broadcastActionTaken(subredditId, decision.contentId, 'rolled_back', decision.author);

  return next;
};

export const applyAutomaticAction = async (decision: ContentDecision) => {
  if (!AUTO_ACTIONS_ENABLED) {
    await writeAuditLog({
      actionType: 'automatic_action_blocked_guardrail',
      actor: 'system',
      contentId: decision.contentId,
      author: decision.author,
      riskScore: decision.riskScore,
      confidence: decision.confidence,
      category: decision.category,
      matchedRule: decision.matchedRule,
      evidence: [
        'Automatic Reddit actions are disabled while AI provider domain access is unresolved',
        ...decision.evidence,
      ],
      status: 'active',
      source: decision.source,
    });
    return decision;
  }

  const policy = await getPolicy();
  const allowAutoRemove =
    (policy.mode === 'autopilot' || policy.mode === 'emergency') &&
    decision.category !== 'rule_question' &&
    decision.riskScore >= policy.toxicityAutoRemoveThreshold &&
    decision.confidence >= 0.92;  // High bar: only truly extreme content
  const allowAutoRemoveDuplicate =
    (policy.mode === 'autopilot' || policy.mode === 'emergency') &&
    Boolean(decision.duplicateClusterId) &&
    decision.riskScore >= policy.duplicateAutoRemoveThreshold &&
    decision.confidence >= 0.88;
  const allowWarn =
    (policy.mode === 'warn' || policy.mode === 'autopilot' || policy.mode === 'emergency') &&
    decision.category !== 'rule_question' &&
    decision.riskScore >= policy.warningThreshold &&
    decision.confidence >= 0.75;  // Warn needs solid confidence too

  if (allowAutoRemove || allowAutoRemoveDuplicate) {
    return performAction(decision.id, 'remove', 'ai');
  }

  if (allowWarn && !allowAutoRemove && !allowAutoRemoveDuplicate) {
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
