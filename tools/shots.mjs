// 사용법: node tools/shots.mjs [theme] [scenes...]  (dev 서버 5173 필요)
import { chromium, devices } from '@playwright/test';
import fs from 'node:fs';
const theme = process.argv[2] || 'titan';
const scenes = process.argv.slice(3).length ? process.argv.slice(3) : ['S0', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S7d'];
const base = 'http://localhost:5173/titan-dinner/' + (theme === 'neon' ? 'neon/' : '');
const out = `tests/screens/${theme}`; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
for (const s of scenes) {
  const extra = process.env.Q || '';
  await page.goto(`${base}?debug=${s}&bgm=synth${extra}`);
  await page.waitForTimeout(+process.env.WAIT || 1400);
  await page.screenshot({ path: `${out}/${s}.png` });
}
if (process.env.DESK) {
  const p2 = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p2.goto(`${base}?debug=S4&bgm=synth`); await p2.waitForTimeout(1500);
  await p2.screenshot({ path: `${out}/desktop-S4.png` });
}
console.log('errors:', errs.length ? errs : 'none');
await browser.close();
