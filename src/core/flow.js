// 공유 씬 플로우: tap → intro → choice → transit → result | decline
import gsap from 'gsap';
import { STRINGS, DATES, DOW_FULL, IG_HANDLE } from '../config.js';
import { unlockAudio, setMuted, sfx } from '../audio/engine.js';
import { createMusic } from '../audio/music.js';
import { createStage } from './stage.js';
import { onSwipe } from './input.js';
import { sendChoice } from './notify.js';
import { runCalibrate } from './calibrate.js';
import { params, UA, applyUAClasses, dateAvailable, externalOpenUrl, igUrl } from './env.js';

const $ = (s, r = document) => r.querySelector(s);
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function runApp(theme) {
  applyUAClasses();
  const cfg = theme.cfg;
  if (params.has('calibrate')) return runCalibrate(theme.id, cfg);
  const S = theme.strings;
  const stageEl = $('#stage');
  const ui = $('#ui');
  const music = createMusic(theme.id, cfg);
  // 공식 영상을 배경 밴드로 노출 (재생이 확인된 경우에만)
  const ytWrap = $('.vid-band');
  stageEl.addEventListener('scroll', () => { stageEl.scrollLeft = 0; stageEl.scrollTop = 0; }); // 넓은 영상 밴드 때문에 생기는 스크롤 방지
  let videoOn = false;
  music.on((e) => {
    if (e.type === 'visual' && !params.has('novideo')) { videoOn = true; document.body.classList.add('has-video'); layoutChoice(); }
    if (e.type === 'fallback') { state.fallback = e.reason; if (ytWrap && ytWrap.id === 'yt-wrap') { videoOn = false; document.body.classList.remove('has-video'); ytWrap.style.transform = ''; layoutChoice(); } }
  });
  if (params.get('video') === 'mock') { videoOn = true; document.body.classList.add('has-video'); const m = document.createElement('div'); m.className = 'vid-mock'; m.textContent = 'OFFICIAL VIDEO'; ytWrap.appendChild(m); } // 스크린샷용
  const state = { scene: 'tap', t: 0, side: null, choice: null, startedAt: 0, perfT0: performance.now(), song: 0 };
  window.__td = state; // 테스트용 관찰
  const debug = params.get('debug');
  let debugT = params.has('t') ? parseFloat(params.get('t')) : null; // 디버그: 기본은 맵의 t로 고정, &run 이면 진행
  const optEls = {};

  // ── 렌더러
  let renderer = null;
  const stage = createStage($('#cv'), (ctx, dt, view) => {
    music.tick();
    state.song = music.time();
    advance(dt);
    state.beat = beatPos();
    renderer.draw(ctx, state, dt, view);
    // 영상 밴드도 카메라 흔들림을 같이 받는다
    if (videoOn && ytWrap && renderer.shake) { const s = renderer.shake(); ytWrap.style.transform = `translate(calc(-50% + ${s.x.toFixed(1)}px), ${s.y.toFixed(1)}px)`; }
  });
  renderer = theme.createRenderer(stage.view, { music, state });
  stage.onResize((v) => { renderer.resize(v); layoutChoice(); });

  function beatPos() {
    const bpm = music.mode === 'synth' ? (theme.id === 'neon' ? 120 : 92) : cfg.BPM || 92;
    const origin = music.mode === 'synth' ? (music.synthOrigin ?? cfg.BGM_START_SEC) : cfg.BEAT0 ?? 0;
    return (state.song - origin) / (60 / bpm);
  }

  // ── 씬 전환
  let sceneT0 = performance.now();
  let introZero = 0;
  const fired = new Set();
  let booted = false;
  function go(scene) {
    if (booted) debugT = null; // 디버그 고정은 첫 씬에만
    booted = true;
    state.scene = scene; state.t = 0; sceneT0 = performance.now(); fired.clear();
    document.body.dataset.scene = scene;
    renderer.enter && renderer.enter(scene, state);
    buildUI(scene);
  }

  function advance() {
    const perfT = (performance.now() - sceneT0) / 1000;
    if (debugT != null && debug) {
      state.t = debugT;
      const cues = state.scene === 'intro' ? theme.introCues : state.scene === 'transit' ? theme.transitCues : state.scene === 'choice' ? theme.choiceCues || [] : [];
      for (const c of cues) if (!fired.has(c) && c.t <= debugT && !c.audioOnly) { fired.add(c); c.fn(api); }
      return;
    }
    if (state.scene === 'intro') {
      const songT = debug ? perfT : state.song - introZero;
      // 음악 시계를 따르되, 음악이 멈춰도 씬이 영원히 멈추지 않게 하한을 둔다
      state.t = Math.max(Math.min(songT, perfT + 1.5), perfT - 3);
      for (const c of theme.introCues) {
        if (!fired.has(c) && state.t >= c.t) { fired.add(c); c.fn(api); }
      }
      if (state.t >= theme.introLength || perfT > theme.introLength + 8) go('choice');
    } else if (state.scene === 'choice') {
      state.t = perfT + (theme.choiceTOffset || 0);
      if (!debug) music.hold(cfg.LOOP[0], cfg.LOOP[1]);
      for (const c of theme.choiceCues || []) {
        if (!fired.has(c) && state.t >= c.t) { fired.add(c); c.fn(api); }
      }
      if (perfT > 6 && !fired.has('idle')) { fired.add('idle'); ui.classList.add('idle'); }
    } else if (state.scene === 'transit') {
      state.t = perfT;
      for (const c of theme.transitCues) {
        if (!fired.has(c) && state.t >= c.t) { fired.add(c); c.fn(api); }
      }
      if (state.t >= theme.transitLength) go('result');
    } else {
      state.t = perfT;
    }
  }

  // 테마 큐에서 쓰는 API
  const api = {
    sfx, music, state, renderer, cfg,
    vibrate(ms) { if (UA.android && navigator.vibrate) try { navigator.vibrate(ms); } catch {} },
    silence(ms) { music.silence(ms); },
    flash(cls = 'flash', ms = 500) {
      const f = h('div', 'fx-' + cls); stageEl.appendChild(f);
      gsap.fromTo(f, { opacity: 1 }, { opacity: 0, duration: ms / 1000, ease: 'power2.out', onComplete: () => f.remove() });
    },
  };

  // ── 사운드 토글
  const snd = $('#snd');
  let muted = false;
  snd.addEventListener('click', (e) => {
    e.stopPropagation();
    unlockAudio();
    muted = !muted; setMuted(muted); music.setMuted(muted);
    snd.textContent = muted ? '🔇' : '🔊';
    snd.setAttribute('aria-pressed', String(muted));
  });
  document.addEventListener('visibilitychange', () => music.pauseForHidden(document.hidden));

  // ── 탭 시작
  function start() {
    unlockAudio(); // 첫 줄: AudioContext 생성 + resume + 무음 버퍼
    music.start(); // 동기 playVideo()
    introZero = theme.introZero(cfg);
    state.startedAt = performance.now(); state.musicOn = true;
    go('intro');
  }

  // ── UI

  function layoutChoice() {
    if (!optEls.left) return;
    for (const side of ['left', 'right']) {
      const a = renderer.anchor(side);
      optEls[side].style.left = a.x + 'px';
      optEls[side].style.top = a.y + 'px';
    }
  }

  function buildUI(scene) {
    ui.className = 'ui ui-' + scene;
    ui.replaceChildren();
    optEls.left = optEls.right = null;
    if (scene === 'tap') {
      const b = h('button', 'tap-btn');
      b.setAttribute('aria-label', STRINGS.tap);
      b.append(h('span', 'tap-ring'), h('span', 'tap-label', STRINGS.tap));
      ui.append(b);
      b.addEventListener('click', start, { once: true });
      return;
    }
    if (scene === 'intro') return;
    if (scene === 'choice') return buildChoice();
    if (scene === 'result') return buildResult();
    if (scene === 'decline') return buildDecline();
  }

  function sideToKey(side) { return side === 'left' ? 'd1' : 'd2'; }

  function buildChoice() {
    const wrap = h('div', 'choice');
    if (theme.hud) wrap.append(theme.hud(h));
    for (const side of ['left', 'right']) {
      const key = sideToKey(side);
      const ok = dateAvailable(key);
      const b = h('button', `opt opt-${side}${ok ? '' : ' is-off'}`);
      b.dataset.side = side;
      b.append(h('span', 'opt-label', DATES[key].label));
      if (!ok) b.disabled = true;
      b.addEventListener('click', (e) => { e.stopPropagation(); choose(side); });
      optEls[side] = b; wrap.append(b);
    }
    const hint = h('div', 'hint', STRINGS.swipe);
    const other = h('button', 'other', STRINGS.other);
    other.addEventListener('click', (e) => { e.stopPropagation(); chooseOther(); });
    wrap.append(hint, other);
    ui.append(wrap);
    layoutChoice();
    gsap.fromTo(wrap.querySelectorAll('.opt'), { opacity: 0, y: 14, scale: 0.92 }, { opacity: 1, y: 0, scale: 1, duration: 0.7, stagger: 0.12, ease: 'expo.out', delay: theme.choiceDelay || 0.15 });
    gsap.fromTo([hint, other], { opacity: 0 }, { opacity: 1, duration: 0.8, delay: (theme.choiceDelay || 0.15) + 0.5 });
  }

  let unSwipe = onSwipe(stageEl, (dir) => {
    if (state.scene !== 'choice') return;
    if (optEls[dir] && !optEls[dir].disabled) choose(dir);
  });

  let sendStatus = 'idle';
  let sendPromise = null;
  function choose(side) {
    if (state.scene !== 'choice') return;
    unlockAudio();
    state.side = side; state.choice = sideToKey(side);
    sendStatus = 'sending';
    sendPromise = sendChoice(theme.id, state.choice).then((r) => { sendStatus = r.ok ? 'sent' : 'failed'; updateStatus(); return r; });
    const chosen = optEls[side];
    chosen && chosen.classList.add('is-picked');
    const otherEl = optEls[side === 'left' ? 'right' : 'left'];
    otherEl && otherEl.classList.add('is-dropped');
    gsap.to(ui.querySelectorAll('.hint, .other, .hud'), { opacity: 0, duration: 0.25 });
    theme.onChoose && theme.onChoose(api, side);
    setTimeout(() => { if (state.scene === 'choice') go('transit'); }, theme.chooseHold || 0);
  }

  function chooseOther() {
    if (state.scene !== 'choice') return;
    unlockAudio();
    state.choice = 'other'; state.side = null;
    sendChoice(theme.id, 'other');
    music.calm();
    go('decline');
  }

  function statusText() { return sendStatus === 'sending' ? STRINGS.sending : sendStatus === 'sent' ? STRINGS.sent : sendStatus === 'failed' ? STRINGS.failed : ''; }
  function updateStatus() {
    const st = $('.status', ui); if (st) { st.textContent = statusText(); st.dataset.s = sendStatus; }
    ui.classList.toggle('send-failed', sendStatus === 'failed');
  }

  function igButton(label) {
    const a = h('a', 'btn btn-ig', label);
    a.href = igUrl(IG_HANDLE); a.target = '_blank'; a.rel = 'noopener';
    return a;
  }
  function replayButton() {
    const b = h('button', 'btn btn-ghost', STRINGS.replay);
    b.addEventListener('click', () => { music.restart(); introZero = theme.introZero(cfg); state.side = null; state.choice = null; sendStatus = 'idle'; go('intro'); });
    return b;
  }
  function externalBlock() {
    if (UA.inApp === 'none') return null;
    const d = h('details', 'ext');
    d.append(h('summary', null, STRINGS.external));
    d.append(h('p', null, STRINGS.externalHelp));
    const url = externalOpenUrl();
    if (url) { const a = h('a', 'btn btn-ghost small', STRINGS.external); a.href = url; d.append(a); }
    return d;
  }

  function buildResult() {
    music.calm();
    const key = state.choice || 'd1';
    const d = DATES[key];
    const box = h('div', 'result');
    if (S.done) box.append(h('div', 'r-head', S.done));
    const date = h('div', 'r-date');
    date.append(h('span', 'r-md', d.md), h('span', 'r-dow', DOW_FULL[d.dow]));
    box.append(date, h('p', 'r-line', S.line));
    const st = h('div', 'status'); box.append(st);
    const btns = h('div', 'btns'); btns.append(igButton(STRINGS.ig), replayButton()); box.append(btns);
    const ext = externalBlock(); if (ext) box.append(ext);
    box.append(h('div', 'credit', cfg.CREDIT));
    ui.append(box);
    updateStatus();
    gsap.fromTo(box.children, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.9, stagger: 0.12, ease: 'expo.out', delay: 0.25 });
  }

  function buildDecline() {
    const box = h('div', 'decline');
    box.append(h('p', 'd-title', S.declineTitle || STRINGS.declineTitle));
    const form = h('form', 'd-form');
    const inp = h('input', 'd-input'); inp.type = 'text'; inp.maxLength = 60; inp.placeholder = STRINGS.placeholder; inp.setAttribute('enterkeyhint', 'send');
    const send = h('button', 'btn btn-main', STRINGS.send); send.type = 'submit';
    form.append(inp, send);
    const st = h('div', 'status');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const note = inp.value.trim().slice(0, 60);
      if (!note) { inp.focus(); return; }
      send.disabled = true; st.textContent = STRINGS.sending; st.dataset.s = 'sending';
      const r = await sendChoice(theme.id, 'other', note);
      st.textContent = r.ok ? STRINGS.sent : STRINGS.failed; st.dataset.s = r.ok ? 'sent' : 'failed';
      ui.classList.toggle('send-failed', !r.ok);
      send.disabled = false;
    });
    const btns = h('div', 'btns'); btns.append(igButton(STRINGS.igTalk), replayButton());
    box.append(form, st, btns);
    const ext = externalBlock(); if (ext) box.append(ext);
    box.append(h('div', 'credit', cfg.CREDIT));
    ui.append(box);
    gsap.fromTo(box.children, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.8, stagger: 0.1, ease: 'expo.out', delay: 0.3 });
  }

  // ── 디버그 점프 ?debug=S4 (&t=초 &side=left|right)
  const MAP = theme.debugMap;
  if (debug && MAP[debug]) {
    const [scene, t, side] = MAP[debug];
    const sd = params.get('side') || side || 'left';
    if (scene === 'transit' || scene === 'result') { state.side = sd; state.choice = sideToKey(sd); sendStatus = params.get('status') || 'sent'; }
    if (scene === 'decline') state.choice = 'other';
    go(scene);
    if (t != null && debugT == null) { if (params.has('run') || params.get('pick')) sceneT0 = performance.now() - t * 1000; else debugT = t; }
    if (scene === 'choice' && params.get('pick')) setTimeout(() => choose(params.get('pick')), 300);
  } else {
    go('tap');
  }
  return { state, music };
}
