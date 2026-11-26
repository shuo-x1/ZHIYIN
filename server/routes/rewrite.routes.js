import { Router } from 'express';
import { asyncHandler, HttpError, requireText, success } from '../utils/http.js';
import { auditRewrite } from '../services/fact-guard.service.js';

const router = Router();

router.post('/', asyncHandler(async (req, res) => {
  const resumeText = requireText(req.body.resumeText, '简历内容');
  const original = requireText(req.body.original, '原文', 10000);
  const suggested = requireText(req.body.suggested, '建议文', 10000);
  if (!resumeText.includes(original)) throw new HttpError(400, '原文已发生变化，请重新诊断后再应用');
  if (/\[请补充真实数据/.test(suggested)) throw new HttpError(400, '建议中包含待补充的真实数据，确认前不能应用');
  if (suggested.includes(original)) throw new HttpError(400, '这条建议只是在原文前添加说明，没有产生有效改写');
  const fact = auditRewrite(original, suggested);
  if (!fact.pass) throw new HttpError(400, `${fact.summary}；请只调整表达和顺序`);
  const index = resumeText.indexOf(original);
  const updatedText = resumeText.slice(0, index) + suggested + resumeText.slice(index + original.length);
  success(res, {
    resumeText: updatedText,
    versionName: `岗位草稿-${new Date().toLocaleString('zh-CN')}`,
    fact,
    change: { original, suggested, appliedAt: new Date().toISOString() }
  });
}));

export default router;