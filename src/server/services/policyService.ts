import type {
  EmergencyShieldState,
  ModerationMode,
  PolicyConfig,
  ShadowPreview,
} from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import { jsonGet, jsonSet, nowIso } from '../storage/redisRepository';
import { listDecisions } from './decisionService';

export const defaultPolicy = (subredditId: string): PolicyConfig => ({
  subredditId,
  mode: 'assist',
  toxicityAutoRemoveThreshold: 95,
  warningThreshold: 68,
  duplicateAutoRemoveThreshold: 92,
  ruleQuestionAutoReplyThreshold: 90,
  warningCooldownMinutes: 30,
  emergencyShieldDurationMinutes: 30,
  communityPreset: 'sports',
  tone: 'balanced',
  strictnessPreset: 'standard',
  civilityReminderEnabled: true,
  updatedAt: nowIso(),
});

export const getPolicy = async () => {
  const { subredditId } = getScope();
  const policy = await jsonGet(keys.policy(subredditId), defaultPolicy(subredditId));
  if (policy.mode === 'warn' || policy.mode === 'autopilot' || policy.mode === 'emergency') {
    return {
      ...policy,
      mode: 'assist' as ModerationMode,
    };
  }
  return policy;
};

export const savePolicy = async (partial: Partial<PolicyConfig>) => {
  const current = await getPolicy();
  const requestedMode = partial.mode;
  const safeMode: ModerationMode | undefined =
    requestedMode === 'warn' || requestedMode === 'autopilot' || requestedMode === 'emergency'
      ? 'assist'
      : requestedMode;
  const next: PolicyConfig = {
    ...current,
    ...partial,
    ...(safeMode ? { mode: safeMode } : {}),
    subredditId: current.subredditId,
    updatedAt: nowIso(),
  };
  await jsonSet(keys.policy(current.subredditId), next);
  return next;
};

export const getEmergencyShield = async () => {
  const { subredditId } = getScope();
  const state = await jsonGet<EmergencyShieldState>(keys.emergency(subredditId), {
    active: false,
    durationMinutes: 30,
    actionsTaken: 0,
  });

  if (state.active && state.expiresAt && new Date(state.expiresAt).getTime() <= Date.now()) {
    const expired: EmergencyShieldState = {
      ...state,
      active: false,
    };
    await jsonSet(keys.emergency(subredditId), expired);
    await savePolicy({ mode: 'assist' });
    return expired;
  }

  return state;
};

export const activateEmergencyShield = async (durationMinutes?: number) => {
  const policy = await getPolicy();
  const minutes = durationMinutes ?? policy.emergencyShieldDurationMinutes;
  const activatedAt = nowIso();
  const expiresAt = new Date(Date.now() + minutes * 60_000).toISOString();
  const state: EmergencyShieldState = {
    active: true,
    activatedAt,
    expiresAt,
    durationMinutes: minutes,
    incidentId: `incident_${Date.now().toString(36)}`,
    actionsTaken: 0,
  };
  await jsonSet(keys.emergency(policy.subredditId), state);
  await savePolicy({ mode: 'emergency' });
  return state;
};

export const deactivateEmergencyShield = async () => {
  const policy = await getPolicy();
  const state = await getEmergencyShield();
  const next: EmergencyShieldState = { ...state, active: false };
  await jsonSet(keys.emergency(policy.subredditId), next);
  await savePolicy({ mode: 'assist' });
  return next;
};

// Shadow preview uses real stored decisions instead of math estimates
export const buildShadowPreview = async (): Promise<ShadowPreview> => {
  const policy = await getPolicy();
  const decisions = await listDecisions(500);

  if (decisions.length === 0) {
    // Fallback to estimate-based preview when no data yet
    const strictnessBias =
      policy.strictnessPreset === 'strict'
        ? 1.25
        : policy.strictnessPreset === 'shadow'
          ? 0.72
          : policy.tone === 'strict'
            ? 1.15
            : policy.tone === 'relaxed'
              ? 0.82
              : 1;
    return {
      sampleSize: 0,
      wouldRemove: Math.round((100 - policy.toxicityAutoRemoveThreshold) * 2.4 * strictnessBias),
      wouldWarn: Math.round((100 - policy.warningThreshold) * 1.7 * strictnessBias),
      wouldReview: Math.round((policy.toxicityAutoRemoveThreshold - policy.warningThreshold) * 1.1),
      wouldAnswer: Math.round((100 - policy.ruleQuestionAutoReplyThreshold) * 1.2 + 12),
      estimatedHoursSaved: Number((3.8 * strictnessBias + 0.9).toFixed(1)),
    };
  }

  // Use real decisions to calculate what WOULD happen with current thresholds
  const nonRuleQuestions = decisions.filter(d => d.category !== 'rule_question');
  const wouldRemove = nonRuleQuestions.filter(
    d => d.riskScore >= policy.toxicityAutoRemoveThreshold && d.confidence >= 0.88
  ).length;
  const wouldWarn = nonRuleQuestions.filter(
    d => d.riskScore >= policy.warningThreshold &&
      d.riskScore < policy.toxicityAutoRemoveThreshold &&
      d.confidence >= 0.70
  ).length;
  const wouldReview = decisions.filter(
    d => d.riskScore >= 40 && d.riskScore < policy.warningThreshold
  ).length;
  const ruleQuestions = decisions.filter(d => d.category === 'rule_question');
  const wouldAnswer = ruleQuestions.filter(
    d => (d.confidence * 100) >= policy.ruleQuestionAutoReplyThreshold
  ).length;

  const estimatedHoursSaved = Number(
    (wouldRemove * 0.055 + wouldWarn * 0.035 + wouldReview * 0.015 + wouldAnswer * 0.025).toFixed(1)
  );

  return {
    sampleSize: decisions.length,
    wouldRemove,
    wouldWarn,
    wouldReview,
    wouldAnswer,
    estimatedHoursSaved,
  };
};
