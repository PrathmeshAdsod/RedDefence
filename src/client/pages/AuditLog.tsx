import { RotateCcw } from 'lucide-react';
import type { AuditLogEntry } from '../../shared/types';
import { Badge, Button, EmptyState, Panel } from '../components/ui';
import { percent, timeAgo, titleCase } from '../lib/format';

export const AuditLog = ({
  entries,
  onRollback,
}: {
  entries: AuditLogEntry[];
  onRollback: (entry: AuditLogEntry) => void;
}) => (
  <Panel title="Audit Log + Rollback" eyebrow="Every action leaves evidence">
    {entries.length ? (
      <div className="space-y-3">
        {entries.map((entry) => (
          <div key={entry.id} className="rounded-lg border border-white/10 bg-white/[0.045] p-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-slate-50">{titleCase(entry.actionType)}</h3>
                  <Badge tone={entry.actor === 'ai' ? 'ai' : entry.actor === 'moderator' ? 'info' : 'neutral'}>
                    {titleCase(entry.actor)}
                  </Badge>
                  <Badge tone={entry.status === 'rolled_back' ? 'good' : 'neutral'}>
                    {titleCase(entry.status)}
                  </Badge>
                  <Badge tone="neutral">{timeAgo(entry.timestamp)}</Badge>
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  {entry.author ? `u/${entry.author}` : entry.contentId} · {entry.matchedRule ?? 'No rule'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge tone={entry.riskScore && entry.riskScore >= 85 ? 'danger' : 'warn'}>
                  {entry.riskScore ?? 0}/100
                </Badge>
                <Badge tone="ai">{percent(entry.confidence ?? 0)}</Badge>
                <Button onClick={() => onRollback(entry)} title="Rollback">
                  <RotateCcw className="h-4 w-4" />
                </Button>
              </div>
            </div>
            {entry.evidence?.length ? (
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {entry.evidence.slice(0, 4).map((evidence) => (
                  <div key={evidence} className="rounded-md border border-white/10 bg-black/20 p-2 text-sm text-slate-400">
                    {evidence}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    ) : (
      <EmptyState title="No audit events yet" body="Actions, warnings, AI decisions, and rollback entries will appear here." />
    )}
  </Panel>
);
