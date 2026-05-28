import type { Briefing, DashboardStats, ThreatLevel } from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import { jsonGet, jsonSet, jsonDel, nowIso, getDailyStats } from '../storage/redisRepository';
import { getAuditLog } from './auditLogService';
import { listDecisions } from './decisionService';
import { listDuplicateClusters } from './duplicateDetector';
import { listRuleQuestions } from './ruleResponder';
import { listThreads } from './threadRiskService';
import { listRiskyUsers } from './userRiskService';
import { getAiConfig } from './aiConfig';
import { generateJsonWithAi } from './llmService';
import { getEmergencyShield, getPolicy } from './policyService';

const BRIEFING_TTL_MS = 5 * 60 * 1000; // 5 minutes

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
  const { subredditName, subredditId } = getScope();
  const maxThreadRisk = Math.max(0, ...threads.map((thread) => thread.riskScore));
  const criticalUsers = users.filter((user) => user.riskLevel === 'critical').length;
  const openClusters = clusters.filter((cluster) => cluster.status === 'open').length;

  // Daily stats
  const today = new Date().toISOString().slice(0, 10);
  const dailyStats = await getDailyStats(keys.dailyStats(subredditId, today));
  const analyzedToday = (dailyStats['commentsAnalyzed'] ?? 0) + (dailyStats['postsAnalyzed'] ?? 0);
  const autoActionsToday = dailyStats['autoActions'] ?? 0;

  // Last activity
  const lastAnalyzedAt = await jsonGet<string | undefined>(keys.lastActivity(subredditId), undefined);

  return {
    subredditName,
    threatLevel: threatFromSignals(maxThreadRisk, criticalUsers, openClusters),
    commentsAnalyzed: decisions.filter(d => d.contentType === 'comment').length,
    postsAnalyzed: decisions.filter(d => d.contentType === 'post').length,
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
    aiStatus:
      aiConfig.provider === 'gemini' && aiConfig.geminiKey
        ? 'gemini'
        : aiConfig.provider === 'groq' && aiConfig.groqKey
        ? 'groq'
        : aiConfig.provider === 'openai' && aiConfig.openAiKey
          ? 'openai'
          : aiConfig.geminiKey
            ? 'gemini'
            : aiConfig.openAiKey
              ? 'openai'
              : aiConfig.groqKey
                ? 'groq'
                : 'unavailable',
    emergencyShield,
    lastAnalyzedAt,
    analyzedToday,
    autoActionsToday,
  };
};

export const invalidateBriefing = async (subredditId: string): Promise<void> => {
  // Clear the briefing cache — next request will rebuild from fresh signals
  await jsonDel(keys.briefings(subredditId));
};

export const buildBriefing = async (): Promise<Briefing> => {
  const stats = await buildDashboardStats();
  const clusters = await listDuplicateClusters(20);
  const threads = await listThreads(20);
  const questions = await listRuleQuestions(80);
  const hotThread = threads[0];
  const topCluster = clusters[0];
  const { subredditId, subredditName } = getScope();

  const briefing: Briefing = {
    communityStatus:
      stats.threatLevel === 'under_attack'
        ? `r/${subredditName} is under coordinated attack — automated defence is active.`
        : stats.threatLevel === 'heated'
          ? `r/${subredditName} is heated with elevated activity. Monitoring closely.`
          : `r/${subredditName} is stable with normal moderation load.`,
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

  // Enhance with LLM-generated insights using real signals
  const ai = await generateJsonWithAi<{
    communityStatus?: string;
    topIssue?: string;
    recommendedAction?: string;
  }>({
    system:
      `You write concise, insightful daily moderation briefings for r/${subredditName} based on real signal data.
Return JSON with: communityStatus, topIssue, recommendedAction.
Rules:
- Use ONLY supplied data. Never invent counts or events.
- Each field under 160 characters.
- Be specific: mention thread names, user counts, cluster sizes where available.
- Do NOT recommend permanent bans.
- Write as a senior mod advisor speaking to the mod team.`,
    user: {
      subredditName,
      stats,
      topThreads: threads.slice(0, 5),
      topDuplicateClusters: clusters.slice(0, 5),
      ruleQuestionCounts: {
        total: questions.length,
        answered: questions.filter((question) => question.status === 'answered').length,
        drafted: questions.filter((question) => question.status === 'drafted').length,
      },
      baselineBriefing: briefing,
    },
    maxTokens: 400,
  });

  if (ai.value?.communityStatus) {
    briefing.communityStatus = String(ai.value.communityStatus).slice(0, 200);
  }
  if (ai.value?.topIssue) {
    briefing.topIssue = String(ai.value.topIssue).slice(0, 200);
  }
  if (ai.value?.recommendedAction) {
    briefing.recommendedAction = String(ai.value.recommendedAction).slice(0, 200);
  }

  // Store with timestamp for staleness check
  await jsonSet(keys.briefings(subredditId), { ...briefing, _cachedAt: nowIso() });
  return briefing;
};

export const getBriefing = async (): Promise<Briefing> => {
  const { subredditId } = getScope();
  const stored = await jsonGet<(Briefing & { _cachedAt?: string }) | undefined>(
    keys.briefings(subredditId),
    undefined
  );

  // Return cached briefing if it exists and is fresh (< 5 minutes old)
  if (stored?._cachedAt) {
    const ageMs = Date.now() - new Date(stored._cachedAt).getTime();
    if (ageMs < BRIEFING_TTL_MS) {
      const { _cachedAt: _, ...briefing } = stored;
      return briefing as Briefing;
    }
  }

  // Rebuild fresh briefing
  return buildBriefing();
};
