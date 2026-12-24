// Full-run automated playtest / balance soak tool.
// Drives the real UI for map/shop/reward choices and uses the in-page heuristic bot for combat
// (through the same simulation input frames a player's controller would produce).
//
// Usage: node tools/bot-run.mjs [--seed=QA-1] [--style=street] [--asc=0] [--unlockAll] [--shots] [--verbose]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? true];
}));
const seed = String(args.seed ?? 'QA-BOT');
const style = String(args.style ?? 'street');
const asc = Number(args.asc ?? 0);
const unlockAll = !!args.unlockAll;
const verbose = !!args.verbose;
const wantShots = !!args.shots;
const maxRunMs = Number(args.maxMs ?? 200000);
const shotDir = `test-results/bot/${seed.replace(/[^A-Za-z0-9_-]/g, '_')}-${style}-a${asc}`;
if (wantShots) fs.mkdirSync(shotDir, { recursive: true });

const URL = process.env.GAME_URL ?? 'http://127.0.0.1:5173/?test=1';

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));

async function shot(name) {
  if (!wantShots) return;
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shotDir, `${name}.png`) });
}

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__NEONINK__?.getState().ready === true, null, { timeout: 30000 });

if (unlockAll) {
  await page.evaluate(() => window.__NEONINK__.unlockAll());
  await page.waitForTimeout(150);
}
await page.evaluate(({ seed, style, asc }) => window.__NEONINK__.startRun({ seed, style, ascension: asc, skipIntro: true }), { seed, style, asc });
await page.waitForTimeout(200);

const report = { seed, style, asc, unlockAll, events: [], final: null, combatLog: [] };
const preferredTags = [
  'thick_skin', 'second_wind', 'fresh_coat', 'vampiric_ink', 'heavy_line', 'one_two', 'quick_dry', 'echo_jab',
  'aftershock', 'big_burst', 'stain', 'phantom_mark', 'splat_dash', 'skyline', 'slick_steps', 'ghost_step',
  'lingering_color', 'paint_blood', 'last_stroke', 'tough_hide', 'chromatic_echo', 'ricochet_ink', 'double_step', 'overflow',
  'steady_drip',
];
const pickTag = (choices, hpRatio) => {
  const defensive = ['thick_skin', 'second_wind', 'fresh_coat', 'vampiric_ink', 'tough_hide', 'steady_drip'];
  const order = hpRatio < 0.55 ? [...defensive, ...preferredTags] : preferredTags;
  for (const id of [...new Set(order)]) if (choices.includes(id)) return id;
  return choices[0];
};

