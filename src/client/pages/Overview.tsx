import { Bot, Flame, ShieldCheck, Siren, Timer } from 'lucide-react';
import type { DashboardResponse } from '../../shared/types';
import { AskPanel } from '../components/AskPanel';
import { Badge, EmptyState, KpiCard, Panel, RiskMeter, Sparkline, threatBadge } from '../components/ui';
import { titleCase } from '../lib/format';

export const Overview = ({
  dashboard,
  onNavigate,
}: {
  dashboard: DashboardResponse;
  onNavigate: (page: string) => void;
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

  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7">
        <KpiCard label="Threat Level" value={threatBadge(stats.threatLevel)} sub="Community posture" tone={stats.threatLevel === 'stable' ? 'good' : stats.threatLevel === 'heated' ? 'warn' : 'danger'} />
        <KpiCard label="Comments Analyzed" value={stats.commentsAnalyzed.toLocaleString()} sub="Recent stored sample" />
        <KpiCard label="Risky Users" value={stats.riskyUsers} sub="Evidence based" tone="warn" />
        <KpiCard label="Duplicate Swarms" value={stats.duplicateSwarms} sub="Open clusters" tone="danger" />
        <KpiCard label="Auto Actions" value={stats.autoActions} sub="Reversible" tone="ai" />
        <KpiCard label="Time Saved" value={`${stats.modTimeSavedHours}h`} sub="Estimated" tone="good" />
        <KpiCard label="Current Mode" value={titleCase(stats.currentMode)} sub="Policy Lab controlled" tone="ai" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(330px,0.75fr)]">
        <div className="space-y-5">
          <Panel
            title="Priority Threads"
            eyebrow="Post-wise moderation queue"
            action={<Badge tone="info">{liveFeed.length} flagged items</Badge>}
          >
            <div className="grid gap-3 lg:grid-cols-2">
              {threadQueue.length ? (
                threadQueue.slice(0, 6).map((group) => (
                  <button
                    key={group.threadId}
                    type="button"
                    onClick={() => onNavigate('live')}
                    className="rounded-lg border border-white/10 bg-white/[0.04] p-4 text-left transition hover:bg-white/[0.07]"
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
                          <Badge tone={group.aiProvider === 'fallback' ? 'warn' : 'ai'}>
                            AI {titleCase(group.aiProvider)}
                          </Badge>
                        </div>
                        <h3 className="truncate font-semibold text-slate-50">{group.title}</h3>
                        <p className="mt-1 text-sm text-slate-400">{group.suggestedAction}</p>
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

          <Panel title="Thread War Room" eyebrow="Chaos map">
            <div className="grid gap-3 lg:grid-cols-3">
              {threads.slice(0, 6).map((thread) => (
                <button
                  key={thread.threadId}
                  type="button"
                  onClick={() => onNavigate('threads')}
                  className="rounded-lg border border-white/10 bg-white/[0.04] p-4 text-left transition hover:bg-white/[0.07]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-100">{thread.title}</div>
                      <div className="mt-1 text-xs text-slate-500">{titleCase(thread.status)}</div>
                    </div>
                    <Sparkline points={thread.trend} />
                  </div>
                  <div className="mt-4">
                    <RiskMeter value={thread.riskScore} />
                  </div>
                  <div className="mt-3 text-sm text-slate-400">{thread.suggestedAction}</div>
                </button>
              ))}
            </div>
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel title="Risky Users" eyebrow="Subreddit-scoped">
            <div className="space-y-3">
              {riskyUsers.slice(0, 6).map((user) => (
                <button
                  key={user.username}
                  type="button"
                  onClick={() => onNavigate('users')}
                  className="w-full rounded-lg border border-white/10 bg-white/[0.04] p-3 text-left transition hover:bg-white/[0.07]"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-100">u/{user.username}</div>
                      <div className="text-xs text-slate-500">{user.topReasons[0]}</div>
                    </div>
                    <Badge tone={user.riskScore >= 80 ? 'danger' : user.riskScore >= 60 ? 'warn' : 'neutral'}>
                      {user.riskScore}
                    </Badge>
                  </div>
                </button>
              ))}
            </div>
          </Panel>

          <Panel title="Duplicate Swarms" eyebrow="Copy pattern defence">
            <div className="space-y-3">
              {duplicateClusters.slice(0, 4).map((cluster) => (
                <div key={cluster.id} className="rounded-lg border border-white/10 bg-white/[0.04] p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <Badge tone={cluster.riskScore >= 80 ? 'danger' : 'warn'}>{cluster.id}</Badge>
                    <span className="text-sm font-semibold text-slate-100">{cluster.size} items</span>
                  </div>
                  <p className="text-sm text-slate-400">"{cluster.sampleText.slice(0, 110)}"</p>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Daily Defence Briefing" eyebrow="Summary not noise">
            <div className="space-y-3 text-sm leading-6 text-slate-300">
              <p className="text-base font-semibold text-slate-50">{briefing.communityStatus}</p>
              <div className="grid grid-cols-2 gap-2">
                <Badge tone="neutral">{briefing.commentsAnalyzed.toLocaleString()} analyzed</Badge>
                <Badge tone="danger">{briefing.highConfidenceRemoved} removed</Badge>
                <Badge tone="ai">{briefing.ruleQuestionsAnswered} answers</Badge>
                <Badge tone="good">{briefing.modHoursSaved}h saved</Badge>
              </div>
              <p><span className="text-slate-500">Top issue:</span> {briefing.topIssue}</p>
              <p><span className="text-slate-500">Recommended:</span> {briefing.recommendedAction}</p>
            </div>
          </Panel>

          <Panel title="Incident Timeline Preview" eyebrow="What happened">
            <div className="space-y-3">
              {timeline.slice(0, 5).map((event) => (
                <div key={event.id} className="flex gap-3">
                  <div className="mt-1 h-2.5 w-2.5 rounded-full bg-gradient-to-br from-sky-300 to-violet-300" />
                  <div>
                    <div className="text-sm font-semibold text-slate-100">{event.title}</div>
                    <div className="text-xs text-slate-500">{event.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
        <Panel title="Emergency Shield" eyebrow="Temporary strict mode">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="rounded-lg border border-sky-400/20 bg-sky-500/10 p-4">
              <Siren className="mb-3 h-5 w-5 text-sky-200" />
              <div className="font-semibold">Strict thresholds</div>
              <p className="mt-1 text-sm text-slate-400">Lower warning threshold, higher duplicate sensitivity.</p>
            </div>
            <div className="rounded-lg border border-amber-400/20 bg-amber-500/10 p-4">
              <Flame className="mb-3 h-5 w-5 text-amber-200" />
              <div className="font-semibold">Thread priority</div>
              <p className="mt-1 text-sm text-slate-400">Active heated threads rise to the top of the queue.</p>
            </div>
            <div className="rounded-lg border border-violet-400/20 bg-violet-500/10 p-4">
              <Bot className="mb-3 h-5 w-5 text-violet-200" />
              <div className="font-semibold">Explainable AI</div>
              <p className="mt-1 text-sm text-slate-400">Every action stores confidence, evidence, and rule match.</p>
            </div>
            <div className="rounded-lg border border-emerald-400/20 bg-emerald-500/10 p-4">
              <Timer className="mb-3 h-5 w-5 text-emerald-200" />
              <div className="font-semibold">Auto-expiry</div>
              <p className="mt-1 text-sm text-slate-400">Shield expires after the Policy Lab duration.</p>
            </div>
          </div>
        </Panel>
        <AskPanel />
      </div>

      <div className="rounded-lg border border-white/10 bg-white/[0.04] p-4 text-sm text-slate-400">
        <ShieldCheck className="mr-2 inline h-4 w-4 text-emerald-300" />
        All AI decisions are explainable and reversible. No automatic permanent bans. No cross-subreddit tracking.
      </div>
    </div>
  );
};

const Mini = ({ label, value }: { label: string; value: number }) => (
  <div className="rounded-md border border-white/10 bg-black/20 p-2">
    <div className="font-semibold text-slate-100">{value}</div>
    <div className="mt-0.5 uppercase tracking-[0.1em] text-slate-500">{label}</div>
  </div>
);
