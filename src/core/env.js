// UA·날짜·URL 파라미터
import { DATES } from '../config.js';

export const params = new URLSearchParams(location.search);
const ua = navigator.userAgent || '';
export const UA = {
  kakao: /KAKAOTALK/i.test(ua),
  instagram: /Instagram/i.test(ua),
  ios: /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  android: /Android/i.test(ua),
};
UA.inApp = UA.kakao ? 'kakao' : UA.instagram ? 'instagram' : /FBAN|FBAV|Line\/|NAVER|DaumApps/i.test(ua) ? 'other' : 'none';
UA.mobile = UA.ios || UA.android || /Mobi/i.test(ua);

export function applyUAClasses() {
  const c = document.documentElement.classList;
  if (UA.kakao) c.add('ua-kakao');
  if (UA.instagram) c.add('ua-instagram');
  if (UA.inApp !== 'none') c.add('ua-inapp');
  if (UA.ios) c.add('ua-ios');
  if (UA.android) c.add('ua-android');
}

export function nowMs() {
  const fake = params.get('now'); // 테스트용 ?now=2026-11-30T21:30:00%2B09:00
  return fake ? Date.parse(fake) : Date.now();
}
export function dateAvailable(key) { return nowMs() < Date.parse(DATES[key].cutoff); }

export function kstStamp() {
  return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
}

export function externalOpenUrl() {
  const url = location.href.split('#')[0];
  if (UA.kakao) return 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url);
  if (UA.android) return 'intent://' + url.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;end';
  return null;
}

export function igUrl(handle) {
  return UA.mobile ? `https://ig.me/m/${handle}` : `https://instagram.com/${handle}`;
}
