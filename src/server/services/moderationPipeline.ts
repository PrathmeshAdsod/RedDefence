import type { NewContentInput } from '../../shared/types';
import { applyAutomaticAction } from './actionEngine';
import { addTimelineEvent, writeAuditLog } from './auditLogService';
import { saveDecision } from './decisionService';
import { maybeCreateRuleQuestion } from './ruleResponder';
import { evaluateContent } from './riskEngine';
import { updateThreadRisk } from './threadRiskService';
import { updateUserRisk } from './userRiskService';
import { broadcastContentAnalyzed, broadcastBriefingUpdated } from './sseService';
import { invalidateBriefing } from './briefingService';
import { getScope, keys } from '../storage/keys';
import { markContentProcessed, isContentProcessed, incrementDailyCounter, nowIso, jsonSet } from '../storage/redisRepository';

export const processNewContent = async (input: NewContentInput) => {
  const { subredditId } = getScope();

  // ─── IDEMPOTENCY CHECK ───────────────────────────────────────────────────
  // Never process the same contentId twice — store once, serve forever
  const processedKey = keys.processedContent(subredditId);
  const alreadyProcessed = await isContentProcessed(processedKey, input.contentId);
  if (alreadyProcessed) {
    console.log(`RedDefence skipping already-processed content: ${input.contentId}`);
    return null;
  }
  // Mark as processed immediately (before heavy work) to prevent race conditions
  await markContentProcessed(processedKey, input.contentId);

  // ─── CONTENT EVALUATION ──────────────────────────────────────────────────
  const { decision, aiProvider, aiError } = await evaluateContent(input);
  await saveDecision(decision);
  await updateUserRisk(decision);
  await updateThreadRisk(decision);
  const ruleQuestion = await maybeCreateRuleQuestion(input, decision);

  // ─── DAILY STATS ─────────────────────────────────────────────────────────
  const today = new Date().toISOString().slice(0, 10);
  const dailyKey = keys.dailyStats(subredditId, today);
  const fieldName = input.contentType === 'post' ? 'postsAnalyzed' : 'commentsAnalyzed';
  await incrementDailyCounter(dailyKey, fieldName);

  // ─── LAST ACTIVITY TIMESTAMP ─────────────────────────────────────────────
  await jsonSet(keys.lastActivity(subredditId), nowIso());

  // ─── TIMELINE EVENTS ─────────────────────────────────────────────────────
  if (decision.riskScore >= 75 || decision.duplicateClusterId) {
    await addTimelineEvent({
      title:
        decision.riskScore >= 90
          ? `High-risk ${input.contentType} detected`
          : decision.duplicateClusterId
            ? 'Duplicate swarm signal detected'
            : `Review-worthy ${input.contentType} flagged`,
      detail: `u/${decision.author}: ${decision.category} at ${decision.riskScore}/100 — "${input.text.slice(0, 80)}..."`,
      severity: decision.riskScore >= 90 ? 'danger' : 'warning',
      source: 'system',
    });
  }

  // ─── AI ERROR AUDIT ───────────────────────────────────────────────────────
  if (aiError) {
    await writeAuditLog({
      actionType: aiProvider === 'ai_unavailable' ? 'ai_unavailable_no_auto_action' : 'ai_provider_recovered',
      actor: 'system',
      contentId: decision.contentId,
      author: decision.author,
      riskScore: decision.riskScore,
      confidence: decision.confidence,
      category: decision.category,
      matchedRule: decision.matchedRule,
      evidence: [`AI provider note: ${aiError}`, ...decision.evidence],
      status: 'active',
      source: decision.source,
    });
  }

  // ─── AUTOMATIC ACTIONS ───────────────────────────────────────────────────
  const afterAction = await applyAutomaticAction(decision);

  // Update daily auto-action counter if action was taken
  if (afterAction.actionTaken !== decision.actionTaken) {
    await incrementDailyCounter(dailyKey, 'autoActions');
  }

  // ─── SSE BROADCAST ───────────────────────────────────────────────────────
  broadcastContentAnalyzed(
    subredditId,
    afterAction.contentId,
    afterAction.contentType,
    afterAction.author,
    afterAction.riskScore,
    afterAction.category,
    afterAction.actionTaken,
    afterAction.threadId,
    afterAction.threadTitle
  );

  // ─── BRIEFING INVALIDATION ───────────────────────────────────────────────
  // If something significant happened, invalidate the briefing cache so the next
  // dashboard load gets fresh AI-generated insights
  if (decision.riskScore >= 65 || afterAction.actionTaken.includes('remove') || afterAction.actionTaken.includes('warn')) {
    await invalidateBriefing(subredditId);
    broadcastBriefingUpdated(subredditId);
  }

  console.log(
    'RedDefence processed content',
    JSON.stringify({
      contentId: afterAction.contentId,
      contentType: afterAction.contentType,
      author: afterAction.author,
      category: afterAction.category,
      riskScore: afterAction.riskScore,
      confidence: afterAction.confidence,
      actionTaken: afterAction.actionTaken,
      aiProvider,
      ruleQuestion: ruleQuestion?.status,
    })
  );

  return {
    decision: afterAction,
    aiProvider,
    ruleQuestion,
  };
};
