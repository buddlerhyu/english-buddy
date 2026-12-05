// Fake API for local UI testing without Gemini/Supabase keys. Not deployed.
import { send, readJson, query, checkAuth } from '../api/_lib.js';

const store = globalThis.__mockStore ||= { seq: 0, entries: [] };

function add(korean, tone, english, note, examples, expressions) {
  const id = ++store.seq;
  const entry = {
    id, korean, tone, english, note,
    created_at: new Date().toISOString(),
    examples: examples.map(([e, k], i) => ({ id: id * 10 + i, english: e, korean: k, position: i })),
    expressions: expressions.map(([t, m, ty], i) => ({ id: id * 10 + i, text: t, meaning: m, type: ty, position: i })),
  };
  store.entries.push(entry);
  return entry;
}

if (!store.entries.length) {
  add('그 부분은 제가 확인하고 다시 말씀드릴게요.', 'polite',
    "Let me check on that and get back to you.", null,
    [["I'll get back to you by Friday.", '금요일까지 다시 연락드릴게요.'], ['Can you check on the order status?', '주문 상태 좀 확인해 줄래요?']],
    [['get back to', '~에게 다시 연락하다', 'idiom'], ['check on', '~을 확인하다', 'idiom']]);
  add('회의를 내일로 미룰 수 있을까요? 자료가 아직 준비가 안 됐어요.', 'polite',
    "Could we push the meeting back to tomorrow? The materials aren't ready yet.",
    "'postpone'보다 'push back'이 말할 때 더 자연스러워요.",
    [['Can we push the deadline back a few days?', '마감을 며칠 미룰 수 있을까요?'], ["I'm not ready to present yet.", '아직 발표할 준비가 안 됐어요.']],
    [['push back', '(일정을) 미루다', 'idiom'], ['materials', '자료', 'word'], ['be ready', '준비되다', 'idiom']]);
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

export async function handle(name, req, res) {
  if (!checkAuth(req, res)) return;
  const q = query(req);

  if (name === 'translate') {
    const { korean, tone } = await readJson(req);
    await delay(900);
    const e = add(korean, tone === 'casual' ? 'casual' : 'polite',
      `(mock) This is where the English for "${korean.slice(0, 20)}" will appear.`,
      '실제 번역은 Gemini 키를 넣으면 나와요.',
      [['Could we follow up on this next week?', '다음 주에 이 건 후속 논의할 수 있을까요?'], ["Let's touch base tomorrow.", '내일 잠깐 얘기해요.']],
      [['follow up on', '~을 후속 조치하다', 'idiom'], ['touch base', '잠깐 연락하다', 'idiom'], ['schedule', '일정', 'word']]);
    return send(res, 200, e);
  }

  if (name === 'entries') {
    const id = Number(q.get('id'));
    if (req.method === 'DELETE') {
      store.entries = store.entries.filter((e) => e.id !== id);
      return send(res, 200, { ok: true });
    }
    if (id) {
      const e = store.entries.find((x) => x.id === id);
      return e ? send(res, 200, e) : send(res, 404, { error: '문장을 찾을 수 없어요.' });
    }
    const limit = Number(q.get('limit')) || 50;
    const before = Number(q.get('before')) || Infinity;
    const list = store.entries.filter((e) => e.id < before).sort((a, b) => b.id - a.id).slice(0, limit);
    return send(res, 200, { entries: list, hasMore: list.length === limit });
  }

  if (name === 'expressions') {
    const all = store.entries.flatMap((e) => e.expressions.map((x) => ({ ...x, sentence_id: e.id, created_at: e.created_at })));
    return send(res, 200, { expressions: all.reverse() });
  }

  send(res, 404, { error: 'not found' });
}
