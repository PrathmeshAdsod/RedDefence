import type { AskRedDefenceResponse } from '../../shared/types';
import { getAuditLog } from './auditLogService';
import { getBriefing } from './briefingService';
import { listDuplicateClusters } from './duplicateDetector';
import { generateJsonWithAi } from './llmService';
import { listThreads } from './threadRiskService';
import { listRiskyUsers } from './userRiskService';

type AiAskAnswer = {
  answer?: string;
  citedSignals?: string[];
  recommendedAction?: string;
};

const validateAiAskAnswer = (value: unknown): AskRedDefenceResponse | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const candidate = value as AiAskAnswer;
  if (!candidate.answer || !Array.isArray(candidate.citedSignals)) return undefined;
  return {
    answer: String(candidate.answer).slice(0, 900),
    citedSignals: candidate.citedSignals.map(String).slice(0, 6),
    recommendedAction: candidate.recommendedAction
      ? String(candidate.recommendedAction).slice(0, 180)
      : undefined,
  };
};

export const answerAskRedDefence = async (
  question: string
): Promise<AskRedDefenceResponse> => {
  const normalized = question.toLowerCase();
  const [briefing, users, clusters, threads, audit] = await Promise.all([
    getBriefing(),
    listRiskyUsers(8),
    listDuplicateClusters(8),
    listThreads(8),
    getAuditLog(100),
  ]);

  const ai = await generateJsonWithAi<AiAskAnswer>({
    system:
      'You are Ask RedDefence, a concise moderator assistant. Answer only from the supplied subreddit moderation signals. Return JSON with answer, citedSignals, recommendedAction. Be specific, do not invent events, do not recommend permanent bans.',
    user: {
      question,
      briefing,
      topUsers: users.slice(0, 6),
      duplicateClusters: clusters.slice(0, 6),
      threads: threads.slice(0, 6),
      recentAudit: audit.slice(0, 12),
    },
  });
  const aiAnswer = validateAiAskAnswer(ai.value);
  if (aiAnswer) return aiAnswer;

  if (normalized.includes('threat') || normalized.includes('high')) {
    const topThread = threads[0];
    const topCluster = clusters[0];
    return {
      answer: `Threat is elevated because ${topThread ? `${topThread.title} is ${topThread.status.replace('_', ' ')} with risk ${topThread.riskScore}/100` : 'thread risk is rising'}, ${topCluster ? `cluster ${topCluster.id} has ${topCluster.size} similar comments` : 'duplicate pressure is present'}, and ${users.filter((user) => user.riskScore >= 70).length} high-risk users are active. Recommended action: ${briefing.recommendedAction}`,
      citedSignals: [
        topThread ? `Thread risk ${topThread.riskScore}` : 'No thread data',
        topCluster ? `Duplicate cluster ${topCluster.id}` : 'No cluster data',
        `${users.length} user profiles loaded`,
      ],
      recommendedAction: briefing.recommendedAction,
    };
  }

  if (normalized.includes('duplicate') || normalized.includes('swarm')) {
    const topCluster = clusters[0];
    return {
      answer: topCluster
        ? `Top duplicate swarm is ${topCluster.id}: ${topCluster.size} items from ${topCluster.users.length} users, sample "${topCluster.sampleText.slice(0, 120)}".`
        : 'No duplicate swarms are currently open.',
      citedSignals: clusters.map((cluster) => `${cluster.id}: ${cluster.size} items`).slice(0, 4),
      recommendedAction: topCluster && topCluster.riskScore >= 75 ? 'Review or remove the top swarm' : 'Monitor',
    };
  }

  if (normalized.includes('user') || normalized.includes('ignored warning')) {
    const topUser = users[0];
    return {
      answer: topUser
        ? `Top risky user is u/${topUser.username} with score ${topUser.riskScore}/100. Main reasons: ${topUser.topReasons.join('; ')}.`
        : 'No risky user profiles have enough evidence yet.',
      citedSignals: users.map((user) => `u/${user.username}: ${user.riskScore}`).slice(0, 5),
      recommendedAction: topUser?.recommendation,
    };
  }

  if (normalized.includes('last hour') || normalized.includes('happened')) {
    const recent = audit.slice(0, 5);
    return {
      answer: recent.length
        ? `Recent moderation activity: ${recent.map((entry) => `${entry.actionType} for ${entry.author ?? entry.contentId ?? 'content'}`).join('; ')}.`
        : 'No recent audit events were found.',
      citedSignals: recent.map((entry) => `${entry.actionType} ${entry.timestamp}`),
      recommendedAction: briefing.recommendedAction,
    };
  }

  return {
    answer: `${briefing.communityStatus} Today RedDefence analyzed ${briefing.commentsAnalyzed} items, sent ${briefing.warningsSent} warnings, tracked ${clusters.length} duplicate clusters, and estimates ${briefing.modHoursSaved} moderator-hours saved. Recommended action: ${briefing.recommendedAction}`,
    citedSignals: [
      `Briefing generated ${briefing.generatedAt}`,
      `${audit.length} audit entries sampled`,
      `${threads.length} active thread profiles`,
    ],
    recommendedAction: briefing.recommendedAction,
  };
};
