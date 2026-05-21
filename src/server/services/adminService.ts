import { getScope, keys } from '../storage/keys';
import { clearKeys } from '../storage/redisRepository';
import { savePolicy } from './policyService';

export const clearRedDefenceData = async () => {
  const { subredditId } = getScope();

  await clearKeys(
    keys.stats(subredditId),
    keys.demo(subredditId),
    keys.warnings(subredditId),
    keys.emergency(subredditId),
    keys.decisions(subredditId),
    keys.decisionsIndex(subredditId),
    keys.users(subredditId),
    keys.usersIndex(subredditId),
    keys.clusters(subredditId),
    keys.clustersIndex(subredditId),
    keys.threads(subredditId),
    keys.threadsIndex(subredditId),
    keys.audit(subredditId),
    keys.auditIndex(subredditId),
    keys.questions(subredditId),
    keys.questionsIndex(subredditId),
    keys.timeline(subredditId),
    keys.timelineIndex(subredditId),
    keys.briefings(subredditId),
    keys.briefingsIndex(subredditId),
    keys.duplicateHashes(subredditId)
  );

  await savePolicy({ mode: 'assist' });

  return { ok: true, mode: 'assist' };
};
