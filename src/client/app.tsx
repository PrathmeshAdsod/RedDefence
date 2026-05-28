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
  PostDetail,
  RuleQuestion,
  ShadowPreview,
  ThreadQueueGroup,
  ThreadRisk,
  UserRiskProfile,
} from '../shared/types';
import { Layout, type PageKey, type ThemeMode } from './components/Layout';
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
import { PostDetailPage } from './pages/PostDetail';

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

const themeKey = 'reddefence-theme';

const getInitialTheme = (): ThemeMode => {
  try {
    const stored = window.localStorage.getItem(themeKey);
    if (stored === 'light' || stored === 'dark') return stored;
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
};

export const App = () => {
  const [page, setPage] = useState<PageKey>('overview');
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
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
  const [postDetail, setPostDetail] = useState<PostDetail | undefined>();
  const [postDetailLoading, setPostDetailLoading] = useState(false);
  const [livePolling, setLivePolling] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(themeKey, theme);
    } catch {
      // Ignore blocked storage; the visible theme still updates for this session.
    }
  }, [theme]);

  const refresh = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const access = await api.access();
      if (!access.isModerator) {
        setAccessDenied(access);
        setLivePolling(false);
        return;
      }
      setAccessDenied(undefined);
      setLivePolling(true);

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
    if (!livePolling) return;

    const poll = () => {
      void Promise.all([
        api.dashboard(),
        api.liveFeed(),
        api.threadQueue(),
        api.ruleQuestions(),
        api.auditLog(),
        api.timeline(),
      ])
        .then(([dashboard, decisions, threadQueue, questions, audit, timeline]) => {
          setState((current) => ({
            ...current,
            dashboard,
            decisions,
            threadQueue,
            questions,
            audit,
            timeline,
          }));
        })
        .catch(() => {
          // Background refresh should never interrupt moderation work.
        });
    };

    const interval = window.setInterval(poll, 8000);
    return () => {
      window.clearInterval(interval);
    };
  }, [livePolling]);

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

  const openPostDetail = useCallback(async (threadId: string) => {
    setPage('post_detail' as PageKey);
    setPostDetailLoading(true);
    try {
      const detail = await api.postDetail(threadId);
      setPostDetail(detail);
    } catch {
      setPostDetail(undefined);
    } finally {
      setPostDetailLoading(false);
    }
  }, []);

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

    // Post detail page
    if (page === ('post_detail' as PageKey)) {
      if (postDetailLoading) return <LoadingState label="Loading post analysis..." />;
      if (!postDetail) {
        return (
          <div className="rd-enter rounded-lg border border-white/10 bg-white/[0.035] p-8 text-center text-zinc-400">
            No analysis data found for this post yet. Content is analyzed as it arrives.
          </div>
        );
      }
      return (
        <PostDetailPage
          detail={postDetail}
          onBack={() => setPage('live')}
          onAction={onAction}
        />
      );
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
          onOpenThread={openPostDetail}
        />
      );
    }

    if (page === 'live') {
      return (
        <LiveQueue
          groups={state.threadQueue}
          decisions={state.decisions}
          onAction={onAction}
          onOpenThread={openPostDetail}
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
          onWarn={(user) => run(() => api.warnUser(user.username))}
          onCooldown={(user, mins) => run(() => api.cooldownUser(user.username, mins))}
        />
      );
    }
    if (page === 'threads') {
      return (
        <Threads
          threads={state.threads}
          onShield={onShield}
          onReminder={(thread) => run(() => api.dropReminder(thread.threadId))}
          onReviewThread={(thread) => void openPostDetail(thread.threadId)}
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
  }, [state, page, selectedUser, onAction, onShield, onRollbackAudit, savePolicy, run, postDetail, postDetailLoading, openPostDetail]);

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
      theme={theme}
      onToggleTheme={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
      busy={busy}
      livePolling={livePolling}
    >
      {error ? (
        <div className="mb-4 rounded-lg border border-white/15 bg-white/[0.045] px-4 py-3 text-sm text-zinc-100">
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
  <div className="rd-app relative grid min-h-screen place-items-center overflow-hidden px-6">
    <div className="rd-backdrop pointer-events-none absolute inset-0" />
    <div className="rd-grid pointer-events-none absolute inset-0 opacity-70" />
    <div className="rd-scanline pointer-events-none absolute left-0 right-0 top-0" />
    <div className="rd-panel relative max-w-md rounded-lg border p-6 text-center backdrop-blur">
      <div className="rd-icon-tile mx-auto mb-5 grid h-14 w-14 place-items-center rounded-lg border">
        <LockKeyhole className="h-7 w-7 text-sky-100" />
      </div>
      <h1 className="text-xl font-semibold">Moderator Access Required</h1>
      <p className="mt-3 text-sm leading-6 text-zinc-400">
        RedDefence AI is visible only to moderators of r/{access.subredditName}. Dashboard data,
        queues, policy controls, and actions are blocked for everyone else.
      </p>
      <div className="rd-soft-panel mt-5 inline-flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-300">
        <Shield className="h-4 w-4 text-sky-200" />
        Protected Mod Tool
      </div>
    </div>
  </div>
);
