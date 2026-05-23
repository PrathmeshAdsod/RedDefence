import type {
  ActionRequest,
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
  RuleQuestion,
  ShadowPreview,
  ThreadRisk,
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
  riskyUsers: () => getJson<UserRiskProfile[]>('/api/risky-users'),
  user: (username: string) => getJson<UserRiskProfile>(`/api/risky-users/${username}`),
  trustUser: (username: string, trusted = true) =>
    postJson<UserRiskProfile>(`/api/users/${username}/trusted`, { trusted }),
  threads: () => getJson<ThreadRisk[]>('/api/threads'),
  duplicateSwarms: () => getJson<DuplicateCluster[]>('/api/duplicate-swarms'),
  ruleQuestions: () => getJson<RuleQuestion[]>('/api/rule-questions'),
  policy: () => getJson<{ policy: PolicyConfig; shadowPreview: ShadowPreview }>('/api/policy'),
  savePolicy: (policy: Partial<PolicyConfig>) =>
    postJson<{ policy: PolicyConfig; shadowPreview: ShadowPreview }>('/api/policy', policy),
  auditLog: () => getJson<AuditLogEntry[]>('/api/audit-log'),
  briefing: () => getJson<Briefing>('/api/briefing'),
  timeline: () => getJson<IncidentTimelineEvent[]>('/api/incident-timeline'),
  action: (name: 'remove' | 'warn' | 'reply' | 'rollback' | 'mark-false-positive' | 'mark-safe', body: ActionRequest) =>
    postJson<ContentDecision>(`/api/action/${name}`, body),
  activateShield: (durationMinutes?: number) =>
    postJson('/api/emergency-shield/activate', { durationMinutes }),
  deactivateShield: () => postJson('/api/emergency-shield/deactivate'),
  ask: (question: string) =>
    postJson<AskRedDefenceResponse>('/api/ask-reddefence', {
      question,
    } satisfies AskRedDefenceRequest),
  clearData: () => postJson('/api/admin/clear-data'),
};
