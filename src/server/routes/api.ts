import { Hono } from 'hono';
import type { Context } from 'hono';
import type {
  ActionRequest,
  AskRedDefenceRequest,
  DashboardResponse,
  ModeratorAccess,
  PolicyConfig,
} from '../../shared/types';
import { getModeratorAccess } from '../services/accessControl';
import { answerAskRedDefence } from '../services/askReddefenceService';
import {
  activateShieldAudit,
  performAction,
  rollbackDecision,
} from '../services/actionEngine';
import { getAuditLog, writeAuditLog } from '../services/auditLogService';
import { clearRedDefenceData } from '../services/adminService';
import { buildDashboardStats, getBriefing } from '../services/briefingService';
import { getDecision, listDecisions } from '../services/decisionService';
import { listDuplicateClusters } from '../services/duplicateDetector';
import {
  activateEmergencyShield,
  buildShadowPreview,
  deactivateEmergencyShield,
  getPolicy,
  savePolicy,
} from '../services/policyService';
import { listRuleQuestions } from '../services/ruleResponder';
import { listThreads } from '../services/threadRiskService';
import { getUserProfile, listRiskyUsers, markTrusted } from '../services/userRiskService';
import { getTimeline, addTimelineEvent } from '../services/auditLogService';

type ErrorResponse = {
  status: 'error';
  message: string;
};

export const api = new Hono();
const modOnlyMessage = 'RedDefence AI is available only to moderators of this subreddit.';

const handle = async <T>(c: Context, fn: () => Promise<T>) => {
  try {
    return c.json(await fn());
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected server error';
    console.error('RedDefence API error:', error);
    return c.json<ErrorResponse>({ status: 'error', message }, 500);
  }
};

api.get('/access', async (c) => handle(c, () => getModeratorAccess()));

api.use('*', async (c, next) => {
  const access = await getModeratorAccess();
  if (!access.isModerator) {
    return c.json<ErrorResponse & { access: ModeratorAccess }>(
      {
        status: 'error',
        message: modOnlyMessage,
        access,
      },
      403
    );
  }

  return next();
});

api.get('/dashboard', async (c) =>
  handle(c, async (): Promise<DashboardResponse> => {
    const [stats, policy, liveFeed, riskyUsers, threads, duplicateClusters, briefing, timeline] =
      await Promise.all([
        buildDashboardStats(),
        getPolicy(),
        listDecisions(12),
        listRiskyUsers(8),
        listThreads(8),
        listDuplicateClusters(8),
        getBriefing(),
        getTimeline(8),
      ]);

    return {
      stats,
      policy,
      liveFeed,
      riskyUsers,
      threads,
      duplicateClusters,
      briefing,
      timeline,
    };
  })
);

api.get('/live-risk-feed', async (c) => handle(c, () => listDecisions(80)));
api.get('/risky-users', async (c) => handle(c, () => listRiskyUsers(80)));
api.get('/risky-users/:username', async (c) =>
  handle(c, async () => {
    const profile = await getUserProfile(c.req.param('username'));
    if (!profile) throw new Error('User profile not found');
    return profile;
  })
);
api.get('/threads', async (c) => handle(c, () => listThreads(80)));
api.get('/duplicate-swarms', async (c) => handle(c, () => listDuplicateClusters(80)));
api.get('/rule-questions', async (c) => handle(c, () => listRuleQuestions(80)));
api.get('/policy', async (c) =>
  handle(c, async () => ({ policy: await getPolicy(), shadowPreview: await buildShadowPreview() }))
);
api.post('/policy', async (c) =>
  handle(c, async () => {
    const body = await c.req.json<Partial<PolicyConfig>>();
    return { policy: await savePolicy(body), shadowPreview: await buildShadowPreview() };
  })
);
api.get('/audit-log', async (c) => handle(c, () => getAuditLog(100)));
api.get('/briefing', async (c) => handle(c, () => getBriefing()));
api.get('/incident-timeline', async (c) => handle(c, () => getTimeline(80)));

