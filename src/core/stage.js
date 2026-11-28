// 캔버스 크기·DPR·프레임 루프·품질 자동 조절
export function createStage(canvas, onFrame) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = { W: 390, H: 844, dpr: 1, quality: reduced ? 0 : 2, reduced };
  // quality: 2 high, 1 mid, 0 low
  let maxDpr = Math.min(2, window.devicePixelRatio || 1);
  const listeners = [];

  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    view.W = Math.max(200, r.width); view.H = Math.max(300, r.height);
    view.dpr = view.quality === 2 ? maxDpr : view.quality === 1 ? Math.min(maxDpr, 1.5) : 1;
    canvas.width = Math.round(view.W * view.dpr); canvas.height = Math.round(view.H * view.dpr);
    canvas.style.width = view.W + 'px'; canvas.style.height = view.H + 'px';
    listeners.forEach((f) => f(view));
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas.parentElement);
  window.addEventListener('orientationchange', () => setTimeout(resize, 300));

  let last = performance.now(), acc = 0, frames = 0, running = true;
  function loop(now) {
    if (!running) return;
    let dt = (now - last) / 1000; last = now;
    if (dt > 1 / 20) dt = 1 / 20; // delta-time 상한
    acc += dt; frames++;
    if (acc >= 2) {
      const fps = frames / acc; acc = 0; frames = 0;
      if (fps < 45 && view.quality > 0 && !document.hidden) { view.quality--; resize(); }
    }
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    onFrame(ctx, dt, view);
    requestAnimationFrame(loop);
  }
  resize();
  requestAnimationFrame(loop);
  return { ctx, view, onResize: (f) => { listeners.push(f); f(view); }, stop() { running = false; } };
}
