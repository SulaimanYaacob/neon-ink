import { test, expect, type Page } from '@playwright/test';
import {
  openGame, getState, startDebugRun, enterFirstCombat, waitForScreen, currentChoices,
} from './helpers';

async function mapChoices(page: Page) {
  return currentChoices(page);
}

/** Auto-win regular combat nodes for fast flow tests (combat itself is covered by the bot test). */
async function autoWinCurrentCombatAndAdvance(page: Page): Promise<string> {
  await page.evaluate(() => (window as any).__NEONINK__.autoWinCombat());
  await page.waitForFunction(() => ['reward', 'results'].includes((window as any).__NEONINK__.getState().screen));
  let screen = (await getState(page)).screen;
  if (screen === 'reward') {
    await page.evaluate(() => (window as any).__NEONINK__.autoPickReward());
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().screen === 'map');
    screen = 'map';
  }
  return screen;
}

test.describe('Roguelike systems & meta', () => {
  test('Hideout unlocks: buy Flow, pick it in style select, seed run starts with Flow stats; Ascension gated until first win', async ({ page }) => {
    const errors = await openGame(page);
    await page.evaluate(() => (window as any).__NEONINK__.setMarks(30));
    await page.evaluate(() => (window as any).__NEONINK__.setSeenIntro(true));
    await page.locator('[data-act="open-hideout"]').click();
    await expect(page.locator('.unlock-card')).toHaveCount(8);
    await expect(page.locator('[data-act="buy-unlock"][data-unlock="style_flow"]')).toBeEnabled();
    await expect(page.locator('[data-act="buy-unlock"][data-unlock="style_ink"]')).toBeEnabled();
    await page.locator('[data-act="buy-unlock"][data-unlock="style_flow"]').click();
    let st = await getState(page);
    expect(st.meta.unlocks).toContain('style_flow');
    expect(st.meta.inkMarks).toBe(0);
    // With 0 marks left, the other 30-mark style unlock is now unaffordable/disabled.
    await expect(page.locator('[data-act="buy-unlock"][data-unlock="style_ink"]')).toBeDisabled();
    await expect(page.locator('.unlock-card.is-owned')).toHaveCount(1);
    await page.locator('[data-act="go-title"]').click();

    await page.locator('[data-act="open-style"]').click();
    await expect(page.locator('.style-card[data-style="flow"]')).toBeEnabled();
    await expect(page.locator('.style-card[data-style="ink"]')).toBeDisabled();
    // Ascension locked before first win
    await expect(page.locator('[data-act="select-asc"][data-asc="1"]')).toBeDisabled();
    await page.locator('.style-card[data-style="flow"]').click();
    await expect(page.locator('.style-card[data-style="flow"]')).toHaveClass(/is-selected/);
    await page.locator('#seed-input').fill('STYLE-FLOW-1');
    await page.locator('[data-act="begin-run"]').click();
    await waitForScreen(page, 'map');
    st = await getState(page);
    expect(st.run.style).toBe('flow');
    expect(st.run.maxHp).toBe(90);
    expect(st.run.hp).toBe(90);
    expect(st.run.seed).toBe('STYLE-FLOW-1');

    // With a win recorded, all Ascension levels become available.
    await page.evaluate(() => (window as any).__NEONINK__.unlockAll());
    await page.goto('/?test=1');
    await page.waitForFunction(() => (window as any).__NEONINK__?.getState().ready === true);
    await page.locator('[data-act="open-style"]').click();
    await expect(page.locator('[data-act="select-asc"][data-asc="5"]')).toBeEnabled();
    await page.locator('[data-act="select-asc"][data-asc="3"]').click();
    await expect(page.locator('[data-act="select-asc"][data-asc="3"]')).toHaveClass(/is-active/);
    await expect(page.locator('.style-side')).toContainText('Ink Pressure III');
    // Unlockable tag appears in tag card when unlocked
    st = await getState(page);
    expect(st.meta.unlocks.length).toBe(8);
    expect(errors).toEqual([]);
  });

  test('support rooms: shop purchases, refuge rest/meditate, Fresh Coat, rewards and boss victory through the UI', async ({ page }) => {
    const errors = await openGame(page);
    await page.evaluate(() => (window as any).__NEONINK__.setSeenIntro(true));
    await page.evaluate(() => (window as any).__NEONINK__.startRun({ seed: 'E2E-SUPPORT-1', style: 'street', ascension: 0, skipIntro: true }));
    await waitForScreen(page, 'map');
    let shopSeen = 0;
    let refugeSeen = 0;
    let boughtTag = false;

    for (let step = 0; step <= 5; step++) {
      const choices = await mapChoices(page);
      expect(choices.length).toBeGreaterThan(0);
      // Rooms 2, 4, 6 (indices 1, 3, 5) offer a support room. Take every support room to guarantee both types.
      const support = choices.find((c) => c.type === 'supply' || c.type === 'refuge');
      const combat = choices.find((c) => c.type === 'skirmish') ?? choices.find((c) => c.type === 'elite');
      const pick = step % 2 === 1 && support ? support : (combat ?? choices[0]!);

      if (pick.type === 'supply') {
        await page.evaluate(() => (window as any).__NEONINK__.setChroma(300));
        await page.evaluate(() => { const s = (window as any).__NEONINK__.getState(); (window as any).__NEONINK__.setHp(Math.max(30, s.run.hp - 40)); });
      }
      if (pick.type === 'refuge') {
        await page.evaluate(() => { const s = (window as any).__NEONINK__.getState(); (window as any).__NEONINK__.setHp(Math.max(10, Math.floor(s.run.maxHp * 0.4))); });
      }
      const beforeHp = (await getState(page)).run.hp;
      const beforeTags = Object.values((await getState(page)).run.tags).reduce((a: number, b: any) => a + b, 0) as number;
      await page.locator(`.map-node.is-available[data-node="${pick.id}"]`).click();

      if (pick.type === 'skirmish' || pick.type === 'elite') {
        await waitForScreen(page, 'combat');
        const res = await page.evaluate(() => (window as any).__NEONINK__.autoWinCombat());
        expect(res).toBe(true);
        await page.waitForFunction(() => ['reward', 'results'].includes((window as any).__NEONINK__.getState().screen));
        await expect(page.locator('.reward-grid .tag-card')).toHaveCount(3);
        const tag = await page.locator('.reward-grid .tag-card').first().getAttribute('data-tag');
        await page.locator('.reward-grid .tag-card').first().click();
        await waitForScreen(page, 'map');
        const st = await getState(page);
        expect(st.run.tags[tag!]).toBeGreaterThanOrEqual(1);
        expect(st.run.nextStep).toBe(step + 1);
      } else if (pick.type === 'supply') {
        await waitForScreen(page, 'shop');
        shopSeen++;
        await expect(page.locator('.shop-grid .offer-card')).toHaveCount(3);
        const offers = (await getState(page)).run.shop.offers as any[];
        const tagOffer = offers.find((o) => o.kind === 'tag');
        expect(tagOffer).toBeTruthy();
        // Buy the Ink Tag offer
        await page.locator('.offer-card button[data-offer="tag-offer"]').click();
        await expect(page.locator('.offer-card button[data-offer="tag-offer"]')).toBeDisabled();
        let st = await getState(page);
        expect(st.run.tags[tagOffer.tagId]).toBeGreaterThanOrEqual(1);
        expect(st.run.chroma).toBeLessThan(300);
        boughtTag = true;
        // Buy heal if hurt and affordable
        const healBtn = page.locator('.offer-card button[data-offer="heal-offer"]');
        if (await healBtn.isEnabled()) {
          const hpBefore = st.run.hp;
          await healBtn.click();
          st = await getState(page);
          expect(st.run.hp).toBeGreaterThan(hpBefore);
        }
        await page.locator('[data-act="leave-shop"]').click();
        await waitForScreen(page, 'map');
        st = await getState(page);
        expect(st.run.nextStep).toBe(step + 1);
      } else if (pick.type === 'refuge') {
        await waitForScreen(page, 'refuge');
        refugeSeen++;
        await expect(page.locator('.choice-card')).toHaveCount(2);
        // At the first refuge with low HP, rest; at later ones prefer meditate for a tag.
        const canRest = await page.locator('[data-act="refuge-rest"]').isEnabled();
        if (canRest) {
          await page.locator('[data-act="refuge-rest"]').click();
        } else {
          await page.locator('[data-act="refuge-meditate"]').click();
        }
        await waitForScreen(page, 'map');
        const st = await getState(page);
        expect(st.run.nextStep).toBe(step + 1);
        if (canRest) expect(st.run.hp).toBeGreaterThan(beforeHp);
        else expect(Object.values(st.run.tags).reduce((a: number, b: any) => a + b, 0)).toBeGreaterThan(beforeTags);
      }
    }

    expect(shopSeen).toBeGreaterThanOrEqual(1);
    expect(refugeSeen).toBeGreaterThanOrEqual(1);
    expect(boughtTag).toBe(true);

    // Boss is now the only available node
    const choices = await mapChoices(page);
    expect(choices.map((c) => c.type)).toEqual(['boss']);
    await expect(page.locator('.map-node.is-available[data-node="boss-curator"]')).toBeVisible();
    await page.locator('.map-node.is-available[data-node="boss-curator"]').click();
    await waitForScreen(page, 'combat');
    await expect(page.locator('#hud-boss')).toBeVisible();
    await expect(page.locator('#hud-boss')).toContainText('THE CURATOR');
    await page.evaluate(() => (window as any).__NEONINK__.autoWinCombat());
    await waitForScreen(page, 'results');
    await expect(page.locator('.result-banner')).toHaveClass(/is-win/);
    await expect(page.locator('.result-banner')).toContainText('COLOR RESTORED');
    await expect(page.locator('.path-list')).toContainText('The Curator');
    const st = await getState(page);
    expect(st.run.result).toBe('victory');
    expect(st.meta.wins).toBe(1);
    expect(st.meta.bestTimeMs).not.toBeNull();
    expect(st.run.marksAwarded).toBeGreaterThan(15);
    expect(await page.evaluate(() => (window as any).__NEONINK__.getSavedRun())).toBeNull();
    // Results → Hideout shows the marks and the win-unlocked Ascension path
    await page.locator('.result-actions [data-act="results-hideout"]').click();
    await expect(page.locator('.screen-title')).toContainText('INK MARKS');
    await expect(page.locator('.screen-head')).toContainText(`${st.meta.inkMarks} Ink Marks`);
    expect(errors).toEqual([]);
    expect(st.errors).toEqual([]);
  });

  test('defeat, abandoned run from map, and abandoned run from pause all produce a results report', async ({ page }) => {
    const errors = await openGame(page);
    // Defeat by standing still in combat
    await startDebugRun(page, { seed: 'E2E-DEATH-1', skipIntro: true });
    await enterFirstCombat(page);
    await page.evaluate(() => (window as any).__NEONINK__.advanceTime(60000));
    await waitForScreen(page, 'results');
    await expect(page.locator('.result-banner')).toHaveClass(/is-loss/);
    await expect(page.locator('.result-banner')).toContainText('INKED OUT');
    let st = await getState(page);
    expect(st.run.result).toBe('defeat');
    expect(st.meta.runs).toBe(1);
    expect(st.meta.wins).toBe(0);
    expect(await page.evaluate(() => (window as any).__NEONINK__.getSavedRun())).toBeNull();
    await page.locator('.result-actions [data-act="results-title"]').click();
    await expect(page.locator('[data-act="continue-run"]')).toHaveCount(0);

    // Abandon from map (two-step)
    await startDebugRun(page, { seed: 'E2E-ABANDON-MAP', skipIntro: true });
    await page.locator('[data-act="abandon-run"]').click();
    await expect(page.locator('[data-act="abandon-run"]')).toContainText('Confirm Abandon');
    await page.keyboard.press('Escape'); // cancels arming
    await expect(page.locator('[data-act="abandon-run"]')).toContainText('Abandon Run');
    await page.locator('[data-act="abandon-run"]').click();
    await page.locator('[data-act="abandon-run"]').click();
    await waitForScreen(page, 'results');
    await expect(page.locator('.result-banner')).toContainText('RUN ABANDONED');
    st = await getState(page);
    expect(st.meta.runs).toBe(2);
    expect(st.run.result).toBe('defeat');

    // Abandon from pause (two-step)
    await page.locator('.result-actions [data-act="results-title"]').click();
    await startDebugRun(page, { seed: 'E2E-ABANDON-PAUSE', skipIntro: true });
    await enterFirstCombat(page);
    await page.waitForTimeout(150);
    await page.keyboard.press('Escape');
    await expect(page.locator('.pause-panel')).toBeVisible();
    await page.locator('[data-act="pause-abandon"]').click();
    await expect(page.locator('[data-act="pause-abandon"]')).toContainText('Confirm Abandon');
    await page.locator('[data-act="pause-abandon"]').click();
    await waitForScreen(page, 'results');
    await expect(page.locator('.result-banner')).toContainText('RUN ABANDONED');
    st = await getState(page);
    expect(st.meta.runs).toBe(3);
    expect(st.paused).toBe(false);
    expect(st.errors).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('bot completes a full run through real combat inputs and UI choices (seed QA-WIN-1, all unlocks)', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await openGame(page);
    await page.evaluate(() => {
      const n = (window as any).__NEONINK__;
      n.unlockAll();
      n.startRun({ seed: 'QA-WIN-1', style: 'street', ascension: 0, skipIntro: true });
    });
    await waitForScreen(page, 'map');

    const preferredTags = [
      'thick_skin', 'second_wind', 'fresh_coat', 'vampiric_ink', 'heavy_line', 'one_two', 'quick_dry', 'echo_jab',
      'aftershock', 'big_burst', 'stain', 'phantom_mark', 'splat_dash', 'skyline', 'slick_steps', 'ghost_step',
      'lingering_color', 'paint_blood', 'last_stroke', 'tough_hide', 'chromatic_echo', 'ricochet_ink', 'double_step', 'overflow',
      'steady_drip',
    ];
    const pickTag = (choices: string[], hpRatio: number): string => {
      const defensive = ['thick_skin', 'second_wind', 'fresh_coat', 'vampiric_ink', 'tough_hide', 'steady_drip'];
      const order = hpRatio < 0.55 ? [...defensive, ...preferredTags] : preferredTags;
      for (const id of order) if (choices.includes(id)) return id;
      return choices[0]!;
    };

    const visited: string[] = [];
    for (let guard = 0; guard < 30; guard++) {
      const st = await getState(page);
      if (st.screen === 'results') break;
      if (st.screen === 'reward') {
        const c = st.run.reward.choices as string[];
        const pick = pickTag(c, st.run.hp / st.run.maxHp);
        await page.locator(`.tag-card[data-tag="${pick}"]`).click();
        await waitForScreen(page, 'map');
        continue;
      }
      if (st.screen !== 'map') throw new Error(`Unexpected screen ${st.screen}`);
      const choices = await mapChoices(page);
      const hpRatio = st.run.hp / st.run.maxHp;
      const tagsCount = Object.values(st.run.tags as Record<string, number>).reduce((a, b) => a + b, 0);
      const boss = choices.find((c) => c.type === 'boss');
      const elite = choices.find((c) => c.type === 'elite');
      const skirmish = choices.find((c) => c.type === 'skirmish');
      const support = choices.find((c) => c.type === 'refuge' || c.type === 'supply');
      let pick = choices[0]!;
      if (boss) pick = boss;
      else if (support && hpRatio < 0.62 && (support.type === 'refuge' || st.run.chroma >= 30)) pick = support;
      else if (elite && hpRatio > 0.72 && tagsCount >= 2) pick = elite;
      else if (skirmish) pick = skirmish;
      else if (elite) pick = elite;
      else if (support) pick = support;
      visited.push(pick.id);
      await page.locator(`.map-node.is-available[data-node="${pick.id}"]`).click();
      const now = await page.evaluate(() => (window as any).__NEONINK__.getState().screen);
      if (now === 'combat') {
        const res = await page.evaluate(() => (window as any).__NEONINK__.autoPlayCombat(180000));
        expect(res.ended).toBe(true);
        expect(res.victory).toBe(true);
        await page.waitForFunction(() => ['reward', 'results'].includes((window as any).__NEONINK__.getState().screen));
      } else if (now === 'shop') {
        // Buy heal if hurt, then any affordable tag, then leave.
        for (let k = 0; k < 4; k++) {
          const shop = await getState(page);
          const offers = (shop.run.shop.offers as any[]).filter((o: any) => !o.sold);
          const target = offers
            .sort((a: any, b: any) => (b.kind === 'heal' ? 100 : b.kind === 'tag' ? 60 : 30) - (a.kind === 'heal' ? 100 : a.kind === 'tag' ? 60 : 30))
            .find((o: any) => o.price <= shop.run.chroma && (o.kind !== 'heal' || shop.run.hp < shop.run.maxHp));
          if (!target) break;
          await page.locator(`.offer-card button[data-offer="${target.id}"]:not([disabled])`).click();
          await page.waitForTimeout(40);
        }
        await page.locator('[data-act="leave-shop"]').click();
        await waitForScreen(page, 'map');
      } else if (now === 'refuge') {
        const hpNow = (await getState(page)).run;
        if (hpNow.hp < hpNow.maxHp * 0.65) await page.locator('[data-act="refuge-rest"]').click();
        else await page.locator('[data-act="refuge-meditate"]').click();
        await waitForScreen(page, 'map');
      }
    }

    await waitForScreen(page, 'results');
    await expect(page.locator('.result-banner')).toHaveClass(/is-win/);
    await expect(page.locator('.result-banner')).toContainText('COLOR RESTORED');
    const st = await getState(page);
    expect(st.run.result).toBe('victory');
    expect(st.run.path.length).toBe(7);
    expect(st.run.path[6].type).toBe('boss');
    // unlockAll seeded 1 win (to unlock Ascension); this victory raises it to 2.
    expect(st.meta.wins).toBe(2);
    expect(st.run.marksAwarded).toBeGreaterThanOrEqual(30);
    expect(visited.length).toBeGreaterThanOrEqual(4);
    await expect(page.locator('.result-actions [data-act="results-again"]')).toBeVisible();
    await page.locator('.result-actions [data-act="results-again"]').click();
    await expect(page.locator('.style-layout')).toBeVisible();
    // Run Again remembers the style and now offers Ascension
    await expect(page.locator('.style-card[data-style="street"]')).toHaveClass(/is-selected/);
    await expect(page.locator('[data-act="select-asc"][data-asc="5"]')).toBeEnabled();
    expect(st.errors).toEqual([]);
    expect(errors).toEqual([]);
  });
});
