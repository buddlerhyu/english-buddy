// POST /api/tts { text, voice?, rate? } -> audio/mpeg
// Uses Microsoft Edge's free neural voices (unofficial). The app falls back to the phone's
// built-in voice if this ever stops working.
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { send, readJson, checkAuth } from './_lib.js';

const VOICES = new Set([
  'en-US-AvaMultilingualNeural',
  'en-US-AndrewMultilingualNeural',
  'en-US-EmmaMultilingualNeural',
  'en-US-BrianMultilingualNeural',
  'en-US-JennyNeural',
  'en-GB-SoniaNeural',
]);

function escapeXml(s) {
  return s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  if (!checkAuth(req, res)) return;

  let tts;
  try {
    const { text, voice, rate } = await readJson(req);
    const clean = String(text || '').trim().slice(0, 500);
    if (!clean) return send(res, 400, { error: 'text가 필요해요.' });
    const v = VOICES.has(voice) ? voice : 'en-US-AvaMultilingualNeural';
    const r = Math.min(Math.max(Number(rate) || 1, 0.5), 1.5);

    tts = new MsEdgeTTS({ connectionTimeoutMs: 8000, synthesisTimeoutMs: 15000 });
    await tts.setMetadata(v, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(escapeXml(clean), { rate: r });

    const audio = await new Promise((resolve, reject) => {
      const chunks = [];
      audioStream.on('data', (d) => chunks.push(d));
      audioStream.on('error', reject);
      audioStream.on('close', () => resolve(Buffer.concat(chunks)));
    });
    if (!audio.length) throw new Error('음성이 비어 있어요.');

    res.statusCode = 200;
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'private, max-age=31536000');
    res.end(audio);
  } catch (err) {
    send(res, 502, { error: err.message || String(err) });
  } finally {
    try { tts?.close(); } catch {}
  }
}
