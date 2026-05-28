import type { ReactNode } from 'react';
import {
  Activity,
  Bot,
  ClipboardList,
  Flame,
  Gauge,
  HelpCircle,
  History,
  LayoutDashboard,
  ListChecks,
  Moon,
  Radar,
  Settings,
  Shield,
  Siren,
  Sun,
  Users,
} from 'lucide-react';
import type { DashboardStats, ModerationMode } from '../../shared/types';
import { Badge, Button, cn, ModeBadge, ThreatIcon, threatBadge } from './ui';
import { aiProviderLabel, formatCountdown } from '../lib/format';

export type PageKey =
  | 'overview'
  | 'live'
  | 'users'
  | 'threads'
  | 'duplicates'
  | 'questions'
  | 'policy'
  | 'timeline'
  | 'audit'
  | 'settings';

export type ThemeMode = 'dark' | 'light';

const nav = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'live', label: 'Live Queue', icon: Radar },
  { key: 'users', label: 'Risky Users', icon: Users },
  { key: 'threads', label: 'Threads', icon: Activity },
  { key: 'duplicates', label: 'Duplicate Swarms', icon: Flame },
  { key: 'questions', label: 'Rule Questions', icon: HelpCircle },
  { key: 'policy', label: 'Policy Lab', icon: ListChecks },
  { key: 'timeline', label: 'Incident Timeline', icon: History },
  { key: 'audit', label: 'Audit Log', icon: ClipboardList },
  { key: 'settings', label: 'Settings', icon: Settings },
] satisfies Array<{ key: PageKey; label: string; icon: typeof Shield }>;

export const Layout = ({
  page,
  setPage,
  stats,
  mode,
  children,
  onShield,
  onRefresh,
  theme,
  onToggleTheme,
  busy,
  livePolling,
}: {
  page: PageKey;
  setPage: (page: PageKey) => void;
  stats?: DashboardStats | undefined;
  mode?: ModerationMode | undefined;
  children: ReactNode;
  onShield: () => void;
  onRefresh: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  busy?: boolean | undefined;
  livePolling?: boolean | undefined;
}) => {
  const shieldActive = stats?.emergencyShield?.active;
  const shieldExpiresAt = stats?.emergencyShield?.expiresAt;

  return (
    <div className="rd-app min-h-screen">
      <div className="rd-backdrop pointer-events-none fixed inset-0" />
      <div className="rd-grid pointer-events-none fixed inset-0 opacity-70" />
      <div className="rd-scanline pointer-events-none fixed left-0 right-0 top-0" />
      <div className="relative grid min-h-screen lg:grid-cols-[260px_1fr]">
        <aside className="rd-sidebar border-r backdrop-blur-xl">
          <div className="flex h-20 items-center gap-3 border-b border-white/10 px-5">
            <div className="rd-icon-tile grid h-11 w-11 place-items-center rounded-lg border">
              <Shield className="h-6 w-6 text-sky-200" />
            </div>
            <div>
              <div className="text-lg font-semibold tracking-tight">RedDefence AI</div>
              <div className="text-xs text-zinc-500">Defend before chaos spreads</div>
            </div>
          </div>

          <nav className="space-y-1 p-3">
            {nav.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setPage(item.key)}
                  className={cn(
                    'rd-focus rd-nav-item flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-medium transition duration-200',
                    page === item.key && 'rd-nav-active shadow-none'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Emergency Shield Status */}
          {shieldActive && (
            <div className="mx-3 mt-2 rounded-lg border border-white/20 bg-white/[0.08] p-3 animate-pulse">
              <div className="flex items-center gap-2 mb-1">
                <Siren className="h-4 w-4 text-white" />
                <span className="text-xs font-semibold text-white uppercase tracking-[0.1em]">Shield Active</span>
              </div>
              {shieldExpiresAt && (
                <div className="text-xs text-zinc-300">
                  Expires in {formatCountdown(shieldExpiresAt)}
                </div>
              )}
            </div>
          )}

          <div className="rd-soft-panel mx-3 mt-3 rounded-lg border p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-500">
                Safety Posture
              </span>
              <Bot className="h-4 w-4 text-sky-200" />
            </div>
            <p className="text-sm leading-6 text-zinc-300">
              Risk score is a moderation priority signal, not a judgment of a person.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {mode ? <ModeBadge mode={mode} /> : null}
              <Badge tone="good">Live Ready</Badge>
            </div>
            {/* SSE Connection Status */}
            <div className="mt-3 flex items-center gap-2">
              {livePolling ? (
                <>
                  <span className="rd-sse-dot h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="text-xs text-zinc-500">Live polling active</span>
                </>
              ) : (
                <>
                  <span className="h-2 w-2 rounded-full bg-zinc-700" />
                  <span className="text-xs text-zinc-600">Connecting…</span>
                </>
              )}
            </div>
          </div>
        </aside>

        <main className="min-w-0">
          <header className="rd-header sticky top-0 z-20 border-b px-4 py-3 backdrop-blur-xl md:px-6">
            <div className="rd-blue-line pointer-events-none absolute inset-x-0 top-0 h-px" />
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                {stats ? <ThreatIcon level={stats.threatLevel} /> : <Shield className="h-5 w-5" />}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-semibold tracking-tight">Defence Command Center</h1>
                    {stats ? threatBadge(stats.threatLevel) : null}
                    {mode ? <ModeBadge mode={mode} /> : null}
                  </div>
                  <p className="mt-1 text-sm text-zinc-500">
                    r/{stats?.subredditName ?? 'current subreddit'} —{' '}
                    {aiProviderLabel(stats?.aiStatus)} online —{' '}
                    {stats?.analyzedToday ?? 0} analyzed today —{' '}
                    {stats?.autoActionsToday ?? 0} auto-actions today
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  onClick={onToggleTheme}
                  title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                >
                  {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  {theme === 'dark' ? 'Light' : 'Dark'}
                </Button>
                <Button onClick={onRefresh} disabled={busy} title="Refresh dashboard">
                  <Gauge className="h-4 w-4" />
                  Refresh
                </Button>
                {shieldActive ? (
                  <Badge tone="danger">
                    <Siren className="h-3.5 w-3.5" />
                    Shield Active
                    {shieldExpiresAt ? ` · ${formatCountdown(shieldExpiresAt)}` : ''}
                  </Badge>
                ) : (
                  <Button onClick={onShield} disabled={busy} tone="ai" title="Activate Emergency Shield">
                    <Siren className="h-4 w-4" />
                    Activate Shield
                  </Button>
                )}
              </div>
            </div>
          </header>

          <div className="px-4 py-5 md:px-6">{children}</div>
        </main>
      </div>
    </div>
  );
};
