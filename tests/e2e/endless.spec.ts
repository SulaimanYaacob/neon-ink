import { test, expect, type Page } from '@playwright/test';
import { openGame, getState, waitForScreen, currentChoices, startDebugRun } from './helpers';

const N = <T = any>(page: Page, fn: string, ...args: unknown[]): Promise<T> =>
  page.evaluate(([f, a]) => (window as any).__NEONINK__[f as string](...(a as unknown[])), [fn, args] as const);

async function reloadReady(page: Page): Promise<void> {
  await page.goto('/?test=1');
  await page.waitForFunction(() => (window as any).__NEONINK__?.getState().ready === true, null, { timeout: 30_000 });
}

async function pickPendingReward(page: Page): Promise<void> {
  const st = await getState(page);
  expect(st.screen).toBe('next');
  expect(st.run.reward).not.toBeNull();
  await page.locator('.next-reward-grid .tag-card').first().click();
  await page.waitForFunction(() => (window as any).__NEONINK__.getState().run?.reward === null, null, { timeout: 5000 });
}

/** Enter the first combat choice currently on offer (Next screen or map). */
async function enterCombatChoice(page: Page): Promise<{ id: string; type: string; depth: number }> {
  const st = await getState(page);
  const choices = (await currentChoices(page)) as Array<{ id: string; type: string; district: number; label: string }>;
  const pick = choices.find((c) => c.type === 'skirmish') ?? choices.find((c) => c.type === 'elite') ?? choices.find((c) => c.type === 'warden') ?? choices.find((c) => c.type === 'boss') ?? choices[0]!;
  const sel = st.screen === 'map'
    ? `.map-node.is-available[data-node="${pick.id}"]`
    : `.next-node.is-available[data-node="${pick.id}"]`;
  await page.locator(sel).click();
  await waitForScreen(page, 'combat');
  const after = await getState(page);
  return { ...pick, depth: after.run.endless?.depth ?? after.run.nextStep + 1 };
}

/** Clear rooms with autoWinCombat, picking rewards and leaving support/event rooms, until Results. */
async function autoAdvanceToResults(page: Page, maxSteps = 50): Promise<void> {
  for (let i = 0; i < maxSteps; i++) {
    const st = await getState(page);
    if (st.screen === 'results') return;
    if (st.screen === 'next') {
      if (st.run.reward) {
        if (st.run.reward.choices.length === 0) {
          await N(page, 'autoPickReward');
        } else {
          await page.locator('.next-reward-grid .tag-card').first().click();
        }
        await page.waitForFunction(() => (window as any).__NEONINK__.getState().run?.reward === null, null, { timeout: 5000 });
        continue;
      }
      const choices = (await currentChoices(page)) as Array<{ id: string; type: string }>;
      const pick = choices.find((c) => ['skirmish', 'elite', 'warden', 'boss'].includes(c.type)) ?? choices[0]!;
      await page.locator(`.next-node.is-available[data-node="${pick.id}"]`).click();
      await page.waitForTimeout(140);
      continue;
    }
    if (st.screen === 'map') {
      await page.locator('.map-node.is-available').first().click();
      await page.waitForTimeout(140);
      continue;
    }
    if (st.screen === 'combat') {
      await N(page, 'autoWinCombat');
      await page.waitForFunction(() => ['next', 'results'].includes((window as any).__NEONINK__.getState().screen), null, { timeout: 15_000 });
      continue;
    }
    if (st.screen === 'shop') {
      await page.locator('[data-act="leave-shop"]').click();
      await waitForScreen(page, 'next');
      continue;
    }
    if (st.screen === 'refuge') {
      const rest = page.locator('[data-act="refuge-rest"]');
      if ((await rest.isEnabled()) && st.run.hp < st.run.maxHp) await rest.click();
      else await page.locator('[data-act="refuge-meditate"]').click();
      await waitForScreen(page, 'next');
      continue;
    }
    if (st.screen === 'shrine') {
      await page.locator('[data-act="shrine-leave"]').click();
      await waitForScreen(page, 'next');
      continue;
    }
    if (st.screen === 'forge') {
      await page.locator('[data-act="leave-forge"]').click();
      await waitForScreen(page, 'next');
      continue;
    }
    throw new Error(`Unexpected screen during auto-advance: ${st.screen}`);
  }
  throw new Error('autoAdvanceToResults did not reach results');
}

