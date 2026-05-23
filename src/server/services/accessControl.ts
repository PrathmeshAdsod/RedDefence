import { context, reddit } from '@devvit/web/server';
import type { ModeratorAccess } from '../../shared/types';
import { getScope } from '../storage/keys';

const normalize = (value?: string) => value?.trim().toLowerCase() ?? '';

const currentUsername = async () => {
  if (context.username) return context.username;
  return reddit.getCurrentUsername().catch(() => undefined);
};

export const getModeratorAccess = async (): Promise<ModeratorAccess> => {
  const { subredditName } = getScope();
  const username = await currentUsername();

  if (!username) {
    return {
      isModerator: false,
      subredditName,
      reason: 'not_signed_in',
    };
  }

  try {
    const moderators = await reddit
      .getModerators({
        subredditName,
        username,
        limit: 1,
        pageSize: 1,
      })
      .get(1);
    const isModerator = moderators.some(
      (moderator) => normalize(moderator.username) === normalize(username)
    );

    return {
      isModerator,
      username,
      subredditName,
      reason: isModerator ? undefined : 'not_subreddit_moderator',
    };
  } catch (error) {
    console.warn('RedDefence moderator access check failed:', error);
    return {
      isModerator: false,
      username,
      subredditName,
      reason: 'moderator_check_failed',
    };
  }
};

