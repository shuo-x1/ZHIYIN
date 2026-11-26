import { HttpError } from '../../utils/http.js';

const SEARCH_URL = 'https://hr.163.com/api/hr163/position/queryPage';
const DETAIL_BASE = 'https://hr.163.com/position/detail';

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
  if (job.description) sections.push(`岗位职责\n${clean(job.description)}`);
  if (job.requirement) sections.push(`任职要求\n${clean(job.requirement)}`);
  const places = Array.isArray(job.workPlaceNameList) ? job.workPlaceNameList.filter(Boolean) : [];
  const product = job.productName || job.firstDepName || '';
  return {
    id: `netease-${job.id}`,
    title: job.name,
    company: product ? `网易 · ${product}` : '网易',
    location: places.join('、') || '以来源页面为准',
    salary: '以来源页面为准',
    category: job.firstPostTypeName || '招聘岗位',
    jdText: sections.join('\n\n'),
    keywords: [job.firstPostTypeName, job.reqEducationName, job.reqWorkYearsName, job.productName].filter(Boolean),
    sourceUrl: `${DETAIL_BASE}/${job.id}`,
    sourceName: '网易招聘官网',
    sourceApi: SEARCH_URL,
    publishedAt: toIso(job.updateTime),
    collectedAt: new Date().toISOString(),
    language: 'zh-CN',
    verificationStatus: 'source_snapshot'
  };
}

export async function searchNeteaseJobs(keyword = '', limit = 6) {
  const pageSize = Math.min(Math.max(Number(limit) * 4, 10), 20);
  const response = await fetch(SEARCH_URL, {
    method: 'POST',
    headers: {
      'User-Agent': 'Mozilla/5.0',
      'Content-Type': 'application/json',
      Referer: 'https://hr.163.com/'
    },
    body: JSON.stringify({ pageNum: 1, pageSize, keyword: String(keyword).trim() }),
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new HttpError(502, `网易招聘请求失败（${response.status}）`);
  const payload = await response.json();
  if (payload?.code !== 200 || !payload.data) throw new HttpError(502, '网易招聘返回异常');
  const list = Array.isArray(payload.data.list) ? payload.data.list : [];
  return {
    sourceName: '网易招聘官网',
    sourceTotal: Number(payload.data.total || list.length),
    items: list
      .filter(job => job.id && job.name && (job.description || job.requirement))
      .map(normalizeJob)
      .slice(0, limit)
  };
}