test.describe('Endless Depths (Slice B)', () => {
  test('Title gates Endless behind the first Curator win; a fresh run drafts, descends and cashes out', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await openGame(page);
    // Fresh profile: no Endless button before any Curator kill.
    await expect(page.locator('[data-act="open-endless"]')).toHaveCount(0);
    // Record a win (debug hook), reload so the Title re-renders from meta.
    await N(page, 'unlockAll');
    await reloadReady(page);
    const endlessBtn = page.locator('[data-act="open-endless"]');
    await expect(endlessBtn).toBeVisible();
    await expect(endlessBtn).toContainText(/Endless/i);
    await endlessBtn.click();
    await expect(page.locator('[data-act="begin-endless"]')).toBeVisible();
    expect((await getState(page)).styleEndless).toBe(true);
    await page.locator('#seed-input').fill('E2E-ENDLESS-1');
    await page.locator('[data-act="begin-endless"]').click();
    await waitForScreen(page, 'next');

    // Opening draft: 3 Ink Tags, depth-1 rooms locked until a tag is picked, no Cash Out yet, nothing saved.
    let st = await getState(page);
    expect(st.run.mode).toBe('endless');
    expect(st.run.endless.depth).toBe(1);
    expect(st.run.endless.maxDepth).toBe(1);
    expect(st.run.reward.nodeId).toBe('endless-draft');
    expect(st.run.reward.choices.length).toBe(3);
    expect(st.endless).toMatchObject({ depth: 1, cleared: 0, cashOutPreview: 0, cinderPact: false, draft: true });
    await expect(page.locator('.next-reward-grid .tag-card')).toHaveCount(3);
    expect(await page.locator('.next-node.is-locked').count()).toBeGreaterThan(0);
    // Cash Out is locked during the opening draft (hidden or disabled with 0 depths cleared).
    const cashBtnDraft = page.locator('[data-act="cash-out"]');
    expect((await cashBtnDraft.count()) === 0 || (await cashBtnDraft.isDisabled())).toBe(true);
    expect(await N(page, 'getSavedRun')).toBeNull();
    // Endless header + first affix (band 0 = Blood Moon I).
    await expect(page.locator('.screen--next')).toContainText(/DEPTH\s*0?1/i);
    await expect(page.locator('.affix-pill').first()).toContainText(/BLOOD MOON/i);
    await expect(page.locator('.affix-pill').first()).toContainText(/I\b/);
    // Draft pick unlocks Depth 1 rooms and saves the run.
    await pickPendingReward(page);
    st = await getState(page);
    expect(Object.values(st.run.tags as Record<string, number>).reduce((a, b) => a + b, 0)).toBe(1);
    expect(await page.locator('.next-node.is-locked').count()).toBe(0);
    expect((await N(page, 'getSavedRun')).mode).toBe('endless');
    // No Cash Out before any depth is cleared.
    const cashBtn0 = page.locator('[data-act="cash-out"]');
    expect((await cashBtn0.count()) === 0 || (await cashBtn0.isDisabled())).toBe(true);

    // Enter Depth 1 (skirmish), win, come back to Next at Depth 2 with a tag reward + Cash Out.
    const d1 = await enterCombatChoice(page);
    await N(page, 'autoWinCombat');
    await waitForScreen(page, 'next');
    st = await getState(page);
    expect(st.run.endless.depth).toBe(2);
    expect(st.run.endless.maxDepth).toBe(1);
    expect(st.run.path.length).toBe(1);
    expect(st.run.path[0]).toMatchObject({ step: 1, nodeId: d1.id });
    expect(st.run.reward).not.toBeNull();
    await expect(page.locator('.screen--next')).toContainText(/DEPTH\s*0?2/i);
    await expect(page.locator('.affix-pill').first()).toContainText(/BLOOD MOON/i);
    await expect(page.locator('[data-act="cash-out"]')).toBeVisible();
    await expect(page.locator('[data-act="cash-out"]')).toBeEnabled();
    await expect(page.locator('[data-act="cash-out"]')).toContainText(/\+2\b/);
    expect(await page.locator('.next-node.is-locked').count()).toBeGreaterThan(0);
    await pickPendingReward(page);
    expect(await page.locator('.next-node.is-locked').count()).toBe(0);

    // Cash Out: first click arms, second confirms → Results; full bonus 2x1 = 2 + normal marks.
    const eliteKills = st.run.stats.elitesCleared as number;
    const expected = 1 * 2 + eliteKills * 4 + 2;
    const marksBefore = (await getState(page)).meta.inkMarks as number;
    const cashBtn = page.locator('[data-act="cash-out"]');
    await cashBtn.click();
    await expect(cashBtn).toContainText(/CONFIRM/i);
    await expect(page.locator('.result-banner')).toHaveCount(0);
    await cashBtn.click();
    await waitForScreen(page, 'results');
    st = await getState(page);
    expect(st.run.result).toBe('victory');
    expect(st.run.flags.cashedOut).toBe(true);
    expect(st.run.marksAwarded).toBe(expected);
    expect(st.lastMarks).toBe(expected);
    expect(st.meta.inkMarks).toBe(marksBefore + expected);
    expect(st.meta.bestEndlessDepth).toBe(1);
    expect(st.meta.bestEndlessCashOut).toBe(expected);
    const banner = page.locator('.result-banner');
    await expect(banner).toHaveClass(/is-win/);
    await expect(banner).toContainText(/CASHED OUT/i);
    await expect(page.locator('.screen--results')).toContainText(/DEPTH/i);
    expect(await N(page, 'getSavedRun')).toBeNull();
    expect(errors).toEqual([]);
  });

  test('Hideout depth-gates Cinder Pact / Ember Ward / Grave Tithe, toggles Cinder Pact and shows Endless records', async ({ page }) => {
    const errors = await openGame(page);
    await N(page, 'setMarks', 300);
    await N(page, 'setEndlessBest', 4, 0);
    await page.locator('[data-act="open-hideout"]').click();
    await expect(page.locator('.unlock-card')).toHaveCount(11);
    // Depth gates: nothing depth-locked can be bought at Depth 4 even with marks.
    const pactBtn = page.locator('[data-act="buy-unlock"][data-unlock="boon_cinder_pact"]');
    const wardBtn = page.locator('[data-act="buy-unlock"][data-unlock="tag_ember_ward"]');
    const titheBtn = page.locator('[data-act="buy-unlock"][data-unlock="tag_grave_tithe"]');
    await expect(pactBtn).toBeDisabled();
    await expect(wardBtn).toBeDisabled();
    await expect(titheBtn).toBeDisabled();
    await expect(pactBtn).toContainText(/Reach Depth 5/i);
    await expect(wardBtn).toContainText(/Reach Depth 5/i);
    await expect(titheBtn).toContainText(/Reach Depth 10/i);
    await expect(page.locator('[data-act="buy-unlock"][data-unlock="reroll_plus"]')).toBeEnabled();
    await expect(page.locator('[data-act="toggle-cinder-pact"]')).toHaveCount(0);
    // Records strip.
    const hideout = page.locator('.screen--hideout');
    await expect(hideout).toContainText(/Best Depth/i);
    await expect(hideout).toContainText(/Best Cash-Out/i);

    // Reaching Depth 10 unlocks all three purchases (re-render while Hideout is open).
    await N(page, 'setEndlessBest', 10, 5);
    await expect(pactBtn).toBeEnabled();
    await expect(wardBtn).toBeEnabled();
    await expect(titheBtn).toBeEnabled();
    await pactBtn.click();
    await wardBtn.click();
    await titheBtn.click();
    let st = await getState(page);
    expect(st.meta.unlocks).toEqual(expect.arrayContaining(['boon_cinder_pact', 'tag_ember_ward', 'tag_grave_tithe']));
    expect(st.meta.inkMarks).toBe(300 - 30 - 40 - 50);
    // Cinder Pact toggle appears once owned and flips the meta flag.
    const toggle = page.locator('[data-act="toggle-cinder-pact"]');
    await expect(toggle).toBeVisible();
    expect(st.meta.cinderPact).toBe(false);
    await toggle.click();
    st = await getState(page);
    expect(st.meta.cinderPact).toBe(true);
    await expect(page.locator('[data-act="toggle-cinder-pact"]')).toHaveAttribute('aria-pressed', 'true');
    // Persists across reload.
    await reloadReady(page);
    st = await getState(page);
    expect(st.meta.cinderPact).toBe(true);
    expect(st.meta.unlocks).toEqual(expect.arrayContaining(['boon_cinder_pact', 'tag_ember_ward', 'tag_grave_tithe']));
    expect(st.meta.bestEndlessDepth).toBe(10);
    expect(st.meta.bestEndlessCashOut).toBe(5);
    await page.locator('[data-act="open-hideout"]').click();
    await expect(page.locator('[data-act="toggle-cinder-pact"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-act="toggle-cinder-pact"]').click();
    expect((await getState(page)).meta.cinderPact).toBe(false);
    expect(errors).toEqual([]);
  });

  test('forced Warden (Depth 5) and Ascendant Curator (Depth 10) floors, combos and Ember/Cinder HUD', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await openGame(page);
    await N(page, 'unlockAll');
    expect(await N(page, 'toggleCinderPact')).toBe(true);

    // Jump to Depth 4; clearing it opens the forced Depth 5 Warden floor.
    await N(page, 'startEndlessRun', { seed: 'E2E-ENDLESS-B', style: 'ink', ascension: 0, depth: 4 });
    await waitForScreen(page, 'next');
    let st = await getState(page);
    expect(st.run.endless.depth).toBe(4);
    expect(st.endless.cinderPact).toBe(true);
    expect((await N(page, 'getSavedRun')).endless.depth).toBe(4);
    await enterCombatChoice(page);
    await N(page, 'autoWinCombat');
    await waitForScreen(page, 'next');
    st = await getState(page);
    expect(st.run.endless.depth).toBe(5);
    expect(st.run.reward).not.toBeNull();
    await pickPendingReward(page);
    let choices = await currentChoices(page);
    expect(choices.length).toBe(1);
    expect(choices[0].type).toBe('warden');
    await expect(page.locator('.next-node')).toHaveCount(1);
    await expect(page.locator('.next-node')).toContainText(/WARDEN/i);
    // Affixes for Depth 5: band 0 → Blood Moon I only.
    await expect(page.locator('.affix-pill')).toHaveCount(1);
    await expect(page.locator('.affix-pill').first()).toContainText(/BLOOD MOON/i);
    const chromaBeforeWarden = st.run.chroma as number;
    await page.locator('.next-node.is-available').first().click();
    await waitForScreen(page, 'combat');
    st = await getState(page);
    expect(st.activeNode.type).toBe('warden');
    expect(st.run.endless.depth).toBe(5);
    await expect(page.locator('#hud-boss')).toBeVisible();
    await expect(page.locator('#hud-depth')).toContainText(/DEPTH\s*0?5/i);
    await expect(page.locator('#hud-affixes')).toContainText(/BLOOD MOON/i);
    await N(page, 'autoWinCombat');
    await waitForScreen(page, 'next');
    st = await getState(page);
    expect(st.run.endless.depth).toBe(6);
    expect(st.run.endless.maxDepth).toBe(5);
    expect(st.run.reward.elite).toBe(true);
    expect(st.run.chroma).toBeGreaterThanOrEqual(chromaBeforeWarden + 10);
    await expect(page.locator('.screen--next')).toContainText(/ELITE ODDS/i);
    // Depth 6 (band 1) introduces the second affix: Blood Moon I + Frenzy I.
    await expect(page.locator('.affix-pill')).toHaveCount(2);
    await expect(page.locator('.affix-pill', { hasText: /FRENZY/i })).toBeVisible();

    // Jump to Depth 9 + give Ember Ward: combat should start with 1 Ember (Cinder Pact) and show the HUD.
    await pickPendingReward(page);
    await N(page, 'startEndlessRun', { seed: 'E2E-ENDLESS-C', style: 'street', ascension: 0, depth: 9 });
    await waitForScreen(page, 'next');
    expect(await N(page, 'giveTag', 'ember_ward')).toBe(true);
    await enterCombatChoice(page);
    st = await getState(page);
    expect(st.sim.depth).toBe(9);
    expect(st.sim.cinderPact).toBe(true);
    expect(st.sim.emberCap).toBe(3);
    expect(st.sim.ember).toBe(1);
    expect(st.sim.affixes).toEqual([{ id: 'blood_moon', rank: 1 }, { id: 'frenzy', rank: 1 }]);
    await expect(page.locator('#hud-depth')).toContainText(/DEPTH\s*0?9/i);
    await expect(page.locator('#hud-embers')).toContainText(/1\s*\/\s*3/);
    await expect(page.locator('#hud-pact')).toBeVisible();
    await N(page, 'autoWinCombat');
    await waitForScreen(page, 'next');
    await pickPendingReward(page);
    choices = await currentChoices(page);
    expect(choices.length).toBe(1);
    expect(choices[0].type).toBe('boss');
    expect(choices[0].label).toBe('Ascendant Curator');
    await expect(page.locator('.next-node')).toContainText(/ASCENDANT CURATOR/i);
    // Depth 10 (band 1 still) → Blood Moon I + Frenzy I.
    await expect(page.locator('.affix-pill')).toHaveCount(2);
    await page.locator('.next-node.is-available').first().click();
    await waitForScreen(page, 'combat');
    st = await getState(page);
    expect(st.sim.ascendantEncounter).toBe(true);
    expect(st.sim.enemies.length).toBe(1);
    expect(st.sim.enemies[0].kind).toBe('curator');
    expect(st.sim.enemies[0].ascendant).toBe(true);
    await expect(page.locator('#hud-depth')).toContainText(/DEPTH\s*10/i);
    await expect(page.locator('#hud-boss')).toContainText(/ASCENDANT CURATOR/i);
    await N(page, 'autoWinCombat');
    await waitForScreen(page, 'next');
    st = await getState(page);
    expect(st.run.endless.depth).toBe(11);
    expect(st.run.endless.maxDepth).toBe(10);
    expect(st.run.reward).not.toBeNull();
    expect(st.run.reward.elite).toBe(true);
    expect(errors).toEqual([]);
  });

  test('Endless saves at Next, Continue resumes the hub, and death banks half the cash-out bonus', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await openGame(page);
    await N(page, 'unlockAll');
    // Fresh run → draft pending: nothing saved yet.
    await N(page, 'startEndlessRun', { seed: 'E2E-ENDLESS-SAVE', style: 'street', ascension: 0 });
    await waitForScreen(page, 'next');
    expect(await N(page, 'getSavedRun')).toBeNull();
    await pickPendingReward(page);
    expect((await N(page, 'getSavedRun')).endless.depth).toBe(1);
    await enterCombatChoice(page);
    await N(page, 'autoWinCombat');
    await waitForScreen(page, 'next');
    // Reward pending at Depth 2: the saved snapshot is still the Depth 1 Next state until a tag is picked.
    expect((await N(page, 'getSavedRun')).endless.depth).toBe(1);
    await pickPendingReward(page);
    let saved = await N(page, 'getSavedRun');
    expect(saved.endless.depth).toBe(2);
    expect(saved.reward).toBeNull();
    expect(saved.mode).toBe('endless');

    // Reload → Continue resumes the Endless hub on Next with unlocked depth-2 rooms and Cash Out.
    await reloadReady(page);
    await expect(page.locator('[data-act="continue-run"]')).toBeVisible();
    await page.locator('[data-act="continue-run"]').click();
    await waitForScreen(page, 'next');
    let st = await getState(page);
    expect(st.run.mode).toBe('endless');
    expect(st.run.endless.depth).toBe(2);
    expect(st.run.reward).toBeNull();
    expect(await page.locator('.next-node.is-locked').count()).toBe(0);
    expect(await page.locator('.next-node.is-available').count()).toBeGreaterThanOrEqual(2);
    await expect(page.locator('[data-act="cash-out"]')).toBeVisible();
    await expect(page.locator('[data-act="cash-out"]')).toContainText(/\+2\b/);
    // Cash out from the resumed hub: 1 cleared room (skirmish) → 2 normal + 2 bonus = 4 marks.
    const elites1 = st.run.stats.elitesCleared as number;
    const expected1 = 2 + elites1 * 4 + 2;
    await page.locator('[data-act="cash-out"]').click();
    await page.locator('[data-act="cash-out"]').click();
    await waitForScreen(page, 'results');
    st = await getState(page);
    expect(st.run.marksAwarded).toBe(expected1);
    expect(st.run.flags.cashedOut).toBe(true);

    // Second run: clear Depth 1, enter a Depth 2 combat room and die → half bonus + normal marks.
    await N(page, 'startEndlessRun', { seed: 'E2E-ENDLESS-DEATH', style: 'street', ascension: 0 });
    await waitForScreen(page, 'next');
    await pickPendingReward(page);
    await enterCombatChoice(page);
    await N(page, 'autoWinCombat');
    await waitForScreen(page, 'next');
    await pickPendingReward(page);
    await enterCombatChoice(page);
    // Wait for an active enemy, then land a lethal unblocked hit through the real hitPlayer pipeline.
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.enemies.some((e: any) => !e.dead && e.state !== 'spawn'), null, { timeout: 6000 });
    st = await getState(page);
    const depthAtDeath = st.run.endless.depth as number;
    expect(depthAtDeath).toBe(2);
    expect(await N(page, 'enemyStrike', 999, { launch: false })).toBe(true);
    await waitForScreen(page, 'results');
    await page.waitForTimeout(150);
    st = await getState(page);
    expect(st.run.result).toBe('defeat');
    expect(st.run.endless.maxDepth).toBe(depthAtDeath);
    const cleared = st.run.path.length as number;
    const elites = st.run.stats.elitesCleared as number;
    const half = Math.floor(Math.round(((2 * cleared + 25 * Math.floor(cleared / 10)) * 100) / 100) / 2);
    expect(cleared).toBe(1);
    expect(st.run.marksAwarded).toBe(cleared * 2 + elites * 4 + half);
    expect(st.lastMarks).toBe(st.run.marksAwarded);
    expect(st.meta.bestEndlessDepth).toBe(2);
    await expect(page.locator('.screen--results')).toContainText(/DEPTH/i);
    expect(await N(page, 'getSavedRun')).toBeNull();
    expect(errors).toEqual([]);
  });

  test('Descend after a story Curator victory keeps the build and starts Endless at Depth 1', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await openGame(page);
    await N(page, 'unlockAll');
    await startDebugRun(page, { seed: 'E2E-DESCEND-1', style: 'ink', skipIntro: true });
    await autoAdvanceToResults(page);
    let st = await getState(page);
    expect(st.screen).toBe('results');
    expect(st.run.mode).toBe('story');
    expect(st.run.result).toBe('victory');
    await expect(page.locator('.result-banner')).toHaveClass(/is-win/);
    const descend = page.locator('[data-act="descend-run"]');
    await expect(descend).toBeVisible();
    const before = {
      tags: st.run.tags, chroma: st.run.chroma, hp: st.run.hp, maxHp: st.run.maxHp, style: st.run.style,
      ascension: st.run.ascension, ink: st.run.ink, tempers: st.run.tempers,
    };
    expect(before.ascension).toBe(0);
    await descend.click();
    await waitForScreen(page, 'next');
    st = await getState(page);
    expect(st.run.mode).toBe('endless');
    expect(st.run.result).toBeNull();
    expect(st.run.reward).toBeNull();
    expect(st.run.endless.depth).toBe(1);
    expect(st.run.endless.maxDepth).toBe(1);
    expect(st.run.path).toEqual([]);
    expect(st.run.stats.roomsCleared).toBe(0);
    expect(st.run.tags).toEqual(before.tags);
    expect(st.run.chroma).toBe(before.chroma);
    expect(st.run.hp).toBe(before.hp);
    expect(st.run.maxHp).toBe(before.maxHp);
    expect(st.run.style).toBe(before.style);
    expect(st.run.ink).toBe(before.ink);
    expect(st.run.tempers).toEqual(before.tempers);
    expect((await N(page, 'getSavedRun')).mode).toBe('endless');
    expect(await page.locator('.next-node.is-available').count()).toBeGreaterThanOrEqual(2);
    expect(await page.locator('.next-node.is-locked').count()).toBe(0);
    await expect(page.locator('.screen--next')).toContainText(/DEPTH\s*0?1/i);
    await expect(page.locator('.affix-pill').first()).toContainText(/BLOOD MOON/i);
    const cashBtn = page.locator('[data-act="cash-out"]');
    expect((await cashBtn.count()) === 0 || (await cashBtn.isDisabled())).toBe(true);
    expect(errors).toEqual([]);
  });
});
