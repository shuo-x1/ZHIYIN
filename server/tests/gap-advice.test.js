import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGapAdvice } from '../services/gap-advice.service.js';
import { mockDiagnose } from '../services/mock-ai.service.js';

test('不同类别的缺口给出不同检查角度', () => {
  const resume = '项目经历\n负责订单系统开发，使用 React 重构结算页';
  const db = buildGapAdvice('MySQL', '数据库', resume);
  const cloud = buildGapAdvice('Docker', '云与运维', resume);
  const soft = buildGapAdvice('团队协作', '软技能', resume);
  assert.notEqual(db.angle, cloud.angle);
  assert.notEqual(cloud.angle, soft.angle);
  assert.equal(db.asks.length, 3);
  assert.ok(db.sample.includes('MySQL'));
  assert.ok(cloud.sample.includes('Docker'));
});

test('缺失词建议定位到简历里已有的段落', () => {
  const resume = '项目经历\n负责订单系统开发，使用 React 重构结算页，耗时下降 42%';
  const advice = buildGapAdvice('TypeScript', '编程语言', resume);
  assert.ok(advice.where.includes('项目经历'));
  assert.ok(advice.where.includes('React'));
});

test('没有经历段落时提示先补一段真实经历', () => {
  const advice = buildGapAdvice('Docker', '云与运维', '张三 本科 计算机');
  assert.ok(advice.where.includes('先补一段真实经历'));
});

test('诊断缺口建议按类别区分，不是同一句', () => {
  const resume = '项目经历\n负责订单系统开发，使用 React 重构结算页';
  const result = mockDiagnose(resume, '要求熟悉 React、MySQL、Docker，具备团队协作能力');
  const texts = result.gaps.map(item => item.suggestion);
  assert.ok(texts.length >= 2);
  assert.ok(new Set(texts).size > 1);
  assert.ok(result.gaps.every(item => item.where && item.sample));
});