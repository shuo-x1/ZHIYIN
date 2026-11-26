import { Router } from 'express';
import { asyncHandler, success } from '../utils/http.js';
import { loadEvalReport } from '../services/eval-report.service.js';

const router = Router();

router.get('/', asyncHandler(async (req, res) => {
  const report = await loadEvalReport();
  success(res, report);
}));

export default router;