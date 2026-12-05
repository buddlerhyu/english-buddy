// Shared helpers for the serverless API routes.
// Files starting with "_" in /api are not deployed as routes on Vercel.
import { createClient } from '@supabase/supabase-js';

// Node 20 and older have no built-in WebSocket, which supabase-js expects. Fill it in from "ws".
if (!globalThis.WebSocket) globalThis.WebSocket = (await import('ws')).default;

export function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

export async function readJson(req) {
  if (req.body !== undefined) {
    return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

export function query(req) {
  return new URL(req.url, 'http://localhost').searchParams;
}

// Only the person who knows APP_PASSWORD can use the API.
export function checkAuth(req, res) {
  const expected = process.env.APP_PASSWORD;
  if (!expected) {
    send(res, 500, { error: '서버에 APP_PASSWORD가 설정되지 않았어요.' });
    return false;
  }
  if (req.headers['x-app-key'] !== expected) {
    send(res, 401, { error: '비밀번호가 맞지 않아요.' });
    return false;
  }
  return true;
}

let client;
export function db() {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY가 설정되지 않았어요.');
    client = createClient(url, key, { auth: { persistSession: false } });
  }
  return client;
}

export const ENTRY_SELECT =
  'id, korean, english, tone, note, created_at, examples(id, english, korean, position), expressions(id, text, meaning, type, position)';

export function shapeEntry(row) {
  const byPos = (a, b) => a.position - b.position;
  return {
    ...row,
    examples: [...(row.examples || [])].sort(byPos),
    expressions: [...(row.expressions || [])].sort(byPos),
  };
}
