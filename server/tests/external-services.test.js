import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getPool, checkRds } from '../services/rds.service.js';
import { getRedis, getJsonCache, setJsonCache } from '../services/redis.service.js';

test('RDS 未启用时连接池为空且健康检查返回未连接', async t => {
  const snapshot = process.env.MYSQL_ENABLED;
  t.after(() => {
    if (snapshot === undefined) delete process.env.MYSQL_ENABLED;
    else process.env.MYSQL_ENABLED = snapshot;
  });
  delete process.env.MYSQL_ENABLED;
  assert.equal(getPool(), null);
  assert.deepEqual(await checkRds(), { enabled: false, connected: false });
});

test('Redis 未启用时缓存读写安全降级', async t => {
  const snapshot = process.env.REDIS_ENABLED;
  t.after(() => {
    if (snapshot === undefined) delete process.env.REDIS_ENABLED;
    else process.env.REDIS_ENABLED = snapshot;
  });
  delete process.env.REDIS_ENABLED;
  assert.equal(getRedis(), null);
  assert.equal(await getJsonCache('zhiyin:test:key'), null);
  assert.equal(await setJsonCache('zhiyin:test:key', { value: 1 }), false);
});