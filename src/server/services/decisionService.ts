import type { ContentDecision } from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import {
  getHashEntity,
  listHashEntities,
  saveHashEntity,
} from '../storage/redisRepository';

export const saveDecision = async (decision: ContentDecision) => {
  const { subredditId } = getScope();
  await saveHashEntity(
    keys.decisions(subredditId),
    keys.decisionsIndex(subredditId),
    decision.id,
    decision,
    Date.parse(decision.createdAt)
  );
  return decision;
};

export const getDecision = async (id: string) => {
  const { subredditId } = getScope();
  return getHashEntity<ContentDecision>(keys.decisions(subredditId), id);
};

export const listDecisions = async (limit = 80) => {
  const { subredditId } = getScope();
  return listHashEntities<ContentDecision>(
    keys.decisions(subredditId),
    keys.decisionsIndex(subredditId),
    limit
  );
};

export const updateDecision = async (decision: ContentDecision) => {
  const { subredditId } = getScope();
  await saveHashEntity(
    keys.decisions(subredditId),
    keys.decisionsIndex(subredditId),
    decision.id,
    decision,
    Date.parse(decision.createdAt)
  );
  return decision;
};
