import type { ContentDecision, UserRiskProfile } from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import {
  clamp,
  getHashEntity,
  listHashEntities,
  nowIso,
  saveHashEntity,
} from '../storage/redisRepository';

const riskLevel = (score: number): UserRiskProfile['riskLevel'] => {
  if (score >= 88) return 'critical';
  if (score >= 70) return 'high';
  if (score >= 40) return 'medium';
  return 'low';
};

const buildRecommendation = (profile: UserRiskProfile) => {
  if (profile.trusted) return 'Trusted by moderators — observe only unless new severe evidence appears';
  if (profile.cooldownUntil && new Date(profile.cooldownUntil) > new Date()) {
    return `On moderation cooldown until ${new Date(profile.cooldownUntil).toLocaleTimeString()} — all content receives closer scrutiny`;
  }
  if (profile.riskScore >= 88) return 'Immediate review + temporary cooldown consideration';
  if (profile.riskScore >= 70) return 'Final warning + monitor current heated threads';
  if (profile.riskScore >= 40) return 'Soft warning if behavior repeats';
  return 'No action needed';
};

const scoreFromSignals = ({
  toxicFlags,
  duplicateFlags,
  warnings,
  ignoredWarnings,
  removals,
  approvedSignals,
  trusted,
}: Pick<
  UserRiskProfile,
  | 'toxicFlags'
  | 'duplicateFlags'
  | 'warnings'
  | 'ignoredWarnings'
  | 'removals'
  | 'approvedSignals'
  | 'trusted'
>) => {
  const positiveDiscount = Math.min(20, approvedSignals * 2);
  const trustedDiscount = trusted ? 50 : 0;
  return clamp(
    toxicFlags * 25 +
      duplicateFlags * 20 +
      Math.max(0, warnings - 1) * 12 +
      ignoredWarnings * 15 +
      removals * 10 -
      positiveDiscount -
      trustedDiscount
  );
};

const topReasonsFromSignals = (profile: UserRiskProfile) => {
  return [
    profile.toxicFlags ? `${profile.toxicFlags} toxic or aggressive flags` : undefined,
    profile.duplicateFlags
      ? `${profile.duplicateFlags} duplicate/spam behavior signals`
      : undefined,
    profile.warnings ? `${profile.warnings} warnings sent` : undefined,
    profile.removals ? `${profile.removals} removals tied to evidence` : undefined,
    profile.ignoredWarnings
      ? `${profile.ignoredWarnings} possible ignored warnings`
      : undefined,
    profile.cooldownUntil && new Date(profile.cooldownUntil) > new Date()
      ? 'Currently on moderation cooldown'
      : undefined,
  ].filter((reason): reason is string => Boolean(reason));
};

const finalizeProfile = (profile: UserRiskProfile): UserRiskProfile => {
  const riskScore = scoreFromSignals(profile);
  const next: UserRiskProfile = {
    ...profile,
    riskScore,
    riskLevel: riskLevel(riskScore),
    topReasons: topReasonsFromSignals(profile),
    updatedAt: nowIso(),
  };
  next.topReasons = next.topReasons.length ? next.topReasons : ['No sustained risky pattern'];
  next.recommendation = buildRecommendation(next);
  return next;
};

export const getUserProfile = async (username: string) => {
  const { subredditId } = getScope();
  return getHashEntity<UserRiskProfile>(keys.users(subredditId), username.toLowerCase());
};

export const listRiskyUsers = async (limit = 50) => {
  const { subredditId } = getScope();
  return listHashEntities<UserRiskProfile>(
    keys.users(subredditId),
    keys.usersIndex(subredditId),
    limit
  );
};

