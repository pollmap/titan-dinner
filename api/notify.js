// Vercel Serverless Function — 선택 결과를 텔레그램(+선택적 ntfy)으로 전달
// env: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, ALLOWED_ORIGIN, (선택) NTFY_TOPIC
// 비밀값은 응답·로그에 남기지 않는다.

const CHOICES = { d1: '11/30(월) 저녁', d2: '12/1(화) 저녁', other: '다른 날이 좋아요' };
const VERSIONS = { titan: 'TITAN', neon: 'NEON' };
const IN_APP = new Set(['kakao', 'instagram', 'other', 'none']);

function allowed(origin) {
  const list = (process.env.ALLOWED_ORIGIN || 'https://pollmap.github.io').split(',').map((s) => s.trim());
  return list.includes(origin) || /^http:\/\/localhost:\d+$/.test(origin || '');
}

function cors(res, origin) {
  if (allowed(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 4096) throw new Error('too large'); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

export function formatMessage(b, now = new Date()) {
  const when = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
  const head = `🍚 [${VERSIONS[b.v] || '?'}] 재연 님 선택: ${CHOICES[b.choice]}`;
  const note = b.note ? `\n💬 "${b.note}"` : '';
  const test = b.test ? ' | 🧪TEST' : '';
  return `${head}${note}\n${when} | 인앱: ${b.inApp}${test}`;
}

export function validate(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const choice = String(raw.choice || '');
  if (!CHOICES[choice]) return null;
  const v = VERSIONS[raw.v] ? raw.v : 'titan';
  const note = raw.note ? String(raw.note).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 60) : '';
  const inApp = IN_APP.has(raw.inApp) ? raw.inApp : 'none';
  return { v, choice, note, inApp, test: !!raw.test };
}

export default async function handler(req, res) {
  const origin = req.headers.origin || '';
  cors(res, origin);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  if (!allowed(origin)) return res.status(403).json({ ok: false, error: 'origin' });

  let body;
  try { body = validate(await readBody(req)); } catch { body = null; }
  if (!body) return res.status(400).json({ ok: false, error: 'bad request' });

  const text = formatMessage(body);
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  const jobs = [];
  if (token && chat) {
    jobs.push(fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
    }).then((r) => r.ok));
  }
  if (process.env.NTFY_TOPIC) {
    jobs.push(fetch(`https://ntfy.sh/${encodeURIComponent(process.env.NTFY_TOPIC)}`, {
      method: 'POST', headers: { Title: 'titan-dinner', Priority: 'high' }, body: text,
    }).then((r) => r.ok));
  }
  if (!jobs.length) { console.error('notify: no channel configured'); return res.status(500).json({ ok: false, error: 'not configured' }); }
  const results = await Promise.allSettled(jobs);
  const ok = results.some((r) => r.status === 'fulfilled' && r.value);
  if (!ok) console.error('notify: delivery failed');
  return res.status(ok ? 200 : 502).json({ ok });
}
