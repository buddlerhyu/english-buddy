import { api } from './api.js';

// Natural neural voice from the server (Edge TTS); falls back to the phone's own voice.
const cache = new Map(); // key -> object URL
let current = null;

export const VOICES = [
  { id: 'en-US-AvaMultilingualNeural', label: 'Ava (미국, 여)' },
  { id: 'en-US-AndrewMultilingualNeural', label: 'Andrew (미국, 남)' },
  { id: 'en-US-EmmaMultilingualNeural', label: 'Emma (미국, 여)' },
  { id: 'en-US-BrianMultilingualNeural', label: 'Brian (미국, 남)' },
  { id: 'en-GB-SoniaNeural', label: 'Sonia (영국, 여)' },
];

function stop() {
  if (current) { current.pause(); current = null; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

function speakDevice(text, rate) {
  return new Promise((resolve, reject) => {
    if (!('speechSynthesis' in window)) return reject(new Error('이 기기는 음성 재생을 지원하지 않아요.'));
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = rate;
    const v = speechSynthesis.getVoices().find((x) => x.lang === 'en-US' && /google|natural/i.test(x.name))
      || speechSynthesis.getVoices().find((x) => x.lang?.startsWith('en'));
    if (v) u.voice = v;
    u.onend = resolve;
    u.onerror = resolve;
    speechSynthesis.speak(u);
  });
}

export async function speak(text, { voice, rate = 1 } = {}) {
  stop();
  const key = `${voice}|${rate}|${text}`;
  try {
    let url = cache.get(key);
    if (!url) {
      const r = await api.tts(text, voice, rate);
      url = URL.createObjectURL(await r.blob());
      cache.set(key, url);
    }
    const audio = new Audio(url);
    current = audio;
    await audio.play();
    await new Promise((res) => { audio.onended = res; audio.onpause = res; });
  } catch (err) {
    if (err?.name === 'NotAllowedError') throw err;
    await speakDevice(text, rate);
  }
}