for (let iter = 0; iter < 40; iter++) {
  const st = await page.evaluate(() => {
    const s = window.__NEONINK__.getState();
    return { screen: s.screen, run: s.run ? { hp: s.run.hp, maxHp: s.run.maxHp, chroma: s.run.chroma, nextStep: s.run.nextStep, rerolls: s.run.rerolls, reward: s.run.reward, tags: s.run.tags, ink: s.run.ink, path: s.run.path, result: s.run.result, marks: s.run.marksAwarded, style: s.run.style, ascension: s.run.ascension } : null, choices: window.__NEONINK__.currentChoices(), sim: s.sim, errors: s.errors };
  });
  if (st.screen === 'results') {
    report.final = { screen: 'results', result: st.run?.result, victory: st.run?.result === 'victory', hp: st.run?.hp, maxHp: st.run?.maxHp, marks: st.run?.marks, rooms: st.run?.path?.length, run: st.run };
    await shot('results');
    break;
  }
  if (st.screen === 'map') {
    const choices = st.choices;
    if (!choices.length) { report.final = { screen: 'map', stuck: true }; break; }
    const hpRatio = st.run ? st.run.hp / st.run.maxHp : 1;
    const tagsCount = st.run ? Object.values(st.run.tags).reduce((a, b) => a + b, 0) : 0;
    const isBoss = choices.some((c) => c.type === 'boss');
    let choice;
    if (isBoss) choice = choices[0];
    else {
      // Prefer an elite when healthy and already have a couple of tags; otherwise skirmish.
      const elite = choices.find((c) => c.type === 'elite');
      const skirmish = choices.find((c) => c.type === 'skirmish');
      const refuge = choices.find((c) => c.type === 'refuge');
      const supply = choices.find((c) => c.type === 'supply');
      const support = refuge ?? supply;
      // Low on health: take a support room if one is on offer.
      if (support && hpRatio < 0.62 && (refuge || (st.run?.chroma ?? 0) >= 30)) choice = support;
      else if (elite && hpRatio > 0.72 && tagsCount >= 2) choice = elite;
      else if (skirmish) choice = skirmish;
      else if (elite) choice = elite;
      else choice = support ?? choices[0];
    }
    report.events.push(`ROOM ${st.run?.nextStep}: choose ${choice.id}`);
    if (wantShots) await shot(`map-${st.run?.nextStep}`);
    await page.locator(`.map-node.is-available[data-node="${choice.id}"]`).click();
    await page.waitForTimeout(120);
    const now = await page.evaluate(() => window.__NEONINK__.getState().screen);
    if (now === 'combat') {
      const before = await page.evaluate(() => { const s = window.__NEONINK__.getState().sim; return { timeMs: s?.timeMs ?? 0, hp: s?.player.hp, node: window.__NEONINK__.getState().activeNode }; });
      if (wantShots) await shot(`combat-${st.run?.nextStep}-start`);
      const res = await page.evaluate((maxMs) => window.__NEONINK__.autoPlayCombat(maxMs), maxRunMs);
      const afterState = await page.evaluate(() => { const s = window.__NEONINK__.getState(); return { screen: s.screen, run: s.run ? { hp: s.run.hp, ink: s.run.ink, nextStep: s.run.nextStep, reward: s.run.reward } : null, errors: s.errors }; });
      report.combatLog.push({ node: choice.id, type: choice.type, ...res, errors: afterState.errors.length });
      report.events.push(`  combat ${choice.id}: ended=${res.ended} victory=${res.victory} hp=${afterState.run?.hp ?? 0} time=${(res.elapsedMs / 1000).toFixed(1)}s screen=${res.screen}`);
      if (wantShots) await shot(`combat-${st.run?.nextStep}-end`);
      if (!res.ended) {
        report.final = { screen: 'combat', timeout: true, state: afterState };
        break;
      }
      if (afterState.screen === 'reward') {
        const choices2 = afterState.run.reward.choices;
        const pick = pickTag(choices2, afterState.run.hp / afterState.run.maxHp);
        report.events.push(`  pick reward: ${pick} (from ${choices2.join(', ')})`);
        if (wantShots) await shot(`reward-${st.run?.nextStep}`);
        await page.locator(`.tag-card[data-tag="${pick}"]`).click();
        await page.waitForTimeout(160);
      }
    } else if (now === 'shop') {
      if (wantShots) await shot(`shop-${st.run?.nextStep}`);
      // buy useful offers greedily
      for (let k = 0; k < 4; k++) {
        const shopSt = await page.evaluate(() => {
          const s = window.__NEONINK__.getState();
          const offers = s.run?.shop?.offers ?? [];
          return { hp: s.run?.hp, maxHp: s.run?.maxHp, chroma: s.run?.chroma, offers };
        });
        const btn = page.locator('.offer-card button[data-act="buy-offer"]:not([disabled])');
        if (await btn.count() === 0) break;
        // pre-sort by clicking the first affordable offer; prioritize heal when hurt
        const priority = shopSt.offers
          .filter((o) => !o.sold)
          .sort((a, b) => {
            const score = (o) => o.kind === 'heal' ? (shopSt.hp < shopSt.maxHp * 0.65 ? 100 : 10) : o.kind === 'tag' ? 60 : 30;
            return score(b) - score(a);
          });
        const target = priority.find((o) => o.price <= shopSt.chroma && (o.kind !== 'heal' || shopSt.hp < shopSt.maxHp));
        if (!target) break;
        const loc = page.locator(`.offer-card button[data-offer="${target.id}"]:not([disabled])`);
        if (await loc.count() === 0) break;
        await loc.click();
        await page.waitForTimeout(100);
      }
      await page.locator('[data-act="leave-shop"]').click();
      await page.waitForTimeout(150);
    } else if (now === 'refuge') {
      if (wantShots) await shot(`refuge-${st.run?.nextStep}`);
      const hpNow = await page.evaluate(() => { const s = window.__NEONINK__.getState().run; return { hp: s.hp, maxHp: s.maxHp }; });
      if (hpNow.hp < hpNow.maxHp * 0.65) await page.locator('[data-act="refuge-rest"]').click();
      else await page.locator('[data-act="refuge-meditate"]').click();
      await page.waitForTimeout(160);
    }
  } else if (st.screen === 'reward') {
    await page.evaluate(() => window.__NEONINK__.autoPickReward());
    await page.waitForTimeout(160);
  } else if (st.screen === 'combat') {
    const res = await page.evaluate((maxMs) => window.__NEONINK__.autoPlayCombat(maxMs), maxRunMs);
    report.events.push(`  resumed combat: ${JSON.stringify({ ended: res.ended, victory: res.victory, screen: res.screen })}`);
    if (res.screen === 'reward') { await page.evaluate(() => window.__NEONINK__.autoPickReward()); await page.waitForTimeout(150); }
  } else {
    report.final = { screen: st.screen, unexpected: true };
    break;
  }
}

const state = await page.evaluate(() => { const s = window.__NEONINK__.getState(); return { screen: s.screen, meta: s.meta, errors: s.errors, run: s.run ? { hp: s.run.hp, maxHp: s.run.maxHp, nextStep: s.run.nextStep, result: s.run.result, marksAwarded: s.run.marksAwarded, stats: s.run.stats, tags: s.run.tags, path: s.run.path } : null }; });
report.finalState = state;
report.consoleErrors = logs;
console.log(JSON.stringify(report, null, verbose ? 2 : 2));
await browser.close();
