import Redis from 'ioredis';

let client;

export function getRedis() {
  if (process.env.REDIS_ENABLED !== 'true') return null;
  if (!client) {
    client = new Redis({
      host: process.env.REDIS_HOST,
      port: Number(process.env.REDIS_PORT || 6379),
      password: process.env.REDIS_PASSWORD || undefined,
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      retryStrategy: times => Math.min(times * 200, 2000)
    });
    client.on('error', error => console.error(`Redis 连接异常：${error.message}`));
  }
  if (client.status === 'wait') client.connect().catch(() => {});
  return client;
}

export async function getJsonCache(key) {
  const redis = getRedis();
  if (!redis || redis.status !== 'ready') return null;
  const value = await redis.get(key);
  return value ? JSON.parse(value) : null;
}

export async function setJsonCache(key, value, ttlSeconds = 1800) {
  const redis = getRedis();
  if (!redis || redis.status !== 'ready') return false;
  await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  return true;
}