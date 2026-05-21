import { createHash } from 'node:crypto';
import { redis } from '@devvit/web/server';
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
      const next: DuplicateCluster = {
        ...cluster,
        size: cluster.contentIds.includes(input.contentId)
          ? cluster.size
          : cluster.size + 1,
        users: Array.from(new Set([...cluster.users, input.author])).slice(0, 50),
        contentIds: Array.from(new Set([...cluster.contentIds, input.contentId])).slice(0, 100),
        riskScore: clamp(cluster.riskScore + (cluster.size > 5 ? 3 : 7)),
        status: cluster.status === 'ignored' ? 'reviewed' : cluster.status,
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
    40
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
    const next: DuplicateCluster = {
      ...nearMatch,
      size: nearMatch.contentIds.includes(input.contentId)
        ? nearMatch.size
        : nearMatch.size + 1,
      users: Array.from(new Set([...nearMatch.users, input.author])).slice(0, 50),
      contentIds: Array.from(new Set([...nearMatch.contentIds, input.contentId])).slice(0, 100),
      riskScore: clamp(nearMatch.riskScore + 5),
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
  const shouldCreateCluster = repeatedPhrase || suspiciousRepeatedLink;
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
        riskScore: suspiciousRepeatedLink ? 64 : 48,
        status: 'open',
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
    cluster,
    score: cluster?.riskScore ?? 0,
    evidence: cluster
      ? ['Repeated phrase or link pattern detected']
      : ['No duplicate swarm signal found'],
  };
};

export const listDuplicateClusters = async (limit = 60) => {
  const { subredditId } = getScope();
  return listHashEntities<DuplicateCluster>(
    keys.clusters(subredditId),
    keys.clustersIndex(subredditId),
    limit
  );
};
