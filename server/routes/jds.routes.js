import { Router } from 'express';
import { asyncHandler, success, HttpError } from '../utils/http.js';
import { getJdById, loadJds } from '../services/jd-store.service.js';
import { buildJobRadar } from '../services/radar.service.js';
import { syncChineseJobs } from '../services/chinese-jobs.service.js';

const router = Router();

router.post('/search', asyncHandler(async (req, res) => {
  const result = await syncChineseJobs(req.body.keyword || '', req.body.limit || 12);
  success(res, result, result.total ? `已联网找到 ${result.total} 个中文岗位` : '当前中文来源暂未找到匹配岗位，可调整关键词或粘贴 JD');
}));

router.get('/', asyncHandler(async (req, res) => {
  const { keyword = '', category = '' } = req.query;
  const normalized = String(keyword).trim().toLowerCase();
  const jds = await loadJds();
  const filtered = jds.filter(item => {
    const matchesKeyword = !normalized || `${item.title}${item.company}${item.jdText}`.toLowerCase().includes(normalized);
    const matchesCategory = !category || item.category === category;
    return matchesKeyword && matchesCategory;
  });
  success(res, {
    total: filtered.length,
    items: filtered.map(item => ({ ...item, jdText: undefined })),
    notice: '岗位信息均来自公开来源，请以原始招聘页面的最新内容为准'
  });
}));

router.post('/radar', asyncHandler(async (req, res) => {
  const resumeText = String(req.body.resumeText || '').trim();
  const result = buildJobRadar(await loadJds(), resumeText, req.body.preferences || {});
  success(res, result);
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const jd = await getJdById(req.params.id);
  if (!jd) throw new HttpError(404, '岗位不存在或来源数据尚未导入');
  success(res, jd);
}));

export default router;