import { HttpError } from '../../utils/http.js';

const QUERY_URL = 'https://careers.tencent.com/tencentcareer/api/post/Query';
const DETAIL_URL = 'https://careers.tencent.com/tencentcareer/api/post/ByPostId';

function clean(value = '') {
  return String(value).replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
}

function normalizeDetail(detail) {
  const sections = [];
  if (detail.Responsibility) sections.push(`岗位职责\n${clean(detail.Responsibility)}`);
  if (detail.Requirement) sections.push(`任职要求\n${clean(detail.Requirement)}`);
  if (detail.ImportantItem) sections.push(`加分项\n${clean(detail.ImportantItem)}`);
  return {
    id: `tencent-${detail.PostId}`,
    title: detail.RecruitPostName,
    company: detail.ComName || detail.BGName || '腾讯集团',
    location: detail.LocationName || '以来源页面为准',
    salary: '以来源页面为准',
    category: detail.CategoryName || '招聘岗位',
    jdText: sections.join('\n\n'),
    keywords: [detail.CategoryName, detail.LocationName, detail.RequireWorkYearsName].filter(Boolean),
    sourceUrl: detail.PostURL,
    sourceName: '腾讯招聘官网',
    sourceApi: DETAIL_URL,
    publishedAt: detail.LastUpdateTime || '',
    collectedAt: new Date().toISOString(),
    language: 'zh-CN',
    verificationStatus: 'source_snapshot'
  };
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://careers.tencent.com/' },
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new HttpError(502, `腾讯招聘请求失败（${response.status}）`);
  const payload = await response.json();
  if (payload.Code !== 200 || !payload.Data) throw new HttpError(502, '腾讯招聘返回异常');
  return payload.Data;
}

async function fetchDetail(postId) {
  try {
    const data = await fetchJson(`${DETAIL_URL}?postId=${encodeURIComponent(postId)}&language=zh-cn`);
    return data ? normalizeDetail(data) : null;
  } catch {
    return null;
  }
}

export async function searchTencentJobs(keyword = '', limit = 6) {
  const params = new URLSearchParams({
    timestamp: String(Date.now()), countryId: '', cityId: '', bgIds: '', productId: '',
    categoryId: '', parentCategoryId: '', attrId: '', keyword,
    pageIndex: '1', pageSize: String(limit), language: 'zh-cn', area: 'cn'
  });
  const data = await fetchJson(`${QUERY_URL}?${params}`);
  const posts = Array.isArray(data.Posts) ? data.Posts.slice(0, limit) : [];
  const details = await Promise.all(posts.map(post => fetchDetail(post.PostId)));
  return {
    sourceName: '腾讯招聘官网',
    sourceTotal: Number(data.Count || 0),
    items: details.filter(Boolean).filter(item => item.jdText)
  };
}