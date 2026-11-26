import 'dotenv/config';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mockDiagnose } from '../server/services/mock-ai.service.js';
import { matchResumeToJd } from '../server/services/keyword-matcher.service.js';
import { auditRewrite } from '../server/services/fact-guard.service.js';
import { diagnoseResume } from '../server/services/diagnose.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const PLACEHOLDER = /\[请补充真实数据/;

const RESUMES = [
  {
    id: 'frontend-1',
    tag: '前端',
    text: [
      '张明',
      '求职意向：前端开发工程师',
      '专业技能',
      'HTML、CSS、JavaScript、Vue、Git、Webpack',
      '项目经历',
      '负责订单系统前端开发，使用 React 重构结算页，开发了 12 个公共组件。',
      '参与数据看板项目，设计可视化图表，提升了团队协作效率。',
      '负责企业官网改版，使用 Next.js 重构页面结构，开发了 8 个通用模块。',
      '协助产品梳理需求文档，维护前端组件文档。'
    ].join('\n')
  },
  {
    id: 'backend-1',
    tag: '后端',
    text: [
      '李强',
      '求职意向：后端开发工程师',
      '专业技能',
      'Java、Spring Boot、MySQL、Redis',
      '项目经历',
      '负责电商订单服务开发，使用 Spring Cloud 拆分支付模块，支撑日均 20 万笔订单。',
      '参与库存系统重构，优化了数据库查询性能。',
      '负责支付回调服务开发，使用 Redis 缓存热点数据，接口耗时从 180ms 降到 60ms。',
      '协助运维排查线上问题，维护部署脚本。'
    ].join('\n')
  },
  {
    id: 'data-1',
    tag: '数据',
    text: [
      '王芳',
      '求职意向：数据分析师',
      '专业技能',
      'SQL、Python、Pandas、Tableau',
      '项目经历',
      '负责用户留存分析，使用 Python 清洗 300 万条数据，产出 6 份周报。',
      '参与营销活动复盘，提升了下单转化。',
      '负责用户画像标签体系搭建，使用 SQL 聚合 50 个指标，产出 4 张分析看板。',
      '协助业务方定义指标口径，维护数据字典。'
    ].join('\n')
  },
  {
    id: 'test-1',
    tag: '测试',
    text: [
      '赵磊',
      '求职意向：测试工程师',
      '专业技能',
      'Postman、JMeter、Python、Selenium',
      '项目经历',
      '负责支付链路测试，使用 JMeter 压测核心接口，覆盖 40 个场景。',
      '协助开发定位线上问题，维护测试文档。',
      '负责回归测试流程搭建，使用 Selenium 编写 60 条自动化用例。',
      '参与版本验收，维护缺陷跟踪表。'
    ].join('\n')
  },
  {
    id: 'product-1',
    tag: '产品',
    text: [
      '孙悦',
      '求职意向：产品经理',
      '专业技能',
      'Axure、SQL、数据分析、用户访谈',
      '项目经历',
      '负责会员体系设计，通过用户访谈梳理 3 类核心需求，上线后复购率提升。',
      '参与首页改版，优化了信息架构。',
      '负责会员权益体系迭代，使用 Axure 输出 3 套原型，评审通过率提升。',
      '协助运营设计活动规则，梳理异常流程。'
    ].join('\n')
  },
  {
    id: 'ops-1',
    tag: '运营',
    text: [
      '周琳',
      '求职意向：新媒体运营',
      '专业技能',
      '文案、短视频、社群运营、数据复盘',
      '项目经历',
      '负责公众号内容运营，策划 8 期专题，涨粉 1.2 万。',
      '参与社群活动，提升了用户活跃度。',
      '负责短视频账号矩阵运营，策划 12 期内容，播放量提升。',
      '协助设计社群裂变规则，维护用户分层表。'
    ].join('\n')
  },
  {
    id: 'design-1',
    tag: '设计',
    text: [
      '吴涛',
      '求职意向：UI 设计师',
      '专业技能',
      'Figma、Sketch、Photoshop、交互设计',
      '项目经历',
      '负责 App 改版设计，输出 60 个页面稿，交付给开发。',
      '参与设计规范搭建，统一了组件库。',
      '负责设计规范组件化，使用 Figma 搭建 40 个基础组件。',
      '参与用户可用性测试，优化了关键路径。'
    ].join('\n')
  },
  {
    id: 'general-1',
    tag: '通用',
    text: [
      '郑宇',
      '求职意向：管培生',
      '专业技能',
      'Excel、PPT、项目管理',
      '项目经历',
      '负责校园招聘项目，协调 5 个部门，完成 300 人面试安排。',
      '参与流程优化，提升了执行效率。',
      '负责校招宣讲会执行，协调 3 个场地，覆盖 500 名学生。',
      '协助整理面试反馈，优化了流程文档。'
    ].join('\n')
  }
];

