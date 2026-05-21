import type { ReactElement } from 'react';
import { Bot, Database, KeyRound, ShieldCheck } from 'lucide-react';
import { Badge, Panel } from '../components/ui';

export const Settings = () => (
  <div className="grid gap-5 xl:grid-cols-2">
    <Panel title="System Status" eyebrow="Production posture">
      <div className="grid gap-3 md:grid-cols-2">
        <Status icon={<Database />} label="Storage" value="Devvit Redis" tone="good" />
        <Status icon={<Bot />} label="AI" value="Server-side provider + fallback" tone="ai" />
        <Status icon={<ShieldCheck />} label="Safety" value="Rollback on every action" tone="good" />
        <Status icon={<KeyRound />} label="Secrets" value="Backend env only" tone="neutral" />
      </div>
    </Panel>
    <Panel title="Moderator Safety Rules" eyebrow="Non-negotiables">
      <div className="space-y-2 text-sm leading-6 text-slate-300">
        <p>No automatic permanent bans in MVP.</p>
        <p>No cross-subreddit tracking or private identity inference.</p>
        <p>No hidden punishment and no irreversible actions.</p>
        <p>Every automated action requires risk score, confidence, rule, evidence, audit, and rollback.</p>
      </div>
    </Panel>
  </div>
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
  tone: 'good' | 'ai' | 'neutral';
}) => (
  <div className="rounded-lg border border-white/10 bg-white/[0.045] p-4">
    <div className="mb-3 flex items-center gap-2 text-slate-300">{icon}{label}</div>
    <Badge tone={tone}>{value}</Badge>
  </div>
);
