// 단일 AudioContext + 합성 효과음 + synth BGM 폴백.
let ctx = null;
let master = null;
let sfxBus = null;
let musicBus = null;
let noiseBuf = null;
let muted = false;

export function getCtx() { return ctx; }

// 반드시 사용자 제스처 핸들러의 첫 줄에서 호출.
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch { ctx = new AC(); }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.55; musicBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    const resume = () => { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
    window.addEventListener('pageshow', resume);
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  // iOS 언락: 무음 버퍼 1회 재생
  const b = ctx.createBufferSource();
  b.buffer = ctx.createBuffer(1, 1, 22050);
  b.connect(ctx.destination);
  b.start(0);
  return ctx;
}

export function setMuted(m) {
  muted = m;
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.05);
}
export function isMuted() { return muted; }

const now = () => ctx.currentTime;
function noise(dur, t = now()) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf; s.loop = true;
  s.start(t, Math.random()); s.stop(t + dur + 0.05);
  return s;
}
function env(g, t, a, peak, dec) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}
function shaper(amount = 30) {
  const ws = ctx.createWaveShaper();
  const n = 1024, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / n) * 2 - 1; c[i] = ((1 + amount) * x) / (1 + amount * Math.abs(x)); }
  ws.curve = c; return ws;
}

export const sfx = {
  // 거대한 발소리: 피치 떨어지는 사인 + 저역 노이즈 + 새츄레이션
  thud(power = 1) {
    if (!ctx) return; const t = now();
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.6);
    const g = ctx.createGain(); env(g, t, 0.005, 1.0 * power, 1.1);
    const ws = shaper(8);
    o.connect(ws).connect(g).connect(sfxBus); o.start(t); o.stop(t + 1.3);
    const n = noise(0.9, t); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
    const ng = ctx.createGain(); env(ng, t, 0.01, 0.6 * power, 0.8);
    n.connect(lp).connect(ng).connect(sfxBus);
    // 잔해 부스러기
    const n2 = noise(1.4, t + 0.15); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.7;
    const g2 = ctx.createGain(); env(g2, t + 0.15, 0.2, 0.05 * power, 1.1);
    n2.connect(bp).connect(g2).connect(sfxBus);
  },
  // 와이어 앵커: 금속성 '칭'
  ching() {
    if (!ctx) return; const t = now();
    [2630, 3970, 5210, 7020].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * (1 + Math.random() * 0.01);
      const g = ctx.createGain(); env(g, t, 0.002, 0.16 / (i + 1), 0.5 + i * 0.1);
      o.connect(g).connect(sfxBus); o.start(t); o.stop(t + 1);
    });
    const n = noise(0.08, t); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 5000;
    const g = ctx.createGain(); env(g, t, 0.001, 0.25, 0.06); n.connect(hp).connect(g).connect(sfxBus);
  },
  // 휘익: 밴드패스 스윕 노이즈
  whoosh(dur = 0.9, up = true) {
    if (!ctx) return; const t = now();
    const n = noise(dur, t); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(up ? 300 : 2400, t); bp.frequency.exponentialRampToValueAtTime(up ? 2600 : 300, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.7, t + dur * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(bp).connect(g).connect(sfxBus);
  },
  // 가스 분사
  gas() {
    if (!ctx) return; const t = now();
    const n = noise(0.5, t); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
    const g = ctx.createGain(); env(g, t, 0.01, 0.35, 0.45); n.connect(hp).connect(g).connect(sfxBus);
  },
  land() { this.thud(0.55); },
  // 네온관 점등: 틱 + 험
  tick(pitch = 1) {
    if (!ctx) return; const t = now();
    const n = noise(0.03, t); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
    const g = ctx.createGain(); env(g, t, 0.001, 0.3, 0.03); n.connect(hp).connect(g).connect(sfxBus);
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 120 * pitch;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const g2 = ctx.createGain(); env(g2, t + 0.01, 0.02, 0.05, 0.35);
    o.connect(lp).connect(g2).connect(sfxBus); o.start(t); o.stop(t + 0.5);
  },
  // 쇼트 스파크
  spark() {
    if (!ctx) return; const t0 = now();
    for (let i = 0; i < 7; i++) {
      const t = t0 + i * 0.045 + Math.random() * 0.03;
      const n = noise(0.03, t); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3000 + Math.random() * 4000;
      const g = ctx.createGain(); env(g, t, 0.001, 0.35 * Math.random() + 0.1, 0.025);
      n.connect(bp).connect(g).connect(sfxBus);
    }
  },
  // 분석 HUD 블립
  blip(f = 1320) {
    if (!ctx) return; const t = now();
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
    const g = ctx.createGain(); env(g, t, 0.002, 0.05, 0.07);
    o.connect(g).connect(sfxBus); o.start(t); o.stop(t + 0.12);
  },
  // 드롭 임팩트
  boom() {
    if (!ctx) return; const t = now();
    this.thud(0.8);
    const n = noise(1.6, t); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(8000, t); lp.frequency.exponentialRampToValueAtTime(200, t + 1.5);
    const g = ctx.createGain(); env(g, t, 0.005, 0.35, 1.5); n.connect(lp).connect(g).connect(sfxBus);
  },
};

