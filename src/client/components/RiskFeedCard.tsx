import { AlertTriangle, Check, MessageSquareReply, RotateCcw, ShieldX } from 'lucide-react';
import type { ContentDecision } from '../../shared/types';
import { percent, timeAgo, titleCase } from '../lib/format';
import { Badge, Button, RiskMeter, TimeBadge } from './ui';

export const RiskFeedCard = ({
  decision,
  onAction,
  compact = false,
}: {
  decision: ContentDecision;
  onAction: (
    decision: ContentDecision,
    action: 'remove' | 'warn' | 'mark-safe' | 'mark-false-positive' | 'rollback' | 'reply'
  ) => void;
  compact?: boolean;
}) => {
  const tone =
    decision.riskScore >= 90
      ? 'danger'
      : decision.riskScore >= 75
        ? 'warn'
        : decision.riskScore >= 50
          ? 'ai'
          : 'good';

  return (
    <article className="rounded-lg border border-white/10 bg-[#0a0a0b]/78 p-4 transition duration-200 hover:border-white/18 hover:bg-white/[0.035]">
      <div className={`flex flex-col gap-4 ${compact ? '' : 'xl:flex-row xl:items-start xl:justify-between'}`}>
        <div className="min-w-0 flex-1">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge tone={tone}>{decision.riskScore >= 90 ? 'High-Risk' : titleCase(decision.category)}</Badge>
            <Badge tone="neutral">{titleCase(decision.contentType)}</Badge>
            <TimeBadge label={timeAgo(decision.createdAt)} />
          </div>
          <h3 className="text-base font-semibold text-zinc-50">
            u/{decision.author}
            <span className="font-normal text-zinc-500"> - {decision.threadTitle ?? 'Thread'}</span>
          </h3>
          <blockquote className="mt-3 rounded-md border-l-2 border-sky-300/55 bg-white/[0.025] px-4 py-3 text-sm leading-6 text-zinc-200">
            "{decision.excerpt}"
          </blockquote>
          <div className={`mt-4 grid gap-3 ${compact ? 'md:grid-cols-[1fr_160px]' : 'md:grid-cols-[1fr_220px]'}`}>
            <div>
              <div className="mb-2 flex flex-wrap gap-2">
                <Badge tone="info">Confidence {percent(decision.confidence)}</Badge>
                <Badge tone="ai">{decision.matchedRule ?? 'No rule matched'}</Badge>
                <Badge tone="neutral">{titleCase(decision.actionTaken)}</Badge>
              </div>
              <ul className="space-y-1 text-sm text-zinc-400">
                {decision.evidence.slice(0, 3).map((item) => (
                  <li key={item} className="flex gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-200" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <RiskMeter value={decision.riskScore} />
          </div>
        </div>

        <div className={`grid gap-2 ${compact ? 'grid-cols-2 md:grid-cols-4' : 'min-w-[220px] grid-cols-2 xl:grid-cols-1'}`}>
          <Button onClick={() => onAction(decision, 'remove')} tone="danger" title="Remove content">
            <ShieldX className="h-4 w-4" />
            Remove
          </Button>
          <Button onClick={() => onAction(decision, 'warn')} tone="ai" title="Warn user">
            <MessageSquareReply className="h-4 w-4" />
            Warn
          </Button>
          <Button onClick={() => onAction(decision, 'mark-safe')} tone="good" title="Mark safe">
            <Check className="h-4 w-4" />
            Safe
          </Button>
          <Button onClick={() => onAction(decision, 'rollback')} title="Rollback action">
            <RotateCcw className="h-4 w-4" />
            Undo
          </Button>
        </div>
      </div>
    </article>
  );
};
