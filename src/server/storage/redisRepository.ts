import { redis } from '@devvit/web/server';

export const nowIso = () => new Date().toISOString();

export const clamp = (value: number, min = 0, max = 100) => {
  return Math.max(min, Math.min(max, Math.round(value)));
};

export const makeId = (prefix: string) => {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
};

export const jsonGet = async <T>(key: string, defaultValue: T): Promise<T> => {
  const value = await redis.get(key);
  if (!value) return defaultValue;

  try {
    return JSON.parse(value) as T;
  } catch {
    return defaultValue;
  }
};

export const jsonSet = async <T>(key: string, value: T) => {
  await redis.set(key, JSON.stringify(value));
};

export const jsonDel = async (key: string) => {
  await redis.del(key);
};

export const saveHashEntity = async <T>(
  hashKey: string,
  indexKey: string,
  id: string,
  entity: T,
  score = Date.now()
) => {
  await redis.hSet(hashKey, { [id]: JSON.stringify(entity) });
  await redis.zAdd(indexKey, { member: id, score });
};

export const getHashEntity = async <T>(
  hashKey: string,
  id: string
): Promise<T | undefined> => {
  const all = await redis.hGetAll(hashKey);
  const raw = all[id];
  if (!raw) return undefined;

  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
};

export const listHashEntities = async <T>(
  hashKey: string,
  indexKey: string,
  limit = 50
): Promise<T[]> => {
  const members = await redis.zRange(indexKey, 0, limit - 1, {
    by: 'rank',
    reverse: true,
  });
  const all = await redis.hGetAll(hashKey);

  return members
    .map(({ member }) => all[member])
    .filter((value): value is string => Boolean(value))
    .map((value) => {
      try {
        return JSON.parse(value) as T;
      } catch {
        return undefined;
      }
    })
    .filter((value): value is T => Boolean(value));
};

export const clearKeys = async (...targetKeys: string[]) => {
  if (targetKeys.length > 0) {
    await redis.del(...targetKeys);
  }
};

export const excerpt = (text: string, maxLength = 180) => {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxLength) return collapsed;
  return `${collapsed.slice(0, maxLength - 1)}...`;
};

// Idempotency: mark a contentId as processed
export const markContentProcessed = async (processedKey: string, contentId: string): Promise<void> => {
  // Use a hash: field = contentId, value = timestamp
  await redis.hSet(processedKey, { [contentId]: nowIso() });
};

// Idempotency: check if a contentId was already processed
export const isContentProcessed = async (processedKey: string, contentId: string): Promise<boolean> => {
  const all = await redis.hGetAll(processedKey);
  return Boolean(all[contentId]);
};

// Increment a daily counter (for stats)
export const incrementDailyCounter = async (key: string, field: string, by = 1): Promise<void> => {
  const current = await jsonGet<Record<string, number>>(key, {});
  current[field] = (current[field] ?? 0) + by;
  await jsonSet(key, current);
};

export const getDailyStats = async (key: string): Promise<Record<string, number>> => {
  return jsonGet<Record<string, number>>(key, {});
};
