import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.AI_PROVIDER = 'mock';
delete process.env.AI_FALLBACK_MOCK;
delete process.env.MYSQL_ENABLED;
delete process.env.REDIS_ENABLED;
delete process.env.OCR_ENDPOINT;
delete process.env.OCR_AUTH_TOKEN;

const { default: app } = await import('../app.js');

let server;
let base;

before(async () => {
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
});

async function api(path, options = {}) {
  const response = await fetch(`${base}/api${path}`, options);
  return { status: response.status, body: await response.json() };
}

function postJson(path, payload) {
  return api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
}

test('健康检查返回服务状态与真实岗位数量', async () => {
  const { status, body } = await api('/health');
  assert.equal(status, 200);
  assert.equal(body.code, 0);
  assert.equal(body.data.status, 'ok');
  assert.equal(body.data.aiProvider, 'mock');
  assert.ok(body.data.verifiedJdCount >= 1);
});

test('岗位列表只返回带来源的快照且不包含完整 JD 正文', async () => {
  const { status, body } = await api('/jds');
  assert.equal(status, 200);
  assert.equal(body.code, 0);
  assert.ok(body.data.total >= 1);
  assert.equal(body.data.items.length, body.data.total);
  for (const item of body.data.items) {
    assert.ok(item.sourceUrl.startsWith('http'));
    assert.ok(item.sourceName.length > 0);
    assert.ok(item.collectedAt.length > 0);
    assert.equal(item.jdText, undefined);
  }
  assert.ok(body.data.notice.includes('公开来源'));
});

test('岗位关键词与分类过滤支持空结果', async () => {
  const byKeyword = await api('/jds?keyword=zzz不存在的关键词zzz');
  assert.equal(byKeyword.body.data.total, 0);
  assert.deepEqual(byKeyword.body.data.items, []);
  const byCategory = await api('/jds?category=不存在的分类');
  assert.equal(byCategory.body.data.total, 0);
});

