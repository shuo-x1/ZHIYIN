import { Router } from 'express';
import { success } from '../utils/http.js';
import { loadJds } from '../services/jd-store.service.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const jds = await loadJds();
    success(res, {
      status: 'ok',
      service: '职引',
      aiProvider: process.env.AI_PROVIDER || 'mock',
      verifiedJdCount: jds.length,
      time: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

export default router;