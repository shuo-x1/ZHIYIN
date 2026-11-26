import { matchResumeToJd } from './keyword-matcher.service.js';

const ACTION_VERBS = /^(负责|参与|主导|独立|牵头|推动|搭建|设计|开发|实现|完成|优化|重构|编写|撰写|策划|运营|管理|维护|测试|部署|上线|交付|对接|协调|组织|分析|调研|落地|提升|降低|缩短|节省|支撑|沉淀)/;

const SECTION_RULES = [
  { id: 'intention', label: '求职意向', pattern: /求职意向|目标岗位|应聘职位|求职目标/ },
  { id: 'skills', label: '专业技能', pattern: /专业技能|技能清单|技能特长|技术栈|核心能力/ },
  { id: 'project', label: '项目或工作经历', pattern: /项目经历|项目经验|项目实践|工作经历|实习经历|实践经历/ },
  { id: 'education', label: '教育背景', pattern: /教育背景|教育经历|学历/ }
];

const HEADING_LINE = /^(?:个人信息|联系方式|求职意向|目标岗位|教育背景|教育经历|专业技能|技能清单|技能|技术栈|核心能力|项目经历|项目经验|工作经历|工作经验|实习经历|校园经历|社会实践|证书|奖项|获奖情况|自我评价|个人总结)/;

function toLines(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => line.replace(/^\s*[-*•·]\s*/, '').trim());
}

export function auditResume(resumeText, jdText = '', preparedMatch = null) {
  const text = String(resumeText || '');
  const rows = toLines(text).filter(Boolean);
  const checks = [];
  const add = (id, label, status, detail, fix, weight) => checks.push({ id, label, status, detail, fix, weight });

  const hasEmail = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.test(text);
  const hasPhone = /(?:^|\D)1[3-9]\d{9}(?:\D|$)/.test(text) || /(?:^|\D)0\d{2,3}-?\d{7,8}(?:\D|$)/.test(text);
  const contactParts = [hasEmail && '邮箱', hasPhone && '电话'].filter(Boolean);
  add('contact', '联系方式', contactParts.length ? 'pass' : 'fail',
    contactParts.length ? `已识别${contactParts.join('、')}` : '没有找到邮箱或手机号，招聘方无法联系你',
    contactParts.length ? '保持当前写法，放在简历最上方' : '在开头补一行“邮箱 xxx｜手机 1xx xxxx xxxx”，用真实联系方式', 12);

  const missing = SECTION_RULES.filter(rule => !rule.pattern.test(text)).map(rule => rule.label);
  const found = SECTION_RULES.filter(rule => rule.pattern.test(text)).map(rule => rule.label);
  add('sections', '栏目完整度', missing.length === 0 ? 'pass' : missing.length === 1 ? 'warn' : 'fail',
    missing.length ? `缺少：${missing.join('、')}` : `已包含：${found.join('、')}`,
    missing.length ? `补上「${missing[0]}」小节，标题单独一行，方便 ATS 分区识别` : '栏目齐全，保持现在的分区结构', 18);

  const bullets = rows.filter(line => line.length >= 12 && !HEADING_LINE.test(line) && !/^[\w.+-]+@/.test(line));
  const actionCount = bullets.filter(line => ACTION_VERBS.test(line)).length;
  const actionRatio = bullets.length ? actionCount / bullets.length : 0;
  add('verbs', '动词开头', actionRatio >= 0.6 ? 'pass' : actionRatio >= 0.3 ? 'warn' : 'fail',
    `${actionCount}/${bullets.length} 条经历用动作词开头`,
    '把“我参与了/在项目中我”改成“负责/开发/优化”直接开头，招聘方扫读更快', 15);

  const numberHits = (text.match(/\d+(?:\.\d+)?\s*(?:%|％|万|亿|人|次|天|小时|个|项|款|元|倍|ms|毫秒|秒|分钟)/g) || []).length;
  add('numbers', '成果量化', numberHits >= 3 ? 'pass' : numberHits >= 1 ? 'warn' : 'fail',
    numberHits ? `检测到 ${numberHits} 处量化结果` : '没有任何数字结果，说服力弱',
    numberHits ? '保持，每段经历至少留一个真实数字' : '给每段经历补一个真实数字（用户量、耗时、提升比例），没有真实数据就先不写', 18);

  const longLines = rows.filter(line => line.length > 90);
  const tabular = /\|/.test(text) || /\t/.test(text);
  add('parsable', 'ATS 可解析', !longLines.length && !tabular ? 'pass' : 'warn',
    [longLines.length ? `${longLines.length} 行超过 90 字` : '', tabular ? '存在表格或制表符' : ''].filter(Boolean).join('；') || '没有发现异常排版',
    '长句拆成短句，去掉表格和竖线，ATS 解析表格容易串行', 12);

  const length = text.replace(/\s/g, '').length;
  add('length', '篇幅', length >= 300 && length <= 2000 ? 'pass' : 'warn',
    `正文约 ${length} 字`,
    length < 300 ? '内容偏少，补充项目职责和真实产出' : length > 2000 ? '内容偏长，删掉与目标岗位无关的经历' : '篇幅合适', 8);

  let keyword = null;
  if (jdText) {
    const match = preparedMatch || matchResumeToJd(text, jdText);
    const ratio = match ? match.skillCoverage : 0;
    keyword = match ? { matched: match.matched.map(item => item.term), missing: match.missing.map(item => item.term), ratio } : null;
    add('keywords', '岗位关键词', ratio >= 0.7 ? 'pass' : ratio >= 0.4 ? 'warn' : 'fail',
      match && match.total ? `覆盖 ${match.matched.length}/${match.total} 个岗位关键词` : 'JD 里没有识别到岗位关键词',
      match && match.missing.length ? `在项目经历里补真实的 ${match.missing.slice(0, 3).map(item => item.term).join('、')} 使用场景` : '关键词覆盖良好，保持', 17);
  }

  const totalWeight = checks.reduce((sum, item) => sum + item.weight, 0);
  const earned = checks.reduce((sum, item) => sum + item.weight * (item.status === 'pass' ? 1 : item.status === 'warn' ? 0.6 : 0), 0);
  const score = Math.round(earned / totalWeight * 100);
  const level = score >= 85 ? '优秀' : score >= 70 ? '良好' : score >= 55 ? '及格' : '需改进';
  const fixes = checks
    .filter(item => item.status !== 'pass')
    .sort((a, b) => b.weight - a.weight)
    .map(item => ({ id: item.id, label: item.label, status: item.status, detail: item.detail, fix: item.fix }));

  return {
    score,
    level,
    passed: checks.filter(item => item.status === 'pass').length,
    total: checks.length,
    checks,
    fixes,
    keyword,
    summary: fixes.length
      ? `有 ${fixes.length} 个可以马上改的问题，优先处理「${fixes[0].label}」`
      : '结构、量化、关键词都比较完整，可以直接投递',
    provider: 'rules',
    notice: '本页只做格式与证据检查，不会替你新增任何经历或数据'
  };
}