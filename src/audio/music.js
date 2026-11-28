// YouTube ↔ synth 통합 음악 컨트롤러. 모든 시각은 "곡 좌표(초)"로 다룬다.
import { createYouTube } from './youtube.js';
import { createSynth, musicGain } from './engine.js';

const P = new URLSearchParams(location.search);

export function createMusic(themeId, cfg) {
  const wantYT = cfg.BGM_MODE === 'youtube' && P.get('bgm') !== 'synth';
  const yt = wantYT ? createYouTube('yt', cfg.YOUTUBE_VIDEO_ID, cfg.BGM_START_SEC) : null;
  let mode = yt ? 'youtube' : 'synth';
  // 별도 '화면용' 공식 영상 (음소거, 음악과 독립). 음악이 synth로 떨어져도 영상은 계속 보인다.
  const vis = cfg.VISUAL_VIDEO_ID && P.get('novideo') == null ? createYouTube('yt-vis', cfg.VISUAL_VIDEO_ID, cfg.VISUAL_START, { muted: true }) : null;
  let visPlayed = false;
  if (vis) vis.onState((s) => { if (s === 1 && !visPlayed) { visPlayed = true; emit({ type: 'visual' }); } });
  let synth = null;
  let started = false;
  let everPlayed = false;
  let anchorSong = cfg.BGM_START_SEC;
  let anchorPerf = 0;
  let frozen = true;
  let synthBase = cfg.BGM_START_SEC;
  let lastAdvance = 0;
  let lastSong = -1;
  let vol = 100;
  let volTimer = null;
  let isMutedFlag = false;
  const listeners = [];

  function emit(e) { listeners.forEach((f) => f(e)); }

  function fallback(reason) {
    if (mode === 'synth' && synth) return;
    const t = songTime();
    mode = 'synth';
    if (yt) yt.pause();
    synth = createSynth(themeId);
    synth.start();
    synthBase = t;
    emit({ type: 'fallback', reason });
  }

  if (yt) {
    yt.onState((s) => {
      if (s === 1) { // PLAYING
        if (!everPlayed && mode === 'youtube' && !vis) emit({ type: 'visual' });
        everPlayed = true; frozen = false;
        anchorSong = yt.time(); anchorPerf = performance.now();
      } else if (s === 2 || s === 3 || s === 0) { // PAUSED/BUFFERING/ENDED
        anchorSong = yt.time(); frozen = true;
        if (s === 0 && mode === 'youtube') fallback('ended');
      } else if (s === -99 && started) fallback('error');
    });
  }

  function songTime() {
    if (mode === 'synth') return synth ? synthBase + synth.time() : synthBase;
    if (frozen) return anchorSong;
    const est = anchorSong + (performance.now() - anchorPerf) / 1000;
    const real = yt.time();
    if (Math.abs(real - est) > 0.25) { anchorSong = real; anchorPerf = performance.now(); return real; }
    return est;
  }

  function rampVol(target, ms = 160) {
    if (!yt) return;
    clearInterval(volTimer);
    const from = vol, t0 = performance.now();
    volTimer = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      vol = from + (target - from) * k; yt.volume(vol);
      if (k >= 1) clearInterval(volTimer);
    }, 30);
  }

  function seekSmooth(to) {
    if (mode === 'synth') { if (synth) synthBase = to - synth.time(); return; }
    rampVol(0, 120);
    setTimeout(() => {
      yt.seek(to); anchorSong = to; anchorPerf = performance.now();
      rampVol(100, 220);
    }, 130);
  }

  return {
    get mode() { return mode; },
    get synthOrigin() { return synthBase; },
    on(f) { listeners.push(f); },
    // 탭 핸들러 안에서 동기 호출
    start() {
      started = true;
      lastAdvance = performance.now();
      if (vis && vis.ready) vis.play(cfg.VISUAL_START);
      if (yt && yt.ready && yt.play(cfg.BGM_START_SEC)) {
        if (isMutedFlag) yt.mute(true);
        setTimeout(() => { if (!everPlayed) fallback('timeout'); }, +(P.get('ytwait') || 4000));
      } else fallback(yt ? 'not-ready' : 'synth-mode');
    },
    time: songTime,
    // 매 프레임: 정지 감지
    tick() {
      // 화면용 영상이 음악과 같은 곡이면 음악 시계에 맞춰 따라간다
      if (cfg.VISUAL_SYNC && vis && visPlayed && started && mode === 'youtube' && !frozen) {
        const now = performance.now();
        if (!this._lastSync || now - this._lastSync > 700) {
          this._lastSync = now;
          const a = songTime(), v = vis.time();
          if (Math.abs(a - v) > 0.35) vis.seek(a + 0.15);
        }
      }
      if (!started || mode !== 'youtube') return;
      const t = songTime();
      if (t !== lastSong) { lastSong = t; lastAdvance = performance.now(); }
      else if (everPlayed && !document.hidden && performance.now() - lastAdvance > 3500) fallback('stall');
    },
    hold(a, b) { // 대기 구간 반복
      if (vis && visPlayed && cfg.VISUAL_LOOP && !cfg.VISUAL_SYNC && vis.time() > cfg.VISUAL_LOOP[1]) vis.seek(cfg.VISUAL_LOOP[0]);
      if (vis && visPlayed && cfg.VISUAL_SYNC && mode === 'synth' && vis.time() > b) vis.seek(a);
      if (mode === 'synth') { synth && synth.setSection('tense'); return; }
      if (songTime() > b) seekSmooth(a);
    },
    section(s) { if (synth) synth.setSection(s); },
    drop(at) {
      if (vis && visPlayed) vis.seek(cfg.VISUAL_DROP != null ? cfg.VISUAL_DROP : at);
      if (mode === 'synth') { synth && synth.setSection('drop'); musicGain(1); return; }
      clearInterval(volTimer); vol = 100; yt.volume(100);
      yt.seek(at); anchorSong = at; anchorPerf = performance.now();
    },
    silence(ms) {
      if (mode === 'synth') { musicGain(0, 0.02); setTimeout(() => musicGain(1, 0.05), ms); return; }
      rampVol(0, 60); setTimeout(() => rampVol(100, 120), ms);
    },
    calm() { if (mode === 'synth') synth && synth.setSection('calm'); else rampVol(70, 1200); },
    restart() { if (vis && visPlayed) vis.seek(cfg.VISUAL_START); this.drop(cfg.BGM_START_SEC); if (vis && visPlayed) vis.seek(cfg.VISUAL_START); if (synth) { synthBase = cfg.BGM_START_SEC - synth.time(); synth.setSection('intro'); } },
    setMuted(m) { isMutedFlag = m; if (yt) yt.mute(m); },
    get visualOnly() { return !!vis && mode === 'synth'; },
    pauseForHidden(h) {
      if (vis && started) try { h ? vis.pause() : vis.play(); } catch {}
      if (mode !== 'youtube' || !started) return;
      try { h ? yt.pause() : yt.play(); } catch {}
    },
  };
}
