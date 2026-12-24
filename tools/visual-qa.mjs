// Visual QA / documentation screenshot pass. Drives the real UI and captures key screens.
// Usage: node tools/visual-qa.mjs [outDir]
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

async function shot(name, wait = 380) {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: path.join(out, `${name}.png`), timeout: 20000 });
  console.log('saved', name);
}
const N = (fn, ...args) => page.evaluate(([f, a]) => window.__NEONINK__[f](...a), [fn, args]);
const waitScreen = (s, timeout = 8000) => page.waitForFunction((name) => window.__NEONINK__.getState().screen === name, s, { timeout });

await page.goto('http://127.0.0.1:5173/?test=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__NEONINK__?.getState().ready === true, null, { timeout: 30000 });
await shot('01-title');

await N('unlockAll');
await page.waitForTimeout(3000);
await page.locator('[data-act="open-hideout"]').click();
await shot('02-hideout');
await page.locator('[data-act="go-title"]').click();
await page.waitForTimeout(250);
await page.locator('[data-act="open-style"]').click();
await page.locator('.style-card[data-style="flow"]').click();
await page.locator('[data-act="select-asc"][data-asc="2"]').click();
await page.locator('#seed-input').fill('NEON-DEMO-1');
await shot('03-style-select');
await page.locator('[data-act="go-title"]').click();
await page.waitForTimeout(200);
await page.locator('[data-act="open-settings-title"]').click();
await shot('04-settings');
await page.locator('[data-act="tab"][data-tab="gamepad"]').click();
await shot('05-controls-gamepad');
await page.locator('[data-act="settings-back"]').click();
await page.waitForTimeout(200);

// Start a run on a known-good seed and take map / combat / Next screen shots.
await N('startRun', { seed: 'QA-WIN-1', style: 'street', ascension: 0, skipIntro: true });
await page.waitForTimeout(400);
await shot('06-map');
await page.locator('.map-node.is-available').first().click();
await page.waitForTimeout(550);
await shot('07-combat-start');
await page.waitForTimeout(900);
await N('autoPlayCombat', 1500);
await shot('08-combat-action');
await N('autoPlayCombat', 1600);
await shot('09-combat-action-2');
const res = await N('autoPlayCombat', 60000);
console.log('room1', JSON.stringify(res));
await waitScreen('next');
await shot('10-next-reward');

const pickOrder = ['fresh_coat', 'vampiric_ink', 'splat_dash', 'thick_skin', 'ghost_step', 'skyline', 'heavy_line', 'one_two', 'quick_dry', 'big_burst'];
async function pickNextReward() {
  const st = await N('getState');
  if (st.screen !== 'next' || !st.run?.reward) return false;
  const c = st.run.reward.choices;
  let pick = c[0];
  for (const id of pickOrder) if (c.includes(id)) { pick = id; break; }
  await page.locator(`.next-reward-grid .tag-card[data-tag="${pick}"]`).click();
  await page.waitForTimeout(250);
  return true;
}
await pickNextReward();
await shot('10b-next-unlocked', 250);
await page.locator('[data-act="toggle-route"]').click();
await shot('10c-next-route', 250);
await page.locator('[data-act="toggle-route"]').click();
await page.waitForTimeout(200);

// Walk to the boss using debug auto-wins, picking the same priority tags, then fight the boss visually.
let shopShot = false, refugeShot = false;
for (let guard = 0; guard < 24; guard++) {
  const st = await N('getState');
  if (st.screen === 'results') break;
  if (st.screen === 'next' && st.run?.reward) {
    await pickNextReward();
    continue;
  }
  if (st.screen !== 'map' && st.screen !== 'next') break;
  const choices = await N('currentChoices');
  if (choices.some((c) => c.type === 'boss')) break;
  const support = choices.find((c) => c.type === 'supply' || c.type === 'refuge');
  const combat = choices.find((c) => c.type === 'skirmish') ?? choices.find((c) => c.type === 'elite');
  const useSupportForShot = support && ((support.type === 'supply' && !shopShot) || (support.type === 'refuge' && !refugeShot) || support.type === 'supply');
  const pick = useSupportForShot ? support : (combat ?? support ?? choices[0]);
  if (pick.type === 'supply') await N('setChroma', 240);
  await page.locator(`.map-node.is-available[data-node="${pick.id}"]`).click();
  await page.waitForTimeout(140);
  if (pick.type === 'skirmish' || pick.type === 'elite') {
    await N('autoWinCombat');
    await page.waitForTimeout(200);
  } else if (pick.type === 'supply') {
    await page.waitForTimeout(350);
    if (!shopShot) { await shot('11-shop'); shopShot = true; }
    await page.locator('[data-act="leave-shop"]').click();
    await waitScreen('next');
    if (!refugeShot) { await shot('11b-next-after-support', 300); refugeShot = true; }
  } else if (pick.type === 'refuge') {
    await page.waitForTimeout(350);
    await shot('12-refuge');
    const hp = (await N('getState')).run;
    if (hp.hp < hp.maxHp * 0.7) await page.locator('[data-act="refuge-rest"]').click();
    else await page.locator('[data-act="refuge-meditate"]').click();
    await waitScreen('next');
  }
}
// Boss step: pick any pending tag first, then enter the single Curator room from the Next screen.
await pickNextReward();
await page.waitForTimeout(250);
const preBoss = await N('getState');
console.log('preBoss', preBoss.screen, preBoss.run?.nextStep, (await N('currentChoices')).map((c) => c.id));
if ((await N('currentChoices')).some((c) => c.type === 'boss')) {
  await shot('13-boss-next');
  await page.locator('.map-node.is-available[data-node="boss-curator"]').click();
  await waitScreen('combat');
  await page.waitForTimeout(1100);
  await shot('14-boss-start');
  await N('autoPlayCombat', 1700);
  await shot('15-boss-fight');
  await N('autoPlayCombat', 2200);
  await shot('16-boss-fight-2');
  await N('autoWinCombat');
  await waitScreen('results');
  await page.waitForTimeout(400);
  await shot('17-victory');
}
const end = await N('getState');
console.log('end', JSON.stringify({ screen: end.screen, result: end.run?.result, errors: end.errors, consoleErrors: errors.slice(0, 5) }));
await browser.close();
