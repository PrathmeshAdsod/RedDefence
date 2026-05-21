import { context } from '@devvit/web/server';

export const getScope = () => {
  const subredditId = context.subredditId ?? 'local-subreddit';
  const subredditName = context.subredditName ?? 'current-subreddit';

  return { subredditId, subredditName };
};

export const keys = {
  policy: (subredditId: string) => `rd:${subredditId}:policy`,
  stats: (subredditId: string) => `rd:${subredditId}:stats`,
  emergency: (subredditId: string) => `rd:${subredditId}:emergency`,
  demo: (subredditId: string) => `rd:${subredditId}:demo`,
  warnings: (subredditId: string) => `rd:${subredditId}:warnings`,
  feedback: (subredditId: string) => `rd:${subredditId}:feedback`,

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
};
