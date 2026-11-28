// 선택 알림: text/plain POST(프리플라이트 회피), keepalive, 재시도 2, 중복 방지.
import { NOTIFY_ENDPOINT } from '../config.js';
import { UA, params } from './env.js';

const KEY = 'td-sent-v1';
function sentSet() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } }
function markSent(id) { try { const s = sentSet(); s.push(id); localStorage.setItem(KEY, JSON.stringify(s.slice(-20))); } catch {} }

export async function sendChoice(version, choice, note) {
  const test = params.has('test');
  const body = { v: version, choice, note: note ? String(note).slice(0, 60) : undefined, ts: new Date().toISOString(), inApp: UA.inApp, test };
  const id = `${version}:${choice}:${note ? note.slice(0, 60) : ''}`;
  if (!test && sentSet().includes(id)) return { ok: true, dup: true };
  const endpoint = params.get('endpoint') || NOTIFY_ENDPOINT; // 테스트용 오버라이드
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const ctl = new AbortController();
      const to = setTimeout(() => ctl.abort(), 6000);
      const r = await fetch(endpoint, {
        method: 'POST', mode: 'cors', keepalive: true, signal: ctl.signal,
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(body),
      });
      clearTimeout(to);
      if (r.ok) { if (!test) markSent(id); return { ok: true }; }
      if (r.status >= 400 && r.status < 500) return { ok: false, status: r.status };
    } catch {}
    await new Promise((res) => setTimeout(res, 700 * (attempt + 1)));
  }
  return { ok: false };
}
