import type { SseEvent, SseEventType, ContentType } from '../../shared/types';
import { nowIso } from '../storage/redisRepository';

// In-memory SSE subscriber registry
// Maps subredditId -> Set of response writers (SSE connections)
type SseWriter = {
  write: (data: string) => void;
  close: () => void;
};

const subscribers = new Map<string, Set<SseWriter>>();

export const registerSseSubscriber = (subredditId: string, writer: SseWriter): () => void => {
  if (!subscribers.has(subredditId)) {
    subscribers.set(subredditId, new Set());
  }
  subscribers.get(subredditId)!.add(writer);

  // Return cleanup function
  return () => {
    const set = subscribers.get(subredditId);
    if (set) {
      set.delete(writer);
      if (set.size === 0) {
        subscribers.delete(subredditId);
      }
    }
  };
};

const broadcastToSubreddit = (subredditId: string, payload: string) => {
  const set = subscribers.get(subredditId);
  if (!set || set.size === 0) return;

  const dead: SseWriter[] = [];
  for (const writer of set) {
    try {
      writer.write(payload);
    } catch {
      dead.push(writer);
    }
  }
  for (const writer of dead) {
    set.delete(writer);
  }
};

export const broadcastSseEvent = (
  subredditId: string,
  type: SseEventType,
  data: SseEvent['data']
): void => {
  const event: SseEvent = {
    type,
    subredditId,
    data,
    timestamp: nowIso(),
  };
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  broadcastToSubreddit(subredditId, payload);
};

export const broadcastContentAnalyzed = (
  subredditId: string,
  contentId: string,
  contentType: ContentType,
  author: string,
  riskScore: number,
  category: string,
  actionTaken: string,
  threadId?: string,
  threadTitle?: string
): void => {
  broadcastSseEvent(subredditId, 'content_analyzed', {
    contentId,
    contentType,
    author,
    riskScore,
    category,
    actionTaken,
    threadId,
    threadTitle,
  });
};

export const broadcastActionTaken = (
  subredditId: string,
  contentId: string,
  actionTaken: string,
  author: string
): void => {
  broadcastSseEvent(subredditId, 'action_taken', {
    contentId,
    actionTaken,
    author,
  });
};

export const broadcastShieldActivated = (subredditId: string): void => {
  broadcastSseEvent(subredditId, 'shield_activated', {});
};

export const broadcastShieldDeactivated = (subredditId: string): void => {
  broadcastSseEvent(subredditId, 'shield_deactivated', {});
};

export const broadcastRuleAnswered = (
  subredditId: string,
  contentId: string,
  author: string
): void => {
  broadcastSseEvent(subredditId, 'rule_answered', { contentId, author });
};

export const broadcastBriefingUpdated = (subredditId: string): void => {
  broadcastSseEvent(subredditId, 'briefing_updated', {});
};
