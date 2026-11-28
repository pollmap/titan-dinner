// 가로 스와이프(≥40px) + 탭. Pointer Events, cancel 처리.
export function onSwipe(el, cb) {
  let sx = 0, sy = 0, id = null, active = false;
  const down = (e) => { if (id !== null) return; id = e.pointerId; sx = e.clientX; sy = e.clientY; active = true; };
  const up = (e) => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    id = null;
    if (!active) return; active = false;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.2) cb(dx < 0 ? 'left' : 'right');
  };
  const cancel = () => { id = null; active = false; };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('touchcancel', cancel);
  return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', cancel); };
}
