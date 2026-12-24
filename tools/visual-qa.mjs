// Visual QA / documentation screenshot pass. Drives the real UI through a full 9-room dark-fantasy run
// (support rooms, Shrine/Forge event rooms, Warden champion, Curator) and captures the key screens.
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
const S = () => N('getState');
const waitScreen = (s, timeout = 12000) => page.waitForFunction((name) => window.__NEONINK__.getState().screen === name, s, { timeout });

async function pickReward() {
  const st = await S();
  if (st.screen !== 'next' || !st.run?.reward) return false;
  await N('autoPickReward');
  await page.waitForTimeout(200);
  return true;
}

async function enterRoom(node) {
  const st = await S();
  const sel = st.screen === 'map'
    ? `.map-node.is-available[data-node="${node.id}"]`
    : `.next-node.is-available[data-node="${node.id}"]`;
  await page.locator(sel).click();
  await page.waitForTimeout(140);
}

async function handleEvent(node, tag) {
  if (node.type === 'shrine') {
    await waitScreen('shrine');
    const offer = await N('currentShrineOffer');
    await shot(`${tag}-shrine`);
    if (offer?.tagId && offer?.curse) {
      await page.locator('[data-act="shrine-accept"]').click();
      await waitScreen('next');
      await shot(`${tag}-next-after-shrine`, 300);
    } else {
      await page.locator('[data-act="shrine-leave"]').click();
      await waitScreen('next');
    }
  } else {
    await waitScreen('forge');
    await N('setChroma', 260);
    await page.waitForTimeout(120);
    await shot(`${tag}-forge`);
    const offers = await N('currentForgeOffers');
    if (offers.length && offers[0].buyable) {
      await page.locator(`[data-act="buy-temper"][data-temper="${offers[0].id}"]`).click();
      await page.waitForTimeout(140);
      await shot(`${tag}-forge-bought`, 160);
    }
    await page.locator('[data-act="leave-forge"]').click();
    await waitScreen('next');
  }
}

async function handleSupport(node, tag) {
  if (node.type === 'supply') {
    await waitScreen('shop');
    await N('setChroma', 260);
    await page.waitForTimeout(140);
    await shot(`${tag}-shop`);
    await page.locator('[data-act="leave-shop"]').click();
  } else {
    await waitScreen('refuge');
    await shot(`${tag}-refuge`);
    const canRest = await page.locator('[data-act="refuge-rest"]').isEnabled();
    await page.locator(canRest ? '[data-act="refuge-rest"]' : '[data-act="refuge-meditate"]').click();
  }
  await waitScreen('next');
}

await page.goto('http://127.0.0.1:5173/?test=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__NEONINK__?.getState().ready === true, null, { timeout: 30000 });
await shot('01-title');
await page.locator('[data-act="open-bestiary"]').click();
await page.waitForTimeout(260);
await shot('01b-bestiary', 160);
await page.locator('.bestiary-tab[data-entry="warden_iron"]').click();
await page.waitForTimeout(200);
await shot('01c-bestiary-warden', 160);
await page.locator('[data-act="close-bestiary"]').click();
await page.waitForTimeout(160);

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

// Full 9-room run: opening room played by the bot, remaining rooms advanced via debug wins.
await N('startRun', { seed: 'QA-WIN-1', style: 'street', ascension: 0, skipIntro: true });
await page.waitForTimeout(400);
await shot('06-map');
await page.locator('.map-node.is-available').first().click();
await waitScreen('combat');
await page.waitForTimeout(700);
await shot('07-combat-start', 120);
await N('autoPlayCombat', 1500);
await shot('08-combat-action');
await N('autoPlayCombat', 1600);
await shot('09-combat-action-2');
const res = await N('autoPlayCombat', 60000);
console.log('room1', JSON.stringify(res));
await waitScreen('next');
await shot('10-next-reward');
await pickReward();
await shot('10b-next-unlocked', 260);
await page.locator('[data-act="toggle-route"]').click();
await shot('10c-next-route', 260);
await page.locator('[data-act="toggle-route"]').click();
await page.waitForTimeout(180);

const seenSupports = new Set();
const seenEvents = new Set();
for (let step = 1; step <= 8; step++) {
  await pickReward();
  const st = await S();
  const choices = await N('currentChoices');
  if (!choices.length) { console.log('no choices at step', step, st.screen); break; }
  if (step === 1) {
    const node = choices.find((c) => c.type === 'supply' || c.type === 'refuge');
    seenSupports.add(node.type);
    await enterRoom(node);
    await handleSupport(node, '11');
  } else if (step === 2 || step === 5 || step === 7) {
    const node = choices.find((c) => c.type === 'skirmish' || c.type === 'elite') ?? choices[0];
    await enterRoom(node);
    await waitScreen('combat');
    await N('autoWinCombat');
    await waitScreen('next');
  } else if (step === 3 || step === 6) {
    const node = choices.find((c) => c.type === 'shrine' || c.type === 'forge') ?? choices[0];
    seenEvents.add(node.type);
    await enterRoom(node);
    await handleEvent(node, node.type === 'shrine' ? '12b' : '12d');
  } else if (step === 4) {
    const node = choices.find((c) => c.type === 'warden') ?? choices[0];
    await enterRoom(node);
    await waitScreen('combat');
    await page.waitForTimeout(1150);
    await shot('13b-warden-start', 100);
    await N('autoPlayCombat', 1300);
    await shot('13c-warden-fight', 120);
    await N('autoWinCombat');
    await waitScreen('next');
    await shot('13d-warden-reward', 300);
    await pickReward();
  } else if (step === 8) {
    const node = choices.find((c) => c.type === 'boss') ?? choices[0];
    await enterRoom(node);
    await waitScreen('combat');
    await page.waitForTimeout(1200);
    await shot('14-boss-start', 100);
    await N('autoPlayCombat', 1700);
    await shot('15-boss-fight');
    await N('autoPlayCombat', 2200);
    await shot('16-boss-fight-2');
    await N('autoWinCombat');
    await waitScreen('results');
    await page.waitForTimeout(400);
    await shot('17-victory');
  }
}

// Capture the other support type in a quick second run if only one was seen.
if (!(seenSupports.has('supply') && seenSupports.has('refuge'))) {
  for (const seed of ['QA-WIN-2', 'QA-WIN-3', 'QA-WIN-4', 'QA-WIN-5', 'QA-WIN-6', 'QA-WIN-7', 'QA-WIN-8', 'QA-WIN-9']) {
    await N('startRun', { seed, style: 'street', ascension: 0, skipIntro: true });
    await waitScreen('map');
    await page.locator('.map-node.is-available').first().click();
    await waitScreen('combat');
    await N('autoWinCombat');
    await waitScreen('next');
    await pickReward();
    const choices = await N('currentChoices');
    const wanted = seenSupports.has('supply') ? 'refuge' : 'supply';
    const node = choices.find((c) => c.type === wanted);
    if (!node) continue;
    await enterRoom(node);
    await handleSupport(node, '18');
    break;
  }
}
const end = await S();
console.log('end', JSON.stringify({ screen: end.screen, result: end.run?.result, errors: end.errors, consoleErrors: errors.slice(0, 5), seenSupports: [...seenSupports], seenEvents: [...seenEvents] }));
await browser.close();
if (errors.length) process.exitCode = 1;
