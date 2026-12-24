import type {
  Action, DeviceKind, GamepadAction, InputFrame, InputProfile, KeyBindings, PadBindings, Settings,
} from './types';
import { GAMEPAD_ACTIONS, KEYBOARD_ACTIONS, emptyInputFrame } from './types';
import { defaultKeyBindings, defaultPadBindings } from './storage';

export interface PollResult {
  frame: InputFrame;
  pause: boolean;
}

export interface MenuInput {
  dir: 'up' | 'down' | 'left' | 'right' | null;
  confirm: boolean;
  back: boolean;
}

export interface CaptureHandle {
  cancel: () => void;
}

type CaptureCallback = (value: string | number) => void;
type ChangeCallback = (settings: Settings) => void;
type DeviceCallback = (device: DeviceKind) => void;

interface CaptureState {
  device: DeviceKind;
  onInput: CaptureCallback;
  onCancel: () => void;
}

/**
 * Action-based input abstraction.
 * - Gameplay code never reads raw keys/buttons; it receives an InputFrame of actions.
 * - Keyboard and gamepad bindings come from the active profile.
 * - Esc (keyboard) and Start (gamepad) are reserved and ALWAYS toggle pause.
 * - Rebinding capture suppresses gameplay input and resolves against the active profile.
 */
export class InputManager {
  settings: Settings;
  lastDevice: DeviceKind = 'keyboard';
  private enabled = false;
  private keysDown = new Set<string>();
  private keysPressed = new Set<string>();
  private padButtons: boolean[] = [];
  private padPrevButtons: boolean[] = [];
  private padAxes: number[] = [];
  private padJustPressed = new Set<number>();
  private capture: CaptureState | null = null;
  private onChange: ChangeCallback;
  private onDevice: DeviceCallback | null = null;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;
  private lastRumbleAt = 0;
  private menuStickDir: 'up' | 'down' | 'left' | 'right' | null = null;