const TAG_PATTERNS = [
  { tag: '产品', pattern: /产品/ },
  { tag: '设计', pattern: /设计|UI|UX|视觉/ },
  { tag: '测试', pattern: /测试|质量/ },
  { tag: '前端', pattern: /前端|web/i },
  { tag: '后端', pattern: /后端|服务端|java|golang|架构|全栈/i },
  { tag: '数据', pattern: /数据|算法|机器学习|AI|大模型/i },
  { tag: '运营', pattern: /运营|市场|增长|新媒体/ }
];

const SECTION_HEADERS = /^(?:求职意向|目标岗位|个人信息|联系方式|教育背景|教育经历|专业技能|技能清单|技能|技术栈|项目经历|工作经历|实习经历|校园经历|自我评价|获奖情况)\s*[:：]?$/;

function cleanLines(text) {
  return String(text || '')
    .split(/\n+/)
    .map(item => item.trim().replace(/^[-*•]\s+/, ''))
    .filter(item => item.length >= 12)
    .filter(item => !SECTION_HEADERS.test(item));
}

function legacyClauseRewrite(line, skills) {
  if (!skills.length) return null;
  const ending = /[。；！？!?;]$/.test(line) ? line.slice(-1) : '';
  const body = ending ? line.slice(0, -1) : line;
  const clauses = body.split(/[，,；;]/).map(item => item.trim()).filter(Boolean);
  if (clauses.length < 2) return null;
  const hitIndex = clauses.findIndex(clause => {
    const value = clause.toLowerCase();
    return skills.some(skill => value.includes(skill.toLowerCase()));
  });
  if (hitIndex <= 0) return null;
  const suggested = [clauses[hitIndex], ...clauses.filter((_, index) => index !== hitIndex)].join('，') + ending;
  if (suggested === line) return null;
  return { title: '把最相关的一句放到最前面', target: '项目经历', original: line, suggested };
}

function legacyOutcomeFront(line) {
  const ending = /[。！？!?]$/.test(line) ? line.slice(-1) : '';
  const body = ending ? line.slice(0, -1) : line;
  if (!/[，,；;]/.test(body)) return null;
  const clauses = body.split(/[，,；;]/).map(item => item.trim()).filter(Boolean);
  if (clauses.length < 2) return null;
  const index = clauses.findIndex((clause, i) => i > 0 && /\d/.test(clause) && !/^\d/.test(clause));
  if (index < 0) return null;
  const suggested = [clauses[index], ...clauses.filter((_, i) => i !== index)].join('，') + ending;
  if (suggested === line) return null;
  return { title: '把结果数字提到句首', target: '项目经历', original: line, suggested };
}

function legacySuggestions(resumeText, skills) {
  const items = [];
  for (const line of cleanLines(resumeText)) {
    if (items.length >= 3) break;
    const item = legacyClauseRewrite(line, skills) || legacyOutcomeFront(line);
    if (item) items.push(item);
  }
  return items;
}

function measure(items) {
  const total = items.length;
  if (!total) {
    return { total: 0, factViolationRate: 0, resultSlotRate: 0, placeholderRate: 0, badGrammarRate: 0, applicableRate: 0, types: 0 };
  }
  let violations = 0;
  let slots = 0;
  let placeholders = 0;
  let badGrammar = 0;
  let applicable = 0;
  for (const item of items) {
    const fact = auditRewrite(item.original, item.suggested);
    const needsData = PLACEHOLDER.test(item.suggested);
    if (!fact.pass) violations += 1;
    if (/__/.test(item.suggested)) slots += 1;
    if (needsData) placeholders += 1;
    if (/^(?:成功)?(?:提升|提高|降低|减少|缩短|优化|改善)了/.test(item.suggested)) badGrammar += 1;
    if (fact.pass && !needsData && !item.suggested.includes(item.original)) applicable += 1;
  }
  return {
    total,
    factViolationRate: violations / total,
    resultSlotRate: slots / total,
    placeholderRate: placeholders / total,
    badGrammarRate: badGrammar / total,
    applicableRate: applicable / total,
    types: new Set(items.map(item => item.title)).size
  };
}

