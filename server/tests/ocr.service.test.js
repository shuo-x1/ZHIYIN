import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recognizeJdImage } from '../services/ocr.service.js';

const file = { buffer: Buffer.from('fake-image-bytes'), mimetype: 'image/png', size: 15 };

function setupOcrEnv(t, configured) {
  const snapshot = { OCR_ENDPOINT: process.env.OCR_ENDPOINT, OCR_AUTH_TOKEN: process.env.OCR_AUTH_TOKEN };
  t.after(() => {
    for (const [key, value] of Object.entries(snapshot)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  if (configured) {
    process.env.OCR_ENDPOINT = 'https://ocr.example.com/v1/recognize';
    process.env.OCR_AUTH_TOKEN = 'test-token';
  } else {
    delete process.env.OCR_ENDPOINT;
    delete process.env.OCR_AUTH_TOKEN;
  }
}

test('recognizeJdImage 无文件时返回 400', async t => {
  setupOcrEnv(t, true);
  await assert.rejects(() => recognizeJdImage(undefined), error => {
    assert.equal(error.status, 400);
    assert.equal(error.message, '请上传 JPG、PNG 或 WebP 图片');
    return true;
  });
});

test('recognizeJdImage 未配置 OCR 时返回 503 且不发起请求', async t => {
  setupOcrEnv(t, false);
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('不应发起请求'); });
  await assert.rejects(() => recognizeJdImage(file), error => {
    assert.equal(error.status, 503);
    assert.equal(error.message, '华为云 OCR 尚未配置');
    return true;
  });
  assert.equal(fetchMock.mock.callCount(), 0);
});

test('recognizeJdImage 成功时返回文本并按规范调用 OCR 接口', async t => {
  setupOcrEnv(t, true);
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ result: { text: '识别后的岗位文本' } }), { status: 200 }));
  const text = await recognizeJdImage(file);
  assert.equal(text, '识别后的岗位文本');
  assert.equal(fetchMock.mock.callCount(), 1);
  const [url, options] = fetchMock.mock.calls[0].arguments;
  assert.equal(url, 'https://ocr.example.com/v1/recognize');
  assert.equal(options.method, 'POST');
  assert.equal(options.headers['X-Auth-Token'], 'test-token');
  assert.deepEqual(JSON.parse(options.body), { image: file.buffer.toString('base64') });
});

test('recognizeJdImage OCR 接口异常时返回 502', async t => {
  setupOcrEnv(t, true);
  t.mock.method(globalThis, 'fetch', async () => new Response('bad gateway', { status: 502 }));
  await assert.rejects(() => recognizeJdImage(file), error => {
    assert.equal(error.status, 502);
    assert.equal(error.message, 'OCR 识别失败（502）');
    return true;
  });
});

test('recognizeJdImage OCR 返回空文本时返回 502', async t => {
  setupOcrEnv(t, true);
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ result: {} }), { status: 200 }));
  await assert.rejects(() => recognizeJdImage(file), error => {
    assert.equal(error.status, 502);
    assert.equal(error.message, 'OCR 未返回可识别文本');
    return true;
  });
});