test('岗位详情返回完整 JD 与来源，未知 id 返回 404', async () => {
  const list = await api('/jds');
  const first = list.body.data.items[0];
  const detail = await api(`/jds/${first.id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.id, first.id);
  assert.ok(detail.body.data.jdText.length > 0);
  assert.equal(detail.body.data.sourceName, first.sourceName);
  assert.ok(detail.body.data.sourceName.length > 0);
  const missing = await api('/jds/not-exist-id');
  assert.equal(missing.status, 404);
  assert.deepEqual(missing.body, { code: 404, data: null, message: '岗位不存在或来源数据尚未导入' });
});

test('岗位雷达返回排序结果与免责声明', async () => {
  const { status, body } = await postJson('/jds/radar', { resumeText: '熟悉 Node.js', preferences: { exclusions: '' } });
  assert.equal(status, 200);
  assert.equal(body.code, 0);
  assert.equal(typeof body.data.total, 'number');
  assert.ok(Array.isArray(body.data.items));
  assert.ok(body.data.notice.includes('不构成岗位有效性或录用承诺'));
});

test('职业档案保存后可读取，缺称呼返回 400', async () => {
  const saved = await postJson('/profile', { userId: 'u-test-1', displayName: '测试用户', targetRole: '后端工程师', skills: 'Node.js' });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.message, '职业档案已保存');
  assert.equal(saved.body.data.userId, 'u-test-1');
  const loaded = await api('/profile/u-test-1');
  assert.equal(loaded.body.data.displayName, '测试用户');
  assert.equal(loaded.body.data.targetRole, '后端工程师');
  const missing = await postJson('/profile', { userId: 'u-test-2', targetRole: '后端工程师' });
  assert.equal(missing.status, 400);
  assert.equal(missing.body.message, '称呼不能为空');
  const unknown = await api('/profile/never-saved');
  assert.equal(unknown.body.data, null);
});

test('诊断接口返回统一结构并写入历史', async () => {
  const { status, body } = await postJson('/diagnose', { resumeText: '使用 Node.js 开发项目。', jdText: '要求 Node.js' });
  assert.equal(status, 200);
  assert.equal(body.code, 0);
  assert.equal(body.data.provider, 'mock');
  assert.ok(Number.isInteger(body.data.matchScore));
  assert.equal(body.data.cacheHit, false);
  assert.ok(Array.isArray(body.data.gaps));
  const history = await api('/diagnose/history');
  assert.ok(history.body.data.length >= 1);
  assert.equal(typeof history.body.data[0].matchScore, 'number');
});

test('诊断接口空输入返回 400 且保持统一结构', async () => {
  const emptyResume = await postJson('/diagnose', { resumeText: '', jdText: '要求 Node.js' });
  assert.equal(emptyResume.status, 400);
  assert.deepEqual(emptyResume.body, { code: 400, data: null, message: '简历内容不能为空' });
  const emptyJd = await postJson('/diagnose', { resumeText: '有内容', jdText: '  ' });
  assert.equal(emptyJd.status, 400);
  assert.equal(emptyJd.body.message, '岗位JD不能为空');
});

test('改写接口只替换原文并拒绝占位符与失配原文', async () => {
  const applied = await postJson('/rewrite', { resumeText: '负责订单模块开发。', original: '负责订单模块开发。', suggested: '承担订单模块开发。' });
  assert.equal(applied.status, 200);
  assert.equal(applied.body.data.resumeText, '承担订单模块开发。');
  assert.equal(applied.body.data.change.original, '负责订单模块开发。');
  assert.ok(applied.body.data.versionName.startsWith('岗位草稿-'));
  const mismatch = await postJson('/rewrite', { resumeText: '负责订单模块开发。', original: '不存在的原文', suggested: '新内容' });
  assert.equal(mismatch.status, 400);
  assert.equal(mismatch.body.message, '原文已发生变化，请重新诊断后再应用');
  const placeholder = await postJson('/rewrite', { resumeText: '负责订单模块开发。', original: '负责订单模块开发。', suggested: '承担开发，性能提升[请补充真实数据]' });
  assert.equal(placeholder.status, 400);
  assert.equal(placeholder.body.message, '建议中包含待补充的真实数据，确认前不能应用');
});

test('Agent 会诊返回四角色意见与仲裁结论', async () => {
  const created = await postJson('/consultations', { resumeText: '使用 Node.js 开发项目。', jdText: '要求 Node.js' });
  assert.equal(created.status, 200);
  const data = created.body.data;
  assert.deepEqual(data.opinions.map(item => item.id), ['ats', 'hr', 'technical', 'strategy']);
  assert.equal(data.provider, 'mock');
  assert.equal(typeof data.decision, 'string');
  assert.ok(data.actions.length <= 8);
  assert.ok(data.actions.every(item => item.role && item.content));
  assert.equal(data.conflicts.length, 1);
  assert.ok(data.conflicts[0].topic.includes('关键词覆盖'));
  const loaded = await api(`/consultations/${data.id}`);
  assert.equal(loaded.body.data.id, data.id);
  const missing = await api('/consultations/not-exist');
  assert.equal(missing.body.data, null);
});

test('模拟面试 API 支持创建、作答与报告', async () => {
  const created = await postJson('/interviews', { resumeText: '熟悉 Node.js 开发', jdText: '只要求 Node.js' });
  assert.equal(created.status, 201);
  assert.equal(created.body.message, '模拟面试已创建');
  const id = created.body.data.id;
  assert.equal(created.body.data.currentQuestion.stage, 'initial');
  const answered = await postJson(`/interviews/${id}/answers`, { answer: '我负责接口开发，因为并发要求高，所以使用事件循环并通过压测验证，整体回答内容足够详细。' });
  assert.equal(answered.status, 200);
  assert.equal(answered.body.data.turns.length, 1);
  const emptyAnswer = await postJson(`/interviews/${id}/answers`, { answer: '' });
  assert.equal(emptyAnswer.status, 400);
  assert.equal(emptyAnswer.body.message, '回答不能为空');
  const report = await api(`/interviews/${id}/report`);
  assert.equal(report.body.data.answeredQuestions, 1);
  assert.ok(report.body.data.readinessScore > 0);
  const missing = await api('/interviews/not-exist/report');
  assert.equal(missing.status, 404);
});

test('投递台账支持新增、状态流转与非法状态拦截', async () => {
  const created = await postJson('/applications', { jdId: 'remoteok-x', jobTitle: '后端工程师' });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.status, 'saved');
  const id = created.body.data.id;
  const updated = await api(`/applications/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'applied', feedback: '已投递' }) });
  assert.equal(updated.body.data.status, 'applied');
  assert.equal(updated.body.data.feedback, '已投递');
  const list = await api('/applications');
  assert.ok(list.body.data.some(item => item.id === id && item.status === 'applied'));
  const invalid = await api(`/applications/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'hacked' }) });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.message, '投递状态无效');
  const missing = await api('/applications/not-exist', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'applied' }) });
  assert.equal(missing.status, 404);
  assert.equal(missing.body.message, '投递记录不存在');
});

test('OCR 无文件与非图片均返回 400', async () => {
  const noFile = await api('/ocr-jd', { method: 'POST' });
  assert.equal(noFile.status, 400);
  assert.equal(noFile.body.message, '请上传 JPG、PNG 或 WebP 图片');
  const form = new FormData();
  form.append('image', new Blob(['plain text'], { type: 'text/plain' }), 'jd.txt');
  const notImage = await api('/ocr-jd', { method: 'POST', body: form });
  assert.equal(notImage.status, 400);
  assert.equal(notImage.body.message, '请上传 JPG、PNG 或 WebP 图片');
});

test('OCR 未配置时合规图片返回 503', async () => {
  const form = new FormData();
  form.append('image', new Blob([Buffer.from('89504e470d0a1a0a', 'hex')], { type: 'image/png' }), 'jd.png');
  const { status, body } = await api('/ocr-jd', { method: 'POST', body: form });
  assert.equal(status, 503);
  assert.equal(body.message, '华为云 OCR 尚未配置');
});

test('OCR 超过 5MB 的图片返回 400', async () => {
  const form = new FormData();
  form.append('image', new Blob([Buffer.alloc(5 * 1024 * 1024 + 1, 1)], { type: 'image/png' }), 'big.png');
  const { status, body } = await api('/ocr-jd', { method: 'POST', body: form });
  assert.equal(status, 400);
  // 第三方字符串错误码统一归一为数字 HTTP 状态码
  assert.equal(body.code, 400);
  assert.equal(body.data, null);
});

test('未知 API 返回 404 统一结构', async () => {
  const { status, body } = await api('/not-exist');
  assert.equal(status, 404);
  assert.deepEqual(body, { code: 404, data: null, message: '接口不存在' });
});
test('投递台账仅更新反馈时保留原状态', async () => {
  const created = await postJson('/applications', { jdId: 'remoteok-y', jobTitle: '全栈工程师' });
  const id = created.body.data.id;
  const patch = payload => api(`/applications/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const updated = await patch({ feedback: '等待回复' });
  assert.equal(updated.body.data.status, 'saved');
  assert.equal(updated.body.data.feedback, '等待回复');
  const untouched = await patch({});
  assert.equal(untouched.body.data.status, 'saved');
  assert.equal(untouched.body.data.feedback, '等待回复');
});

test('OCR 配置可用时返回识别文本与核对提示', async t => {
  process.env.OCR_ENDPOINT = 'https://ocr.example.com/v1/recognize';
  process.env.OCR_AUTH_TOKEN = 'test-token';
  t.after(() => { delete process.env.OCR_ENDPOINT; delete process.env.OCR_AUTH_TOKEN; });
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url).startsWith('https://ocr.example.com/')) {
      return new Response(JSON.stringify({ result: { text: '识别后的JD文本' } }), { status: 200 });
    }
    return realFetch(url, options);
  });
  const form = new FormData();
  form.append('image', new Blob([Buffer.from('89504e470d0a1a0a', 'hex')], { type: 'image/png' }), 'jd.png');
  const { status, body } = await api('/ocr-jd', { method: 'POST', body: form });
  assert.equal(status, 200);
  assert.equal(body.code, 0);
  assert.equal(body.data.text, '识别后的JD文本');
  assert.ok(body.data.notice.includes('请核对识别结果'));
});