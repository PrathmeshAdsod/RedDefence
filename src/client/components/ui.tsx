import type { ReactNode } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock3,
  Flame,
  Gauge,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { ModerationMode, ThreatLevel } from '../../shared/types';
import { titleCase } from '../lib/format';

export const cn = (...classes: Array<string | false | undefined>) =>
  classes.filter(Boolean).join(' ');

export const Badge = ({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'good' | 'warn' | 'danger' | 'info' | 'ai';
}) => (
  <span
    className={cn(
      'rd-badge inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.08em]',
      tone === 'good' && 'rd-badge-good',
      tone === 'warn' && 'rd-badge-warn',
      tone === 'danger' && 'rd-badge-danger',
      tone === 'info' && 'rd-badge-info',
      tone === 'ai' && 'rd-badge-ai',
      tone === 'neutral' && 'rd-badge-neutral'
    )}
  >
    {children}
  </span>
);

export const Button = ({
  children,
  onClick,
  tone = 'neutral',
  disabled,
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  tone?: 'neutral' | 'danger' | 'good' | 'ai';
  disabled?: boolean | undefined;
  title?: string;
}) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    disabled={disabled}
    className={cn(
      'rd-focus rd-button inline-flex min-h-9 items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50',
      tone === 'danger' && 'rd-button-danger',
      tone === 'good' && 'rd-button-good',
      tone === 'ai' && 'rd-button-ai',
      tone === 'neutral' && 'rd-button-neutral'
    )}
  >
    {children}
  </button>
);

export const Panel = ({
  title,
  eyebrow,
  children,
  action,
  className,
}: {
  title: string;
  eyebrow?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) => (
  <section
    className={cn(
      'rd-enter rd-panel rounded-lg border backdrop-blur',
      className
    )}
  >
    <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4">
      <div>
        {eyebrow ? (
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
            {eyebrow}
          </div>
        ) : null}
        <h2 className="text-base font-semibold text-zinc-50">{title}</h2>
      </div>
      {action}
    </div>
    <div className="p-5">{children}</div>
  </section>
);

export const EmptyState = ({ title, body }: { title: string; body: string }) => (
  <div className="rd-soft-panel rounded-lg border border-dashed p-6 text-center">
    <ShieldCheck className="mx-auto mb-3 h-8 w-8 text-sky-200" />
    <div className="font-semibold text-zinc-100">{title}</div>
    <p className="mt-1 text-sm text-zinc-400">{body}</p>
  </div>
);

export const LoadingState = ({ label = 'Loading RedDefence' }: { label?: string }) => (
  <div className="grid min-h-[320px] place-items-center text-zinc-300">
    <div className="rd-soft-panel flex items-center gap-3 rounded-lg border px-4 py-3">
      <Loader2 className="h-5 w-5 animate-spin text-sky-300" />
      <span>{label}</span>
    </div>
  </div>
);

export const RiskMeter = ({ value }: { value: number }) => {
  return (
    <div className="w-full">
      <div className="mb-1 flex items-center justify-between text-xs text-zinc-500">
        <span>Risk</span>
        <span className="font-semibold text-zinc-100">{value}/100</span>
      </div>
      <div className="rd-risk-track h-2 rounded-full">
        <div
          className="rd-risk-fill h-2 rounded-full"
          style={{ width: `${Math.max(4, Math.min(100, value))}%` }}
        />
      </div>
    </div>
  );
};

export const Sparkline = ({ points }: { points: number[] }) => {
  const width = 120;
  const height = 42;
  const max = Math.max(100, ...points);
  const min = 0;
  const d = points
    .map((point, index) => {
      const x = (index / Math.max(1, points.length - 1)) * width;
      const y = height - ((point - min) / (max - min)) * height;
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-10 w-28 overflow-visible">
      <path d={d} fill="none" stroke="url(#spark)" strokeWidth="3" strokeLinecap="round" />
      <defs>
        <linearGradient id="spark" x1="0" x2="1">
          <stop stopColor="#fafafa" />
          <stop offset="1" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
    </svg>
  );
};

export const modeTone = (mode: ModerationMode) => {
  if (mode === 'observe') return 'info';
  if (mode === 'assist') return 'ai';
  if (mode === 'warn') return 'warn';
  if (mode === 'autopilot' || mode === 'emergency') return 'danger';
  return 'neutral';
};

export const threatBadge = (level: ThreatLevel) => {
  if (level === 'stable') return <Badge tone="good">Stable</Badge>;
  if (level === 'heated') return <Badge tone="warn">Heated</Badge>;
  return <Badge tone="danger">Under Attack</Badge>;
};

export const ThreatIcon = ({ level }: { level: ThreatLevel }) => {
  if (level === 'stable') return <ShieldCheck className="h-5 w-5 text-zinc-200" />;
  if (level === 'heated') return <Flame className="h-5 w-5 text-sky-200" />;
  return <ShieldAlert className="h-5 w-5 text-white" />;
};

export const KpiCard = ({
  label,
  value,
  sub,
  tone = 'neutral',
}: {
  label: string;
  value: ReactNode;
  sub?: string;
  tone?: 'neutral' | 'danger' | 'good' | 'ai' | 'warn';
}) => {
  const Icon =
    tone === 'danger'
      ? ShieldAlert
      : tone === 'good'
        ? CheckCircle2
        : tone === 'ai'
          ? Bot
          : tone === 'warn'
            ? AlertTriangle
            : Gauge;
  return (
    <div className="rd-enter rd-kpi rounded-lg border p-4 transition duration-200">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-500">
          {label}
        </span>
        <Icon className="h-4 w-4 text-sky-200/90" />
      </div>
      <div className="text-2xl font-semibold text-zinc-50">{value}</div>
      {sub ? <div className="mt-1 text-xs text-zinc-500">{sub}</div> : null}
    </div>
  );
};

export const ModeBadge = ({ mode }: { mode: ModerationMode }) => (
  <Badge tone={modeTone(mode)}>{titleCase(mode)}</Badge>
);

export const TimeBadge = ({ label }: { label: string }) => (
  <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
    <Clock3 className="h-3.5 w-3.5" />
    {label}
  </span>
);
