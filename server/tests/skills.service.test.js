import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSkills, findEvidence, skillCatalog } from '../services/skills.service.js';

test('analyzeSkills 区分已覆盖技能与缺失技能并生成证据', () => {
  const resume = '使用 Express 开发订单接口。';
  const jd = '要求熟悉 Express 和 MySQL。';
  const { matches, gaps } = analyzeSkills(resume, jd);
  assert.deepEqual(matches.map(item => item.skill), ['Express']);
  assert.deepEqual(gaps.map(item => item.skill), ['MySQL']);
  assert.equal(matches[0].status, 'matched');
  assert.ok(matches[0].jdEvidence.includes('Express'));
  assert.ok(matches[0].resumeEvidence.includes('Express'));
  assert.equal(gaps[0].status, 'missing');
  assert.equal(gaps[0].resumeEvidence, '');
  assert.equal(gaps[0].importance, 'high');
  assert.ok(gaps[0].suggestion.includes('真实实践'));
});

test('analyzeSkills 缺失技能超过三项时后续标记为 medium', () => {
  const { matches, gaps } = analyzeSkills('没有相关经验', '需要 Express、MySQL、Redis、Docker、Kubernetes。');
  assert.equal(matches.length, 0);
  assert.deepEqual(gaps.map(item => item.skill), ['Express', 'MySQL', 'Redis', 'Docker', 'Kubernetes']);
  assert.deepEqual(gaps.map(item => item.importance), ['high', 'high', 'high', 'medium', 'medium']);
});

test('analyzeSkills 英文别名遵循单词边界，json 不会误判为 JS', () => {
  const { matches } = analyzeSkills('接触过 json 配置', '团队使用 JavaScript。');
  assert.equal(matches.length, 0);
  const hit = analyzeSkills('熟悉 JS 开发', '需要 js 经验');
  assert.ok(hit.matches.some(item => item.skill === 'JavaScript'));
});

test('analyzeSkills Node.js 中的 js 不会误命中 JavaScript', () => {
  // js 别名的前置边界包含点号，Node.js 只命中 Node.js 技能
  const { matches } = analyzeSkills('使用 Node.js 开发', '要求 Node.js');
  assert.deepEqual(matches.map(item => item.skill), ['Node.js']);
});

test('analyzeSkills 独立 JS 命中 JavaScript，文件扩展名不命中', () => {
  assert.ok(analyzeSkills('熟悉 JS 开发', '需要 JS 经验').matches.some(item => item.skill === 'JavaScript'));
  const { matches, gaps } = analyzeSkills('编辑过 index.js 文件', '要求 JavaScript');
  assert.equal(matches.length, 0);
  assert.deepEqual(gaps.map(item => item.skill), ['JavaScript']);
});

test('analyzeSkills 支持中文别名与缩写别名', () => {
  const micro = analyzeSkills('负责微服务治理', '要求微服务经验');
  assert.ok(micro.matches.some(item => item.skill === '微服务'));
  const k8s = analyzeSkills('使用 k8s 部署', '要求 Kubernetes');
  assert.ok(k8s.matches.some(item => item.skill === 'Kubernetes'));
});

test('analyzeSkills 只分析 JD 中出现的技能', () => {
  const { matches, gaps } = analyzeSkills('精通 Python 和 Django', '岗位只做品牌设计');
  assert.equal(matches.length, 0);
  assert.equal(gaps.length, 0);
});

test('findEvidence 截取包含别名的句子，无匹配返回空串', () => {
  const text = '自我介绍。\n使用 Express 完成接口开发。\n其他经历';
  const evidence = findEvidence(text, skillCatalog['Express']);
  assert.equal(evidence, '使用 Express 完成接口开发。');
  assert.equal(findEvidence(text, ['not-exist-stack']), '');
});

test('findEvidence 长句无分隔符时限制截取长度', () => {
  const text = `前缀${'内容'.repeat(100)}Express${'后缀'.repeat(100)}`;
  const evidence = findEvidence(text, skillCatalog['Express']);
  assert.ok(evidence.includes('Express'));
  assert.ok(evidence.length > 0);
  assert.ok(evidence.length < text.length);
});