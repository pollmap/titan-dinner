import '../../styles/base.css';
import './titan.css';
import { MUSIC, STRINGS } from '../../config.js';
import { runApp } from '../../core/flow.js';
import { loadFonts } from '../../core/fonts.js';
import { createTitanRenderer } from './render.js';

loadFonts(['Noto+Serif+KR:wght@600;900', 'Gowun+Batang:wght@400;700']);

const cfg = MUSIC.titan;
let r = null;

runApp({
  id: 'titan',
  cfg,
  strings: STRINGS.titan,
  createRenderer(view, ctx) { r = createTitanRenderer(view, ctx); return r; },
  introZero: (c) => c.BUILDUP_SEC - 3, // 첫 쿵 = 인트로 3초 = BUILDUP_SEC
  introLength: 12.3,
  introCues: [
    { t: 3.0, fn: (a) => { a.sfx.thud(0.6); a.renderer.thud(0.55, 0); a.vibrate(80); } },
    { t: 5.2, fn: (a) => { a.sfx.thud(0.8); a.renderer.thud(0.75, 1); a.vibrate(80); } },
    { t: 6.8, fn: (a) => { a.sfx.thud(1); a.renderer.thud(1, 2); a.vibrate(120); } },
    { t: 9.0, fn: (a) => { a.sfx.thud(0.35); a.renderer.thud(0.25, 2); } },
    { t: 9.7, fn: (a) => { a.renderer.eyesOn(); a.sfx.boom(); } },
    { t: 11.35, fn: (a) => { a.silence(950); } },
  ],
  debugMap: {
    S0: ['tap'], S1: ['intro', 1.5], S2: ['intro', 6.9], S3: ['intro', 10.4],
    S4: ['choice', 1.2], S5: ['transit', 0.85], S6: ['transit', 2.1], S7: ['result', 2], S7d: ['decline', 2],
  },
  choiceDelay: 0.2,
  transitLength: 3.0,
  transitCues: [
    { t: 0.02, fn: (a) => a.sfx.ching() },
    { t: 0.14, fn: (a) => a.sfx.ching() },
    { t: 0.3, fn: (a) => { a.sfx.gas(); a.sfx.whoosh(1.3, true); a.music.drop(cfg.DROP_SEC - 0.3); a.music.section('drop'); } },
    { t: 1.5, fn: (a) => a.sfx.whoosh(0.5, false) },
    { t: 1.78, fn: (a) => { a.sfx.land(); a.renderer.land(); a.vibrate(60); } },
    { t: 2.6, fn: (a) => a.flash('warm', 700) },
  ],
});
