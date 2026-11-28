// ?calibrate=1 — 찬희 전용 큐 포인트 측정 도구 (재연 님께는 보이지 않음)
import { createYouTube } from '../audio/youtube.js';

export function runCalibrate(themeId, cfg) {
  document.body.dataset.scene = 'calibrate';
  const wrap = document.getElementById('yt-wrap');
  Object.assign(wrap.style, { opacity: 1, width: '100%', height: '220px', position: 'relative', pointerEvents: 'auto' });
  const ui = document.getElementById('ui');
  ui.style.cssText = 'position:absolute;inset:230px 0 0;padding:14px;font:14px system-ui;color:#eee;overflow:auto;touch-action:auto';
  const vid = new URLSearchParams(location.search).get('vid') || cfg.YOUTUBE_VIDEO_ID;
  const yt = createYouTube('yt', vid, 0);
  const marks = [];
  const keys = themeId === 'neon' ? ['ANALYZE_SEC (분석 중 시작)', 'DROP_SEC (후렴 시작)', 'BEAT (박 4번 이상)'] : ['BUILDUP_SEC (쿵을 맞출 묵직한 박)', 'DROP_SEC (클라이맥스)', 'LOOP 끝 (선택 대기 반복 끝)'];
  ui.innerHTML = `<p><b>${themeId.toUpperCase()} 큐 측정</b> · 영상 ${cfg.YOUTUBE_VIDEO_ID}</p>
  <p style="opacity:.7">재생 후 원하는 순간마다 큰 버튼을 탭하세요. 마지막에 결과를 복사해 config.js에 붙이면 됩니다.<br>찾을 것: ${keys.join(' / ')}</p>
  <button id="cplay" style="padding:12px 16px;border-radius:10px;background:#333;margin-right:8px">▶ 처음부터 재생</button>
  <button id="cback" style="padding:12px 16px;border-radius:10px;background:#333">−5초</button>
  <button id="ctap" style="display:block;width:100%;margin:14px 0;padding:34px;border-radius:16px;background:#c8792b;color:#000;font-size:20px;font-weight:700">지금!</button>
  <pre id="cout" style="white-space:pre-wrap;background:#111;padding:10px;border-radius:8px;min-height:60px"></pre>
  <button id="ccopy" style="padding:12px 16px;border-radius:10px;background:#333">복사</button>`;
  const out = document.getElementById('cout');
  const render = () => {
    const t = marks.map((m) => m.toFixed(2));
    let bpm = '';
    if (marks.length >= 4) { const d = []; for (let i = 1; i < marks.length; i++) d.push(marks[i] - marks[i - 1]); d.sort((a, b) => a - b); const med = d[d.length >> 1]; bpm = `\n추정 BPM(연속 탭 기준): ${(60 / med).toFixed(1)}`; }
    out.textContent = `marks: [${t.join(', ')}]${bpm}`;
  };
  document.getElementById('cplay').onclick = () => yt.play(0);
  document.getElementById('cback').onclick = () => yt.seek(Math.max(0, yt.time() - 5));
  document.getElementById('ctap').onclick = () => { marks.push(yt.time()); render(); };
  document.getElementById('ccopy').onclick = () => navigator.clipboard && navigator.clipboard.writeText(out.textContent);
}
