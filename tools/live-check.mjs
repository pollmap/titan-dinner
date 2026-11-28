// 실제 YouTube 임베드로 탭 → 재생 여부·영상 노출 확인. 사용: node tools/live-check.mjs [base]
import { chromium, devices } from '@playwright/test';
const base = process.argv[2] || 'http://localhost:5173/titan-dinner/';
const browser = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
for (const [id, path] of [['titan', ''], ['neon', 'neon/']]) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  await page.goto(`${base}${path}?ytwait=12000&endpoint=${encodeURIComponent('https://mock.invalid/x')}`);
  await page.waitForTimeout(3500); // 플레이어 준비
  await page.locator('.tap-btn').click();
  await page.waitForTimeout(13000);
  const info = await page.evaluate(() => ({ scene: document.body.dataset.scene, video: document.body.classList.contains('has-video'), song: window.__td && window.__td.song, why: window.__td && window.__td.fallback, ytState: (() => { try { return document.querySelector('#yt-wrap iframe') ? 'iframe' : 'no-iframe'; } catch { return '?'; } })() }));
  console.log(id, JSON.stringify(info));
  await page.screenshot({ path: `tests/screens/${id}/live-intro.png` });
  await ctx.close();
}
await browser.close();
