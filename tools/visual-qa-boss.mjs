// Captures boss-arena, boss-map, refuge and victory screens for visual QA / documentation.
// Walks a 9-room dark-fantasy run through the Next screen, leaving any Shrine/Forge/Shop event on the way.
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
const waitScreen = (s, timeout = 12000) => page.waitForFunction((name) => window.__NEONINK__.getState().screen === name, s, { timeout });

async function enterRoom(node) {
  const st = await S();
  const sel = st.screen === 'map'
    ? `.map-node.is-available[data-node="${node.id}"]`
    : `.next-node.is-available[data-node="${node.id}"]`;
  await page.locator(sel).click();
  await page.waitForTimeout(160);
}

/** Clear any non-combat screen we entered (events/support) and pick up a pending reward. */
async function settle() {
  for (let i = 0; i < 6; i++) {
    const st = await S();
    if (st.screen === 'shrine') { await page.locator('[data-act="shrine-leave"]').click(); await waitScreen('next'); continue; }
    if (st.screen === 'forge') { await page.locator('[data-act="leave-forge"]').click(); await waitScreen('next'); continue; }
    if (st.screen === 'shop') { await page.locator('[data-act="leave-shop"]').click(); await waitScreen('next'); continue; }
    if (st.screen === 'refuge') {
      const canRest = await page.locator('[data-act="refuge-rest"]').isEnabled();
      await page.locator(canRest ? '[data-act="refuge-rest"]' : '[data-act="refuge-meditate"]').click();
      await waitScreen('next'); continue;
    }
    if (st.screen === 'next' && st.run?.reward) { await N('autoPickReward'); await page.waitForTimeout(200); continue; }
    break;
  }
}

await page.goto('http://127.0.0.1:5173/?test=1', { waitUntil: 'domcontentloaded' });
await gotoReady();
await N('unlockAll');
await N('setMarks', 0);
await page.waitForTimeout(2800);

// ── Run A: reach the boss, capture the fight and results ────────────────────
await N('startRun', { seed: 'BOSS-QA-7', style: 'ink', ascension: 2, skipIntro: true });
await page.waitForTimeout(300);
for (let step = 0; step < 8; step++) {
  await settle();
  const choices = await N('currentChoices');
  if (!choices.length) { console.log('no choices at', step); break; }
  if (choices.length === 1 && choices[0].type === 'boss') break;
  const pick = choices.find((c) => c.type === 'skirmish') ?? choices.find((c) => c.type === 'elite') ?? choices.find((c) => c.type === 'warden') ?? choices[0];
  await enterRoom(pick);
  const st = await S();
  if (st.screen === 'combat') {
    await N('autoWinCombat');
    await page.waitForTimeout(200);
  } else {
    await settle();
  }
}
let st = await S();
console.log('at boss?', st.screen, st.run?.nextStep, (await N('currentChoices')).map((c) => c.id));
if ((await N('currentChoices')).some((c) => c.type === 'boss')) {
  await settle();
  await shot('13-boss-map');
  const boss = (await N('currentChoices')).find((c) => c.type === 'boss');
  await enterRoom(boss);
  await waitScreen('combat');
  await page.waitForTimeout(700);
  await shot('14-boss-start', 500);
  await N('autoPlayCombat', 2000);
  await shot('15-boss-fight');
  await N('autoPlayCombat', 2500);
  await shot('16-boss-fight-2');
  await N('autoWinCombat');
  await waitScreen('results');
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
for (let step = 0; step < 8 && !refugeDone; step++) {
  await settle();
  const choices = await N('currentChoices');
  const refuge = choices.find((c) => c.type === 'refuge');
  const pick = refuge ?? choices.find((c) => c.type === 'skirmish') ?? choices.find((c) => c.type === 'elite') ?? choices[0];
  if (!pick) break;
  if (pick.type === 'refuge') {
    await N('setHp', 44);
    await enterRoom(pick);
    await waitScreen('refuge');
    await page.waitForTimeout(320);
    await shot('12-refuge');
    refugeDone = true;
    break;
  }
  await enterRoom(pick);
  const s2 = await S();
  if (s2.screen === 'combat') {
    await N('autoWinCombat');
    await page.waitForTimeout(200);
  } else {
    await settle();
  }
}
console.log('refugeDone', refugeDone, 'errors', JSON.stringify(errors.slice(0, 5)));
await browser.close();
if (errors.length) process.exitCode = 1;
