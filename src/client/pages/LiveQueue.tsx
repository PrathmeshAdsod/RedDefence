import {
  AlertTriangle,
  ChevronRight,
  Layers3,
  MessageCircleQuestion,
  ShieldCheck,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { ContentDecision, ThreadQueueGroup } from '../../shared/types';
import { RiskFeedCard } from '../components/RiskFeedCard';
import { Badge, EmptyState, Panel, RiskMeter } from '../components/ui';
import { aiProviderLabel, timeAgo, titleCase } from '../lib/format';

export const LiveQueue = ({
  groups,
  decisions,
  onAction,
  onOpenThread,
}: {
  groups: ThreadQueueGroup[];
  decisions: ContentDecision[];
  onAction: Parameters<typeof RiskFeedCard>[0]['onAction'];
  onOpenThread?: (threadId: string) => void;
}) => (
  <div className="space-y-5">
    <Panel
      title="Post-Wise Live Queue"
      eyebrow="Threads first, noisy comments collapsed"
      action={<Badge tone="info">{decisions.length} review items</Badge>}
    >
      <div className="space-y-4">
        {groups.length ? (
          groups.map((group) => (
            <section
              key={group.threadId}
              className="overflow-hidden rounded-lg border border-white/10 bg-[#0a0a0b]/78"
            >
              <button
                type="button"
                onClick={() => onOpenThread?.(group.threadId)}
                className="rd-focus flex w-full flex-col gap-4 border-b border-white/10 bg-white/[0.025] p-4 text-left transition duration-200 hover:bg-white/[0.045] md:flex-row md:items-start md:justify-between"
              >
                <div className="min-w-0">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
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
                    <span className="text-xs text-zinc-500">{timeAgo(group.latestAt)}</span>
                  </div>
                  <h2 className="truncate text-base font-semibold text-zinc-50">{group.title}</h2>
                  <p className="mt-1 text-sm text-zinc-400">{group.suggestedAction}</p>
                </div>
                <div className="grid min-w-[310px] grid-cols-4 gap-2 text-center">
                  <MiniMetric icon={<Layers3 />} label="Items" value={group.totalItems} />
                  <MiniMetric icon={<AlertTriangle />} label="Review" value={group.reviewItems} />
                  <MiniMetric icon={<MessageCircleQuestion />} label="Rules" value={group.ruleQuestions} />
                  <MiniMetric icon={<ShieldCheck />} label="Safe" value={group.safeItems} />
                </div>
                <ChevronRight className="hidden h-5 w-5 text-zinc-500 md:block" />
              </button>

              <div className="grid gap-4 p-4 xl:grid-cols-[260px_1fr]">
                <div className="rounded-lg border border-white/10 bg-black/25 p-4">
                  <RiskMeter value={group.riskScore} />
                  <div className="mt-4 space-y-2 text-sm text-zinc-400">
                    <div className="flex justify-between gap-3">
                      <span>Top category</span>
                      <span className="font-semibold text-zinc-100">{titleCase(group.topCategory)}</span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span>High risk</span>
                      <span className="font-semibold text-zinc-100">{group.highRiskItems}</span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span>Duplicate clusters</span>
                      <span className="font-semibold text-zinc-100">{group.duplicateClusters}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  {group.topDecisions.length ? (
                    group.topDecisions.map((decision) => (
                      <RiskFeedCard
                        key={decision.id}
                        decision={decision}
                        onAction={onAction}
                        compact
                      />
                    ))
                  ) : (
                    <div className="rounded-lg border border-white/10 bg-white/[0.035] p-4 text-sm text-zinc-300">
                      This thread has been analyzed. No items currently need moderator review.
                    </div>
                  )}
                </div>
              </div>
            </section>
          ))
        ) : (
          <EmptyState
            title="Queue is clear"
            body="RedDefence groups new post and comment analysis by thread as soon as live activity arrives."
          />
        )}
      </div>
    </Panel>
  </div>
);

const MiniMetric = ({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: number;
}) => (
  <div className="rounded-md border border-white/10 bg-black/20 p-2">
    <div className="mx-auto mb-1 flex h-4 w-4 items-center justify-center text-sky-200">
      {icon}
    </div>
    <div className="text-sm font-semibold text-zinc-100">{value}</div>
    <div className="text-[10px] uppercase tracking-[0.1em] text-zinc-500">{label}</div>
  </div>
);