// ───────── synth BGM (YouTube 실패 시) ─────────
// 섹션 기반 스케줄러: setSection('intro'|'tense'|'drop'|'calm')
const NOTE = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function createSynth(kind) {
  let section = 'intro';
  let timer = null;
  let nextT = 0;
  let step = 0;
  let startT = 0;
  const bpm = kind === 'neon' ? 120 : 92;
  const spb = 60 / bpm / 2; // 8분음표
  const voices = [];

  function osc(type, f, t, dur, peak, dest = musicBus, detune = 0) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.08, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  function kick(t, p = 1) {
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(kind === 'neon' ? 130 : 80, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.25);
    const g = ctx.createGain(); env(g, t, 0.003, 0.9 * p, kind === 'neon' ? 0.3 : 0.6);
    o.connect(g).connect(musicBus); o.start(t); o.stop(t + 0.8);
    if (kind === 'titan') { const n = noise(0.3, t); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400; const ng = ctx.createGain(); env(ng, t, 0.003, 0.4 * p, 0.25); n.connect(lp).connect(ng).connect(musicBus); }
  }
  function hat(t, p = 1) {
    const n = noise(0.05, t); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 8000;
    const g = ctx.createGain(); env(g, t, 0.001, 0.12 * p, 0.04); n.connect(hp).connect(g).connect(musicBus);
  }
  function pad(chord, t, dur, peak) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.connect(musicBus);
    chord.forEach((m) => { osc('sawtooth', NOTE(m), t, dur, peak, lp, -7); osc('sawtooth', NOTE(m), t, dur, peak, lp, 7); });
  }
  // 단조 진행 (오리지널): Dm – Bb – Gm – A
  const TITAN_CH = [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]];
  // NEON: F#m – D – A – E (오리지널)
  const NEON_CH = [[54, 57, 61], [50, 54, 57], [57, 61, 64], [52, 56, 59]];

  function schedule(t, s) {
    const bar = Math.floor(s / 8), inBar = s % 8;
    if (kind === 'titan') {
      const ch = TITAN_CH[bar % 4];
      if (inBar === 0) {
        osc('sawtooth', NOTE(ch[0] - 24), t, spb * 8.2, 0.22); // 드론
        pad(ch.map((m) => m + 12), t, spb * 8, section === 'drop' ? 0.06 : 0.035); // 합창 패드
      }
      if (section === 'intro' || section === 'tense') {
        if (inBar === 0 || (section === 'tense' && inBar === 4)) kick(t, 0.9);
        if (section === 'tense' && inBar === 6) kick(t, 0.5);
      }
      if (section === 'drop') {
        if (inBar % 2 === 0) kick(t, inBar === 0 ? 1 : 0.6);
        if (inBar === 0 || inBar === 3 || inBar === 6) pad(ch, t, spb * 1.4, 0.09); // 브라스 히트
      }
      if (section === 'calm' && inBar === 0) osc('triangle', NOTE(ch[2] + 12), t, spb * 6, 0.05);
    } else {
      const ch = NEON_CH[bar % 4];
      const four = section === 'drop' || section === 'tense';
      if (inBar % 2 === 0 && (four || inBar === 0)) kick(t, 1);
      if (inBar % 2 === 1 && section !== 'calm') hat(t);
      if (inBar === 0) { osc('sawtooth', NOTE(ch[0] - 12), t, spb * 7.5, 0.12); pad(ch, t, spb * 8, section === 'drop' ? 0.05 : 0.03); }
      // 아르페지오
      const arp = ch[[0, 1, 2, 1][inBar % 4]] + 12 + (section === 'drop' ? 12 : 0);
      osc('square', NOTE(arp), t, spb * 0.9, section === 'calm' ? 0.02 : 0.035);
    }
  }
  function tick() {
    while (nextT < ctx.currentTime + 0.25) { schedule(nextT, step); nextT += spb; step++; }
  }
  return {
    start() { if (!ctx) return; startT = ctx.currentTime + 0.05; nextT = startT; step = 0; tick(); timer = setInterval(tick, 60); },
    stop() { clearInterval(timer); timer = null; },
    setSection(s) { section = s; },
    time() { return ctx ? ctx.currentTime - startT : 0; },
    get running() { return !!timer; },
    voices,
  };
}

export function musicGain(v, tc = 0.08) {
  if (musicBus && ctx) musicBus.gain.setTargetAtTime(v * 0.55, ctx.currentTime, tc);
}
