import { HttpError } from '../../utils/http.js';

const SEARCH_URL = 'https://zhaopin.meituan.com/api/official/job/getJobList';
const DETAIL_BASE = 'https://zhaopin.meituan.com/web/position/detail';

const categoryRules = [
  [/后端|前端|全栈|测试|运维|算法|AI|人工智能|大模型|开发|数据|技术|客户端|服务端/i, '技术类'],
  [/产品|项目/i, '产品类'],
  [/设计|交互|视觉|UI|UX/i, '设计类'],
  [/运营|内容|增长/i, '运营类'],
  [/销售|市场|商务|客户|渠道/i, '销售类'],
  [/人力|财务|法务|行政|职能|采购/i, '职能类'],
  [/商业分析|数据分析|BA|DS/i, '商业分析类']
];

function clean(value = '') {
  return String(value).replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
}

function toIso(value) {
  const timestamp = Number(value);
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '';
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

function normalizeJob(job) {
  const sections = [];
  if (job.jobDuty) sections.push(clean(job.jobDuty));
  if (job.jobRequirement) sections.push(clean(job.jobRequirement));
  const places = Array.isArray(job.cityList) ? job.cityList.map(city => city?.name).filter(Boolean) : [];
  return {
    id: `meituan-${job.jobUnionId}`,
    title: job.name,
    company: '美团',
    location: places.join('、') || '以来源页面为准',
    salary: '以来源页面为准',
    category: job.jobFamily || '招聘岗位',
    jdText: sections.join('\n\n'),
    keywords: [job.jobFamily, job.jobFamilyGroup].filter(Boolean),
    sourceUrl: `${DETAIL_BASE}?jobUnionId=${encodeURIComponent(job.jobUnionId)}`,
    sourceName: '美团招聘官网',
    sourceApi: SEARCH_URL,
    publishedAt: toIso(job.refreshTime || job.firstPostTime),
    collectedAt: new Date().toISOString(),
    language: 'zh-CN',
    verificationStatus: 'source_snapshot'
  };
}

export async function searchMeituanJobs(keyword = '', limit = 6) {
  const response = await fetch(SEARCH_URL, {
    method: 'POST',
    headers: {
      'User-Agent': 'Mozilla/5.0',
      'Content-Type': 'application/json',
      Referer: 'https://zhaopin.meituan.com/'
    },
    body: JSON.stringify({ pageNo: 1, pageSize: 20, keyword: String(keyword).trim() }),
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new HttpError(502, `美团招聘请求失败（${response.status}）`);
  const payload = await response.json();
  const list = Array.isArray(payload?.data?.list) ? payload.data.list : [];
  if (!list.length) throw new HttpError(502, '美团招聘返回异常');
  const jobs = list
    .filter(job => job.jobUnionId && job.name && (job.jobDuty || job.jobRequirement))
    .map(normalizeJob);
  const normalizedKeyword = String(keyword).trim().toLowerCase();
  if (!normalizedKeyword) {
    return { sourceName: '美团招聘官网', sourceTotal: jobs.length, items: jobs.slice(0, limit) };
  }
  const directMatches = jobs.filter(job => `${job.title}${job.category}${job.jdText}`.toLowerCase().includes(normalizedKeyword));
  const matchedCategory = categoryRules.find(([pattern]) => pattern.test(normalizedKeyword))?.[1];
  const categoryMatches = matchedCategory ? jobs.filter(job => job.category === matchedCategory) : [];
  const merged = new Map([...directMatches, ...categoryMatches].map(job => [job.id, job]));
  const items = merged.size ? [...merged.values()].slice(0, limit) : jobs.slice(0, limit);
  return { sourceName: '美团招聘官网', sourceTotal: jobs.length, items };
}