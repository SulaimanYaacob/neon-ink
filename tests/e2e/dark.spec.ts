import { test, expect, type Page } from '@playwright/test';
import { openGame, getState, startDebugRun, enterFirstCombat, waitForScreen, currentChoices } from './helpers';

async function chooseNode(page: Page, nodeId: string): Promise<void> {
  const st = await getState(page);
  const sel = st.screen === 'map'
    ? `.map-node.is-available[data-node="${nodeId}"]`
    : `.next-node.is-available[data-node="${nodeId}"]`;
  await page.locator(sel).click();
}

/** On a Next screen with a pending tag reward: assert cards/locked rooms, pick the first tag, verify unlock. */
async function pickTagAndVerify(page: Page): Promise<string> {
  const st = await getState(page);
  expect(st.screen).toBe('next');
  expect(st.run.reward).not.toBeNull();
  await expect(page.locator('.next-reward-grid .tag-card')).toHaveCount(3);
  expect(await page.locator('.next-node.is-locked').count()).toBeGreaterThan(0);
  const tagId = await page.locator('.next-reward-grid .tag-card').first().getAttribute('data-tag');
  await page.locator('.next-reward-grid .tag-card').first().click();
  await waitForScreen(page, 'next');
  const after = await getState(page);
  expect(after.run.reward).toBeNull();
  expect(after.run.tags[tagId!]).toBeGreaterThanOrEqual(1);
  expect(await page.locator('.next-node.is-locked').count()).toBe(0);
  await expect(page.locator('.next-reward-grid .tag-card')).toHaveCount(0);
  return tagId!;
}

