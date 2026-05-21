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
      text: 'RedDefence AI is a Devvit-native moderation command center with risk feeds, duplicate swarm detection, policy controls, audit logs, and rollback.',
    },
  });
};
