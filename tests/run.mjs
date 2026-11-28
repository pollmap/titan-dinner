// E2E + API 검증 (Playwright 라이브러리 직접 사용). 사용: node tests/run.mjs [baseURL]
// 기기: iPhone 13 / Pixel 7 / Desktop 1440×900 × 테마 2종 × 좌·우·거절·날짜경과·전체흐름
import { chromium, devices } from '@playwright/test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import handler, { validate, formatMessage } from '../api/notify.js';

const BASE = process.argv[2] || 'http://localhost:4173/titan-dinner/';
const MOCK = 'https://mock.notify.test/api/notify';
const THEMES = [{ id: 'titan', path: '' }, { id: 'neon', path: 'neon/' }];
const DEVICES = { iphone13: devices['iPhone 13'], pixel7: devices['Pixel 7'], desktop: { viewport: { width: 1440, height: 900 } } };
const q = `&endpoint=${encodeURIComponent(MOCK)}&now=${encodeURIComponent('2026-11-29T20:00:00+09:00')}`;
const qNoNow = `&endpoint=${encodeURIComponent(MOCK)}`;
const results = [];

async function check(name, fn) {
  const t0 = Date.now();
  try { await fn(); results.push({ name, ok: true }); console.log(`  ✓ ${name} (${Date.now() - t0}ms)`); }
  catch (e) { results.push({ name, ok: false, err: String(e.message || e).slice(0, 300) }); console.log(`  ✗ ${name}\n    ${String(e.message || e).slice(0, 300)}`); }
}

async function newPage(browser, dev, fixed) {
  const ctx = await browser.newContext({ ...dev });
  if (fixed) await ctx.clock?.setFixedTime?.(new Date(fixed));
  const page = await ctx.newPage();
  if (fixed) await page.clock.setFixedTime(new Date(fixed));
  const payloads = [], errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/youtube|fonts|ERR_FAILED|net::/i.test(m.text())) errors.push(m.text()); });
  await page.route(MOCK, async (route) => {
    payloads.push(JSON.parse(route.request().postData() || '{}'));
    await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' });
  });
  await page.route(/youtube\.com|fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  return { page, ctx, payloads, errors };
}
const scene = (page) => page.evaluate(() => document.body.dataset.scene);
async function waitScene(page, s, ms = 8000) { await page.waitForFunction((x) => document.body.dataset.scene === x, s, { timeout: ms }); }
async function shot(page, theme, name) { fs.mkdirSync(`tests/screens/${theme}`, { recursive: true }); await page.screenshot({ path: `tests/screens/${theme}/${name}.png` }); }

const browser = await chromium.launch();
for (const [devName, dev] of Object.entries(DEVICES)) {
  console.log(`\n[${devName}]`);
  for (const th of THEMES) {
    await check(`${devName} ${th.id} 왼쪽 탭 → 결과·알림 d1`, async () => {
      const { page, ctx, payloads, errors } = await newPage(browser, dev);
      await page.goto(`${BASE}${th.path}?debug=S4${q}`);
      await page.locator('.opt-left').click();
      await waitScene(page, 'result');
      await page.waitForFunction(() => document.querySelector('.status')?.textContent === '전달 완료 ✓', null, { timeout: 5000 });
      assert.equal(payloads[0].choice, 'd1'); assert.equal(payloads[0].v, th.id); assert.equal(payloads[0].inApp, 'none');
      assert.equal(await page.locator('.r-md').textContent(), '11.30');
      await page.waitForTimeout(1400); await shot(page, th.id, `${devName}-result-left`);
      assert.deepEqual(errors, []); await ctx.close();
    });
    await check(`${devName} ${th.id} 오른쪽 스와이프 → d2`, async () => {
      const { page, ctx, payloads, errors } = await newPage(browser, dev);
      await page.goto(`${BASE}${th.path}?debug=S4${q}`);
      await page.waitForTimeout(500);
      const b = await page.locator('#stage').boundingBox();
      const y = b.y + b.height * 0.6;
      await page.mouse.move(b.x + b.width * 0.3, y); await page.mouse.down();
      await page.mouse.move(b.x + b.width * 0.75, y, { steps: 6 }); await page.mouse.up();
      await waitScene(page, 'result');
      assert.equal(payloads[0].choice, 'd2');
      assert.equal(await page.locator('.r-md').textContent(), '12.1');
      assert.deepEqual(errors, []); await ctx.close();
    });
    await check(`${devName} ${th.id} 다른 날 → 메모 전송`, async () => {
      const { page, ctx, payloads, errors } = await newPage(browser, dev);
      await page.goto(`${BASE}${th.path}?debug=S4${q}`);
      await page.locator('.other').click();
      await waitScene(page, 'decline');
      await page.locator('.d-input').fill('다음 주 목요일 저녁 어때요');
      await page.locator('.d-form button').click();
      await page.waitForFunction(() => document.querySelector('.decline .status')?.textContent === '전달 완료 ✓', null, { timeout: 5000 });
      assert.deepEqual(payloads.map((p) => p.choice), ['other', 'other']);
      assert.equal(payloads[1].note, '다음 주 목요일 저녁 어때요');
      await page.waitForTimeout(900); await shot(page, th.id, `${devName}-decline`);
      assert.deepEqual(errors, []); await ctx.close();
    });
    await check(`${devName} ${th.id} 11/30 21:30 KST → 왼쪽 불가`, async () => {
      const { page, ctx, errors } = await newPage(browser, dev, '2026-11-30T21:30:00+09:00');
      await page.goto(`${BASE}${th.path}?debug=S4${qNoNow}`); // 실제 시계를 KST 21:30으로 고정
      assert.equal(await page.locator('.opt-left').isDisabled(), true);
      assert.equal(await page.locator('.opt-right').isDisabled(), false);
      await page.waitForTimeout(1300); await shot(page, th.id, `${devName}-S4-cutoff`);
      assert.deepEqual(errors, []); await ctx.close();
    });
    if (devName === 'iphone13' || devName === 'desktop') {
      await check(`${devName} ${th.id} 탭→전체 흐름 (YouTube 차단 → synth 폴백)`, async () => {
        const { page, ctx, payloads, errors } = await newPage(browser, dev);
        await page.goto(`${BASE}${th.path}?x=1${q}`);
        await page.waitForTimeout(300);
        await shot(page, th.id, `${devName}-S0`);
        await page.locator('.tap-btn').click();
        await waitScene(page, 'intro', 3000);
        await waitScene(page, 'choice', 22000);
        await page.waitForTimeout(1600); await shot(page, th.id, `${devName}-flow-choice`);
        await page.locator('.opt-right').click();
        await waitScene(page, 'result');
        assert.equal(payloads[0].choice, 'd2');
        assert.deepEqual(errors, []); await ctx.close();
      });
    }
  }
}

