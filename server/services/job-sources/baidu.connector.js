import { HttpError } from '../../utils/http.js';

const BASE_URL = 'https://talent.baidu.com';
const channels = [
  { listUrl: `${BASE_URL}/jobs/social-list`, detailType: 'SOCIAL', sourceName: '百度招聘·社招' },
  { listUrl: `${BASE_URL}/jobs/campus`, detailType: 'GRADUATE', sourceName: '百度招聘·校招' }
];

function clean(value = '') {
  return String(value).replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
}

function extractInitialData(html) {
  const marker = html.indexOf('window.__INITIAL_DATA__');
  if (marker < 0) throw new HttpError(502, '百度招聘页面缺少公开岗位数据');
  const objectStart = html.indexOf('{', marker);
  if (objectStart < 0) throw new HttpError(502, '百度招聘岗位数据格式异常');
  let depth = 0;
  let inString = false;
  let escaped = false;
  let objectEnd = -1;
  for (let index = objectStart; index < html.length; index += 1) {
    const character = html[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') {
      inString = true;
      continue;
    }
    if (character === '{') depth += 1;
    if (character === '}') {
      depth -= 1;
      if (depth === 0) {
        objectEnd = index;
        break;
      }
    }
  }
  if (objectEnd < 0) throw new HttpError(502, '百度招聘岗位数据不完整');
  const raw = html.slice(objectStart, objectEnd + 1).replace(/\bundefined\b(?=\s*[,}\]])/g, 'null');
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(502, '百度招聘岗位数据解析失败');
  }
}

function normalizeJob(job, channel) {
  const sections = [];
  if (job.workContent) sections.push(`岗位职责\n${clean(job.workContent)}`);
  if (job.serviceCondition) sections.push(`任职要求\n${clean(job.serviceCondition)}`);
  return {
    id: `baidu-${job.postId}`,
    title: job.name,
    company: `百度${job.bgShortName ? ` · ${job.bgShortName}` : ''}`,
    location: job.workPlace || '以来源页面为准',
    salary: '以来源页面为准',
    category: job.postType || (channel.detailType === 'GRADUATE' ? '校园招聘' : '社会招聘'),
    jdText: sections.join('\n\n'),
    keywords: [job.postType, job.workPlace, job.bgShortName, job.workYears, job.projectType].filter(Boolean),
    sourceUrl: `${BASE_URL}/jobs/detail/${channel.detailType}/${encodeURIComponent(job.postId)}`,
    sourceName: channel.sourceName,
    sourceApi: channel.listUrl,
    publishedAt: job.updateDate || job.publishDate || '',
    collectedAt: new Date().toISOString(),
    language: 'zh-CN',
    verificationStatus: 'source_snapshot'
  };
}

async function fetchChannel(channel) {
  const response = await fetch(channel.listUrl, {
    headers: { 'User-Agent': 'Mozilla/5.0', Referer: `${BASE_URL}/jobs/social` },
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new HttpError(502, `${channel.sourceName}请求失败（${response.status}）`);
  const initialData = extractInitialData(await response.text());
  const rawJobs = Array.isArray(initialData.listData?.listDetailData) ? initialData.listData.listDetailData : [];
  return rawJobs
    .filter(job => job.postId && job.name && (job.workContent || job.serviceCondition))
    .map(job => normalizeJob(job, channel));
}

function mergeRoundRobin(groups) {
  const merged = new Map();
  const maxLength = Math.max(0, ...groups.map(group => group.length));
  for (let index = 0; index < maxLength; index += 1) {
    for (const group of groups) {
      const item = group[index];
      if (item && !merged.has(item.id)) merged.set(item.id, item);
    }
  }
  return [...merged.values()];
}

export async function searchBaiduJobs(keyword = '', limit = 6) {
  const settled = await Promise.allSettled(channels.map(fetchChannel));
  const successful = settled.filter(result => result.status === 'fulfilled');
  if (!successful.length) throw new HttpError(502, '百度招聘公开页面暂时不可用');
  const normalized = mergeRoundRobin(successful.map(result => result.value));
  const normalizedKeyword = String(keyword).trim().toLowerCase();
  if (!normalizedKeyword) {
    return { sourceName: '百度招聘官网', sourceTotal: normalized.length, items: normalized.slice(0, limit) };
  }
  const categoryRules = [
    [/后端|前端|全栈|测试|运维|算法|AI|人工智能|大模型|开发|数据|技术/i, '技术'],
    [/产品|项目/i, '产品'],
    [/销售|市场|商务|客户|渠道/i, '销售'],
    [/设计|运营|综合|人力资源|财务|法务/i, '综合']
  ];
  const category = categoryRules.find(([pattern]) => pattern.test(normalizedKeyword))?.[1];
  const directMatches = normalized.filter(job => `${job.title}${job.category}${job.location}`.toLowerCase().includes(normalizedKeyword));
  const relatedMatches = category ? normalized.filter(job => job.category === category) : [];
  const merged = new Map([...directMatches, ...relatedMatches].map(job => [job.id, job]));
  return {
    sourceName: '百度招聘官网',
    sourceTotal: normalized.length,
    items: [...merged.values()].slice(0, limit)
  };
}