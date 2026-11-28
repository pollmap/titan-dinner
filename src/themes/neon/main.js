import '../../styles/base.css';
import './neon.css';
import { MUSIC, STRINGS } from '../../config.js';
import { runApp } from '../../core/flow.js';
import { loadFonts } from '../../core/fonts.js';
import { createNeonRenderer } from './render.js';

loadFonts(['Black+Han+Sans', 'Gowun+Dodum']);

const cfg = MUSIC.neon;
const S = STRINGS.neon;

runApp({
  id: 'neon',
  cfg,
  strings: S,
  createRenderer: (view, ctx) => createNeonRenderer(view, ctx),
  introZero: (c) => c.ANALYZE_SEC - 2, // 인트로 2초 뒤 = "분석 중" 시작
  introLength: 2.0,
  introCues: [
    { t: 0.05, fn: (a) => a.sfx.tick(1) },
    { t: 0.45, fn: (a) => a.sfx.tick(1.12) },
    { t: 0.8, fn: (a) => a.sfx.tick(0.9) },
    { t: 1.2, fn: (a) => a.sfx.tick(1.3) },
  ],
  choiceCues: [
    { t: 0.1, fn: (a) => a.sfx.blip(1320) },
    { t: 0.3, fn: (a) => a.sfx.blip(1760) },
    { t: 1.0, fn: (a) => { a.sfx.tick(1.5); } },
    { t: 1.25, fn: (a) => { a.sfx.tick(1.7); } },
  ],
  choiceDelay: 1.0,
  hud(h) {
    const d = h('div', 'hud');
    d.append(h('span', 'hud-label', S.analyzing));
    const bar = h('span', 'hud-bar'); bar.append(h('i')); d.append(bar);
    return d;
  },
  chooseHold: 480,
  onChoose(a, side) {
    a.renderer.point(side);
    a.sfx.blip(2200);
    setTimeout(() => { a.sfx.spark(); a.renderer.sparks(side === 'left' ? 'right' : 'left'); }, 160);
  },
  transitLength: 2.7,
  transitCues: [
    { t: 0.0, fn: (a) => { a.music.drop(cfg.DROP_SEC - 0.3); a.music.section('drop'); a.sfx.boom(); a.renderer.burst(); a.flash('pink', 600); a.vibrate(70); } },
  ],
  debugMap: {
    S0: ['tap'], S1: ['intro', 1.2], S4: ['choice', 2.5], S5: ['transit', 0.4], S6: ['transit', 1.6], S7: ['result', 2], S7d: ['decline', 2],
  },
});
