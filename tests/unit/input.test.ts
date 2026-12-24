import { describe, it, expect, vi, afterEach } from 'vitest';
import { InputManager } from '../../src/core/input';
import { defaultMeta, defaultSettings, type StorageLike } from '../../src/core/storage';

function makePad(buttonsPressed: number[] = [], axes: number[] = [0, 0]) {
  const buttons = Array.from({ length: 17 }, (_, i) => ({
    pressed: buttonsPressed.includes(i),
    value: buttonsPressed.includes(i) ? 1 : 0,
  }));
  return { connected: true, buttons, axes };
}

function setPads(pads: any[]) {
  Object.defineProperty(globalThis, 'navigator', {
    value: { getGamepads: () => pads },
    configurable: true,
    writable: true,
  });
}

function mem(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

afterEach(() => {
  vi.unstubAllGlobals();
  try {
    delete (globalThis as any).navigator;
  } catch {
    // ignore
  }
});

describe('InputManager bindings & profiles', () => {
  it('validates reserved keys/buttons', () => {
    const input = new InputManager(defaultSettings(), () => undefined);
    expect(input.validateBinding('keyboard', 'attack', 'Escape')).toBe('reserved');
    expect(input.validateBinding('keyboard', 'pause', 'Escape')).toBe('ok');
    expect(input.validateBinding('keyboard', 'attack', 'KeyQ')).toBe('ok');
    expect(input.validateBinding('gamepad', 'attack', 9)).toBe('reserved');
    expect(input.validateBinding('gamepad', 'pause', 9)).toBe('ok');
    expect(input.validateBinding('gamepad', 'attack', 12)).toBe('reserved');
    expect(input.validateBinding('gamepad', 'attack', 2)).toBe('ok');
    expect(input.validateBinding('gamepad', 'attack', 99)).toBe('invalid');
  });

  it('detects conflicts and resolves via swap/replace/clear', () => {
    let changes = 0;
    const input = new InputManager(defaultSettings(), () => { changes++; });
    expect(input.findConflict('keyboard', 'attack', 'KeyK')).toBe('jump');
    expect(input.findConflict('keyboard', 'attack', 'KeyQ')).toBeNull();
    expect(input.findConflict('gamepad', 'defend', 2)).toBe('attack');

    // swap Attack <-> Jump
    input.swapBindings('keyboard', 'attack', 'jump');
    expect(input.keyboard.attack).toBe('KeyK');
    expect(input.keyboard.jump).toBe('KeyJ');
    expect(changes).toBe(1);

    // replace jump with defend's key after clearing defend
    input.setBinding('keyboard', 'jump', 'KeyL');
    input.clearBinding('keyboard', 'defend');
    expect(input.keyboard.defend).toBe('');
    expect(input.keyboard.jump).toBe('KeyL');
    expect(input.validateBinding('keyboard', 'defend', '')).toBe('invalid');

    // reset keyboard only
    input.resetDevice('keyboard');
    expect(input.keyboard).toEqual(defaultSettings().profiles[0]!.keyboard);
    expect(input.keyboard.attack).toBe('KeyJ');
  });

  it('supports three independent profiles and persists via callback', () => {
    const store = mem();
    let settings = defaultSettings();
    const input = new InputManager(settings, (s) => {
      settings = s;
      store.setItem('settings', JSON.stringify(s));
    });
    expect(input.settings.profiles.length).toBe(3);
    expect(input.setActiveProfile(1)).toBe(true);
    input.setBinding('keyboard', 'attack', 'KeyU');
    expect(input.keyboard.attack).toBe('KeyU');
    expect(input.settings.profiles[0]!.keyboard.attack).toBe('KeyJ');
    input.setActiveProfile(0);
    expect(input.keyboard.attack).toBe('KeyJ');
    input.setActiveProfile(1);
    expect(input.keyboard.attack).toBe('KeyU');
    const saved = JSON.parse(store.getItem('settings')!);
    expect(saved.activeProfile).toBe(1);
    expect(saved.profiles[1].keyboard.attack).toBe('KeyU');
    expect(input.setActiveProfile(9)).toBe(false);
  });

  it('gamepad mapping, edges, deadzone, d-pad and reserved Start pause', () => {
    const input = new InputManager(defaultSettings(), () => undefined);
    const pad = makePad([], [0, 0]);
    const pads = [pad];
    Object.defineProperty(globalThis, 'navigator', {
      value: { getGamepads: () => pads }, configurable: true, writable: true,
    });
    const press = (buttons: number[], axes: number[] = [0, 0]): void => {
      pad.buttons = makePad(buttons, axes).buttons;
      pad.axes = axes;
    };
    input.setEnabled(true);

    // idle
    let p = input.poll();
    expect(p.frame).toEqual({ moveX: 0, moveY: 0, attack: false, jump: false, defend: false });
    expect(p.pause).toBe(false);

    // Attack = button 2 (X): edge only once per press
    press([2]);
    p = input.poll();
    expect(p.frame.attack).toBe(true);
    expect(p.frame.jump).toBe(false);
    p = input.poll();
    expect(p.frame.attack).toBe(false);
    expect(input.lastDevice).toBe('gamepad');

    // Jump = button 0 (A), Defend = button 1 (B, held). Button 3 (Y) is unbound.
    press([0, 1, 3]);
    p = input.poll();
    expect(p.frame.jump).toBe(true);
    expect(p.frame.defend).toBe(true);
    // Defend is a held state, not a one-frame edge.
    press([1]);
    p = input.poll();
    expect(p.frame.defend).toBe(true);
    press([]);
    p = input.poll();
    expect(p.frame.defend).toBe(false);

    // Start (9) always pauses even if Pause is rebound elsewhere
    input.setBinding('gamepad', 'pause', 5);
    press([]);
    input.poll();
    press([9]);
    p = input.poll();
    expect(p.pause).toBe(true);
    press([]);
    input.poll();
    press([5]);
    p = input.poll();
    expect(p.pause).toBe(true);

    // deadzone: below threshold ignored, above scales
    press([], [0.2, -0.2]);
    p = input.poll();
    expect(p.frame.moveX).toBe(0);
    expect(p.frame.moveY).toBe(0);
    press([], [0.625, 0]);
    p = input.poll();
    expect(p.frame.moveX).toBeCloseTo(0.5, 5);
    // full deflection stays unit length
    press([], [1, 1]);
    p = input.poll();
    expect(Math.hypot(p.frame.moveX, p.frame.moveY)).toBeCloseTo(1, 5);
    // D-pad maps to movement
    press([15, 12], [0, 0]);
    p = input.poll();
    expect(p.frame.moveX).toBeCloseTo(Math.SQRT1_2, 5);
    expect(p.frame.moveY).toBeCloseTo(-Math.SQRT1_2, 5);
    expect(Math.hypot(p.frame.moveX, p.frame.moveY)).toBeCloseTo(1, 5);

    // Rebind Attack -> button 0 (A): A now attacks, X does not
    input.setBinding('gamepad', 'attack', 0);
    press([]);
    input.poll();
    press([2]);
    p = input.poll();
    expect(p.frame.attack).toBe(false);
    press([]);
    input.poll();
    press([0]);
    p = input.poll();
    expect(p.frame.attack).toBe(true);

    // custom deadzone is respected
    const s = defaultSettings();
    s.deadzone = 0.4;
    input.settings = s;
    press([], [0.35, 0]);
    input.poll();
    p = input.poll();
    expect(p.frame.moveX).toBe(0);
    // above custom deadzone
    press([], [0.7, 0]);
    p = input.poll();
    expect(p.frame.moveX).toBeCloseTo(0.5, 5);
  });

  it('capture mode consumes one gamepad button and supports cancel via Start', () => {
    const input = new InputManager(defaultSettings(), () => undefined);
    const pad = makePad([], [0, 0]);
    const pads = [pad];
    Object.defineProperty(globalThis, 'navigator', {
      value: { getGamepads: () => pads }, configurable: true, writable: true,
    });
    const press = (buttons: number[]): void => {
      pad.buttons = makePad(buttons, [0, 0]).buttons;
      pad.axes = [0, 0];
    };
    let got: number | string | null = null;
    let cancelled = false;
    input.beginCapture('gamepad', (v) => { got = v; }, () => { cancelled = true; });
    press([2]);
    input.poll();
    expect(got).toBe(2);
    expect(cancelled).toBe(false);

    input.beginCapture('gamepad', (v) => { got = v; }, () => { cancelled = true; });
    press([]);
    input.poll();
    press([9]);
    input.poll();
    expect(cancelled).toBe(true);
  });

  it('capture reports reserved controller buttons so the UI can explain why they are rejected', () => {
    const input = new InputManager(defaultSettings(), () => undefined);
    const pad = makePad([], [0, 0]);
    setPads([pad]);
    let got: number | string | null = null;
    input.beginCapture('gamepad', (v) => { got = v; }, () => { got = 'cancelled'; });
    pad.buttons = makePad([12], [0, 0]).buttons; // D-pad up
    input.updateGamepads();
    expect(got).toBe(12);
    expect(input.validateBinding('gamepad', 'jump', 12)).toBe('reserved');
    expect(input.validateBinding('keyboard', 'attack', 'Escape')).toBe('reserved');
  });

  it('pollSystemPause detects the reserved Start button while input is disabled (pause overlay)', () => {
    const input = new InputManager(defaultSettings(), () => undefined);
    const pad = makePad([], [0, 0]);
    setPads([pad]);
    input.setEnabled(false);
    pad.buttons = makePad([9], [0, 0]).buttons;
    expect(input.pollSystemPause()).toBe(true);
    expect(input.pollSystemPause()).toBe(false); // edge consumed
    pad.buttons = makePad([], [0, 0]).buttons;
    input.pollSystemPause();
    pad.buttons = makePad([9], [0, 0]).buttons;
    expect(input.pollSystemPause()).toBe(true);
    // Enabling gameplay clears any stale edges
    input.setEnabled(true);
    pad.buttons = makePad([2], [0, 0]).buttons;
    const p = input.poll();
    expect(p.frame.attack).toBe(true);
  });

  it('disabled input returns empty frames and does not buffer actions', () => {
    const input = new InputManager(defaultSettings(), () => undefined);
    setPads([makePad([2], [1, 0])]);
    input.setEnabled(false);
    let p = input.poll();
    expect(p.frame.attack).toBe(false);
    expect(p.frame.moveX).toBe(0);
    input.setEnabled(true);
    p = input.poll();
    // button was already held before enabling: no fresh edge, but movement applies
    expect(p.frame.attack).toBe(false);
  });
});

describe('Meta defaults survive', () => {
  it('defaultMeta has expected shape', () => {
    const m = defaultMeta();
    expect(m.inkMarks).toBe(0);
    expect(m.unlocks).toEqual([]);
    expect(m.runs).toBe(0);
  });
});
