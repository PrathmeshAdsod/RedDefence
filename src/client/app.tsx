import './index.css';

import { StrictMode, useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LockKeyhole, Shield } from 'lucide-react';
import type {
  AuditLogEntry,
  ContentDecision,
  DashboardResponse,
  DuplicateCluster,
  IncidentTimelineEvent,
  ModeratorAccess,
  PolicyConfig,
  RuleQuestion,
  ShadowPreview,
  ThreadQueueGroup,
  ThreadRisk,
  UserRiskProfile,
} from '../shared/types';
import { Layout, type PageKey } from './components/Layout';
import { LoadingState } from './components/ui';
import { api } from './lib/api';
import { Overview } from './pages/Overview';
import { LiveQueue } from './pages/LiveQueue';
import { RiskyUsers } from './pages/RiskyUsers';
import { Threads } from './pages/Threads';
import { DuplicateSwarms } from './pages/DuplicateSwarms';
import { RuleQuestions } from './pages/RuleQuestions';
import { PolicyLab } from './pages/PolicyLab';
import { IncidentTimeline } from './pages/IncidentTimeline';
import { AuditLog } from './pages/AuditLog';
import { Settings } from './pages/Settings';

type AppState = {
  dashboard?: DashboardResponse;
  decisions: ContentDecision[];
  threadQueue: ThreadQueueGroup[];
  users: UserRiskProfile[];
  threads: ThreadRisk[];
  clusters: DuplicateCluster[];
  questions: RuleQuestion[];
  audit: AuditLogEntry[];
  timeline: IncidentTimelineEvent[];
  policy?: PolicyConfig;
  preview?: ShadowPreview;
};

