// Quick visual QA helper: launches Chromium, loads the dev server, and takes screenshots.
// Usage: node tools/dev-shot.mjs <scenario> [outDir]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const scenario = process.argv[2] ?? 'title';
const outDir = process.argv[3] ?? 'test-results/shots';
fs.mkdirSync(outDir, { recursive: true });
const URL = process.env.GAME_URL ?? 'http://127.0.0.1:5173/?test=1';

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`);
});
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));

async function shot(name) {
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(outDir, `${name}.png`) });
  console.log('saved', path.join(outDir, `${name}.png`));
}

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__NEONINK__?.getState().ready === true, null, { timeout: 30000 }).catch(async (e) => {
  console.log('READY TIMEOUT', e.message);
  console.log(logs.join('\n'));
  await shot('boot-fail');
  await browser.close();
  process.exit(1);
});
await page.waitForTimeout(500);

if (scenario === 'title') {
  await shot('title');
} else if (scenario === 'flow') {
  await shot('01-title');
  await page.evaluate(() => window.__NEONINK__.unlockAll());
  await page.waitForTimeout(3200);
  await page.evaluate(() => window.__NEONINK__.startRun({ seed: 'QA-SEED', style: 'street', skipIntro: true }));
  await page.waitForTimeout(400);
  await shot('02-map');
  await page.locator('.map-node.is-available').first().click();
  await page.waitForTimeout(600);
  await shot('03-combat');
  const res = await page.evaluate(() => window.__NEONINK__.autoPlayCombat(60000));
  console.log('autoPlay', JSON.stringify(res));
  await page.waitForTimeout(500);
  await shot('04-next');
  await page.evaluate(() => window.__NEONINK__.autoPickReward());
  await page.waitForTimeout(300);
  await shot('04b-next-unlocked');
  console.log('state', JSON.stringify(await page.evaluate(() => { const s = window.__NEONINK__.getState(); return { screen: s.screen, sim: s.sim, run: s.run && { hp: s.run.hp, ink: s.run.ink, nextStep: s.run.nextStep, reward: s.run.reward }, errors: s.errors }; })).slice(0, 2000));
} else if (scenario === 'screens') {
  await page.evaluate(() => window.__NEONINK__.unlockAll());
  await page.waitForTimeout(3000);
  await page.locator('[data-act="open-style"]').click();
  await shot('05-style');
  await page.locator('[data-act="go-title"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-act="open-hideout"]').click();
  await shot('06-hideout');
  await page.locator('[data-act="go-title"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-act="open-settings-title"]').click();
  await shot('07-settings');
} else if (scenario === 'combat') {
  // Jump straight into a specific encounter and take real-time screenshots while the bot plays.
  await page.evaluate(() => { window.__NEONINK__.unlockAll(); window.__NEONINK__.startRun({ seed: 'QA-BOSS', style: 'ink', skipIntro: true }); });
  await page.waitForTimeout(300);
  // Fast-forward the map via debug auto-wins until the boss node is next.
  for (let i = 0; i < 10; i++) {
    const st = await page.evaluate(() => { const s = window.__NEONINK__.getState(); return { screen: s.screen, nextStep: s.run?.nextStep, choices: window.__NEONINK__.currentChoices() }; });
    if (!st.choices || st.choices.length === 0) break;
    if (st.choices.some((c) => c.type === 'boss')) break;
    if (st.screen === 'next' && st.run?.reward) {
      await page.evaluate(() => window.__NEONINK__.autoPickReward());
      await page.waitForTimeout(150);
    }
    if (st.screen === 'map' || st.screen === 'next') {
      const combatChoice = st.choices.find((c) => c.type === 'skirmish' || c.type === 'elite') ?? st.choices[0];
      const el = page.locator(`.map-node.is-available[data-node="${combatChoice.id}"]`);
      if (await el.count() === 0) break;
      await el.click();
      await page.waitForTimeout(150);
      const after = await page.evaluate(() => window.__NEONINK__.getState().screen);
      if (after === 'combat') {
        await page.evaluate(() => window.__NEONINK__.autoWinCombat());
        await page.waitForTimeout(150);
      }
      if (await page.evaluate(() => window.__NEONINK__.getState().screen === 'next')) {
        await page.evaluate(() => window.__NEONINK__.autoPickReward());
        await page.waitForTimeout(150);
      }
    }
  }
  console.log('before boss', JSON.stringify(await page.evaluate(() => { const s = window.__NEONINK__.getState(); return { screen: s.screen, nextStep: s.run?.nextStep, choices: window.__NEONINK__.currentChoices() }; })));
  await page.waitForTimeout(300);
  await shot('08-boss-map');
  const bossBtn = page.locator('.map-node.is-available[data-node="boss-curator"]');
  if (await bossBtn.count() > 0) {
    await bossBtn.click();
    await page.waitForTimeout(900);
    await shot('09-boss-start');
    const r1 = await page.evaluate(() => window.__NEONINK__.advanceTime(600, { moveX: 0.3, moveY: 0 }));
    await shot('10-boss-fight');
  }
}

console.log('logs:', logs.slice(0, 20).join('\n') || '(none)');
console.log('state:', JSON.stringify(await page.evaluate(() => { const s = window.__NEONINK__.getState(); return { screen: s.screen, ready: s.ready, fps: s.avgFps, errors: s.errors }; })));
await browser.close();
