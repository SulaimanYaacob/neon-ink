// Endless Depths (Slice B) visual QA / documentation screenshot pass.
// Captures the Title entry, Endless style select, opening draft, depth Next hub + affix pills,
// Cash Out (armed + results), Hideout depth gates + Cinder Pact toggle, Warden/Ascendant floors,
// Ember/Cinder HUD, death results, story-victory Descend and the Bestiary Ascendant entry.
// Usage: node tools/visual-qa-endless.mjs [outDir]   (dev server on http://127.0.0.1:5173)
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2] ?? 'test-results/visual-endless';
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
const waitScreen = (s, timeout = 15000) => page.waitForFunction((name) => window.__NEONINK__.getState().screen === name, s, { timeout });
const waitRewardPicked = () => page.waitForFunction(() => window.__NEONINK__.getState().run?.reward === null, null, { timeout: 8000 });
async function reloadReady() {
  await page.goto('http://127.0.0.1:5173/?test=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__NEONINK__?.getState().ready === true, null, { timeout: 30000 });
}

/** Clear ordinary/forced Endless rooms via debug auto-win until `targetCleared` depths are banked (and reward picked). */
async function clearEndlessDepths(targetCleared) {
  for (let guard = 0; guard < 90; guard++) {
    const st = await S();
    if (st.screen === 'results' || st.run?.mode !== 'endless') return;
    if (st.screen === 'next') {
      if (st.run.endless && st.run.path.length >= targetCleared && !st.run.reward) return;
      if (st.run.reward) {
        await page.locator('.next-reward-grid .tag-card').first().click();
        await waitRewardPicked();
        continue;
      }
      const choices = await N('currentChoices');
      const pick = choices.find((c) => ['skirmish', 'elite', 'warden', 'boss'].includes(c.type)) ?? choices[0];
      await page.locator(`.next-node.is-available[data-node="${pick.id}"]`).click();
      await page.waitForTimeout(150);
      continue;
    }
    if (st.screen === 'map') {
      await page.locator('.map-node.is-available').first().click();
      await page.waitForTimeout(150);
      continue;
    }
    if (st.screen === 'combat') {
      await N('autoWinCombat');
      await page.waitForFunction(() => ['next', 'results'].includes(window.__NEONINK__.getState().screen), null, { timeout: 15000 });
      continue;
    }
    if (st.screen === 'shop') { await page.locator('[data-act="leave-shop"]').click(); await waitScreen('next'); continue; }
    if (st.screen === 'refuge') {
      const rest = page.locator('[data-act="refuge-rest"]');
      if ((await rest.isEnabled()) && st.run.hp < st.run.maxHp) await rest.click();
      else await page.locator('[data-act="refuge-meditate"]').click();
      await waitScreen('next');
      continue;
    }
    if (st.screen === 'shrine') { await page.locator('[data-act="shrine-leave"]').click(); await waitScreen('next'); continue; }
    if (st.screen === 'forge') { await page.locator('[data-act="leave-forge"]').click(); await waitScreen('next'); continue; }
    throw new Error(`Unexpected screen ${st.screen}`);
  }
  throw new Error('clearEndlessDepths did not reach target');
}

await page.goto('http://127.0.0.1:5173/?test=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__NEONINK__?.getState().ready === true, null, { timeout: 30000 });
await N('resetAll');
await reloadReady();
await shot('20-title-endless-locked', 600);

// ── Hideout depth gates (fresh profile, 120 marks, best depth 5) ────────────
await N('setMarks', 120);
await N('setEndlessBest', 5, 4);
await page.locator('[data-act="open-hideout"]').click();
await page.waitForTimeout(300);
await shot('21-hideout-depth-gated');
await page.locator('[data-act="buy-unlock"][data-unlock="boon_cinder_pact"]').click();
await page.waitForTimeout(200);
await page.locator('[data-act="buy-unlock"][data-unlock="tag_ember_ward"]').click();
await page.waitForTimeout(200);
await page.locator('[data-act="toggle-cinder-pact"]').click();
await page.waitForTimeout(250);
await shot('22-hideout-pact-on');

// ── Title unlocked + Endless entry + opening draft ──────────────────────────
await N('unlockAll');
await N('setEndlessBest', 14, 82);
await reloadReady();
await shot('23-title-endless-unlocked', 500);
await page.locator('[data-act="open-endless"]').click();
await page.waitForTimeout(250);
await shot('24-style-select-endless');
await page.locator('#seed-input').fill('QA-ENDLESS-1');
await page.locator('[data-act="begin-endless"]').click();
await waitScreen('next');
await page.waitForTimeout(300);
await shot('25-endless-opening-draft');
await page.locator('.next-reward-grid .tag-card').first().click();
await waitRewardPicked();
await page.waitForTimeout(250);
await shot('26-endless-next-depth1');

// Walk 10 depths (incl. Warden at 5 and Ascendant Curator at 10) to Depth 11 Next.
await clearEndlessDepths(10);
let st = await S();
console.log('after walk', JSON.stringify({ screen: st.screen, depth: st.run?.endless?.depth, cleared: st.run?.path?.length, maxDepth: st.run?.endless?.maxDepth, reward: !!st.run?.reward, chroma: st.run?.chroma }));
await shot('27-endless-next-depth11', 300);
if (st.screen === 'next' && st.run?.endless?.depth === 11) {
  await page.locator('[data-act="cash-out"]').click();
  await page.waitForTimeout(250);
  await shot('28-endless-cashout-armed');
  await page.locator('[data-act="cash-out"]').click();
  await waitScreen('results');
  await page.waitForTimeout(400);
  await shot('29-endless-cashed-out');
}

// ── Forced floors: Warden (Depth 5) & Ascendant Curator (Depth 10) ──────────
await N('startEndlessRun', { seed: 'QA-ENDLESS-W', style: 'flow', ascension: 0, depth: 5 });
await waitScreen('next');
await shot('30-endless-warden-next', 300);
await page.locator('.next-node.is-available').first().click();
await waitScreen('combat');
await page.waitForTimeout(1100);
await shot('31-endless-warden-combat', 120);

await N('startEndlessRun', { seed: 'QA-ENDLESS-A', style: 'ink', ascension: 3, depth: 10 });
await waitScreen('next');
await shot('32-endless-ascendant-next', 300);
await page.locator('.next-node.is-available').first().click();
await waitScreen('combat');
await page.waitForTimeout(1250);
await shot('33-endless-ascendant-combat', 120);

// ── Ember Ward + Cinder Pact HUD (Depth 12 → Frenzy II + Iron Hide I) ───────
await N('startEndlessRun', { seed: 'QA-ENDLESS-E', style: 'street', ascension: 0, depth: 12 });
await waitScreen('next');
await N('giveTag', 'ember_ward');
let choices = await N('currentChoices');
let pick = choices.find((c) => c.type === 'skirmish' || c.type === 'elite') ?? choices[0];
await page.locator(`.next-node.is-available[data-node="${pick.id}"]`).click();
await waitScreen('combat');
await page.waitForTimeout(750);
await shot('34-endless-ember-hud', 120);

// ── Death results (half cash-out) ───────────────────────────────────────────
await N('startEndlessRun', { seed: 'QA-ENDLESS-D', style: 'flow', ascension: 0, depth: 1 });
await waitScreen('next');
await page.locator('.next-reward-grid .tag-card').first().click();
await waitRewardPicked();
choices = await N('currentChoices');
pick = choices.find((c) => c.type === 'skirmish' || c.type === 'elite') ?? choices[0];
await page.locator(`.next-node.is-available[data-node="${pick.id}"]`).click();
await waitScreen('combat');
await N('autoWinCombat');
await waitScreen('next');
await page.locator('.next-reward-grid .tag-card').first().click();
await waitRewardPicked();
choices = await N('currentChoices');
pick = choices.find((c) => c.type === 'skirmish' || c.type === 'elite') ?? choices[0];
await page.locator(`.next-node.is-available[data-node="${pick.id}"]`).click();
await waitScreen('combat');
await page.waitForFunction(() => window.__NEONINK__.getState().sim?.enemies.some((e) => !e.dead && e.state !== 'spawn'), null, { timeout: 8000 });
await N('enemyStrike', 999, { launch: false });
await waitScreen('results');
await page.waitForTimeout(500);
await shot('35-endless-death-results');

// ── Story victory → Descend (keeps the build) ───────────────────────────────
await N('startRun', { seed: 'QA-ENDLESS-STORY', style: 'ink', ascension: 0, skipIntro: true });
await waitScreen('map');
for (let guard = 0; guard < 60; guard++) {
  const cur = await S();
  if (cur.screen === 'results') break;
  if (cur.screen === 'next') {
    if (cur.run.reward) {
      await page.locator('.next-reward-grid .tag-card').first().click();
      await waitRewardPicked();
      continue;
    }
    const cs = await N('currentChoices');
    const pk = cs.find((c) => ['skirmish', 'elite', 'warden', 'boss'].includes(c.type)) ?? cs[0];
    await page.locator(`.next-node.is-available[data-node="${pk.id}"]`).click();
    await page.waitForTimeout(150);
    continue;
  }
  if (cur.screen === 'map') { await page.locator('.map-node.is-available').first().click(); await page.waitForTimeout(150); continue; }
  if (cur.screen === 'combat') {
    await N('autoWinCombat');
    await page.waitForFunction(() => ['next', 'results'].includes(window.__NEONINK__.getState().screen), null, { timeout: 15000 });
    continue;
  }
  if (cur.screen === 'shop') { await page.locator('[data-act="leave-shop"]').click(); await waitScreen('next'); continue; }
  if (cur.screen === 'refuge') {
    const rest = page.locator('[data-act="refuge-rest"]');
    if ((await rest.isEnabled()) && cur.run.hp < cur.run.maxHp) await rest.click();
    else await page.locator('[data-act="refuge-meditate"]').click();
    await waitScreen('next');
    continue;
  }
  if (cur.screen === 'shrine') { await page.locator('[data-act="shrine-leave"]').click(); await waitScreen('next'); continue; }
  if (cur.screen === 'forge') { await page.locator('[data-act="leave-forge"]').click(); await waitScreen('next'); continue; }
  throw new Error(`Unexpected screen ${cur.screen}`);
}
await page.waitForTimeout(400);
await shot('36-story-victory-descend');
await page.locator('[data-act="descend-run"]').click();
await waitScreen('next');
await page.waitForTimeout(300);
await shot('37-endless-after-descend');

// ── Bestiary: Ascendant Curator ─────────────────────────────────────────────
await N('openBestiary', 'curator_ascendant');
await page.waitForTimeout(350);
await shot('38-bestiary-ascendant');
await N('closeBestiary');

console.log('errors', JSON.stringify(errors.slice(0, 6)));
await browser.close();
if (errors.length) process.exitCode = 1;
