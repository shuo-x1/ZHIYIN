import { HttpError } from '../utils/http.js';

const headingAliases = [
  { name: '个人信息', aliases: ['个人信息', '基本信息', '联系方式'] },
  { name: '求职意向', aliases: ['求职意向', '目标岗位', '求职目标', '应聘职位'] },
  { name: '教育背景', aliases: ['教育背景', '教育经历', '学历'] },
  { name: '专业技能', aliases: ['专业技能', '技能特长', '技能', '技术栈', '核心能力'] },
  { name: '项目经历', aliases: ['项目经历', '项目经验', '项目实践'] },
  { name: '工作与实习经历', aliases: ['工作经历', '工作经验', '实习经历', '实践经历'] },
  { name: '校园经历', aliases: ['校园经历', '校园实践'] },
  { name: '证书与奖项', aliases: ['证书', '奖项', '获奖情况', '荣誉'] },
  { name: '自我评价', aliases: ['自我评价', '个人总结', '个人优势'] }
];

const sectionOrder = ['个人信息', '求职意向', '教育背景', '专业技能', '项目经历', '工作与实习经历', '校园经历', '证书与奖项', '自我评价'];

function normalizeLine(line) {
  return String(line)
    .replace(/^\s*#{1,6}\s*/, '')
    .replace(/^\s*[-*•·]\s+/, '')
    .replace(/\s+$/, '')
    .trim();
}

function detectHeading(line) {
  const normalized = normalizeLine(line);
  const match = normalized.match(/^([^：:]{2,12})[：:]\s*(.*)$/);
  const label = match ? match[1].trim() : normalized.replace(/[：:]$/, '').trim();
  const key = label.replace(/^(?:一|二|三|四|五|六|七|八|九|十)+[、.．]\s*/, '').trim();
  const heading = headingAliases.find(item => item.aliases.includes(key));
  if (!heading) return null;
  return { name: heading.name, content: match ? match[2].trim() : '' };
}

function extractName(lines, firstHeadingIndex) {
  const candidate = lines.slice(0, firstHeadingIndex < 0 ? lines.length : firstHeadingIndex)
    .map(normalizeLine)
    .find(line => line && !/^(?:求职简历|个人简历|简历|resume)$/i.test(line) && line.length <= 32);
  if (!candidate) return '';
  return candidate.replace(/\s*(?:的)?(?:求职)?简历\s*$/i, '').trim();
}

export function formatResume(resumeText) {
  const normalized = String(resumeText).replace(/\r\n?/g, '\n').trim();
  if (!normalized) throw new HttpError(400, '简历内容不能为空');
  const rawLines = normalized.split('\n').map(normalizeLine);
  const nonEmptyLines = rawLines.filter(Boolean);
  const firstHeadingIndex = nonEmptyLines.findIndex(line => detectHeading(line));
  const name = extractName(nonEmptyLines, firstHeadingIndex);
  const sections = new Map(sectionOrder.map(section => [section, []]));
  let current = null;
  let unrecognized = 0;

  for (const line of rawLines) {
    if (!line) continue;
    const heading = detectHeading(line);
    if (heading) {
      current = heading.name;
      if (heading.content) sections.get(current).push(heading.content);
      continue;
    }
    if (!current) {
      unrecognized += 1;
      current = '个人信息';
    }
    sections.get(current).push(line);
  }

  if (name) {
    const personal = sections.get('个人信息');
    const nameLineIndex = personal.findIndex(line => line.replace(/\s*(?:的)?(?:求职)?简历\s*$/i, '').trim() === name);
    if (nameLineIndex >= 0) personal.splice(nameLineIndex, 1);
  }
  const contentSections = sectionOrder.filter(section => sections.get(section).length);
  const output = [];
  if (name) output.push(name);
  const intention = sections.get('求职意向').filter(Boolean).join('｜');
  if (intention) output.push(`求职意向：${intention}`);
  for (const section of contentSections) {
    if (section === '求职意向') continue;
    output.push(`【${section}】`);
    output.push(sections.get(section).join('\n'));
  }
  if (!contentSections.length && nonEmptyLines.length) {
    output.push('【简历内容】');
    output.push(nonEmptyLines.join('\n'));
  }

  const formatted = output.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return {
    resumeText: formatted,
    detectedSections: contentSections,
    changed: formatted !== normalized,
    warnings: unrecognized > 3 ? ['识别到的栏目较少，已保留原文内容；建议手动确认技能和项目经历分段。'] : [],
    provider: 'rules',
    notice: '本次只整理原有内容的栏目和换行，没有新增或改写任何经历'
  };
}