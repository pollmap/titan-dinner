// TITAN 렌더러 — Canvas 2D, 전부 절차적 생성 (원작 작화 미사용)
import { createCamera } from '../../fx/camera.js';
import { createPool, bakeFog } from '../../fx/particles.js';
import { drawEmblem } from './emblem.js';

const C = {
  wall: '#2b2a28', amber: '#c8792b', rust: '#8a3b2a', mist: '#9aa3a8', bulb: '#ffcf8a', ink: '#e9dcc4',
};
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const seg = (t, a, b) => clamp((t - a) / (b - a));
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function createTitanRenderer(view, { state }) {
  const cam = createCamera();
  const dust = createPool(260);
  const steam = createPool(90);
  const bokeh = [];
  let W = view.W, H = view.H;
  let fog = null, wallTex = null, roofsTex = null, cityTex = null, roofFgTex = null, flagTex = null;
  let titanStep = 0; // 0..2 (쿵 횟수)
  let eyes = 0; // 눈 점등 0..1
  let ring = null; // 착지 먼지 링
  let wires = null;

  function bakeWall(w, h, seed = 7) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w); c.height = Math.ceil(h);
    const g = c.getContext('2d');
    const r = rng(seed);
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#3a342e'); grd.addColorStop(0.08, '#2b2a28'); grd.addColorStop(1, '#141312');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    const rowH = Math.max(14, h / 22);
    for (let y = rowH * 0.9, row = 0; y < h; y += rowH, row++) {
      let x = -r() * 60;
      while (x < w) {
        const bw = rowH * (2.2 + r() * 1.8);
        const shade = (r() - 0.5) * 18;
        const L = 34 - (y / h) * 16 + shade;
        g.fillStyle = `rgb(${L + 6},${L + 4},${L})`;
        g.globalAlpha = 0.55;
        g.fillRect(x + 1, y + 1, bw - 2, rowH - 2);
        // 상단 하이라이트(역광)
        g.globalAlpha = 0.12; g.fillStyle = '#c8792b'; g.fillRect(x + 1, y + 1, bw - 2, 1.2);
        g.globalAlpha = 1;
        x += bw;
      }
      g.fillStyle = 'rgba(10,9,8,.55)'; g.fillRect(0, y, w, 1.2);
    }
    // 얼룩·이끼
    for (let i = 0; i < 60; i++) {
      const x = r() * w, y = rowH + r() * h, rr = 6 + r() * 40;
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, 'rgba(8,8,6,.35)'); gr.addColorStop(1, 'rgba(8,8,6,0)');
      g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
    // 물자국 세로 줄
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${0.08 + r() * 0.12})`; g.fillRect(r() * w, rowH, 1 + r() * 2, r() * h * 0.6); }
    // 흉벽(merlon)
    const mw = rowH * 1.3;
    g.fillStyle = '#25221f';
    g.fillRect(0, 0, w, rowH * 0.9);
    g.clearRect(0, 0, w, 0);
    for (let x = 0; x < w; x += mw * 2) { g.clearRect(x + mw, 0, mw, rowH * 0.45); }
    g.fillStyle = 'rgba(200,121,43,.55)';
    for (let x = 0; x < w; x += mw * 2) { g.fillRect(x, 0, mw, 1.4); g.fillRect(x + mw, rowH * 0.45, mw, 1.2); }
    return c;
  }

  function bakeRoofs(w, h, seed, base, windows, topY) {
    const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h);
    const g = c.getContext('2d'); const r = rng(seed);
    g.fillStyle = base;
    let x = -10;
    g.beginPath(); g.moveTo(-10, h);
    while (x < w + 20) {
      const bw = 28 + r() * 46, top = topY + r() * h * 0.35;
      const peak = r() < 0.6;
      g.lineTo(x, top + (peak ? 14 : 0));
      if (peak) g.lineTo(x + bw / 2, top - 6);
      else if (r() < 0.4) { g.lineTo(x + bw * 0.3, top); g.lineTo(x + bw * 0.3, top - 16); g.lineTo(x + bw * 0.4, top - 16); g.lineTo(x + bw * 0.4, top); }
      g.lineTo(x + bw, top + (peak ? 14 : 0));
      x += bw;
    }
    g.lineTo(w + 20, h); g.closePath(); g.fill();
    if (windows) {
      for (let i = 0; i < 26; i++) {
        const wx = r() * w, wy = topY + h * 0.35 + r() * h * 0.5;
        g.fillStyle = `rgba(255,${170 + r() * 50 | 0},90,${0.25 + r() * 0.5})`;
        g.fillRect(wx, wy, 2.2, 3.2);
      }
    }
    return c;
  }

  // 갈림길 도시 (선택 씬): 깊이별 박공지붕 집 줄 + 대기 원근 + Y자 길 + 좌·우 탑
  function streetGaps(y, w, h) {
    const forkY = h * 0.62, farY = h * 0.43;
    if (y >= forkY) { const k = (y - forkY) / (h - forkY); const hw = lerp(w * 0.035, w * 0.16, k); return [[w / 2 - hw, w / 2 + hw]]; }
    const k = clamp((y - farY) / (forkY - farY)); const hw = lerp(w * 0.012, w * 0.035, k);
    const lx = lerp(w * 0.2, w / 2 - w * 0.02, k), rx = lerp(w * 0.8, w / 2 + w * 0.02, k);
    return [[lx - hw, lx + hw], [rx - hw, rx + hw]];
  }
  function bakeCity(w, h) {
    const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h);
    const g = c.getContext('2d'); const r = rng(42);
    const farY = h * 0.43;
    g.fillStyle = '#1c1512'; g.fillRect(0, farY, w, h - farY);
    for (let y = farY; y < h; y += 2) {
      for (const [a, b] of streetGaps(y, w, h)) {
        const k = (y - farY) / (h - farY);
        g.fillStyle = `rgba(${210 - k * 90 | 0},${130 - k * 60 | 0},${60 - k * 25 | 0},${0.9 - k * 0.2})`;
        g.fillRect(a, y, b - a, 2.2);
      }
    }
    const ROWS = 7;
    for (let row = 0; row < ROWS; row++) {
      const k = row / (ROWS - 1);
      const base = lerp(h * 0.445, h * 0.86, Math.pow(k, 1.25));
      const hw = lerp(9, 46, k), hh = lerp(8, 44, k);
      let x = -r() * hw;
      while (x < w + hw) {
        const bw = hw * (0.8 + r() * 0.7), bh = hh * (0.8 + r() * 0.6);
        const cx = x + bw / 2;
        const gaps = streetGaps(base, w, h);
        const blocked = gaps.some(([a, b]) => x + bw > a - 2 && x < b + 2);
        if (!blocked) house(g, x, base, bw, bh, k, r, cx < w / 2 ? 1 : -1);
        x += bw * (0.86 + r() * 0.1);
      }
      if (row < ROWS - 1) { g.fillStyle = `rgba(150,82,40,${0.14 - k * 0.08})`; g.fillRect(0, 0, w, base + 2); }
    }
    return c;
  }
  function house(g, x, base, bw, bh, k, r, lit) {
    const L = lerp(70, 22, k) + (r() - 0.5) * 10;
    g.fillStyle = `rgb(${L + 8 | 0},${L | 0},${L - 6 | 0})`; g.fillRect(x, base - bh, bw, bh + 2);
    if (k > 0.45) {
      g.strokeStyle = `rgba(0,0,0,${0.25 + k * 0.2})`; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, base - bh * 0.5); g.lineTo(x + bw, base - bh * 0.5);
      g.moveTo(x + bw * 0.33, base - bh); g.lineTo(x + bw * 0.33, base); g.moveTo(x + bw * 0.66, base - bh); g.lineTo(x + bw * 0.66, base); g.stroke();
    }
    const ws = Math.max(1.4, bw * 0.09);
    for (let wy = base - bh * 0.78; wy < base - ws * 2; wy += bh * 0.38) for (let wx = x + bw * 0.18; wx < x + bw - ws * 1.5; wx += bw * 0.3) {
      if (r() < 0.28) { g.fillStyle = `rgba(255,${180 + r() * 50 | 0},100,${0.6 + r() * 0.4})`; g.fillRect(wx, wy, ws, ws * 1.4); }
      else if (k > 0.3) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(wx, wy, ws, ws * 1.4); }
    }
    const rh = bw * (0.55 + r() * 0.35);
    const RL = lerp(48, 12, k);
    g.fillStyle = `rgb(${RL + 6 | 0},${RL - 2 | 0},${RL - 6 | 0})`;
    g.beginPath(); g.moveTo(x - bw * 0.06, base - bh); g.lineTo(x + bw / 2, base - bh - rh); g.lineTo(x + bw * 1.06, base - bh); g.closePath(); g.fill();
    if (r() < 0.35) g.fillRect(x + bw * (0.62 + r() * 0.15), base - bh - rh * 0.75, bw * 0.1, rh * 0.5);
    g.strokeStyle = `rgba(255,${170 + k * 20 | 0},90,${0.55 - k * 0.2})`; g.lineWidth = lerp(0.6, 1.4, k);
    g.beginPath();
    if (lit > 0) { g.moveTo(x + bw / 2, base - bh - rh); g.lineTo(x + bw * 1.06, base - bh); }
    else { g.moveTo(x - bw * 0.06, base - bh); g.lineTo(x + bw / 2, base - bh - rh); }
    g.stroke();
  }
  // 앵커 탑 (좌·우)
  function drawTower(ctx, side) {
    const a = towerTop(side);
    const w = W * 0.075, base = H * 0.56, top = a.y + w * 1.2;
    const grd = ctx.createLinearGradient(0, top, 0, base);
    grd.addColorStop(0, '#3a2c24'); grd.addColorStop(1, '#1a1411');
    ctx.fillStyle = grd; ctx.fillRect(a.x - w / 2, top, w, base - top);
    ctx.fillStyle = 'rgba(10,8,6,.9)'; ctx.fillRect(a.x - w * 0.22, top + w * 0.35, w * 0.44, w * 0.7);
    ctx.fillStyle = 'rgba(255,190,110,.5)'; ctx.fillRect(a.x - w * 0.22, top + w * 1.05 - 2, w * 0.44, 2);
    ctx.fillStyle = '#17110e';
    ctx.beginPath(); ctx.moveTo(a.x - w * 0.62, top); ctx.lineTo(a.x, a.y); ctx.lineTo(a.x + w * 0.62, top); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,110,.75)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); if (side === 'left') { ctx.moveTo(a.x, a.y); ctx.lineTo(a.x + w * 0.62, top); } else { ctx.moveTo(a.x - w * 0.62, top); ctx.lineTo(a.x, a.y); } ctx.stroke();
    ctx.strokeStyle = 'rgba(255,190,110,.4)'; ctx.beginPath();
    if (side === 'left') { ctx.moveTo(a.x + w / 2, top); ctx.lineTo(a.x + w / 2, base); } else { ctx.moveTo(a.x - w / 2, top); ctx.lineTo(a.x - w / 2, base); } ctx.stroke();
  }

  function bakeRoofFg(w, h) {
    const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h);
    const g = c.getContext('2d');
    const top = 0;
    const grd = g.createLinearGradient(0, top, 0, h);
    grd.addColorStop(0, '#2a1d15'); grd.addColorStop(0.15, '#120d0a'); grd.addColorStop(1, '#070605');
    g.fillStyle = grd;
    g.beginPath(); g.moveTo(-10, h * 0.25); g.quadraticCurveTo(w * 0.5, -h * 0.02, w + 10, h * 0.25); g.lineTo(w + 10, h); g.lineTo(-10, h); g.closePath(); g.fill();
    // 기와 줄
    g.strokeStyle = 'rgba(200,121,43,.16)'; g.lineWidth = 1;
    for (let i = 1; i < 9; i++) { const y = h * 0.12 + i * h * 0.1; g.beginPath(); g.moveTo(-10, y + h * 0.13); g.quadraticCurveTo(w * 0.5, y - h * 0.08, w + 10, y + h * 0.13); g.stroke(); }
    // 용마루 림라이트
    g.strokeStyle = 'rgba(255,190,110,.6)'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(-10, h * 0.25); g.quadraticCurveTo(w * 0.5, -h * 0.02, w + 10, h * 0.25); g.stroke();
    return c;
  }

  function bakeFlag() {
    const c = document.createElement('canvas'); c.width = 160; c.height = 110;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 160, 0);
    grd.addColorStop(0, '#5e271c'); grd.addColorStop(1, '#7a3324');
    g.fillStyle = grd; g.fillRect(0, 0, 160, 110);
    g.strokeStyle = 'rgba(233,220,196,.5)'; g.lineWidth = 3; g.strokeRect(6, 6, 148, 98);
    drawEmblem(g, 80, 55, 84, { fill: '#2b2a28', ink: '#e9dcc4', edge: '#1a1110' });
    return c;
  }

  function resize(v) {
    W = v.W; H = v.H;
    fog = fog || bakeFog(256, '190,170,150');
    wallTex = bakeWall(W * 1.6, H * 0.6);
    roofsTex = bakeRoofs(W * 1.4, H * 0.22, 11, '#0c0b0a', true, H * 0.05);
    cityTex = bakeCity(W, H);
    roofFgTex = bakeRoofFg(W * 1.2, H * 0.24);
    flagTex = flagTex || bakeFlag();
    bokeh.length = 0;
    const r = rng(99);
    for (let i = 0; i < 34; i++) bokeh.push({ x: r() * W, y: r() * H, rr: 8 + r() * 46, a: 0.06 + r() * 0.2, vx: (r() - 0.5) * 6, vy: -2 - r() * 6, hue: r() });
  }

  // ── 그리기 도구
  function sky(ctx, horizon, warm = 1) {
    const g = ctx.createLinearGradient(0, -H * 0.3, 0, H * 1.1);
    g.addColorStop(0, '#0d0b0a');
    g.addColorStop(0.35, '#2a1c16');
    g.addColorStop(clamp(horizon / H - 0.12, 0.36, 0.9), '#6a3121');
    g.addColorStop(clamp(horizon / H, 0.4, 0.95), '#c8792b');
    g.addColorStop(1, '#e8a660');
    ctx.fillStyle = g; ctx.fillRect(-W, -H, W * 3, H * 3);
    // 태양 글로우
    const sx = W * 0.5, sy = horizon;
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, W * 1.1);
    sg.addColorStop(0, `rgba(255,214,150,${0.85 * warm})`); sg.addColorStop(0.12, `rgba(240,160,80,${0.45 * warm})`); sg.addColorStop(1, 'rgba(200,121,43,0)');
    ctx.fillStyle = sg; ctx.fillRect(-W, -H, W * 3, H * 3);
  }

  let rayBuf = null;
  function rays(ctx, x, y, t, a = 1) {
    // 1/6 해상도로 그린 뒤 확대 → 부드러운 빛줄기
    const bw = Math.ceil(W / 6), bh = Math.ceil(H / 6);
    if (!rayBuf || rayBuf.width !== bw) { rayBuf = document.createElement('canvas'); rayBuf.width = bw; rayBuf.height = bh; }
    const b = rayBuf.getContext('2d');
    b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, bw, bh); b.scale(1 / 6, 1 / 6);
    const m = ctx.getTransform();
    b.transform(m.a / view.dpr, m.b / view.dpr, m.c / view.dpr, m.d / view.dpr, m.e / view.dpr, m.f / view.dpr);
    raysTo(b, x, y, t, a);
    ctx.save(); ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(rayBuf, 0, 0, W, H); ctx.restore();
  }
  function raysTo(ctx, x, y, t, a) {
    ctx.save();
    ctx.translate(x, y);
    for (let i = 0; i < 9; i++) {
      const ang = -Math.PI / 2 + (i - 4) * 0.27 + Math.sin(t * 0.13 + i * 1.7) * 0.04;
      const len = H * 1.1, wdt = 0.03 + ((i * 7) % 5) * 0.012;
      const g = ctx.createLinearGradient(0, 0, Math.cos(ang) * len, Math.sin(ang) * len);
      g.addColorStop(0, `rgba(255,205,140,${0.16 * a})`); g.addColorStop(0.6, `rgba(255,190,120,${0.04 * a})`); g.addColorStop(1, 'rgba(255,200,130,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang - wdt) * len, Math.sin(ang - wdt) * len);
      ctx.lineTo(Math.cos(ang + wdt) * len, Math.sin(ang + wdt) * len);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function fogBand(ctx, y, hgt, t, a, speed = 8) {
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha = a;
    const s = hgt;
    const off = (t * speed) % s;
    for (let x = -off - s; x < W + s; x += s) ctx.drawImage(fog, x, y - hgt / 2, s, hgt);
    const off2 = (t * speed * 0.6 + s * 0.5) % s;
    ctx.globalAlpha = a * 0.7;
    for (let x = off2 - s * 2; x < W + s; x += s) ctx.drawImage(fog, x, y - hgt * 0.35, s, hgt * 0.8);
    ctx.restore();
  }

  // 오리지널 거인 실루엣 (길쭉한 인체형) — 머리 높이 h, 정수리 (cx, top)
  function titanShape(ctx, cx, top, h) {
    const R = [
      [0.30, 0.10, 0.33, 0.38], // 관자놀이
      [0.33, 0.62, 0.22, 0.86], // 턱선
      [0.12, 1.0, 0.13, 1.04], // 턱 끝 → 목
      [0.15, 1.3, 0.2, 1.45], // 목
      [0.7, 1.52, 1.12, 1.7], // 승모근
      [1.34, 1.78, 1.38, 2.1], // 어깨
      [1.46, 3.0, 1.42, 4.6], // 팔 바깥
      [1.3, 4.7, 1.16, 4.6], // 손목 쪽
      [1.08, 3.2, 0.98, 2.35], // 팔 안쪽 → 겨드랑이
      [0.9, 3.4, 0.86, 5.5], // 몸통
    ];
    ctx.beginPath();
    ctx.moveTo(cx, top);
    ctx.bezierCurveTo(cx + h * 0.18, top, cx + h * 0.3, top + h * 0.04, cx + h * 0.31, top + h * 0.2);
    let px = 0.31, py = 0.2;
    for (const [qx, qy, x, y] of R) { ctx.quadraticCurveTo(cx + qx * h, top + qy * h, cx + x * h, top + y * h); px = x; py = y; }
    ctx.lineTo(cx + px * h, top + h * 9); ctx.lineTo(cx - px * h, top + h * 9);
    for (let i = R.length - 1; i >= 0; i--) {
      const [qx, qy] = R[i];
      const [x, y] = i > 0 ? [R[i - 1][2], R[i - 1][3]] : [0.31, 0.2];
      ctx.quadraticCurveTo(cx - qx * h, top + qy * h, cx - x * h, top + y * h);
    }
    ctx.bezierCurveTo(cx - h * 0.3, top + h * 0.04, cx - h * 0.18, top, cx, top);
    ctx.closePath();
  }

  function drawTitan(ctx, cx, top, h, { alpha = 1, rim = 1, eyesOn = 0, t = 0 }) {
    ctx.save();
    ctx.globalAlpha = alpha;
    // 림라이트: 위로 살짝 밀린 앰버 실루엣
    if (rim > 0) {
      titanShape(ctx, cx, top - h * 0.025, h);
      ctx.fillStyle = `rgba(232,150,70,${0.55 * rim})`; ctx.fill();
    }
    titanShape(ctx, cx, top, h);
    const g = ctx.createLinearGradient(0, top, 0, top + h * 4);
    g.addColorStop(0, '#1a1412'); g.addColorStop(0.4, '#0f0c0b'); g.addColorStop(1, '#080706');
    ctx.fillStyle = g; ctx.fill();
    // 머리카락: 정수리의 거친 선
    ctx.fillStyle = '#0b0908';
    ctx.beginPath(); ctx.moveTo(cx - h * 0.31, top + h * 0.3);
    for (let i = 0; i <= 14; i++) { const k = i / 14, ang = Math.PI * (1 - k); const rr = h * (0.33 + ((i * 37) % 7) * 0.006); ctx.lineTo(cx + Math.cos(ang) * rr * 0.98, top + h * 0.3 - Math.sin(ang) * rr * 0.95 - (i % 2) * h * 0.02); }
    ctx.lineTo(cx + h * 0.31, top + h * 0.3); ctx.quadraticCurveTo(cx, top + h * 0.14, cx - h * 0.31, top + h * 0.3); ctx.fill();
    // 귀
    ctx.fillStyle = '#120e0c';
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + sx * h * 0.325, top + h * 0.5, h * 0.04, h * 0.09, sx * 0.2, 0, 7); ctx.fill(); }
    // 이마 그늘 (눈 위 짙은 띠)
    const bg = ctx.createLinearGradient(0, top + h * 0.3, 0, top + h * 0.55);
    bg.addColorStop(0, 'rgba(0,0,0,0)'); bg.addColorStop(0.55, 'rgba(0,0,0,.55)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg; ctx.fillRect(cx - h * 0.3, top + h * 0.3, h * 0.6, h * 0.25);
    // 광대 아래 패인 음영
    for (const sx of [-1, 1]) {
      const hx = cx + sx * h * 0.17, hy = top + h * 0.66;
      const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, h * 0.12);
      hg.addColorStop(0, 'rgba(0,0,0,.5)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = hg; ctx.fillRect(hx - h * 0.12, hy - h * 0.12, h * 0.24, h * 0.24);
    }
    // 입: 넓게 다문 이빨 줄
    ctx.strokeStyle = 'rgba(120,80,60,.55)'; ctx.lineWidth = Math.max(1, h * 0.008);
    ctx.beginPath(); ctx.moveTo(cx - h * 0.17, top + h * 0.78); ctx.quadraticCurveTo(cx, top + h * 0.81, cx + h * 0.17, top + h * 0.78); ctx.stroke();
    ctx.lineWidth = Math.max(0.6, h * 0.004);
    for (let i = -6; i <= 6; i++) { const tx = cx + i * h * 0.026; const ty = top + h * (0.785 + 0.02 * (1 - Math.abs(i) / 6)); ctx.beginPath(); ctx.moveTo(tx, ty - h * 0.022); ctx.lineTo(tx, ty + h * 0.022); ctx.stroke(); }
    // 골격 음영 (볼·쇄골)
    ctx.globalAlpha = alpha * 0.35;
    ctx.strokeStyle = '#3a2a22'; ctx.lineWidth = Math.max(1, h * 0.012);
    ctx.beginPath(); ctx.moveTo(cx - h * 0.2, top + h * 0.6); ctx.quadraticCurveTo(cx - h * 0.12, top + h * 0.74, cx - h * 0.04, top + h * 0.8);
    ctx.moveTo(cx + h * 0.2, top + h * 0.6); ctx.quadraticCurveTo(cx + h * 0.12, top + h * 0.74, cx + h * 0.04, top + h * 0.8);
    ctx.moveTo(cx - h * 0.9, top + h * 1.7); ctx.quadraticCurveTo(cx - h * 0.4, top + h * 1.62, cx - h * 0.1, top + h * 1.75);
    ctx.moveTo(cx + h * 0.9, top + h * 1.7); ctx.quadraticCurveTo(cx + h * 0.4, top + h * 1.62, cx + h * 0.1, top + h * 1.75);
    ctx.stroke();
    ctx.globalAlpha = alpha;
    // 눈
    if (eyesOn > 0) {
      const flick = 0.85 + Math.sin(t * 37) * 0.05 + Math.sin(t * 11) * 0.1;
      const e = eyesOn * flick;
      ctx.globalCompositeOperation = 'lighter';
      for (const sx of [-1, 1]) {
        const ex = cx + sx * h * 0.125, ey = top + h * 0.46;
        const gg = ctx.createRadialGradient(ex, ey, 0, ex, ey, h * 0.3);
        gg.addColorStop(0, `rgba(255,236,190,${0.95 * e})`); gg.addColorStop(0.08, `rgba(255,180,80,${0.7 * e})`);
        gg.addColorStop(0.35, `rgba(200,100,40,${0.18 * e})`); gg.addColorStop(1, 'rgba(200,100,40,0)');
        ctx.fillStyle = gg; ctx.fillRect(ex - h * 0.3, ey - h * 0.3, h * 0.6, h * 0.6);
        ctx.fillStyle = `rgba(255,248,225,${e})`;
        ctx.beginPath(); ctx.ellipse(ex, ey, h * 0.05, h * 0.016, sx * -0.12, 0, 7); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  function drawFlag(ctx, x, y, s, t, alpha = 1) {
    // 깃대
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.fillStyle = '#120f0d'; ctx.fillRect(x - 1.5 * s, y, 3 * s, 120 * s);
    ctx.fillStyle = 'rgba(232,150,70,.7)'; ctx.fillRect(x - 1.5 * s, y, 1 * s, 120 * s);
    // 천: 세로 스트립 파동
    const fw = 80 * s, fh = 55 * s, n = 20;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      const wave = Math.sin(t * 5.2 - k * 5) * 6 * s * k + Math.sin(t * 2.3 - k * 3) * 3 * s * k;
      const shade = Math.cos(t * 5.2 - k * 5) * 0.25 * k;
      ctx.drawImage(flagTex, (k * 160), 0, 160 / n + 0.5, 110, x + k * fw, y + 2 * s + wave, fw / n + 0.6, fh);
      if (shade !== 0) { ctx.fillStyle = shade > 0 ? `rgba(255,200,140,${shade * 0.5})` : `rgba(0,0,0,${-shade})`; ctx.fillRect(x + k * fw, y + 2 * s + wave, fw / n + 0.6, fh); }
    }
    ctx.restore();
  }

  function spawnDust(n, power = 1) {
    for (let i = 0; i < n; i++) {
      const big = Math.random() < 0.25;
      dust.spawn({ x: Math.random() * W, y: -10 - Math.random() * H * 0.3, vx: (Math.random() - 0.5) * 20, vy: 20 + Math.random() * 60 * power, g: 60, drag: 0.6, life: 0, max: 2 + Math.random() * 2, r: big ? 1.6 + Math.random() * 1.8 : 0.6 + Math.random(), c: big ? 1 : 0 });
    }
  }
  function spawnSteam(x, y, spread) {
    steam.spawn({ x: x + (Math.random() - 0.5) * spread, y, vx: (Math.random() - 0.5) * 10, vy: -14 - Math.random() * 14, drag: 0.2, max: 3 + Math.random() * 2, r: spread * (0.2 + Math.random() * 0.3) });
  }

  function drawParticles(ctx) {
    for (const p of dust.items) {
      if (!p.on) continue;
      const a = 1 - p.life / p.max;
      ctx.fillStyle = p.c ? `rgba(60,48,40,${a})` : `rgba(230,190,140,${0.7 * a})`;
      ctx.fillRect(p.x, p.y, p.r, p.r);
    }
  }
  function drawSteam(ctx) {
    for (const p of steam.items) {
      if (!p.on) continue;
      const k = p.life / p.max, a = Math.sin(k * Math.PI) * 0.22, rr = p.r * (1 + k * 1.6);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr);
      g.addColorStop(0, `rgba(220,200,180,${a})`); g.addColorStop(1, 'rgba(220,200,180,0)');
      ctx.fillStyle = g; ctx.fillRect(p.x - rr, p.y - rr, rr * 2, rr * 2);
    }
  }

  function vignette(ctx, strength = 0.75) {
    const g = ctx.createRadialGradient(W / 2, H * 0.48, H * 0.25, W / 2, H * 0.5, H * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${strength})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  // ── 씬
  function drawIntro(ctx, t, dt) {
    const wallTop = H * 0.56;
    // 카메라: 천천히 푸시 → 틸트업
    const tilt = ease(seg(t, 8.6, 11.2));
    cam.zoom = 1 + t * 0.006 + tilt * 0.08;
    cam.y = -tilt * H * 0.2;
    cam.x = Math.sin(t * 0.3) * 4;

    ctx.save(); cam.apply(ctx, W, H, 0.15); sky(ctx, wallTop - 8); rays(ctx, W / 2, wallTop - 8, t, 1 - tilt * 0.6); ctx.restore();
    // 원경 산 능선
    ctx.save(); cam.apply(ctx, W, H, 0.3);
    ctx.fillStyle = '#4a2a1e'; ctx.beginPath(); ctx.moveTo(-W, wallTop);
    for (let x = -W; x <= W * 2; x += 30) ctx.lineTo(x, wallTop - 24 - Math.sin(x * 0.013) * 14 - Math.sin(x * 0.041) * 6);
    ctx.lineTo(W * 2, wallTop + H * 0.5); ctx.lineTo(-W, wallTop + H * 0.5); ctx.fill();
    ctx.restore();

    // 거인 (영상 모드에서는 실제 영상이 그 역할)
    const near = videoMode() ? 0 : ease(seg(t, 8.3, 11.0));
    ctx.save(); cam.apply(ctx, W, H, near > 0 ? 0.6 : 0.38);
    if (t < 8.4 && !videoMode()) {
      const n = Math.min(thudN, 3);
      const sCur = lerpScale([0.9, 1, 1.35, 1.8][n]);
      const h = H * 0.07 * sCur;
      const a = lerpAlpha([0.1, 0.3, 0.45, 0.62][n]);
      drawTitan(ctx, W * 0.52, wallTop - h * 1.8 - Math.sin(t * 1.7) * 2, h, { alpha: a, rim: 0.3 + n * 0.2, eyesOn: 0, t });
    }
    if (near > 0) {
      const h = W * 0.42;
      const top = lerp(wallTop + h * 0.2, wallTop - h * 0.95, near);
      drawTitan(ctx, W * 0.5, top, h, { alpha: clamp(near * 3), rim: 1, eyesOn: eyes, t });
      if (Math.random() < 0.5) { spawnSteam(W * 0.5 - h * 1.1, top + h * 1.7, h * 0.5); spawnSteam(W * 0.5 + h * 1.1, top + h * 1.7, h * 0.5); }
    }
    drawSteam(ctx);
    ctx.restore();

    // 안개 (7.9~8.6 짙어지며 원근 교체를 가림)
    const swell = Math.sin(clamp((t - 7.6) / 1.4) * Math.PI);
    ctx.save(); cam.apply(ctx, W, H, 0.5);
    fogBand(ctx, wallTop - 10, H * 0.28, t, 0.55 + swell * 0.6, 10);
    ctx.restore();

    // 성벽
    ctx.save(); cam.apply(ctx, W, H, 0.65);
    ctx.drawImage(wallTex, -W * 0.3, wallTop, W * 1.6, H * 0.6);
    drawFlag(ctx, W * 0.16, wallTop - 118, 1, t);
    // 성벽 위 실루엣 보초들 (작게)
    ctx.fillStyle = '#0d0b0a';
    for (const x of [W * 0.62, W * 0.7, W * 0.86]) { ctx.fillRect(x, wallTop - 11, 3, 11); ctx.beginPath(); ctx.arc(x + 1.5, wallTop - 13, 2, 0, 7); ctx.fill(); }
    ctx.restore();

    // 근경 지붕
    ctx.save(); cam.apply(ctx, W, H, 1);
    ctx.drawImage(roofsTex, -W * 0.2, H * 0.83, W * 1.4, H * 0.22);
    ctx.restore();

    dust.update(dt); steam.update(dt);
    drawParticles(ctx);
    fogBand(ctx, H * 0.1, H * 0.4, t, 0.12, 4);
    vignette(ctx, 0.7 + tilt * 0.15);
    // 암전
    const black = seg(t, 11.3, 11.6);
    if (black > 0) { ctx.fillStyle = `rgba(0,0,0,${black})`; ctx.fillRect(0, 0, W, H); }
  }

  const videoMode = () => document.body.classList.contains('has-video');
  let scaleNow = 0.9, alphaNow = 0.1, thudN = 0;
  function lerpScale(target) { scaleNow += (target - scaleNow) * 0.12; return scaleNow; }
  function lerpAlpha(target) { alphaNow += (target - alphaNow) * 0.1; return alphaNow; }

  // 선택/전송 공통 배경 (지붕 위 시점)
  function drawRooftop(ctx, t, dt, opt = {}) {
    const horizon = H * 0.37;
    ctx.save(); cam.apply(ctx, W, H, 0.12); sky(ctx, horizon); rays(ctx, W / 2, horizon, t, 0.8); ctx.restore();
    // 원경 성벽 + 거인
    ctx.save(); cam.apply(ctx, W, H, 0.3);
    const h = H * 0.085;
    if (!videoMode()) drawTitan(ctx, W * 0.5, horizon - h * 2.05 + Math.sin(t * 0.8) * 1.5, h, { alpha: 1, rim: 1, eyesOn: 1, t });
    if (Math.random() < 0.3) spawnSteam(W * 0.5 + (Math.random() < 0.5 ? -1 : 1) * h * 1.1, horizon - h * 0.2, h * 0.5);
    drawSteam(ctx);
    ctx.drawImage(wallTex, -W * 0.2, horizon - 2, W * 1.4, H * 0.2);
    ctx.restore();
    ctx.save(); cam.apply(ctx, W, H, 0.4); fogBand(ctx, horizon + H * 0.08, H * 0.16, t, 0.75, 7); ctx.restore();
    // 중경 도시 (+ 고스트 모션블러)
    const ghost = opt.ghost || 0;
    ctx.save(); cam.apply(ctx, W, H, 0.7);
    if (ghost > 0.05) {
      ctx.globalAlpha = 0.33;
      for (let i = 1; i <= 3; i++) { ctx.drawImage(cityTex, opt.gx * i * ghost, opt.gy * i * ghost, W, H); }
      ctx.globalAlpha = 1;
    } else ctx.drawImage(cityTex, 0, 0, W, H);
    // 앵커 탑 + 깃발
    for (const side of ['left', 'right']) {
      const a = towerTop(side);
      drawTower(ctx, side);
      const dim = state.side && state.side !== side ? 0.45 : 1;
      drawFlag(ctx, a.x, a.y - 52, 0.45, t + (side === 'left' ? 0 : 1.7), dim);
    }
    ctx.restore();
    // 근경 지붕
    ctx.save(); cam.apply(ctx, W, H, 1);
    ctx.drawImage(roofFgTex, -W * 0.1, H * 0.8, W * 1.2, H * 0.24);
    ctx.restore();
    dust.update(dt); steam.update(dt);
    drawParticles(ctx);
  }

  function camPoint(x, y, p) {
    const z = 1 + (cam.zoom - 1) * p + cam.punch * p, r = cam.roll * p + cam.sr;
    const dx = (x - W / 2 - cam.x * p) * z, dy = (y - H / 2 - cam.y * p) * z;
    return { x: W / 2 + cam.sx * p + dx * Math.cos(r) - dy * Math.sin(r), y: H / 2 + cam.sy * p + dx * Math.sin(r) + dy * Math.cos(r) };
  }

  function towerTop(side) { return { x: side === 'left' ? W * 0.17 : W * 0.83, y: H * 0.33 }; }

  function speedLines(ctx, x, y, a) {
    if (a <= 0) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,230,200,${0.35 * a})`;
    for (let i = 0; i < 46; i++) {
      const ang = (i / 46) * Math.PI * 2 + Math.random() * 0.1;
      const r0 = H * (0.18 + Math.random() * 0.25), r1 = r0 + H * (0.2 + Math.random() * 0.5);
      ctx.lineWidth = 0.6 + Math.random() * 1.6;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0); ctx.lineTo(x + Math.cos(ang) * r1, y + Math.sin(ang) * r1); ctx.stroke();
    }
    ctx.restore();
  }

  function drawTransit(ctx, t, dt) {
    const s = state.side === 'left' ? -1 : 1;
    const a = towerTop(state.side || 'left');
    const swing = ease(seg(t, 0.3, 1.75));
    const landed = t >= 1.75;
    if (!landed) {
      // 앵커를 향해 호를 그리며 끌려감
      cam.x = (a.x - W / 2) * swing * 0.75;
      cam.y = (a.y - H / 2) * swing * 0.55 + Math.sin(swing * Math.PI) * H * 0.08;
      cam.zoom = 1 + swing * 1.2;
      cam.roll = -s * Math.sin(swing * Math.PI) * 0.16;
    } else {
      // 착지: 탑 옆 지붕, 약간 줌된 안정 프레임
      const k = easeOut(seg(t, 1.75, 2.3));
      cam.x = (a.x - W / 2) * lerp(0.62, 0.55, k);
      cam.y = (a.y - H / 2) * 0.35;
      cam.zoom = lerp(1.9, 1.55, k);
      cam.roll = 0;
    }
    const vel = Math.sin(swing * Math.PI);
    drawRooftop(ctx, t, dt, { ghost: landed ? 0 : vel, gx: -s * 9, gy: 4 });
    // 와이어 2줄: 발사(0~0.28s) → 장력 유지 → 착지 직전 회수
    if (t < 1.7) {
      const ap = camPoint(a.x, a.y + H * 0.03, 0.7);
      const shoot = easeOut(seg(t, 0, 0.28));
      const fade = 1 - seg(t, 1.45, 1.7);
      ctx.save(); ctx.globalAlpha = fade;
      for (const o of [-1, 1]) {
        const sx = W / 2 + o * 18, sy = H * 1.02;
        const ex = lerp(sx, ap.x + o * 5, shoot), ey = lerp(sy, ap.y, shoot);
        const sag = (1 - shoot) * 0 + Math.sin(t * 30) * (t < 0.35 ? 3 : 0.6);
        ctx.strokeStyle = 'rgba(20,18,16,.9)'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo((sx + ex) / 2 + sag, (sy + ey) / 2 + sag, ex, ey); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,215,160,.85)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo((sx + ex) / 2 + sag, (sy + ey) / 2 + sag, ex, ey); ctx.stroke();
        if (shoot >= 1 && t < 0.5) { // 앵커 스파크
          ctx.globalCompositeOperation = 'lighter';
          const gg = ctx.createRadialGradient(ex, ey, 0, ex, ey, 18); gg.addColorStop(0, 'rgba(255,240,210,.9)'); gg.addColorStop(1, 'rgba(255,200,120,0)');
          ctx.fillStyle = gg; ctx.fillRect(ex - 18, ey - 18, 36, 36); ctx.globalCompositeOperation = 'source-over';
        }
      }
      ctx.restore();
    }
    speedLines(ctx, W / 2, H / 2, landed ? 0 : vel);
    // 착지 링
    if (ring) {
      ring.t += dt;
      const k = ring.t / 0.9;
      if (k < 1) {
        ctx.save(); ctx.strokeStyle = `rgba(230,190,140,${0.6 * (1 - k)})`; ctx.lineWidth = 6 * (1 - k) + 1;
        ctx.beginPath(); ctx.ellipse(W / 2, H * 0.88, W * 0.1 + k * W * 0.7, H * 0.02 + k * H * 0.06, 0, 0, 7); ctx.stroke(); ctx.restore();
      } else ring = null;
    }
    vignette(ctx, 0.8);
  }

  function drawResult(ctx, t, dt) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1d130d'); g.addColorStop(0.55, '#3b2416'); g.addColorStop(1, '#140d09');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 테이블 위 따뜻한 빛 웅덩이
    const pg = ctx.createRadialGradient(W / 2, H * 0.62, 0, W / 2, H * 0.62, W * 0.9);
    pg.addColorStop(0, 'rgba(255,207,138,.32)'); pg.addColorStop(1, 'rgba(255,207,138,0)');
    ctx.fillStyle = pg; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const b of bokeh) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y < -60) b.y = H + 60; if (b.x < -60) b.x = W + 60; if (b.x > W + 60) b.x = -60;
      const a = b.a * (0.75 + 0.25 * Math.sin(t * 1.3 + b.hue * 9));
      const col = b.hue < 0.6 ? '255,207,138' : b.hue < 0.85 ? '255,160,90' : '255,235,200';
      const gg = ctx.createRadialGradient(b.x, b.y, b.rr * 0.6, b.x, b.y, b.rr);
      gg.addColorStop(0, `rgba(${col},${a})`); gg.addColorStop(0.9, `rgba(${col},${a * 0.8})`); gg.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(b.x, b.y, b.rr, 0, 7); ctx.fill();
    }
    // 전구 줄
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(30,20,14,.9)'; ctx.lineWidth = 1.2;
    const y0 = H * 0.1;
    ctx.beginPath(); ctx.moveTo(-10, y0 - 20); ctx.quadraticCurveTo(W / 2, y0 + 50, W + 10, y0 - 20); ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 1; i < 10; i++) {
      const k = i / 10, x = lerp(-10, W + 10, k);
      const y = (1 - k) * (1 - k) * (y0 - 20) + 2 * (1 - k) * k * (y0 + 50) + k * k * (y0 - 20) + 8;
      const fl = 0.85 + 0.15 * Math.sin(t * 2 + i * 1.7);
      const gg = ctx.createRadialGradient(x, y, 0, x, y, 34);
      gg.addColorStop(0, `rgba(255,230,180,${0.9 * fl})`); gg.addColorStop(0.15, `rgba(255,207,138,${0.5 * fl})`); gg.addColorStop(1, 'rgba(255,207,138,0)');
      ctx.fillStyle = gg; ctx.fillRect(x - 34, y - 34, 68, 68);
    }
    ctx.restore();
    // 등장 시 크로스 페이드
    const fade = 1 - seg(t, 0, 0.6);
    if (fade > 0) { ctx.fillStyle = `rgba(255,220,170,${fade * 0.9})`; ctx.fillRect(0, 0, W, H); }
    vignette(ctx, 0.55);
  }

  function drawDecline(ctx, t, dt) {
    cam.zoom = 1; cam.x = 0; cam.y = 0; cam.roll = 0;
    const wallTop = H * 0.56;
    ctx.save(); sky(ctx, wallTop, 0.6); ctx.restore();
    fogBand(ctx, wallTop - 10, H * 0.28, t, 0.7, 4);
    ctx.drawImage(wallTex, -W * 0.3, wallTop, W * 1.6, H * 0.6);
    drawFlag(ctx, W * 0.16, wallTop - 118, 1, t * 0.5);
    ctx.fillStyle = 'rgba(14,16,20,.55)'; ctx.fillRect(0, 0, W, H);
    vignette(ctx, 0.75);
  }

  function drawTap(ctx, t) {
    ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalAlpha = 0.18 + Math.sin(t * 1.4) * 0.03;
    ctx.drawImage(wallTex, -W * 0.3, H * 0.56, W * 1.6, H * 0.6);
    ctx.restore();
    const g = ctx.createRadialGradient(W / 2, H * 0.56, 0, W / 2, H * 0.56, W * 0.8);
    g.addColorStop(0, 'rgba(200,121,43,.10)'); g.addColorStop(1, 'rgba(200,121,43,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  return {
    shake: () => ({ x: cam.sx * 0.6, y: cam.sy * 0.6 }),
    resize,
    enter(scene) {
      if (scene === 'intro') { titanStep = 0; thudN = 0; eyes = 0; scaleNow = 0.9; alphaNow = 0.1; dust.clear(); steam.clear(); cam.roll = 0; }
      if (scene === 'choice') { cam.x = 0; cam.y = 0; cam.zoom = 1; cam.roll = 0; dust.clear(); }
      if (scene === 'transit') { /* keep */ }
    },
    thud(power, step) { titanStep = step; thudN++; cam.shake(0.35 + power * 0.45); spawnDust(40 + power * 50, power); },
    eyesOn() {
      const t0 = performance.now();
      const id = setInterval(() => { const k = (performance.now() - t0) / 700; eyes = k < 0.25 ? (Math.random() < 0.5 ? 1 : 0.2) : clamp(k); if (k >= 1) clearInterval(id); }, 30);
    },
    land() { cam.shake(0.55); cam.kick(1.4); ring = { t: 0 }; spawnDust(30, 0.5); },
    anchor(side) { const a = towerTop(side); return { x: side === 'left' ? W * 0.27 : W * 0.73, y: H * 0.575 }; },
    towerTop,
    draw(ctx, S, dt, v) {
      cam.update(dt, performance.now() / 1000, v.reduced);
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      if (S.scene === 'tap') drawTap(ctx, performance.now() / 1000);
      else if (S.scene === 'intro') drawIntro(ctx, S.t, dt);
      else if (S.scene === 'choice') { drawRooftop(ctx, S.t, dt); vignette(ctx, 0.72); }
      else if (S.scene === 'transit') drawTransit(ctx, S.t, dt);
      else if (S.scene === 'result') drawResult(ctx, S.t, dt);
      else if (S.scene === 'decline') drawDecline(ctx, S.t, dt);
    },
  };
}
