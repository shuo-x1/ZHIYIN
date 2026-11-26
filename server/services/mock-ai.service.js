import { skillCatalog } from './skills.service.js';
import { matchResumeToJd } from './keyword-matcher.service.js';
import { sectionOf } from './gap-advice.service.js';
import { auditRewrite } from './fact-guard.service.js';

const SECTION_HEADERS = /^(?:求职意向|目标岗位|个人信息|联系方式|教育背景|教育经历|专业技能|技能清单|技能|技术栈|项目经历|工作经历|实习经历|校园经历|自我评价|获奖情况)\s*[:：]?$/;

const OUTCOME_LEAD = /^(?:成功)?(?:提升|提高|降低|减少|缩短|优化|改善|增长|节省|扩大)/;
const OUTCOME_INLINE = /(?:成功)?(?:提升|提高|降低|减少|缩短|优化|改善|增长|节省)/;
const ACTION_VERB = /(开发|设计|实现|搭建|完成|编写|重构|优化|运营|策划|管理|推动|落地|交付|维护|测试|分析|支持|对接|研发|迭代)/;
const TECH_PREFIX = /^(?:使用|采用|基于|通过|利用)\s*/;
const DUTY_PREFIX = /^(?:负责|参与|协助|主导|牵头)\s*/;

const METRIC_HINTS = {
  '编程语言': '实现效率或缺陷数',
  '前端': '首屏加载耗时或报错率',
  '后端': '接口响应时间或 QPS',
  '数据库': '查询耗时或数据量',
  '中间件': '延迟或消息积压量',
  '云与运维': '发布耗时或故障恢复时间',
  '数据与AI': '准确率或核心指标',
  '测试': '覆盖模块数或回归耗时',
  '工程能力': '维护成本或交付周期',
  '产品与设计': '转化率或核心指标',
  '协作工具': '交付周期',
  '软技能': '和谁协作、最终推动了什么结果',
  '通用职场': '业务指标',
  '经验描述': '关键指标'
};

const KEYWORD_METRICS = [
  { pattern: /测试|用例|缺陷|回归/, metric: '覆盖模块数或回归耗时' },
  { pattern: /部署|发布|上线|环境/, metric: '发布耗时或故障恢复时间' },
  { pattern: /性能|加载|首屏|渲染|卡顿/, metric: '加载耗时或报错率' },
  { pattern: /接口|服务|QPS|并发|响应/, metric: '接口响应时间或 QPS' },
  { pattern: /看板|报表|可视化/, metric: '看板使用人数或需求响应时长' },
  { pattern: /组件|页面|样式|交互|前端/, metric: '复用率或页面耗时' },
  { pattern: /协作|沟通|配合/, metric: '和谁协作、最终推动了什么结果' }
];

