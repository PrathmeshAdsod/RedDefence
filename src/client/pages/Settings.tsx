import type { ReactElement } from 'react';
import { useEffect, useState } from 'react';
import { Bot, Check, Database, KeyRound, Loader2, Save, ShieldCheck, TestTube } from 'lucide-react';
import type { AiConfigStatus } from '../../shared/types';
import { api } from '../lib/api';
import { Badge, Button, Panel, cn } from '../components/ui';
import { aiProviderLabel } from '../lib/format';

const GROQ_MODELS = [
  'llama-3.1-8b-instant',
];

const GEMINI_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
];

const OPENAI_MODELS = [
  'gpt-4.1-mini',
  'gpt-4o',
  'gpt-4o-mini',
  'gpt-4-turbo',
  'gpt-3.5-turbo',
];

const defaultStatus: AiConfigStatus = {
  provider: 'ai_unavailable',
  model: 'gemini-2.5-flash-lite',
  hasGeminiKey: false,
  hasGroqKey: false,
  hasOpenAiKey: false,
  keySource: 'none',
};

export const Settings = () => {
  const [status, setStatus] = useState<AiConfigStatus>(defaultStatus);
  const [provider, setProvider] = useState<'gemini' | 'groq' | 'openai'>('gemini');
  const [model, setModel] = useState('gemini-2.5-flash-lite');
  const [customModel, setCustomModel] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [groqKey, setGroqKey] = useState('');
  const [openAiKey, setOpenAiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void api
      .aiConfig()
      .then((next) => {
        if (!mounted) return;
        setStatus(next);
        setProvider(
          next.provider === 'openai' ? 'openai' : next.provider === 'groq' ? 'groq' : 'gemini'
        );
        const isKnownModel =
          GEMINI_MODELS.includes(next.model) ||
          GROQ_MODELS.includes(next.model) ||
          OPENAI_MODELS.includes(next.model);
        if (isKnownModel) {
          setModel(next.model);
        } else {
          setModel('custom');
          setCustomModel(next.model);
        }
      })
      .catch((err) => {
        if (mounted) setError(err instanceof Error ? err.message : 'Could not load AI config');
      });
    return () => {
      mounted = false;
    };
  }, []);

  const effectiveModel = model === 'custom' ? customModel : model;
  const modelOptions =
    provider === 'gemini' ? GEMINI_MODELS : provider === 'groq' ? GROQ_MODELS : OPENAI_MODELS;

  const save = async () => {
    setBusy(true);
    setSaved(false);
    setError(null);
    try {
      const next = await api.saveAiConfig({
        provider,
        model: effectiveModel,
        geminiKey,
        groqKey,
        openAiKey,
      });
      setStatus(next);
      setGeminiKey('');
      setGroqKey('');
      setOpenAiKey('');
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save AI config');
    } finally {
      setBusy(false);
    }
  };

  const testConnection = async () => {
    setTestBusy(true);
    setTestResult(null);
    try {
      const result = await api.testAiConfig();
      setTestResult({
        ok: result.ok,
        message: result.ok
          ? `Connected to ${aiProviderLabel(result.provider)} with ${result.model}: ${result.message}`
          : `AI test failed (${result.configuredProvider}, ${result.model}, ${result.keySource}): ${result.message}`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Connection test failed',
      });
    } finally {
      setTestBusy(false);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
      <Panel title="AI Provider" eyebrow="Server-side config">
        <div className="grid gap-4">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="grid gap-2 text-sm text-zinc-300">
              Provider
              <select
                value={provider}
                onChange={(event) => {
                  const p = event.target.value as 'gemini' | 'groq' | 'openai';
                  setProvider(p);
                  setModel(
                    p === 'gemini'
                      ? (GEMINI_MODELS[0] ?? 'gemini-2.5-flash-lite')
                      : p === 'groq'
                        ? (GROQ_MODELS[0] ?? 'llama-3.1-8b-instant')
                        : (OPENAI_MODELS[0] ?? 'gpt-4.1-mini')
                  );
                }}
                className={fieldClass}
              >
                <option value="gemini">Gemini (Devvit allowed)</option>
                <option value="groq">Groq (blocked unless Reddit approves)</option>
                <option value="openai">OpenAI</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm text-zinc-300">
              Model
              <select
                value={model}
                onChange={(event) => setModel(event.target.value)}
                className={fieldClass}
              >
                {modelOptions.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
                <option value="custom">Custom model...</option>
              </select>
            </label>
          </div>

          {model === 'custom' && (
            <label className="grid gap-2 text-sm text-zinc-300">
              Custom model name
              <input
                value={customModel}
                onChange={(event) => setCustomModel(event.target.value)}
                className={fieldClass}
                placeholder="e.g. gemini-2.5-flash-lite"
              />
            </label>
          )}

          <div className="grid gap-3 md:grid-cols-3">
            <label className="grid gap-2 text-sm text-zinc-300">
              Gemini API key
              <input
                value={geminiKey}
                onChange={(event) => setGeminiKey(event.target.value)}
                className={fieldClass}
                placeholder={status.hasGeminiKey ? 'Gemini key already stored' : 'Paste Gemini key'}
                type="password"
                autoComplete="off"
              />
            </label>
            <label className="grid gap-2 text-sm text-zinc-300">
              Groq API key
              <input
                value={groqKey}
                onChange={(event) => setGroqKey(event.target.value)}
                className={fieldClass}
                placeholder={status.hasGroqKey ? 'Groq key already stored' : 'Paste Groq key'}
                type="password"
                autoComplete="off"
              />
            </label>
            <label className="grid gap-2 text-sm text-zinc-300">
              OpenAI API key
              <input
                value={openAiKey}
                onChange={(event) => setOpenAiKey(event.target.value)}
                className={fieldClass}
                placeholder={status.hasOpenAiKey ? 'OpenAI key already stored' : 'Optional secondary key'}
                type="password"
                autoComplete="off"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={save} disabled={busy} tone="ai">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save AI Config
            </Button>
            <Button onClick={testConnection} disabled={testBusy}>
              {testBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <TestTube className="h-4 w-4" />}
              Test Connection
            </Button>
            {saved ? (
              <span className="inline-flex items-center gap-2 text-sm text-sky-100">
                <Check className="h-4 w-4" />
                Saved
              </span>
            ) : null}
            {error ? <span className="text-sm text-zinc-200">{error}</span> : null}
          </div>

          {testResult && (
            <div className={`rounded-md border p-3 text-sm ${testResult.ok ? 'border-emerald-400/30 bg-emerald-400/[0.05] text-emerald-300' : 'border-white/15 bg-white/[0.035] text-zinc-300'}`}>
              {testResult.message}
            </div>
          )}
        </div>
      </Panel>

      <Panel title="System Status" eyebrow="Production posture">
        <div className="grid gap-3 md:grid-cols-2">
          <Status icon={<Database />} label="Storage" value="Devvit Redis" tone="good" />
          <Status
            icon={<Bot />}
            label="AI"
            value={status.provider === 'ai_unavailable' ? 'Connect Gemini key' : `${aiProviderLabel(status.provider)} ready`}
            tone={status.provider === 'ai_unavailable' ? 'warn' : 'ai'}
          />
          <Status icon={<ShieldCheck />} label="Safety" value="Rollback on every action" tone="good" />
          <Status
            icon={<KeyRound />}
            label="Secrets"
            value={status.keySource === 'none' ? 'No key stored' : status.keySource.replace(/_/g, ' ')}
            tone={status.keySource === 'none' ? 'warn' : 'neutral'}
          />
        </div>

        {status.updatedAt && (
          <p className="mt-3 text-xs text-zinc-500">
            Config last updated: {new Date(status.updatedAt).toLocaleString()}
          </p>
        )}
      </Panel>

      <Panel title="Moderator Safety Rules" eyebrow="Non-negotiables" className="xl:col-span-2">
        <div className="grid gap-2 text-sm leading-6 text-zinc-300 md:grid-cols-2">
          <p>No automatic permanent bans — ever.</p>
          <p>No cross-subreddit tracking or private identity inference.</p>
          <p>No hidden punishment and no irreversible actions.</p>
          <p>Every automated action requires risk score, confidence, rule, evidence, audit, and rollback.</p>
          <p>All comments are processed only once — duplicates are skipped after first analysis.</p>
          <p>Emergency Shield auto-expires — no indefinite lockdown states.</p>
        </div>
      </Panel>
    </div>
  );
};

const fieldClass = cn(
  'rd-focus min-h-10 rounded-md border border-white/10 bg-black/80 px-3 py-2 text-sm text-zinc-100 outline-none transition',
  'focus:border-sky-300/50 focus:ring-2 focus:ring-sky-300/15'
);

const Status = ({
  icon,
  label,
  value,
  tone,
}: {
  icon: ReactElement;
  label: string;
  value: string;
  tone: 'good' | 'ai' | 'neutral' | 'warn';
}) => (
  <div className="rounded-lg border border-white/10 bg-white/[0.035] p-4">
    <div className="mb-3 flex items-center gap-2 text-zinc-300">{icon}{label}</div>
    <Badge tone={tone}>{value}</Badge>
  </div>
);
