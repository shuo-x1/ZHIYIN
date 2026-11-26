import { HttpError } from '../utils/http.js';

export async function recognizeJdImage(file) {
  if (!file) throw new HttpError(400, '请上传 JPG、PNG 或 WebP 图片');
  if (!process.env.OCR_ENDPOINT || !process.env.OCR_AUTH_TOKEN) throw new HttpError(503, '华为云 OCR 尚未配置');
  const response = await fetch(process.env.OCR_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Auth-Token': process.env.OCR_AUTH_TOKEN },
    body: JSON.stringify({ image: file.buffer.toString('base64') }),
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new HttpError(502, `OCR 识别失败（${response.status}）`);
  const payload = await response.json();
  const text = payload.result?.text;
  if (!text) throw new HttpError(502, 'OCR 未返回可识别文本');
  return text;
}