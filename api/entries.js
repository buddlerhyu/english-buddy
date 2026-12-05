// GET    /api/entries?limit=50&before=ID  -> newest sentences (page)
// GET    /api/entries?id=12               -> one sentence
// DELETE /api/entries?id=12               -> delete a sentence (examples/expressions cascade)
import { send, query, checkAuth, db, ENTRY_SELECT, shapeEntry } from './_lib.js';

export default async function handler(req, res) {
  if (!checkAuth(req, res)) return;
  const q = query(req);
  const supabase = db();

  try {
    if (req.method === 'DELETE') {
      const id = Number(q.get('id'));
      if (!id) return send(res, 400, { error: 'id가 필요해요.' });
      const { error } = await supabase.from('sentences').delete().eq('id', id);
      if (error) throw error;
      return send(res, 200, { ok: true });
    }

    if (req.method !== 'GET') return send(res, 405, { error: 'GET or DELETE only' });

    const id = Number(q.get('id'));
    if (id) {
      const { data, error } = await supabase.from('sentences').select(ENTRY_SELECT).eq('id', id).maybeSingle();
      if (error) throw error;
      if (!data) return send(res, 404, { error: '문장을 찾을 수 없어요.' });
      return send(res, 200, shapeEntry(data));
    }

    const limit = Math.min(Math.max(Number(q.get('limit')) || 50, 1), 200);
    const before = Number(q.get('before'));
    let sel = supabase.from('sentences').select(ENTRY_SELECT).order('id', { ascending: false }).limit(limit);
    if (before) sel = sel.lt('id', before);
    const { data, error } = await sel;
    if (error) throw error;
    send(res, 200, { entries: data.map(shapeEntry), hasMore: data.length === limit });
  } catch (err) {
    send(res, 500, { error: err.message || String(err) });
  }
}
