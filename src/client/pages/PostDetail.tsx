import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  MessageSquareReply,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldX,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { ContentDecision, PostDetail, RuleQuestion } from '../../shared/types';
import { formatDateTime, percent, timeAgo, titleCase } from '../lib/format';
import { Badge, Button, EmptyState, Panel, RiskMeter, TimeBadge } from '../components/ui';

export const PostDetailPage = ({
  detail,
  onBack,
  onAction,
}: {
  detail: PostDetail;
  onBack: () => void;
  onAction: (
    decision: ContentDecision,
    action: 'remove' | 'warn' | 'mark-safe' | 'mark-false-positive' | 'rollback' | 'reply'
  ) => void;
}) => {
  const statusTone =
    detail.status === 'under_attack' ? 'danger' : detail.status === 'heated' ? 'warn' : 'good';

  return (
    <div className="space-y-5 rd-enter">
      {/* ─── Back + Header ─────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rd-focus flex items-center gap-2 text-sm text-zinc-400 hover:text-zinc-100 transition-colors w-fit"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Live Queue
        </button>

        <div className="rounded-lg border border-white/10 bg-[#0a0a0b]/78 p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0 flex-1">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Badge tone={statusTone}>{titleCase(detail.status)}</Badge>
                <Badge tone="neutral">{detail.aiProvider === 'mixed' ? 'Multi-AI' : titleCase(detail.aiProvider)}</Badge>
                <Badge tone="info">{detail.totalAnalyzed} items analyzed</Badge>
                {detail.autoActionsCount > 0 && (
                  <Badge tone="danger">{detail.autoActionsCount} auto-actions</Badge>
                )}
              </div>
              <h1 className="text-xl font-semibold text-zinc-50 leading-snug">
                {detail.threadTitle}
              </h1>
              <p className="mt-2 text-sm text-zinc-400">{detail.suggestedAction}</p>
            </div>
            <div className="flex flex-col items-end gap-3">
              <RiskMeter value={detail.riskScore} />
              {detail.permalink && (
                <a
                  href={`https://reddit.com${detail.permalink}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rd-focus flex items-center gap-1.5 text-xs text-sky-300 hover:text-sky-100 transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  View on Reddit
                </a>
              )}
            </div>
          </div>

          {/* Stats Row */}
          <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
            <StatChip icon={<Activity />} label="Total Analyzed" value={detail.totalAnalyzed} />
            <StatChip icon={<AlertTriangle />} label="Auto-Actions" value={detail.autoActionsCount} tone="warn" />
            <StatChip icon={<MessageSquareReply />} label="Warnings Sent" value={detail.warningsSentCount} tone="info" />
            <StatChip icon={<MessageCircle />} label="Rule Questions" value={detail.ruleQuestions.length} />
          </div>
        </div>
      </div>

      {/* ─── Post Analysis ─────────────────────────────────────────────── */}
      {detail.postDecision && (
        <Panel title="Post Analysis" eyebrow="The original post — LLM-analysed">
          <DecisionCard decision={detail.postDecision} onAction={onAction} showType />
        </Panel>
      )}

      {/* ─── Rule Questions ─────────────────────────────────────────────── */}
      {detail.ruleQuestions.length > 0 && (
        <Panel
          title="Rule Questions"
          eyebrow="Users asking about community guidelines"
          action={<Badge tone="info">{detail.ruleQuestions.length}</Badge>}
        >
          <div className="space-y-3">
            {detail.ruleQuestions.map((q) => (
              <RuleQuestionCard key={q.id} question={q} />
            ))}
          </div>
        </Panel>
      )}

      {/* ─── Comment Analysis ──────────────────────────────────────────── */}
      <Panel
        title="Comment Analysis"
        eyebrow={`${detail.commentDecisions.length} comments analyzed — sorted by risk`}
        action={<Badge tone="neutral">{detail.commentDecisions.length}</Badge>}
      >
        <div className="space-y-3">
          {detail.commentDecisions.length ? (
            detail.commentDecisions.map((decision) => (
              <DecisionCard key={decision.id} decision={decision} onAction={onAction} />
            ))
          ) : (
            <EmptyState
              title="No comment analysis yet"
              body="Comments will appear here as they are analyzed by the LLM pipeline."
            />
          )}
        </div>
      </Panel>
    </div>
  );
};

const StatChip = ({
  icon,
  label,
  value,
  tone = 'neutral',
}: {
  icon: ReactNode;
  label: string;
  value: number;
  tone?: 'neutral' | 'warn' | 'info' | 'danger';
}) => (
  <div className="rounded-md border border-white/10 bg-black/20 p-3">
    <div className={`flex items-center gap-2 mb-1 text-xs ${tone === 'warn' ? 'text-sky-200' : tone === 'info' ? 'text-sky-200' : tone === 'danger' ? 'text-white' : 'text-zinc-500'}`}>
      <span className="h-3.5 w-3.5">{icon}</span>
      {label}
    </div>
    <div className="text-xl font-semibold text-zinc-50">{value}</div>
  </div>
);