function cleanLines(resumeText) {
  return resumeText
    .split(/\n+/)
    .map(item => item.trim().replace(/^[-*•]\s+/, ''))
    .filter(item => item.length >= 12)
    .filter(item => !/^#|^【|^在项目经历中优先呈现[:：]/.test(item))
    .filter(item => !SECTION_HEADERS.test(item));
}

function splitLine(line) {
  const ending = /[。；！？!?;]$/.test(line) ? line.slice(-1) : '';
  const body = ending ? line.slice(0, -1) : line;
  const clauses = body.split(/[，,；;]/).map(item => item.trim()).filter(Boolean);
  return { clauses, ending, body };
}

function truncateText(text, max = 14) {
  const value = String(text || '');
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function pickMetric(line, matches) {
  const keyword = KEYWORD_METRICS.find(item => item.pattern.test(line));
  if (keyword) return keyword.metric;
  const value = line.toLowerCase();
  const hit = matches.find(item => value.includes(item.skill.toLowerCase()));
  return hit && METRIC_HINTS[hit.category] ? METRIC_HINTS[hit.category] : METRIC_HINTS['经验描述'];
}

function dataPlaceholder(metric) {
  return `[请补充真实数据：${metric}]`;
}

function buildVagueOutcomeRewrite(line, matches) {
  const { clauses, ending } = splitLine(line);
  if (clauses.length < 2) return null;
  const index = clauses.findIndex(clause => OUTCOME_LEAD.test(clause));
  if (index < 0) return null;
  const vague = clauses[index];
  if (/\d/.test(vague) || vague.length < 4) return null;
  const metric = pickMetric(line, matches);
  const rest = clauses.filter((_, i) => i !== index);
  const suggested = `${rest.join('，')}${ending || '。'}`;
  if (!rest.length || suggested.length < 12) return null;
  if (suggested === line) return null;
  return {
    title: `删掉没有数据的「${truncateText(vague, 10)}」`,
    priority: 'medium',
    target: '项目经历',
    original: line,
    suggested,
    reason: `「${vague}」没有数字支撑，留着更像凑字数。先删掉，等你有了${metric}这类真实数据，再补成一句带对比的结果。`,
    keywords: []
  };
}

function buildTechFrontRewrite(line, matches) {
  if (!matches.length) return null;
  const { clauses, ending } = splitLine(line);
  if (clauses.length < 2) return null;
  const hitIndex = clauses.findIndex(clause => {
    const value = clause.toLowerCase();
    return matches.some(item => value.includes(item.skill.toLowerCase()));
  });
  if (hitIndex < 0) return null;
  const techParts = clauses[hitIndex].match(/^(?:使用|采用|基于|通过|利用)\s*(.+?)\s*(开发|设计|实现|搭建|重构|优化|改造|升级|完成|编写)(?:了)?\s*(.+)$/);
  if (!techParts) return null;
  const [, tech, verb, techObject] = techParts;
  const dutyIndex = clauses.findIndex((clause, index) => index !== hitIndex && DUTY_PREFIX.test(clause));
  if (dutyIndex < 0) return null;
  const dutyParts = clauses[dutyIndex].match(/^(?:负责|参与|协助|主导|牵头)\s*(.+?)(开发|设计|实现|搭建|重构|优化|完成|编写|运营|管理|推动)$/);
  if (!dutyParts) return null;
  const subject = dutyParts[1];
  if (!subject || subject.length < 2) return null;
  const merged = `使用 ${tech} ${verb}${subject}${techObject}`;
  if (merged.length > line.length) return null;
  const rest = clauses.filter((_, index) => index !== hitIndex && index !== dutyIndex);
  const suggested = [merged, ...rest].join('，') + ending;
  if (suggested === line) return null;
  return {
    title: '把技术栈提到句首，并合并职责',
    priority: 'high',
    target: '项目经历',
    original: line,
    suggested,
    reason: `这句话里已经有岗位要的 ${tech}。把技术放到最前，再把「${clauses[dutyIndex]}」并进同一个动作，句子更短，招聘方先看到技术；只去掉「负责」这类弱动词，事实不变。`,
    keywords: [tech]
  };
}

const LEAD_VERB = /^(负责|参与|协助|主导|牵头)?\s*(开发|设计|实现|搭建|完成|编写|重构|优化|运营|策划|管理|推动|落地|交付|维护|测试|分析|支持|对接|梳理|整理|迭代|执行|排查|定位)/;

function buildMergeClauseRewrite(line) {
  const { clauses, ending } = splitLine(line);
  if (clauses.length !== 2) return null;
  if (OUTCOME_LEAD.test(clauses[1]) || OUTCOME_INLINE.test(clauses[1])) return null;
  if (!LEAD_VERB.test(clauses[1])) return null;
  if (clauses[0].length < 6 || clauses[1].length < 4) return null;
  const suggested = `${clauses[0]}并${clauses[1]}${ending || '。'}`;
  if (suggested === line) return null;
  return {
    title: '把两句话合成一句',
    priority: 'medium',
    target: '项目经历',
    original: line,
    suggested,
    reason: '两句都在讲你做的动作，用「并」连起来更紧凑，招聘方一眼读完；只是合并句子，没有改动任何事实。',
    keywords: []
  };
}

function buildMissingResultRewrite(line, matches) {
  if (/\d/.test(line)) return null;
  if (OUTCOME_LEAD.test(line) || OUTCOME_INLINE.test(line)) return null;
  if (!ACTION_VERB.test(line)) return null;
  const { body, ending } = splitLine(line);
  if (body.length < 18) return null;
  const metric = pickMetric(line, matches);
  const suggested = `${body}，${dataPlaceholder(metric)}${ending || '。'}`;
  if (suggested === line) return null;
  return {
    title: '给这句话补一个可验证的结果',
    priority: 'medium',
    target: '项目经历',
    original: line,
    suggested,
    reason: '这句话写清了做什么，但没有结果。补上岗位关心的指标，招聘方才知道这件事有多大；没有真实数据就先别填。',
    keywords: []
  };
}

function buildSkillOrderRewrite(resumeText, matches) {
  if (!matches.length) return null;
  const rawLines = resumeText.split(/\n/);
  const headerIndex = rawLines.findIndex(line => /^\s*(?:专业技能|技能清单|技能|技术栈)\s*[:：]?\s*$/.test(line));
  if (headerIndex < 0) return null;
  const valueIndex = rawLines.findIndex((line, index) => index > headerIndex && line.trim().length >= 6);
  if (valueIndex < 0) return null;
  const original = rawLines[valueIndex];
  const separator = ['、', '，', ',', '；', ';'].find(sep => original.includes(sep));
  if (!separator) return null;
  const tokens = original.split(separator);
  const isMatch = token => {
    const value = token.toLowerCase();
    return matches.some(item => {
      const aliases = skillCatalog[item.skill] || [];
      return value.includes(item.skill.toLowerCase()) || aliases.some(alias => value.includes(alias.toLowerCase()));
    });
  };
  const preferred = tokens.filter(isMatch);
  if (!preferred.length) return null;
  const suggested = [...preferred, ...tokens.filter(token => !isMatch(token))].join(separator);
  if (suggested === original) return null;
  return {
    id: 'mock-rewrite-skills',
    title: '把岗位要求的技能排到最前面',
    priority: 'medium',
    target: '专业技能',
    original,
    suggested,
    reason: `技能栏的技能没有增减，只是把岗位正在找的 ${preferred.map(item => item.trim()).join('、')} 放到前面，让招聘方先看到`,
    keywords: matches.map(item => item.skill).slice(0, 4)
  };
}

const REWRITE_BUILDERS = [buildMergeClauseRewrite, buildVagueOutcomeRewrite, buildTechFrontRewrite, buildMissingResultRewrite];

function buildSuggestions(resumeText, matches) {
  const candidates = [];
  const lines = cleanLines(resumeText);
  for (const build of REWRITE_BUILDERS) {
    for (const line of lines) {
      if (candidates.some(item => item.original === line)) continue;
      const item = build(line, matches);
      if (item) candidates.push({ ...item, target: sectionOf(resumeText, line) || item.target });
    }
  }
  const skillOrder = buildSkillOrderRewrite(resumeText, matches);
  if (skillOrder) candidates.push(skillOrder);
  const applicable = candidates.filter(item => !/\[请补充真实数据/.test(item.suggested));
  const pending = candidates.filter(item => /\[请补充真实数据/.test(item.suggested));
  const items = [...applicable.slice(0, 3), ...pending.slice(0, 1)].slice(0, 4);
  return items.map((item, index) => {
    const needsData = /\[请补充真实数据/.test(item.suggested);
    const fact = { ...auditRewrite(item.original, item.suggested), placeholder: needsData };
    return { ...item, id: `mock-rewrite-${index + 1}`, fact };
  });
}

export function mockDiagnose(resumeText, jdText, warning = '') {
  const match = matchResumeToJd(resumeText, jdText);
  const matches = (match ? match.matched : []).map(item => ({
    skill: item.term,
    status: 'matched',
    category: item.category,
    jdEvidence: item.jdEvidence,
    resumeEvidence: item.evidence
  }));
  const gaps = (match ? match.missing : []).map(item => ({
    skill: item.term,
    status: 'missing',
    category: item.category,
    jdEvidence: item.jdEvidence,
    advice: item.advice
  }));
  const total = matches.length + gaps.length;
  const coverage = total ? matches.length / total : 0;
  const requiredSkills = Math.round(coverage * 40);
  const hasProject = /项目|实习|工作经历/.test(resumeText);
  const experience = Math.min(30, (hasProject ? 12 : 4) + Math.round(coverage * 18));
  const keywords = Math.round(coverage * 20);
  const expression = Math.min(10, (resumeText.length >= 100 ? 5 : 2) + (/[。；]/.test(resumeText) ? 3 : 0) + (/\d/.test(resumeText) ? 2 : 0));
  const matchScore = requiredSkills + experience + keywords + expression;
  const clearGaps = gaps.map((item, index) => {
    const advice = item.advice || {};
    const noExperience = String(advice.where || '').startsWith('简历还没有');
    return {
      ...item,
      importance: index < 2 ? 'high' : 'medium',
      gapReason: item.jdEvidence ? `岗位要求“${item.jdEvidence}”，但简历里没有找到对应证据。` : `岗位要求 ${item.skill}，但简历里没有找到对应证据。`,
      suggestion: advice.sentence
        ? noExperience
          ? `先补一段真实项目经历，再写：${advice.sentence}。`
          : advice.anchor
            ? `${advice.where}补一句：${advice.sentence}。`
            : `在${advice.where}补一句：${advice.sentence}。`
        : `在项目经历里补一句 ${item.skill} 的真实用法，带上前后对比的数字。`,
      angle: advice.angle,
      where: advice.where,
      sample: advice.sample,
      sentence: advice.sentence
    };
  });
  const suggestions = buildSuggestions(resumeText, matches);
  const firstAction = clearGaps[0]
    ? `现在最该补的是 ${clearGaps[0].skill} 的真实项目经历。`
    : suggestions[0] ? '先把最相关的那句话改得更直接。' : '补充具体项目、你负责的部分和技术栈。';
  return {
    provider: 'mock',
    warning,
    matchScore,
    summary: total
      ? `岗位要求 ${total} 项技能，简历有 ${matches.length} 项证据，还差 ${clearGaps.length} 项。${firstAction}`
      : resumeText.trim()
        ? '这份 JD 里没有比对你的技能关键词，分数只能参考。先确认岗位方向和经历是否对口，再逐条看 JD 原文。'
        : '简历还是空的，先粘贴简历或从职业档案生成，再开始诊断。',
    scoreBreakdown: { requiredSkills, experience, keywords, expression },
    matches,
    gaps: clearGaps,
    suggestions,
    evidenceNotice: '本次使用本地规则诊断，结论仅适合演示和初步自查'
  };
}