export const App = () => {
  const [page, setPage] = useState<PageKey>('overview');
  const [state, setState] = useState<AppState>({
    decisions: [],
    threadQueue: [],
    users: [],
    threads: [],
    clusters: [],
    questions: [],
    audit: [],
    timeline: [],
  });
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState<ModeratorAccess | undefined>();
  const [selectedUser, setSelectedUser] = useState<UserRiskProfile | undefined>();

  const refresh = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const access = await api.access();
      if (!access.isModerator) {
        setAccessDenied(access);
        return;
      }
      setAccessDenied(undefined);

      const [
        dashboard,
        decisions,
        threadQueue,
        users,
        threads,
        clusters,
        questions,
        audit,
        timeline,
        policy,
      ] =
        await Promise.all([
          api.dashboard(),
          api.liveFeed(),
          api.threadQueue(),
          api.riskyUsers(),
          api.threads(),
          api.duplicateSwarms(),
          api.ruleQuestions(),
          api.auditLog(),
          api.timeline(),
          api.policy(),
        ]);
      setState({
        dashboard,
        decisions,
        threadQueue,
        users,
        threads,
        clusters,
        questions,
        audit,
        timeline,
        policy: policy.policy,
        preview: policy.shadowPreview,
      });
      setSelectedUser((current) => {
        if (!current) return users[0];
        return users.find((user) => user.username === current.username) ?? users[0];
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load RedDefence';
      if (message.includes('only to moderators')) {
        setAccessDenied({
          isModerator: false,
          subredditName: 'this subreddit',
          reason: 'not_subreddit_moderator',
        });
      }
      setError(message);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => void refresh());
  }, [refresh]);

  const run = useCallback(
    async (task: () => Promise<unknown>) => {
      setBusy(true);
      setError(null);
      try {
        await task();
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Action failed');
      } finally {
        setBusy(false);
      }
    },
    [refresh]
  );

  const onShield = useCallback(
    () => run(() => api.activateShield(state.policy?.emergencyShieldDurationMinutes ?? 30)),
    [run, state.policy]
  );

  const onAction = useCallback(
    (
      decision: ContentDecision,
      action: 'remove' | 'warn' | 'mark-safe' | 'mark-false-positive' | 'rollback' | 'reply'
    ) => {
      const route = action === 'mark-safe' ? 'mark-safe' : action;
      return run(() =>
        api.action(route, {
          decisionId: decision.id,
          reason:
            action === 'rollback'
              ? 'Moderator rollback from RedDefence command center'
              : undefined,
          replyText:
            action === 'reply'
              ? 'Hi! This appears related to the community rules. Please review the rule guidance and message the moderators if you think this was a mistake.'
              : undefined,
        })
      );
    },
    [run]
  );

  const onRollbackAudit = useCallback(
    (entry: AuditLogEntry) =>
      run(() =>
        api.action('rollback', {
          contentId: entry.contentId,
          reason: 'Rollback requested from audit log',
        })
      ),
    [run]
  );

  const savePolicy = useCallback(() => {
    if (!state.policy) return;
    return run(() => api.savePolicy(state.policy!));
  }, [run, state.policy]);

  const content = useMemo(() => {
    if (!state.dashboard || !state.policy || !state.preview) {
      return <LoadingState />;
    }

    if (page === 'overview') {
      return (
        <Overview
          dashboard={{
            ...state.dashboard,
            liveFeed: state.decisions.slice(0, 8),
            threadQueue: state.threadQueue.slice(0, 8),
            riskyUsers: state.users.slice(0, 8),
            threads: state.threads.slice(0, 8),
            duplicateClusters: state.clusters.slice(0, 8),
            timeline: state.timeline.slice(0, 8),
          }}
          onNavigate={(next) => setPage(next as PageKey)}
        />
      );
    }

    if (page === 'live') {
      return (
        <LiveQueue
          groups={state.threadQueue}
          decisions={state.decisions}
          onAction={onAction}
          onOpenThread={(threadId) => {
            const thread = state.threads.find((item) => item.threadId === threadId);
            if (thread) setPage('threads');
          }}
        />
      );
    }
    if (page === 'users') {
      return (
        <RiskyUsers
          users={state.users}
          selected={selectedUser}
          onSelect={setSelectedUser}
          onTrusted={(user) => run(() => api.trustUser(user.username))}
        />
      );
    }
    if (page === 'threads') {
      return (
        <Threads
          threads={state.threads}
          onShield={onShield}
          onReminder={(thread) => run(() => api.dropReminder(thread.threadId))}
          onReviewThread={() => setPage('live')}
        />
      );
    }
    if (page === 'duplicates') {
      return (
        <DuplicateSwarms
          clusters={state.clusters}
          onReview={(cluster) => run(() => api.reviewCluster(cluster.id))}
          onRemove={(cluster) => run(() => api.removeCluster(cluster.id))}
        />
      );
    }
    if (page === 'questions') {
      return (
        <RuleQuestions
          questions={state.questions}
          onApprove={(question) => run(() => api.approveRuleQuestion(question.id))}
        />
      );
    }
    if (page === 'policy') {
      return (
        <PolicyLab
          policy={state.policy}
          preview={state.preview}
          onChange={(policy) => setState((current) => ({ ...current, policy }))}
          onSave={savePolicy}
        />
      );
    }
    if (page === 'timeline') return <IncidentTimeline events={state.timeline} />;
    if (page === 'audit') return <AuditLog entries={state.audit} onRollback={onRollbackAudit} />;
    return <Settings />;
  }, [state, page, selectedUser, onAction, onShield, onRollbackAudit, savePolicy, run]);

  if (accessDenied) {
    return <AccessDenied access={accessDenied} />;
  }

  return (
    <Layout
      page={page}
      setPage={setPage}
      stats={state.dashboard?.stats}
      mode={state.policy?.mode ?? state.dashboard?.policy.mode}
      onShield={onShield}
      onRefresh={refresh}
      busy={busy}
    >
      {error ? (
        <div className="mb-4 rounded-lg border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
          {error}
        </div>
      ) : null}
      {busy && !state.dashboard ? <LoadingState /> : content}
    </Layout>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

const AccessDenied = ({ access }: { access: ModeratorAccess }) => (
  <div className="relative grid min-h-screen place-items-center overflow-hidden bg-[#050812] px-6 text-slate-100">
    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(14,165,233,0.18),transparent_34%),radial-gradient(circle_at_80%_10%,rgba(99,102,241,0.16),transparent_32%),linear-gradient(180deg,rgba(8,13,28,0.94),rgba(2,6,23,0.99))]" />
    <div className="relative max-w-md rounded-lg border border-white/10 bg-slate-950/70 p-6 text-center shadow-[0_18px_70px_rgba(0,0,0,0.36)] backdrop-blur">
      <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-lg border border-sky-300/35 bg-sky-400/10">
        <LockKeyhole className="h-7 w-7 text-sky-100" />
      </div>
      <h1 className="text-xl font-semibold">Moderator Access Required</h1>
      <p className="mt-3 text-sm leading-6 text-slate-400">
        RedDefence AI is visible only to moderators of r/{access.subredditName}. Dashboard data,
        queues, policy controls, and actions are blocked for everyone else.
      </p>
      <div className="mt-5 inline-flex items-center gap-2 rounded-md border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-300">
        <Shield className="h-4 w-4 text-sky-200" />
        Protected Mod Tool
      </div>
    </div>
  </div>
);
