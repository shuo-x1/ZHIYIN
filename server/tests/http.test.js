import { test } from 'node:test';
import assert from 'node:assert/strict';
import { success, HttpError, asyncHandler, requireText } from '../utils/http.js';
import { errorHandler, notFoundHandler } from '../middleware/error.js';

function mockRes() {
  return {
    statusCode: null,
    body: null,
    headersSent: false,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; }
  };
}

test('success 返回统一结构并支持自定义状态与消息', () => {
  const res = mockRes();
  success(res, { a: 1 });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { code: 0, data: { a: 1 }, message: 'success' });
  success(res, null, '已创建', 201);
  assert.equal(res.statusCode, 201);
  assert.deepEqual(res.body, { code: 0, data: null, message: '已创建' });
});

test('HttpError 默认 code 与 status 一致且可自定义', () => {
  const error = new HttpError(400, '无效输入');
  assert.equal(error.status, 400);
  assert.equal(error.code, 400);
  assert.equal(error.message, '无效输入');
  assert.equal(new HttpError(409, '冲突', 1001).code, 1001);
});

test('requireText 拒绝空值、非字符串与超长文本', () => {
  for (const value of [undefined, null, '', '   ', 42]) {
    assert.throws(() => requireText(value, '简历内容'), error => {
      assert.equal(error.status, 400);
      assert.equal(error.message, '简历内容不能为空');
      return true;
    });
  }
  assert.throws(() => requireText('x'.repeat(11), '原文', 10), error => {
    assert.equal(error.status, 400);
    assert.equal(error.message, '原文不能超过10个字符');
    return true;
  });
  assert.equal(requireText('  有效内容  ', '字段'), '有效内容');
});

test('asyncHandler 将异步异常传递给 next', async () => {
  const failure = new Error('boom');
  const wrapped = asyncHandler(async () => { throw failure; });
  let captured = null;
  wrapped({}, {}, error => { captured = error; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(captured, failure);
  const ok = asyncHandler(async (req, res) => { res.done = true; });
  const res = {};
  ok({}, res, () => { throw new Error('不应调用 next'); });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(res.done, true);
});

test('notFoundHandler 返回 404 统一结构', () => {
  const res = mockRes();
  notFoundHandler({}, res);
  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { code: 404, data: null, message: '接口不存在' });
});

test('errorHandler 保留业务错误状态与消息', () => {
  const res = mockRes();
  errorHandler(new HttpError(400, '简历内容不能为空'), { method: 'POST', path: '/api/diagnose' }, res, () => {});
  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, { code: 400, data: null, message: '简历内容不能为空' });
});

test('errorHandler 将 MulterError 映射为 400', () => {
  const res = mockRes();
  const error = new Error('File too large');
  error.name = 'MulterError';
  errorHandler(error, { method: 'POST', path: '/api/ocr-jd' }, res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 400);
  assert.equal(res.body.message, 'File too large');
});

test('errorHandler 对未知错误隐藏内部细节并记录日志', t => {
  const res = mockRes();
  const logMock = t.mock.method(console, 'error', () => {});
  errorHandler(new Error('数据库密码泄露细节'), { method: 'GET', path: '/api/x' }, res, () => {});
  assert.equal(res.statusCode, 500);
  assert.deepEqual(res.body, { code: 500, data: null, message: '服务暂时不可用，请稍后重试' });
  assert.equal(logMock.mock.callCount(), 1);
  assert.ok(logMock.mock.calls[0].arguments[0].includes('[GET /api/x]'));
});

test('errorHandler 响应已发送时委托给默认处理器', () => {
  const res = mockRes();
  res.headersSent = true;
  const error = new Error('late');
  let delegated = null;
  errorHandler(error, { method: 'GET', path: '/' }, res, err => { delegated = err; });
  assert.equal(delegated, error);
  assert.equal(res.statusCode, null);
});