// 인앱 UA 에뮬레이션: 외부 브라우저 안내가 결과 화면에 접혀 있어야 함
console.log('\n[in-app UA]');
for (const [ua, name] of [['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.4.0', 'kakao'], ['Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36 Instagram 300.0', 'instagram']]) {
  await check(`${name} 인앱: 클래스·외부열기 안내·payload.inApp`, async () => {
    const { page, ctx, payloads, errors } = await newPage(browser, { ...devices['iPhone 13'], userAgent: ua });
    await page.goto(`${BASE}?debug=S4${q}`);
    assert.ok(await page.evaluate((n) => document.documentElement.classList.contains('ua-' + n), name));
    await page.locator('.opt-left').click(); await waitScene(page, 'result');
    assert.equal(payloads[0].inApp, name);
    assert.equal(await page.locator('details.ext').count(), 1);
    if (name === 'kakao') assert.match(await page.locator('details.ext a').getAttribute('href'), /^kakaotalk:\/\/web\/openExternal\?url=/);
    assert.deepEqual(errors, []); await ctx.close();
  });
}
// reduced-motion
await check('reduced-motion: 품질 0으로 시작', async () => {
  const { page, ctx, errors } = await newPage(browser, { ...devices['iPhone 13'], reducedMotion: 'reduce' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${BASE}?debug=S2${q}`); await page.waitForTimeout(600);
  assert.deepEqual(errors, []); await ctx.close();
});
await browser.close();

// API 단위
console.log('\n[api]');
function call(body, origin = 'https://pollmap.github.io') {
  return new Promise((resolve) => {
    const res = { headers: {}, statusCode: 0, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); }, end() { resolve({ status: this.statusCode }); } };
    handler({ method: 'POST', headers: { origin }, body: JSON.stringify(body) }, res);
  });
}
await check('api validate·60자·메시지 형식', async () => {
  assert.equal(validate({ choice: 'hack' }), null);
  assert.equal(validate({ choice: 'other', note: 'x'.repeat(100) }).note.length, 60);
  assert.ok(formatMessage({ v: 'titan', choice: 'd1', inApp: 'kakao' }).includes('🍚 [TITAN] 재연 님 선택: 11/30(월) 저녁'));
});
await check('api Origin 거부·choice 거부', async () => {
  assert.equal((await call({ choice: 'd1' }, 'https://evil.example')).status, 403);
  assert.equal((await call({ choice: 'zzz' })).status, 400);
});
await check('api 텔레그램 전송(모킹)·토큰 비노출', async () => {
  process.env.TELEGRAM_BOT_TOKEN = 'TESTTOKEN'; process.env.TELEGRAM_CHAT_ID = '42';
  const calls = []; const orig = globalThis.fetch;
  globalThis.fetch = async (url, opt) => { calls.push({ url, body: JSON.parse(opt.body) }); return { ok: true }; };
  const r = await call({ v: 'neon', choice: 'd2', inApp: 'instagram', test: true });
  globalThis.fetch = orig;
  assert.equal(r.status, 200);
  assert.ok(!JSON.stringify(r.body).includes('TESTTOKEN'));
  assert.equal(calls[0].body.chat_id, '42');
  assert.ok(calls[0].body.text.includes('[NEON] 재연 님 선택: 12/1(화) 저녁'));
  assert.ok(calls[0].body.text.includes('인앱: instagram | 🧪TEST'));
});

const fail = results.filter((r) => !r.ok);
console.log(`\n${results.length - fail.length}/${results.length} passed`);
fs.writeFileSync('tests/results.json', JSON.stringify(results, null, 2));
process.exit(fail.length ? 1 : 0);
