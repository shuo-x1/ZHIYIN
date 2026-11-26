import { Router } from 'express';
import { asyncHandler, requireText, success } from '../utils/http.js';
import { createHash } from 'node:crypto';
import { diagnoseResume } from '../services/diagnose.service.js';
import { getJsonCache, setJsonCache } from '../services/redis.service.js';
import { listDiagnoses, saveDiagnosis } from '../services/persistence.service.js';

const router = Router();

router.post('/', asyncHandler(async (req, res) => {
  const resumeText = requireText(req.body.resumeText, '简历内容');
  const jdText = requireText(req.body.jdText, '岗位JD');
  const cacheKey = `zhiyin:diagnose:${createHash('sha256').update(`${process.env.AI_PROVIDER || 'mock'}:${resumeText}:${jdText}`).digest('hex')}`;
  const cached = await getJsonCache(cacheKey);
  const result = cached || await diagnoseResume(resumeText, jdText);
  if (!cached) await setJsonCache(cacheKey, result);
  const record = { id: crypto.randomUUID(), resumeId: req.body.resumeId || null, jdId: req.body.jdId || null, createdAt: new Date().toISOString(), ...result, cacheHit: Boolean(cached) };
  await saveDiagnosis(record);
  success(res, record);
}));

router.get('/history', asyncHandler(async (req, res) => {
  const history = await listDiagnoses();
  success(res, history.map(item => ({ id: item.id, matchScore: item.matchScore, createdAt: item.createdAt })));
}));

export default router;