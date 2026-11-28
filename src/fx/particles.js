// 파티클 풀 (할당 없는 재사용)
export function createPool(n) {
  const P = Array.from({ length: n }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, r: 1, c: 0, g: 0, drag: 0 }));
  let cursor = 0;
  return {
    items: P,
    spawn(o) {
      for (let i = 0; i < n; i++) {
        const p = P[(cursor + i) % n];
        if (!p.on) { Object.assign(p, { on: true, life: 0, g: 0, drag: 0, c: 0 }, o); cursor = (cursor + i + 1) % n; return p; }
      }
      const p = P[cursor]; Object.assign(p, { on: true, life: 0, g: 0, drag: 0, c: 0 }, o); cursor = (cursor + 1) % n; return p;
    },
    update(dt) {
      for (const p of P) {
        if (!p.on) continue;
        p.life += dt; if (p.life >= p.max) { p.on = false; continue; }
        p.vy += p.g * dt; p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
    },
    clear() { P.forEach((p) => (p.on = false)); },
  };
}

// 값 노이즈 텍스처 (안개·증기용, 한 번만 굽는다)
export function bakeFog(size = 256, color = '200,200,205') {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * size, y = Math.random() * size, r = size * (0.08 + Math.random() * 0.22);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.05 + Math.random() * 0.1;
    gr.addColorStop(0, `rgba(${color},${a})`); gr.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = gr;
    // 타일링: 경계 복제
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) { g.save(); g.translate(dx, dy); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore(); }
  }
  // 세로 가장자리 페이드 (띠로 그릴 때 경계가 안 보이게)
  g.globalCompositeOperation = 'destination-in';
  const m = g.createLinearGradient(0, 0, 0, size);
  m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.3, 'rgba(0,0,0,1)'); m.addColorStop(0.7, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m; g.fillRect(0, 0, size, size);
  return c;
}