api.post('/action/remove', async (c) =>
  handle(c, async () => {
    const body = await c.req.json<ActionRequest>();
    if (!body.decisionId) throw new Error('decisionId is required');
    return performAction(body.decisionId, 'remove', body.actor ?? 'moderator');
  })
);

api.post('/action/warn', async (c) =>
  handle(c, async () => {
    const body = await c.req.json<ActionRequest>();
    if (!body.decisionId) throw new Error('decisionId is required');
    return performAction(body.decisionId, 'warn', body.actor ?? 'moderator', body.replyText);
  })
);

api.post('/action/reply', async (c) =>
  handle(c, async () => {
    const body = await c.req.json<ActionRequest>();
    if (!body.decisionId) throw new Error('decisionId is required');
    return performAction(body.decisionId, 'reply', body.actor ?? 'moderator', body.replyText);
  })
);

api.post('/action/rollback', async (c) =>
  handle(c, async () => {
    const body = await c.req.json<ActionRequest>();
    const decisionId =
      body.decisionId ??
      (body.contentId
        ? (await listDecisions(200)).find((decision) => decision.contentId === body.contentId)
            ?.id
        : undefined);
    if (!decisionId && body.contentId) {
      await writeAuditLog({
        actionType: 'rollback',
        actor: body.actor ?? 'moderator',
        contentId: body.contentId,
        evidence: ['Rollback status recorded from audit log entry'],
        status: 'rolled_back',
        rollbackReason: body.reason ?? 'Moderator rollback',
        source: 'live',
      });
      return { ok: true, status: 'rolled_back', contentId: body.contentId };
    }
    if (!decisionId) throw new Error('decisionId is required');
    return rollbackDecision(decisionId, body.reason ?? 'Moderator rollback');
  })
);

api.post('/action/mark-false-positive', async (c) =>
  handle(c, async () => {
    const body = await c.req.json<ActionRequest>();
    if (!body.decisionId) throw new Error('decisionId is required');
    return performAction(body.decisionId, 'false_positive', body.actor ?? 'moderator');
  })
);

api.post('/action/mark-safe', async (c) =>
  handle(c, async () => {
    const body = await c.req.json<ActionRequest>();
    if (!body.decisionId) throw new Error('decisionId is required');
    return performAction(body.decisionId, 'mark_safe', body.actor ?? 'moderator');
  })
);

api.post('/users/:username/trusted', async (c) =>
  handle(c, async () => {
    const body = await c.req.json<{ trusted?: boolean }>();
    const result = await markTrusted(c.req.param('username'), body.trusted ?? true);
    if (!result) throw new Error('User profile not found');
    return result;
  })
);

api.post('/emergency-shield/activate', async (c) =>
  handle(c, async () => {
    const body = await c.req
      .json<{ durationMinutes?: number }>()
      .catch((): { durationMinutes?: number } => ({}));
    const state = await activateEmergencyShield(body.durationMinutes);
    await activateShieldAudit();
    return state;
  })
);

api.post('/emergency-shield/deactivate', async (c) =>
  handle(c, () => deactivateEmergencyShield())
);

api.post('/ask-reddefence', async (c) =>
  handle(c, async () => {
    const body = await c.req.json<AskRedDefenceRequest>();
    return answerAskRedDefence(body.question);
  })
);

api.post('/admin/clear-data', async (c) => handle(c, () => clearRedDefenceData()));

api.post('/thread/:threadId/civility-reminder', async (c) =>
  handle(c, async () => {
    const threadId = c.req.param('threadId');
    await addTimelineEvent({
      title: 'Civility reminder drafted',
      detail: `Reminder prepared for ${threadId}. Mods can post it after review.`,
      severity: 'info',
      source: 'system',
    });
    return { ok: true };
  })
);

api.get('/decision/:id', async (c) =>
  handle(c, async () => {
    const decision = await getDecision(c.req.param('id'));
    if (!decision) throw new Error('Decision not found');
    return decision;
  })
);
