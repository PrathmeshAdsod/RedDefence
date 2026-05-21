import type { AuditLogEntry, IncidentTimelineEvent } from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import {
  getHashEntity,
  listHashEntities,
  makeId,
  nowIso,
  saveHashEntity,
} from '../storage/redisRepository';

export const writeAuditLog = async (
  entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'status' | 'source'> &
    Partial<Pick<AuditLogEntry, 'id' | 'timestamp' | 'status' | 'source'>>
) => {
  const { subredditId } = getScope();
  const full: AuditLogEntry = {
    id: entry.id ?? makeId('audit'),
    timestamp: entry.timestamp ?? nowIso(),
    actionType: entry.actionType,
    actor: entry.actor,
    contentId: entry.contentId,
    author: entry.author,
    riskScore: entry.riskScore,
    confidence: entry.confidence,
    category: entry.category,
    matchedRule: entry.matchedRule,
    evidence: entry.evidence,
    status: entry.status ?? 'active',
    rollbackReason: entry.rollbackReason,
    source: entry.source ?? 'live',
  };
  await saveHashEntity(keys.audit(subredditId), keys.auditIndex(subredditId), full.id, full);
  return full;
};

export const getAuditLog = async (limit = 80) => {
  const { subredditId } = getScope();
  return listHashEntities<AuditLogEntry>(
    keys.audit(subredditId),
    keys.auditIndex(subredditId),
    limit
  );
};

export const rollbackAuditEntry = async (id: string, reason: string) => {
  const { subredditId } = getScope();
  const current = await getHashEntity<AuditLogEntry>(keys.audit(subredditId), id);
  if (!current) return undefined;

  const next: AuditLogEntry = {
    ...current,
    status: 'rolled_back',
    rollbackReason: reason,
  };
  await saveHashEntity(keys.audit(subredditId), keys.auditIndex(subredditId), id, next);
  return next;
};

export const addTimelineEvent = async (
  event: Omit<IncidentTimelineEvent, 'id' | 'timestamp'> &
    Partial<Pick<IncidentTimelineEvent, 'id' | 'timestamp'>>
) => {
  const { subredditId } = getScope();
  const full: IncidentTimelineEvent = {
    id: event.id ?? makeId('event'),
    timestamp: event.timestamp ?? nowIso(),
    title: event.title,
    detail: event.detail,
    severity: event.severity,
    source: event.source,
  };

  await saveHashEntity(
    keys.timeline(subredditId),
    keys.timelineIndex(subredditId),
    full.id,
    full
  );
  return full;
};

export const getTimeline = async (limit = 60) => {
  const { subredditId } = getScope();
  return listHashEntities<IncidentTimelineEvent>(
    keys.timeline(subredditId),
    keys.timelineIndex(subredditId),
    limit
  );
};
