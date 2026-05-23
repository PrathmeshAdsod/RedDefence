import { reddit } from '@devvit/web/server';

export const createPost = async () => {
  const subreddit = await reddit.getCurrentSubreddit();

  return await reddit.submitCustomPost({
    subredditName: subreddit.name,
    title: 'RedDefence AI - Defence Command Center',
    splash: {
      appDisplayName: 'RedDefence AI',
    },
    textFallback: {
      text: 'RedDefence AI is a moderator-only Devvit command center. Non-moderators cannot view dashboard data, queues, policy controls, or moderation actions.',
    },
  });
};
