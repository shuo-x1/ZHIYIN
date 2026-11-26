import test from 'node:test';
import assert from 'node:assert/strict';
import { extractJdKeywords, matchResumeToJd, tfidfCosine, tokenize } from '../services/keyword-matcher.service.js';

test('从 JD 中抽出技能类关键词', () => {
  const keywords = extractJdKeywords('熟悉 React、TypeScript，了解 Docker 和 Kubernetes，有性能优化经验');
  const terms = keywords.map(item => item.term);
  assert.ok(terms.includes('React'));
  assert.ok(terms.includes('TypeScript'));
  assert.ok(terms.includes('Docker'));
  assert.ok(terms.includes('Kubernetes'));
  assert.ok(keywords.every(item => item.category && item.weight > 0));
});

test('识别简历里缺失的岗位关键词', () => {
  const resume = '负责 React 页面开发，使用 JavaScript 完成组件。';
  const jd = '要求熟悉 React、TypeScript，了解 Docker。';
  const match = matchResumeToJd(resume, jd);
  const missing = match.missing.map(item => item.term);
  assert.ok(missing.includes('TypeScript'));
  assert.ok(missing.includes('Docker'));
  assert.ok(!missing.includes('React'));
});

test('关键词覆盖越高匹配分越高', () => {
  const jd = '要求熟悉 React、TypeScript、JavaScript。';
  const low = matchResumeToJd('负责后端接口开发与数据库维护', jd);
  const high = matchResumeToJd('熟练使用 React、TypeScript、JavaScript 开发前端页面', jd);
  assert.ok(high.score > low.score);
  assert.ok(high.skillCoverage > low.skillCoverage);
});

test('没有岗位描述时返回 null', () => {
  assert.equal(matchResumeToJd('任意简历文本', ''), null);
  assert.equal(matchResumeToJd('任意简历文本', '   '), null);
});

test('同一段文本的余弦相似度为 1', () => {
  const text = '使用 React 和 TypeScript 开发组件库，优化页面性能';
  assert.ok(tfidfCosine(text, text) > 0.99);
});

test('分词过滤停用词并切出中文二元组', () => {
  const tokens = tokenize('我们负责 React 组件的性能优化');
  assert.ok(tokens.includes('react'));
  assert.ok(tokens.includes('性能'));
  assert.ok(!tokens.includes('的'));
});

test('关键词按类别分组输出', () => {
  const match = matchResumeToJd('使用 React 做前端', '熟悉 React、Docker、团队协作');
  const names = match.categories.map(group => group.name);
  assert.ok(names.includes('前端'));
  assert.ok(names.includes('云与运维'));
  assert.ok(names.includes('软技能'));
  assert.equal(match.matched.length + match.missing.length, match.total);
});