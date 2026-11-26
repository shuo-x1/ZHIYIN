import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildJobRadar } from '../services/radar.service.js';

// 使用 Express 作为词典技能，避免 Node.js 的 js 别名引入额外匹配项
const jds = [
  { id: 'a', title: '后端工程师', company: '甲公司', category: '后端开发', jdText: '要求 Express 与 MySQL', collectedAt: '2026-01-01' },
  { id: 'b', title: '接口开发', company: '乙公司', category: '后端开发', jdText: '要求 Express', collectedAt: '2026-01-02' },
  { id: 'c', title: '全栈工程师', company: '外包某厂', category: '全栈开发', jdText: '要求 Express', collectedAt: '2026-01-03' }
];

test('buildJobRadar 计算匹配分、排序并聚合岗位簇', () => {
  const result = buildJobRadar(jds, '熟悉 Express');
  assert.equal(result.total, 3);
  assert.equal(result.excludedCount, 0);
  assert.equal(result.items[0].id, 'b');
  assert.equal(result.items[0].matchScore, 100);
  assert.equal(result.items[0].recommendationReason, '已覆盖 1/1 项词典技能要求');
  const a = result.items.find(item => item.id === 'a');
  assert.equal(a.matchScore, 50);
  assert.deepEqual(a.matchedSkills, ['Express']);
  assert.deepEqual(a.missingSkills, ['MySQL']);
  assert.equal(a.jdText, undefined);
  const backend = result.clusters.find(item => item.category === '后端开发');
  assert.equal(backend.count, 2);
  assert.deepEqual(backend.jobIds.sort(), ['a', 'b']);
  assert.ok(result.notice.includes('不构成岗位有效性或录用承诺'));
});

test('buildJobRadar 排除规则命中公司或正文并统计排除数', () => {
  const result = buildJobRadar(jds, '熟悉 Express', { exclusions: '外包，不存在的关键词' });
  assert.equal(result.total, 2);
  assert.equal(result.excludedCount, 1);
  assert.ok(result.items.every(item => item.id !== 'c'));
  assert.ok(!result.clusters.some(item => item.category === '全栈开发'));
});

test('buildJobRadar 单字符排除规则不生效', () => {
  const result = buildJobRadar(jds, '熟悉 Express', { exclusions: '外;包' });
  assert.equal(result.total, 3);
  assert.equal(result.excludedCount, 0);
});

test('buildJobRadar 汇总差距机会并按关联岗位数排序', () => {
  const many = [
    { id: 'j1', title: '一', company: 'A', category: '后端开发', jdText: '要求 MySQL 与 Redis' },
    { id: 'j2', title: '二', company: 'B', category: '后端开发', jdText: '要求 MySQL' },
    { id: 'j3', title: '三', company: 'C', category: '后端开发', jdText: '要求 Docker' }
  ];
  const result = buildJobRadar(many, '无相关技能');
  assert.equal(result.opportunities[0].skill, 'MySQL');
  assert.equal(result.opportunities[0].relatedJobCount, 2);
  assert.deepEqual(result.opportunities[0].jobIds, ['j1', 'j2']);
  assert.equal(result.opportunities[1].skill, 'Redis');
  assert.equal(result.opportunities[1].relatedJobCount, 1);
  assert.ok(result.opportunities[0].suggestion.includes('不代表必然获得投递资格'));
});

test('buildJobRadar 无词典技能岗位给出语义匹配提示且分数为0', () => {
  const result = buildJobRadar([{ id: 'p', title: '产品经理', company: 'D', category: '产品', jdText: '负责品牌设计' }], '任意简历');
  assert.equal(result.items[0].matchScore, 0);
  assert.equal(result.items[0].recommendationReason, '需要 MaaS 进一步进行语义匹配');
  assert.deepEqual(result.opportunities, []);
});

test('buildJobRadar 空岗位集合返回空结果', () => {
  const result = buildJobRadar([], '任意简历');
  assert.equal(result.total, 0);
  assert.deepEqual(result.items, []);
  assert.deepEqual(result.clusters, []);
  assert.deepEqual(result.opportunities, []);
});