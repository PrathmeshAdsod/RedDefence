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
  Radar,
  Settings,
  Shield,
  Siren,
  Trash2,
  Users,
} from 'lucide-react';
import type { DashboardStats, ModerationMode } from '../../shared/types';
import { Badge, Button, cn, ModeBadge, ThreatIcon, threatBadge } from './ui';
import { titleCase } from '../lib/format';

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
  onClearData,
  onShield,
  onRefresh,
  busy,
}: {
  page: PageKey;
  setPage: (page: PageKey) => void;
  stats?: DashboardStats | undefined;
  mode?: ModerationMode | undefined;
  children: ReactNode;
  onClearData: () => void;
  onShield: () => void;
  onRefresh: () => void;
  busy?: boolean | undefined;
}) => (
  <div className="min-h-screen bg-[#050812] text-slate-100">
    <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_18%_8%,rgba(14,165,233,0.18),transparent_32%),radial-gradient(circle_at_82%_0%,rgba(99,102,241,0.14),transparent_34%),radial-gradient(circle_at_56%_100%,rgba(20,184,166,0.08),transparent_34%),linear-gradient(180deg,rgba(8,13,28,0.94),rgba(2,6,23,0.99))]" />
    <div className="relative grid min-h-screen lg:grid-cols-[260px_1fr]">
      <aside className="border-r border-white/10 bg-slate-950/72 backdrop-blur-xl">
        <div className="flex h-20 items-center gap-3 border-b border-white/10 px-5">
          <div className="grid h-11 w-11 place-items-center rounded-lg border border-sky-300/35 bg-sky-400/10 shadow-[0_0_34px_rgba(14,165,233,0.18)]">
            <Shield className="h-6 w-6 text-sky-100" />
          </div>
          <div>
            <div className="text-lg font-semibold tracking-tight">RedDefence AI</div>
            <div className="text-xs text-slate-500">Defend before chaos spreads</div>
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
                  'flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-medium text-slate-400 transition hover:bg-white/[0.06] hover:text-white',
                  page === item.key && 'bg-white/[0.08] text-white shadow-inner'
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="mx-3 mt-3 rounded-lg border border-white/10 bg-white/[0.045] p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Safety Posture
            </span>
            <Bot className="h-4 w-4 text-violet-300" />
          </div>
          <p className="text-sm leading-6 text-slate-300">
            Risk score is a moderation priority signal, not a judgment of a person.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {mode ? <ModeBadge mode={mode} /> : null}
            <Badge tone="good">Live Ready</Badge>
          </div>
        </div>
      </aside>

      <main className="min-w-0">
        <header className="sticky top-0 z-20 border-b border-white/10 bg-slate-950/80 px-4 py-3 backdrop-blur-xl md:px-6">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              {stats ? <ThreatIcon level={stats.threatLevel} /> : <Shield className="h-5 w-5" />}
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-semibold">Defence Command Center</h1>
                  {stats ? threatBadge(stats.threatLevel) : null}
                  {mode ? <ModeBadge mode={mode} /> : null}
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  r/{stats?.subredditName ?? 'current subreddit'} status · AI {titleCase(stats?.aiStatus ?? 'fallback')} · all actions audited
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={onRefresh} disabled={busy} title="Refresh dashboard">
                <Gauge className="h-4 w-4" />
                Refresh
              </Button>
              <Button onClick={onClearData} disabled={busy} title="Clear stored RedDefence data for this subreddit">
                <Trash2 className="h-4 w-4" />
                Clear Stored Data
              </Button>
              <Button onClick={onShield} disabled={busy} tone="ai" title="Activate Emergency Shield">
                <Siren className="h-4 w-4" />
                Activate Shield
              </Button>
            </div>
          </div>
        </header>

        <div className="px-4 py-5 md:px-6">{children}</div>
      </main>
    </div>
  </div>
);