test.describe('Dark-fantasy rework: Bestiary, accessibility, event rooms, Wardens', () => {
  test('Bestiary opens from title and pause with all 9 enemy entries, class icons and how-to-answer lines', async ({ page }) => {
    const errors = await openGame(page);
    await expect(page.locator('[data-act="open-bestiary"]')).toBeVisible();
    await page.locator('[data-act="open-bestiary"]').click();
    await expect(page.locator('.bestiary-overlay')).toBeVisible();
    await expect(page.locator('.bestiary-tab')).toHaveCount(9);
    const ids = await page.locator('.bestiary-tab').evaluateAll((els) => els.map((el) => el.getAttribute('data-entry')));
    for (const id of ['dull', 'rusher', 'spitter', 'gilded', 'neon_rusher', 'curator', 'warden_iron', 'warden_sparks', 'curator_ascendant']) {
      expect(ids).toContain(id);
    }
    // Legend (RED is now parryable; block fails) + Guard Badge note.
    await expect(page.locator('.bestiary-overlay')).toContainText(/GUARD BADGE/i);
    await expect(page.locator('.bestiary-overlay')).toContainText(/RED/i);
    // Gilded entry: all three moves + classes.
    await page.locator('.bestiary-tab[data-entry="gilded"]').click();
    await expect(page.locator('.bestiary-detail[data-entry="gilded"]')).toBeVisible();
    await expect(page.locator('.bestiary-detail')).toContainText('Piston Slam');
    await expect(page.locator('.bestiary-detail')).toContainText('Quake Stomp');
    await expect(page.locator('.bestiary-detail')).toContainText('Fault Line');
    await expect(page.locator('.bestiary-detail')).toContainText('RED');
    await expect(page.locator('.bestiary-detail')).toContainText(/block fails/i);
    // Warden of Iron: Iron Toll is YELLOW / jump only.
    await page.locator('.bestiary-tab[data-entry="warden_iron"]').click();
    await expect(page.locator('.bestiary-detail')).toContainText('Warden of Iron');
    await expect(page.locator('.bestiary-detail')).toContainText('Iron Toll');
    await expect(page.locator('.bestiary-detail')).toContainText('YELLOW');
    await expect(page.locator('.bestiary-detail')).toContainText(/jump/i);
    // Ascendant Curator entry exists and references the Endless form.
    await page.locator('.bestiary-tab[data-entry="curator_ascendant"]').click();
    await expect(page.locator('.bestiary-detail')).toContainText(/Ascendant/i);
    await page.locator('[data-act="close-bestiary"]').click();
    await expect(page.locator('.bestiary-overlay')).toHaveCount(0);
    await expect(page.locator('.logo')).toBeVisible();

    // Open from pause: stays paused, Esc returns to pause overlay, not title/combat.
    await startDebugRun(page, { seed: 'E2E-BESTIARY-1', skipIntro: true });
    await enterFirstCombat(page);
    await page.waitForTimeout(350);
    await page.keyboard.press('Escape');
    await expect(page.locator('.pause-panel')).toBeVisible();
    await page.locator('[data-act="pause-bestiary"]').click();
    await expect(page.locator('.bestiary-overlay')).toBeVisible();
    expect((await getState(page)).paused).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator('.bestiary-overlay')).toHaveCount(0);
    await expect(page.locator('.pause-panel')).toBeVisible();
    expect((await getState(page)).paused).toBe(true);
    await page.locator('[data-act="pause-resume"]').click();
    await expect(page.locator('.pause-panel')).toHaveCount(0);
    expect(errors).toEqual([]);
    expect((await getState(page)).errors).toEqual([]);
  });

  test('accessibility toggles (high-contrast telegraphs, reduced FX) persist across reload', async ({ page }) => {
    const errors = await openGame(page);
    await page.locator('[data-act="open-settings-title"]').click();
    const hc = page.locator('input[data-setting="highContrast"]');
    const rf = page.locator('input[data-setting="reducedFx"]');
    await expect(hc).toBeVisible();
    await expect(rf).toBeVisible();
    await expect(hc).not.toBeChecked();
    await expect(rf).not.toBeChecked();
    await hc.check();
    await rf.check();
    let st = await getState(page);
    expect(st.settings.highContrast).toBe(true);
    expect(st.settings.reducedFx).toBe(true);
    await page.reload();
    await page.waitForFunction(() => (window as any).__NEONINK__?.getState().ready === true);
    st = await getState(page);
    expect(st.settings.highContrast).toBe(true);
    expect(st.settings.reducedFx).toBe(true);
    await page.locator('[data-act="open-settings-title"]').click();
    await expect(page.locator('input[data-setting="highContrast"]')).toBeChecked();
    await expect(page.locator('input[data-setting="reducedFx"]')).toBeChecked();
    // Reset for subsequent tests on the same profile.
    await page.locator('input[data-setting="highContrast"]').uncheck();
    await page.locator('input[data-setting="reducedFx"]').uncheck();
    expect(errors).toEqual([]);
  });

  test('9-room run: 4 districts, Warden chamber, Shrine/Forge event rooms, support rooms and Curator flow', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await openGame(page);
    await startDebugRun(page, { seed: 'E2E-DARK-RUN-1', skipIntro: true });
    // Map shows 4 districts and the new node types (warden x1, shrine x1, forge x1), 15 nodes total.
    await expect(page.locator('.district-col')).toHaveCount(4);
    await expect(page.locator('.map-node')).toHaveCount(15);
    await expect(page.locator('.map-node.node--warden')).toHaveCount(1);
    await expect(page.locator('.map-node.node--shrine')).toHaveCount(1);
    await expect(page.locator('.map-node.node--forge')).toHaveCount(1);

    let firstSupport: string | null = null;
    let otherSupport: string | null = null;
    let shrineAccepted: { curse: string | null; tagId: string | null } | null = null;
    let forgeBought: string | null = null;
    const visited: string[] = [];

    const handleSupport = async (node: { id: string; type: string }): Promise<void> => {
      if (node.type === 'supply') {
        await waitForScreen(page, 'shop');
        await page.evaluate(() => (window as any).__NEONINK__.setChroma(300));
        await page.locator('.offer-card button[data-offer="tag-offer"]').click();
        await page.waitForTimeout(80);
        await page.locator('[data-act="leave-shop"]').click();
      } else {
        await waitForScreen(page, 'refuge');
        const canRest = await page.locator('[data-act="refuge-rest"]').isEnabled();
        if (canRest) await page.locator('[data-act="refuge-rest"]').click();
        else await page.locator('[data-act="refuge-meditate"]').click();
      }
      await waitForScreen(page, 'next');
      const st = await getState(page);
      expect(st.run.reward).toBeNull();
      await expect(page.locator('.next-reward-grid .tag-card')).toHaveCount(0);
      await expect(page.locator('.next-empty-panel')).toBeVisible();
    };

    const handleEvent = async (node: { id: string; type: string }): Promise<void> => {
      if (node.type === 'shrine') {
        await waitForScreen(page, 'shrine');
        const offer = await page.evaluate(() => (window as any).__NEONINK__.currentShrineOffer());
        expect(offer).not.toBeNull();
        expect(['rare', 'epic']).toContain(offer.tagRarity);
        expect(offer.curseName).toBeTruthy();
        await expect(page.locator('.event-primary')).toContainText(/Accept/i);
        await page.locator('[data-act="shrine-accept"]').click();
        await waitForScreen(page, 'next');
        const st = await getState(page);
        expect(st.run.curses).toContain(offer.curse);
        expect(st.run.tags[offer.tagId]).toBeGreaterThanOrEqual(1);
        expect(st.run.reward).toBeNull();
        await expect(page.locator('.next-reward-grid .tag-card')).toHaveCount(0);
        shrineAccepted = { curse: offer.curse, tagId: offer.tagId };
      } else {
        await waitForScreen(page, 'forge');
        await page.evaluate(() => (window as any).__NEONINK__.setChroma(300));
        const offers = await page.evaluate(() => (window as any).__NEONINK__.currentForgeOffers());
        expect(offers.length).toBeGreaterThanOrEqual(1);
        const first = offers[0];
        const chromaBefore = (await getState(page)).run.chroma;
        await page.locator(`[data-act="buy-temper"][data-temper="${first.id}"]`).click();
        await page.waitForTimeout(100);
        const mid = await getState(page);
        expect(mid.run.tempers).toContain(first.id);
        expect(mid.run.chroma).toBeLessThan(chromaBefore);
        await page.locator('[data-act="leave-forge"]').click();
        await waitForScreen(page, 'next');
        const st = await getState(page);
        expect(st.run.reward).toBeNull();
        await expect(page.locator('.next-reward-grid .tag-card')).toHaveCount(0);
        forgeBought = first.id;
      }
    };

    // Walk rooms 1..9 deterministically by step index.
    for (let step = 0; step <= 8; step++) {
      const st = await getState(page);
      if (st.screen === 'next' && st.run.reward) await pickTagAndVerify(page);
      const choices = await currentChoices(page);
      expect(choices.length).toBeGreaterThan(0);
      let pick = choices[0]!;
      if (step === 0) pick = choices[0]!; // opening skirmish (map)
      else if (step === 1) {
        pick = choices.find((c) => c.type === 'supply' || c.type === 'refuge')!;
        firstSupport = pick.type;
      } else if (step === 2) pick = choices.find((c) => c.type === 'elite') ?? choices[0]!;
      else if (step === 3) pick = choices.find((c) => c.type === 'shrine' || c.type === 'forge')!;
      else if (step === 4) {
        expect(choices.map((c) => c.type)).toEqual(['warden']);
        pick = choices[0]!;
      } else if (step === 5) pick = choices.find((c) => c.type === 'skirmish') ?? choices[0]!;
      else if (step === 6) {
        pick = choices.find((c) => c.type === 'supply' || c.type === 'refuge')!;
        otherSupport = pick.type;
      } else if (step === 7) pick = choices.find((c) => c.type === 'skirmish') ?? choices[0]!;
      else if (step === 8) {
        expect(choices.map((c) => c.type)).toEqual(['boss']);
        pick = choices[0]!;
      }
      visited.push(pick.type);
      await chooseNode(page, pick.id);

      if (pick.type === 'skirmish' || pick.type === 'elite') {
        await waitForScreen(page, 'combat');
        await page.evaluate(() => (window as any).__NEONINK__.autoWinCombat());
        await waitForScreen(page, 'next');
      } else if (pick.type === 'warden') {
        await waitForScreen(page, 'combat');
        await expect(page.locator('#hud-boss')).toBeVisible();
        await expect(page.locator('#hud-boss')).toContainText(/WARDEN OF (IRON|SPARKS)/);
        await page.evaluate(() => (window as any).__NEONINK__.autoWinCombat());
        await waitForScreen(page, 'next');
        const wst = await getState(page);
        expect(wst.run.path[wst.run.path.length - 1].type).toBe('warden');
        expect(wst.run.reward).not.toBeNull();
        expect(wst.run.reward.elite).toBe(true);
        // The Next screen shows the Warden tag reward (3 cards) and the bonus note.
        await expect(page.locator('.next-reward-grid .tag-card')).toHaveCount(3);
      } else if (pick.type === 'boss') {
        await waitForScreen(page, 'combat');
        await expect(page.locator('#hud-boss')).toContainText('THE CURATOR');
        await page.evaluate(() => (window as any).__NEONINK__.autoWinCombat());
        await waitForScreen(page, 'results');
      } else if (pick.type === 'supply' || pick.type === 'refuge') {
        await handleSupport(pick);
      } else if (pick.type === 'shrine' || pick.type === 'forge') {
        await handleEvent(pick);
      }
    }

    expect(visited[0]).toBe('skirmish');
    expect(visited[4]).toBe('warden');
    expect(visited[8]).toBe('boss');
    expect(['supply', 'refuge']).toContain(firstSupport);
    expect(['supply', 'refuge']).toContain(otherSupport);
    expect(firstSupport).not.toBe(otherSupport);
    expect(shrineAccepted !== null || forgeBought !== null).toBe(true);
    const st = await getState(page);
    expect(st.run.result).toBe('victory');
    expect(st.run.path.length).toBe(9);
    expect(st.run.path[4].type).toBe('warden');
    expect(st.run.path[8].type).toBe('boss');
    await expect(page.locator('.result-banner')).toHaveClass(/is-win/);
    expect(st.errors).toEqual([]);
    expect(errors).toEqual([]);
  });
});
