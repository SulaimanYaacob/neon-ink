import { test, expect } from '@playwright/test';
import { openGame, getState, startDebugRun, enterFirstCombat, waitForScreen, frames } from './helpers';

test.describe('Smoke & UI shell', () => {
  test('boots to the title, opens menus, and produces no console errors', async ({ page }) => {
    const errors = await openGame(page);
    await expect(page.locator('.logo')).toContainText('NEON');
    await expect(page.locator('[data-act="open-style"]')).toBeVisible();
    await expect(page.locator('.title-stats')).toContainText('ink marks');

    // Hideout
    await page.locator('[data-act="open-hideout"]').click();
    await expect(page.locator('.screen-title')).toContainText('INK MARKS');
    await expect(page.locator('.unlock-card')).toHaveCount(8);
    await page.locator('[data-act="go-title"]').click();
    await expect(page.locator('.logo')).toBeVisible();

    // Settings, with How to Play living inside Options
    await page.locator('[data-act="open-settings-title"]').click();
    await expect(page.locator('.screen-title')).toContainText('CONTROLS');
    await page.locator('[data-act="open-howto"]').click();
    await expect(page.locator('.overlay')).toBeVisible();
    await expect(page.locator('.overlay')).toContainText('HOW TO PLAY');
    await page.locator('[data-act="close-howto"]').click();
    await expect(page.locator('.overlay')).toHaveCount(0);
    await expect(page.locator('.screen-title')).toContainText('CONTROLS');
    await page.locator('[data-act="open-howto"]').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.overlay')).toHaveCount(0);
    await expect(page.locator('.screen-title')).toContainText('CONTROLS');
    await page.locator('[data-act="settings-back"]').click();
    await expect(page.locator('.logo')).toBeVisible();

    const st = await getState(page);
    expect(st.screen).toBe('title');
    expect(st.errors).toEqual([]);
    expect(errors).toEqual([]);
    expect(await page.evaluate(() => (window as any).__NEONINK_GAME__.renderer.type)).toBe(1); // Canvas fallback in software WebGL
  });

  test('keyboard arrow navigation: arrows focus menu buttons, Enter opens Move List, Esc closes it', async ({ page }) => {
    const errors = await openGame(page);
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('[data-act="open-style"]')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('[data-act="open-movelist"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.howto-panel')).toBeVisible();
    await expect(page.locator('.howto-panel')).toContainText('MOVE LIST');
    await expect(page.locator('.howto-panel')).toContainText(/CHROMA WAVE/i);
    await expect(page.locator('.howto-panel')).toContainText('LEFT/RIGHT');
    await expect(page.locator('.howto-panel')).toContainText(/CHROMA BOMB/i);
    await page.keyboard.press('Escape');
    await expect(page.locator('.howto-panel')).toHaveCount(0);
    await expect(page.locator('.logo')).toBeVisible();
    expect((await getState(page)).errors).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('new run flow: style select → intro comic → map → combat → tag reward → save & continue', async ({ page }) => {
    const errors = await openGame(page);
    await page.locator('[data-act="open-style"]').click();
    await expect(page.locator('.style-card')).toHaveCount(3);
    // Fresh profile: Flow and Ink are locked, Street is selected.
    await expect(page.locator('.style-card[data-style="flow"]')).toBeDisabled();
    await expect(page.locator('.style-card[data-style="ink"]')).toBeDisabled();
    await expect(page.locator('.style-card[data-style="street"]')).toHaveClass(/is-selected/);
    // Seed input sanitizes characters and uppercases.
    await page.locator('#seed-input').fill('qa-flow-one!');
    await expect(page.locator('#seed-input')).toHaveValue('QA-FLOW-ONE');
    await page.locator('[data-act="begin-run"]').click();

    // Intro comic appears once
    await expect(page.locator('.comic-panel')).toHaveCount(3);
    await expect(page.locator('.comic-grid')).toContainText('RIN');
    await expect(page.locator('.comic-grid')).toContainText('CURATOR');
    await page.locator('[data-act="intro-done"]').click();
    await waitForScreen(page, 'map');
    let st = await getState(page);
    expect(st.run.seed).toBe('QA-FLOW-ONE');
    expect(st.run.style).toBe('street');
    expect(st.run.hp).toBe(100);
    expect(st.run.nextStep).toBe(0);
    await expect(page.locator('.map-node.is-available')).toHaveCount(1);

    // Enter first room and let the heuristic bot play it via real InputFrames.
    await page.locator('.map-node.is-available').first().click();
    await waitForScreen(page, 'combat');
    await expect(page.locator('#hud')).not.toHaveClass(/is-hidden/);
    await expect(page.locator('#hud-banner')).toContainText(/WAVE 1|THE CURATOR/);
    st = await getState(page);
    expect(st.sim).not.toBeNull();
    const res = await page.evaluate(() => (window as any).__NEONINK__.autoPlayCombat(60000));
    expect(res.ended).toBe(true);
    expect(res.victory).toBe(true);

    // Compact Next screen: three tag cards + next room buttons (locked until a tag is picked).
    await waitForScreen(page, 'next');
    await expect(page.locator('.next-reward-grid .tag-card')).toHaveCount(3);
    await expect(page.locator('.next-node.is-locked')).toHaveCount(2);
    await expect(page.locator('.next-node[data-node]').first()).toBeDisabled();
    st = await getState(page);
    expect(st.run.rerolls).toBe(1);
    await expect(page.locator('[data-act="reroll-reward"]')).toBeEnabled();
    await page.locator('[data-act="reroll-reward"]').click();
    await expect(page.locator('.next-reward-grid .tag-card')).toHaveCount(3);
    st = await getState(page);
    expect(st.run.rerolls).toBe(0);
    await expect(page.locator('[data-act="reroll-reward"]')).toBeDisabled();
    const tagId = await page.locator('.next-reward-grid .tag-card').first().getAttribute('data-tag');
    expect(tagId).toBeTruthy();
    await page.locator('.next-reward-grid .tag-card').first().click();
    // Picking the tag unlocks the room buttons but stays on the Next screen.
    await waitForScreen(page, 'next');
    await expect(page.locator('.next-node.is-available')).toHaveCount(2);
    await expect(page.locator('.next-node[data-node]').first()).toBeEnabled();
    await expect(page.locator('.next-reward-grid .tag-card')).toHaveCount(0);
    st = await getState(page);
    expect(st.run.nextStep).toBe(1);
    expect(st.run.tags[tagId!]).toBeGreaterThanOrEqual(1);
    await expect(page.locator('.owned-strip .tag-pill')).not.toHaveCount(0);
    // Optional route overlay toggles in place without leaving the Next screen.
    await page.locator('[data-act="toggle-route"]').click();
    await expect(page.locator('.next-route-panel')).toBeVisible();
    await page.locator('[data-act="toggle-route"]').click();
    await expect(page.locator('.next-route-panel')).toHaveCount(0);

    // Saved at map screen; reload and Continue Run restores seed, step and tags.
    await page.reload();
    await page.waitForFunction(() => (window as any).__NEONINK__?.getState().ready === true);
    await expect(page.locator('[data-act="continue-run"]')).toBeVisible();
    await page.locator('[data-act="continue-run"]').click();
    await waitForScreen(page, 'map');
    st = await getState(page);
    expect(st.run.seed).toBe('QA-FLOW-ONE');
    expect(st.run.nextStep).toBe(1);
    expect(st.run.tags[tagId!]).toBeGreaterThanOrEqual(1);
    expect(st.errors).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('continue hides when there is no saved run, and map nodes expose structure', async ({ page }) => {
    await openGame(page);
    await expect(page.locator('[data-act="continue-run"]')).toHaveCount(0);
    await startDebugRun(page, { seed: 'MAP-UI-TEST' });
    // 6 regular steps with 1-2 nodes each + boss. D1: 1 + 2 = 3 nodes, D2: 2 + 2 = 4, D3: 2 + 2 = 4 + boss.
    await expect(page.locator('.district-col')).toHaveCount(3);
    await expect(page.locator('.map-node')).toHaveCount(12);
    await expect(page.locator('.map-node.is-available')).toHaveCount(1);
    await expect(page.locator('.map-node.is-future').first()).toBeDisabled();
    await expect(page.locator('.map-node.node--boss')).toHaveClass(/is-future/);
    // Available node is the opening skirmish
    const firstId = await page.locator('.map-node.is-available').first().getAttribute('data-node');
    expect(firstId).toBe('s0-skirmish');
    // Abandon requires two clicks
    await page.locator('[data-act="abandon-run"]').click();
    await expect(page.locator('[data-act="abandon-run"]')).toContainText('Confirm Abandon');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-act="abandon-run"]')).toContainText('Abandon Run');
  });
});
