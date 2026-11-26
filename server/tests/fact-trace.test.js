import test from 'node:test';
import assert from 'node:assert/strict';
import { extractFacts, traceResume, diffFacts } from '../services/fact-trace.service.js';

test('识别数字、年份和技能，并标出所在行号', () => {
  const resume = ['项目经历', '负责订单开发，使用 React 重构，开发了 12 个组件。', '2019-2023 某大学 本科'].join('\n');
  const facts = extractFacts(resume);
  assert.ok(facts.some(item => item.type === 'number' && item.value.includes('12') && item.line === 2));
  assert.ok(facts.some(item => item.type === 'skill' && item.skill === 'React' && item.line === 2));
  assert.ok(facts.some(item => item.type === 'year' && item.line === 3));
});

test('按行分组返回事实，跳跃标题行', () => {
  const resume = ['项目经历', '开发了 12 个组件。', '专业技能', 'React、Vue'].join('\n');
  const trace = traceResume(resume);
  assert.ok(trace.lines.every(group => !['项目经历', '专业技能'].includes(group.facts[0].context)));
  assert.ok(trace.summary.number >= 1);
  assert.equal(trace.total, trace.facts.length);
});

test('改写新增数字时 diff 不通过', () => {
  const diff = diffFacts('开发了 12 个组件。', '开发了 20 个组件。');
  assert.equal(diff.pass, false);
  assert.ok(diff.added.some(item => item.value.includes('20')));
  assert.ok(diff.removed.some(item => item.value.includes('12')));
});

test('只调整语序时 diff 通过', () => {
  const diff = diffFacts('负责订单开发，使用 React 重构结算页。', '使用 React 重构结算页，负责订单开发。');
  assert.equal(diff.pass, true);
  assert.equal(diff.added.length, 0);
});

test('新增技能时 diff 不通过', () => {
  const diff = diffFacts('使用 Vue 开发页面。', '使用 Vue 和 React 开发页面。');
  assert.equal(diff.pass, false);
  assert.ok(diff.added.some(item => item.type === 'skill'));
});