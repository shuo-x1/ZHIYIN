import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mockDiagnose } from '../services/mock-ai.service.js';

// 测试数据统一使用 Express，避免 Node.js 中的 js 别名干扰分数计算
const strongResume = '负责订单模块开发，使用Express完成接口设计。'.padEnd(120, '项目实践。') + '2024年性能提升30%；';

test('mockDiagnose 部分覆盖时给出确定的分数构成', () => {
  const result = mockDiagnose(strongResume, '需要 Express 和 MySQL 经验');
  assert.equal(result.provider, 'mock');
  assert.equal(result.warning, '');
  assert.deepEqual(result.matches.map(item => item.skill), ['Express']);
  assert.deepEqual(result.gaps.map(item => item.skill), ['MySQL']);
  // 覆盖率 1/2：requiredSkills=round(0.5*40)=20，experience=min(30,12+round(0.5*18))=21，keywords=round(0.5*20)=10
  assert.equal(result.scoreBreakdown.requiredSkills, 20);
  assert.equal(result.scoreBreakdown.experience, 21);
  assert.equal(result.scoreBreakdown.keywords, 10);
  assert.equal(result.scoreBreakdown.expression, 10);
  assert.equal(result.matchScore, 61);
  assert.ok(result.summary.includes('岗位要求 2 项技能'));
  assert.ok(result.summary.includes('简历有 1 项证据'));
  assert.ok(result.summary.includes('还差 1 项'));
  assert.ok(result.summary.includes('最该补的是 MySQL 的真实项目经历'));
  assert.ok(result.evidenceNotice.includes('本地规则诊断'));
});

test('mockDiagnose 完全覆盖时各项得分达到上限', () => {
  const result = mockDiagnose(strongResume, '要求 Express');
  assert.equal(result.scoreBreakdown.requiredSkills, 40);
  assert.equal(result.scoreBreakdown.experience, 30);
  assert.equal(result.scoreBreakdown.keywords, 20);
  assert.equal(result.matchScore, 100);
  assert.equal(result.gaps.length, 0);
});

test('mockDiagnose JD 无词典技能时返回语义诊断提示', () => {
  const result = mockDiagnose('普通文本', '招聘品牌设计师');
  assert.equal(result.matchScore, 6);
  assert.equal(result.scoreBreakdown.requiredSkills, 0);
  assert.equal(result.scoreBreakdown.experience, 4);
  assert.equal(result.scoreBreakdown.keywords, 0);
  assert.equal(result.scoreBreakdown.expression, 2);
  assert.ok(result.summary.includes('没有比对你的技能关键词'));
  assert.deepEqual(result.suggestions, []);
});

test('mockDiagnose 结构化负责句式被合并且不虚构事实', () => {
  const result = mockDiagnose('负责订单模块开发，使用Express完成接口设计。', '要求 Express');
  assert.equal(result.suggestions.length, 1);
  const suggestion = result.suggestions[0];
  assert.equal(suggestion.original, '负责订单模块开发，使用Express完成接口设计。');
  assert.equal(suggestion.suggested, '使用 Express 完成订单模块接口设计。');
  assert.equal(suggestion.id, 'mock-rewrite-1');
  assert.deepEqual(suggestion.keywords, ['Express']);
  assert.equal(suggestion.fact.pass, true);
  assert.ok(suggestion.reason.includes('事实不变'));
});

test('mockDiagnose 缺少职责产出结构时不做猜测性改写', () => {
  const result = mockDiagnose('负责支付系统日常维护工作。', '要求 Express');
  assert.deepEqual(result.suggestions, []);
});

test('mockDiagnose 没有负责句式时不做标签式改写', () => {
  const result = mockDiagnose('参与电商平台项目开发工作。', '要求 Express');
  assert.deepEqual(result.suggestions, []);
});

test('mockDiagnose 短行与无内容简历不产生改写建议', () => {
  assert.deepEqual(mockDiagnose('太短', '要求 Express').suggestions, []);
  assert.deepEqual(mockDiagnose('', '要求 Express').suggestions, []);
});

test('mockDiagnose 透传降级警告并计算表达分各项', () => {
  const result = mockDiagnose('有数字2024和标点。', '要求 Express', 'MaaS 暂不可用');
  assert.equal(result.warning, 'MaaS 暂不可用');
  // 长度不足100记2分，含标点3分，含数字2分，共7分
  assert.equal(result.scoreBreakdown.expression, 7);
});