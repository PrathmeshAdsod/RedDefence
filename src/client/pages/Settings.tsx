import type { ReactElement } from 'react';
import { useEffect, useState } from 'react';
import { Bot, Check, Database, KeyRound, Loader2, Save, ShieldCheck } from 'lucide-react';
import type { AiConfigStatus } from '../../shared/types';
import { api } from '../lib/api';
import { Badge, Button, Panel, cn } from '../components/ui';

const defaultStatus: AiConfigStatus = {
  provider: 'fallback',
  model: 'llama-3.1-8b-instant',
  hasGroqKey: false,
  hasOpenAiKey: false,
  keySource: 'none',
};

export const Settings = () => {
  const [status, setStatus] = useState<AiConfigStatus>(defaultStatus);
  const [provider, setProvider] = useState<'groq' | 'openai'>('groq');
  const [model, setModel] = useState('llama-3.1-8b-instant');
  const [groqKey, setGroqKey] = useState('');
  const [openAiKey, setOpenAiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void api
      .aiConfig()
      .then((next) => {
        if (!mounted) return;
        setStatus(next);
        setProvider(next.provider === 'openai' ? 'openai' : 'groq');
        setModel(next.model);
      })
      .catch((err) => {
        if (mounted) setError(err instanceof Error ? err.message : 'Could not load AI config');
      });
    return () => {
      mounted = false;
    };
  }, []);

  const save = async () => {
    setBusy(true);
    setSaved(false);
    setError(null);
    try {
      const next = await api.saveAiConfig({
        provider,
        model,
        groqKey,
        openAiKey,
      });
      setStatus(next);
      setGroqKey('');
      setOpenAiKey('');
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save AI config');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
      <Panel title="AI Provider" eyebrow="Server-side config">
        <div className="grid gap-4">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="grid gap-2 text-sm text-slate-300">
              Provider
              <select
                value={provider}
                onChange={(event) => setProvider(event.target.value as 'groq' | 'openai')}
                className={fieldClass}
              >
                <option value="groq">Groq</option>
                <option value="openai">OpenAI</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm text-slate-300">
              Model
              <input
                value={model}
                onChange={(event) => setModel(event.target.value)}
                className={fieldClass}
                placeholder="llama-3.1-8b-instant"
              />
            </label>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <label className="grid gap-2 text-sm text-slate-300">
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
            <label className="grid gap-2 text-sm text-slate-300">
              OpenAI API key
              <input
                value={openAiKey}
                onChange={(event) => setOpenAiKey(event.target.value)}
                className={fieldClass}
                placeholder={status.hasOpenAiKey ? 'OpenAI key already stored' : 'Optional fallback key'}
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
            {saved ? (
              <span className="inline-flex items-center gap-2 text-sm text-emerald-200">
                <Check className="h-4 w-4" />
                Saved
              </span>
            ) : null}
            {error ? <span className="text-sm text-rose-200">{error}</span> : null}
          </div>
        </div>
      </Panel>

      <Panel title="System Status" eyebrow="Production posture">
        <div className="grid gap-3 md:grid-cols-2">
          <Status icon={<Database />} label="Storage" value="Devvit Redis" tone="good" />
          <Status
            icon={<Bot />}
            label="AI"
            value={status.provider === 'fallback' ? 'Fallback active' : `${status.provider} ready`}
            tone={status.provider === 'fallback' ? 'warn' : 'ai'}
          />
          <Status icon={<ShieldCheck />} label="Safety" value="Rollback on every action" tone="good" />
          <Status
            icon={<KeyRound />}
            label="Secrets"
            value={status.keySource === 'none' ? 'No key stored' : status.keySource.replace(/_/g, ' ')}
            tone={status.keySource === 'none' ? 'warn' : 'neutral'}
          />
        </div>
      </Panel>

      <Panel title="Moderator Safety Rules" eyebrow="Non-negotiables" className="xl:col-span-2">
        <div className="grid gap-2 text-sm leading-6 text-slate-300 md:grid-cols-2">
          <p>No automatic permanent bans in MVP.</p>
          <p>No cross-subreddit tracking or private identity inference.</p>
          <p>No hidden punishment and no irreversible actions.</p>
          <p>Every automated action requires risk score, confidence, rule, evidence, audit, and rollback.</p>
        </div>
      </Panel>
    </div>
  );
};

const fieldClass = cn(
  'min-h-10 rounded-md border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 outline-none transition',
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
  <div className="rounded-lg border border-white/10 bg-white/[0.045] p-4">
    <div className="mb-3 flex items-center gap-2 text-slate-300">{icon}{label}</div>
    <Badge tone={tone}>{value}</Badge>
  </div>
);
