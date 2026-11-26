const SECTION_PATTERNS = [
  { pattern: /项目经历|项目经验|项目实践/, label: '项目经历' },
  { pattern: /工作经历|工作经验/, label: '工作经历' },
  { pattern: /实习经历/, label: '实习经历' },
  { pattern: /校园经历|社会实践/, label: '校园经历' }
];

const SPECS = {
  '编程语言': {
    angle: '技术落地',
    asks: ['用在哪段经历、你负责哪一块', '为什么选这门语言、解决了什么限制', '上线后的耗时、效率或成本变化'],
    sample: skill => `在 [项目/模块] 用 ${skill} 实现 [功能]，[指标] 从 __ 改到 __`,
    sentence: skill => `用 ${skill} 重写 ___ 模块，缺陷从 ___ 降到 ___`
  },
  '前端': {
    angle: '页面与体验',
    asks: ['哪个页面或组件用到、你负责哪部分', '解决了什么交互或性能问题', '加载耗时、转化率等结果变化'],
    sample: skill => `用 ${skill} 重构 [页面/组件]，[加载耗时/报错率] 从 __ 降到 __`,
    sentence: skill => `用 ${skill} 重构 ___ 页面，加载耗时从 ___ 降到 ___`
  },
  '后端': {
    angle: '接口与链路',
    asks: ['哪个接口或服务用到、你的职责', '并发量、响应时间、可用性要求', '上线后的稳定性或成本变化'],
    sample: skill => `用 ${skill} 支撑 [接口/服务]，[QPS/响应时间] 从 __ 到 __`,
    sentence: skill => `用 ${skill} 支撑 ___ 接口，响应时间从 ___ 降到 ___`
  },
  '数据库': {
    angle: '数据与性能',
    asks: ['承载多少数据量或写入量', '查询、延迟优化了多少', '主从、备份或故障兜底怎么做的'],
    sample: skill => `用 ${skill} 承载 [数据量] 数据，[查询耗时] 从 __ 降到 __`,
    sentence: skill => `用 ${skill} 承载 ___ 条数据，查询耗时从 ___ 降到 ___`
  },
  '中间件': {
    angle: '消息与稳定性',
    asks: ['消息量或缓存命中率是多少', '怎么处理积压、重复或丢失', '对上游响应时间的影响'],
    sample: skill => `用 ${skill} 处理 [消息量/缓存]，[积压/延迟] 从 __ 降到 __`,
    sentence: skill => `用 ${skill} 处理 ___ 条消息，延迟从 ___ 降到 ___`
  },
  '云与运维': {
    angle: '部署与发布',
    asks: ['管理多少个服务或环境', '发布频率和回滚耗时', '监控覆盖率或故障恢复时间'],
    sample: skill => `用 ${skill} 管理 [服务数量] 个服务，发布从 __ 缩短到 __`,
    sentence: skill => `用 ${skill} 部署 ___ 个服务，发布耗时从 ___ 缩短到 ___`
  },
  '数据与AI': {
    angle: '数据与效果',
    asks: ['处理的数据规模或标注量', '模型或看板的核心指标', '上线后带来的业务收益'],
    sample: skill => `用 ${skill} 处理 [数据规模]，[准确率/指标] 从 __ 提升到 __`,
    sentence: skill => `用 ${skill} 处理 ___ 条数据，准确率从 ___ 提到 ___`
  },
  '测试': {
    angle: '质量保障',
    asks: ['覆盖哪些模块和场景', '拦截了多少缺陷、漏测率多少', '回归测试耗时变化'],
    sample: skill => `用 ${skill} 覆盖 [模块] 的 [场景]，拦截 __ 个缺陷，回归从 __ 缩短到 __`,
    sentence: skill => `用 ${skill} 覆盖 ___ 个模块，拦截 ___ 个缺陷`
  },
  '工程能力': {
    angle: '工程方法',
    asks: ['改的是哪套代码或流程', '具体做了哪几步、谁来用', '维护成本或交付效率的变化'],
    sample: skill => `围绕 ${skill} 改造 [代码/流程]，[维护成本/交付周期] 从 __ 到 __`,
    sentence: skill => `围绕 ${skill} 改造 ___，交付周期从 ___ 缩短到 ___`
  },
  '产品与设计': {
    angle: '需求与决策',
    asks: ['需求来自哪类用户或问题', '方案怎么取舍、放弃了什么', '上线后的核心数据'],
    sample: skill => `针对 [用户问题] 用 ${skill} 做了 [方案]，[指标] 从 __ 到 __`,
    sentence: skill => `用 ${skill} 做了 ___ 方案，转化率从 ___ 提到 ___`
  },
  '协作工具': {
    angle: '协作与流程',
    asks: ['团队规模和你担任的角色', '流程怎么落地的', '协作效率或交付节奏的变化'],
    sample: skill => `在 [团队规模] 的团队用 ${skill} 管理 [流程]，[交付周期] 从 __ 到 __`,
    sentence: skill => `用 ${skill} 管理 ___ 人团队的任务，交付周期从 ___ 缩短到 ___`
  },
  '软技能': {
    angle: '协作场景',
    asks: ['和谁协作、你具体做了什么', '遇到什么分歧或难点', '最后推动了什么可验证的结果'],
    sample: skill => `在 [项目] 和 [协作方] 推进 [事项]，遇到 [难点] 用 __ 解决，最终 __`,
    sentence: skill => `在 ___ 项目里和 ___ 协作，推动 ___ 落地`
  },
  '通用职场': {
    angle: '业务结果',
    asks: ['负责的业务范围和周期', '核心指标是什么', '从多少做到多少'],
    sample: skill => `负责 [业务范围]，用 ${skill} 把 [指标] 从 __ 提到 __`,
    sentence: skill => `用 ${skill} 把 ___ 从 ___ 提到 ___`
  },
  '经验描述': {
    angle: '具体做法',
    asks: ['具体做了哪几步', '产出了什么（文档、系统、方案）', '谁在用、效果如何'],
    sample: skill => `在 [项目] 中围绕 ${skill} 做了 [动作]，产出 [结果]，[使用方] 在用`,
    sentence: skill => `围绕 ${skill} 做了 ___，产出 ___`
  }
};

