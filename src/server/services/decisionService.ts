import type { AiProvider, ContentDecision, ThreadQueueGroup } from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import {
  getHashEntity,
  listHashEntities,
  saveHashEntity,
} from '../storage/redisRepository';
import { listThreads } from './threadRiskService';

export const saveDecision = async (decision: ContentDecision) => {
  const { subredditId } = getScope();
  await saveHashEntity(
    keys.decisions(subredditId),
    keys.decisionsIndex(subredditId),
    decision.id,
    decision,
    Date.parse(decision.createdAt)
  );
  return decision;
};

export const getDecision = async (id: string) => {
  const { subredditId } = getScope();
  return getHashEntity<ContentDecision>(keys.decisions(subredditId), id);
};

export const listDecisions = async (limit = 80) => {
  const { subredditId } = getScope();
  return listHashEntities<ContentDecision>(
    keys.decisions(subredditId),
    keys.decisionsIndex(subredditId),
    limit
  );
};

const isReviewWorthy = (decision: ContentDecision) => {
  return (
    decision.status === 'review' ||
    decision.status === 'active' ||
    decision.riskScore >= 40 ||
    Boolean(decision.duplicateClusterId) ||
    decision.category === 'rule_question'
  );
};

export const listReviewDecisions = async (limit = 80) => {
  const decisions = await listDecisions(Math.max(limit * 4, 240));
  return decisions.filter(isReviewWorthy).slice(0, limit);
};

const groupProvider = (items: ContentDecision[]): AiProvider | 'mixed' => {
  const providers = Array.from(
    new Set(items.map((item) => item.aiProvider ?? 'fallback'))
  );
  return providers.length === 1 ? providers[0] ?? 'fallback' : 'mixed';
};

const topCategory = (items: ContentDecision[]) => {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (item.category === 'low_risk') continue;
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  }
  return (
    [...counts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ??
    'low_risk'
  );
};

export const listThreadQueue = async (limit = 30): Promise<ThreadQueueGroup[]> => {
  const [decisions, threads] = await Promise.all([listDecisions(500), listThreads(200)]);
  const threadMap = new Map(threads.map((thread) => [thread.threadId, thread]));
  const groups = new Map<string, ContentDecision[]>();

  for (const decision of decisions) {
    const threadId = decision.threadId ?? decision.contentId;
    groups.set(threadId, [...(groups.get(threadId) ?? []), decision]);
  }

  return [...groups.entries()]
    .map(([threadId, items]) => {
      const sorted = [...items].sort(
        (left, right) =>
          right.riskScore - left.riskScore ||
          new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
      );
      const latestAt = [...items].sort(
        (left, right) =>
          new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
      )[0]?.createdAt;
      const thread = threadMap.get(threadId);
      const reviewItems = items.filter(isReviewWorthy);
      const highRiskItems = items.filter((item) => item.riskScore >= 75).length;
      const duplicateClusters = new Set(
        items.map((item) => item.duplicateClusterId).filter(Boolean)
      ).size;

      return {
        threadId,
        title: thread?.title ?? sorted[0]?.threadTitle ?? 'Untitled thread',
        status:
          thread?.status ??
          (highRiskItems >= 2 ? 'under_attack' : highRiskItems >= 1 ? 'heated' : 'stable'),
        riskScore: Math.max(thread?.riskScore ?? 0, sorted[0]?.riskScore ?? 0),
        topCategory: topCategory(items),
        suggestedAction:
          thread?.suggestedAction ??
          (highRiskItems >= 2
            ? 'Review thread and consider Emergency Shield'
            : reviewItems.length
              ? 'Review flagged items'
              : 'No action needed'),
        totalItems: items.length,
        reviewItems: reviewItems.length,
        safeItems: items.filter((item) => item.status === 'ignored' && item.riskScore < 40)
          .length,
        highRiskItems,
        ruleQuestions: items.filter((item) => item.category === 'rule_question').length,
        duplicateClusters,
        latestAt: latestAt ?? sorted[0]?.createdAt ?? new Date().toISOString(),
        aiProvider: groupProvider(items),
        topDecisions: sorted.filter(isReviewWorthy).slice(0, 5),
      } satisfies ThreadQueueGroup;
    })
    .sort(
      (left, right) =>
        right.riskScore - left.riskScore ||
        right.reviewItems - left.reviewItems ||
        new Date(right.latestAt).getTime() - new Date(left.latestAt).getTime()
    )
    .slice(0, limit);
};

export const updateDecision = async (decision: ContentDecision) => {
  const { subredditId } = getScope();
  await saveHashEntity(
    keys.decisions(subredditId),
    keys.decisionsIndex(subredditId),
    decision.id,
    decision,
    Date.parse(decision.createdAt)
  );
  return decision;
};
