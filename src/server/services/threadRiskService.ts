import type { ContentDecision, ThreadRisk } from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import {
  clamp,
  getHashEntity,
  listHashEntities,
  nowIso,
  saveHashEntity,
} from '../storage/redisRepository';

const statusFromScore = (riskScore: number): ThreadRisk['status'] => {
  if (riskScore >= 78) return 'under_attack';
  if (riskScore >= 46) return 'heated';
  return 'stable';
};

const suggestedAction = (thread: ThreadRisk) => {
  if (thread.status === 'under_attack') return 'Activate Emergency Shield';
  if (thread.duplicateClusterCount >= 2) return 'Review duplicate clusters';
  if (thread.toxicityCount >= 4) return 'Drop civility reminder';
  return 'No action';
};

export const updateThreadRisk = async (decision: ContentDecision) => {
  if (!decision.threadId) return undefined;

  const { subredditId } = getScope();
  const existing = await getHashEntity<ThreadRisk>(
    keys.threads(subredditId),
    decision.threadId
  );

  const nextToxicity = (existing?.toxicityCount ?? 0) + (decision.riskScore >= 65 ? 1 : 0);
  const nextDuplicates =
    (existing?.duplicateClusterCount ?? 0) + (decision.duplicateClusterId ? 1 : 0);
  const nextRisk = clamp(
    (existing?.riskScore ?? 18) * 0.72 +
      decision.riskScore * 0.22 +
      nextDuplicates * 5 +
      (decision.status === 'review' ? 3 : 0)
  );
  const trend = [...(existing?.trend ?? [18, 22, 24]), nextRisk].slice(-12);

  const next: ThreadRisk = {
    threadId: decision.threadId,
    title: decision.threadTitle ?? existing?.title ?? 'Active thread',
    status: statusFromScore(nextRisk),
    riskScore: nextRisk,
    toxicityCount: nextToxicity,
    duplicateClusterCount: nextDuplicates,
    riskyUsersActive:
      (existing?.riskyUsersActive ?? 0) + (decision.riskScore >= 75 ? 1 : 0),
    newUserSpike: existing?.newUserSpike ?? 0,
    trend,
    suggestedAction: 'No action',
    updatedAt: nowIso(),
  };
  next.suggestedAction = suggestedAction(next);

  await saveHashEntity(
    keys.threads(subredditId),
    keys.threadsIndex(subredditId),
    next.threadId,
    next,
    next.riskScore
  );
  return next;
};

export const listThreads = async (limit = 50) => {
  const { subredditId } = getScope();
  return listHashEntities<ThreadRisk>(
    keys.threads(subredditId),
    keys.threadsIndex(subredditId),
    limit
  );
};
