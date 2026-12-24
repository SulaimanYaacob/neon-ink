import type { InputProfile, KeyBindings, MetaState, PadBindings, Settings } from './types';
import { ASSIGNABLE_PAD_BUTTONS, GAMEPAD_ACTIONS, KEYBOARD_ACTIONS } from './types';
import type { StyleId } from '../game/data';
import { STYLES } from '../game/data';

export const STORAGE_KEYS = {
  settings: 'neonink.settings.v1',
  meta: 'neonink.meta.v1',
  run: 'neonink.run.v1',
} as const;

export const PROFILE_COUNT = 3;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function memoryStore(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

let fallbackStore: StorageLike = memoryStore();

export function defaultStore(): StorageLike {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      const probe = '__neonink_probe__';
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      return window.localStorage;
    }
  } catch {
    // private mode or blocked storage: use in-memory fallback
  }
  return fallbackStore;
}

/** LF2-style defaults: arrow keys move, J Attack, K Jump, L Defend. */
export function defaultKeyBindings(): KeyBindings {
  return {
    left: 'ArrowLeft',
    right: 'ArrowRight',
    up: 'ArrowUp',
    down: 'ArrowDown',
    attack: 'KeyJ',
    jump: 'KeyK',
    defend: 'KeyL',
    pause: 'Escape',
  };
}

/** Controller: A Jump, X Attack, B Defend (same three-button grammar as LF2). */
export function defaultPadBindings(): PadBindings {
  return { attack: 2, jump: 0, defend: 1, pause: 9 };
}

export function defaultProfiles(): InputProfile[] {
  return [
    { name: 'Profile A', keyboard: defaultKeyBindings(), gamepad: defaultPadBindings() },
    { name: 'Profile B', keyboard: defaultKeyBindings(), gamepad: defaultPadBindings() },
    { name: 'Profile C', keyboard: defaultKeyBindings(), gamepad: defaultPadBindings() },
  ];
}

export function defaultSettings(): Settings {
  return {
    version: 1,
    activeProfile: 0,
    profiles: defaultProfiles(),
    deadzone: 0.25,
    rumble: true,
    screenShake: true,
    highContrast: false,
    reducedFx: false,
    volumes: { master: 0.8, music: 0.65, sfx: 0.85 },
    lastStyle: 'street',
  };
}

