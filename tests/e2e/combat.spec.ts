import { test, expect } from '@playwright/test';
import { openGame, getState, startDebugRun, enterFirstCombat } from './helpers';

test.describe('Real-time combat, LF2 controls and performance', () => {
  test('arrows move, J/K/L attack/jump/defend, double jump, roll, pause and 60fps HUD', async ({ page }) => {
    const errors = await openGame(page);
    await startDebugRun(page, { seed: 'E2E-INPUT-1', skipIntro: true });
    await enterFirstCombat(page);
    await page.waitForTimeout(1100);
    await page.evaluate(() => (window as any).__NEONINK__.calmEnemies(120000));

    await expect(page.locator('#hud')).not.toHaveClass(/is-hidden/);
    await expect(page.locator('.hud-player')).toContainText('RIN');
    await expect(page.locator('.hud-player')).toContainText('STREET');
    await expect(page.locator('#hud-hints')).toContainText('Attack');
    await expect(page.locator('#hud-hints')).toContainText('Defend');
    await expect(page.locator('#hud-hints')).toContainText('SUPERS');
    await expect(page.locator('#hud-hints')).not.toContainText('Dash');

    // Move right with ArrowRight
    let st = await getState(page);
    expect(st.sim.phase).toBe('fighting');
    const x0 = st.sim.player.x;
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(320);
    await page.keyboard.up('ArrowRight');
    st = await getState(page);
    expect(st.sim.player.x).toBeGreaterThan(x0 + 20);

    // Move up (depth) with ArrowUp
    const y0 = st.sim.player.y;
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(220);
    await page.keyboard.up('ArrowUp');
    st = await getState(page);
    expect(st.sim.player.y).toBeLessThan(y0 - 5);
    await page.waitForTimeout(80);

    // Attack with J starts a jab
    await page.keyboard.press('j');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.attack === 'jab', null, { timeout: 2500 });
    await page.waitForTimeout(480);

    // Jump (K), then K again in mid-air = Double Jump (flip)
    await page.keyboard.press('k');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.state === 'jump', null, { timeout: 2500 });
    await page.waitForTimeout(140);
    await page.keyboard.press('k');
    await page.waitForFunction(() => {
      const p = (window as any).__NEONINK__.getState().sim?.player;
      return p && p.doubleJumped === true && p.airJumpsLeft === 0;
    }, null, { timeout: 2500 });
    await page.waitForFunction(() => {
      const p = (window as any).__NEONINK__.getState().sim?.player;
      return p && p.state !== 'jump';
    }, null, { timeout: 4000 });
    st = await getState(page);
    expect(st.sim.player.airJumpsLeft).toBe(1);

    // Hold L = Guard; release = idle
    await page.keyboard.down('l');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.state === 'guard', null, { timeout: 1500 });
    await page.keyboard.up('l');
    await page.waitForFunction(() => ['idle', 'move'].includes((window as any).__NEONINK__.getState().sim?.player.state), null, { timeout: 1500 });

    // Hold L + press K = Evade Roll (i-frames)
    await page.keyboard.down('l');
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(40);
    await page.keyboard.press('k');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.state === 'roll', null, { timeout: 1500 });
    await page.keyboard.up('l');
    await page.keyboard.up('ArrowLeft');
    await page.waitForTimeout(420);

    // Pause with Esc: overlay shows, sim time freezes, enemies do not act
    await page.keyboard.press('Escape');
    await expect(page.locator('.pause-panel')).toBeVisible();
    await expect(page.locator('.pause-panel')).toContainText('PAUSED');
    await expect(page.locator('.pause-panel')).toContainText('Ink Burst');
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
    await page.waitForTimeout(1500);
    st = await getState(page);
    expect(st.avgFps).toBeGreaterThan(45);
    expect(st.errors).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('LF2 commands in real time: Defend+Right+Attack = Chroma Wave, Defend+Attack = Ink Burst; pickups + item slot', async ({ page }) => {
    const errors = await openGame(page);
    await startDebugRun(page, { seed: 'E2E-COMMANDS-1', skipIntro: true });
    await enterFirstCombat(page);
    await page.waitForTimeout(1000);
    await page.evaluate(() => (window as any).__NEONINK__.calmEnemies(120000));

    // Defend + Right + Attack → Chroma Wave (25 MP)
    await page.keyboard.down('ArrowRight');
    await page.keyboard.down('l');
    await page.waitForTimeout(50);
    await page.keyboard.press('j');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.attack === 'chroma_wave', null, { timeout: 2000 });
    let st = await getState(page);
    expect(st.sim.player.ink).toBe(25);
    expect(st.sim.player.facing).toBe(1);
    await page.keyboard.up('l');
    await page.keyboard.up('ArrowRight');
    await page.waitForFunction(() => ['idle', 'move', 'guard'].includes((window as any).__NEONINK__.getState().sim?.player.state), null, { timeout: 2500 });

    // Ink Soda restores +35 MP into the HUD
    const p = (await getState(page)).sim.player;
    await page.evaluate(({ x, y }) => { (window as any).__NEONINK__.spawnPickup('ink_soda', x + 2, y); }, { x: p.x, y: p.y });
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.ink === 60, null, { timeout: 2000 });
    await expect(page.locator('#hud-ink-text')).toContainText('MP 60 / 100');

    // Chroma Bomb goes into the item slot; next Attack throws it
    await page.evaluate(({ x, y }) => { (window as any).__NEONINK__.spawnPickup('chroma_bomb', x + 2, y); }, { x: p.x, y: p.y });
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.heldItem === 'chroma_bomb', null, { timeout: 2000 });
    await expect(page.locator('#hud-item')).toContainText('CHROMA BOMB');
    await expect(page.locator('#hud-hints')).toContainText('THROW BOMB');
    await page.keyboard.press('j');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.attack === 'item_throw', null, { timeout: 2000 });
    await expect(page.locator('#hud-item')).toContainText('ITEM SLOT');
    await page.waitForTimeout(520);
    await page.waitForFunction(() => ['idle', 'move'].includes((window as any).__NEONINK__.getState().sim?.player.state), null, { timeout: 2500 });

    // Neutral Defend + Attack = Ink Burst (35 MP)
    await page.keyboard.down('l');
    await page.waitForTimeout(40);
    await page.keyboard.press('j');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.attack === 'burst', null, { timeout: 2000 });
    st = await getState(page);
    expect(st.sim.player.ink).toBe(25);
    await page.keyboard.up('l');
    await page.waitForTimeout(600);

    // Guard Badge shows as active, then toggles off once its shield is gone (validated in unit; HUD wiring here).
    await expect(page.locator('#hud-badge')).toHaveClass(/is-off/);
    expect(errors).toEqual([]);
    expect((await getState(page)).errors).toEqual([]);
  });

  test('remapped keyboard keys control combat (no hardcoded keys): Attack=U, Defend=O, Pause=P', async ({ page }) => {
    const errors = await openGame(page);
    await page.locator('[data-act="open-settings-title"]').click();
    const rebind = async (action: string, key: string) => {
      await page.locator(`[data-bind-row="keyboard:${action}"] [data-act="rebind"]`).click();
      await page.keyboard.press(key);
      await page.waitForTimeout(60);
    };
    await rebind('attack', 'u');
    await rebind('defend', 'o');
    await rebind('pause', 'p');
    await page.locator('[data-act="settings-back"]').click();

    await startDebugRun(page, { seed: 'E2E-REBIND-1', skipIntro: true });
    await enterFirstCombat(page);
    await page.waitForTimeout(900);
    await page.evaluate(() => (window as any).__NEONINK__.calmEnemies(120000));
    let st = await getState(page);
    expect(st.profile.keyboard.attack).toBe('KeyU');
    expect(st.profile.keyboard.defend).toBe('KeyO');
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
    // New Defend key (O) guards; release returns to idle
    await page.keyboard.down('o');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.state === 'guard', null, { timeout: 2000 });
    await page.keyboard.up('o');
    await page.waitForFunction(() => ['idle', 'move'].includes((window as any).__NEONINK__.getState().sim?.player.state), null, { timeout: 1500 });
    // Hints reflect the custom bindings
    await expect(page.locator('#hud-hints')).toContainText('U');
    await expect(page.locator('#hud-hints')).toContainText('O');
    // Pause shows the custom binding and responds to P; Esc still works as fallback.
    await page.keyboard.press('p');
    await expect(page.locator('.pause-panel')).toBeVisible();
    await expect(page.locator('.pause-note')).toContainText('P');
    await page.keyboard.press('Escape');
    await expect(page.locator('.pause-panel')).toHaveCount(0);
    st = await getState(page);
    expect(st.errors).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('HUD bars mirror the sim: HP, 50 MP start, stage counter, item slot', async ({ page }) => {
    const errors = await openGame(page);
    await startDebugRun(page, { seed: 'E2E-HUD-1', skipIntro: true });
    await enterFirstCombat(page);
    await page.waitForTimeout(1000);
    const st = await getState(page);
    await expect(page.locator('#hud-hp-text')).toContainText(`${st.sim.player.maxHp}`);
    await expect(page.locator('#hud-ink-text')).toContainText('MP 50 / 100');
    await expect(page.locator('#hud-room-type')).toContainText('SKIRMISH');
    await expect(page.locator('#hud-wave')).toContainText('WAVE 1/');
    await expect(page.locator('.hud-portrait img')).toBeVisible();
    await expect(page.locator('#hud-item')).toContainText('ITEM SLOT');
    const hpWidth = await page.locator('#hud-hp-fill').evaluate((el) => (el as HTMLElement).style.width);
    expect(hpWidth).toBe('100%');
    expect(st.sim.player.ink).toBe(50);
    expect(errors).toEqual([]);
    expect(st.errors).toEqual([]);
  });
});
