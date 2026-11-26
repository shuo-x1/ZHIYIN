import { Router } from 'express';
import { asyncHandler, requireText, success } from '../utils/http.js';
import { createConsultation } from '../services/consultation.service.js';
import { getConsultation, saveConsultation, saveDiagnosis } from '../services/persistence.service.js';

const router = Router();

router.post('/', asyncHandler(async (req, res) => {
  const resumeText = requireText(req.body.resumeText, '简历内容');
  const jdText = requireText(req.body.jdText, '岗位JD');
  const result = await createConsultation(resumeText, jdText);
  const diagnosisId = crypto.randomUUID();
  await saveDiagnosis({
    id: diagnosisId,
    resumeId: req.body.resumeId || null,
    jdId: req.body.jdId || null,
    createdAt: result.createdAt,
    ...result.diagnosis
  });
  result.diagnosisId = diagnosisId;
  await saveConsultation(result);
  success(res, result);
}));

router.get('/:id', asyncHandler(async (req, res) => {
  success(res, await getConsultation(req.params.id) || null);
}));

export default router;