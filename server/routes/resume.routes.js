import { Router } from 'express';
import { asyncHandler, requireText, success } from '../utils/http.js';
import { formatResume } from '../services/resume-format.service.js';
import { listResumeVersions, saveResumeVersion } from '../services/persistence.service.js';

const router = Router();

router.post('/format', asyncHandler(async (req, res) => {
  const resumeText = requireText(req.body.resumeText, '简历内容');
  success(res, formatResume(resumeText), '简历已整理为结构化草稿');
}));

router.post('/versions', asyncHandler(async (req, res) => {
  const userId = requireText(req.body.userId, '用户标识', 100);
  const content = requireText(req.body.content, '简历内容');
  const versionName = String(req.body.versionName || '简历版本').trim().slice(0, 100) || '简历版本';
  const item = await saveResumeVersion({ userId, versionName, content, targetJdId: req.body.targetJdId || null });
  success(res, item, '简历版本已保存', 201);
}));

router.get('/versions', asyncHandler(async (req, res) => {
  const userId = requireText(req.query.userId, '用户标识', 100);
  success(res, await listResumeVersions(userId));
}));

export default router;