import './index.css';

import { StrictMode, useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type {
  AuditLogEntry,
  ContentDecision,
  DashboardResponse,
  DuplicateCluster,
  IncidentTimelineEvent,
  PolicyConfig,
  RuleQuestion,
  ShadowPreview,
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
    users: [],
    threads: [],
    clusters: [],
    questions: [],
    audit: [],
    timeline: [],
  });
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<UserRiskProfile | undefined>();

  const refresh = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const [dashboard, decisions, users, threads, clusters, questions, audit, timeline, policy] =
        await Promise.all([
          api.dashboard(),
          api.liveFeed(),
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
      setError(err instanceof Error ? err.message : 'Failed to load RedDefence');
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

  const onClearData = useCallback(() => run(() => api.clearData()), [run]);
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
          decisionId: entry.contentId,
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
            riskyUsers: state.users.slice(0, 8),
            threads: state.threads.slice(0, 8),
            duplicateClusters: state.clusters.slice(0, 8),
            timeline: state.timeline.slice(0, 8),
          }}
          onAction={onAction}
          onNavigate={(next) => setPage(next as PageKey)}
        />
      );
    }

    if (page === 'live') return <LiveQueue decisions={state.decisions} onAction={onAction} />;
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
    if (page === 'threads') return <Threads threads={state.threads} onShield={onShield} />;
    if (page === 'duplicates') return <DuplicateSwarms clusters={state.clusters} />;
    if (page === 'questions') return <RuleQuestions questions={state.questions} />;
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

  return (
    <Layout
      page={page}
      setPage={setPage}
      stats={state.dashboard?.stats}
      mode={state.policy?.mode ?? state.dashboard?.policy.mode}
      onClearData={onClearData}
      onShield={onShield}
      onRefresh={refresh}
      busy={busy}
    >
      {error ? (
        <div className="mb-4 rounded-lg border border-red-400/30 bg-red-500/15 px-4 py-3 text-sm text-red-100">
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
