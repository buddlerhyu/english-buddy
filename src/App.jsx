import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api, AuthError, getKey, setKey, sid } from './api.js';
import { speak, VOICES } from './tts.js';

// ---------- small helpers ----------
function usePref(name, initial) {
  const [v, setV] = useState(() => {
    try { const s = localStorage.getItem('eb-' + name); return s == null ? initial : JSON.parse(s); } catch { return initial; }
  });
  useEffect(() => { try { localStorage.setItem('eb-' + name, JSON.stringify(v)); } catch {} }, [name, v]);
  return [v, setV];
}

const Icon = ({ d, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d.map((p, i) => <path key={i} d={p} />)}
  </svg>
);
const I = {
  volume: ['M11 5 6 9H3v6h3l5 4V5z', 'M15.5 8.5a5 5 0 0 1 0 7', 'M18.5 5.5a9 9 0 0 1 0 13'],
  send: ['M5 12h14', 'M13 6l6 6-6 6'],
  settings: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'],
  trash: ['M4 7h16', 'M10 11v6', 'M14 11v6', 'M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12', 'M9 7V4h6v3'],
  x: ['M18 6 6 18', 'M6 6l12 12'],
  arrow: ['M5 12h14', 'M13 6l6 6-6 6'],
  search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-4-4'],
  copy: ['M9 9h11v11H9z', 'M5 15H4V4h11v1'],
};

function fmtDate(iso) {
  const d = new Date(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

// ---------- speaker button ----------
function Speaker({ text, prefs, small }) {
  const [state, setState] = useState('idle');
  const onClick = async () => {
    setState('loading');
    try { await speak(text, prefs); } catch {}
    setState('idle');
  };
  return (
    <button className={`speaker ${small ? 'small' : ''} ${state}`} onClick={onClick} aria-label="듣기">
      <Icon d={I.volume} size={small ? 17 : 21} />
    </button>
  );
}

// ---------- one sentence card ----------
function EntryCard({ entry, prefs, onDelete }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(entry.english); setCopied(true); setTimeout(() => setCopied(false), 1200); } catch {}
  };
  return (
    <article className="card">
      <div className="card-top">
        <span className="chip mono">{sid(entry.id)}</span>
        {entry.tone === 'casual' && <span className="tag neutral">캐주얼</span>}
        <span className="muted small grow right">{fmtDate(entry.created_at)}</span>
      </div>
      <div className="row">
        <p className="english">{entry.english}</p>
        <Speaker text={entry.english} prefs={prefs} />
      </div>
      {entry.note && <p className="note">{entry.note}</p>}

      {entry.examples.length > 0 && (
        <>
          <div className="label">비슷한 예문</div>
          {entry.examples.map((ex) => (
            <div key={ex.id} className="example">
              <div className="row">
                <span className="grow">{ex.english}</span>
                <Speaker text={ex.english} prefs={prefs} small />
              </div>
              <div className="secondary small">{ex.korean}</div>
            </div>
          ))}
        </>
      )}

      {entry.expressions.length > 0 && (
        <>
          <div className="label">표현</div>
          <div className="tags">
            {entry.expressions.map((x) => (
              <span key={x.id} className={`tag ${x.type}`}>{x.text} · {x.meaning}</span>
            ))}
          </div>
        </>
      )}

      <div className="card-actions">
        <button className="ghost small" onClick={copy}><Icon d={I.copy} size={15} /> {copied ? '복사됨' : '복사'}</button>
        {onDelete && <button className="ghost small" onClick={() => onDelete(entry)}><Icon d={I.trash} size={15} /> 삭제</button>}
      </div>
    </article>
  );
}

