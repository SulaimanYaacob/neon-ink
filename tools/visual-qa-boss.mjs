// Captures boss-arena, refuge and victory screens for visual QA / documentation.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2] ?? 'test-results/visual';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
const N = (fn, ...args) => page.evaluate(([f, a]) => window.__NEONINK__[f](...a), [fn, args]);
const S = () => N('getState');
async function shot(name, wait = 380) {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: path.join(out, `${name}.png`), timeout: 20000 });
  console.log('saved', name);
}
async function gotoReady() {
  await page.waitForFunction(() => window.__NEONINK__?.getState().ready === true, null, { timeout: 30000 });
}

await page.goto('http://127.0.0.1:5173/?test=1', { waitUntil: 'domcontentloaded' });
await gotoReady();
await N('unlockAll');
await N('setMarks', 0);
await page.waitForTimeout(2800);

// ── Run A: reach the boss, capture the fight and results ────────────────────
await N('startRun', { seed: 'BOSS-QA-7', style: 'ink', ascension: 2, skipIntro: true });
await page.waitForTimeout(300);
for (let step = 0; step < 6; step++) {
  const choices = await N('currentChoices');
  const combat = choices.find((c) => c.type === 'skirmish') ?? choices.find((c) => c.type === 'elite') ?? choices[0];
  await page.locator(`.map-node.is-available[data-node="${combat.id}"]`).click();
  await page.waitForTimeout(180);
  let st = await S();
  if (st.screen !== 'combat') { console.log('unexpected (not combat)', step, st.screen, choices); break; }
  await N('autoWinCombat');
  await page.waitForTimeout(180);
  st = await S();
  if (st.screen === 'next') {
    // Pick the pending Ink Tag on the compact Next screen (stays on Next, unlocks the room buttons).
    await N('autoPickReward');
    await page.waitForTimeout(220);
    st = await S();
  }
  if (st.screen !== 'next' && st.screen !== 'map') { console.log('unexpected after autoWin', step, st.screen); break; }
}
let st = await S();
console.log('at boss map?', st.screen, st.run?.nextStep, (await N('currentChoices')).map((c) => c.id));
if ((await N('currentChoices')).some((c) => c.type === 'boss')) {
  await shot('13-boss-map');
  await page.locator('.map-node.is-available[data-node="boss-curator"]').click();
  await page.waitForTimeout(700);
  await shot('14-boss-start', 500);
  await N('autoPlayCombat', 2000);
  await shot('15-boss-fight');
  await N('autoPlayCombat', 2500);
  await shot('16-boss-fight-2');
  await N('autoWinCombat');
  await page.waitForTimeout(500);
  await shot('17-victory');
}

// ── Run B: capture a Refuge screen (pick support rooms until one appears) ───
await page.goto('http://127.0.0.1:5173/?test=1', { waitUntil: 'domcontentloaded' });
await gotoReady();
await N('unlockAll');
await N('setMarks', 0);
await page.waitForTimeout(2800);
await N('startRun', { seed: 'QA-WIN-1', style: 'flow', ascension: 0, skipIntro: true });
await page.waitForTimeout(300);
let refugeDone = false;
for (let step = 0; step < 6 && !refugeDone; step++) {
  const choices = await N('currentChoices');
  const refuge = choices.find((c) => c.type === 'refuge');
  const pick = refuge ?? choices.find((c) => c.type === 'skirmish') ?? choices.find((c) => c.type === 'elite') ?? choices[0];
  if (pick.type === 'refuge') {
    await N('setHp', 44);
    await page.locator(`.map-node.is-available[data-node="${pick.id}"]`).click();
    await page.waitForTimeout(350);
    await shot('12-refuge');
    refugeDone = true;
    break;
  }
  await page.locator(`.map-node.is-available[data-node="${pick.id}"]`).click();
  await page.waitForTimeout(180);
  const s2 = await S();
  if (s2.screen === 'combat') {
    await N('autoWinCombat');
    await page.waitForTimeout(200);
    if ((await S()).screen === 'next') { await N('autoPickReward'); await page.waitForTimeout(220); }
  } else if (s2.screen === 'shop') {
    await page.locator('[data-act="leave-shop"]').click();
    await page.waitForTimeout(250);
  }
}
console.log('refugeDone', refugeDone, 'errors', JSON.stringify(errors.slice(0, 5)));
await browser.close();
