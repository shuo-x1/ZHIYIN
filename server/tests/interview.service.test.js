import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startInterview, answerInterview, getInterviewReport } from '../services/interview.service.js';

// 使用 Express 作为匹配技能，避免 Node.js 的 js 别名额外产生 JavaScript 题目
test('startInterview 组合匹配技能与一个缺失技能并标注来源', async () => {
  const session = startInterview('熟悉 Express 开发', '要求 Express 和 MySQL');
  assert.equal(session.status, 'active');
  assert.equal(session.progress.total, 2);
  assert.equal(session.progress.answered, 0);
  assert.equal(session.currentQuestion.skill, 'Express');
  assert.equal(session.currentQuestion.sourceType, 'resumeFact');
  assert.equal(session.currentQuestion.difficulty, 2);
  assert.ok(session.currentQuestion.question.includes('Express'));
  assert.equal(session.currentQuestion.stage, 'initial');
  assert.deepEqual(session.knowledgeGaps, []);
  const answer = '我在项目中负责接口开发，因为需要统一异常处理，所以使用中间件机制，并通过测试验证了行为，回答内容足够详细。';
  await answerInterview(session.id, answer);
  const second = await answerInterview(session.id, answer);
  assert.equal(second.currentQuestion.skill, 'MySQL');
  assert.equal(second.currentQuestion.sourceType, 'jdGap');
  assert.equal(second.progress.answered, 2);
});

test('startInterview 无词典技能时回退到项目经历通用问题', () => {
  const session = startInterview('任意文本', '招聘设计师');
  assert.equal(session.progress.total, 1);
  assert.equal(session.currentQuestion.skill, '项目经历');
  assert.ok(session.currentQuestion.question.includes('项目经历'));
});

test('startInterview 最多保留四个问题且后续难度提升', async () => {
  const session = startInterview('熟悉 Express、MySQL、Redis、Docker、Kubernetes', '要求 Express、MySQL、Redis、Docker、Kubernetes');
  assert.equal(session.progress.total, 4);
  assert.equal(session.currentQuestion.difficulty, 2);
  const answer = '我在项目中负责核心模块，因为业务复杂，所以拆分职责并通过测试验证，回答内容足够详细且包含本人职责。';
  let latest = session;
  for (let index = 0; index < 4; index += 1) latest = await answerInterview(session.id, answer);
  assert.equal(latest.currentQuestion.difficulty, 3);
});

test('answerInterview 完整流程：初答低分记录差距，追问后结束并生成报告', async () => {
  const session = startInterview('熟悉 Express 开发', '只要求 Express');
  assert.equal(session.progress.total, 1);
  const afterInitial = await answerInterview(session.id, '短');
  assert.equal(afterInitial.status, 'active');
  assert.equal(afterInitial.turns.length, 1);
  assert.equal(afterInitial.turns[0].stage, 'initial');
  assert.equal(afterInitial.turns[0].score, 45);
  assert.equal(afterInitial.turns[0].provider, 'rules');
  assert.ok(afterInitial.turns[0].evaluation.includes('回答偏概括'));
  assert.equal(afterInitial.knowledgeGaps.length, 1);
  assert.equal(afterInitial.knowledgeGaps[0].skill, 'Express');
  assert.equal(afterInitial.currentQuestion.stage, 'followUp');
  assert.ok(afterInitial.currentQuestion.question.includes('中间件'));

  const longAnswer = '我在项目中负责订单接口开发，因为需要统一处理异常，所以编写了错误处理中间件，并通过集成测试验证了各分支的返回结构。';
  const afterFollowUp = await answerInterview(session.id, longAnswer);
  assert.equal(afterFollowUp.status, 'completed');
  assert.equal(afterFollowUp.currentQuestion, null);
  assert.equal(afterFollowUp.turns.length, 2);
  assert.equal(afterFollowUp.turns[1].stage, 'followUp');
  assert.equal(afterFollowUp.turns[1].score, 100);
  assert.ok(afterFollowUp.turns[1].evaluation.includes('包含一定细节'));
  assert.equal(afterFollowUp.knowledgeGaps.length, 1);

  const report = getInterviewReport(session.id);
  assert.equal(report.status, 'completed');
  assert.equal(report.answeredQuestions, 2);
  assert.equal(report.readinessScore, 73);
  assert.ok(report.notice.includes('本地规则评分'));
  assert.equal(report.turns.length, 2);

  await assert.rejects(() => answerInterview(session.id, '继续回答'), error => {
    assert.equal(error.status, 400);
    assert.equal(error.message, '面试已结束');
    return true;
  });
});

