import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createConsultation } from '../services/consultation.service.js';

const envKeys = ['AI_PROVIDER', 'AI_FALLBACK_MOCK', 'MAAS_CHAT_URL', 'MAAS_API_KEY', 'MAAS_MODEL'];

function setupEnv(t, provider) {
  const snapshot = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
  t.after(() => {
    for (const key of envKeys) {
      if (snapshot[key] === undefined) delete process.env[key];
      else process.env[key] = snapshot[key];
    }
  });
  process.env.AI_PROVIDER = provider;
  delete process.env.AI_FALLBACK_MOCK;
  if (provider === 'maas') {
    process.env.MAAS_CHAT_URL = 'https://maas.example.com/v1/chat';
    process.env.MAAS_API_KEY = 'test-key';
    process.env.MAAS_MODEL = 'test-model';
  }
}

test('createConsultation 规则模式高分建议投递并生成冲突仲裁', async t => {
  setupEnv(t, 'mock');
  const resume = '负责订单模块开发，使用Express完成接口设计。'.padEnd(120, '项目实践。') + '2024年性能提升30%；';
  const result = await createConsultation(resume, '要求 Express');
  assert.equal(result.provider, 'mock');
  assert.equal(result.decision, '建议修改并完成面试准备后投递');
  assert.deepEqual(result.opinions.map(item => item.id), ['ats', 'hr', 'technical', 'strategy']);
  const strategy = result.opinions.find(item => item.id === 'strategy');
  assert.equal(strategy.summary, '建议修改后投递');
  const ats = result.opinions.find(item => item.id === 'ats');
  assert.ok(ats.summary.includes('100'));
  assert.ok(ats.strengths[0].includes('Express'));
  assert.equal(result.conflicts.length, 1);
  assert.equal(result.conflicts[0].technicalView, 'Express 不能只停留在技术名词');
  assert.ok(result.id.length > 0);
  assert.ok(result.createdAt.length > 0);
});

test('createConsultation 规则模式低分建议先补齐差距', async t => {
  setupEnv(t, 'mock');
  const result = await createConsultation('普通文本', '要求 Express、MySQL、Redis、Docker');
  assert.equal(result.decision, '建议先补齐高优先级差距');
  assert.equal(result.diagnosis.matches.length, 0);
  assert.deepEqual(result.conflicts, []);
  const hr = result.opinions.find(item => item.id === 'hr');
  assert.deepEqual(hr.strengths, []);
  const technical = result.opinions.find(item => item.id === 'technical');
  assert.deepEqual(technical.risks, ['技术细节不足，面试官没有可追问的内容']);
});

test('createConsultation MaaS 模式聚合四角色模型意见并截断行动项', async t => {
  setupEnv(t, 'maas');
  const diagnosisPayload = { matchScore: 80, summary: '模型诊断', scoreBreakdown: {}, matches: [{ skill: 'Express' }], gaps: [], suggestions: [] };
  const rolePayload = { summary: '角色结论', strengths: ['优势'], risks: ['风险'], actions: ['行动一', '行动二', '行动三'] };
  let call = 0;
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => {
    call += 1;
    const content = call === 1 ? diagnosisPayload : rolePayload;
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }), { status: 200 });
  });
  const result = await createConsultation('简历原文', '岗位JD');
  assert.equal(result.provider, 'maas');
  assert.equal(result.diagnosis.matchScore, 80);
  assert.deepEqual(result.opinions.map(item => item.id), ['ats', 'hr', 'technical', 'strategy']);
  assert.ok(result.opinions.every(item => item.summary === '角色结论'));
  assert.equal(result.opinions[0].name, 'ATS 筛选 Agent');
  assert.equal(fetchMock.mock.callCount(), 5);
  const diagnoseBody = JSON.parse(fetchMock.mock.calls[0].arguments[1].body);
  assert.ok(diagnoseBody.messages[1].content.includes('【候选人简历】'));
  const roleBody = JSON.parse(fetchMock.mock.calls[1].arguments[1].body);
  assert.ok(roleBody.messages[1].content.includes('【基础诊断】'));
  assert.ok(roleBody.messages[0].content.includes('不得虚构经历或岗位信息'));
  assert.equal(result.actions.length, 8);
  assert.deepEqual(result.actions[0], { role: 'ATS 筛选 Agent', content: '行动一' });
  assert.equal(result.conflicts.length, 1);
  assert.equal(result.conflicts[0].technicalView, '风险');
  assert.equal(result.decision, '建议修改并完成面试准备后投递');
});