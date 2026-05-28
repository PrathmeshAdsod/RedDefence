import { createHash } from 'node:crypto';
import { reddit, redis } from '@devvit/web/server';
import type { DuplicateCluster, NewContentInput } from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import {
  clamp,
  getHashEntity,
  listHashEntities,
  makeId,
  nowIso,
  saveHashEntity,
} from '../storage/redisRepository';
import { addTimelineEvent, writeAuditLog } from './auditLogService';

export const normalizeText = (text: string) => {
  return text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' link ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

export const hashText = (text: string) => {
  return createHash('sha256').update(text).digest('hex').slice(0, 24);
};

export const extractLinks = (text: string) => {
  return Array.from(text.match(/https?:\/\/[^\s)]+/gi) ?? []);
};

const realThingId = (contentId?: string) => {
  return Boolean(contentId && /^t[13]_[a-z0-9]+$/i.test(contentId));
};

const LIVE_REDDIT_REMOVALS_ENABLED = false;

const asThingId = (contentId: string) => {
  return contentId as `t1_${string}` | `t3_${string}`;
};

const jaccard = (a: string, b: string) => {
  const left = new Set(a.split(/\s+/).filter(Boolean));
  const right = new Set(b.split(/\s+/).filter(Boolean));
  const union = new Set([...left, ...right]);
  if (union.size === 0) return 0;
  const intersection = [...left].filter((token) => right.has(token)).length;
  return intersection / union.size;
};

export type DuplicateSignal = {
  textHash: string;
  normalizedText: string;
  cluster?: DuplicateCluster;
  score: number;
  evidence: string[];
};

export const detectDuplicateSignal = async (
  input: NewContentInput
): Promise<DuplicateSignal> => {
  const { subredditId } = getScope();
  const normalizedText = normalizeText(input.text);
  const textHash = hashText(normalizedText);
  const hashMapKey = keys.duplicateHashes(subredditId);
  const existingClusterId = await redis.hGetAll(hashMapKey).then((all) => all[textHash]);
  const links = extractLinks(input.text);

  if (existingClusterId) {
    const cluster = await getHashEntity<DuplicateCluster>(
      keys.clusters(subredditId),
      existingClusterId
    );
    if (cluster) {
      const nextSize = cluster.contentIds.includes(input.contentId)
        ? cluster.size
        : cluster.size + 1;
      const next: DuplicateCluster = {
        ...cluster,
        size: nextSize,
        users: Array.from(new Set([...cluster.users, input.author])).slice(0, 50),
        contentIds: Array.from(new Set([...cluster.contentIds, input.contentId])).slice(0, 100),
        riskScore: clamp(
          Math.max(
            cluster.riskScore,
            links.length > 0 ? 68 : 58,
            nextSize >= 3 ? 76 : 0,
            nextSize >= 5 ? 88 : 0
          ) + (nextSize > 5 ? 3 : 0)
        ),
        status: nextSize >= 2 ? 'open' : cluster.status,
        updatedAt: nowIso(),
      };
      await saveHashEntity(
        keys.clusters(subredditId),
        keys.clustersIndex(subredditId),
        next.id,
        next,
        next.riskScore
      );
      return {
        textHash,
        normalizedText,
        cluster: next,
        score: next.riskScore,
        evidence: [
          `Exact normalized duplicate cluster ${next.id} reached ${next.size} items`,
          `${next.users.length} users involved`,
        ],
      };
    }
  }

  const recentClusters = await listHashEntities<DuplicateCluster>(
    keys.clusters(subredditId),
    keys.clustersIndex(subredditId),
    120
  );
  const nearMatch = recentClusters.find((cluster) => {
    const similarity = jaccard(cluster.normalizedText, normalizedText);
    const sharesLink =
      links.length > 0 &&
      extractLinks(cluster.sampleText).some((link) => links.includes(link));
    return similarity >= 0.82 || sharesLink;
  });

  if (nearMatch) {
    const similarity = jaccard(nearMatch.normalizedText, normalizedText);
    const sharesLink =
      links.length > 0 &&
      extractLinks(nearMatch.sampleText).some((link) => links.includes(link));
    const nextSize = nearMatch.contentIds.includes(input.contentId)
      ? nearMatch.size
      : nearMatch.size + 1;
    const next: DuplicateCluster = {
      ...nearMatch,
      size: nextSize,
      users: Array.from(new Set([...nearMatch.users, input.author])).slice(0, 50),
      contentIds: Array.from(new Set([...nearMatch.contentIds, input.contentId])).slice(0, 100),
      riskScore: clamp(
        Math.max(
          nearMatch.riskScore,
          sharesLink ? 70 : 54,
          nextSize >= 3 ? 74 : 0,
          nextSize >= 5 ? 86 : 0
        )
      ),
      status: nextSize >= 2 ? 'open' : nearMatch.status,
      updatedAt: nowIso(),
    };
    await saveHashEntity(
      keys.clusters(subredditId),
      keys.clustersIndex(subredditId),
      next.id,
      next,
      next.riskScore
    );
    await redis.hSet(hashMapKey, { [textHash]: next.id });
    return {
      textHash,
      normalizedText,
      cluster: next,
      score: next.riskScore,
      evidence: [
        `Near-duplicate match with cluster ${next.id}`,
        `Token similarity ${Math.round(similarity * 100)}%`,
      ],
    };
  }

  const repeatedPhrase = /\b(\w+\s+\w+\s+\w+)\b(?:.*\b\1\b){1,}/i.test(normalizedText);
  const suspiciousRepeatedLink = links.length >= 2 && new Set(links).size < links.length;
  const shouldCreateCluster = normalizedText.length >= 18;
  const clusterId = makeId('cluster');
  const cluster: DuplicateCluster | undefined = shouldCreateCluster
    ? {
        id: clusterId,
        normalizedText,
        sampleText: input.text.slice(0, 260),
        size: 1,
        users: [input.author],
        contentIds: [input.contentId],
        threadId: input.threadId,
        threadTitle: input.threadTitle,
        riskScore: suspiciousRepeatedLink ? 64 : repeatedPhrase ? 48 : 0,
        status: suspiciousRepeatedLink || repeatedPhrase ? 'open' : 'ignored',
        createdAt: nowIso(),
        updatedAt: nowIso(),
      }
    : undefined;

  if (cluster) {
    await saveHashEntity(
      keys.clusters(subredditId),
      keys.clustersIndex(subredditId),
      cluster.id,
      cluster,
      cluster.riskScore
    );
    await redis.hSet(hashMapKey, { [textHash]: cluster.id });
  }

  return {
    textHash,
    normalizedText,
    cluster: cluster && cluster.status !== 'ignored' ? cluster : undefined,
    score: cluster && cluster.status !== 'ignored' ? cluster.riskScore : 0,
    evidence: cluster && cluster.status !== 'ignored'
      ? ['Repeated phrase or link pattern detected']
      : ['No duplicate swarm signal found'],
  };
};

