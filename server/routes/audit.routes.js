import { Router } from 'express';
import { asyncHandler, requireText, success } from '../utils/http.js';
import { auditResume } from '../services/ats.service.js';
import { matchResumeToJd } from '../services/keyword-matcher.service.js';
import { detectAiFlavor } from '../services/style-guard.service.js';
import { auditRewrite } from '../services/fact-guard.service.js';
import { traceResume, diffFacts } from '../services/fact-trace.service.js';

const router = Router();

router.post('/', asyncHandler(async (req, res) => {
  const resumeText = requireText(req.body.resumeText, '简历内容', 20000);
  const jdText = typeof req.body.jdText === 'string' ? req.body.jdText : '';
  const match = matchResumeToJd(resumeText, jdText);
  success(res, {
    ats: auditResume(resumeText, jdText, match),
    match,
    style: detectAiFlavor(resumeText),
    facts: traceResume(resumeText),
    provider: 'rules'
  });
}));

router.post('/facts', asyncHandler(async (req, res) => {
  const original = requireText(req.body.original, '原文', 10000);
  const suggested = requireText(req.body.suggested, '建议文', 10000);
  success(res, { ...auditRewrite(original, suggested), trace: diffFacts(original, suggested) });
}));

router.post('/trace', asyncHandler(async (req, res) => {
  const resumeText = requireText(req.body.resumeText, '简历内容', 20000);
  const nextText = typeof req.body.nextText === 'string' ? req.body.nextText.trim() : '';
  const trace = traceResume(resumeText);
  success(res, nextText ? { ...trace, diff: diffFacts(resumeText, nextText) } : trace);
}));

export default router;