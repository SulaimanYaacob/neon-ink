import { test, expect } from '@playwright/test';
import { openGame, getState, startDebugRun, enterFirstCombat, calmAllEnemies } from './helpers';

test.describe('Real-time combat, LF2 controls and performance', () => {
  test('arrows move, J/K/L attack/jump/defend, double jump, roll, pause and 60fps HUD', async ({ page }) => {
    const errors = await openGame(page);
    await startDebugRun(page, { seed: 'E2E-INPUT-1', skipIntro: true });
    await enterFirstCombat(page);
    await calmAllEnemies(page);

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

  test('LF2 commands in real time: Defend+Right+Attack = Chroma Wave, Defend+Attack = Ink Burst; manual pickups + item slot', async ({ page }) => {
    const errors = await openGame(page);
    await startDebugRun(page, { seed: 'E2E-COMMANDS-1', skipIntro: true });
    await enterFirstCombat(page);
    await calmAllEnemies(page);

    // Defend + Right + Attack → Chroma Wave (25 MP; MP also regenerates slowly in combat).
    // Sample MP inside the waitForFunction itself so slow round-trips don't let regen blur the cost.
    const inkBeforeWave = (await getState(page)).sim.player.ink;
    await page.keyboard.down('ArrowRight');
    await page.keyboard.down('l');
    await page.waitForTimeout(50);
    const wavePromise = page.waitForFunction(() => {
      const p = (window as any).__NEONINK__.getState().sim?.player;
      return p?.attack === 'chroma_wave' ? p.ink : null;
    }, null, { timeout: 3000 });
    await page.keyboard.press('j');
    const inkAfterWave = (await (await wavePromise).jsonValue()) as number;
    let st = await getState(page);
    // 25 MP cost; allow for passive regen (+2/s) accumulating before/at execution.
    expect(inkAfterWave).toBeGreaterThan(inkBeforeWave - 26.5);
    expect(inkAfterWave).toBeLessThan(inkBeforeWave - 22);
    expect(st.sim.player.facing).toBe(1);
    await page.keyboard.up('l');
    await page.keyboard.up('ArrowRight');
    await page.waitForFunction(() => ['idle', 'move', 'guard'].includes((window as any).__NEONINK__.getState().sim?.player.state), null, { timeout: 2500 });

    // Items are NOT auto-collected: standing on an Ink Soda does nothing until Attack is pressed.
    const p = (await getState(page)).sim.player;
    const inkBeforeItem = p.ink;
    await page.evaluate(({ x, y }) => { (window as any).__NEONINK__.spawnPickup('ink_soda', x + 20, y); }, { x: p.x, y: p.y });
    await page.waitForTimeout(380);
    st = await getState(page);
    expect(st.sim.player.ink).toBeLessThan(inkBeforeItem + 5);
    expect(st.sim.pickups.some((k: any) => k.kind === 'ink_soda')).toBe(true);
    expect(st.sim.pickupPrompt).toMatchObject({ kind: 'ink_soda', usable: true });
    await expect(page.locator('#hud-hints')).toContainText('PICK UP');
    await expect(page.locator('#hud-hints')).toContainText('INK SODA');
    await page.keyboard.press('j');
    await page.waitForFunction((before: number) => (window as any).__NEONINK__.getState().sim?.player.ink > before + 30, inkBeforeItem, { timeout: 2000 });
    await page.waitForTimeout(250);
    st = await getState(page);
    expect(st.sim.pickups.some((k: any) => k.kind === 'ink_soda')).toBe(false);
    await expect(page.locator('#hud-ink-text')).toContainText(`MP ${Math.floor(st.sim.player.ink)} / 100`);

    // Chroma Bomb: picked up with Attack, occupies the slot, next Attack throws it.
    await page.evaluate(({ x, y }) => { (window as any).__NEONINK__.spawnPickup('chroma_bomb', x + 20, y); }, { x: p.x, y: p.y });
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.pickupPrompt?.kind === 'chroma_bomb', null, { timeout: 2000 });
    await expect(page.locator('#hud-hints')).toContainText('PICK UP');
    await page.keyboard.press('j');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.heldItem === 'chroma_bomb', null, { timeout: 2000 });
    await expect(page.locator('#hud-item')).toContainText('CHROMA BOMB');
    await expect(page.locator('#hud-hints')).toContainText('THROW BOMB');
    await page.waitForTimeout(240);
    await page.keyboard.press('j');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.attack === 'item_throw', null, { timeout: 2000 });
    await expect(page.locator('#hud-item')).toContainText('ITEM SLOT');
    await page.waitForTimeout(560);
    await page.waitForFunction(() => ['idle', 'move'].includes((window as any).__NEONINK__.getState().sim?.player.state), null, { timeout: 2500 });

    // Neutral Defend + Attack = Ink Burst (35 MP) — sample MP the moment the burst starts.
    const inkBeforeBurst = (await getState(page)).sim.player.ink;
    await page.keyboard.down('l');
    await page.waitForTimeout(40);
    const burstPromise = page.waitForFunction(() => {
      const p = (window as any).__NEONINK__.getState().sim?.player;
      return p?.attack === 'burst' ? p.ink : null;
    }, null, { timeout: 3000 });
    await page.keyboard.press('j');
    const inkAfterBurst = (await (await burstPromise).jsonValue()) as number;
    expect(inkAfterBurst).toBeGreaterThan(inkBeforeBurst - 36);
    expect(inkAfterBurst).toBeLessThan(inkBeforeBurst - 32.5);
    await page.keyboard.up('l');
    await page.waitForTimeout(600);

    await expect(page.locator('#hud-badge')).toHaveClass(/is-off/);
    expect(errors).toEqual([]);
    expect((await getState(page)).errors).toEqual([]);
  });

  test('Defend + direction is live-only in real time: release the arrow while holding Defend, next Attack is Ink Burst', async ({ page }) => {
    const errors = await openGame(page);
    await startDebugRun(page, { seed: 'E2E-STALE-1', skipIntro: true });
    await enterFirstCombat(page);
    await calmAllEnemies(page);

    // Pick up a soda first so there is enough MP for two supers.
    let p = (await getState(page)).sim.player;
    const ink0 = p.ink;
    await page.evaluate(({ x, y }) => { (window as any).__NEONINK__.spawnPickup('ink_soda', x + 20, y); }, { x: p.x, y: p.y });
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.pickupPrompt?.kind === 'ink_soda', null, { timeout: 2000 });
    await page.keyboard.press('j');
    await page.waitForFunction((before: number) => (window as any).__NEONINK__.getState().sim?.player.ink > before + 30, ink0, { timeout: 2000 });
    await page.waitForTimeout(260);

    // Defend + Right + Attack => Chroma Wave. Keep Defend held, release Right.
    await page.keyboard.down('ArrowRight');
    await page.keyboard.down('l');
    await page.waitForTimeout(50);
    await page.keyboard.press('j');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.attack === 'chroma_wave', null, { timeout: 2000 });
    await page.keyboard.up('ArrowRight');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.state === 'guard', null, { timeout: 3000 });
    const inkBeforeBurst = (await getState(page)).sim.player.ink;
    // Defend is still down, no arrow is held: the old direction must NOT repeat.
    await page.keyboard.press('j');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.attack === 'burst', null, { timeout: 2000 });
    const st = await getState(page);
    expect(st.sim.player.ink).toBeGreaterThan(inkBeforeBurst - 36);
    expect(st.sim.player.ink).toBeLessThan(inkBeforeBurst - 32.5);
    await page.keyboard.up('l');
    expect(errors).toEqual([]);
  });

  test('stage clear opens the exit gate; the room does not auto-finish and running right through the gate reaches the compact Next screen', async ({ page }) => {
    const errors = await openGame(page);
    await startDebugRun(page, { seed: 'E2E-EXIT-1', skipIntro: true });
    await enterFirstCombat(page);
    await calmAllEnemies(page);
    expect(await page.evaluate(() => (window as any).__NEONINK__.clearRoom())).toBe(true);
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.phase === 'victory', null, { timeout: 3000 });
    let st = await getState(page);
    expect(st.screen).toBe('combat');
    expect(st.sim.exitOpen).toBe(true);
    expect(st.sim.readyToFinish).toBe(false);
    await expect(page.locator('#hud-banner')).toContainText('STAGE CLEAR');
    await expect(page.locator('#hud-hints')).toContainText('RUN TO EXIT');
    // Wait in place: no automatic reward screen. The gate stays open until we run to it.
    await page.waitForTimeout(1500);
    st = await getState(page);
    expect(st.screen).toBe('combat');
    expect(st.sim.readyToFinish).toBe(false);
    // Run right: the run builds speed and crosses the exit threshold at the far right.
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().screen === 'next', null, { timeout: 7000 });
    await page.keyboard.up('ArrowRight');
    // Compact Next screen: tag reward cards on the left, next-room buttons locked until a tag is picked.
    await expect(page.locator('.screen--next')).toBeVisible();
    await expect(page.locator('.next-reward-grid .tag-card').first()).toBeVisible();
    await expect(page.locator('.next-node.is-locked').first()).toBeDisabled();
    expect((await getState(page)).errors).toEqual([]);
    expect(errors).toEqual([]);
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
    await calmAllEnemies(page);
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

  test('Perfect Parry in real time: a fresh Defend press negates a normal hit, exact window expiry only blocks, and Attack performs Crit Sweep', async ({ page }) => {
    const errors = await openGame(page);
    await startDebugRun(page, { seed: 'E2E-PARRY-1', skipIntro: true });
    await enterFirstCombat(page);
    // Let every enemy finish entering, then keep AI quiet so only our deterministic normal-class
    // strikes land (the strike hook goes through the real hitPlayer resolution).
    await calmAllEnemies(page);
    const hpBefore = (await getState(page)).sim.player.hp;

    // Press Defend: the fresh press arms the 180 ms Perfect Parry window.
    await page.keyboard.down('l');
    await page.waitForFunction(() => {
      const sim = (window as any).__NEONINK__.getState().sim;
      return sim && sim.player.state === 'guard' && sim.player.guardFreshMs > 60;
    }, null, { timeout: 1500 });
    // A normal-class hit inside the window is parried: no damage, no stagger, crit window opens.
    const struck = await page.evaluate(() => (window as any).__NEONINK__.enemyStrike(12, { stagger: 22 }));
    expect(struck).toBe(true);
    let st = await getState(page);
    expect(st.sim.player.state).toBe('guard');
    expect(st.sim.player.parryCritMs).toBeGreaterThan(400);
    expect(st.sim.player.guardStagger).toBe(0);
    expect(st.sim.player.hp).toBe(hpBefore);
    await expect(page.locator('#hud-hints')).toContainText('CRIT SWEEP READY');

    // Attack during the crit window while still holding Defend = Crit Sweep (0 MP, not Ink Burst).
    const inkBefore = st.sim.player.ink;
    await page.keyboard.press('j');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.attack === 'crit_sweep', null, { timeout: 2000 });
    await page.keyboard.up('l');
    st = await getState(page);
    expect(st.sim.player.parryCritMs).toBe(0);
    expect(st.sim.player.ink).toBeGreaterThanOrEqual(inkBefore);

    // Wait for Crit Sweep to fully recover, then prove the window really expires: a stale held
    // guard (pressed > 180 ms ago) only blocks the same normal strike — 20% chip + stagger, no parry.
    await page.waitForFunction(() => ['idle', 'move'].includes((window as any).__NEONINK__.getState().sim?.player.state ?? ''), null, { timeout: 5000 });
    const hpLate = (await getState(page)).sim.player.hp;
    await page.keyboard.down('l');
    await page.waitForTimeout(280);
    await page.evaluate(() => (window as any).__NEONINK__.enemyStrike(12, { stagger: 22 }));
    st = await getState(page);
    expect(st.sim.player.state).toBe('guard');
    expect(st.sim.player.parryCritMs).toBe(0);
    expect(st.sim.player.guardStagger).toBeGreaterThan(0);
    expect(st.sim.player.hp).toBeLessThan(hpLate);
    expect(st.sim.player.hp).toBeGreaterThanOrEqual(hpLate - 3); // 20% chip of 12 = 2 (min 1)
    await page.keyboard.up('l');
    expect(errors).toEqual([]);
    expect(st.errors).toEqual([]);
  });

  test('blocked pickups: full MP shows MP FULL on the HUD, the soda stays on the floor, and Attack falls back to a jab', async ({ page }) => {
    const errors = await openGame(page);
    await startDebugRun(page, { seed: 'E2E-MPFULL-1', skipIntro: true });
    await enterFirstCombat(page);
    await calmAllEnemies(page);

    // Pick up sodas with Attack until MP is full (no auto-collect on touch).
    for (let i = 0; i < 3; i++) {
      const cur = await getState(page);
      if (cur.sim.player.ink >= 100) break;
      const p = cur.sim.player;
      await page.evaluate(({ x, y }) => { (window as any).__NEONINK__.spawnPickup('ink_soda', x + 20, y); }, { x: p.x, y: p.y });
      await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.pickupPrompt?.kind === 'ink_soda', null, { timeout: 2000 });
      const before = (await getState(page)).sim.player.ink;
      await page.keyboard.press('j');
      await page.waitForFunction((prev: number) => (window as any).__NEONINK__.getState().sim?.player.ink > prev, before, { timeout: 2000 });
      await page.waitForFunction(() => ['idle', 'move', 'guard'].includes((window as any).__NEONINK__.getState().sim?.player.state), null, { timeout: 2000 });
      await page.waitForTimeout(80);
    }
    let st = await getState(page);
    expect(st.sim.player.ink).toBe(100);
    const p = st.sim.player;
    await page.evaluate(({ x, y }) => { (window as any).__NEONINK__.spawnPickup('ink_soda', x + 20, y); }, { x: p.x, y: p.y });
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.pickupPrompt?.kind === 'ink_soda', null, { timeout: 2000 });
    st = await getState(page);
    expect(st.sim.pickupPrompt).toMatchObject({ kind: 'ink_soda', usable: false, reason: 'MP FULL' });
    await expect(page.locator('#hud-hints')).toContainText('MP FULL');
    await expect(page.locator('#hud-hints')).toContainText('INK SODA');
    // Blocked prompt: Attack is a normal jab, the soda stays on the floor and MP is unchanged.
    await page.keyboard.press('j');
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.attack === 'jab', null, { timeout: 2000 });
    st = await getState(page);
    expect(st.sim.player.ink).toBe(100);
    expect(st.sim.pickups.some((k: any) => k.kind === 'ink_soda')).toBe(true);
    expect(errors).toEqual([]);
    expect(st.errors).toEqual([]);
  });

  test('HUD bars mirror the sim: HP, MP start + gradual regen, stage counter, item slot', async ({ page }) => {
    const errors = await openGame(page);
    await startDebugRun(page, { seed: 'E2E-HUD-1', skipIntro: true });
    await enterFirstCombat(page);
    await page.waitForTimeout(700);
    const st = await getState(page);
    await expect(page.locator('#hud-hp-text')).toContainText(`${st.sim.player.maxHp}`);
    // MP starts at 50 and regenerates ~2/s while fighting, so by now it is slightly above 50.
    await expect(page.locator('#hud-ink-text')).toContainText(/MP \d+ \/ 100/);
    const mpText = await page.locator('#hud-ink-text').textContent();
    const shown = Number(/MP (\d+)/.exec(mpText ?? '')?.[1] ?? -1);
    expect(shown).toBeGreaterThanOrEqual(50);
    expect(st.sim.player.ink).toBeGreaterThan(50);
    expect(st.sim.player.ink).toBeLessThan(56);
    await expect(page.locator('#hud-room-type')).toContainText('SKIRMISH');
    await expect(page.locator('#hud-wave')).toContainText('WAVE 1/');
    await expect(page.locator('.hud-portrait img')).toBeVisible();
    await expect(page.locator('#hud-item')).toContainText('ITEM SLOT');
    // Diegetic defense indicators replaced the old HUD stagger and boss poise bars.
    await expect(page.locator('#hud-stagger-bar')).toHaveCount(0);
    await expect(page.locator('#hud-boss-poise')).toHaveCount(0);
    await expect(page.locator('#hud-badge')).toBeVisible();
    const hpWidth = await page.locator('#hud-hp-fill').evaluate((el) => (el as HTMLElement).style.width);
    expect(hpWidth).toBe('100%');
    const inkBefore = (await getState(page)).sim.player.ink;
    await page.waitForTimeout(700);
    const inkAfter = (await getState(page)).sim.player.ink;
    expect(inkAfter).toBeGreaterThan(inkBefore + 0.8);
    expect(errors).toEqual([]);
    expect(st.errors).toEqual([]);
  });
});
