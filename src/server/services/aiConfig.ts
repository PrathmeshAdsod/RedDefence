import { settings } from '@devvit/web/server';
import type { AiConfigStatus, SaveAiConfigRequest } from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import { jsonGet, jsonSet, nowIso } from '../storage/redisRepository';

export type AiConfig = {
  provider: 'gemini' | 'groq' | 'openai';
  model: string;
  geminiKey?: string | undefined;
  groqKey?: string | undefined;
  openAiKey?: string | undefined;
  keySource: AiConfigStatus['keySource'];
  updatedAt?: string | undefined;
};

type StoredAiConfig = {
  provider?: 'gemini' | 'groq' | 'openai';
  model?: string;
  geminiKey?: string;
  groqKey?: string;
  openAiKey?: string;
  updatedAt?: string;
};

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash-lite';
const DEFAULT_GROQ_MODEL = 'llama-3.1-8b-instant';
const DEFAULT_OPENAI_MODEL = 'gpt-4.1-mini';
const staleGroqDefaults = new Set(['llama-3.3-70b-versatile']);

const setting = async (name: string) => {
  const value = await settings.get<string>(name).catch(() => undefined);
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
};

const normalizeProvider = (value?: string): AiConfig['provider'] => {
  if (value === 'gemini') return 'gemini';
  if (value === 'openai') return 'openai';
  if (value === 'groq') return 'groq';
  return 'gemini';
};

const modelForProvider = (provider: AiConfig['provider'], value?: string) => {
  const model = value?.trim();
  if (provider === 'gemini') {
    if (!model || !model.startsWith('gemini-')) return DEFAULT_GEMINI_MODEL;
    return model;
  }
  if (provider === 'groq') {
    if (!model || staleGroqDefaults.has(model)) return DEFAULT_GROQ_MODEL;
    return model;
  }
  if (!model || model.startsWith('gemini-') || model.startsWith('llama-')) return DEFAULT_OPENAI_MODEL;
  return model;
};

const getStoredAiConfig = async () => {
  const { subredditId } = getScope();
  return jsonGet<StoredAiConfig>(keys.aiConfig(subredditId), {});
};

export const getAiConfig = async (): Promise<AiConfig> => {
  const stored = await getStoredAiConfig();
  const settingsProvider = await setting('AI_PROVIDER');
  const settingsModel = await setting('AI_MODEL');
  const settingsGeminiKey = await setting('GEMINI_API_KEY');
  const settingsGroqKey = await setting('GROQ_API_KEY');
  const settingsOpenAiKey = await setting('OPENAI_API_KEY');

  const provider = normalizeProvider(
    settingsProvider ?? stored.provider ?? process.env.AI_PROVIDER ?? 'gemini'
  );
  const model = modelForProvider(
    provider,
    settingsModel ?? stored.model ?? process.env.AI_MODEL
  );
  const geminiKey = settingsGeminiKey ?? stored.geminiKey ?? process.env.GEMINI_API_KEY;
  const groqKey = settingsGroqKey ?? stored.groqKey ?? process.env.GROQ_API_KEY;
  const openAiKey = settingsOpenAiKey ?? stored.openAiKey ?? process.env.OPENAI_API_KEY;
  const keySource: AiConfigStatus['keySource'] =
    settingsGeminiKey || settingsGroqKey || settingsOpenAiKey
      ? 'devvit_settings'
      : stored.geminiKey || stored.groqKey || stored.openAiKey
        ? 'reddefence_settings'
        : process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY
          ? 'env'
          : 'none';

  return {
    provider,
    model,
    geminiKey,
    groqKey,
    openAiKey,
    keySource,
    updatedAt: stored.updatedAt,
  };
};

export const getAiConfigStatus = async (): Promise<AiConfigStatus> => {
  const config = await getAiConfig();
  const activeProvider =
    config.provider === 'gemini' && config.geminiKey
      ? 'gemini'
      : config.provider === 'groq' && config.groqKey
      ? 'groq'
      : config.provider === 'openai' && config.openAiKey
        ? 'openai'
        : config.geminiKey
          ? 'gemini'
          : config.openAiKey
            ? 'openai'
            : config.provider === 'groq' && config.groqKey
              ? 'groq'
              : 'ai_unavailable';

  return {
    provider: activeProvider,
    model: config.model,
    hasGeminiKey: Boolean(config.geminiKey),
    hasGroqKey: Boolean(config.groqKey),
    hasOpenAiKey: Boolean(config.openAiKey),
    keySource: config.keySource,
    updatedAt: config.updatedAt,
  };
};

export const saveAiConfig = async (input: SaveAiConfigRequest) => {
  const current = await getStoredAiConfig();
  const provider = normalizeProvider(input.provider);
  const model = modelForProvider(provider, input.model ?? current.model);
  const next: StoredAiConfig = {
    ...current,
    provider,
    model,
    updatedAt: nowIso(),
  };

  if (input.geminiKey?.trim()) {
    next.geminiKey = input.geminiKey.trim();
  }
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
