import { Hono } from 'hono';
import type {
  OnAppInstallRequest,
  OnCommentCreateRequest,
  OnPostCreateRequest,
  TriggerResponse,
} from '@devvit/web/shared';
import { createPost } from '../core/post';
import { addTimelineEvent } from '../services/auditLogService';
import { processNewContent } from '../services/moderationPipeline';
import { getPolicy } from '../services/policyService';
import { resetSubredditData } from '../services/resetService';
import { getScope, runWithScope } from '../storage/keys';
import { jsonGet, jsonSet, nowIso } from '../storage/redisRepository';

export const triggers = new Hono();
const ONE_TIME_LIVE_RESET_ID = 'live-demo-reset-2026-05-28';

type ResetMarker = {
  id: string;
  resetAt: string;
};

const withPrefix = (kind: 't1' | 't3', id?: string) => {
  if (!id) return `${kind}_unknown`;
  return id.startsWith(`${kind}_`) ? id : `${kind}_${id}`;
};

const maybeRunOneTimeLiveReset = async () => {
  const { subredditId } = getScope();
  const markerKey = `rd:${subredditId}:maintenance:${ONE_TIME_LIVE_RESET_ID}`;
  const marker = await jsonGet<ResetMarker | undefined>(markerKey, undefined);
  if (marker) return false;

  await resetSubredditData({ actorLabel: 'one-time live demo reset' });
  await jsonSet<ResetMarker>(markerKey, {
    id: ONE_TIME_LIVE_RESET_ID,
    resetAt: nowIso(),
  });
  return true;
};

triggers.post('/on-app-install', async (c) => {
  try {
    const input = await c.req.json<OnAppInstallRequest>();
    const scope = getScope();
    let post: Awaited<ReturnType<typeof createPost>>;
    let didReset = false;

    await runWithScope(
      {
        subredditId: input.subreddit?.id ?? scope.subredditId,
        subredditName: input.subreddit?.name ?? scope.subredditName,
      },
      async () => {
        await getPolicy();
        didReset = await maybeRunOneTimeLiveReset();
        post = await createPost();
      }
    );

    await addTimelineEvent({
      title: 'RedDefence AI installed',
      detail: `Command center post created for ${input.subreddit?.name ?? 'this subreddit'}${
        didReset ? ' after one-time live-data reset' : ''
      }.`,
      severity: 'success',
      source: 'system',
    });

    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: `Post created with id ${post!.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating RedDefence post: ${error}`);
    return c.json<TriggerResponse>(
      {
        status: 'error',
        message: 'Failed to initialize RedDefence AI',
      },
      400
    );
  }
});

triggers.post('/on-comment-create', async (c) => {
  try {
    const input = await c.req.json<OnCommentCreateRequest>();
    const scope = getScope();
    const comment = input.comment;
    const post = input.post;
    if (!comment?.body) return c.json<TriggerResponse>({}, 200);

    await runWithScope(
      {
        subredditId: input.subreddit?.id ?? scope.subredditId,
        subredditName: input.subreddit?.name ?? scope.subredditName,
      },
      () =>
        processNewContent({
          contentId: withPrefix('t1', comment.id),
          contentType: 'comment',
          author: input.author?.name ?? comment.author ?? 'unknown',
          subredditId: input.subreddit?.id ?? scope.subredditId,
          subredditName: input.subreddit?.name ?? scope.subredditName,
          threadId: post?.id ? withPrefix('t3', post.id) : withPrefix('t3', comment.postId),
          threadTitle: post?.title ?? 'Live Reddit thread',
          text: comment.body,
          permalink: comment.permalink,
          createdAt: comment.createdAt
            ? new Date(comment.createdAt * 1000).toISOString()
            : undefined,
          source: 'live',
        })
    );

    return c.json<TriggerResponse>({}, 200);
  } catch (error) {
    console.error(`Comment trigger failed: ${error}`);
    return c.json<TriggerResponse>({}, 200);
  }
});

triggers.post('/on-post-create', async (c) => {
  try {
    const input = await c.req.json<OnPostCreateRequest>();
    const scope = getScope();
    const post = input.post;
    if (!post?.title && !post?.selftext) return c.json<TriggerResponse>({}, 200);

    await runWithScope(
      {
        subredditId: input.subreddit?.id ?? scope.subredditId,
        subredditName: input.subreddit?.name ?? scope.subredditName,
      },
      () =>
        processNewContent({
          contentId: withPrefix('t3', post.id),
          contentType: 'post',
          author: input.author?.name ?? 'unknown',
          subredditId: input.subreddit?.id ?? scope.subredditId,
          subredditName: input.subreddit?.name ?? scope.subredditName,
          threadId: withPrefix('t3', post.id),
          threadTitle: post.title,
          text: `${post.title}\n\n${post.selftext ?? ''}`,
          permalink: post.permalink,
          createdAt: post.createdAt ? new Date(post.createdAt * 1000).toISOString() : undefined,
          source: 'live',
        })
    );

    return c.json<TriggerResponse>({}, 200);
  } catch (error) {
    console.error(`Post trigger failed: ${error}`);
    return c.json<TriggerResponse>({}, 200);
  }
});
