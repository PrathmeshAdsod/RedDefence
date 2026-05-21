import type {
  EmergencyShieldState,
  PolicyConfig,
  ShadowPreview,
} from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import { jsonGet, jsonSet, nowIso } from '../storage/redisRepository';

export const defaultPolicy = (subredditId: string): PolicyConfig => ({
  subredditId,
  mode: 'assist',
  toxicityAutoRemoveThreshold: 92,
  warningThreshold: 65,
  duplicateAutoRemoveThreshold: 90,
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
  return jsonGet(keys.policy(subredditId), defaultPolicy(subredditId));
};

export const savePolicy = async (partial: Partial<PolicyConfig>) => {
  const current = await getPolicy();
  const next: PolicyConfig = {
    ...current,
    ...partial,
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

export const buildShadowPreview = async (): Promise<ShadowPreview> => {
  const policy = await getPolicy();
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
    sampleSize: 1000,
    wouldRemove: Math.round((100 - policy.toxicityAutoRemoveThreshold) * 2.4 * strictnessBias),
    wouldWarn: Math.round((100 - policy.warningThreshold) * 1.7 * strictnessBias),
    wouldReview: Math.round((policy.toxicityAutoRemoveThreshold - policy.warningThreshold) * 1.1),
    wouldAnswer: Math.round((100 - policy.ruleQuestionAutoReplyThreshold) * 1.2 + 12),
    estimatedHoursSaved: Number((3.8 * strictnessBias + 0.9).toFixed(1)),
  };
};