// ---------- chat ----------
function ChatView({ prefs, tone, setTone, onAuthError, onChanged }) {
  const [entries, setEntries] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState([]); // {tempId, korean, tone, error?}
  const [text, setText] = useState('');
  const [inputError, setInputError] = useState('');
  const listRef = useRef(null);
  const taRef = useRef(null);
  const stick = useRef(true);

  const needScroll = useRef(false);
  const scrollToBottom = () => { needScroll.current = true; };
  useLayoutEffect(() => {
    if (!needScroll.current) return;
    needScroll.current = false;
    const el = listRef.current; if (el) el.scrollTop = el.scrollHeight;
  });

  const handleErr = useCallback((e) => { if (e instanceof AuthError) onAuthError(); return e.message; }, [onAuthError]);

  useEffect(() => {
    api.entries().then((r) => {
      setEntries(r.entries.slice().reverse());
      setHasMore(r.hasMore);
      scrollToBottom();
    }).catch(handleErr).finally(() => setLoading(false));
  }, [handleErr]);

  const loadMore = async () => {
    const el = listRef.current;
    const before = el.scrollHeight;
    const r = await api.entries(entries[0]?.id).catch((e) => { handleErr(e); return null; });
    if (!r) return;
    setEntries((cur) => [...r.entries.slice().reverse(), ...cur]);
    setHasMore(r.hasMore);
    requestAnimationFrame(() => { el.scrollTop = el.scrollHeight - before; });
  };

  const submit = async (korean, t, retryId) => {
    const tempId = retryId || Math.random().toString(36).slice(2);
    setPending((p) => retryId ? p.map((x) => x.tempId === retryId ? { ...x, error: null } : x) : [...p, { tempId, korean, tone: t }]);
    scrollToBottom();
    try {
      const entry = await api.translate(korean, t);
      setPending((p) => p.filter((x) => x.tempId !== tempId));
      setEntries((cur) => [...cur, entry]);
      onChanged();
      scrollToBottom();
    } catch (e) {
      const msg = handleErr(e);
      setPending((p) => p.map((x) => x.tempId === tempId ? { ...x, error: msg } : x));
    }
  };

  const onSend = () => {
    const v = text.trim();
    if (!v) { setInputError('하고 싶은 말을 먼저 입력해 주세요.'); taRef.current?.focus(); return; }
    setText('');
    setInputError('');
    submit(v, tone);
  };

  const onDelete = async (entry) => {
    if (!confirm(`${sid(entry.id)} 문장을 삭제할까요? 이 문장의 표현도 함께 지워져요.`)) return;
    try {
      await api.remove(entry.id);
      setEntries((cur) => cur.filter((e) => e.id !== entry.id));
      onChanged();
    } catch (e) { alert(handleErr(e)); }
  };

  useEffect(() => {
    const ta = taRef.current; if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 140) + 'px';
  }, [text]);

  return (
    <div className="view chat">
      <div className="scroll" ref={listRef} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
        <div className="feed">
          {hasMore && <button className="load-more" onClick={loadMore}>이전 문장 더 보기</button>}
          {loading && <p className="muted center">불러오는 중…</p>}
          {!loading && entries.length === 0 && pending.length === 0 && (
            <div className="empty">
              <h2>회사에서 하고 싶었던 말을 적어 보세요</h2>
              <p>한국어로 편하게 적으면 자연스러운 영어 문장, 비슷한 예문, 외울 표현을 정리해 드려요.</p>
              <div className="suggest">
                {['그 부분은 제가 확인하고 다시 말씀드릴게요.', '이번 주까지 끝내기는 좀 어려울 것 같아요.', '제가 잘 이해했는지 확인하고 싶어요.'].map((s) => (
                  <button key={s} onClick={() => setText(s)}>{s}</button>
                ))}
              </div>
            </div>
          )}
          {entries.map((e) => (
            <React.Fragment key={e.id}>
              <div className="bubble">{e.korean}</div>
              <EntryCard entry={e} prefs={prefs} onDelete={onDelete} />
            </React.Fragment>
          ))}
          {pending.map((p) => (
            <React.Fragment key={p.tempId}>
              <div className="bubble">{p.korean}</div>
              <div className="card pending">
                {p.error ? (
                  <>
                    <p className="error">{p.error}</p>
                    <div className="row gap">
                      <button onClick={() => submit(p.korean, p.tone, p.tempId)}>다시 시도</button>
                      <button className="ghost" onClick={() => setPending((x) => x.filter((y) => y.tempId !== p.tempId))}>닫기</button>
                    </div>
                  </>
                ) : (
                  <p className="muted"><span className="dots" /> 영어로 바꾸는 중…</p>
                )}
              </div>
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="composer">
        <div className="tone">
          <button className={tone === 'polite' ? 'on' : ''} onClick={() => setTone('polite')}>정중하게</button>
          <button className={tone === 'casual' ? 'on' : ''} onClick={() => setTone('casual')}>캐주얼</button>
        </div>
        <div className="input-row">
          <textarea
            ref={taRef}
            rows={1}
            value={text}
            placeholder="하고 싶은 말을 한국어로"
            onChange={(e) => { setText(e.target.value); if (inputError) setInputError(''); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSend(); } }}
          />
          <button className="send" onClick={onSend} aria-label="보내기"><Icon d={I.send} /></button>
        </div>
        {inputError && <p className="error small">{inputError}</p>}
      </div>
    </div>
  );
}

// ---------- expressions ----------
function ExpressionsView({ prefs, version, onOpenSentence, onAuthError }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');

  useEffect(() => {
    api.expressions().then((r) => setItems(r.expressions)).catch((e) => {
      if (e instanceof AuthError) onAuthError();
      setError(e.message);
    });
  }, [version, onAuthError]);

  // Same expression from different sentences is shown once, with every sentence ID.
  const groups = useMemo(() => {
    if (!items) return [];
    const map = new Map();
    for (const x of items) {
      const k = x.text.toLowerCase().trim();
      if (!map.has(k)) map.set(k, { key: k, text: x.text, type: x.type, meanings: [], ids: [] });
      const g = map.get(k);
      if (!g.meanings.includes(x.meaning)) g.meanings.push(x.meaning);
      if (!g.ids.includes(x.sentence_id)) g.ids.push(x.sentence_id);
    }
    return [...map.values()];
  }, [items]);

  const shown = groups.filter((g) =>
    (filter === 'all' || g.type === filter) &&
    (!q || g.text.toLowerCase().includes(q.toLowerCase()) || g.meanings.some((m) => m.includes(q)))
  );

  return (
    <div className="view">
      <div className="scroll">
        <div className="feed">
          <div className="filters">
            {[['all', '전체'], ['idiom', '숙어'], ['word', '단어']].map(([k, l]) => (
              <button key={k} className={`pill ${k} ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{l}</button>
            ))}
            <span className="muted small grow right">{shown.length}개</span>
          </div>
          <label className="search">
            <Icon d={I.search} size={17} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="표현이나 뜻으로 찾기" />
          </label>

          {error && <p className="error">{error}</p>}
          {!items && !error && <p className="muted center">불러오는 중…</p>}
          {items && groups.length === 0 && (
            <div className="empty">
              <h2>아직 모은 표현이 없어요</h2>
              <p>대화 탭에서 문장을 만들면 숙어와 단어가 여기에 모여요.</p>
            </div>
          )}

          <ul className="expr-list">
            {shown.map((g) => (
              <li key={g.key}>
                <div className="row">
                  <span className="expr grow">{g.text}</span>
                  <span className={`tag ${g.type}`}>{g.type === 'idiom' ? '숙어' : '단어'}</span>
                  <Speaker text={g.text} prefs={prefs} small />
                </div>
                <div className="secondary">{g.meanings.join(' / ')}</div>
                <div className="ids">
                  {g.ids.map((id) => (
                    <button key={id} className="chip mono link" onClick={() => onOpenSentence(id)}>
                      {sid(id)} <Icon d={I.arrow} size={12} />
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

// ---------- sheets ----------
function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="sheet-head">
          <span className="title">{title}</span>
          <button className="icon" onClick={onClose} aria-label="닫기"><Icon d={I.x} /></button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

function SentenceSheet({ id, prefs, onClose }) {
  const [entry, setEntry] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.entry(id).then(setEntry).catch((e) => setError(e.message)); }, [id]);
  return (
    <Sheet title={sid(id)} onClose={onClose}>
      {error && <p className="error">{error}</p>}
      {!entry && !error && <p className="muted center">불러오는 중…</p>}
      {entry && (
        <>
          <div className="bubble">{entry.korean}</div>
          <EntryCard entry={entry} prefs={prefs} />
        </>
      )}
    </Sheet>
  );
}

function SettingsSheet({ voice, setVoice, rate, setRate, onLogout, onClose }) {
  return (
    <Sheet title="설정" onClose={onClose}>
      <div className="field">
        <label htmlFor="voice">목소리</label>
        <select id="voice" value={voice} onChange={(e) => setVoice(e.target.value)}>
          {VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="rate">말하기 속도 <span className="muted">{rate.toFixed(2)}x</span></label>
        <input id="rate" type="range" min="0.6" max="1.2" step="0.05" value={rate} onChange={(e) => setRate(Number(e.target.value))} />
      </div>
      <button className="wide" onClick={() => speak('Could we push the meeting back to tomorrow?', { voice, rate })}>목소리 들어보기</button>
      <hr />
      <button className="wide ghost danger" onClick={onLogout}>이 기기에서 로그아웃</button>
    </Sheet>
  );
}

// ---------- login ----------
function Login({ onDone, message }) {
  const [v, setV] = useState('');
  const [err, setErr] = useState(message || '');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!v.trim()) { setErr('비밀번호를 입력해 주세요.'); return; }
    setBusy(true);
    setKey(v.trim());
    try { await api.entries(); onDone(); }
    catch (e2) { setKey(''); setErr(e2.message); }
    finally { setBusy(false); }
  };
  return (
    <div className="login">
      <img src="/icon.svg" alt="" width="64" height="64" />
      <h1>English buddy</h1>
      <p className="secondary">나만 쓰는 앱이에요. 설정한 비밀번호를 입력하세요.</p>
      <form onSubmit={submit}>
        <input type="password" value={v} onChange={(e) => { setV(e.target.value); setErr(''); }} placeholder="비밀번호" autoFocus />
        {err && <p className="error small">{err}</p>}
        <button className="primary wide" disabled={busy}>{busy ? '확인 중…' : '시작하기'}</button>
      </form>
    </div>
  );
}

// ---------- app ----------
export default function App() {
  const [authed, setAuthed] = useState(() => !!getKey());
  const [authMsg, setAuthMsg] = useState('');
  const [tab, setTab] = usePref('tab', 'chat');
  const [tone, setTone] = usePref('tone', 'polite');
  const [voice, setVoice] = usePref('voice', VOICES[0].id);
  const [rate, setRate] = usePref('rate', 1);
  const [openId, setOpenId] = useState(null);
  const [settings, setSettings] = useState(false);
  const [version, setVersion] = useState(0);
  const prefs = useMemo(() => ({ voice, rate }), [voice, rate]);

  const onAuthError = useCallback(() => { setKey(''); setAuthMsg('비밀번호를 다시 입력해 주세요.'); setAuthed(false); }, []);
  const onChanged = useCallback(() => setVersion((v) => v + 1), []);

  if (!authed) return <Login message={authMsg} onDone={() => { setAuthMsg(''); setAuthed(true); }} />;

  return (
    <div className="app">
      <header>
        <span className="title">{tab === 'chat' ? 'English buddy' : '표현장'}</span>
        <button className="icon" onClick={() => setSettings(true)} aria-label="설정"><Icon d={I.settings} /></button>
      </header>

      <main>
        <div style={{ display: tab === 'chat' ? 'contents' : 'none' }}>
          <ChatView prefs={prefs} tone={tone} setTone={setTone} onAuthError={onAuthError} onChanged={onChanged} />
        </div>
        {tab === 'expr' && <ExpressionsView prefs={prefs} version={version} onOpenSentence={setOpenId} onAuthError={onAuthError} />}
      </main>

      <nav className="tabs">
        <button className={tab === 'chat' ? 'on' : ''} onClick={() => setTab('chat')}>대화</button>
        <button className={tab === 'expr' ? 'on' : ''} onClick={() => setTab('expr')}>표현장</button>
      </nav>

      {openId && <SentenceSheet id={openId} prefs={prefs} onClose={() => setOpenId(null)} />}
      {settings && (
        <SettingsSheet
          voice={voice} setVoice={setVoice} rate={rate} setRate={setRate}
          onLogout={() => { setKey(''); setSettings(false); setAuthed(false); }}
          onClose={() => setSettings(false)}
        />
      )}
    </div>
  );
}
