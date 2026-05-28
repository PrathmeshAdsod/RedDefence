import type { AiProvider, ContentDecision, NewContentInput } from '../../shared/types';
import { classifyWithAi } from './aiClassifier';
import { detectDuplicateSignal } from './duplicateDetector';
import { getPolicy } from './policyService';
import { excerpt, clamp, makeId, nowIso } from '../storage/redisRepository';

export const decideAction = (
  score: number,
  policyMode: string,
  recommendedAction: string
) => {
  if (recommendedAction === 'answer_rule_question') return 'answer_or_draft';
  if (policyMode === 'observe') return 'logged_only';
  if (policyMode === 'assist') return score >= 40 ? 'review_queue' : 'logged_only';
  const aiRecommendedRemoval =
    recommendedAction === 'remove' || recommendedAction === 'remove_and_warn';
  if (policyMode === 'autopilot' || policyMode === 'emergency') {
    if (aiRecommendedRemoval && score >= 95) return 'auto_remove_urgent_log';
    if (aiRecommendedRemoval && score >= 90) return 'auto_remove_and_warn';
  }
  if (policyMode === 'warn' && score >= 65) return 'warn';
  if (score >= 75) return 'review_with_draft_warning';
  if (score >= 65) return policyMode === 'warn' || policyMode === 'emergency' ? 'warn' : 'review_queue';
  if (score >= 40) return 'review_queue';
  return 'no_action';
};

export const evaluateContent = async (
  input: NewContentInput
): Promise<{
  decision: ContentDecision;
  aiProvider: AiProvider;
  aiError?: string;
}> => {
  const policy = await getPolicy();
  const duplicate = await detectDuplicateSignal(input);
  const ai = await classifyWithAi(input, policy);
  const aiUnavailable = ai.provider === 'ai_unavailable';

  const duplicateBoost = duplicate.score >= 70 ? 8 : duplicate.score >= 45 ? 4 : 0;
  const emergencyBoost = policy.mode === 'emergency' ? 6 : 0;
  const finalScore = aiUnavailable
    ? 0
    : clamp(ai.decision.risk_score + duplicateBoost + emergencyBoost);
  const actionTaken = aiUnavailable
    ? 'ai_unavailable_review'
    : decideAction(
        finalScore,
        policy.mode,
        ai.decision.recommended_action
      );
  const providerEvidence =
    aiUnavailable
      ? 'AI provider unavailable; strict guardrails blocked automated moderation'
      : `${ai.provider.toUpperCase()} moderation classifier scored this at ${ai.decision.risk_score}/100`;

  const decision: ContentDecision = {
    id: makeId('decision'),
    contentId: input.contentId,
    contentType: input.contentType,
    author: input.author,
    subredditId: input.subredditId,
    subredditName: input.subredditName,
    threadId: input.threadId,
    threadTitle: input.threadTitle,
    textHash: duplicate.textHash,
    excerpt: excerpt(input.text),
    riskScore: finalScore,
    confidence: ai.decision.confidence,
    category: ai.decision.category,
    matchedRule: ai.decision.matched_rule,
    evidence: Array.from(
      new Set([providerEvidence, ...ai.decision.evidence, ...duplicate.evidence].filter(Boolean))
    ).slice(0, 6),
    safeWarningReply: ai.decision.safe_warning_reply,
    recommendedAction: ai.decision.recommended_action,
    actionTaken,
    status:
      actionTaken === 'logged_only' || actionTaken === 'no_action'
        ? 'ignored'
        : 'review',
    permalink: input.permalink,
    createdAt: input.createdAt ?? nowIso(),
    duplicateClusterId: duplicate.cluster?.id,
    aiProvider: ai.provider,
    source: input.source ?? 'live',
  };

  return {
    decision,
    aiProvider: ai.provider,
    aiError: ai.error,
  };
};