test('answerInterview 追问低分不会重复记录同技能差距', async () => {
  const session = startInterview('熟悉 Express 开发', '只要求 Express');
  await answerInterview(session.id, '不知道');
  const result = await answerInterview(session.id, '还是不会');
  assert.equal(result.knowledgeGaps.length, 1);
  assert.equal(result.turns[1].score, 45);
});

test('answerInterview 与 getInterviewReport 对不存在场次返回 404', async () => {
  await assert.rejects(() => answerInterview('not-exist', '回答'), error => {
    assert.equal(error.status, 404);
    assert.equal(error.message, '面试场次不存在');
    return true;
  });
  assert.throws(() => getInterviewReport('not-exist'), error => {
    assert.equal(error.status, 404);
    return true;
  });
});

test('getInterviewReport 未作答时准备度为 0', () => {
  const session = startInterview('熟悉 Express 开发', '只要求 Express');
  const report = getInterviewReport(session.id);
  assert.equal(report.readinessScore, 0);
  assert.equal(report.answeredQuestions, 0);
  assert.equal(report.status, 'active');
});
const maasEnvKeys = ['AI_PROVIDER', 'AI_FALLBACK_MOCK', 'MAAS_CHAT_URL', 'MAAS_API_KEY', 'MAAS_MODEL'];

function setupMaasEnv(t, { fallback = false } = {}) {
  const snapshot = Object.fromEntries(maasEnvKeys.map(key => [key, process.env[key]]));
  t.after(() => {
    for (const key of maasEnvKeys) {
      if (snapshot[key] === undefined) delete process.env[key];
      else process.env[key] = snapshot[key];
    }
  });
  process.env.AI_PROVIDER = 'maas';
  process.env.MAAS_CHAT_URL = 'https://maas.example.com/v1/chat';
  process.env.MAAS_API_KEY = 'test-key';
  process.env.MAAS_MODEL = 'test-model';
  if (fallback) process.env.AI_FALLBACK_MOCK = 'true';
  else delete process.env.AI_FALLBACK_MOCK;
}

test('answerInterview MaaS 评估成功时采用模型评分与动态追问', async t => {
  setupMaasEnv(t);
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify({ score: 88, evaluation: '模型简评', followUp: '模型深挖问题？', knowledgeGap: '' }) } }]
  }), { status: 200 }));
  const session = startInterview('熟悉 Express 开发', '只要求 Express');
  const result = await answerInterview(session.id, '我在项目中负责中间件开发，因为需要统一异常处理，所以实现错误处理器并通过测试验证。');
  assert.equal(result.turns[0].score, 88);
  assert.equal(result.turns[0].evaluation, '模型简评');
  assert.equal(result.turns[0].provider, 'maas');
  assert.equal(result.currentQuestion.question, '模型深挖问题？');
  const report = getInterviewReport(session.id);
  assert.ok(report.notice.includes('MaaS 技术回答评估'));
});

test('answerInterview MaaS 返回结构非法时回退规则评分', async t => {
  setupMaasEnv(t);
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify({ score: 'bad' }) } }]
  }), { status: 200 }));
  const session = startInterview('熟悉 Express 开发', '只要求 Express');
  const result = await answerInterview(session.id, '短');
  assert.equal(result.turns[0].provider, 'rules');
  assert.equal(result.turns[0].score, 45);
});

test('answerInterview MaaS 异常且允许降级时回退规则并继续流程', async t => {
  setupMaasEnv(t, { fallback: true });
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('network down'); });
  const session = startInterview('熟悉 Express 开发', '只要求 Express');
  const result = await answerInterview(session.id, '短');
  assert.equal(result.turns[0].provider, 'rules');
  assert.equal(result.currentQuestion.stage, 'followUp');
});

test('answerInterview MaaS 异常且不允许降级时抛出错误', async t => {
  setupMaasEnv(t);
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('network down'); });
  const session = startInterview('熟悉 Express 开发', '只要求 Express');
  await assert.rejects(() => answerInterview(session.id, '任意回答内容'), /network down/);
});