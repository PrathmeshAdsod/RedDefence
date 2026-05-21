import type { ContentDecision } from '../../shared/types';
import { RiskFeedCard } from '../components/RiskFeedCard';
import { EmptyState, Panel } from '../components/ui';

export const LiveQueue = ({
  decisions,
  onAction,
}: {
  decisions: ContentDecision[];
  onAction: Parameters<typeof RiskFeedCard>[0]['onAction'];
}) => (
  <Panel title="Live Risk Feed" eyebrow="High-signal review queue">
    <div className="space-y-3">
      {decisions.length ? (
        decisions.map((decision) => (
          <RiskFeedCard key={decision.id} decision={decision} onAction={onAction} />
        ))
      ) : (
        <EmptyState
          title="Queue is clear"
          body="RedDefence will place risky posts, comments, duplicates, and rule questions here."
        />
      )}
    </div>
  </Panel>
);
