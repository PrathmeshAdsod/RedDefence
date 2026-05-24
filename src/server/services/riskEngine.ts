import type { ContentDecision, NewContentInput } from '../../shared/types';
import { classifyWithAi } from './aiClassifier';
import { detectDuplicateSignal } from './duplicateDetector';
import { getPolicy } from './policyService';
import { excerpt, clamp, makeId, nowIso } from '../storage/redisRepository';

export const decideAction = (
  score: number,
  policyMode: string,
  recommendedAction: string,
  duplicateScore: number
) => {
  if (policyMode === 'observe') return 'logged_only';
  if (policyMode === 'assist') return score >= 40 ? 'review_queue' : 'logged_only';
  if (score >= 95) return 'auto_remove_urgent_log';
  if (score >= 90) return 'auto_remove_and_warn';
  if (score >= 75) return 'review_with_draft_warning';
  if (score >= 65) return policyMode === 'warn' || policyMode === 'emergency' ? 'warn' : 'review_queue';
  if (duplicateScore >= 90 && (policyMode === 'autopilot' || policyMode === 'emergency')) {
    return 'auto_remove_duplicate';
  }
  if (recommendedAction === 'answer_rule_question') return 'answer_or_draft';
  if (score >= 40) return 'review_queue';
  return 'no_action';
};

export const evaluateContent = async (
  input: NewContentInput
): Promise<{
  decision: ContentDecision;
  aiProvider: 'openai' | 'groq' | 'fallback';
  aiError?: string;
}> => {
  const policy = await getPolicy();
  const duplicate = await detectDuplicateSignal(input);
  const ai = await classifyWithAi(input, policy);

  const duplicateBoost = duplicate.score >= 70 ? 8 : duplicate.score >= 45 ? 4 : 0;
  const emergencyBoost = policy.mode === 'emergency' ? 6 : 0;
  const finalScore = clamp(
    Math.max(ai.decision.risk_score, duplicate.score >= 45 ? duplicate.score : 0) +
      duplicateBoost +
      emergencyBoost
  );
  const actionTaken = decideAction(
    finalScore,
    policy.mode,
    ai.decision.recommended_action,
    duplicate.score
  );
  const providerEvidence =
    ai.provider === 'fallback'
      ? 'Fallback deterministic classifier used'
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
    confidence: Math.max(ai.decision.confidence, duplicate.score >= 70 ? 0.88 : 0),
    category:
      duplicate.score >= 80 && ai.decision.category === 'low_risk'
        ? 'duplicate_swarm'
        : ai.decision.category,
    matchedRule: ai.decision.matched_rule,
    evidence: Array.from(
      new Set([providerEvidence, ...ai.decision.evidence, ...duplicate.evidence].filter(Boolean))
    ).slice(0, 6),
    recommendedAction: ai.decision.recommended_action,
    actionTaken,
    status: actionTaken === 'logged_only' || actionTaken === 'no_action' ? 'ignored' : 'review',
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
