import { CheckCircle2, Eye, ShieldCheck, UserRoundCheck } from 'lucide-react';
import type { UserRiskProfile } from '../../shared/types';
import { Badge, Button, EmptyState, Panel, RiskMeter } from '../components/ui';
import { titleCase } from '../lib/format';

export const RiskyUsers = ({
  users,
  selected,
  onSelect,
  onTrusted,
}: {
  users: UserRiskProfile[];
  selected?: UserRiskProfile | undefined;
  onSelect: (user: UserRiskProfile) => void;
  onTrusted: (user: UserRiskProfile) => void | Promise<unknown>;
}) => (
  <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
    <Panel title="Risky Users" eyebrow="Evidence-based, subreddit-scoped">
      <div className="space-y-3">
        {users.length ? (
          users.map((user) => (
            <button
              key={user.username}
              type="button"
              onClick={() => onSelect(user)}
              className="w-full rounded-lg border border-white/10 bg-white/[0.045] p-4 text-left transition hover:bg-white/[0.075]"
            >
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-slate-50">u/{user.username}</h3>
                    <Badge tone={user.riskLevel === 'critical' ? 'danger' : user.riskLevel === 'high' ? 'warn' : 'neutral'}>
                      {titleCase(user.riskLevel)}
                    </Badge>
                    {user.trusted ? <Badge tone="good">Trusted</Badge> : null}
                  </div>
                  <p className="mt-1 text-sm text-slate-400">{user.topReasons.join(' · ')}</p>
                </div>
                <div className="w-full md:w-56">
                  <RiskMeter value={user.riskScore} />
                </div>
              </div>
              <div className="mt-3 grid gap-2 text-xs text-slate-400 md:grid-cols-5">
                <span>{user.toxicFlags} toxic flags</span>
                <span>{user.warnings} warnings</span>
                <span>{user.removals} removals</span>
                <span>{user.duplicateFlags} duplicates</span>
                <span>{user.approvedSignals} positive signals</span>
              </div>
            </button>
          ))
        ) : (
          <EmptyState
            title="No risky user profiles"
            body="Profiles appear only when subreddit-scoped evidence accumulates."
          />
        )}
      </div>
    </Panel>

    <Panel title="User Profile" eyebrow="Fairness context">
      {selected ? (
        <div className="space-y-5">
          <div>
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-xl font-semibold">u/{selected.username}</h3>
              <Badge tone={selected.riskLevel === 'critical' ? 'danger' : selected.riskLevel === 'high' ? 'warn' : 'neutral'}>
                {selected.riskScore}/100
              </Badge>
            </div>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              Risk score is a moderation priority signal, not a permanent social-credit score.
            </p>
          </div>
          <RiskMeter value={selected.riskScore} />

          <div>
            <div className="mb-2 text-sm font-semibold text-slate-200">Why risky</div>
            <div className="space-y-2">
              {selected.topReasons.map((reason) => (
                <div key={reason} className="flex gap-2 text-sm text-slate-400">
                  <Eye className="mt-0.5 h-4 w-4 text-amber-300" />
                  {reason}
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-sm font-semibold text-slate-200">Positive signals</div>
            <div className="space-y-2">
              {selected.positiveSignals.map((signal) => (
                <div key={signal} className="flex gap-2 text-sm text-slate-400">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-300" />
                  {signal}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-violet-400/20 bg-violet-500/10 p-4">
            <div className="text-sm font-semibold text-violet-100">Recommendation</div>
            <p className="mt-1 text-sm leading-6 text-slate-300">{selected.recommendation}</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button tone="ai" title="Warn user">
              Warn
            </Button>
            <Button title="Open evidence">
              Open Evidence
            </Button>
            <Button title="Cooldown review">
              Cooldown
            </Button>
            <Button onClick={() => onTrusted(selected)} tone="good" title="Mark trusted">
              <UserRoundCheck className="h-4 w-4" />
              Trusted
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-white/10 bg-white/[0.04] p-5 text-sm leading-6 text-slate-400">
          <ShieldCheck className="mb-3 h-8 w-8 text-emerald-300" />
          Select a user to see risk reasons, positive signals, and reversible recommendations.
        </div>
      )}
    </Panel>
  </div>
);
