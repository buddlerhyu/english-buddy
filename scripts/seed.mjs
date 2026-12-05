// Adds many Korean sentences at once, through the same pipeline the app uses (Gemini -> Supabase).
// Usage: npm run seed                 (uses scripts/seed-meeting.txt)
//        npm run seed -- my-list.txt
// Needs a .env file with GEMINI_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, APP_PASSWORD.
// Sentences already saved (same Korean text) are skipped, so it is safe to run again.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Minimal .env loader (no extra dependency).
const envPath = resolve(root, '.env');
if (!existsSync(envPath)) {
  console.error('.env 파일이 없어요. .env.example을 복사해서 .env를 만들고 값을 채워 주세요.');
  process.exit(1);
}
for (const line of readFileSync(envPath, 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}

const { default: translate } = await import('../api/translate.js');
const { db, sid } = await import('../api/_lib.js').then((m) => ({ ...m, sid: (id) => 'S' + String(id).padStart(4, '0') }));

const file = resolve(root, process.argv[2] || 'scripts/seed-meeting.txt');
const items = readFileSync(file, 'utf8')
  .split('\n')
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'))
  .map((l) => (l.startsWith('casual:') ? { tone: 'casual', korean: l.slice(7).trim() } : { tone: 'polite', korean: l }));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function callTranslate(korean, tone) {
  return new Promise((done) => {
    const req = { method: 'POST', headers: { 'x-app-key': process.env.APP_PASSWORD }, body: { korean, tone } };
    const res = { statusCode: 200, setHeader() {}, end(body) { done({ status: this.statusCode, data: JSON.parse(body) }); } };
    translate(req, res);
  });
}

console.log(`${items.length}개 문장을 넣어요. Gemini 무료 사용량 때문에 문장 사이에 몇 초씩 쉬어요.\n`);
let added = 0, skipped = 0, failed = 0;

for (const [i, { korean, tone }] of items.entries()) {
  const tag = `[${i + 1}/${items.length}]`;
  const { data: existing } = await db().from('sentences').select('id').eq('korean', korean).limit(1);
  if (existing?.length) {
    console.log(`${tag} 건너뜀 (이미 있음 ${sid(existing[0].id)}) ${korean}`);
    skipped++;
    continue;
  }

  let result;
  for (let attempt = 1; attempt <= 3; attempt++) {
    result = await callTranslate(korean, tone);
    if (result.status === 200) break;
    const wait = /사용량|429/.test(result.data.error) ? 60000 : 5000;
    console.log(`${tag} 실패, ${wait / 1000}초 뒤 다시 시도: ${result.data.error}`);
    await sleep(wait);
  }

  if (result.status === 200) {
    console.log(`${tag} ${sid(result.data.id)} ${korean}\n         → ${result.data.english}`);
    added++;
  } else {
    console.log(`${tag} 포기: ${korean}`);
    failed++;
  }
  await sleep(7000);
}

console.log(`\n완료: 추가 ${added}개, 건너뜀 ${skipped}개, 실패 ${failed}개`);
process.exit(0);
