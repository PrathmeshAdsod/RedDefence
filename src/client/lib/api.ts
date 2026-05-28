import type {
  ActionRequest,
  AiConfigStatus,
  AskRedDefenceRequest,
  AskRedDefenceResponse,
  AuditLogEntry,
  Briefing,
  ContentDecision,
  DashboardResponse,
  DuplicateCluster,
  IncidentTimelineEvent,
  ModeratorAccess,
  PolicyConfig,
  PostDetail,
  RuleQuestion,
  SaveAiConfigRequest,
  ShadowPreview,
  SseEvent,
  ThreadQueueGroup,
  ThreadRisk,
  UserHistory,
  UserRiskProfile,
} from '../../shared/types';

const jsonHeaders = { 'Content-Type': 'application/json' };

const errorMessage = async (response: Response) => {
  const text = await response.text().catch(() => '');
  if (!text) return `Request failed: ${response.status}`;

  try {
    const body = JSON.parse(text) as { message?: string };
    return body.message ?? text;
  } catch {
    return text;
  }
};

export const getJson = async <T>(path: string): Promise<T> => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(await errorMessage(response));
  return response.json() as Promise<T>;
};

export const postJson = async <T>(path: string, body: unknown = {}): Promise<T> => {
  const response = await fetch(path, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response));
  }
  return response.json() as Promise<T>;
};

export const api = {
  access: () => getJson<ModeratorAccess>('/api/access'),
  dashboard: () => getJson<DashboardResponse>('/api/dashboard'),
  liveFeed: () => getJson<ContentDecision[]>('/api/live-risk-feed'),
  threadQueue: () => getJson<ThreadQueueGroup[]>('/api/thread-queue'),
  riskyUsers: () => getJson<UserRiskProfile[]>('/api/risky-users'),
  user: (username: string) => getJson<UserRiskProfile>(`/api/risky-users/${username}`),
  userHistory: (username: string) => getJson<UserHistory>(`/api/risky-users/${username}/history`),
  trustUser: (username: string, trusted = true) =>
    postJson<UserRiskProfile>(`/api/users/${username}/trusted`, { trusted }),
  warnUser: (username: string) =>
    postJson<ContentDecision>(`/api/users/${username}/warn`, {}),
  cooldownUser: (username: string, durationMinutes = 60) =>
    postJson<UserRiskProfile>(`/api/users/${username}/cooldown`, { durationMinutes }),
  threads: () => getJson<ThreadRisk[]>('/api/threads'),
  postDetail: (threadId: string) =>
    getJson<PostDetail>(`/api/post/${encodeURIComponent(threadId)}/details`),
  duplicateSwarms: () => getJson<DuplicateCluster[]>('/api/duplicate-swarms'),
  reviewCluster: (id: string) =>
    postJson<DuplicateCluster>(`/api/duplicate-swarms/${id}/review`),
  removeCluster: (id: string) =>
    postJson<DuplicateCluster>(`/api/duplicate-swarms/${id}/remove`),
  ruleQuestions: () => getJson<RuleQuestion[]>('/api/rule-questions'),
  approveRuleQuestion: (id: string) =>
    postJson<RuleQuestion>(`/api/rule-questions/${id}/answer`),
  policy: () => getJson<{ policy: PolicyConfig; shadowPreview: ShadowPreview }>('/api/policy'),
  savePolicy: (policy: Partial<PolicyConfig>) =>
    postJson<{ policy: PolicyConfig; shadowPreview: ShadowPreview }>('/api/policy', policy),
  auditLog: () => getJson<AuditLogEntry[]>('/api/audit-log'),
  briefing: () => getJson<Briefing>('/api/briefing'),
  timeline: () => getJson<IncidentTimelineEvent[]>('/api/incident-timeline'),
  aiConfig: () => getJson<AiConfigStatus>('/api/ai-config'),
  saveAiConfig: (config: SaveAiConfigRequest) =>
    postJson<AiConfigStatus>('/api/ai-config', config),
  testAiConfig: () =>
    postJson<{
      ok: boolean;
      provider: AiConfigStatus['provider'];
      configuredProvider: AiConfigStatus['provider'];
      model: string;
      keySource: AiConfigStatus['keySource'];
      message: string;
    }>('/api/ai-config/test'),
  resetLiveData: () =>
    postJson<{ ok: boolean; clearedAt: string; subredditName: string; message: string }>(
      '/api/admin/reset-live-data'
    ),
  action: (name: 'remove' | 'warn' | 'reply' | 'rollback' | 'mark-false-positive' | 'mark-safe', body: ActionRequest) =>
    postJson<ContentDecision>(`/api/action/${name}`, body),
  activateShield: (durationMinutes?: number) =>
    postJson('/api/emergency-shield/activate', { durationMinutes }),
  deactivateShield: () => postJson('/api/emergency-shield/deactivate'),
  dropReminder: (threadId: string) =>
    postJson(`/api/thread/${encodeURIComponent(threadId)}/civility-reminder`),
  ask: (question: string) =>
    postJson<AskRedDefenceResponse>('/api/ask-reddefence', {
      question,
    } satisfies AskRedDefenceRequest),
};

// ─── SSE CLIENT ─────────────────────────────────────────────────────────────
export type SseCallback = (event: SseEvent) => void;

export const connectSse = (onEvent: SseCallback): (() => void) => {
  let source: EventSource | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;

  const connect = () => {
    if (closed) return;

    source = new EventSource('/api/events');

    source.onmessage = (e) => {
      try {
        const event = JSON.parse(e.data) as SseEvent;
        if (event.type) {
          onEvent(event);
        }
      } catch {
        // Ignore invalid events
      }
    };

    source.onerror = () => {
      source?.close();
      source = null;
      if (!closed) {
        // Reconnect after 3 seconds
        reconnectTimer = setTimeout(connect, 3000);
      }
    };
  };

  connect();

  // Return cleanup function
  return () => {
    closed = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    source?.close();
  };
};
