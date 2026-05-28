import { Copy, ShieldX, Users } from 'lucide-react';
import type { DuplicateCluster } from '../../shared/types';
import { Badge, Button, EmptyState, Panel, RiskMeter } from '../components/ui';
import { titleCase } from '../lib/format';

export const DuplicateSwarms = ({
  clusters,
  onReview,
  onRemove,
}: {
  clusters: DuplicateCluster[];
  onReview: (cluster: DuplicateCluster) => void;
  onRemove: (cluster: DuplicateCluster) => void;
}) => (
  <Panel title="Duplicate Swarms" eyebrow="Repeated text, links, copypasta">
    {clusters.length ? (
      <div className="overflow-x-auto rounded-lg border border-white/10">
        <div className="min-w-[840px]">
        <div className="grid grid-cols-[1fr_90px_130px_110px_180px] gap-3 border-b border-white/10 bg-white/[0.035] px-4 py-3 text-xs font-semibold uppercase tracking-[0.1em] text-zinc-500">
          <span>Cluster</span>
          <span>Size</span>
          <span>Risk</span>
          <span>Status</span>
          <span>Actions</span>
        </div>
        {clusters.map((cluster) => (
          <div
            key={cluster.id}
            className="grid grid-cols-[1fr_90px_130px_110px_180px] gap-3 border-b border-white/10 px-4 py-4 last:border-b-0"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-semibold text-zinc-100">
                <Copy className="h-4 w-4 text-sky-300" />
                {cluster.id}
              </div>
              <p className="mt-1 truncate text-sm text-zinc-400">"{cluster.sampleText}"</p>
              <div className="mt-2 flex items-center gap-2 text-xs text-zinc-500">
                <Users className="h-3.5 w-3.5" />
                {cluster.users.length} users - {cluster.threadTitle ?? 'unknown thread'}
              </div>
            </div>
            <div className="font-semibold text-zinc-100">{cluster.size}</div>
            <RiskMeter value={cluster.riskScore} />
            <Badge tone={cluster.status === 'removed' ? 'good' : cluster.status === 'open' ? 'warn' : 'neutral'}>
              {titleCase(cluster.status)}
            </Badge>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => onReview(cluster)} title="Review cluster">
                Review
              </Button>
              <Button onClick={() => onRemove(cluster)} tone="danger" title="Remove cluster">
                <ShieldX className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
        </div>
      </div>
    ) : (
      <EmptyState title="No duplicate swarms" body="Repeated comments and links will cluster here." />
    )}
  </Panel>
);
