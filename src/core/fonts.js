// Google Fonts &text= 서브셋: 화면에 쓰는 글자만 받는다
import { STRINGS, DATES, DOW_FULL } from '../config.js';

function allText(extra = '') {
  const parts = [];
  const walk = (o) => { for (const v of Object.values(o)) typeof v === 'string' ? parts.push(v) : v && typeof v === 'object' && walk(v); };
  walk(STRINGS); walk(DATES); walk(DOW_FULL);
  return [...new Set((parts.join('') + extra + '0123456789.:()·…✓→←').split(''))].join('');
}

export function loadFonts(families, extra) {
  const text = encodeURIComponent(allText(extra));
  const fam = families.map((f) => 'family=' + f).join('&');
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = `https://fonts.googleapis.com/css2?${fam}&text=${text}&display=swap`;
  document.head.appendChild(l);
}
