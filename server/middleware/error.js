export function notFoundHandler(req, res) {
  res.status(404).json({ code: 404, data: null, message: '接口不存在' });
}

export function errorHandler(err, req, res, next) {
  const status = err.status || (err.name === 'MulterError' ? 400 : 500);
  const message = status === 500 ? '服务暂时不可用，请稍后重试' : err.message;
  if (status === 500) console.error(`[${req.method} ${req.path}] ${err.message}`);
  if (res.headersSent) return next(err);
  return res.status(status).json({ code: Number.isInteger(err.code) ? err.code : status, data: null, message });
}