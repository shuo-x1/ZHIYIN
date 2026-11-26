import { Router } from 'express';
import { asyncHandler, HttpError, requireText, success } from '../utils/http.js';
import { getApplication, listApplications, saveApplication } from '../services/persistence.service.js';

const router = Router();
const statuses = ['saved', 'preparing', 'applied', 'interviewing', 'offer', 'rejected'];

router.get('/', asyncHandler(async (req, res) => success(res, await listApplications())));

router.post('/', asyncHandler(async (req, res) => {
  const jdId = requireText(req.body.jdId, '岗位标识', 100);
  const item = {
    id: crypto.randomUUID(), jdId, resumeId: String(req.body.resumeId || ''),
    jobTitle: String(req.body.jobTitle || ''), status: 'saved', feedback: '', createdAt: new Date().toISOString()
  };
  await saveApplication(item);
  success(res, item, '已加入投递台账', 201);
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const item = await getApplication(req.params.id);
  if (!item) throw new HttpError(404, '投递记录不存在');
  if (req.body.status && !statuses.includes(req.body.status)) throw new HttpError(400, '投递状态无效');
  Object.assign(item, { status: req.body.status || item.status, feedback: String(req.body.feedback ?? item.feedback), updatedAt: new Date().toISOString() });
  await saveApplication(item);
  success(res, item, '投递状态已更新');
}));

export default router;