import type { StyleId } from '../game/data';

export type Action = 'left' | 'right' | 'up' | 'down' | 'attack' | 'jump' | 'defend' | 'pause';
export type GamepadAction = 'attack' | 'jump' | 'defend' | 'pause';
export type DeviceKind = 'keyboard' | 'gamepad';

export const KEYBOARD_ACTIONS: Action[] = ['left', 'right', 'up', 'down', 'attack', 'jump', 'defend', 'pause'];
export const GAMEPAD_ACTIONS: GamepadAction[] = ['attack', 'jump', 'defend', 'pause'];

export const ACTION_LABEL: Record<Action, string> = {
  left: 'Move Left',
  right: 'Move Right',
  up: 'Move Up',
  down: 'Move Down',
  attack: 'Attack',
  jump: 'Jump',
  defend: 'Defend',
  pause: 'Pause',
};

export const PAD_BUTTON_LABELS: Record<number, string> = {
  0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT',
  8: 'Back', 9: 'Start', 10: 'L3', 11: 'R3', 12: 'D-Pad Up', 13: 'D-Pad Down',
  14: 'D-Pad Left', 15: 'D-Pad Right', 16: 'Guide',
};

/** Buttons that can be assigned to a gameplay action. Back/Start/D-pad/Guide are reserved. */
export const ASSIGNABLE_PAD_BUTTONS = [0, 1, 2, 3, 4, 5, 6, 7, 10, 11];

export interface KeyBindings {
  left: string;
  right: string;
  up: string;
  down: string;
  attack: string;
  jump: string;
  defend: string;
  pause: string;
}

export interface PadBindings {
  attack: number;
  jump: number;
  defend: number;
  pause: number;
}

export interface InputProfile {
  name: string;
  keyboard: KeyBindings;
  gamepad: PadBindings;
}

export interface Settings {
  version: 1;
  activeProfile: number;
  profiles: InputProfile[];
  deadzone: number;
  rumble: boolean;
  screenShake: boolean;
  /** Accessibility: brighter washes, thicker outlines and larger class badges/telegraphs. */
  highContrast: boolean;
  /** Accessibility: fewer particles / flashes and lighter screen shake. */
  reducedFx: boolean;
  volumes: { master: number; music: number; sfx: number };
  lastStyle: StyleId;
}

export interface MetaState {
  version: 1;
  inkMarks: number;
  unlocks: string[];
  runs: number;
  wins: number;
  bestTimeMs: number | null;
  bestCombo: number;
  seenIntro: boolean;
  /** Endless Depths: deepest depth reached (0 = never entered). Gates the depth-locked Hideout unlocks. */
  bestEndlessDepth: number;
  /** Endless Depths: highest marks banked from an Endless run (cash-out or death). */
  bestEndlessCashOut: number;
  /** Cinder Pact boon toggle (only effective once `boon_cinder_pact` is unlocked). */
  cinderPact: boolean;
}

export interface InputFrame {
  moveX: number;
  moveY: number;
  attack: boolean;
  jump: boolean;
  /** Held while blocking / used as the command modifier for supers and rolls. */
  defend: boolean;
}

export function emptyInputFrame(): InputFrame {
  return { moveX: 0, moveY: 0, attack: false, jump: false, defend: false };
}
