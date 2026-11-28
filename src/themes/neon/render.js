// NEON 렌더러 — 무채색 캡처룸에 색이 돌아오는 방 + 오리지널 네온 라인 피규어 2명
// (안정형: 차분히 팔을 뻗음 / 불안형: 정신없이 춤춤) — 멤버 초상·로고 미사용
import { createCamera } from '../../fx/camera.js';
import { createPool } from '../../fx/particles.js';

const COLS = ['62,240,255', '255,62,165', '138,92,255', '255,255,255'];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const TAU = Math.PI * 2;

export function createNeonRenderer(view, { state }) {
  const cam = createCamera();
  const parts = createPool(420);
  let W = view.W, H = view.H;
  let clock = 0;
  let chroma = 0; // 0 무채색 → 1 풀컬러
  let chromaTarget = 0;
  const tiles = []; // {c, i}
  const ROWS = 6, NC = 5;
  let tileCursor = 0, lastBeat = -1;
  let pointSide = null, pointK = 0;
  let sync = 0; // 드롭 후 동기화 춤
  let flashK = 0;
  let scanOn = 0;

  function resize(v) { W = v.W; H = v.H; }
  for (let i = 0; i < ROWS * NC; i++) tiles.push({ c: i % 3, i: 0, base: 0 });

  // 원근 방 기하
  const VP = () => ({ x: W / 2, y: H * 0.41 });
  const BACK = () => ({ x0: W * 0.24, x1: W * 0.76, y0: H * 0.3, y1: H * 0.53 });
  const FLOOR_Y = () => H * 0.7;

  function ceilingQuad(r, c) {
    // 화면 상단(y=0, 넓게) → 뒷벽 상단(좁게)
    const b = BACK();
    const rowY = (k) => lerp(-H * 0.02, b.y0, Math.pow(k, 0.8));
    const rowX = (k, cc) => { const xl = lerp(-W * 0.35, b.x0, Math.pow(k, 0.8)), xr = lerp(W * 1.35, b.x1, Math.pow(k, 0.8)); return lerp(xl, xr, cc / NC); };
    const k0 = r / ROWS, k1 = (r + 1) / ROWS, g = 0.06;
    return [
      [rowX(k0 + g / ROWS, c + g), rowY(k0 + g / ROWS)], [rowX(k0 + g / ROWS, c + 1 - g), rowY(k0 + g / ROWS)],
      [rowX(k1 - g / ROWS, c + 1 - g), rowY(k1 - g / ROWS)], [rowX(k1 - g / ROWS, c + g), rowY(k1 - g / ROWS)],
    ];
  }

  function room(ctx, beatPulse) {
    const b = BACK();
    // 바탕
    ctx.fillStyle = '#0a0911'; ctx.fillRect(0, 0, W, H);
    // 뒷벽
    const bw = ctx.createLinearGradient(0, b.y0, 0, b.y1);
    bw.addColorStop(0, `rgb(${lerp(36, 26, chroma) | 0},${lerp(36, 20, chroma) | 0},${lerp(40, 46, chroma) | 0})`);
    bw.addColorStop(1, `rgb(${lerp(28, 18, chroma) | 0},${lerp(28, 14, chroma) | 0},${lerp(32, 34, chroma) | 0})`);
    ctx.fillStyle = bw; ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    // 옆벽
    ctx.fillStyle = `rgba(${lerp(30, 20, chroma) | 0},${lerp(30, 16, chroma) | 0},${lerp(34, 38, chroma) | 0},1)`;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(b.x0, b.y0); ctx.lineTo(b.x0, b.y1); ctx.lineTo(0, H); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(b.x1, b.y0); ctx.lineTo(b.x1, b.y1); ctx.lineTo(W, H); ctx.fill();
    // 바닥 (광택)
    const fl = ctx.createLinearGradient(0, b.y1, 0, H);
    fl.addColorStop(0, `rgb(${lerp(40, 24, chroma) | 0},${lerp(40, 20, chroma) | 0},${lerp(46, 40, chroma) | 0})`); fl.addColorStop(1, '#07060c');
    ctx.fillStyle = fl;
    ctx.beginPath(); ctx.moveTo(b.x0, b.y1); ctx.lineTo(b.x1, b.y1); ctx.lineTo(W * 1.6, H); ctx.lineTo(-W * 0.6, H); ctx.fill();
    // 바닥 그리드
    ctx.strokeStyle = `rgba(${chroma > 0.3 ? '138,92,255' : '120,120,130'},${0.18 + chroma * 0.12})`; ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) { const k = i / 10; ctx.beginPath(); ctx.moveTo(lerp(b.x0, b.x1, k), b.y1); ctx.lineTo(lerp(-W * 0.6, W * 1.6, k), H); ctx.stroke(); }
    for (let i = 1; i < 9; i++) { const k = Math.pow(i / 9, 2.2); const y = lerp(b.y1, H, k); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    // 모서리 선
    ctx.strokeStyle = `rgba(160,160,180,${0.25})`;
    ctx.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    // 천장 타일
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < NC; c++) {
      const tl = tiles[r * NC + c];
      const q = ceilingQuad(r, c);
      const I = clamp(tl.i + tl.base);
      ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); for (let j = 1; j < 4; j++) ctx.lineTo(q[j][0], q[j][1]); ctx.closePath();
      ctx.fillStyle = `rgba(${lerp(44, 20, chroma) | 0},${lerp(44, 18, chroma) | 0},${lerp(50, 30, chroma) | 0},1)`; ctx.fill();
      if (I > 0.01) {
        const col = chroma < 0.15 ? '235,235,245' : COLS[tl.c];
        ctx.fillStyle = `rgba(${col},${I * 0.85})`; ctx.fill();
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.shadowColor = `rgba(${col},${I})`; ctx.shadowBlur = view.quality > 1 ? 18 : 0;
        ctx.strokeStyle = `rgba(${col},${I})`; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
      } else { ctx.strokeStyle = 'rgba(120,120,135,.25)'; ctx.lineWidth = 1; ctx.stroke(); }
    }
    // 천장 빛이 바닥에 번지는 반사
    if (chroma > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(W / 2, H * 0.78, 0, W / 2, H * 0.78, W * 0.8);
      g.addColorStop(0, `rgba(138,92,255,${0.16 * chroma * (0.7 + beatPulse * 0.3)})`); g.addColorStop(1, 'rgba(138,92,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, H * 0.5, W, H * 0.5); ctx.restore();
    }
  }

  function egg(ctx, pulse, power) {
    const x = W / 2, y = H * 0.585, rx = W * 0.05, ry = W * 0.066;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(x, y, 0, x, y, W * (0.22 + pulse * 0.08) * power);
    gr.addColorStop(0, `rgba(230,220,255,${0.5 * power})`); gr.addColorStop(0.3, `rgba(170,140,255,${0.22 * power})`); gr.addColorStop(1, 'rgba(138,92,255,0)');
    ctx.fillStyle = gr; ctx.fillRect(x - W * 0.4, y - W * 0.4, W * 0.8, W * 0.8);
    ctx.restore();
    const eg = ctx.createRadialGradient(x - rx * 0.3, y - ry * 0.4, 0, x, y, ry * 1.1);
    eg.addColorStop(0, `rgba(255,255,255,${0.55 + 0.45 * power})`); eg.addColorStop(0.6, `rgba(${lerp(170, 200, chroma) | 0},${lerp(170, 170, chroma) | 0},${lerp(180, 255, chroma) | 0},${0.4 + 0.5 * power})`); eg.addColorStop(1, 'rgba(120,90,220,.2)');
    ctx.fillStyle = eg; ctx.beginPath(); ctx.ellipse(x, y, rx * (1 + pulse * 0.04), ry * (1 + pulse * 0.04), 0, 0, TAU); ctx.fill();
    // 바닥 반사
    ctx.save(); ctx.globalAlpha = 0.25 * power; ctx.fillStyle = 'rgba(200,180,255,1)';
    ctx.beginPath(); ctx.ellipse(x, y + ry * 2.1, rx * 0.9, ry * 0.5, 0, 0, TAU); ctx.fill(); ctx.restore();
  }

  // ── 피규어 포즈 (각도: 아래쪽 기준, +는 화면 오른쪽으로)
  function pose(kind, beat, facing) {
    const P = { lean: 0, bob: 0, head: 0, la1: -0.18, la2: -0.1, ra1: 0.18, ra2: 0.1, ll1: -0.1, ll2: -0.04, rl1: 0.1, rl2: 0.04, flip: 1 };
    if (kind === 'face') { // 인트로: 마주 보는 포즈
      P.lean = 0.12 * facing; P.head = 0.1 * facing;
      if (facing > 0) { P.ra1 = 1.25; P.ra2 = 1.65; } else { P.la1 = -1.25; P.la2 = -1.65; }
    } else if (kind === 'calm') { // 안정형: 우아하게 천천히 팔을 뻗음
      const ph = (beat / 4) * TAU;
      const s = (1 - Math.cos(ph)) / 2;
      const arm = facing > 0 ? 'r' : 'l';
      const a1 = 0.25 + s * 2.35, a2 = a1 + 0.25 - s * 0.15;
      if (arm === 'r') { P.ra1 = a1; P.ra2 = a2; P.la1 = -0.35; P.la2 = 0.3; } else { P.la1 = -a1; P.la2 = -a2; P.ra1 = 0.35; P.ra2 = -0.3; }
      P.head = -0.12 * facing * s; P.lean = -0.05 * facing * s; P.bob = Math.sin(ph) * 0.004;
    } else if (kind === 'frantic') { // 불안형: 속사포
      const q = beat * TAU;
      const j = Math.sin(beat * 37.1) * 0.12;
      P.la1 = -1.1 - Math.sin(q) * 1.2 + j; P.la2 = P.la1 - 0.9 - Math.sin(q * 2) * 0.6;
      P.ra1 = 1.1 + Math.sin(q + Math.PI) * 1.2 - j; P.ra2 = P.ra1 + 0.9 + Math.cos(q * 2) * 0.6;
      P.bob = Math.abs(Math.sin(q)) * 0.04; P.head = Math.sin(q * 2) * 0.2; P.lean = Math.sin(q * 0.5) * 0.12;
      P.ll1 = -0.2 - Math.max(0, Math.sin(q)) * 0.7; P.ll2 = P.ll1 + Math.max(0, Math.sin(q)) * 1.2;
      P.rl1 = 0.2 + Math.max(0, -Math.sin(q)) * 0.7; P.rl2 = P.rl1 - Math.max(0, -Math.sin(q)) * 1.2;
      if (Math.floor(beat / 4) % 2 === 1 && (beat % 4) > 3.5) P.flip = Math.cos(((beat % 4) - 3.5) * 2 * TAU);
    } else if (kind === 'sync') { // 드롭: 둘이 같은 동작
      const q = beat * Math.PI;
      const up = (Math.cos(q * 2) + 1) / 2;
      P.la1 = -lerp(0.5, 2.6, up); P.la2 = P.la1 - 0.2; P.ra1 = lerp(0.5, 2.6, up); P.ra2 = P.ra1 + 0.2;
      P.bob = up * 0.05; P.head = Math.sin(q) * 0.1;
      P.ll1 = -0.25; P.rl1 = 0.25; P.ll2 = -0.1; P.rl2 = 0.1;
    }
    return P;
  }
  function blendPose(a, b, k) { const o = {}; for (const key in a) o[key] = lerp(a[key], b[key], k); return o; }

  function figure(ctx, x, base, h, P, col, power, reflect = true) {
    const hipY = base - h * 0.5 - P.bob * h, neckY = hipY - h * 0.32;
    const hip = { x: x + Math.sin(P.lean) * h * 0.02, y: hipY };
    const neck = { x: hip.x + Math.sin(P.lean) * h * 0.32, y: neckY };
    const lim = (o, a, len) => ({ x: o.x + Math.sin(a) * len * P.flip, y: o.y + Math.cos(a) * len });
    const sh = { x: neck.x, y: neck.y + h * 0.03 };
    const le = lim(sh, P.la1, h * 0.17), lh = lim(le, P.la2, h * 0.16);
    const re = lim(sh, P.ra1, h * 0.17), rh = lim(re, P.ra2, h * 0.16);
    const lk = lim(hip, P.ll1, h * 0.25), lf = lim(lk, P.ll2, h * 0.25);
    const rk = lim(hip, P.rl1, h * 0.25), rf = lim(rk, P.rl2, h * 0.25);
    const head = { x: neck.x + Math.sin(P.head) * h * 0.09, y: neck.y - h * 0.09 };
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(hip.x, hip.y); ctx.lineTo(neck.x, neck.y);
      ctx.moveTo(lh.x, lh.y); ctx.lineTo(le.x, le.y); ctx.lineTo(sh.x, sh.y); ctx.lineTo(re.x, re.y); ctx.lineTo(rh.x, rh.y);
      ctx.moveTo(lf.x, lf.y); ctx.lineTo(lk.x, lk.y); ctx.lineTo(hip.x, hip.y); ctx.lineTo(rk.x, rk.y); ctx.lineTo(rf.x, rf.y);
      ctx.moveTo(head.x + h * 0.068, head.y); ctx.arc(head.x, head.y, h * 0.068, 0, TAU);
    };
    const c = chroma < 0.2 ? '220,220,230' : col;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.globalCompositeOperation = 'lighter';
    path(); ctx.strokeStyle = `rgba(${c},${0.12 * power})`; ctx.lineWidth = h * 0.09; ctx.stroke();
    path(); ctx.strokeStyle = `rgba(${c},${0.35 * power})`; ctx.lineWidth = h * 0.035; ctx.stroke();
    path(); ctx.strokeStyle = `rgba(255,255,255,${0.9 * power})`; ctx.lineWidth = Math.max(1.4, h * 0.011); ctx.stroke();
    ctx.restore();
    if (reflect) {
      ctx.save(); ctx.translate(0, base * 2 + h * 0.02); ctx.scale(1, -1); ctx.globalAlpha = 0.18;
      figure(ctx, x, base, h, P, col, power * 0.7, false); ctx.restore();
    }
  }

  function brackets(ctx, x, y, w, h, a, col) {
    if (a <= 0) return;
    const L = Math.min(w, h) * 0.18;
    ctx.save(); ctx.strokeStyle = `rgba(${col},${a})`; ctx.lineWidth = 1.5;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const cx = x + sx * w / 2, cy = y + sy * h / 2;
      ctx.beginPath(); ctx.moveTo(cx - sx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy - sy * L); ctx.stroke();
    }
    ctx.restore();
  }

  function scanline(ctx, t, a) {
    if (a <= 0) return;
    const y = ((t * 0.45) % 1) * H;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(0, y - 40, 0, y + 2);
    g.addColorStop(0, 'rgba(62,240,255,0)'); g.addColorStop(1, `rgba(62,240,255,${0.22 * a})`);
    ctx.fillStyle = g; ctx.fillRect(0, y - 40, W, 42);
    ctx.fillStyle = `rgba(200,255,255,${0.6 * a})`; ctx.fillRect(0, y, W, 1);
    ctx.restore();
  }

  function drawParts(ctx, dt) {
    parts.update(dt);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const p of parts.items) {
      if (!p.on) continue;
      const k = 1 - p.life / p.max;
      ctx.fillStyle = `rgba(${COLS[p.c] || COLS[0]},${k})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.5 + k * 0.5), 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function beatTick(beat, intensity) {
    const b = Math.floor(beat);
    if (b !== lastBeat) {
      lastBeat = b;
      const n = intensity > 1 ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const tl = tiles[(tileCursor * 7 + i * 11) % tiles.length];
        tl.i = 1; tl.c = (tileCursor + i) % 3; tileCursor++;
      }
    }
    for (const tl of tiles) tl.i *= 0.9;
  }

  const videoMode = () => document.body.classList.contains('has-video');
  function signAnchor(side) { return { x: side === 'left' ? W * 0.27 : W * 0.73, y: videoMode() ? H * 0.775 : H * 0.135 }; }

  function draw(ctx, S, dt, v) {
    clock += dt;
    cam.update(dt, clock, v.reduced);
    const beat = S.musicOn ? S.beat : clock * 2;
    const bf = beat - Math.floor(beat);
    const pulse = Math.pow(1 - bf, 3);
    flashK = Math.max(0, flashK - dt * 2.2);
    chroma += (chromaTarget - chroma) * Math.min(1, dt * 2.2);

    // 씬별 상태
    let lp = pose('face', beat, 1), rp = pose('face', beat, -1);
    let power = 1, eggPower = 0.6, scan = 0;
    const sc = S.scene;
    if (sc === 'tap') { chromaTarget = 0; power = 0.07 + Math.sin(clock * 1.4) * 0.03; eggPower = 0.25 + Math.sin(clock * 1.4) * 0.1; for (const tl of tiles) { tl.i = 0; tl.base = 0; } }
    else if (sc === 'intro') {
      chromaTarget = seg(S.t, 0.2, 1.8);
      power = Math.min(1, 0.2 + S.t * 0.8 + (Math.random() < 0.15 ? -0.3 : 0));
      eggPower = 0.5 + S.t * 0.25;
      beatTick(beat, 1);
    } else if (sc === 'choice') {
      chromaTarget = 1; beatTick(beat, 1);
      const k = ease(seg(S.t, 0, 0.6));
      lp = blendPose(pose('face', beat, 1), pose('calm', beat, 1), k);
      rp = blendPose(pose('face', beat, -1), pose('frantic', beat, -1), k);
      if (pointSide) {
        pointK = Math.min(1, pointK + dt * 5);
        const pp = pose('calm', 0, 1);
        if (pointSide === 'left') { pp.la1 = -1.65; pp.la2 = -1.62; pp.ra1 = 0.3; pp.ra2 = 0.1; } else { pp.ra1 = 1.65; pp.ra2 = 1.62; pp.la1 = -0.3; pp.la2 = -0.1; }
        lp = blendPose(lp, pp, pointK);
      }
      scan = seg(S.t, 0.2, 0.8) * (pointSide ? 0.3 : 1); eggPower = 0.9;
    } else if (sc === 'transit') {
      chromaTarget = 1; beatTick(beat, 2);
      sync = Math.min(1, sync + dt * 3);
      lp = pose('sync', beat, 1); rp = pose('sync', beat, -1);
      eggPower = 1.3; cam.zoom = 1 + ease(seg(S.t, 0, 2.6)) * 0.12;
      for (const tl of tiles) tl.base = 0.25 + 0.25 * Math.sin(beat * Math.PI + tiles.indexOf(tl));
    } else if (sc === 'result') {
      chromaTarget = 1; beatTick(beat, 1); cam.zoom = 1;
      lp = pose('sync', beat, 1); rp = pose('sync', beat, -1); power = 0.55; eggPower = 0.8;
      for (let i = 0; i < tiles.length; i++) tiles[i].base = 0.18 + 0.18 * Math.sin(beat * Math.PI * 0.5 + i * 0.7);
    } else if (sc === 'decline') {
      chromaTarget = 0.6; cam.zoom = 1;
      lp = pose('calm', beat * 0.5, 1); rp = pose('frantic', beat * 0.25, -1); power = 0.6; eggPower = 0.5;
      for (const tl of tiles) { tl.i *= 0.95; tl.base = 0.06; }
    }

    ctx.save(); cam.apply(ctx, W, H, 1);
    room(ctx, pulse);
    egg(ctx, pulse, eggPower);
    const base = H * 0.72, fh = H * 0.2;
    const resultDim = sc === 'result' || sc === 'decline';
    figure(ctx, W * 0.29, base, fh, lp, COLS[0], power * (resultDim ? 0.7 : 1));
    figure(ctx, W * 0.71, base, fh, rp, COLS[1], power * (resultDim ? 0.7 : 1));
    if (scan > 0) {
      brackets(ctx, W * 0.29, base - fh * 0.55, fh * 0.75, fh * 1.25, scan * (0.6 + pulse * 0.4), COLS[0]);
      brackets(ctx, W * 0.71, base - fh * 0.55, fh * 0.75, fh * 1.25, scan * 0.6, COLS[1]);
    }
    ctx.restore();
    scanline(ctx, clock, scan);
    drawParts(ctx, dt);
    if (resultDim) { ctx.fillStyle = 'rgba(8,6,16,.45)'; ctx.fillRect(0, 0, W, H); }
    if (flashK > 0) { ctx.fillStyle = `rgba(255,120,200,${flashK * 0.55})`; ctx.fillRect(0, 0, W, H); }
    // 비네팅
    const vg = ctx.createRadialGradient(W / 2, H * 0.5, H * 0.25, W / 2, H * 0.5, H * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.7)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }

  return {
    shake: () => ({ x: cam.sx * 0.6, y: cam.sy * 0.6 }),
    resize,
    enter(scene) {
      if (scene === 'intro') { pointSide = null; pointK = 0; sync = 0; parts.clear(); for (const tl of tiles) { tl.i = 0; tl.base = 0; } }
      if (scene === 'choice') { pointSide = null; pointK = 0; }
    },
    anchor: signAnchor,
    point(side) { pointSide = side; },
    sparks(side) {
      const a = signAnchor(side);
      for (let i = 0; i < 40; i++) parts.spawn({ x: a.x + (Math.random() - 0.5) * W * 0.3, y: a.y + 20, vx: (Math.random() - 0.5) * 120, vy: -40 + Math.random() * 60, g: 420, max: 0.6 + Math.random() * 0.6, r: 1 + Math.random() * 1.5, c: 3 });
    },
    burst() {
      flashK = 1; cam.shake(0.45); cam.kick(1.1);
      const x = W / 2, y = H * 0.585;
      for (let i = 0; i < 260; i++) {
        const a = Math.random() * TAU, sp = 80 + Math.random() * 520;
        parts.spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 1.6, max: 1 + Math.random() * 1.6, r: 1.2 + Math.random() * 3, c: Math.random() < 0.45 ? 2 : Math.random() < 0.6 ? 0 : 1 });
      }
      for (const tl of tiles) { tl.i = 1; }
    },
    draw,
  };
}
