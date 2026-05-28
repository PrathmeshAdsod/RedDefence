import { Hono } from 'hono';
import type { Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import { reddit } from '@devvit/web/server';
import type {
  ActionRequest,
  AskRedDefenceRequest,
  SaveAiConfigRequest,
  DashboardResponse,
  ModeratorAccess,
  PolicyConfig,
} from '../../shared/types';
import { getModeratorAccess } from '../services/accessControl';
import { answerAskRedDefence } from '../services/askReddefenceService';
import { getAiConfigStatus, saveAiConfig } from '../services/aiConfig';
import {
  activateShieldAudit,
  performAction,
  rollbackDecision,
} from '../services/actionEngine';
import { getAuditLog, writeAuditLog } from '../services/auditLogService';
import { buildDashboardStats, getBriefing } from '../services/briefingService';
import { generateJsonWithAi } from '../services/llmService';
import {
  getDecision,
  listDecisions,
  listReviewDecisions,
  listThreadQueue,
  buildPostDetail,
  getDecisionsByUser,
} from '../services/decisionService';
import {
  listDuplicateClusters,
  removeDuplicateCluster,
  reviewDuplicateCluster,
} from '../services/duplicateDetector';
import {
  activateEmergencyShield,
  buildShadowPreview,
  deactivateEmergencyShield,
  getPolicy,
  savePolicy,
} from '../services/policyService';
import { approveRuleQuestionAnswer, listRuleQuestions } from '../services/ruleResponder';
import { resetSubredditData } from '../services/resetService';
import { listThreads } from '../services/threadRiskService';
import {
  getUserProfile,
  listRiskyUsers,
  markTrusted,
  applyUserCooldown,
} from '../services/userRiskService';
import { getTimeline, addTimelineEvent } from '../services/auditLogService';
import { registerSseSubscriber, broadcastShieldActivated, broadcastShieldDeactivated } from '../services/sseService';
import { getScope } from '../storage/keys';

type ErrorResponse = {
  status: 'error';
  message: string;
};

export const api = new Hono();
const modOnlyMessage = 'RedDefence AI is available only to moderators of this subreddit.';

const realThingId = (contentId?: string) => {
  return Boolean(contentId && /^t[13]_[a-z0-9]+$/i.test(contentId));
};

const asThingId = (contentId: string) => {
  return contentId as `t1_${string}` | `t3_${string}`;
};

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
  // Allow SSE endpoint without moderator check (it checks internally)
  if (c.req.path === '/api/events') return next();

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

// ─── SSE REAL-TIME ENDPOINT ──────────────────────────────────────────────────
api.get('/events', async (c) => {
  const access = await getModeratorAccess();
  if (!access.isModerator) {
    return c.json<ErrorResponse>({ status: 'error', message: modOnlyMessage }, 403);
  }

  const { subredditId } = getScope();

  return streamSSE(c, async (stream) => {
    // Send initial heartbeat
    await stream.writeSSE({ data: JSON.stringify({ type: 'connected', subredditId }), event: 'heartbeat' });

    const cleanup = registerSseSubscriber(subredditId, {
      write: (data: string) => {
        stream.write(data).catch(() => {});
      },
      close: () => stream.close(),
    });

    // Keep-alive ping every 25 seconds (Devvit may have connection limits)
    const pingInterval = setInterval(async () => {
      try {
        await stream.writeSSE({ data: JSON.stringify({ type: 'ping', ts: new Date().toISOString() }), event: 'ping' });
      } catch {
        clearInterval(pingInterval);
        cleanup();
      }
    }, 25_000);

    // Clean up on close
    stream.onAbort(() => {
      clearInterval(pingInterval);
      cleanup();
    });

    // Block to keep stream alive
    await new Promise<void>((resolve) => stream.onAbort(resolve));
  });
});

// ─── DASHBOARD ───────────────────────────────────────────────────────────────
api.get('/dashboard', async (c) =>
  handle(c, async (): Promise<DashboardResponse> => {
    const [
      stats,
      policy,
      liveFeed,
      threadQueue,
      riskyUsers,
      threads,
      duplicateClusters,
      briefing,
      timeline,
    ] =
      await Promise.all([
        buildDashboardStats(),
        getPolicy(),
        listReviewDecisions(12),
        listThreadQueue(8),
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
      threadQueue,
      riskyUsers,
      threads,
      duplicateClusters,
      briefing,
      timeline,
    };
  })
);

// ─── DATA ENDPOINTS ──────────────────────────────────────────────────────────
api.get('/live-risk-feed', async (c) => handle(c, () => listReviewDecisions(80)));
api.get('/thread-queue', async (c) => handle(c, () => listThreadQueue(40)));
api.get('/risky-users', async (c) => handle(c, () => listRiskyUsers(80)));
api.get('/risky-users/:username', async (c) =>
  handle(c, async () => {
    const profile = await getUserProfile(c.req.param('username'));
    if (!profile) throw new Error('User profile not found');
    return profile;
  })
);
// Full user history: profile + recent decisions + audit entries
api.get('/risky-users/:username/history', async (c) =>
  handle(c, async () => {
    const username = c.req.param('username');
    const [profile, decisions, audit] = await Promise.all([
      getUserProfile(username),
      getDecisionsByUser(username),
      getAuditLog(200),
    ]);
    if (!profile) throw new Error('User profile not found');
    return {
      profile,
      recentDecisions: decisions.slice(0, 20),
      auditEntries: audit
        .filter((e) => e.author?.toLowerCase() === username.toLowerCase())
        .slice(0, 20),
    };
  })
);
api.get('/threads', async (c) => handle(c, () => listThreads(80)));
api.get('/duplicate-swarms', async (c) => handle(c, () => listDuplicateClusters(80)));
api.post('/duplicate-swarms/:id/review', async (c) =>
  handle(c, () => reviewDuplicateCluster(c.req.param('id')))
);
api.post('/duplicate-swarms/:id/remove', async (c) =>
  handle(c, () => removeDuplicateCluster(c.req.param('id')))
);
api.get('/rule-questions', async (c) => handle(c, () => listRuleQuestions(80)));
api.post('/rule-questions/:id/answer', async (c) =>
  handle(c, () => approveRuleQuestionAnswer(c.req.param('id')))
);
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
api.get('/ai-config', async (c) => handle(c, () => getAiConfigStatus()));
api.post('/ai-config', async (c) =>
  handle(c, async () => {
    const body = await c.req.json<SaveAiConfigRequest>();
    return saveAiConfig(body);
  })
);
api.post('/ai-config/test', async (c) =>
  handle(c, async () => {
    const status = await getAiConfigStatus();
    const result = await generateJsonWithAi<{ ok?: boolean; message?: string }>({
      system:
        'You are a RedDefence AI connection test. Return only JSON with ok=true and a short message.',
      user: {
        test: 'Return {"ok":true,"message":"Groq JSON generation is available."}',
      },
      maxTokens: 120,
    });

    const ok = result.provider !== 'ai_unavailable' && result.value?.ok === true;
    return {
      ok,
      provider: result.provider,
      configuredProvider: status.provider,
      model: status.model,
      keySource: status.keySource,
      message: result.value?.message ?? result.error ?? 'AI did not return a valid JSON test response',
    };
  })
);
api.post('/admin/reset-live-data', async (c) => handle(c, () => resetSubredditData()));

// ─── POST DETAILS ─────────────────────────────────────────────────────────────
api.get('/post/:threadId/details', async (c) =>
  handle(c, async () => {
    const detail = await buildPostDetail(decodeURIComponent(c.req.param('threadId')));
    if (!detail) throw new Error('No analysis data found for this post/thread');
    return detail;
  })
);

// ─── ACTIONS ──────────────────────────────────────────────────────────────────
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
    let decisionId = body.decisionId;
    if (decisionId && !(await getDecision(decisionId))) {
      const matched = (await listDecisions(200)).find(
        (decision) => decision.contentId === decisionId
      );
      decisionId = matched?.id;
    }
    decisionId =
      decisionId ??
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

// ─── USER ACTIONS ─────────────────────────────────────────────────────────────
api.post('/users/:username/trusted', async (c) =>
  handle(c, async () => {
    const body = await c.req.json<{ trusted?: boolean }>();
    const result = await markTrusted(c.req.param('username'), body.trusted ?? true);
    if (!result) throw new Error('User profile not found');
    return result;
  })
);

// Drop a warning on the user's most recent flagged content
api.post('/users/:username/warn', async (c) =>
  handle(c, async () => {
    const username = c.req.param('username');
    const decisions = await getDecisionsByUser(username);
    const target = decisions.find((d) => d.riskScore >= 40 && realThingId(d.contentId));
    if (!target) throw new Error('No recent flagged content found to warn on');
    return performAction(target.id, 'warn', 'moderator');
  })
);

// Apply cooldown to user (temporarily elevate scrutiny)
api.post('/users/:username/cooldown', async (c) =>
  handle(c, async () => {
    const body = await c.req.json<{ durationMinutes?: number }>().catch(() => ({} as { durationMinutes?: number }));
    const result = await applyUserCooldown(c.req.param('username'), body.durationMinutes ?? 60);
    if (!result) throw new Error('User profile not found');
    await addTimelineEvent({
      title: 'User cooldown applied',
      detail: `Moderator placed u/${c.req.param('username')} on a ${body.durationMinutes ?? 60}-minute moderation cooldown`,
      severity: 'warning',
      source: 'system',
    });
    return result;
  })
);

// ─── EMERGENCY SHIELD ─────────────────────────────────────────────────────────
api.post('/emergency-shield/activate', async (c) =>
  handle(c, async () => {
    const body = await c.req
      .json<{ durationMinutes?: number }>()
      .catch((): { durationMinutes?: number } => ({}));
    const state = await activateEmergencyShield(body.durationMinutes);
    await activateShieldAudit();
    const { subredditId } = getScope();
    broadcastShieldActivated(subredditId);
    return state;
  })
);

api.post('/emergency-shield/deactivate', async (c) =>
  handle(c, async () => {
    const state = await deactivateEmergencyShield();
    const { subredditId } = getScope();
    broadcastShieldDeactivated(subredditId);
    await addTimelineEvent({
      title: 'Emergency Shield deactivated',
      detail: 'Returned to Assist mode — normal thresholds restored',
      severity: 'success',
      source: 'system',
    });
    return state;
  })
);

// ─── CIVILITY REMINDER ────────────────────────────────────────────────────────
api.post('/thread/:threadId/civility-reminder', async (c) =>
  handle(c, async () => {
    const threadId = c.req.param('threadId');
    const text =
      'Quick reminder from the mod team: keep the discussion focused on the topic, disagree without personal attacks, and avoid repeating the same comment or link. Thanks for helping keep the thread readable.';
    const evidence = ['Moderator requested civility reminder from Thread War Room'];
    let posted = false;

    if (realThingId(threadId)) {
      try {
        await reddit.submitComment({ id: asThingId(threadId), text });
        posted = true;
      } catch (error) {
        evidence.push(`Reminder reply failed: ${error instanceof Error ? error.message : 'unknown Reddit API error'}`);
      }
    } else {
      evidence.push('Thread ID was not a live Reddit thing ID; reminder stored as draft');
    }

    await writeAuditLog({
      actionType: posted ? 'civility_reminder_posted' : 'civility_reminder_drafted',
      actor: 'moderator',
      contentId: threadId,
      category: 'thread_intervention',
      matchedRule: 'Rule 2: Be Civil',
      evidence,
      status: 'active',
      source: 'live',
    });
    await addTimelineEvent({
      title: posted ? 'Civility reminder posted' : 'Civility reminder drafted',
      detail: `Reminder prepared for ${threadId}.`,
      severity: posted ? 'success' : 'warning',
      source: 'system',
    });
    return { ok: true, posted };
  })
);

// ─── ASK REDDEFENCE ───────────────────────────────────────────────────────────
api.post('/ask-reddefence', async (c) =>
  handle(c, async () => {
    const body = await c.req.json<AskRedDefenceRequest>();
    return answerAskRedDefence(body.question);
  })
);

// ─── DECISION LOOKUP ──────────────────────────────────────────────────────────
api.get('/decision/:id', async (c) =>
  handle(c, async () => {
    const decision = await getDecision(c.req.param('id'));
    if (!decision) throw new Error('Decision not found');
    return decision;
  })
);