function truncate(text, max = 26) {
  const value = String(text || '').replace(/\s+/g, ' ').trim();
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function locateSection(resumeText) {
  const lines = String(resumeText || '').split(/\n/).map(line => line.trim()).filter(Boolean);
  for (const section of SECTION_PATTERNS) {
    if (lines.some(line => section.pattern.test(line) && line.length <= 14)) return section.label;
  }
  for (const section of SECTION_PATTERNS) {
    if (section.pattern.test(resumeText)) return section.label;
  }
  return '';
}

function sectionOf(resumeText, anchor) {
  const key = String(anchor || '').replace(/…$/, '');
  if (!key) return '';
  const lines = String(resumeText || '').split(/\n/).map(line => line.trim()).filter(Boolean);
  let current = '';
  for (const line of lines) {
    const matched = SECTION_PATTERNS.find(section => section.pattern.test(line) && line.length <= 14);
    if (matched) { current = matched.label; continue; }
    if (line.includes(key)) return current;
  }
  return '';
}

const ANCHOR_SKIP = /求职意向|目标岗位|个人信息|联系方式|教育背景|教育经历|专业技能|技能清单|技术栈|获奖|证书|自我评价|工作地点/;

function anchorCandidates(resumeText) {
  return String(resumeText || '')
    .split(/\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => line.replace(/^(项目经历|项目经验|项目实践|工作经历|工作经验|实习经历|校园经历|社会实践)\s*[:：]\s*/, ''))
    .filter(line => line.length >= 18 && !ANCHOR_SKIP.test(line));
}

function findAnchor(resumeText, skill, used = []) {
  const candidates = anchorCandidates(resumeText);
  const taken = new Set(used.map(item => truncate(item)));
  const value = String(skill || '').toLowerCase();
  const exact = candidates.find(line => value && line.toLowerCase().includes(value) && !taken.has(truncate(line)));
  if (exact) return truncate(exact);
  const action = candidates.find(line => /^(负责|参与|协助|主导|牵头|开发|设计|搭建|优化|重构|运营|管理|推动|完成|实现)/.test(line) && !taken.has(truncate(line)));
  if (action) return truncate(action);
  const rest = candidates.find(line => !taken.has(truncate(line)));
  return truncate(rest || '');
}

export function buildGapAdvice(skill, category, resumeText, matched = [], used = []) {
  const spec = SPECS[category] || SPECS['经验描述'];
  const taken = new Set(used.map(item => truncate(item)));
  const sameCategory = matched.find(item => item.category === category && item.evidence && !taken.has(truncate(item.evidence)));
  const anchor = sameCategory?.evidence ? truncate(sameCategory.evidence) : findAnchor(resumeText, skill, used);
  const section = sectionOf(resumeText, anchor) || locateSection(resumeText);
  let where;
  if (!section && !anchor) where = '简历还没有项目或工作经历，先补一段真实经历';
  else if (anchor) where = `${section || '经历'}里「${anchor}」这句后面`;
  else where = `${section || '项目经历'}里最相关的一段`;
  const sentence = spec.sentence(skill).replace(/([\u4e00-\u9fa5])\s+(?=[\u4e00-\u9fa5])/g, '$1');
  return {
    angle: spec.angle,
    where,
    asks: spec.asks,
    sample: spec.sample(skill),
    sentence,
    anchor
  };
}

export { SPECS, sectionOf };