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
      'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.08em]',
      tone === 'good' && 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
      tone === 'warn' && 'border-amber-400/30 bg-amber-400/10 text-amber-200',
      tone === 'danger' && 'border-rose-300/35 bg-rose-500/10 text-rose-100',
      tone === 'info' && 'border-sky-400/30 bg-sky-400/10 text-sky-200',
      tone === 'ai' && 'border-violet-400/30 bg-violet-400/10 text-violet-100',
      tone === 'neutral' && 'border-white/10 bg-white/[0.06] text-slate-300'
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
      'inline-flex min-h-9 items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm font-semibold transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50',
      tone === 'danger' && 'border-rose-300/35 bg-rose-500/10 text-rose-50 hover:bg-rose-500/20',
      tone === 'good' && 'border-emerald-400/30 bg-emerald-500/15 text-emerald-50 hover:bg-emerald-500/25',
      tone === 'ai' && 'border-violet-400/30 bg-violet-500/15 text-violet-50 hover:bg-violet-500/25',
      tone === 'neutral' && 'border-white/10 bg-white/[0.06] text-slate-100 hover:bg-white/[0.1]'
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
      'rounded-lg border border-white/10 bg-slate-950/58 shadow-[0_18px_70px_rgba(0,0,0,0.32)] backdrop-blur',
      className
    )}
  >
    <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4">
      <div>
        {eyebrow ? (
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
            {eyebrow}
          </div>
        ) : null}
        <h2 className="text-base font-semibold text-slate-50">{title}</h2>
      </div>
      {action}
    </div>
    <div className="p-5">{children}</div>
  </section>
);

export const EmptyState = ({ title, body }: { title: string; body: string }) => (
  <div className="rounded-lg border border-dashed border-white/10 bg-white/[0.03] p-6 text-center">
    <ShieldCheck className="mx-auto mb-3 h-8 w-8 text-emerald-300" />
    <div className="font-semibold text-slate-100">{title}</div>
    <p className="mt-1 text-sm text-slate-400">{body}</p>
  </div>
);

export const LoadingState = ({ label = 'Loading RedDefence' }: { label?: string }) => (
  <div className="grid min-h-[320px] place-items-center text-slate-300">
    <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3">
      <Loader2 className="h-5 w-5 animate-spin text-sky-300" />
      <span>{label}</span>
    </div>
  </div>
);

export const RiskMeter = ({ value }: { value: number }) => {
  const tone =
    value >= 90
      ? 'from-fuchsia-400 to-rose-300'
      : value >= 75
        ? 'from-amber-300 to-fuchsia-300'
        : value >= 50
          ? 'from-sky-300 to-amber-300'
          : 'from-emerald-300 to-sky-300';
  return (
    <div className="w-full">
      <div className="mb-1 flex items-center justify-between text-xs text-slate-400">
        <span>Risk</span>
        <span className="font-semibold text-slate-100">{value}/100</span>
      </div>
      <div className="h-2 rounded-full bg-white/10">
        <div
          className={cn('h-2 rounded-full bg-gradient-to-r', tone)}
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
          <stop stopColor="#38bdf8" />
          <stop offset="1" stopColor="#a78bfa" />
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
  if (level === 'stable') return <ShieldCheck className="h-5 w-5 text-emerald-300" />;
  if (level === 'heated') return <Flame className="h-5 w-5 text-amber-300" />;
  return <ShieldAlert className="h-5 w-5 text-rose-300" />;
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
    <div className="rounded-lg border border-white/10 bg-white/[0.055] p-4">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
          {label}
        </span>
        <Icon className="h-4 w-4 text-slate-400" />
      </div>
      <div className="text-2xl font-semibold text-slate-50">{value}</div>
      {sub ? <div className="mt-1 text-xs text-slate-500">{sub}</div> : null}
    </div>
  );
};

export const ModeBadge = ({ mode }: { mode: ModerationMode }) => (
  <Badge tone={modeTone(mode)}>{titleCase(mode)}</Badge>
);

export const TimeBadge = ({ label }: { label: string }) => (
  <span className="inline-flex items-center gap-1 text-xs text-slate-500">
    <Clock3 className="h-3.5 w-3.5" />
    {label}
  </span>
);