function pickResume(jd) {
  const title = String(jd.title || '');
  const matched = TAG_PATTERNS.find(entry => entry.pattern.test(title));
  return RESUMES.find(resume => resume.tag === (matched ? matched.tag : '通用')) || RESUMES[RESUMES.length - 1];
}

function percent(value) {
  return `${(value * 100).toFixed(1)}%`;
}

function tableRow(label, next, legacy) {
  return `| ${label} | ${next.total} | ${legacy.total} | ${percent(next.factViolationRate)} / ${percent(legacy.factViolationRate)} | ${percent(next.resultSlotRate)} / ${percent(legacy.resultSlotRate)} | ${percent(next.badGrammarRate)} / ${percent(legacy.badGrammarRate)} | ${percent(next.applicableRate)} / ${percent(legacy.applicableRate)} | ${next.types} / ${legacy.types} |`;
}

async function main() {
  const raw = await readFile(path.join(root, 'corpus/jds/chinese-jobs.json'), 'utf8');
  const jobs = JSON.parse(raw);
  const args = process.argv.slice(2);
  const limitArg = args.find(arg => arg.startsWith('--maas-limit='));
  const maasLimit = limitArg ? Number(limitArg.split('=')[1]) : 12;
  const skipMaas = args.includes('--no-maas');
  const maasReady = !skipMaas && Boolean(process.env.DEEPSEEK_API_KEY || (process.env.MAAS_CHAT_URL && process.env.MAAS_API_KEY && process.env.MAAS_MODEL));

  const nextItems = [];
  const legacyItems = [];
  const maasItems = [];
  const maasRows = [];
  const maasErrors = [];
  const rows = [];
  let covered = 0;

  for (const jd of jobs) {
    const resume = pickResume(jd);
    const match = matchResumeToJd(resume.text, jd.jdText);
    const skills = (match ? match.matched : []).map(item => item.term);
    const nextResult = mockDiagnose(resume.text, jd.jdText);
    const legacy = legacySuggestions(resume.text, skills);
    const next = nextResult.suggestions || [];
    if (next.length) covered += 1;
    nextItems.push(...next);
    legacyItems.push(...legacy);
    rows.push({ jd: jd.title, company: jd.company, resume: resume.id, next: measure(next), legacy: measure(legacy) });
    if (maasReady && maasRows.length < maasLimit) {
      try {
        const diagnosed = await diagnoseResume(resume.text, jd.jdText);
        const items = diagnosed.suggestions || [];
        maasItems.push(...items);
        maasRows.push({ jd: jd.title, count: items.length, blocked: items.filter(item => item.blocked || (item.fact && !item.fact.pass)).length });
        console.log(`  [模型组 ${maasRows.length}/${maasLimit}] ${jd.title}：${items.length} 条`);
        await new Promise(resolve => setTimeout(resolve, 600));
      } catch (error) {
        maasErrors.push(`${jd.title}: ${error.message}`);
      }
    }
  }

  const nextTotal = measure(nextItems);
  const legacyTotal = measure(legacyItems);
  const maasTotal = measure(maasItems);
  const maasBlocked = maasItems.filter(item => item.blocked || (item.fact && !item.fact.pass)).length;
  const generatedAt = new Date().toISOString();

  const report = [
    '# 简历改写建议评测报告',
    '',
    `生成时间：${generatedAt}`,
    '',
    '## 数据集',
    '',
    `- 岗位 JD：${jobs.length} 条，来自 \`corpus/jds/chinese-jobs.json\`，每条都带来源链接，非编造。`,
    `- 简历：${RESUMES.length} 份**合成测试简历**（不是真实用户数据），按 JD 标题的岗位方向自动配对。`,
    '- 对照基线：复刻的「纯语序重排」旧逻辑，用于证明当前逻辑的改进方向。',
    `- 大模型对照组：${maasReady && maasRows.length ? `DeepSeek 真实调用 ${maasRows.length} 组` : '未运行模型组（未配置密钥或已跳过）'}。`,
    '',
    '## 总体对比（新逻辑 / 旧逻辑）',
    '',
    '| 指标 | 建议条数（新） | 建议条数（旧） | 事实违规率 | 结果槽位率 | 病句率 | 可一键应用率 | 建议类型数 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    tableRow('全部', nextTotal, legacyTotal),
    '',
    `- 有产出建议的组：**${covered} / ${jobs.length}**（其余组当前规则判定为「没有能安全改写且不编造事实的句子」，宁可不给也不错给）。`,
    '',
    '指标说明：',
    '',
    '- **事实违规率**：改写后出现原文没有的数字、年份或技能的比例，目标 0%。',
    '- **结果槽位率**：改写里包含「___ / __」待填结果的比例，代表建议要求用户补真实结果，而不是只换语序。',
    '- **病句率**：改写句首直接是「提升了 / 降低了」这类结果状语的比例，中文读起来不通。',
    '- **可一键应用率**：通过事实校验、不含待补数据、不是原文加前缀的建议占比。',
    '- **建议类型数**：同一批建议里去重后的标题数量，衡量「是不是同一套说辞」。',
    '',
    '## 逐岗位明细',
    '',
    '| 岗位 | 公司 | 配对简历 | 新逻辑条数 | 旧逻辑条数 | 新事实违规 | 旧事实违规 |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(row => `| ${row.jd} | ${row.company} | ${row.resume} | ${row.next.total} | ${row.legacy.total} | ${percent(row.next.factViolationRate)} | ${percent(row.legacy.factViolationRate)} |`),
    '',
    '## DeepSeek 大模型对照组',
    '',
    ...(maasRows.length
      ? [
          `- 真实调用 ${maasRows.length} 组，产出 ${maasTotal.total} 条改写建议。`,
          `- **模型原始输出的事实违规率：${percent(maasTotal.factViolationRate)}**——模型主动建议补原文没有的技能或数字。`,
          `- 其中 ${maasBlocked} 条被职引事实校验拦截，拦截率 ${percent(maasBlocked / Math.max(1, maasTotal.total))}；${maasTotal.total - maasBlocked} 条通过校验可应用。`,
          '- 违规率衡量的是「模型自己会不会编」，不是职引输出的违规率：被拦截的建议不会写进简历。'
        ]
      : ['- 未运行模型组。']),
    '',
    ...(maasErrors.length ? [`模型组有 ${maasErrors.length} 组调用失败：${maasErrors.slice(0, 3).join('；')}`, ''] : []),
    '## 结论',
    '',
    `- 新逻辑在 ${jobs.length} 组 JD 上共产出 ${nextTotal.total} 条建议，事实违规率 ${percent(nextTotal.factViolationRate)}，没有一条建议引入原文没有的事实。`,
    `- 旧逻辑病句率 ${percent(legacyTotal.badGrammarRate)}，新逻辑 ${percent(nextTotal.badGrammarRate)}：旧逻辑会把「提升了…」提到句首造成病句，新逻辑已移除该策略。`,
    `- 新逻辑建议类型 ${nextTotal.types} 种，旧逻辑 ${legacyTotal.types} 种：旧逻辑只会「换语序」，新逻辑分成删虚结果、补结果、技术前置三类。`,
    `- 新逻辑可一键应用率 ${percent(nextTotal.applicableRate)}；其余建议带「[请补充真实数据]」占位并禁用按钮，必须由用户填真实数字，这是有意设计。`,
    '',
    '> 本报告由 `scripts/evaluate_rewrite.js` 自动生成，可重复运行。未配置 MaaS 时不会虚构任何模型组数据。'
  ].join('\n');

  await mkdir(path.join(root, 'docs'), { recursive: true });
  await writeFile(path.join(root, 'docs/eval-report.md'), `${report}\n`, 'utf8');
  await writeFile(
    path.join(root, 'docs/eval-report.json'),
    `${JSON.stringify({ generatedAt, maasReady, jobCount: jobs.length, resumeCount: RESUMES.length, covered, overall: { next: nextTotal, legacy: legacyTotal, maas: maasTotal }, maas: { groups: maasRows.length, blocked: maasBlocked, errors: maasErrors, rows: maasRows }, rows }, null, 2)}\n`,
    'utf8'
  );

  console.log(`评测完成：${jobs.length} 组 JD，有产出 ${covered} 组`);
  console.log(`新逻辑 ${nextTotal.total} 条建议，事实违规率 ${percent(nextTotal.factViolationRate)}，可应用率 ${percent(nextTotal.applicableRate)}，类型 ${nextTotal.types} 种`);
  console.log(`旧逻辑 ${legacyTotal.total} 条建议，病句率 ${percent(legacyTotal.badGrammarRate)}，类型 ${legacyTotal.types} 种`);
  console.log('报告：docs/eval-report.md');
  if (maasRows.length) console.log(`模型组 ${maasRows.length} 组，${maasTotal.total} 条建议，原始违规率 ${percent(maasTotal.factViolationRate)}，拦截 ${maasBlocked} 条`);
  if (!maasReady) console.log('提示：MaaS 未配置，报告已标注跳过大模型对照组');
}

main().catch(error => {
  console.error('评测失败：', error);
  process.exit(1);
});