import { Router } from 'express';
import { asyncHandler, requireText, success } from '../utils/http.js';
import { answerInterview, getInterviewReport, startInterview } from '../services/interview.service.js';
import { loadInterviewSession } from '../services/persistence.service.js';

const router = Router();

router.post('/', asyncHandler(async (req, res) => {
  const result = startInterview(requireText(req.body.resumeText, '简历内容'), requireText(req.body.jdText, '岗位JD'));
  success(res, result, '模拟面试已创建', 201);
}));

router.post('/:id/answers', asyncHandler(async (req, res) => {
  success(res, await answerInterview(req.params.id, requireText(req.body.answer, '回答', 10000)));
}));

router.get('/:id/report', asyncHandler(async (req, res) => {
  await loadInterviewSession(req.params.id);
  success(res, getInterviewReport(req.params.id));
}));

export default router;