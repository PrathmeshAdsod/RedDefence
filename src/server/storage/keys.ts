import { context } from '@devvit/web/server';
import { AsyncLocalStorage } from 'node:async_hooks';

type Scope = {
  subredditId: string;
  subredditName: string;
};

const scopeStorage = new AsyncLocalStorage<Scope>();

export const getScope = () => {
  const override = scopeStorage.getStore();
  const subredditId = override?.subredditId ?? context.subredditId ?? 'local-subreddit';
  const subredditName =
    override?.subredditName ?? context.subredditName ?? 'current-subreddit';

  return { subredditId, subredditName };
};

export const runWithScope = <T>(scope: Scope, fn: () => Promise<T>) => {
  return scopeStorage.run(scope, fn);
};

export const keys = {
  policy: (subredditId: string) => `rd:${subredditId}:policy`,
  stats: (subredditId: string) => `rd:${subredditId}:stats`,
  emergency: (subredditId: string) => `rd:${subredditId}:emergency`,
  warnings: (subredditId: string) => `rd:${subredditId}:warnings`,
  feedback: (subredditId: string) => `rd:${subredditId}:feedback`,
  aiConfig: (subredditId: string) => `rd:${subredditId}:ai_config`,

  decisions: (subredditId: string) => `rd:${subredditId}:decisions`,
  decisionsIndex: (subredditId: string) => `rd:${subredditId}:decisions:index`,
  users: (subredditId: string) => `rd:${subredditId}:users`,
  usersIndex: (subredditId: string) => `rd:${subredditId}:users:index`,
  clusters: (subredditId: string) => `rd:${subredditId}:clusters`,
  clustersIndex: (subredditId: string) => `rd:${subredditId}:clusters:index`,
  threads: (subredditId: string) => `rd:${subredditId}:threads`,
  threadsIndex: (subredditId: string) => `rd:${subredditId}:threads:index`,
  audit: (subredditId: string) => `rd:${subredditId}:audit`,
  auditIndex: (subredditId: string) => `rd:${subredditId}:audit:index`,
  questions: (subredditId: string) => `rd:${subredditId}:rule_questions`,
  questionsIndex: (subredditId: string) => `rd:${subredditId}:rule_questions:index`,
  timeline: (subredditId: string) => `rd:${subredditId}:timeline`,
  timelineIndex: (subredditId: string) => `rd:${subredditId}:timeline:index`,
  briefings: (subredditId: string) => `rd:${subredditId}:briefings`,
  briefingsIndex: (subredditId: string) => `rd:${subredditId}:briefings:index`,
  duplicateHashes: (subredditId: string) => `rd:${subredditId}:duplicate_hashes`,

  // Idempotency: track which contentIds have been processed
  processedContent: (subredditId: string) => `rd:${subredditId}:processed_content`,
  // User cooldown: per-user temporary moderation boost
  userCooldowns: (subredditId: string) => `rd:${subredditId}:user_cooldowns`,
  // Daily stats counters
  dailyStats: (subredditId: string, dateStr: string) => `rd:${subredditId}:daily:${dateStr}`,
  // Last activity timestamps
  lastActivity: (subredditId: string) => `rd:${subredditId}:last_activity`,
};
