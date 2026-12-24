import { expect, type Page } from '@playwright/test';

export async function openGame(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  await page.goto('/?test=1');
  await page.waitForFunction(() => (window as any).__NEONINK__?.getState().ready === true, null, { timeout: 30_000 });
  return errors;
}

export async function getState(page: Page): Promise<any> {
  return page.evaluate(() => (window as any).__NEONINK__.getState());
}

export async function currentChoices(page: Page): Promise<Array<{ id: string; type: string; district: number; label: string }>> {
  return page.evaluate(() => (window as any).__NEONINK__.currentChoices());
}

export async function waitForScreen(page: Page, screen: string, timeout = 10_000): Promise<void> {
  await page.waitForFunction((s) => (window as any).__NEONINK__.getState().screen === s, screen, { timeout });
}

export async function startDebugRun(page: Page, opts: { seed: string; style?: string; ascension?: number; skipIntro?: boolean; unlockAll?: boolean }): Promise<void> {
  if (opts.unlockAll) {
    await page.evaluate(() => (window as any).__NEONINK__.unlockAll());
  }
  await page.evaluate((o) => (window as any).__NEONINK__.startRun(o), {
    seed: opts.seed, style: opts.style ?? 'street', ascension: opts.ascension ?? 0, skipIntro: opts.skipIntro ?? true,
  });
  await waitForScreen(page, 'map');
}

export async function enterFirstCombat(page: Page): Promise<void> {
  await page.locator('.map-node.is-available').first().click();
  await waitForScreen(page, 'combat');
}

/**
 * Keep enemy AI passive for a test: enemies still entering override the debug calm with their
 * opening cooldown, and a finished attack overwrites its recover cooldown — so re-apply the calm
 * until every enemy has entered, no attack is in flight, and Rin is standing again.
 */
export async function calmAllEnemies(page: Page, ms = 120_000): Promise<void> {
  const calm = () => page.evaluate((v) => (window as any).__NEONINK__.calmEnemies(v), ms);
  for (let i = 0; i < 60; i++) {
    await calm();
    const settled = await page.evaluate(() => {
      const sim = (window as any).__NEONINK__.getState().sim;
      return !!sim && sim.enemies.length > 0 && sim.enemies.every((e: any) => e.state !== 'spawn' && e.state !== 'attack');
    });
    if (settled) break;
    await page.waitForTimeout(80);
  }
  for (let i = 0; i < 8; i++) {
    await calm();
    await page.waitForTimeout(55);
  }
  await page.waitForFunction(() => {
    const sim = (window as any).__NEONINK__.getState().sim;
    if (!sim) return false;
    return ['idle', 'move'].includes(sim.player.state) && sim.enemies.every((e: any) => !e.dead && e.state !== 'attack');
  }, null, { timeout: 8000 }).catch(() => {});
  await calm();
}

export async function openSettingsFromTitle(page: Page): Promise<void> {
  await page.locator('[data-act="open-settings-title"]').click();
  await expect(page.locator('.screen-title')).toContainText('CONTROLS');
}

export function bindRow(page: Page, device: 'keyboard' | 'gamepad', action: string) {
  return page.locator(`[data-bind-row="${device}:${action}"]`);
}

export async function rebindKey(page: Page, action: string, key: string): Promise<void> {
  const row = bindRow(page, 'keyboard', action);
  await row.locator('[data-act="rebind"]').click();
  await expect(row.locator('.kbd-badge')).toContainText('PRESS A KEY');
  await page.keyboard.press(key);
}

export async function rebindPad(page: Page, action: string, button: number): Promise<void> {
  const row = bindRow(page, 'gamepad', action);
  await row.locator('[data-act="rebind"]').click();
  await expect(row.locator('.kbd-badge')).toContainText('PRESS A BUTTON');
  await tapPad(page, button);
}

export async function tapPad(page: Page, button: number, holdMs = 130): Promise<void> {
  await page.evaluate((b) => (window as any).__mockPad.setButton(b, true), button);
  await page.waitForTimeout(holdMs);
  await page.evaluate((b) => (window as any).__mockPad.setButton(b, false), button);
  await page.waitForTimeout(110);
}

export function installMockPad(): () => void {
  return () => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    const axes = [0, 0];
    const pad = { connected: true, id: 'Mock Pad', index: 0, mapping: 'standard', buttons, axes };
    (window as any).__mockPad = {
      setButton(i: number, pressed: boolean) { buttons[i]!.pressed = pressed; buttons[i]!.value = pressed ? 1 : 0; },
      setAxis(x: number, y: number) { axes[0] = x; axes[1] = y; },
      clear() { for (const b of buttons) { b.pressed = false; b.value = 0; } axes[0] = 0; axes[1] = 0; },
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
  };
}

/** Resize the page viewport to 1280x720 and wait a couple of frames. */
export async function frames(page: Page, n = 2): Promise<void> {
  await page.evaluate((count) => new Promise<void>((resolve) => {
    let i = 0;
    const step = () => { if (++i >= count) resolve(); else requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }), n);
}