export const updateUserRisk = async (decision: ContentDecision) => {
  const { subredditId } = getScope();
  const usernameKey = decision.author.toLowerCase();
  const existing = await getUserProfile(decision.author);
  const isToxic = decision.riskScore >= 65 && decision.category !== 'rule_question';
  const isDuplicate = Boolean(decision.duplicateClusterId) || decision.category.includes('duplicate');
  const removal = decision.actionTaken.includes('remove') ? 1 : 0;
  const warning = decision.actionTaken.includes('warn') ? 1 : 0;

  const nextBase: UserRiskProfile = existing ?? {
    username: decision.author,
    subredditId,
    riskScore: 8,
    riskLevel: 'low',
    toxicFlags: 0,
    duplicateFlags: 0,
    warnings: 0,
    removals: 0,
    ignoredWarnings: 0,
    approvedSignals: 6,
    positiveSignals: ['Normal prior participation not treated as suspicious'],
    topReasons: [],
    recommendation: 'No action needed',
    trusted: false,
    updatedAt: nowIso(),
  };

  const toxicFlags = nextBase.toxicFlags + (isToxic ? 1 : 0);
  const duplicateFlags = nextBase.duplicateFlags + (isDuplicate ? 1 : 0);
  const warnings = nextBase.warnings + warning;
  const removals = nextBase.removals + removal;
  const ignoredWarnings =
    warnings > 1 && (isToxic || isDuplicate)
      ? nextBase.ignoredWarnings + Math.max(0, warning ? 0 : 1)
      : nextBase.ignoredWarnings;

  const next = finalizeProfile({
    ...nextBase,
    toxicFlags,
    duplicateFlags,
    warnings,
    removals,
    ignoredWarnings,
    positiveSignals: nextBase.trusted
      ? ['Moderator trusted mark', ...nextBase.positiveSignals.filter((signal) => signal !== 'Moderator trusted mark')]
      : nextBase.positiveSignals,
    lastActionAt: decision.createdAt,
  });

  await saveHashEntity(
    keys.users(subredditId),
    keys.usersIndex(subredditId),
    usernameKey,
    next,
    next.riskScore
  );
  return next;
};

export const recordUserAction = async (
  decision: ContentDecision,
  action: 'warn' | 'remove' | 'mark_safe' | 'false_positive' | 'rollback'
) => {
  const { subredditId } = getScope();
  const existing = await getUserProfile(decision.author);
  const base =
    existing ??
    (await updateUserRisk({
      ...decision,
      actionTaken: 'review_queue',
      status: 'review',
    }));

  const next = finalizeProfile({
    ...base,
    warnings: base.warnings + (action === 'warn' ? 1 : 0),
    removals: base.removals + (action === 'remove' ? 1 : 0),
    approvedSignals:
      action === 'mark_safe' || action === 'false_positive' || action === 'rollback'
        ? base.approvedSignals + 2
        : base.approvedSignals,
    positiveSignals:
      action === 'mark_safe' || action === 'false_positive' || action === 'rollback'
        ? Array.from(new Set(['Moderator corrected the signal', ...base.positiveSignals]))
        : base.positiveSignals,
    lastActionAt: nowIso(),
  });

  await saveHashEntity(
    keys.users(subredditId),
    keys.usersIndex(subredditId),
    decision.author.toLowerCase(),
    next,
    next.riskScore
  );
  return next;
};

export const markTrusted = async (username: string, trusted = true) => {
  const { subredditId } = getScope();
  const existing = await getUserProfile(username);
  if (!existing) return undefined;

  const next: UserRiskProfile = {
    ...existing,
    trusted,
    riskScore: trusted ? Math.max(0, existing.riskScore - 50) : existing.riskScore,
    riskLevel: trusted ? 'low' : riskLevel(existing.riskScore),
    positiveSignals: trusted
      ? Array.from(new Set(['Moderator trusted mark', ...existing.positiveSignals]))
      : existing.positiveSignals.filter((signal) => signal !== 'Moderator trusted mark'),
    updatedAt: nowIso(),
  };
  next.recommendation = buildRecommendation(next);

  await saveHashEntity(
    keys.users(subredditId),
    keys.usersIndex(subredditId),
    username.toLowerCase(),
    next,
    next.riskScore
  );
  return next;
};

// Cooldown: temporarily increase scrutiny on a user for N minutes
export const applyUserCooldown = async (username: string, durationMinutes = 60): Promise<UserRiskProfile | undefined> => {
  const { subredditId } = getScope();
  const existing = await getUserProfile(username);
  if (!existing) return undefined;

  const cooldownUntil = new Date(Date.now() + durationMinutes * 60_000).toISOString();
  const next: UserRiskProfile = {
    ...existing,
    cooldownUntil,
    updatedAt: nowIso(),
  };
  next.recommendation = buildRecommendation(next);

  await saveHashEntity(
    keys.users(subredditId),
    keys.usersIndex(subredditId),
    username.toLowerCase(),
    next,
    next.riskScore
  );
  return next;
};

// Check if user is currently on cooldown
export const isUserOnCooldown = (profile: UserRiskProfile): boolean => {
  if (!profile.cooldownUntil) return false;
  return new Date(profile.cooldownUntil) > new Date();
};
