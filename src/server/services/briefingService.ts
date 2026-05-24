import type { Briefing, DashboardStats, ThreatLevel } from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import { jsonGet, jsonSet, nowIso } from '../storage/redisRepository';
import { getAuditLog } from './auditLogService';
import { listDecisions } from './decisionService';
import { listDuplicateClusters } from './duplicateDetector';
import { listRuleQuestions } from './ruleResponder';
import { listThreads } from './threadRiskService';
import { listRiskyUsers } from './userRiskService';
import { getAiConfig } from './aiConfig';
import { generateJsonWithAi } from './llmService';
import { getEmergencyShield, getPolicy } from './policyService';

const threatFromSignals = (
  maxThreadRisk: number,
  criticalUsers: number,
  duplicateSwarms: number
): ThreatLevel => {
  if (maxThreadRisk >= 78 || criticalUsers >= 4 || duplicateSwarms >= 6) return 'under_attack';
  if (maxThreadRisk >= 46 || criticalUsers >= 1 || duplicateSwarms >= 2) return 'heated';
  return 'stable';
};

export const buildDashboardStats = async (): Promise<DashboardStats> => {
  const policy = await getPolicy();
  const decisions = await listDecisions(300);
  const users = await listRiskyUsers(100);
  const clusters = await listDuplicateClusters(100);
  const audit = await getAuditLog(300);
  const threads = await listThreads(100);
  const emergencyShield = await getEmergencyShield();
  const aiConfig = await getAiConfig();
  const { subredditName } = getScope();
  const maxThreadRisk = Math.max(0, ...threads.map((thread) => thread.riskScore));
  const criticalUsers = users.filter((user) => user.riskLevel === 'critical').length;
  const openClusters = clusters.filter((cluster) => cluster.status === 'open').length;

  return {
    subredditName,
    threatLevel: threatFromSignals(maxThreadRisk, criticalUsers, openClusters),
    commentsAnalyzed: decisions.length,
    riskyUsers: users.filter((user) => user.riskScore >= 40).length,
    duplicateSwarms: openClusters,
    autoActions: audit.filter((entry) => entry.actor === 'ai' && entry.status === 'active').length,
    modTimeSavedHours: Number(
      (
        audit.filter((entry) => entry.actionType.includes('remove')).length * 0.055 +
        audit.filter((entry) => entry.actionType.includes('warn')).length * 0.035 +
        clusters.length * 0.18 +
        decisions.filter((decision) => decision.status === 'review').length * 0.015
      ).toFixed(1)
    ),
    currentMode: policy.mode,
    aiStatus: aiConfig.groqKey ? 'groq' : aiConfig.openAiKey ? 'ready' : 'fallback',
    emergencyShield,
  };
};

export const buildBriefing = async (): Promise<Briefing> => {
  const stats = await buildDashboardStats();
  const clusters = await listDuplicateClusters(20);
  const threads = await listThreads(20);
  const questions = await listRuleQuestions(80);
  const hotThread = threads[0];
  const topCluster = clusters[0];
  const { subredditId } = getScope();

  const briefing: Briefing = {
    communityStatus:
      stats.threatLevel === 'under_attack'
        ? 'Under attack but contained by reversible automation.'
        : stats.threatLevel === 'heated'
          ? 'Heated but controlled.'
          : 'Stable with normal moderation load.',
    commentsAnalyzed: stats.commentsAnalyzed,
    highConfidenceRemoved: stats.autoActions,
    warningsSent: (await getAuditLog(200)).filter((entry) => entry.actionType.includes('warn')).length,
    duplicateClustersBlocked: clusters.filter((cluster) => cluster.status === 'removed').length,
    ruleQuestionsAnswered: questions.filter((question) => question.status === 'answered').length,
    modHoursSaved: stats.modTimeSavedHours,
    topIssue:
      topCluster && topCluster.riskScore >= 70
        ? `Duplicate swarm: "${topCluster.sampleText.slice(0, 80)}"`
        : hotThread
          ? `${hotThread.title} is ${hotThread.status.replace('_', ' ')}`
          : 'No major issue detected',
    recommendedAction:
      stats.threatLevel === 'under_attack'
        ? 'Keep Emergency Shield active and review the top duplicate cluster.'
        : stats.threatLevel === 'heated'
          ? 'Drop a civility reminder and review high-risk users.'
          : 'Stay in Assist Mode and keep audit review light.',
    generatedAt: nowIso(),
    source: 'live',
  };

  const ai = await generateJsonWithAi<{
    communityStatus?: string;
    topIssue?: string;
    recommendedAction?: string;
  }>({
    system:
      'You write concise daily moderation briefings from structured signals. Return JSON with communityStatus, topIssue, recommendedAction. Use only supplied data, do not invent counts, keep each field under 160 characters, do not recommend permanent bans.',
    user: {
      stats,
      topThreads: threads.slice(0, 5),
      topDuplicateClusters: clusters.slice(0, 5),
      ruleQuestionCounts: {
        total: questions.length,
        answered: questions.filter((question) => question.status === 'answered').length,
        drafted: questions.filter((question) => question.status === 'drafted').length,
      },
      deterministicBriefing: briefing,
    },
    maxTokens: 360,
  });

  if (ai.value?.communityStatus) {
    briefing.communityStatus = String(ai.value.communityStatus).slice(0, 180);
  }
  if (ai.value?.topIssue) {
    briefing.topIssue = String(ai.value.topIssue).slice(0, 180);
  }
  if (ai.value?.recommendedAction) {
    briefing.recommendedAction = String(ai.value.recommendedAction).slice(0, 180);
  }

  await jsonSet(keys.briefings(subredditId), briefing);
  return briefing;
};

export const getBriefing = async () => {
  const { subredditId } = getScope();
  const existing = await jsonGet<Briefing | undefined>(
    keys.briefings(subredditId),
    undefined
  );
  return existing ?? buildBriefing();
};
