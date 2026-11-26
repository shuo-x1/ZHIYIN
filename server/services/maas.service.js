import { HttpError } from '../utils/http.js';

export async function chatMessages(systemPrompt, userPrompt, { json = true, temperature = 0.2 } = {}) {
  const url = process.env.MAAS_CHAT_URL || 'https://api.deepseek.com/chat/completions';
  const apiKey = process.env.MAAS_API_KEY || process.env.DEEPSEEK_API_KEY;
  const model = process.env.MAAS_MODEL || 'deepseek-chat';
  if (!apiKey) throw new HttpError(503, '未配置大模型密钥，请设置 MAAS_API_KEY 或 DEEPSEEK_API_KEY');
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
      temperature,
      ...(json ? { response_format: { type: 'json_object' } } : {})
    }),
    signal: AbortSignal.timeout(45000)
  });
  if (!response.ok) throw new HttpError(502, `MaaS 请求失败（${response.status}）`);
  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content;
  if (!content) throw new HttpError(502, 'MaaS 返回内容为空');
  return content;
}

export function parseJsonContent(content) {
  try {
    return JSON.parse(content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
  } catch {
    throw new HttpError(502, '模型未返回有效 JSON');
  }
}

export async function chatJson(systemPrompt, userPrompt) {
  return parseJsonContent(await chatMessages(systemPrompt, userPrompt));
}