export const listDuplicateClusters = async (limit = 60) => {
  const { subredditId } = getScope();
  const clusters = await listHashEntities<DuplicateCluster>(
    keys.clusters(subredditId),
    keys.clustersIndex(subredditId),
    Math.max(limit * 3, 120)
  );
  return clusters
    .filter((cluster) => cluster.size >= 2 || cluster.riskScore >= 60)
    .slice(0, limit);
};

export const getDuplicateCluster = async (id: string) => {
  const { subredditId } = getScope();
  return getHashEntity<DuplicateCluster>(keys.clusters(subredditId), id);
};

const saveDuplicateCluster = async (cluster: DuplicateCluster) => {
  const { subredditId } = getScope();
  await saveHashEntity(
    keys.clusters(subredditId),
    keys.clustersIndex(subredditId),
    cluster.id,
    cluster,
    cluster.riskScore
  );
  return cluster;
};

export const reviewDuplicateCluster = async (id: string) => {
  const cluster = await getDuplicateCluster(id);
  if (!cluster) throw new Error('Duplicate cluster not found');

  const next = await saveDuplicateCluster({
    ...cluster,
    status: 'reviewed',
    updatedAt: nowIso(),
  });

  await writeAuditLog({
    actionType: 'duplicate_cluster_reviewed',
    actor: 'moderator',
    contentId: cluster.id,
    riskScore: cluster.riskScore,
    confidence: 0.86,
    category: 'duplicate_swarm',
    matchedRule: 'Rule 4: No Spam or Duplicate Posts',
    evidence: [
      `${cluster.size} similar items`,
      `${cluster.users.length} users involved`,
      `Sample: ${cluster.sampleText.slice(0, 140)}`,
    ],
    status: 'active',
    source: 'live',
  });

  return next;
};

export const removeDuplicateCluster = async (id: string) => {
  const cluster = await getDuplicateCluster(id);
  if (!cluster) throw new Error('Duplicate cluster not found');

  const errors: string[] = [];
  for (const contentId of cluster.contentIds) {
    if (!realThingId(contentId)) continue;
    if (!LIVE_REDDIT_REMOVALS_ENABLED) {
      errors.push(`${contentId}: live Reddit removal blocked by safety kill switch`);
      continue;
    }
    try {
      await reddit.remove(asThingId(contentId), true);
    } catch (error) {
      errors.push(`${contentId}: ${error instanceof Error ? error.message : 'remove failed'}`);
    }
  }

  const next = await saveDuplicateCluster({
    ...cluster,
    status: errors.length === cluster.contentIds.length ? 'reviewed' : 'removed',
    updatedAt: nowIso(),
  });

  await writeAuditLog({
    actionType: errors.length ? 'duplicate_cluster_remove_partial' : 'duplicate_cluster_removed',
    actor: 'moderator',
    contentId: cluster.id,
    riskScore: cluster.riskScore,
    confidence: 0.9,
    category: 'duplicate_swarm',
    matchedRule: 'Rule 4: No Spam or Duplicate Posts',
    evidence: [
      `${cluster.size} similar items`,
      `${cluster.users.length} users involved`,
      `Sample: ${cluster.sampleText.slice(0, 140)}`,
      ...errors.slice(0, 3),
    ],
    status: 'active',
    source: 'live',
  });
  await addTimelineEvent({
    title: errors.length ? 'Duplicate cluster reviewed' : 'Duplicate cluster removed',
    detail: `${cluster.id}: ${cluster.size} repeated items from ${cluster.users.length} users`,
    severity: errors.length ? 'warning' : 'success',
    source: 'system',
  });

  return next;
};
