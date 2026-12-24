// Quick dev screenshot helper for the pixel build. Usage: node tools/pixel-shot.mjs [outDir]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2] ?? 'test-results/pixel';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
await page.goto('http://127.0.0.1:5173/?test=1', { waitUntil: 'domcontentloaded' });
try {
  await page.waitForFunction(() => window.__NEONINK__?.getState().ready === true, null, { timeout: 30000 });
} catch (e) {
  console.log('boot failed', errors);
  await page.screenshot({ path: path.join(out, 'boot-fail.png') });
  await browser.close();
  process.exit(1);
}
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(out, 'title.png') });
console.log('title saved', await page.evaluate(() => JSON.stringify(window.__NEONINK__.getState().errors)));

// move list overlay
await page.locator('[data-act="open-movelist"]').click();
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(out, 'movelist.png') });
await page.locator('[data-act="close-howto"]').click();

// start debug run + combat
await page.evaluate(() => window.__NEONINK__.startRun({ seed: 'PIXEL-QA-1', style: 'street', skipIntro: true }));
await page.waitForFunction(() => window.__NEONINK__.getState().screen === 'map');
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(out, 'map.png') });
await page.locator('.map-node.is-available').first().click();
await page.waitForFunction(() => window.__NEONINK__.getState().screen === 'combat');
await page.waitForTimeout(1200);
await page.evaluate(() => window.__NEONINK__.advanceTime(700));
await page.waitForTimeout(120);
await page.screenshot({ path: path.join(out, 'combat-idle.png') });
console.log('state', await page.evaluate(() => JSON.stringify(window.__NEONINK__.getState().sim?.player)));
console.log('errors', JSON.stringify(errors.slice(0, 8)));
await browser.close();
