const KEY_STORAGE = 'eb-app-key';

export function getKey() {
  try { return localStorage.getItem(KEY_STORAGE) || ''; } catch { return ''; }
}
export function setKey(v) {
  try { v ? localStorage.setItem(KEY_STORAGE, v) : localStorage.removeItem(KEY_STORAGE); } catch {}
}

export class AuthError extends Error {}

async function call(path, { method = 'GET', body, raw = false } = {}) {
  const r = await fetch(path, {
    method,
    headers: { 'x-app-key': getKey(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) throw new AuthError('비밀번호가 맞지 않아요.');
  if (!r.ok) {
    let msg = `요청 실패 (${r.status})`;
    try { msg = (await r.json()).error || msg; } catch {}
    throw new Error(msg);
  }
  return raw ? r : r.json();
}

export const api = {
  entries: (before) => call(`/api/entries?limit=40${before ? `&before=${before}` : ''}`),
  entry: (id) => call(`/api/entries?id=${id}`),
  remove: (id) => call(`/api/entries?id=${id}`, { method: 'DELETE' }),
  translate: (korean, tone) => call('/api/translate', { method: 'POST', body: { korean, tone } }),
  expressions: () => call('/api/expressions'),
  tts: (text, voice, rate) => call('/api/tts', { method: 'POST', body: { text, voice, rate }, raw: true }),
};

export const sid = (id) => 'S' + String(id).padStart(4, '0');
