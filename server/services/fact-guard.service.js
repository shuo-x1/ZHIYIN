import { skillCatalog } from './skills.service.js';
import { LEXICON } from './keyword-matcher.service.js';

export const NUMBER_RE = /\d+(?:\.\d+)?\s*(?:%|％|万|亿|人|次|天|小时|个|项|款|元|倍|ms|毫秒|秒|分钟)/g;
export const YEAR_RE = /(?:19|20)\d{2}\s*年?/g;

export function normalize(value) {
  return String(value).replace(/\s+/g, '').toLowerCase();
}

function collectMatches(text, pattern) {
  const found = new Set();
  const source = String(text || '');
  const regex = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
  let match = regex.exec(source);
  while (match) {
    found.add(normalize(match[0]));
    match = regex.exec(source);
  }
  return found;
}

function aliasRegex(alias) {
  const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return /^[a-z0-9.+#]+$/i.test(alias)
    ? new RegExp(`(?<![a-z0-9.])${escaped}(?![a-z0-9])`, 'gi')
    : new RegExp(escaped, 'gi');
}

const SOFT_CATEGORIES = new Set(['工程能力', '软技能', '通用职场', '经验描述']);

function scanLexicon(text, includeSoft) {
  const source = String(text || '');
  const found = new Map();
  for (const item of LEXICON) {
    if (!includeSoft && SOFT_CATEGORIES.has(item.category)) continue;
    for (const alias of [item.term, ...item.aliases]) {
      const match = aliasRegex(alias).exec(source);
      if (match && !found.has(item.term)) found.set(item.term, { skill: item.term, matched: match[0], index: match.index, category: item.category });
    }
  }
  return found;
}

function scanCatalog(text, found) {
  const source = String(text || '');
  for (const [skill, aliases] of Object.entries(skillCatalog)) {
    if (found.has(skill)) continue;
    const matchedTexts = [...found.values()].map(item => item.matched.toLowerCase());
    if (aliases.every(alias => matchedTexts.some(text => text.includes(alias.toLowerCase())))) continue;
    for (const alias of aliases) {
      const match = aliasRegex(alias).exec(source);
      if (match && !found.has(skill)) { found.set(skill, { skill, matched: match[0], index: match.index }); break; }
    }
  }
  return found;
}

function collectSkills(text) {
  return new Set([...scanCatalog(text, scanLexicon(text, true)).values()].map(item => normalize(item.skill)));
}

export function collectSkillEntries(text) {
  return [...scanCatalog(text, scanLexicon(text, false)).values()];
}

export function auditRewrite(original, suggested) {
  const before = { numbers: collectMatches(original, NUMBER_RE), years: collectMatches(original, YEAR_RE), skills: collectSkills(original) };
  const after = { numbers: collectMatches(suggested, NUMBER_RE), years: collectMatches(suggested, YEAR_RE), skills: collectSkills(suggested) };

  const added = [];
  const removed = [];
  for (const [type, label] of [['numbers', '数字结果'], ['years', '时间年份'], ['skills', '技能']]) {
    for (const value of after[type]) {
      if (!before[type].has(value)) added.push({ type, label, value });
    }
    for (const value of before[type]) {
      if (!after[type].has(value)) removed.push({ type, label, value });
    }
  }

  return {
    pass: added.length === 0,
    added,
    removed,
    summary: added.length
      ? `改写里新增了原文没有的${added.map(item => `${item.label}「${item.value}」`).join('、')}，不能直接应用`
      : removed.length
        ? `改写没有新增事实，但少了${removed.map(item => `${item.label}「${item.value}」`).join('、')}，请确认是你要删的`
        : '改写前后事实完全一致，只调整了表达和顺序',
    provider: 'rules'
  };
}

export function auditResumeFacts(baseText, nextText) {
  return auditRewrite(baseText, nextText);
}