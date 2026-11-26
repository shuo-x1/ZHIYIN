import { NUMBER_RE, YEAR_RE, collectSkillEntries, normalize } from './fact-guard.service.js';

const SECTION_TITLE = /^(?:求职意向|目标岗位|个人信息|联系方式|教育背景|教育经历|专业技能|技能清单|技能|技术栈|项目经历|工作经历|实习经历|校园经历|自我评价|获奖情况)\s*[:：]?$/;

function cleanLine(raw) {
  return String(raw || '').trim().replace(/^[-*•]\s+/, '');
}

export function extractFacts(text) {
  const facts = [];
  String(text || '').split(/\n/).forEach((raw, index) => {
    const line = cleanLine(raw);
    if (!line || SECTION_TITLE.test(line)) return;
    for (const value of line.match(NUMBER_RE) || []) {
      facts.push({ type: 'number', label: '数字结果', value: value.trim(), line: index + 1, context: line });
    }
    for (const value of line.match(YEAR_RE) || []) {
      facts.push({ type: 'year', label: '时间年份', value: value.trim(), line: index + 1, context: line });
    }
    for (const entry of collectSkillEntries(line)) {
      facts.push({ type: 'skill', label: '技能', value: entry.matched, skill: entry.skill, line: index + 1, context: line });
    }
  });
  return facts;
}

function factKey(fact) {
  return `${fact.type}:${normalize(fact.skill || '')}:${normalize(fact.value)}`;
}

export function traceResume(resumeText) {
  const facts = extractFacts(resumeText);
  const summary = {};
  for (const fact of facts) summary[fact.type] = (summary[fact.type] || 0) + 1;
  const lines = [...new Set(facts.map(item => item.line))]
    .sort((a, b) => a - b)
    .map(line => ({ line, facts: facts.filter(item => item.line === line) }));
  return { facts, lines, summary, total: facts.length };
}

export function diffFacts(baseText, nextText) {
  const before = extractFacts(baseText);
  const after = extractFacts(nextText);
  const beforeKeys = new Set(before.map(factKey));
  const afterKeys = new Set(after.map(factKey));
  const added = after.filter(item => !beforeKeys.has(factKey(item)));
  const removed = before.filter(item => !afterKeys.has(factKey(item)));
  const keptCount = after.filter(item => beforeKeys.has(factKey(item))).length;
  return {
    pass: added.length === 0,
    added,
    removed,
    keptCount,
    beforeCount: before.length,
    afterCount: after.length,
    summary: added.length
      ? `改写里新增了原文没有的${added.map(item => `${item.label}「${item.value}」`).join('、')}`
      : removed.length
        ? `改写没有新增事实，但少了${removed.map(item => `${item.label}「${item.value}」`).join('、')}`
        : '改写前后事实完全一致'
  };
}