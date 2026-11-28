// YouTube IFrame Player — 화면 밖 숨김 플레이어. 페이지 로드 때 미리 만들어 두고,
// 탭 핸들러 안에서 동기적으로 playVideo()를 부른다.
let apiPromise = null;
function loadApi() {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    if (window.YT && window.YT.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev && prev(); resolve(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => reject(new Error('yt api load failed'));
    document.head.appendChild(s);
    setTimeout(() => reject(new Error('yt api timeout')), 8000);
  });
  return apiPromise;
}

export function createYouTube(elId, videoId, startSec, opts = {}) {
  const st = { player: null, ready: false, playing: false, failed: false, listeners: [] };
  loadApi().then((YT) => {
    st.player = new YT.Player(elId, {
      videoId,
      width: 200,
      height: 200,
      playerVars: {
        playsinline: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, modestbranding: 1,
        iv_load_policy: 3, cc_load_policy: 0, start: Math.floor(startSec), origin: location.origin, mute: opts.muted ? 1 : 0,
      },
      events: {
        onReady: () => { st.ready = true; if (opts.muted) try { st.player.mute(); } catch {} },
        onStateChange: (e) => {
          st.playing = e.data === YT.PlayerState.PLAYING;
          st.listeners.forEach((f) => f(e.data));
        },
        onError: () => { st.failed = true; st.listeners.forEach((f) => f(-99)); },
      },
    });
  }).catch(() => { st.failed = true; });

  return {
    get ready() { return st.ready && !st.failed; },
    get playing() { return st.playing; },
    get failed() { return st.failed; },
    onState(f) { st.listeners.push(f); },
    play(at) {
      const p = st.player; if (!p || !st.ready) return false;
      try {
        if (typeof at === 'number') p.seekTo(at, true);
        if (opts.muted) p.mute(); else { p.unMute(); p.setVolume(100); }
        p.playVideo();
        try { p.unloadModule('captions'); p.unloadModule('cc'); } catch {}
        return true;
      } catch { return false; }
    },
    pause() { try { st.player && st.player.pauseVideo(); } catch {} },
    seek(s) { try { st.player.seekTo(s, true); } catch {} },
    time() { try { return st.player.getCurrentTime() || 0; } catch { return 0; } },
    volume(v) { try { st.player.setVolume(Math.round(v)); } catch {} },
    mute(m) { try { m ? st.player.mute() : st.player.unMute(); } catch {} },
  };
}
