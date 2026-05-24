import { settings } from '@devvit/web/server';
import type { AiConfigStatus, SaveAiConfigRequest } from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import { jsonGet, jsonSet, nowIso } from '../storage/redisRepository';

export type AiConfig = {
  provider: 'groq' | 'openai' | 'fallback';
  model: string;
  groqKey?: string | undefined;
  openAiKey?: string | undefined;
  keySource: AiConfigStatus['keySource'];
  updatedAt?: string | undefined;
};

type StoredAiConfig = {
  provider?: 'groq' | 'openai';
  model?: string;
  groqKey?: string;
  openAiKey?: string;
  updatedAt?: string;
};

const setting = async (name: string) => {
  const value = await settings.get<string>(name).catch(() => undefined);
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
};

const normalizeProvider = (value?: string): AiConfig['provider'] => {
  if (value === 'openai') return 'openai';
  if (value === 'groq') return 'groq';
  return 'groq';
};

const getStoredAiConfig = async () => {
  const { subredditId } = getScope();
  return jsonGet<StoredAiConfig>(keys.aiConfig(subredditId), {});
};

export const getAiConfig = async (): Promise<AiConfig> => {
  const stored = await getStoredAiConfig();
  const settingsProvider = await setting('AI_PROVIDER');
  const settingsModel = await setting('AI_MODEL');
  const settingsGroqKey = await setting('GROQ_API_KEY');
  const settingsOpenAiKey = await setting('OPENAI_API_KEY');

  const provider = normalizeProvider(
    settingsProvider ?? stored.provider ?? process.env.AI_PROVIDER ?? 'groq'
  );
  const model =
    settingsModel ??
    stored.model ??
    process.env.AI_MODEL ??
    (provider === 'groq' ? 'llama-3.1-8b-instant' : 'gpt-4.1-mini');
  const groqKey = settingsGroqKey ?? stored.groqKey ?? process.env.GROQ_API_KEY;
  const openAiKey = settingsOpenAiKey ?? stored.openAiKey ?? process.env.OPENAI_API_KEY;
  const keySource: AiConfigStatus['keySource'] =
    settingsGroqKey || settingsOpenAiKey
      ? 'devvit_settings'
      : stored.groqKey || stored.openAiKey
        ? 'reddefence_settings'
        : process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY
          ? 'env'
          : 'none';

  return {
    provider,
    model,
    groqKey,
    openAiKey,
    keySource,
    updatedAt: stored.updatedAt,
  };
};

export const getAiConfigStatus = async (): Promise<AiConfigStatus> => {
  const config = await getAiConfig();
  const hasKey = Boolean(config.groqKey || config.openAiKey);

  return {
    provider: hasKey ? config.provider : 'fallback',
    model: config.model,
    hasGroqKey: Boolean(config.groqKey),
    hasOpenAiKey: Boolean(config.openAiKey),
    keySource: config.keySource,
    updatedAt: config.updatedAt,
  };
};

export const saveAiConfig = async (input: SaveAiConfigRequest) => {
  const current = await getStoredAiConfig();
  const provider = input.provider === 'openai' ? 'openai' : 'groq';
  const model =
    input.model?.trim() ||
    current.model ||
    (provider === 'groq' ? 'llama-3.1-8b-instant' : 'gpt-4.1-mini');
  const next: StoredAiConfig = {
    ...current,
    provider,
    model,
    updatedAt: nowIso(),
  };

  if (input.groqKey?.trim()) {
    next.groqKey = input.groqKey.trim();
  }
  if (input.openAiKey?.trim()) {
    next.openAiKey = input.openAiKey.trim();
  }

  const { subredditId } = getScope();
  await jsonSet(keys.aiConfig(subredditId), next);
  return getAiConfigStatus();
};
