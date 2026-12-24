// Pixel build visual QA: title, move list, map, combat states, item sheet.
// Usage: node tools/pixel-qa.mjs [outDir]   (requires a running Vite dev server on :5173)
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2] ?? 'test-results/pixel-qa';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

const shot = async (name) => { await page.screenshot({ path: path.join(out, `${name}.png`) }); console.log('saved', name); };
const state = () => page.evaluate(() => window.__NEONINK__.getState());
const wait = (ms) => page.waitForTimeout(ms);

await page.goto('http://127.0.0.1:5173/?test=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__NEONINK__?.getState().ready === true, null, { timeout: 30000 });
await wait(400);
await shot('01-title');
await page.locator('[data-act="open-movelist"]').click();
await wait(150);
await shot('02-movelist');
await page.locator('[data-act="close-howto"]').click();

// item sheet via debug hook on title
await page.evaluate(() => window.__NEONINK__.showItemSheet());
await wait(200);
await shot('03-item-sheet');

await page.goto('http://127.0.0.1:5173/?test=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__NEONINK__?.getState().ready === true, null, { timeout: 30000 });
await page.evaluate(() => window.__NEONINK__.startRun({ seed: 'PIXEL-QA-1', style: 'street', skipIntro: true }));
await page.waitForFunction(() => window.__NEONINK__.getState().screen === 'map');
await wait(250);
await shot('04-map');
await page.locator('.map-node.is-available').first().click();
await page.waitForFunction(() => window.__NEONINK__.getState().screen === 'combat');
await page.evaluate(() => window.__NEONINK__.calmEnemies(120000));
await wait(1250);
await page.evaluate(() => window.__NEONINK__.calmEnemies(120000));
await wait(120);
await shot('05-combat-idle');

// Run
await page.keyboard.down('ArrowRight');
await wait(520);
await shot('06-combat-run');
const runState = (await state()).sim.player;
await page.keyboard.up('ArrowRight');
await wait(60);
console.log('run state', runState.state);

// Double jump
await page.keyboard.press('k');
await wait(150);
await page.keyboard.press('k');
await wait(110);
await shot('07-combat-doublejump');
console.log('double jump', JSON.stringify((await state()).sim.player));
await wait(700);

// Guard
await page.keyboard.down('l');
await wait(140);
await shot('08-combat-guard');
console.log('guard state', (await state()).sim.player.state);
// Defend + Attack neutral = Ink Burst
await page.keyboard.press('j');
await wait(240);
await shot('09-combat-burst');
console.log('burst', JSON.stringify((await state()).sim.player));
await page.keyboard.up('l');
await wait(500);

// Roll: hold defend + jump
await page.keyboard.down('l');
await page.keyboard.down('ArrowLeft');
await wait(40);
await page.keyboard.press('k');
await wait(130);
await shot('10-combat-roll');
await page.keyboard.up('l');
await page.keyboard.up('ArrowLeft');
console.log('roll', (await state()).sim.player.state);
await wait(500);

// Pause overlay (shows live command reference)
await page.keyboard.press('Escape');
await wait(200);
await shot('10b-pause');
await page.keyboard.press('Escape');
await wait(200);

// Spawn pickups near the player and walk into them
const p = (await state()).sim.player;
await page.evaluate(({ x, y }) => {
  window.__NEONINK__.spawnPickup('ink_soda', x + 2, y);
  window.__NEONINK__.spawnPickup('chroma_bomb', x + 2, y);
}, { x: p.x, y: p.y });
await wait(250);
await shot('11-combat-item-pickup');
console.log('after pickups', JSON.stringify((await state()).sim.player));

// Throw the bomb: next Attack
await page.keyboard.press('j');
await wait(430);
await shot('12-combat-bomb-throw');
console.log('after throw', JSON.stringify((await state()).sim.player));

console.log('errors', JSON.stringify(errors.slice(0, 8)));
console.log('state errors', JSON.stringify((await state()).errors));
await browser.close();
