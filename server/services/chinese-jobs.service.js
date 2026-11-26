import { HttpError } from '../utils/http.js';
import { searchTencentJobs } from './job-sources/tencent.connector.js';
import { searchBaiduJobs } from './job-sources/baidu.connector.js';
import { searchNeteaseJobs } from './job-sources/netease.connector.js';
import { searchMeituanJobs } from './job-sources/meituan.connector.js';

const connectors = [
  { name: '腾讯招聘官网', search: searchTencentJobs },
  { name: '百度招聘官网', search: searchBaiduJobs },
  { name: '网易招聘官网', search: searchNeteaseJobs },
  { name: '美团招聘官网', search: searchMeituanJobs }
];
const liveJobs = new Map();
const searchCache = new Map();

function mergeItems(groups, limit) {
  const jobs = new Map();
  const maxLength = Math.max(0, ...groups.map(group => group.length));
  for (let index = 0; index < maxLength; index += 1) {
    for (const group of groups) {
      const item = group[index];
      if (item && !jobs.has(item.id)) jobs.set(item.id, item);
      if (jobs.size >= limit) return [...jobs.values()];
    }
  }
  return [...jobs.values()];
}

export async function syncChineseJobs(keyword = '', limit = 12) {
  const normalizedKeyword = String(keyword).trim().slice(0, 50);
  const safeLimit = Math.min(Math.max(Number(limit) || 12, 1), 40);
  const cacheKey = `${normalizedKeyword}:${safeLimit}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.createdAt < 10 * 60 * 1000) return cached.value;

  const perSource = Math.max(1, Math.ceil(safeLimit / connectors.length));
  const settled = await Promise.allSettled(connectors.map(connector => connector.search(normalizedKeyword, perSource)));
  const sources = settled.map((result, index) => {
    const connector = connectors[index];
    if (result.status === 'fulfilled') {
      return { name: connector.name, status: 'ok', total: result.value.items.length };
    }
    return { name: connector.name, status: 'error', total: 0, message: result.reason?.message || '来源暂时不可用' };
  });
  const successful = settled.filter(result => result.status === 'fulfilled');
  if (!successful.length) throw new HttpError(502, '所有中文岗位来源暂时不可用，请稍后重试或手动粘贴 JD');

  const items = mergeItems(settled.filter(result => result.status === 'fulfilled').map(result => result.value.items), safeLimit);
  for (const item of items) liveJobs.set(item.id, item);
  const failedSources = sources.filter(source => source.status === 'error').map(source => source.name);
  const sourceSummary = sources.filter(source => source.status === 'ok').map(source => `${source.name} ${source.total} 个`).join('、');
  const value = {
    keyword: normalizedKeyword,
    total: items.length,
    sourceTotal: settled.reduce((sum, result) => sum + (result.status === 'fulfilled' ? result.value.sourceTotal : 0), 0),
    sourceNames: sources.map(source => source.name),
    sources,
    items,
    notice: failedSources.length
      ? `本次已从 ${sourceSummary} 获取岗位；${failedSources.join('、')}暂时不可用`
      : `本次已从 ${sourceSummary} 获取岗位，具体有效期以各原始页面为准`
  };
  searchCache.set(cacheKey, { createdAt: Date.now(), value });
  return value;
}

export function getLiveJobs() {
  return [...liveJobs.values()];
}

export function getLiveJobById(id) {
  return liveJobs.get(id) || null;
}