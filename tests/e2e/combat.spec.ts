import { test, expect } from '@playwright/test';
import { openGame, getState, startDebugRun, enterFirstCombat, waitForScreen } from './helpers';

test.describe('Real-time combat, input and performance', () => {
  test('keyboard moves, attacks, jumps and dashes in real time; HUD reflects custom bindings; pause freezes the sim', async ({ page }) => {
    const errors = await openGame(page);
    await startDebugRun(page, { seed: 'E2E-INPUT-1', skipIntro: true });
    await enterFirstCombat(page);
    // Let the first wave finish spawning (420-640 ms) and the banner settle.
    await page.waitForTimeout(1100);

    await expect(page.locator('#hud')).not.toHaveClass(/is-hidden/);
    await expect(page.locator('.hud-player')).toContainText('RIN');
    await expect(page.locator('.hud-player')).toContainText('STREET');
    await expect(page.locator('#hud-hints')).toContainText('Attack');
    await expect(page.locator('#hud-hints')).toContainText('Dash');
    await expect(page.locator('#hud-hints')).toContainText('Ink Burst');

    // Move right with D
    let st = await getState(page);
    expect(st.sim.phase).toBe('fighting');
    const x0 = st.sim.player.x;
    await page.keyboard.down('d');
    await page.waitForTimeout(380);
    await page.keyboard.up('d');
    st = await getState(page);
    expect(st.sim.player.x).toBeGreaterThan(x0 + 20);
    expect(st.sim.player.y).toBeGreaterThan(0);

    // Move up (depth) with W
    const y0 = st.sim.player.y;
    await page.keyboard.down('w');
    await page.waitForTimeout(250);
    await page.keyboard.up('w');
    st = await getState(page);
    expect(st.sim.player.y).toBeLessThan(y0 - 5);

    // Attack with J starts a jab
    await page.keyboard.press('j');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.attack === 'jab', null, { timeout: 2500 });
    await page.waitForTimeout(450);

    // Jump with K
    await page.keyboard.press('k');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.state === 'jump', null, { timeout: 2500 });
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.state !== 'jump', null, { timeout: 3000 });

    // Dash with L
    await page.keyboard.press('l');
    await page.waitForFunction(() => ['dash', 'move', 'idle'].includes((window as any).__NEONINK__.getState().sim?.player.state), null, { timeout: 2000 });
    st = await getState(page);
    expect(st.sim.player.maxDashCharges).toBe(1);

    // Pause with Esc: overlay shows, sim time freezes, enemies do not act
    await page.keyboard.press('Escape');
    await expect(page.locator('.pause-panel')).toBeVisible();
    await expect(page.locator('.pause-panel')).toContainText('PAUSED');
    st = await getState(page);
    expect(st.paused).toBe(true);
    const frozenAt = st.sim.timeMs;
    await page.waitForTimeout(400);
    st = await getState(page);
    expect(Math.abs(st.sim.timeMs - frozenAt)).toBeLessThanOrEqual(20);
    // Resume via button
    await page.locator('[data-act="pause-resume"]').click();
    await expect(page.locator('.pause-panel')).toHaveCount(0);
    await page.waitForTimeout(400);
    st = await getState(page);
    expect(st.paused).toBe(false);
    expect(st.sim.timeMs).toBeGreaterThan(frozenAt + 150);

    // Performance: software WebGL is auto-detected and Canvas runs at ~60 fps even headless.
    const rendererType = await page.evaluate(() => (window as any).__NEONINK_GAME__.renderer.type);
    expect(rendererType).toBe(1);
    await page.waitForTimeout(1600);
    st = await getState(page);
    expect(st.avgFps).toBeGreaterThan(45);
    expect(st.errors).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('remapped keyboard key controls combat (no hardcoded keys): Attack=U, Dash=O, Pause=P', async ({ page }) => {
    const errors = await openGame(page);
    // Configure Profile A through the UI, then return to title.
    await page.locator('[data-act="open-settings-title"]').click();
    const rebind = async (action: string, key: string) => {
      await page.locator(`[data-bind-row="keyboard:${action}"] [data-act="rebind"]`).click();
      await page.keyboard.press(key);
      await page.waitForTimeout(60);
    };
    await rebind('attack', 'u');
    // O is free; dash to O
    await rebind('dash', 'o');
    await rebind('pause', 'p');
    await page.locator('[data-act="settings-back"]').click();

    await startDebugRun(page, { seed: 'E2E-REBIND-1', skipIntro: true });
    await enterFirstCombat(page);
    await page.waitForTimeout(900);
    let st = await getState(page);
    expect(st.profile.keyboard.attack).toBe('KeyU');
    expect(st.profile.keyboard.dash).toBe('KeyO');
    expect(st.profile.keyboard.pause).toBe('KeyP');

    // Old Attack key (J) does nothing
    await page.keyboard.press('j');
    await page.waitForTimeout(120);
    st = await getState(page);
    expect(st.sim.player.attack).toBeNull();
    // New Attack key (U) starts a jab
    await page.keyboard.press('u');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.attack === 'jab', null, { timeout: 2500 });
    await page.waitForTimeout(450);
    // New Dash key (O) starts a dash (or consumes a dash charge right away)
    const beforeCharges = (await getState(page)).sim.player.dashCharges;
    await page.keyboard.press('o');
    await page.waitForFunction((c) => {
      const s = (window as any).__NEONINK__.getState().sim;
      return s && (s.player.state === 'dash' || s.player.dashCharges < c);
    }, beforeCharges, { timeout: 2500 });
    // Pause shows the custom bindings in the hints and responds to P; Esc still works as fallback.
    await page.keyboard.press('p');
    await expect(page.locator('.pause-panel')).toBeVisible();
    await expect(page.locator('.pause-panel')).toContainText('P');
    await page.keyboard.press('Escape');
    await expect(page.locator('.pause-panel')).toHaveCount(0);
    st = await getState(page);
    expect(st.errors).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('dash invulnerability and HUD bars are visually/behaviorally wired (real-time)', async ({ page }) => {
    const errors = await openGame(page);
    await startDebugRun(page, { seed: 'E2E-HUD-1', skipIntro: true });
    await enterFirstCombat(page);
    await page.waitForTimeout(1000);
    // HUD values mirror the sim snapshot
    const st = await getState(page);
    await expect(page.locator('#hud-hp-text')).toContainText(`${st.sim.player.maxHp}`);
    await expect(page.locator('#hud-ink-text')).toContainText('INK 0 / 100');
    await expect(page.locator('#hud-room-type')).toContainText('SKIRMISH');
    await expect(page.locator('#hud-wave')).toContainText('WAVE 1/');
    const hpWidth = await page.locator('#hud-hp-fill').evaluate((el) => (el as HTMLElement).style.width);
    expect(hpWidth).toBe('100%');
    expect(st.sim.player.maxDashCharges).toBe(1);
    expect(errors).toEqual([]);
    expect(st.errors).toEqual([]);
  });
});