export function defaultMeta(): MetaState {
  return {
    version: 1,
    inkMarks: 0,
    unlocks: [],
    runs: 0,
    wins: 0,
    bestTimeMs: null,
    bestCombo: 0,
    seenIntro: false,
    bestEndlessDepth: 0,
    bestEndlessCashOut: 0,
    cinderPact: false,
  };
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function asNumber(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function asBool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function sanitizeKeyboard(raw: unknown): KeyBindings {
  const def = defaultKeyBindings();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;
  const out: KeyBindings = { ...def };
  for (const action of KEYBOARD_ACTIONS) {
    const v = obj[action];
    if (typeof v === 'string') out[action] = v;
  }
  return out;
}

function sanitizeGamepad(raw: unknown): PadBindings {
  const def = defaultPadBindings();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;
  const out: PadBindings = { ...def };
  for (const action of GAMEPAD_ACTIONS) {
    const v = obj[action];
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 15) out[action] = v;
  }
  return out;
}

export function sanitizeSettings(raw: unknown): Settings {
  const def = defaultSettings();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;

  const profilesRaw = Array.isArray(obj.profiles) ? obj.profiles : [];
  const profiles: InputProfile[] = [];
  for (let i = 0; i < PROFILE_COUNT; i++) {
    const p = (profilesRaw[i] ?? {}) as Record<string, unknown>;
    profiles.push({
      name: def.profiles[i]!.name,
      keyboard: sanitizeKeyboard(p.keyboard),
      gamepad: sanitizeGamepad(p.gamepad),
    });
  }

  const volumesRaw = (obj.volumes ?? {}) as Record<string, unknown>;
  const styleRaw = obj.lastStyle;
  const styleOk = STYLES.some((s) => s.id === styleRaw);

  return {
    version: 1,
    activeProfile: clamp(Math.round(asNumber(obj.activeProfile, 0)), 0, PROFILE_COUNT - 1),
    profiles,
    deadzone: clamp(asNumber(obj.deadzone, def.deadzone), 0.1, 0.4),
    rumble: asBool(obj.rumble, def.rumble),
    screenShake: asBool(obj.screenShake, def.screenShake),
    highContrast: asBool(obj.highContrast, def.highContrast),
    reducedFx: asBool(obj.reducedFx, def.reducedFx),
    volumes: {
      master: clamp(asNumber(volumesRaw.master, def.volumes.master), 0, 1),
      music: clamp(asNumber(volumesRaw.music, def.volumes.music), 0, 1),
      sfx: clamp(asNumber(volumesRaw.sfx, def.volumes.sfx), 0, 1),
    },
    lastStyle: styleOk ? (styleRaw as StyleId) : 'street',
  };
}

export function sanitizeMeta(raw: unknown): MetaState {
  const def = defaultMeta();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;
  const unlocks = Array.isArray(obj.unlocks)
    ? Array.from(new Set(obj.unlocks.filter((u): u is string => typeof u === 'string')))
    : [];
  const best = obj.bestTimeMs;
  return {
    version: 1,
    inkMarks: Math.max(0, Math.floor(asNumber(obj.inkMarks, 0))),
    unlocks,
    runs: Math.max(0, Math.floor(asNumber(obj.runs, 0))),
    wins: Math.max(0, Math.floor(asNumber(obj.wins, 0))),
    bestTimeMs: typeof best === 'number' && Number.isFinite(best) && best > 0 ? best : null,
    bestCombo: Math.max(0, Math.floor(asNumber(obj.bestCombo, 0))),
    seenIntro: asBool(obj.seenIntro, false),
    bestEndlessDepth: Math.max(0, Math.floor(asNumber(obj.bestEndlessDepth, 0))),
    bestEndlessCashOut: Math.max(0, Math.floor(asNumber(obj.bestEndlessCashOut, 0))),
    cinderPact: asBool(obj.cinderPact, false),
  };
}

export function loadSettings(store: StorageLike = defaultStore()): Settings {
  try {
    const raw = store.getItem(STORAGE_KEYS.settings);
    if (!raw) return defaultSettings();
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return defaultSettings();
  }
}

export function saveSettings(settings: Settings, store: StorageLike = defaultStore()): void {
  try {
    store.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  } catch {
    // ignore quota / blocked storage
  }
}

export function loadMeta(store: StorageLike = defaultStore()): MetaState {
  try {
    const raw = store.getItem(STORAGE_KEYS.meta);
    if (!raw) return defaultMeta();
    return sanitizeMeta(JSON.parse(raw));
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(meta: MetaState, store: StorageLike = defaultStore()): void {
  try {
    store.setItem(STORAGE_KEYS.meta, JSON.stringify(meta));
  } catch {
    // ignore
  }
}

export function loadRunRaw(store: StorageLike = defaultStore()): unknown | null {
  try {
    const raw = store.getItem(STORAGE_KEYS.run);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveRunRaw(run: unknown, store: StorageLike = defaultStore()): void {
  try {
    store.setItem(STORAGE_KEYS.run, JSON.stringify(run));
  } catch {
    // ignore
  }
}

export function clearRunRaw(store: StorageLike = defaultStore()): void {
  try {
    store.removeItem(STORAGE_KEYS.run);
  } catch {
    // ignore
  }
}

export function resetMeta(store: StorageLike = defaultStore()): MetaState {
  const meta = defaultMeta();
  saveMeta(meta, store);
  return meta;
}

export function isButtonAssignable(button: number): boolean {
  return ASSIGNABLE_PAD_BUTTONS.includes(button);
}

/** Human-readable key label from KeyboardEvent.code. */
export function keyLabel(code: string): string {
  if (!code) return '—';
  const map: Record<string, string> = {
    ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', ArrowUp: 'UP', ArrowDown: 'DOWN',
    Space: 'Space', Enter: 'Enter', Escape: 'Esc', Backspace: 'Backspace',
    ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl',
    AltLeft: 'L-Alt', AltRight: 'R-Alt', Tab: 'Tab', CapsLock: 'Caps',
    Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
    Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  };
  if (map[code]) return map[code]!;
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num${code.slice(6)}`;
  return code;
}
