import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diagnoseResume } from '../services/diagnose.service.js';

const envKeys = ['AI_PROVIDER', 'AI_FALLBACK_MOCK', 'MAAS_CHAT_URL', 'MAAS_API_KEY', 'MAAS_MODEL'];

function snapshotEnv() {
  return Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
}

function restoreEnv(snapshot) {
  for (const key of envKeys) {
    if (snapshot[key] === undefined) delete process.env[key];
    else process.env[key] = snapshot[key];
  }
}

const validModelResult = {
  matchScore: 80,
  summary: '模型结论',
  scoreBreakdown: { requiredSkills: 30 },
  matches: [],
  gaps: [{ skill: 'MySQL' }],
  suggestions: []
};

test('diagnoseResume 默认走本地规则诊断', async t => {
  const snapshot = snapshotEnv();
  t.after(() => restoreEnv(snapshot));
  process.env.AI_PROVIDER = 'mock';
  const result = await diagnoseResume('使用 Node.js 开发项目。', '要求 Node.js');
  assert.equal(result.provider, 'mock');
  assert.ok(result.matches.some(item => item.skill === 'Node.js'));
});

test('diagnoseResume MaaS 成功时校验结构并标记 provider', async t => {
  const snapshot = snapshotEnv();
  t.after(() => restoreEnv(snapshot));
  process.env.AI_PROVIDER = 'maas';
  process.env.MAAS_CHAT_URL = 'https://maas.example.com/v1/chat';
  process.env.MAAS_API_KEY = 'test-key';
  process.env.MAAS_MODEL = 'test-model';
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify(validModelResult) } }]
  }), { status: 200 }));
  const result = await diagnoseResume('简历原文', '岗位JD');
  assert.equal(result.provider, 'maas');
  assert.equal(result.matchScore, 80);
  assert.equal(result.warning, '');
  assert.equal(fetchMock.mock.callCount(), 1);
  const [url, options] = fetchMock.mock.calls[0].arguments;
  assert.equal(url, 'https://maas.example.com/v1/chat');
  assert.equal(options.method, 'POST');
  assert.equal(options.headers.Authorization, 'Bearer test-key');
  const body = JSON.parse(options.body);
  assert.equal(body.model, 'test-model');
  assert.deepEqual(body.response_format, { type: 'json_object' });
  assert.ok(body.messages[1].content.includes('岗位JD'));
  assert.ok(body.messages[1].content.includes('简历原文'));
});

test('diagnoseResume MaaS 返回结构非法时抛出 502', async t => {
  const snapshot = snapshotEnv();
  t.after(() => restoreEnv(snapshot));
  process.env.AI_PROVIDER = 'maas';
  process.env.MAAS_CHAT_URL = 'https://maas.example.com/v1/chat';
  process.env.MAAS_API_KEY = 'test-key';
  process.env.MAAS_MODEL = 'test-model';
  delete process.env.AI_FALLBACK_MOCK;
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify({ ...validModelResult, matchScore: 150 }) } }]
  }), { status: 200 }));
  await assert.rejects(() => diagnoseResume('简历', 'JD'), error => {
    assert.equal(error.status, 502);
    assert.equal(error.message, '模型诊断结果结构不符合要求');
    return true;
  });
});

test('diagnoseResume MaaS 失败且允许降级时返回规则结果与警告', async t => {
  const snapshot = snapshotEnv();
  t.after(() => restoreEnv(snapshot));
  process.env.AI_PROVIDER = 'maas';
  process.env.AI_FALLBACK_MOCK = 'true';
  delete process.env.MAAS_CHAT_URL;
  delete process.env.MAAS_API_KEY;
  delete process.env.MAAS_MODEL;
  const result = await diagnoseResume('使用 Node.js 开发项目。', '要求 Node.js');
  assert.equal(result.provider, 'mock');
  assert.ok(result.warning.includes('降级为规则诊断'));
  assert.ok(result.warning.includes('MaaS 尚未完整配置'));
});

test('diagnoseResume MaaS 失败且不允许降级时原样抛错', async t => {
  const snapshot = snapshotEnv();
  t.after(() => restoreEnv(snapshot));
  process.env.AI_PROVIDER = 'maas';
  process.env.MAAS_CHAT_URL = 'https://maas.example.com/v1/chat';
  process.env.MAAS_API_KEY = 'test-key';
  process.env.MAAS_MODEL = 'test-model';
  delete process.env.AI_FALLBACK_MOCK;
  t.mock.method(globalThis, 'fetch', async () => new Response('upstream error', { status: 500 }));
  await assert.rejects(() => diagnoseResume('简历', 'JD'), error => {
    assert.equal(error.status, 502);
    assert.ok(error.message.includes('MaaS 请求失败'));
    return true;
  });
});
test('diagnoseResume MaaS 返回非 JSON 内容时抛出 502', async t => {
  const snapshot = snapshotEnv();
  t.after(() => restoreEnv(snapshot));
  process.env.AI_PROVIDER = 'maas';
  process.env.MAAS_CHAT_URL = 'https://maas.example.com/v1/chat';
  process.env.MAAS_API_KEY = 'test-key';
  process.env.MAAS_MODEL = 'test-model';
  delete process.env.AI_FALLBACK_MOCK;
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    choices: [{ message: { content: '这不是有效JSON{{{' } }]
  }), { status: 200 }));
  await assert.rejects(() => diagnoseResume('简历', 'JD'), error => {
    assert.equal(error.status, 502);
    assert.equal(error.message, '模型未返回有效 JSON');
    return true;
  });
});