async function request(url, options = {}) {
  let response;
  try {
    response = await fetch(url, { ...options, signal: AbortSignal.timeout(60000) });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') throw new Error('服务响应超时，请稍后重试');
    throw new Error('无法连接职引服务，请确认服务正在运行并检查网络');
  }
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error('服务返回了无法识别的内容');
  }
  if (!response.ok || payload.code !== 0) throw new Error(payload.message || '请求失败');
  return payload.data;
}

export const api = {
  get: url => request(url),
  post: (url, data) => request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
  patch: (url, data) => request(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
  upload: (url, file) => {
    const body = new FormData();
    body.append('image', file);
    return request(url, { method: 'POST', body });
  }
};