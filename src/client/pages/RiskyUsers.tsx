import { CheckCircle2, Clock, Eye, MessageSquareReply, ShieldCheck, UserRoundCheck } from 'lucide-react';
import type { UserRiskProfile } from '../../shared/types';
import { Badge, Button, EmptyState, Panel, RiskMeter } from '../components/ui';
import { formatCountdown, titleCase } from '../lib/format';

export const RiskyUsers = ({
  users,
  selected,
  onSelect,
  onTrusted,
  onWarn,
  onCooldown,
}: {
  users: UserRiskProfile[];
  selected?: UserRiskProfile | undefined;
  onSelect: (user: UserRiskProfile) => void;
  onTrusted: (user: UserRiskProfile) => void | Promise<unknown>;
  onWarn: (user: UserRiskProfile) => void | Promise<unknown>;
  onCooldown: (user: UserRiskProfile, durationMinutes?: number) => void | Promise<unknown>;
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
              className="rd-focus w-full rounded-lg border border-white/10 bg-[#0a0a0b]/78 p-4 text-left transition duration-200 hover:border-white/18 hover:bg-white/[0.04]"
            >
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-zinc-50">u/{user.username}</h3>
                    <Badge tone={user.riskLevel === 'critical' ? 'danger' : user.riskLevel === 'high' ? 'warn' : 'neutral'}>
                      {titleCase(user.riskLevel)}
                    </Badge>
                    {user.trusted ? <Badge tone="good">Trusted</Badge> : null}
                    {user.cooldownUntil && new Date(user.cooldownUntil) > new Date() ? (
                      <Badge tone="warn">
                        <Clock className="h-3 w-3" />
                        Cooldown {formatCountdown(user.cooldownUntil)}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm text-zinc-400">{user.topReasons.join(' · ')}</p>
                </div>
                <div className="w-full md:w-56">
                  <RiskMeter value={user.riskScore} />
                </div>
              </div>
              <div className="mt-3 grid gap-2 text-xs text-zinc-400 md:grid-cols-5">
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
            <p className="mt-2 text-sm leading-6 text-zinc-400">
              Risk score is a moderation priority signal, not a permanent social-credit score.
            </p>
          </div>
          <RiskMeter value={selected.riskScore} />

          {selected.cooldownUntil && new Date(selected.cooldownUntil) > new Date() && (
            <div className="rounded-lg border border-white/15 bg-white/[0.035] p-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                <Clock className="h-4 w-4 text-sky-200" />
                On Cooldown
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                Expires in {formatCountdown(selected.cooldownUntil)} — elevated scrutiny active
              </p>
            </div>
          )}

          <div>
            <div className="mb-2 text-sm font-semibold text-zinc-200">Why risky</div>
            <div className="space-y-2">
              {selected.topReasons.map((reason) => (
                <div key={reason} className="flex gap-2 text-sm text-zinc-400">
                  <Eye className="mt-0.5 h-4 w-4 text-sky-200" />
                  {reason}
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-sm font-semibold text-zinc-200">Positive signals</div>
            <div className="space-y-2">
              {selected.positiveSignals.map((signal) => (
                <div key={signal} className="flex gap-2 text-sm text-zinc-400">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 text-sky-200" />
                  {signal}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-sky-300/20 bg-sky-400/[0.055] p-4">
            <div className="text-sm font-semibold text-sky-100">Recommendation</div>
            <p className="mt-1 text-sm leading-6 text-zinc-300">{selected.recommendation}</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              tone="ai"
              title="Drop a warning on user's last flagged content"
              onClick={() => onWarn(selected)}
            >
              <MessageSquareReply className="h-4 w-4" />
              Warn
            </Button>
            <Button
              title="Apply 60-minute cooldown (elevated scrutiny)"
              onClick={() => onCooldown(selected, 60)}
            >
              <Clock className="h-4 w-4" />
              Cooldown 1h
            </Button>
            <Button
              title="Apply 24-hour cooldown"
              onClick={() => onCooldown(selected, 24 * 60)}
            >
              <Clock className="h-4 w-4" />
              Cooldown 24h
            </Button>
            <Button onClick={() => onTrusted(selected)} tone="good" title="Mark trusted">
              <UserRoundCheck className="h-4 w-4" />
              Trusted
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-white/10 bg-white/[0.035] p-5 text-sm leading-6 text-zinc-400">
          <ShieldCheck className="mb-3 h-8 w-8 text-sky-200" />
          Select a user to see risk reasons, positive signals, and reversible recommendations.
        </div>
      )}
    </Panel>
  </div>
);
