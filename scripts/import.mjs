// Imports ready-made entries (no Gemini) straight into Supabase.
// Usage: npm run import                  (uses scripts/meeting-phrases.json)
//        npm run import -- my-file.json
// JSON format: [{ korean, english, note?, tone?, examples: [[en, ko]], expressions: [[text, meaning, "idiom"|"word"]] }]
// Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env. Sentences already saved are skipped.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(root, '.env');
if (!existsSync(envPath)) {
  console.error('.env 파일이 없어요. .env.example을 복사해서 .env를 만들고 값을 채워 주세요.');
  process.exit(1);
}
for (const line of readFileSync(envPath, 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}

const { db } = await import('../api/_lib.js');
const sid = (id) => 'S' + String(id).padStart(4, '0');
const supabase = db();

const file = resolve(root, process.argv[2] || 'scripts/meeting-phrases.json');
const entries = JSON.parse(readFileSync(file, 'utf8'));
let added = 0, skipped = 0;

for (const e of entries) {
  const { data: existing, error: e0 } = await supabase.from('sentences').select('id').eq('korean', e.korean).limit(1);
  if (e0) throw e0;
  if (existing.length) {
    console.log(`건너뜀 (이미 있음 ${sid(existing[0].id)}) ${e.korean}`);
    skipped++;
    continue;
  }

  const { data: s, error: e1 } = await supabase
    .from('sentences')
    .insert({ korean: e.korean, english: e.english, tone: e.tone === 'casual' ? 'casual' : 'polite', note: e.note || null })
    .select('id')
    .single();
  if (e1) throw e1;

  const examples = (e.examples || []).map(([english, korean], i) => ({ sentence_id: s.id, english, korean, position: i }));
  const expressions = (e.expressions || []).map(([text, meaning, type], i) => ({
    sentence_id: s.id, text, meaning, type: type === 'word' ? 'word' : 'idiom', position: i,
  }));
  const [r1, r2] = await Promise.all([
    examples.length ? supabase.from('examples').insert(examples) : { error: null },
    expressions.length ? supabase.from('expressions').insert(expressions) : { error: null },
  ]);
  if (r1.error || r2.error) {
    await supabase.from('sentences').delete().eq('id', s.id);
    throw r1.error || r2.error;
  }
  console.log(`${sid(s.id)} ${e.korean}  →  ${e.english}`);
  added++;
}

console.log(`\n완료: 추가 ${added}개, 건너뜀 ${skipped}개`);
process.exit(0);
