import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createPost } from '../core/post';
import { resetSubredditData } from '../services/resetService';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const post = await createPost();

    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to create post',
      },
      400
    );
  }
});

menu.post('/fresh-session', async (c) => {
  try {
    await resetSubredditData({ actorLabel: 'fresh session menu' });
    const post = await createPost();

    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
        showToast: 'RedDefence data cleared. Fresh command center created.',
      },
      200
    );
  } catch (error) {
    console.error(`Error starting fresh RedDefence session: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to start fresh RedDefence session',
      },
      400
    );
  }
});
