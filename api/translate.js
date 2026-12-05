// POST /api/translate  { korean, tone: "polite" | "casual" }
// Turns Korean into natural English with Gemini, then saves it with examples and expressions.
import { send, readJson, checkAuth, db, ENTRY_SELECT, shapeEntry } from './_lib.js';

const SYSTEM_PROMPT = `You are an English coach for a Korean office worker who needs to speak English at work.
The user writes what they want to say in Korean. Respond ONLY with JSON matching the schema.

Rules:
- "english": the most natural way a native speaker would say it out loud at work. Keep the meaning; do not add content.
  Tone "polite" = courteous and professional (to a manager, client, or another team).
  Tone "casual" = friendly and relaxed (to a close coworker), still appropriate at work.
- "note": one short Korean sentence about nuance or a common mistake, only if genuinely useful. Otherwise an empty string.
- "examples": exactly 2 short example sentences (ideally under 12 words) that reuse the key expression or sentence pattern of "english".
  Prefer business situations (meetings, schedules, email, reporting, collaboration).
  If no business example fits naturally, an everyday example is fine.
  Each example has "english" and a natural Korean translation in "korean".
- "expressions": 2 to 6 items worth studying from "english".
  type "idiom" = idioms, phrasal verbs, collocations, and set phrases (e.g. "push back", "on the same page", "get back to").
  type "word" = useful individual words beyond the most basic level.
  Write "text" in dictionary/base form (e.g. "push back", not "pushed back"; "follow up on sth" style is fine).
  "meaning" = short Korean meaning as used in this sentence.
  Skip trivial words like "I", "the", "is", "meeting" unless used in a special way.`;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    english: { type: 'STRING' },
    note: { type: 'STRING' },
    examples: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { english: { type: 'STRING' }, korean: { type: 'STRING' } },
        required: ['english', 'korean'],
      },
    },
    expressions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          text: { type: 'STRING' },
          meaning: { type: 'STRING' },
          type: { type: 'STRING', enum: ['idiom', 'word'] },
        },
        required: ['text', 'meaning', 'type'],
      },
    },
  },
  required: ['english', 'note', 'examples', 'expressions'],
};

async function askGemini(korean, tone) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY가 설정되지 않았어요.');
  const model = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: `Tone: ${tone}\nKorean: ${korean}` }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
    }),
  });

  if (!r.ok) {
    const body = await r.text();
    if (r.status === 429) throw new Error('Gemini 무료 사용량을 잠시 초과했어요. 1분쯤 뒤에 다시 시도해 주세요.');
    throw new Error(`Gemini 오류 (${r.status}): ${body.slice(0, 300)}`);
  }
  const data = await r.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  const parsed = JSON.parse(text);
  if (!parsed.english) throw new Error('Gemini 응답에 영어 문장이 없어요.');
  return parsed;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  if (!checkAuth(req, res)) return;

  try {
    const { korean, tone = 'polite' } = await readJson(req);
    const text = String(korean || '').trim();
    if (!text) return send(res, 400, { error: '한국어 문장을 입력해 주세요.' });
    if (text.length > 1000) return send(res, 400, { error: '한 번에 1000자까지만 입력할 수 있어요.' });
    const safeTone = tone === 'casual' ? 'casual' : 'polite';

    const ai = await askGemini(text, safeTone);
    const supabase = db();

    const { data: sentence, error: e1 } = await supabase
      .from('sentences')
      .insert({ korean: text, english: ai.english.trim(), tone: safeTone, note: (ai.note || '').trim() || null })
      .select('id')
      .single();
    if (e1) throw e1;

    const examples = (ai.examples || []).slice(0, 3).map((ex, i) => ({
      sentence_id: sentence.id,
      english: ex.english.trim(),
      korean: ex.korean.trim(),
      position: i,
    }));
    const expressions = (ai.expressions || []).slice(0, 8).map((ex, i) => ({
      sentence_id: sentence.id,
      text: ex.text.trim(),
      meaning: ex.meaning.trim(),
      type: ex.type === 'word' ? 'word' : 'idiom',
      position: i,
    }));

    const [r1, r2] = await Promise.all([
      examples.length ? supabase.from('examples').insert(examples) : { error: null },
      expressions.length ? supabase.from('expressions').insert(expressions) : { error: null },
    ]);
    if (r1.error || r2.error) {
      await supabase.from('sentences').delete().eq('id', sentence.id);
      throw r1.error || r2.error;
    }

    const { data: full, error: e3 } = await supabase.from('sentences').select(ENTRY_SELECT).eq('id', sentence.id).single();
    if (e3) throw e3;
    send(res, 200, shapeEntry(full));
  } catch (err) {
    send(res, 500, { error: err.message || String(err) });
  }
}
