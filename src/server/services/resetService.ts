import { getScope, keys } from '../storage/keys';
import { clearKeys, nowIso } from '../storage/redisRepository';
import { addTimelineEvent } from './auditLogService';

/**
 * Wipes ALL moderation data for the current subreddit from Redis.
 * Preserves: AI config and policy (so the mod doesn't need to re-enter their key).
 * Clears: decisions, users, threads, clusters, audit log, timeline, rule questions,
 *          briefing cache, duplicate hashes, processed content set, warnings, daily stats.
 */
export const resetSubredditData = async (options?: { actorLabel?: string }) => {
  const { subredditId, subredditName } = getScope();
  const actorLabel = options?.actorLabel ?? 'moderator';

  // Get today's date key to also clear today's stats
  const today = new Date().toISOString().slice(0, 10);

  const keysToDelete = [
    // Moderation decisions and index
    keys.decisions(subredditId),
    keys.decisionsIndex(subredditId),

    // User risk profiles and index
    keys.users(subredditId),
    keys.usersIndex(subredditId),

    // Threads and index
    keys.threads(subredditId),
    keys.threadsIndex(subredditId),

    // Duplicate clusters and index
    keys.clusters(subredditId),
    keys.clustersIndex(subredditId),

    // Audit log and index
    keys.audit(subredditId),
    keys.auditIndex(subredditId),

    // Rule questions and index
    keys.questions(subredditId),
    keys.questionsIndex(subredditId),

    // Incident timeline and index
    keys.timeline(subredditId),
    keys.timelineIndex(subredditId),

    // Briefing cache
    keys.briefings(subredditId),

    // Duplicate text hashes (fingerprints)
    keys.duplicateHashes(subredditId),

    // Processed content idempotency set
    keys.processedContent(subredditId),

    // Per-user warning cooldown state
    keys.warnings(subredditId),

    // Daily stats for today (and a few previous days just in case)
    keys.dailyStats(subredditId, today),
    keys.dailyStats(subredditId, getPreviousDate(1)),
    keys.dailyStats(subredditId, getPreviousDate(2)),

    // Last activity timestamp
    keys.lastActivity(subredditId),

    // Emergency shield state (reset to inactive)
    keys.emergency(subredditId),
  ];

  await clearKeys(...keysToDelete);

  // Add a fresh timeline event to signal the reset
  await addTimelineEvent({
    title: `Data reset by ${actorLabel}`,
    detail: `All moderation data for r/${subredditName} cleared. Ready for fresh start.`,
    severity: 'success',
    source: 'system',
  });

  return {
    ok: true,
    clearedAt: nowIso(),
    subredditName,
    message: `All moderation data cleared for r/${subredditName}. AI config and policy settings preserved.`,
  };
};

const getPreviousDate = (daysBack: number) => {
  const d = new Date();
  d.setDate(d.getDate() - daysBack);
  return d.toISOString().slice(0, 10);
};
