import { test, expect, type Page } from '@playwright/test';
import {
  openGame, getState, startDebugRun, enterFirstCombat, waitForScreen, currentChoices,
} from './helpers';

async function mapChoices(page: Page) {
  return currentChoices(page);
}

/** Pick the pending Ink Tag on the Next screen (stays on Next, unlocking the room buttons). */
async function pickNextReward(page: Page, prefer?: string[]): Promise<string | null> {
  const st = await getState(page);
  if (!st.run?.reward) return null;
  const choices = st.run.reward.choices as string[];
  let pick = choices[0]!;
  if (prefer) for (const id of prefer) if (choices.includes(id)) { pick = id; break; }
  await page.locator(`.next-reward-grid .tag-card[data-tag="${pick}"]`).click();
  await waitForScreen(page, 'next');
  return pick;
}

/** Choose a room from either the full route map (run start / continue) or the compact Next screen. */
async function chooseRoom(page: Page, nodeId: string): Promise<void> {
  const st = await getState(page);
  const sel = st.screen === 'map'
    ? `.map-node.is-available[data-node="${nodeId}"]`
    : `.next-node.is-available[data-node="${nodeId}"]`;
  await page.locator(sel).click();
}

test.describe('Roguelike systems & meta', () => {
  test('Hideout unlocks: buy Flow, pick it in style select, seed run starts with Flow stats; Ascension gated until first win', async ({ page }) => {
    const errors = await openGame(page);
    await page.evaluate(() => (window as any).__NEONINK__.setMarks(30));
    await page.evaluate(() => (window as any).__NEONINK__.setSeenIntro(true));
    await page.locator('[data-act="open-hideout"]').click();
    await expect(page.locator('.unlock-card')).toHaveCount(11);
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
    expect(st.meta.unlocks.length).toBe(11);
    expect(errors).toEqual([]);
  });

  test('compact Next screen: unlocked rooms, run saved only after a tag pick, Continue resumes on the full route map', async ({ page }) => {
    const errors = await openGame(page);
    await page.evaluate(() => (window as any).__NEONINK__.startRun({ seed: 'E2E-NEXT-1', style: 'street', ascension: 0, skipIntro: true }));
    await waitForScreen(page, 'map');
    const firstId = await page.locator('.map-node.is-available').first().getAttribute('data-node');
    await page.locator('.map-node.is-available').first().click();
    await waitForScreen(page, 'combat');
    await page.evaluate(() => (window as any).__NEONINK__.autoWinCombat());
    await waitForScreen(page, 'next');

    // Pending reward: 3 tag cards on the left, room buttons locked on the right, no saved-run snapshot yet.
    await expect(page.locator('.next-reward-grid .tag-card')).toHaveCount(3);
    expect(await page.locator('.next-node.is-locked').count()).toBeGreaterThan(0);
    const locked = page.locator('.next-node.is-locked').first();
    await expect(locked).toBeDisabled();
    await expect(locked).toContainText('LOCKED');
    await expect(page.locator('#next-room-hint')).toContainText(/Pick an Ink Tag/i);
    // A pending reward blocks a new snapshot: the saved run stays at the earlier map state (nextStep 0).
    const savedBeforePick = await page.evaluate(() => (window as any).__NEONINK__.getSavedRun());
    expect(savedBeforePick?.nextStep ?? 0).toBe(0);
    // Reroll works only before picking.
    const rerollBefore = (await getState(page)).run.rerolls;
    if (rerollBefore > 0) {
      const before = await page.locator('.next-reward-grid .tag-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-tag')));
      await page.locator('[data-act="reroll-reward"]').click();
      await expect(page.locator('.next-reward-grid .tag-card')).toHaveCount(3);
      const after = await page.locator('.next-reward-grid .tag-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-tag')));
      expect(after.length).toBe(3);
      expect(before.length).toBe(3);
      expect((await getState(page)).run.rerolls).toBe(rerollBefore - 1);
    }
    // Pick a tag: stays on Next, reward panel empties, rooms unlock, and the run is saved at nextStep 1.
    const tagId = await page.locator('.next-reward-grid .tag-card').first().getAttribute('data-tag');
    await page.locator('.next-reward-grid .tag-card').first().click();
    await waitForScreen(page, 'next');
    const afterPick = await getState(page);
    expect(afterPick.run.reward).toBeNull();
    expect(afterPick.run.nextStep).toBe(1);
    expect(afterPick.run.tags[tagId!]).toBeGreaterThanOrEqual(1);
    await expect(page.locator('.next-reward-grid .tag-card')).toHaveCount(0);
    await expect(page.locator('.next-empty-panel')).toBeVisible();
    await expect(page.locator('.next-node.is-available[data-node]').first()).toBeEnabled();
    const saved = await page.evaluate(() => (window as any).__NEONINK__.getSavedRun());
    expect(saved).not.toBeNull();
    expect(saved.nextStep).toBe(1);
    // View Route overlay toggles in place and adds no duplicate choose actions.
    await page.locator('[data-act="toggle-route"]').click();
    await expect(page.locator('.next-route-panel')).toBeVisible();
    await expect(page.locator('.next-route-panel [data-act="choose-node"]')).toHaveCount(0);
    await expect(page.locator('.next-route-panel .map-node')).toHaveCount(15);
    await shotNext(page);
    await page.locator('[data-act="toggle-route"]').click();
    await expect(page.locator('.next-route-panel')).toHaveCount(0);

    // Reload → Continue restores the run at the full route map with the picked tag.
    await page.reload();
    await page.waitForFunction(() => (window as any).__NEONINK__?.getState().ready === true);
    await expect(page.locator('[data-act="continue-run"]')).toBeVisible();
    await page.locator('[data-act="continue-run"]').click();
    await waitForScreen(page, 'map');
    const cont = await getState(page);
    expect(cont.run.seed).toBe('E2E-NEXT-1');
    expect(cont.run.nextStep).toBe(1);
    expect(cont.run.tags[tagId!]).toBeGreaterThanOrEqual(1);
    expect(cont.run.path[cont.run.path.length - 1].nodeId).toBe(firstId);
    await expect(page.locator('.map-node.is-available')).toHaveCount(2);
    // The second room can be entered from the full map too (nextStep advanced correctly from 9-room map).
    const avail = page.locator('.map-node.is-available').first();
    await avail.click();
    await page.waitForFunction(() => ['combat', 'shop', 'refuge', 'shrine', 'forge'].includes((window as any).__NEONINK__.getState().screen));
    expect(errors).toEqual([]);
    expect(cont.errors).toEqual([]);
  });

  async function shotNext(page: Page): Promise<void> {
    // Layout sanity for the Next screen at 1280x720: nothing overflows and cards/nodes stay inside the stage.
    const m = await page.evaluate(() => {
      const root = document.querySelector('.screen--next');
      const rects = [...document.querySelectorAll('.screen--next .next-col, .screen--next .next-node, .screen--next .next-tags, .screen--next .next-foot')].map((el) => el.getBoundingClientRect());
      return {
        root: !!root,
        overflow: rects.some((r) => r.right > 1281 || r.bottom > 721 || r.left < -1 || r.top < -1),
        scrollH: root?.scrollHeight ?? 0, clientH: root?.clientHeight ?? 0,
      };
    });
    expect(m.root).toBe(true);
    expect(m.overflow).toBe(false);
    expect(m.scrollH).toBeLessThanOrEqual(m.clientH + 2);
  }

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

  test('bot completes a full run through real combat inputs and the compact Next screen (seed QA-WIN-1, all unlocks)', async ({ page }) => {
    test.setTimeout(240_000);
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

    const visitedRoom = async (pick: { id: string; type: string }): Promise<void> => {
      const now = await page.evaluate(() => (window as any).__NEONINK__.getState().screen);
      if (now === 'combat') {
        const res = await page.evaluate(() => (window as any).__NEONINK__.autoPlayCombat(180000));
        expect(res.ended).toBe(true);
        expect(res.victory).toBe(true);
        await page.waitForFunction(() => ['next', 'results'].includes((window as any).__NEONINK__.getState().screen));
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
        await waitForScreen(page, 'next');
      } else if (now === 'refuge') {
        const hpNow = (await getState(page)).run;
        if (hpNow.hp < hpNow.maxHp * 0.65) await page.locator('[data-act="refuge-rest"]').click();
        else await page.locator('[data-act="refuge-meditate"]').click();
        await waitForScreen(page, 'next');
      } else if (now === 'shrine') {
        const offer = await page.evaluate(() => (window as any).__NEONINK__.currentShrineOffer());
        const accept = !!offer && !!offer.tagId && offer.curse !== 'frail' && offer.curse !== 'blood_price';
        await page.locator(`[data-act="${accept ? 'shrine-accept' : 'shrine-leave'}"]`).click();
        await waitForScreen(page, 'next');
      } else if (now === 'forge') {
        const offers = await page.evaluate(() => (window as any).__NEONINK__.currentForgeOffers());
        for (const o of offers) {
          const cur = await getState(page);
          if (o.buyable && cur.run.chroma - o.price >= 15) {
            await page.locator(`[data-act="buy-temper"][data-temper="${o.id}"]`).click();
            await page.waitForTimeout(80);
          }
        }
        await page.locator('[data-act="leave-forge"]').click();
        await waitForScreen(page, 'next');
      }
    };

    const visited: string[] = [];
    for (let guard = 0; guard < 40; guard++) {
      const st = await getState(page);
      if (st.screen === 'results') break;
      if (st.screen === 'next') {
        if (st.run.reward) {
          const c = st.run.reward.choices as string[];
          const pick = pickTag(c, st.run.hp / st.run.maxHp);
          await page.locator(`.next-reward-grid .tag-card[data-tag="${pick}"]`).click();
          await waitForScreen(page, 'next');
          continue;
        }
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
        await page.locator(`.next-node.is-available[data-node="${pick.id}"]`).click();
        await visitedRoom(pick);
        continue;
      }
      if (st.screen !== 'map') throw new Error(`Unexpected screen ${st.screen}`);
      const choices = await mapChoices(page);
      // Fresh runs start on the route map with a single opening skirmish.
      expect(choices.length).toBe(1);
      const pick = choices[0]!;
      visited.push(pick.id);
      await page.locator(`.map-node.is-available[data-node="${pick.id}"]`).click();
      await visitedRoom(pick);
    }

    await waitForScreen(page, 'results');
    await expect(page.locator('.result-banner')).toHaveClass(/is-win/);
    await expect(page.locator('.result-banner')).toContainText('COLOR RESTORED');
    const st = await getState(page);
    expect(st.run.result).toBe('victory');
    expect(st.run.path.length).toBe(9);
    expect(st.run.path[4].type).toBe('warden');
    expect(st.run.path[8].type).toBe('boss');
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
