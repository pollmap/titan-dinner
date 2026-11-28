// 스프링 카메라 + 감쇠 흔들림
export function createCamera() {
  const c = { x: 0, y: 0, zoom: 1, roll: 0, sx: 0, sy: 0, sr: 0, trauma: 0, punch: 0, pv: 0 };
  c.shake = (amt) => { c.trauma = Math.min(1.2, c.trauma + amt); };
  c.kick = (amt) => { c.pv += amt; };
  c.update = (dt, t, reduced) => {
    c.trauma = Math.max(0, c.trauma - dt * 1.6);
    const k = (reduced ? 0.25 : 1) * c.trauma * c.trauma;
    c.sx = k * 26 * Math.sin(t * 61.3) * Math.cos(t * 23.1);
    c.sy = k * 22 * Math.sin(t * 53.7 + 1.3);
    c.sr = k * 0.03 * Math.sin(t * 41.9 + 0.7);
    // punch: 감쇠 스프링
    const acc = -220 * c.punch - 18 * c.pv;
    c.pv += acc * dt; c.punch += c.pv * dt;
  };
  // 레이어 적용: parallax p (0=고정, 1=전경)
  c.apply = (ctx, W, H, p = 1) => {
    const z = 1 + (c.zoom - 1) * p + c.punch * p;
    ctx.translate(W / 2 + c.sx * p, H / 2 + c.sy * p);
    ctx.rotate(c.roll * p + c.sr);
    ctx.scale(z, z);
    ctx.translate(-W / 2 - c.x * p, -H / 2 - c.y * p);
  };
  return c;
}
