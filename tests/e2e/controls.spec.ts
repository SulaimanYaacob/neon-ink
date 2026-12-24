import { test, expect } from '@playwright/test';
import {
  openGame, openSettingsFromTitle, bindRow, rebindKey, rebindPad, tapPad, getState, startDebugRun,
  enterFirstCombat, installMockPad,
} from './helpers';

test.describe('Customizable controls', () => {
  test('keyboard: defaults (arrows + J/K/L), rebind, conflicts (swap/replace/cancel), reset, persistence and 3 profiles', async ({ page }) => {
    const errors = await openGame(page);
    await openSettingsFromTitle(page);

    const atk = bindRow(page, 'keyboard', 'attack');
    const jump = bindRow(page, 'keyboard', 'jump');
    const defend = bindRow(page, 'keyboard', 'defend');
    await expect(atk.locator('.kbd-badge')).toHaveText('J');
    await expect(jump.locator('.kbd-badge')).toHaveText('K');
    await expect(defend.locator('.kbd-badge')).toHaveText('L');
    await expect(bindRow(page, 'keyboard', 'left').locator('.kbd-badge')).toHaveText('LEFT');

    // Simple rebind: Attack J → U
    await rebindKey(page, 'attack', 'u');
    await expect(atk.locator('.kbd-badge')).toHaveText('U');
    let st = await getState(page);
    expect(st.profile.keyboard.attack).toBe('KeyU');
    expect(st.profile.keyboard.jump).toBe('KeyK');

    // Conflict + Swap: Jump → U conflicts with Attack; swap makes Attack=K, Jump=U
    await rebindKey(page, 'jump', 'u');
    await expect(page.locator('.conflict-bar')).toContainText('Attack');
    await page.locator('[data-act="conflict-swap"]').click();
    st = await getState(page);
    expect(st.profile.keyboard.attack).toBe('KeyK');
    expect(st.profile.keyboard.jump).toBe('KeyU');
    await expect(atk.locator('.kbd-badge')).toHaveText('K');
    await expect(jump.locator('.kbd-badge')).toHaveText('U');

    // Conflict + Replace: Defend → K conflicts with Attack; Defend gets K, Attack is unbound
    await rebindKey(page, 'defend', 'k');
    await expect(page.locator('.conflict-bar')).toContainText('Attack');
    await page.locator('[data-act="conflict-replace"]').click();
    st = await getState(page);
    expect(st.profile.keyboard.defend).toBe('KeyK');
    expect(st.profile.keyboard.attack).toBe('');
    await expect(defend.locator('.kbd-badge')).toHaveText('K');
    await expect(atk.locator('.kbd-badge')).toHaveText('-');

    // Conflict + Keep old: rebind Jump to K (Defend's key), then cancel — bindings unchanged
    await rebindKey(page, 'jump', 'k');
    await expect(page.locator('.conflict-bar')).toContainText('Defend');
    await page.locator('[data-act="conflict-cancel"]').click();
    st = await getState(page);
    expect(st.profile.keyboard.jump).toBe('KeyU');
    expect(st.profile.keyboard.defend).toBe('KeyK');

    // Esc cancels capture without changing the binding
    await bindRow(page, 'keyboard', 'jump').locator('[data-act="rebind"]').click();
    await expect(jump.locator('.kbd-badge')).toContainText('PRESS A KEY');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-role="settings-msg"]')).toContainText('cancelled');
    st = await getState(page);
    expect(st.profile.keyboard.jump).toBe('KeyU');
    await expect(jump.locator('.kbd-badge')).toHaveText('U');

    // Reset device restores the LF2-style default layout
    await page.locator('[data-act="reset-device"][data-device="keyboard"]').click();
    st = await getState(page);
    expect(st.profile.keyboard).toEqual({
      left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
      attack: 'KeyJ', jump: 'KeyK', defend: 'KeyL', pause: 'Escape',
    });

    // Persistence across reload: Profile A Attack → U
    await rebindKey(page, 'attack', 'u');
    await page.reload();
    await page.waitForFunction(() => (window as any).__NEONINK__?.getState().ready === true);
    await openSettingsFromTitle(page);
    await expect(bindRow(page, 'keyboard', 'attack').locator('.kbd-badge')).toHaveText('U');
    st = await getState(page);
    expect(st.activeProfile).toBe(0);
    expect(st.profile.keyboard.attack).toBe('KeyU');

    // Profile B is independent from Profile A
    await page.locator('[data-act="profile"][data-profile="1"]').click();
    await expect(page.locator('.chip--cyan')).toContainText('ACTIVE PROFILE B');
    await expect(bindRow(page, 'keyboard', 'attack').locator('.kbd-badge')).toHaveText('J');
    await rebindKey(page, 'attack', 'o');
    await expect(bindRow(page, 'keyboard', 'attack').locator('.kbd-badge')).toHaveText('O');
    await page.locator('[data-act="profile"][data-profile="0"]').click();
    await expect(bindRow(page, 'keyboard', 'attack').locator('.kbd-badge')).toHaveText('U');
    await page.locator('[data-act="profile"][data-profile="1"]').click();
    await expect(bindRow(page, 'keyboard', 'attack').locator('.kbd-badge')).toHaveText('O');

    // Active profile + mappings persist across reload
    await page.reload();
    await page.waitForFunction(() => (window as any).__NEONINK__?.getState().ready === true);
    await openSettingsFromTitle(page);
    await expect(page.locator('.chip--cyan')).toContainText('ACTIVE PROFILE B');
    await expect(bindRow(page, 'keyboard', 'attack').locator('.kbd-badge')).toHaveText('O');
    st = await getState(page);
    expect(st.activeProfile).toBe(1);
    expect(st.profile.keyboard.attack).toBe('KeyO');

    // Reset whole profile only affects Profile B
    await page.locator('[data-act="reset-profile"]').click();
    await expect(bindRow(page, 'keyboard', 'attack').locator('.kbd-badge')).toHaveText('J');
    await page.locator('[data-act="profile"][data-profile="0"]').click();
    await expect(bindRow(page, 'keyboard', 'attack').locator('.kbd-badge')).toHaveText('U');

    st = await getState(page);
    expect(st.errors).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('remapped pause works, Esc/Start stay as system pause, pause → settings → back keeps HUD intact', async ({ page }) => {
    const errors = await openGame(page);
    await openSettingsFromTitle(page);
    await rebindKey(page, 'pause', 'p');
    await expect(bindRow(page, 'keyboard', 'pause').locator('.kbd-badge')).toHaveText('P');
    let st = await getState(page);
    expect(st.profile.keyboard.pause).toBe('KeyP');
    await page.locator('[data-act="settings-back"]').click();

    await startDebugRun(page, { seed: 'CTRL-PAUSE', skipIntro: true });
    await enterFirstCombat(page);
    await page.waitForTimeout(150);
    await page.evaluate(() => (window as any).__NEONINK__.calmEnemies(120000));

    // Custom Pause binding toggles pause/resume
    await page.keyboard.press('p');
    await expect(page.locator('.pause-panel')).toBeVisible();
    expect((await getState(page)).paused).toBe(true);
    await page.keyboard.press('p');
    await expect(page.locator('.pause-panel')).toHaveCount(0);
    expect((await getState(page)).paused).toBe(false);

    // Reserved Esc still pauses and resumes even though Pause is remapped
    await page.keyboard.press('Escape');
    await expect(page.locator('.pause-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.pause-panel')).toHaveCount(0);

    // Pause → Options → Back returns to the pause overlay and HUD survives a resume
    await page.keyboard.press('Escape');
    await expect(page.locator('.pause-panel')).toBeVisible();
    await page.locator('[data-act="pause-settings"]').click();
    await expect(page.locator('.screen-title')).toContainText('CONTROLS');
    await expect(page.locator('.pause-panel')).toHaveCount(0);
    await page.locator('[data-act="settings-back"]').click();
    await expect(page.locator('.pause-panel')).toBeVisible();
    await page.locator('[data-act="pause-resume"]').click();
    await expect(page.locator('.pause-panel')).toHaveCount(0);
    await expect(page.locator('.hud-player')).toBeVisible();
    await expect(page.locator('.hud-player')).toContainText('RIN');
    st = await getState(page);
    expect(st.paused).toBe(false);
    expect(st.sim).not.toBeNull();
    expect(st.errors).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('controller: A/X/B defaults, remap buttons, reserved inputs, conflict replace, reset, Start pause, in-game use', async ({ page }) => {
    await page.addInitScript(installMockPad());
    const errors = await openGame(page);
    await openSettingsFromTitle(page);
    await page.locator('[data-act="tab"][data-tab="gamepad"]').click();
    await expect(page.locator('#pad-status')).toContainText('Controller connected');

    const atk = bindRow(page, 'gamepad', 'attack');
    const jump = bindRow(page, 'gamepad', 'jump');
    const defend = bindRow(page, 'gamepad', 'defend');
    await expect(atk.locator('.kbd-badge')).toHaveText('X');
    await expect(jump.locator('.kbd-badge')).toHaveText('A');
    await expect(defend.locator('.kbd-badge')).toHaveText('B');

    // Rebind Attack X → RB (button 5)
    await rebindPad(page, 'attack', 5);
    await expect(atk.locator('.kbd-badge')).toHaveText('RB');
    let st = await getState(page);
    expect(st.profile.gamepad.attack).toBe(5);
    expect(st.profile.gamepad.jump).toBe(0);

    // Reserved D-pad button is rejected with a clear message and does not bind
    await jump.locator('[data-act="rebind"]').click();
    await expect(jump.locator('.kbd-badge')).toContainText('PRESS A BUTTON');
    await tapPad(page, 12);
    await expect(page.locator('[data-role="settings-msg"]')).toContainText('reserved');
    st = await getState(page);
    expect(st.profile.gamepad.jump).toBe(0);
    await expect(jump.locator('.kbd-badge')).toHaveText('A');

    // Conflict + Replace: Jump → RB conflicts with Attack; Jump gets RB, Attack unbound
    await rebindPad(page, 'jump', 5);
    await expect(page.locator('.conflict-bar')).toContainText('Attack');
    await page.locator('[data-act="conflict-replace"]').click();
    st = await getState(page);
    expect(st.profile.gamepad.jump).toBe(5);
    expect(st.profile.gamepad.attack).toBe(-1);
    await expect(jump.locator('.kbd-badge')).toHaveText('RB');
    await expect(atk.locator('.kbd-badge')).toHaveText('-');

    // Reset controller defaults: A Jump, X Attack, B Defend
    await page.locator('[data-act="reset-device"][data-device="gamepad"]').click();
    st = await getState(page);
    expect(st.profile.gamepad).toEqual({ attack: 2, jump: 0, defend: 1, pause: 9 });

    // Rebind Attack → RB again, then verify it is usable in combat and Start always pauses/resumes.
    await rebindPad(page, 'attack', 5);
    await page.locator('[data-act="settings-back"]').click();
    await startDebugRun(page, { seed: 'CTRL-PAD', skipIntro: true });
    await enterFirstCombat(page);
    await page.waitForTimeout(120);
    await page.evaluate(() => (window as any).__NEONINK__.calmEnemies(120000));

    await tapPad(page, 9);
    await expect(page.locator('.pause-panel')).toBeVisible();
    expect((await getState(page)).paused).toBe(true);
    await tapPad(page, 9);
    await expect(page.locator('.pause-panel')).toHaveCount(0);
    expect((await getState(page)).paused).toBe(false);

    // Pressing the newly bound RB button (5) starts an attack
    await page.evaluate(() => (window as any).__mockPad.setButton(5, true));
    await page.waitForFunction(() => (window as any).__NEONINK__.getState().sim?.player.attack != null, null, { timeout: 4000 });
    await page.evaluate(() => (window as any).__mockPad.setButton(5, false));
    st = await getState(page);
    expect(st.profile.gamepad.attack).toBe(5);
    expect(st.errors).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('settings: volume sliders, deadzone, shake and rumble toggles persist across reload', async ({ page }) => {
    const errors = await openGame(page);
    await openSettingsFromTitle(page);

    // Sliders
    await page.locator('input[data-setting="master"]').fill('0.35');
    await page.locator('input[data-setting="music"]').fill('0.2');
    await page.locator('input[data-setting="sfx"]').fill('0.5');
    await page.locator('input[data-setting="deadzone"]').fill('0.36');
    await expect(page.locator('#vol-master-val')).toHaveText('35%');
    await expect(page.locator('#deadzone-val')).toHaveText('0.36');

    // Toggles
    const shake = page.locator('input[data-setting="screenShake"]');
    const rumble = page.locator('input[data-setting="rumble"]');
    await shake.uncheck();
    await rumble.uncheck();

    let st = await getState(page);
    expect(st.settings.volumes).toEqual({ master: 0.35, music: 0.2, sfx: 0.5 });
    expect(st.settings.deadzone).toBeCloseTo(0.36, 5);
    expect(st.settings.screenShake).toBe(false);
    expect(st.settings.rumble).toBe(false);

    await page.reload();
    await page.waitForFunction(() => (window as any).__NEONINK__?.getState().ready === true);
    st = await getState(page);
    expect(st.settings.volumes).toEqual({ master: 0.35, music: 0.2, sfx: 0.5 });
    expect(st.settings.deadzone).toBeCloseTo(0.36, 5);
    expect(st.settings.screenShake).toBe(false);
    expect(st.settings.rumble).toBe(false);

    await openSettingsFromTitle(page);
    await expect(page.locator('#vol-master-val')).toHaveText('35%');
    await expect(page.locator('#deadzone-val')).toHaveText('0.36');
    await expect(page.locator('input[data-setting="screenShake"]')).not.toBeChecked();
    await expect(page.locator('input[data-setting="rumble"]')).not.toBeChecked();
    expect(errors).toEqual([]);
  });
});
