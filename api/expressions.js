// GET /api/expressions -> every saved word/idiom with the sentence id it came from
import { send, checkAuth, db } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'GET only' });
  if (!checkAuth(req, res)) return;

  try {
    const supabase = db();
    const pageSize = 1000;
    const all = [];
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await supabase
        .from('expressions')
        .select('id, sentence_id, text, meaning, type, created_at')
        .order('id', { ascending: false })
        .range(from, from + pageSize - 1);
      if (error) throw error;
      all.push(...data);
      if (data.length < pageSize) break;
    }
    send(res, 200, { expressions: all });
  } catch (err) {
    send(res, 500, { error: err.message || String(err) });
  }
}
