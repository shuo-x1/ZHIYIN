export function success(res, data, message = 'success', status = 200) {
  return res.status(status).json({ code: 0, data, message });
}

export class HttpError extends Error {
  constructor(status, message, code = status) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

export function requireText(value, field, maxLength = 50000) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, `${field}不能为空`);
  }
  if (value.length > maxLength) {
    throw new HttpError(400, `${field}不能超过${maxLength}个字符`);
  }
  return value.trim();
}