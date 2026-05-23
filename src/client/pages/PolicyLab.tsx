import { Save, ShieldAlert } from 'lucide-react';
import type { PolicyConfig, ShadowPreview } from '../../shared/types';
import { Badge, Button, Panel } from '../components/ui';
import { titleCase } from '../lib/format';

const modes: PolicyConfig['mode'][] = ['observe', 'assist', 'warn', 'autopilot', 'emergency'];
const presets: PolicyConfig['communityPreset'][] = ['sports', 'news', 'support', 'meme', 'career', 'custom'];
const tones: PolicyConfig['tone'][] = ['strict', 'balanced', 'relaxed'];

export const PolicyLab = ({
  policy,
  preview,
  onChange,
  onSave,
}: {
  policy: PolicyConfig;
  preview: ShadowPreview;
  onChange: (policy: PolicyConfig) => void;
  onSave: () => void;
}) => {
  const set = <K extends keyof PolicyConfig>(key: K, value: PolicyConfig[K]) =>
    onChange({ ...policy, [key]: value });

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
      <Panel
        title="Policy Lab"
        eyebrow="Autonomous when confident, assistive when unclear"
        action={
          <Button onClick={onSave} tone="good" title="Save policy">
            <Save className="h-4 w-4" />
            Save
          </Button>
        }
      >
        <div className="space-y-6">
          <div>
            <div className="mb-3 text-sm font-semibold text-slate-200">Moderation mode</div>
            <div className="grid gap-2 md:grid-cols-5">
              {modes.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => set('mode', mode)}
                  className={`rounded-md border px-3 py-3 text-sm font-semibold transition ${
                    policy.mode === mode
                      ? 'border-sky-300/55 bg-sky-500/15 text-sky-50 shadow-[0_0_28px_rgba(14,165,233,0.12)]'
                      : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                  }`}
                >
                  {titleCase(mode)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Slider label="Auto-remove toxicity threshold" value={policy.toxicityAutoRemoveThreshold} onChange={(value) => set('toxicityAutoRemoveThreshold', value)} />
            <Slider label="Warning threshold" value={policy.warningThreshold} onChange={(value) => set('warningThreshold', value)} />
            <Slider label="Duplicate auto-remove threshold" value={policy.duplicateAutoRemoveThreshold} onChange={(value) => set('duplicateAutoRemoveThreshold', value)} />
            <Slider label="Rule question auto-reply threshold" value={policy.ruleQuestionAutoReplyThreshold} onChange={(value) => set('ruleQuestionAutoReplyThreshold', value)} />
            <Slider label="Warning cooldown minutes" value={policy.warningCooldownMinutes} min={5} max={180} onChange={(value) => set('warningCooldownMinutes', value)} />
            <Slider label="Emergency shield duration" value={policy.emergencyShieldDurationMinutes} min={5} max={120} onChange={(value) => set('emergencyShieldDurationMinutes', value)} />
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <Select label="Community preset" value={policy.communityPreset} options={presets} onChange={(value) => set('communityPreset', value as PolicyConfig['communityPreset'])} />
            <Select label="Tone" value={policy.tone} options={tones} onChange={(value) => set('tone', value as PolicyConfig['tone'])} />
            <Select label="Strictness" value={policy.strictnessPreset} options={['shadow', 'standard', 'strict', 'custom']} onChange={(value) => set('strictnessPreset', value as PolicyConfig['strictnessPreset'])} />
          </div>

          <label className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.045] p-4">
            <div>
              <div className="font-semibold text-slate-100">Civility reminder drafts</div>
              <div className="text-sm text-slate-500">Prepare thread reminders during raids without hiding context.</div>
            </div>
            <input
              type="checkbox"
              checked={policy.civilityReminderEnabled}
              onChange={(event) => set('civilityReminderEnabled', event.target.checked)}
              className="h-5 w-5 accent-sky-500"
            />
          </label>
        </div>
      </Panel>

      <Panel title="Shadow Mode Preview" eyebrow="Last 1,000 analyzed comments">
        <div className="space-y-4">
          <div className="rounded-lg border border-amber-400/20 bg-amber-500/10 p-4">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-100">
              <ShieldAlert className="h-4 w-4" />
              Trust check
            </div>
            <p className="text-sm leading-6 text-slate-300">
              Preview estimates what would happen before turning on stricter automation.
            </p>
          </div>
          <Preview label="Would be removed" value={preview.wouldRemove} tone="danger" />
          <Preview label="Would receive warnings" value={preview.wouldWarn} tone="warn" />
          <Preview label="Need human review" value={preview.wouldReview} tone="ai" />
          <Preview label="Rule questions answered" value={preview.wouldAnswer} tone="good" />
          <Preview label="Estimated time saved" value={`${preview.estimatedHoursSaved}h`} tone="neutral" />
          <div className="rounded-lg border border-white/10 bg-white/[0.04] p-4 text-sm leading-6 text-slate-400">
            No auto-removal below configured threshold. No automatic permanent bans. Rollback remains available.
          </div>
        </div>
      </Panel>
    </div>
  );
};

const Slider = ({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}) => (
  <label className="rounded-lg border border-white/10 bg-white/[0.045] p-4">
    <div className="mb-3 flex items-center justify-between gap-3">
      <span className="text-sm font-semibold text-slate-100">{label}</span>
      <span className="text-sm text-slate-400">{value}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      className="w-full accent-sky-500"
    />
  </label>
);

const Select = ({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) => (
  <label className="rounded-lg border border-white/10 bg-white/[0.045] p-4">
    <span className="mb-2 block text-sm font-semibold text-slate-100">{label}</span>
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="min-h-10 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-sm text-slate-100"
    >
      {options.map((option) => (
        <option key={option} value={option}>
          {titleCase(option)}
        </option>
      ))}
    </select>
  </label>
);

const Preview = ({
  label,
  value,
  tone,
}: {
  label: string;
  value: string | number;
  tone: 'danger' | 'warn' | 'ai' | 'good' | 'neutral';
}) => (
  <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.045] p-3">
    <span className="text-sm text-slate-400">{label}</span>
    <Badge tone={tone}>{value}</Badge>
  </div>
);
