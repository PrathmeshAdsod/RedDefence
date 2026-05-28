import type { IncidentTimelineEvent } from '../../shared/types';
import { Badge, EmptyState, Panel } from '../components/ui';
import { timeAgo, titleCase } from '../lib/format';

export const IncidentTimeline = ({ events }: { events: IncidentTimelineEvent[] }) => (
  <Panel title="Incident Timeline" eyebrow="Cinematic but audit-useful">
    {events.length ? (
      <div className="relative space-y-4">
        <div className="absolute left-[9px] top-3 h-[calc(100%-20px)] w-px bg-gradient-to-b from-white via-sky-300 to-white/20" />
        {events.map((event) => (
          <div key={event.id} className="relative flex gap-4">
            <div
              className={`z-10 mt-1 h-5 w-5 rounded-full border-4 border-black ${
                event.severity === 'danger'
                  ? 'bg-white'
                  : event.severity === 'warning'
                    ? 'bg-sky-200'
                    : event.severity === 'success'
                      ? 'bg-zinc-200'
                      : 'bg-sky-300'
              }`}
            />
            <div className="flex-1 rounded-lg border border-white/10 bg-[#0a0a0b]/78 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-zinc-50">{event.title}</h3>
                <div className="flex gap-2">
                  <Badge tone={event.severity === 'danger' ? 'danger' : event.severity === 'warning' ? 'warn' : event.severity === 'success' ? 'good' : 'info'}>
                    {titleCase(event.severity)}
                  </Badge>
                  <Badge tone="neutral">{timeAgo(event.timestamp)}</Badge>
                </div>
              </div>
              <p className="mt-2 text-sm leading-6 text-zinc-400">{event.detail}</p>
            </div>
          </div>
        ))}
      </div>
    ) : (
      <EmptyState title="No incident timeline yet" body="Events are created by triggers, duplicate swarms, audit actions, and Emergency Shield." />
    )}
  </Panel>
);