const actionStatusIcon = (actionTaken: string) => {
  if (actionTaken.includes('remove')) return <ShieldX className="h-3.5 w-3.5 text-white" />;
  if (actionTaken.includes('warn') || actionTaken === 'warned') return <ShieldAlert className="h-3.5 w-3.5 text-sky-300" />;
  if (actionTaken === 'answered') return <MessageCircle className="h-3.5 w-3.5 text-sky-300" />;
  if (actionTaken === 'marked_safe') return <CheckCircle2 className="h-3.5 w-3.5 text-zinc-400" />;
  if (actionTaken === 'rolled_back') return <RotateCcw className="h-3.5 w-3.5 text-zinc-400" />;
  return <Shield className="h-3.5 w-3.5 text-zinc-500" />;
};

const DecisionCard = ({
  decision,
  onAction,
  showType = false,
}: {
  decision: ContentDecision;
  onAction: (
    decision: ContentDecision,
    action: 'remove' | 'warn' | 'mark-safe' | 'mark-false-positive' | 'rollback' | 'reply'
  ) => void;
  showType?: boolean;
}) => {
  const tone =
    decision.riskScore >= 90
      ? 'danger'
      : decision.riskScore >= 75
        ? 'warn'
        : decision.riskScore >= 50
          ? 'ai'
          : 'good';

  const isAutoActed =
    decision.actionTaken.includes('remove') ||
    decision.actionTaken === 'warned' ||
    decision.actionTaken === 'answered';

  return (
    <article className="rounded-lg border border-white/10 bg-[#0a0a0b]/78 p-4 transition duration-200 hover:border-white/18">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge tone={tone}>
              {decision.riskScore >= 90 ? 'High-Risk' : titleCase(decision.category)}
            </Badge>
            {showType && <Badge tone="neutral">{titleCase(decision.contentType)}</Badge>}
            <Badge tone={isAutoActed ? 'ai' : 'neutral'}>
              <span className="flex items-center gap-1">
                {actionStatusIcon(decision.actionTaken)}
                {titleCase(decision.actionTaken.replace(/_/g, ' '))}
              </span>
            </Badge>
            <TimeBadge label={timeAgo(decision.createdAt)} />
          </div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-zinc-50">
              u/{decision.author}
            </h3>
            {decision.permalink && (
              <a
                href={`https://reddit.com${decision.permalink}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-400 hover:text-sky-200 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          <blockquote className="mt-2 rounded-md border-l-2 border-sky-300/55 bg-white/[0.025] px-4 py-3 text-sm leading-6 text-zinc-200">
            "{decision.excerpt}"
          </blockquote>

          <div className="mt-3 grid gap-3 md:grid-cols-[1fr_180px]">
            <div>
              <div className="mb-2 flex flex-wrap gap-2">
                <Badge tone="info">Confidence {percent(decision.confidence)}</Badge>
                {decision.matchedRule && (
                  <Badge tone="ai">{decision.matchedRule}</Badge>
                )}
              </div>
              <ul className="space-y-1 text-sm text-zinc-400">
                {decision.evidence.slice(0, 3).map((item) => (
                  <li key={item} className="flex gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-200" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              {decision.safeWarningReply && (
                <div className="mt-3 rounded-md border border-sky-300/20 bg-sky-400/[0.04] p-3">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                    <Bot className="h-3.5 w-3.5" />
                    AI-Generated Reply
                  </div>
                  <p className="text-xs leading-5 text-zinc-300 italic">"{decision.safeWarningReply}"</p>
                </div>
              )}
            </div>
            <RiskMeter value={decision.riskScore} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 xl:min-w-[180px] xl:grid-cols-1">
          <Button onClick={() => onAction(decision, 'remove')} tone="danger" title="Remove content">
            <ShieldX className="h-4 w-4" />
            Remove
          </Button>
          <Button onClick={() => onAction(decision, 'warn')} tone="ai" title="Warn user">
            <MessageSquareReply className="h-4 w-4" />
            Warn
          </Button>
          <Button onClick={() => onAction(decision, 'mark-safe')} tone="good" title="Mark safe">
            <CheckCircle2 className="h-4 w-4" />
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

const RuleQuestionCard = ({ question }: { question: RuleQuestion }) => (
  <div className="rounded-lg border border-sky-300/20 bg-sky-400/[0.04] p-4">
    <div className="mb-2 flex flex-wrap items-center gap-2">
      <Badge tone="ai">{titleCase(question.questionType.replace(/_/g, ' '))}</Badge>
      <Badge tone={question.status === 'answered' ? 'good' : question.status === 'drafted' ? 'warn' : 'neutral'}>
        {titleCase(question.status)}
      </Badge>
      <span className="text-xs text-zinc-500">{formatDateTime(question.createdAt)}</span>
    </div>
    <p className="text-sm text-zinc-300">
      <span className="font-semibold text-zinc-100">u/{question.author}:</span> "{question.excerpt.slice(0, 160)}"
    </p>
    {question.answer && (
      <div className="mt-3 rounded-md bg-black/20 p-3">
        <div className="mb-1 text-xs font-semibold text-sky-300 flex items-center gap-1.5">
          <Bot className="h-3.5 w-3.5" />
          AI Answer
        </div>
        <p className="text-sm text-zinc-300 leading-5">{question.answer}</p>
      </div>
    )}
  </div>
);
