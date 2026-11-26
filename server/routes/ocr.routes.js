import { Router } from 'express';
import multer from 'multer';
import { asyncHandler, success } from '../utils/http.js';
import { recognizeJdImage } from '../services/ocr.service.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => callback(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype))
});

router.post('/', upload.single('image'), asyncHandler(async (req, res) => {
  const text = await recognizeJdImage(req.file);
  success(res, { text, notice: '请核对识别结果后再用于诊断' });
}));

export default router;