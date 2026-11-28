// 오리지널 문장 '식사병단': 방패 + X자로 교차한 숟가락·젓가락
export const SHIELD = 'M50 4 L92 15 L92 55 C92 84 74 104 50 116 C26 104 8 84 8 55 L8 15 Z';
export const SHIELD_IN = 'M50 12 L85 21 L85 55 C85 79 70 96 50 106 C30 96 15 79 15 55 L15 21 Z';
// 숟가락 (세로 기준, 중심 50,60) — 회전해서 사용
export const SPOON = 'M50 18 C58 18 62 26 62 34 C62 43 56 49 52 50 L52.6 100 C52.6 103 47.4 103 47.4 100 L48 50 C44 49 38 43 38 34 C38 26 42 18 50 18 Z';
// 젓가락 한 짝
export const STICK = 'M47.6 16 L49.6 16 L51.4 104 L49.4 104 Z';

export function emblemSVG({ fill = '#8a3b2a', ink = '#e9dcc4', edge = '#2b2a28', size = 100 } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120" width="${size}" height="${size * 1.2}">
  <path d="${SHIELD}" fill="${edge}"/>
  <path d="${SHIELD_IN}" fill="${fill}" stroke="${ink}" stroke-width="2.4" stroke-opacity=".85"/>
  <g fill="${ink}">
    <path d="${SPOON}" transform="rotate(-38 50 60)"/>
    <g transform="rotate(38 50 60)"><path d="${STICK}" transform="translate(-3.2 0)"/><path d="${STICK}" transform="translate(3.2 0)"/></g>
  </g>
</svg>`;
}

let cache = null;
function paths() {
  if (cache) return cache;
  cache = { shield: new Path2D(SHIELD), inner: new Path2D(SHIELD_IN), spoon: new Path2D(SPOON), stick: new Path2D(STICK) };
  return cache;
}

// 캔버스에 문장 그리기 (x,y = 중심, s = 높이 px)
export function drawEmblem(ctx, x, y, s, { fill = '#8a3b2a', ink = '#e9dcc4', edge = '#1d1c1a', alpha = 1 } = {}) {
  const p = paths(), k = s / 120;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x - 50 * k, y - 60 * k); ctx.scale(k, k);
  ctx.fillStyle = edge; ctx.fill(p.shield);
  ctx.fillStyle = fill; ctx.fill(p.inner);
  ctx.strokeStyle = ink; ctx.globalAlpha *= 0.85; ctx.lineWidth = 2.4; ctx.stroke(p.inner);
  ctx.fillStyle = ink;
  ctx.save(); ctx.translate(50, 60); ctx.rotate(-38 * Math.PI / 180); ctx.translate(-50, -60); ctx.fill(p.spoon); ctx.restore();
  ctx.save(); ctx.translate(50, 60); ctx.rotate(38 * Math.PI / 180); ctx.translate(-50, -60);
  ctx.save(); ctx.translate(-3.2, 0); ctx.fill(p.stick); ctx.restore();
  ctx.save(); ctx.translate(3.2, 0); ctx.fill(p.stick); ctx.restore();
  ctx.restore();
  ctx.restore();
}