  constructor(settings: Settings, onChange: ChangeCallback) {
    this.settings = settings;
    this.onChange = onChange;
    this.boundKeyDown = (e) => this.handleKeyDown(e);
    this.boundKeyUp = (e) => this.handleKeyUp(e);
    this.boundBlur = () => this.clearHeld();
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.boundKeyDown, true);
      window.addEventListener('keyup', this.boundKeyUp, true);
      window.addEventListener('blur', this.boundBlur);
    }
  }

  destroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.boundKeyDown, true);
      window.removeEventListener('keyup', this.boundKeyUp, true);
      window.removeEventListener('blur', this.boundBlur);
    }
  }

  onDeviceChange(cb: DeviceCallback | null): void {
    this.onDevice = cb;
  }

  get profile(): InputProfile {
    const idx = Math.min(Math.max(this.settings.activeProfile, 0), this.settings.profiles.length - 1);
    return this.settings.profiles[idx]!;
  }

  get keyboard(): KeyBindings {
    return this.profile.keyboard;
  }

  get gamepad(): PadBindings {
    return this.profile.gamepad;
  }

  get isCapturing(): boolean {
    return this.capture !== null;
  }

  setEnabled(value: boolean): void {
    if (value === this.enabled) return;
    this.enabled = value;
    this.keysPressed.clear();
    this.padJustPressed.clear();
    if (!value) this.clearMovement();
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  private clearHeld(): void {
    this.keysDown.clear();
    this.keysPressed.clear();
    this.padJustPressed.clear();
  }

  private clearMovement(): void {
    this.keysDown.clear();
  }

  private setDevice(device: DeviceKind): void {
    if (this.lastDevice !== device) {
      this.lastDevice = device;
      this.onDevice?.(device);
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (this.capture) {
      if (code === 'Escape') {
        // Escape always cancels a capture, even while waiting for a gamepad button.
        e.preventDefault();
        e.stopPropagation();
        const c = this.capture;
        this.capture = null;
        c.onCancel();
        return;
      }
      if (this.capture.device === 'keyboard') {
        e.preventDefault();
        e.stopPropagation();
        const c = this.capture;
        this.capture = null;
        this.keysDown.clear();
        this.keysPressed.clear();
        c.onInput(code);
      }
      return;
    }
    if (!this.enabled) return;

    const kb = this.keyboard;
    const bound = Object.values(kb) as string[];
    const gameplayRelevant = bound.includes(code) || code === 'Escape';
    if (gameplayRelevant) {
      // Stop arrows/space/tab from scrolling or shifting focus during play.
      if (code === 'Space' || code.startsWith('Arrow') || code === 'Tab' || bound.includes(code)) {
        e.preventDefault();
      }
      this.setDevice('keyboard');
    }
    this.keysDown.add(code);
    if (!e.repeat && gameplayRelevant) this.keysPressed.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keysDown.delete(e.code);
  }

  updateGamepads(): void {
    const pads = typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function'
      ? navigator.getGamepads()
      : [];
    let gp: Gamepad | null = null;
    for (const pad of pads) {
      if (pad && pad.connected) {
        gp = pad;
        break;
      }
    }
    if (!gp) {
      this.padButtons = [];
      this.padPrevButtons = [];
      this.padAxes = [];
      this.padJustPressed.clear();
      return;
    }
    this.padPrevButtons = this.padButtons;
    const buttons: boolean[] = [];
    for (let i = 0; i < gp.buttons.length; i++) {
      const b = gp.buttons[i];
      buttons.push(!!b && (b.pressed || b.value > 0.5));
    }
    this.padButtons = buttons;
    this.padAxes = Array.from(gp.axes);

    for (let i = 0; i < buttons.length; i++) {
      const now = buttons[i]!;
      const prev = !!this.padPrevButtons[i];
      if (now && !prev) {
        if (this.capture) {
          if (this.capture.device === 'gamepad') {
            if (i === 9) {
              // Start cancels capture
              const c = this.capture;
              this.capture = null;
              c.onCancel();
            } else {
              // Report every other button; validateBinding rejects reserved ones with a clear message.
              const c = this.capture;
              this.capture = null;
              c.onInput(i);
            }
          }
        } else {
          // Record edges even while gameplay input is disabled so the pause overlay can poll Start.
          // (Stale edges are cleared whenever gameplay input is enabled again.)
          this.padJustPressed.add(i);
          if (this.enabled) this.setDevice('gamepad');
        }
      }
    }

    if (this.enabled && !this.capture) {
      const dz = this.settings.deadzone;
      const ax = Math.abs(this.padAxes[0] ?? 0);
      const ay = Math.abs(this.padAxes[1] ?? 0);
      if (ax > dz || ay > dz) this.setDevice('gamepad');
    }
  }

  /** Poll input for one simulation step. Consumes edges (just-pressed actions). */
  poll(): PollResult {
    this.updateGamepads();
    const result: PollResult = { frame: emptyInputFrame(), pause: false };
    if (!this.enabled || this.capture) {
      this.keysPressed.clear();
      return result;
    }

    const kb = this.keyboard;
    const pad = this.gamepad;
    const downKey = (code: string): boolean => code !== '' && this.keysDown.has(code);

    let moveX = 0;
    let moveY = 0;
    if (downKey(kb.left)) moveX -= 1;
    if (downKey(kb.right)) moveX += 1;
    if (downKey(kb.up)) moveY -= 1;
    if (downKey(kb.down)) moveY += 1;

    // Gamepad: analog stick + d-pad, combined with keyboard.
    const dz = this.settings.deadzone;
    const applyAxis = (v: number): number => {
      const a = Math.abs(v);
      if (a <= dz) return 0;
      const scaled = (a - dz) / (1 - dz);
      return Math.sign(v) * Math.min(1, scaled);
    };
    const sx = applyAxis(this.padAxes[0] ?? 0);
    const sy = applyAxis(this.padAxes[1] ?? 0);
    const hasButton = (n: number): boolean => !!this.padButtons[n];
    if (hasButton(14)) moveX -= 1;
    if (hasButton(15)) moveX += 1;
    if (hasButton(12)) moveY -= 1;
    if (hasButton(13)) moveY += 1;
    if (Math.abs(sx) > Math.abs(moveX)) moveX = sx;
    else if (sx !== 0 && Math.sign(sx) === Math.sign(moveX)) moveX = Math.max(Math.abs(moveX), Math.abs(sx)) * Math.sign(moveX);
    if (Math.abs(sy) > Math.abs(moveY)) moveY = sy;
    else if (sy !== 0 && Math.sign(sy) === Math.sign(moveY)) moveY = Math.max(Math.abs(moveY), Math.abs(sy)) * Math.sign(moveY);

    const len = Math.hypot(moveX, moveY);
    if (len > 1) {
      moveX /= len;
      moveY /= len;
    }

    const pressed = (code: string): boolean => code !== '' && this.keysPressed.has(code);
    const padPressed = (btn: number): boolean => this.padJustPressed.has(btn);

    const frame: InputFrame = {
      moveX,
      moveY,
      attack: pressed(kb.attack) || padPressed(pad.attack),
      jump: pressed(kb.jump) || padPressed(pad.jump),
      defend: downKey(kb.defend) || hasButton(pad.defend),
    };

    // Reserved system pause: Escape + Start always work, in addition to the mapped Pause action.
    const pause = this.keysPressed.has('Escape') || this.padJustPressed.has(9) || pressed(kb.pause) || padPressed(pad.pause);

    this.keysPressed.clear();
    this.padJustPressed.clear();
    result.frame = frame;
    result.pause = pause;
    return result;
  }

  /** While gameplay input is disabled (pause overlay), poll only for the reserved Start button. */
  pollSystemPause(): boolean {
    this.updateGamepads();
    if (!this.enabled) {
      const hit = this.padJustPressed.has(9);
      this.padJustPressed.clear();
      return hit;
    }
    return false;
  }

  /**
   * Menu navigation edges for DOM screens: D-pad / left stick give one direction edge,
   * A confirms and B goes back. Start is left to pollSystemPause so pause toggling never doubles.
   */
  pollMenu(): MenuInput {
    this.updateGamepads();
    const out: MenuInput = { dir: null, confirm: false, back: false };
    if (this.capture) {
      this.padJustPressed.clear();
      return out;
    }
    // stick is edge-triggered with a firm threshold so drifting pads do not scroll menus
    const ax = this.padAxes[0] ?? 0;
    const ay = this.padAxes[1] ?? 0;
    let stick: MenuInput['dir'] = null;
    if (Math.abs(ax) > 0.6 || Math.abs(ay) > 0.6) {
      stick = Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'right' : 'left') : (ay > 0 ? 'down' : 'up');
    }
    if (stick && stick !== this.menuStickDir) out.dir = stick;
    this.menuStickDir = stick;
    if (this.padJustPressed.has(12)) out.dir = 'up';
    if (this.padJustPressed.has(13)) out.dir = 'down';
    if (this.padJustPressed.has(14)) out.dir = 'left';
    if (this.padJustPressed.has(15)) out.dir = 'right';
    if (this.padJustPressed.has(0)) out.confirm = true;
    if (this.padJustPressed.has(1)) out.back = true;
    this.padJustPressed.clear();
    return out;
  }

  // ── Rebinding / profiles ─────────────────────────────────────────────────

  beginCapture(device: DeviceKind, onInput: CaptureCallback, onCancel: () => void): CaptureHandle {
    this.capture = { device, onInput, onCancel };
    this.keysPressed.clear();
    this.padJustPressed.clear();
    return {
      cancel: () => {
        if (this.capture) {
          this.capture = null;
          onCancel();
        }
      },
    };
  }

  setActiveProfile(index: number): boolean {
    const i = Math.round(index);
    if (i < 0 || i >= this.settings.profiles.length) return false;
    this.settings.activeProfile = i;
    this.keysPressed.clear();
    this.keysDown.clear();
    this.onChange(this.settings);
    return true;
  }

  /** Returns the action already using this binding on the target device, if any. */
  findConflict(device: DeviceKind, action: string, value: string | number): string | null {
    if (device === 'keyboard') {
      const kb = this.keyboard;
      for (const a of KEYBOARD_ACTIONS) {
        if (a !== action && kb[a] === value) return a;
      }
      return null;
    }
    const pad = this.gamepad;
    for (const a of GAMEPAD_ACTIONS) {
      if (a !== action && pad[a] === value) return a;
    }
    return null;
  }

  /** 0 = ok, 1 = reserved input, 2 = conflict (use resolve instead). */
  validateBinding(device: DeviceKind, action: string, value: string | number): 'ok' | 'reserved' | 'invalid' {
    if (device === 'keyboard') {
      if (typeof value !== 'string' || value.length === 0) return 'invalid';
      if (value === 'Escape' && action !== 'pause') return 'reserved';
      return 'ok';
    }
    if (typeof value !== 'number' || !Number.isInteger(value)) return 'invalid';
    if (value === 9 && action !== 'pause') return 'reserved';
    if (value === 8 || value === 12 || value === 13 || value === 14 || value === 15 || value === 16) return 'reserved';
    if (value < 0 || value > 15) return 'invalid';
    return 'ok';
  }

  /** Sets a binding. Caller should check validateBinding/findConflict first. */
  setBinding(device: DeviceKind, action: string, value: string | number): void {
    if (device === 'keyboard' && typeof value === 'string') {
      (this.keyboard as unknown as Record<string, string>)[action] = value;
    } else if (device === 'gamepad' && typeof value === 'number') {
      (this.gamepad as unknown as Record<string, number>)[action] = value;
    }
    this.keysDown.clear();
    this.keysPressed.clear();
    this.padJustPressed.clear();
    this.onChange(this.settings);
  }

  swapBindings(device: DeviceKind, actionA: string, actionB: string): void {
    if (device === 'keyboard') {
      const kb = this.keyboard as unknown as Record<string, string>;
      const tmp = kb[actionA]!;
      kb[actionA] = kb[actionB]!;
      kb[actionB] = tmp;
    } else {
      const pad = this.gamepad as unknown as Record<string, number>;
      const tmp = pad[actionA]!;
      pad[actionA] = pad[actionB]!;
      pad[actionB] = tmp;
    }
    this.keysDown.clear();
    this.keysPressed.clear();
    this.padJustPressed.clear();
    this.onChange(this.settings);
  }

  clearBinding(device: DeviceKind, action: string): void {
    if (device === 'keyboard') {
      (this.keyboard as unknown as Record<string, string>)[action] = '';
    } else {
      (this.gamepad as unknown as Record<string, number>)[action] = -1;
    }
    this.keysDown.clear();
    this.keysPressed.clear();
    this.padJustPressed.clear();
    this.onChange(this.settings);
  }

  resetDevice(device: DeviceKind): void {
    const idx = Math.min(Math.max(this.settings.activeProfile, 0), this.settings.profiles.length - 1);
    const profile = this.settings.profiles[idx]!;
    if (device === 'keyboard') profile.keyboard = defaultKeyBindings();
    else profile.gamepad = defaultPadBindings();
    this.keysDown.clear();
    this.keysPressed.clear();
    this.padJustPressed.clear();
    this.onChange(this.settings);
  }

  resetProfile(): void {
    const idx = Math.min(Math.max(this.settings.activeProfile, 0), this.settings.profiles.length - 1);
    const profile = this.settings.profiles[idx]!;
    profile.keyboard = defaultKeyBindings();
    profile.gamepad = defaultPadBindings();
    this.keysDown.clear();
    this.keysPressed.clear();
    this.padJustPressed.clear();
    this.onChange(this.settings);
  }

  /** Optional haptic feedback. Safe when unsupported or disabled. */
  rumble(strong = 0.35, weak = 0.2, durationMs = 70): void {
    if (!this.settings.rumble || typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastRumbleAt < 45) return;
    this.lastRumbleAt = now;
    try {
      const pads = navigator.getGamepads();
      for (const pad of pads) {
        const actuator = (pad as unknown as { vibrationActuator?: { playEffect?: (type: string, opts: unknown) => Promise<unknown> } } | null)?.vibrationActuator;
        if (actuator?.playEffect) {
          actuator.playEffect('dual-rumble', {
            startDelay: 0, duration: durationMs, weakMagnitude: weak, strongMagnitude: strong,
          }).catch(() => undefined);
          break;
        }
      }
    } catch {
      // rumble is best-effort only
    }
  }
}
