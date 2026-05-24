import type { NewContentInput } from '../../shared/types';
import { applyAutomaticAction } from './actionEngine';
import { addTimelineEvent, writeAuditLog } from './auditLogService';
import { saveDecision } from './decisionService';
import { maybeCreateRuleQuestion } from './ruleResponder';
import { evaluateContent } from './riskEngine';
import { updateThreadRisk } from './threadRiskService';
import { updateUserRisk } from './userRiskService';

export const processNewContent = async (input: NewContentInput) => {
  const { decision, aiProvider, aiError } = await evaluateContent(input);
  await saveDecision(decision);
  await updateUserRisk(decision);
  await updateThreadRisk(decision);
  const ruleQuestion = await maybeCreateRuleQuestion(input, decision);

  if (decision.riskScore >= 75 || decision.duplicateClusterId) {
    await addTimelineEvent({
      title:
        decision.riskScore >= 90
          ? 'High-risk content detected'
          : decision.duplicateClusterId
            ? 'Duplicate swarm signal detected'
            : 'Review-worthy content detected',
      detail: `${decision.author}: ${decision.category} at ${decision.riskScore}/100`,
      severity: decision.riskScore >= 90 ? 'danger' : 'warning',
      source: 'system',
    });
  }

  if (aiError) {
    await writeAuditLog({
      actionType: 'ai_fallback_used',
      actor: 'system',
      contentId: decision.contentId,
      author: decision.author,
      riskScore: decision.riskScore,
      confidence: decision.confidence,
      category: decision.category,
      matchedRule: decision.matchedRule,
      evidence: [`AI provider unavailable: ${aiError}`, ...decision.evidence],
      status: 'active',
      source: decision.source,
    });
  }

  const afterAction = await applyAutomaticAction(decision);

  console.log(
    'RedDefence processed content',
    JSON.stringify({
      contentId: afterAction.contentId,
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
