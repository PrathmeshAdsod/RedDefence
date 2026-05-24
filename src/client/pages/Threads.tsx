import type { ReactElement } from 'react';
import { Flame, MessageSquareWarning, ShieldAlert, Users } from 'lucide-react';
import type { ThreadRisk } from '../../shared/types';
import { Badge, Button, EmptyState, Panel, RiskMeter, Sparkline } from '../components/ui';
import { titleCase } from '../lib/format';

export const Threads = ({
  threads,
  onShield,
  onReminder,
  onReviewThread,
}: {
  threads: ThreadRisk[];
  onShield: () => void;
  onReminder: (thread: ThreadRisk) => void;
  onReviewThread: (thread: ThreadRisk) => void;
}) => (
  <Panel title="Thread War Room" eyebrow="Risk by discussion">
    {threads.length ? (
      <div className="grid gap-4 xl:grid-cols-2">
        {threads.map((thread) => (
          <div key={thread.threadId} className="rounded-lg border border-white/10 bg-white/[0.045] p-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-slate-50">{thread.title}</h3>
                  <Badge tone={thread.status === 'under_attack' ? 'danger' : thread.status === 'heated' ? 'warn' : 'good'}>
                    {titleCase(thread.status)}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-slate-500">{thread.suggestedAction}</p>
              </div>
              <Sparkline points={thread.trend} />
            </div>
            <div className="mt-4">
              <RiskMeter value={thread.riskScore} />
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-4">
              <Metric icon={<MessageSquareWarning />} label="Toxicity" value={thread.toxicityCount} />
              <Metric icon={<Flame />} label="Clusters" value={thread.duplicateClusterCount} />
              <Metric icon={<Users />} label="Risky users" value={thread.riskyUsersActive} />
              <Metric icon={<ShieldAlert />} label="New spike" value={thread.newUserSpike} />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={() => onReminder(thread)} title="Drop civility reminder">Drop Reminder</Button>
              <Button onClick={() => onReviewThread(thread)} title="Review thread">Review Thread</Button>
              <Button onClick={onShield} tone="ai" title="Activate Emergency Shield">
                Activate Shield
              </Button>
            </div>
          </div>
        ))}
      </div>
    ) : (
      <EmptyState title="No thread risk yet" body="Thread profiles appear as content is analyzed." />
    )}
  </Panel>
);

const Metric = ({
  icon,
  label,
  value,
}: {
  icon: ReactElement;
  label: string;
  value: number;
}) => (
  <div className="rounded-md border border-white/10 bg-black/20 p-3">
    <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-slate-500">
      {icon}
      {label}
    </div>
    <div className="text-lg font-semibold text-slate-100">{value}</div>
  </div>
);
