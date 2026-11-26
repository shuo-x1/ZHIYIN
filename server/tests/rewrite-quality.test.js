import test from 'node:test';
import assert from 'node:assert/strict';
import { mockDiagnose } from '../services/mock-ai.service.js';
import { auditRewrite } from '../services/fact-guard.service.js';

const RESUME = [
  '张明',
  '求职意向：前端开发工程师',
  '专业技能',
  'HTML、CSS、JavaScript、Vue、Git',
  '项目经历',
  '负责订单系统前端开发，使用 React 重构结算页，开发了 12 个公共组件。',
  '参与数据看板项目，设计可视化图表，提升了团队协作效率。',
  '协助产品梳理需求文档，维护前端组件文档。'
].join('\n');

const JD = '要求熟悉 React、TypeScript，了解性能优化，具备团队协作能力。';

test('所有改写建议都不新增原文没有的事实', () => {
  const result = mockDiagnose(RESUME, JD);
  assert.ok(result.suggestions.length > 0);
  for (const item of result.suggestions) {
    const fact = auditRewrite(item.original, item.suggested);
    assert.equal(fact.pass, true, `${item.title} 新增了事实：${fact.summary}`);
  }
});

test('不再产生把结果状语提到句首的病句', () => {
  const result = mockDiagnose(RESUME, JD);
  for (const item of result.suggestions) {
    assert.ok(!/^(?:成功)?(?:提升|提高|降低|减少|缩短|优化|改善)了/.test(item.suggested), `病句：${item.suggested}`);
  }
});

test('改写建议类型不止「换语序」一种', () => {
  const result = mockDiagnose(RESUME, JD);
  assert.ok(new Set(result.suggestions.map(item => item.title)).size >= 2);
});

test('两个动作句会合并成一句', () => {
  const resume = ['项目经历', '协助产品梳理需求文档，维护前端组件文档。'].join('\n');
  const result = mockDiagnose(resume, '要求 React');
  const merged = result.suggestions.find(item => item.title === '把两句话合成一句');
  assert.ok(merged);
  assert.equal(merged.suggested, '协助产品梳理需求文档并维护前端组件文档。');
  assert.equal(merged.fact.pass, true);
});

test('需要补数据的建议排在可应用建议之后，且数量受限', () => {
  const result = mockDiagnose(RESUME, JD);
  const pending = result.suggestions.filter(item => /\[请补充真实数据/.test(item.suggested));
  assert.ok(pending.length <= 1);
  const firstPending = result.suggestions.findIndex(item => /\[请补充真实数据/.test(item.suggested));
  if (firstPending >= 0) {
    assert.ok(result.suggestions.slice(firstPending + 1).every(item => /\[请补充真实数据/.test(item.suggested)));
  }
});

test('每条改写都带事实校验结果', () => {
  const result = mockDiagnose(RESUME, JD);
  for (const item of result.suggestions) {
    assert.ok(item.fact && typeof item.fact.pass === 'boolean');
    assert.equal(item.fact.placeholder, /\[请补充真实数据/.test(item.suggested));
  }
});