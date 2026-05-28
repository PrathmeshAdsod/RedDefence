import { Bot, Flame, ShieldCheck, Siren, Timer } from 'lucide-react';
import type { ReactNode } from 'react';
import type { DashboardResponse } from '../../shared/types';
import { AskPanel } from '../components/AskPanel';
import { Badge, EmptyState, KpiCard, Panel, RiskMeter, Sparkline, threatBadge } from '../components/ui';
import { aiProviderLabel, formatCountdown, timeAgo, titleCase } from '../lib/format';

export const Overview = ({
  dashboard,
  onNavigate,
  onOpenThread,
}: {
  dashboard: DashboardResponse;
  onNavigate: (page: string) => void;
  onOpenThread?: (threadId: string) => void;
}) => {
  const {
    stats,
    liveFeed,
    threadQueue,
    riskyUsers,
    threads,
    duplicateClusters,
    briefing,
    timeline,
  } = dashboard;

  const shieldActive = stats.emergencyShield?.active;
  const shieldExpiresAt = stats.emergencyShield?.expiresAt;
  const lastSseEvent = undefined as
    | { type: string; data: { author?: string; riskScore?: number }; timestamp: string }
    | undefined;

  return (
    <div className="space-y-5">
      {/* ─── Real-time indicator ─────────────────────────────────────────── */}
      {lastSseEvent && (
        <div className="flex items-center gap-2 rounded-md border border-white/10 bg-white/[0.025] px-3 py-2 text-xs text-zinc-400">
          <span className="rd-sse-dot h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
          <span>
            <span className="text-zinc-100 font-medium">Live update</span> · {lastSseEvent.type.replace(/_/g, ' ')}
            {lastSseEvent.data.author ? ` from u/${lastSseEvent.data.author}` : ''}
            {lastSseEvent.data.riskScore !== undefined ? ` — risk ${lastSseEvent.data.riskScore}/100` : ''}
          </span>
          <span className="ml-auto text-zinc-600">{timeAgo(lastSseEvent.timestamp)}</span>
        </div>
      )}

      {/* ─── KPI Row ─────────────────────────────────────────────────────── */}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7">
        <KpiCard label="Threat Level" value={threatBadge(stats.threatLevel)} sub="Community posture" tone={stats.threatLevel === 'stable' ? 'good' : stats.threatLevel === 'heated' ? 'warn' : 'danger'} />
        <KpiCard label="Analyzed Today" value={(stats.analyzedToday ?? 0).toLocaleString()} sub={`${stats.commentsAnalyzed} comments · ${stats.postsAnalyzed ?? 0} posts`} />
        <KpiCard label="Risky Users" value={stats.riskyUsers} sub="Evidence based" tone="warn" />
        <KpiCard label="Duplicate Swarms" value={stats.duplicateSwarms} sub="Open clusters" tone="danger" />
        <KpiCard label="Auto Actions" value={stats.autoActions} sub={`${stats.autoActionsToday ?? 0} today`} tone="ai" />
        <KpiCard label="Time Saved" value={`${stats.modTimeSavedHours}h`} sub="Estimated" tone="good" />
        <KpiCard label="Current Mode" value={titleCase(stats.currentMode)} sub="Policy Lab controlled" tone="ai" />
      </div>

      {/* ─── Emergency Shield Status ─────────────────────────────────────── */}
      {shieldActive && (
        <div className="rounded-lg border border-white/20 bg-white/[0.06] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Siren className="h-5 w-5 text-white animate-pulse" />
              <div>
                <div className="font-semibold text-white">Emergency Shield Active</div>
                <div className="text-sm text-zinc-300">
                  Strict thresholds enforced · All actions audited and reversible
                  {shieldExpiresAt ? ` · Expires in ${formatCountdown(shieldExpiresAt)}` : ''}
                </div>
              </div>
            </div>
            <Badge tone="danger">
              <Siren className="h-3.5 w-3.5" />
              Emergency Mode
            </Badge>
          </div>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(330px,0.75fr)]">
        <div className="space-y-5">
          {/* ─── Priority Threads (Post-Wise) ──────────────────────────────── */}
          <Panel
            title="Priority Threads"
            eyebrow="Post-wise moderation queue — click for full analysis"
            action={<Badge tone="info">{liveFeed.length} flagged items</Badge>}
          >
            <div className="grid gap-3 lg:grid-cols-2">
              {threadQueue.length ? (
                threadQueue.slice(0, 6).map((group) => (
                  <button
                    key={group.threadId}
                    type="button"
                    onClick={() => onOpenThread?.(group.threadId) ?? onNavigate('live')}
                    className="rd-focus rounded-lg border border-white/10 bg-[#0a0a0b]/78 p-4 text-left transition duration-200 hover:border-white/18 hover:bg-white/[0.04]"
                  >
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="mb-2 flex flex-wrap gap-2">
                          <Badge
                            tone={
                              group.status === 'under_attack'
                                ? 'danger'
                                : group.status === 'heated'
                                  ? 'warn'
                                  : 'good'
                            }
                          >
                            {titleCase(group.status)}
                          </Badge>
                          <Badge tone={group.aiProvider === 'ai_unavailable' ? 'warn' : 'ai'}>
                            {aiProviderLabel(group.aiProvider)}
                          </Badge>
                        </div>
                        <h3 className="truncate font-semibold text-zinc-50">{group.title}</h3>
                        <p className="mt-1 text-sm text-zinc-400">{group.suggestedAction}</p>
                      </div>
                      <Badge tone={group.riskScore >= 75 ? 'danger' : group.riskScore >= 40 ? 'warn' : 'good'}>
                        {group.riskScore}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-4 gap-2 text-center text-xs">
                      <Mini label="Items" value={group.totalItems} />
                      <Mini label="Review" value={group.reviewItems} />
                      <Mini label="High" value={group.highRiskItems} />
                      <Mini label="Safe" value={group.safeItems} />
                    </div>
                  </button>
                ))
              ) : (
                <EmptyState title="No priority threads yet" body="New posts and comments will be grouped by thread after RedDefence analyzes live subreddit activity." />
              )}
            </div>
          </Panel>

          {/* ─── Thread War Room ────────────────────────────────────────────── */}
          <Panel title="Thread War Room" eyebrow="Chaos map — click any thread for analysis">
            <div className="grid gap-3 lg:grid-cols-3">
              {threads.slice(0, 6).map((thread) => (
                <button
                  key={thread.threadId}
                  type="button"
                  onClick={() => onOpenThread?.(thread.threadId) ?? onNavigate('threads')}
                  className="rd-focus rounded-lg border border-white/10 bg-[#0a0a0b]/78 p-4 text-left transition duration-200 hover:border-white/18 hover:bg-white/[0.04]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-zinc-100">{thread.title}</div>
                      <div className="mt-1 text-xs text-zinc-500">{titleCase(thread.status)}</div>
                    </div>
                    <Sparkline points={thread.trend} />
                  </div>
                  <div className="mt-4">
                    <RiskMeter value={thread.riskScore} />
                  </div>
                  <div className="mt-3 text-sm text-zinc-400">{thread.suggestedAction}</div>
                </button>
              ))}
              {threads.length === 0 && (
                <div className="col-span-3 text-center text-sm text-zinc-500 py-4">
                  Threads will appear as RedDefence analyzes posts and comments in real-time.
                </div>
              )}
            </div>
          </Panel>
        </div>

        <div className="space-y-5">
          {/* ─── Risky Users ─────────────────────────────────────────────────── */}
          <Panel title="Risky Users" eyebrow="Subreddit-scoped">
            <div className="space-y-3">
              {riskyUsers.slice(0, 6).map((user) => (
                <button
                  key={user.username}
                  type="button"
                  onClick={() => onNavigate('users')}
                  className="rd-focus w-full rounded-lg border border-white/10 bg-[#0a0a0b]/78 p-3 text-left transition duration-200 hover:border-white/18 hover:bg-white/[0.04]"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-zinc-100">u/{user.username}</div>
                      <div className="text-xs text-zinc-500">{user.topReasons[0]}</div>
                    </div>
                    <Badge tone={user.riskScore >= 80 ? 'danger' : user.riskScore >= 60 ? 'warn' : 'neutral'}>
                      {user.riskScore}
                    </Badge>
                  </div>
                </button>
              ))}
              {riskyUsers.length === 0 && (
                <div className="text-sm text-zinc-500 text-center py-4">No risky users yet.</div>
              )}
            </div>
          </Panel>

          {/* ─── Duplicate Swarms ────────────────────────────────────────────── */}
          <Panel title="Duplicate Swarms" eyebrow="Copy pattern defence">
            <div className="space-y-3">
              {duplicateClusters.slice(0, 4).map((cluster) => (
                <div key={cluster.id} className="rounded-lg border border-white/10 bg-[#0a0a0b]/78 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <Badge tone={cluster.riskScore >= 80 ? 'danger' : 'warn'}>{cluster.id}</Badge>
                    <span className="text-sm font-semibold text-zinc-100">{cluster.size} items</span>
                  </div>
                  <p className="text-sm text-zinc-400">"{cluster.sampleText.slice(0, 110)}"</p>
                </div>
              ))}
              {duplicateClusters.length === 0 && (
                <div className="text-sm text-zinc-500 text-center py-4">No duplicate swarms detected.</div>
              )}
            </div>
          </Panel>

          {/* ─── Daily Defence Briefing ──────────────────────────────────────── */}
          <Panel title="Daily Defence Briefing" eyebrow="AI-generated from real signals">
            <div className="space-y-3 text-sm leading-6 text-zinc-300">
              <p className="text-base font-semibold text-zinc-50">{briefing.communityStatus}</p>
              <div className="grid grid-cols-2 gap-2">
                <Badge tone="neutral">{briefing.commentsAnalyzed.toLocaleString()} analyzed</Badge>
                <Badge tone="danger">{briefing.highConfidenceRemoved} removed</Badge>
                <Badge tone="ai">{briefing.ruleQuestionsAnswered} answers</Badge>
                <Badge tone="good">{briefing.modHoursSaved}h saved</Badge>
              </div>
              <p><span className="text-zinc-500">Top issue:</span> {briefing.topIssue}</p>
              <p><span className="text-zinc-500">Recommended:</span> {briefing.recommendedAction}</p>
              {stats.lastAnalyzedAt && (
                <p className="text-xs text-zinc-600">Last activity: {timeAgo(stats.lastAnalyzedAt)}</p>
              )}
            </div>
          </Panel>

          {/* ─── Incident Timeline Preview ───────────────────────────────────── */}
          <Panel title="Incident Timeline Preview" eyebrow="What happened">
            <div className="space-y-3">
              {timeline.slice(0, 5).map((event) => (
                <div key={event.id} className="flex gap-3">
                  <div className={`mt-1 h-2.5 w-2.5 rounded-full shrink-0 shadow-[0_0_14px_rgba(125,211,252,0.36)] ${event.severity === 'danger' ? 'bg-white' : event.severity === 'warning' ? 'bg-sky-400' : event.severity === 'success' ? 'bg-emerald-400' : 'bg-sky-300'}`} />
                  <div>
                    <div className="text-sm font-semibold text-zinc-100">{event.title}</div>
                    <div className="text-xs text-zinc-500">{event.detail}</div>
                  </div>
                </div>
              ))}
              {timeline.length === 0 && (
                <div className="text-sm text-zinc-500 text-center py-4">No incidents yet.</div>
              )}
            </div>
          </Panel>
        </div>
      </div>

      {/* ─── Ask Panel ───────────────────────────────────────────────────── */}
      <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
        <Panel title="Emergency Shield" eyebrow={shieldActive ? `Active · Expires in ${shieldExpiresAt ? formatCountdown(shieldExpiresAt) : 'N/A'}` : 'Temporary strict mode'}>
          <div className="grid gap-3 md:grid-cols-4">
            <ShieldFeature icon={<Siren />} title="Strict thresholds" desc="Lower warning threshold, higher duplicate sensitivity." />
            <ShieldFeature icon={<Flame />} title="Thread priority" desc="Active heated threads rise to the top of the queue." />
            <ShieldFeature icon={<Bot />} title="Explainable AI" desc="Every action stores confidence, evidence, and rule match." />
            <ShieldFeature icon={<Timer />} title="Auto-expiry" desc="Shield expires after the Policy Lab duration." />
          </div>
        </Panel>
        <AskPanel />
      </div>

      <div className="rounded-lg border border-white/10 bg-white/[0.035] p-4 text-sm text-zinc-400">
        <ShieldCheck className="mr-2 inline h-4 w-4 text-sky-200" />
        All AI decisions are explainable and reversible. No automatic permanent bans. No cross-subreddit tracking.
      </div>
    </div>
  );
};

const Mini = ({ label, value }: { label: string; value: number }) => (
  <div className="rounded-md border border-white/10 bg-black/20 p-2">
    <div className="font-semibold text-zinc-100">{value}</div>
    <div className="mt-0.5 uppercase tracking-[0.1em] text-zinc-500">{label}</div>
  </div>
);

const ShieldFeature = ({ icon, title, desc }: { icon: ReactNode; title: string; desc: string }) => (
  <div className="rounded-lg border border-white/10 bg-[#0a0a0b]/78 p-4">
    <div className="mb-3 h-5 w-5 text-sky-200">{icon}</div>
    <div className="font-semibold">{title}</div>
    <p className="mt-1 text-sm text-zinc-400">{desc}</p>
  </div>
);
