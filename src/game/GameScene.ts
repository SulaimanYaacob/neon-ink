/**
 * Phaser 4 battle scene — pixel-art edition.
 * Draws pre-baked 2× nearest-neighbour fighter frames, hand-built pixel backdrops,
 * flat-colour pixel FX and chunky damage numbers. All positions snap to 2 px.
 */
import Phaser from 'phaser';
import type { CombatSim, EntityKind, Fighter, SimEvent, TimedBlast, PaintZone } from './combat';
import { COMBAT_MOVES, ROLL_MS, PICKUP_MS, GUARD_BREAK_MS, CRIT_RADIUS, EXIT_TRIGGER_X, EXIT_OPEN_DELAY_MS } from './combat';
import { FLOOR_MAX_Y, FLOOR_MIN_Y, VIEW_W, VIEW_H, ARENA_MAX_X } from './data';
import { bgKey, ensureBackground, type District } from './backgrounds';
import {
  animsForVariant, baseKindOf, ensurePixelArt, pixelTextureKey, PIXEL_HEIGHT, PIXEL_ORIGIN_Y,
  type PixelAnim, type SpriteVariant,
} from './pixelChars';
import { ensureItemTextures, itemTextureKey } from './pixelItems';

export interface ViewEntity {
  id: number;
  kind: EntityKind;
  x: number;
  y: number;
  z: number;
  vz: number;
  facing: 1 | -1;
  scale: number;
  radius: number;
  hp: number;
  maxHp: number;
  state: Fighter['state'];
  stateMs: number;
  attackId: string | null;
  attackT: number;
  moving: boolean;
  flashMs: number;
  dead: boolean;
  deathMs: number;
  invulnMs: number;
  markedMs: number;
  stainStacks: number;
  shield: number;
  armor: boolean;
  elite: boolean;
  isBoss: boolean;
  doubleJumped: boolean;
  isPlayer?: boolean;
  poise?: number;
  poiseMax?: number;
  poiseFortifyMs?: number;
  parryMs?: number;
}

export type LineupState = 'idle' | 'move' | 'run' | 'attack' | 'burst' | 'jump' | 'guard' | 'roll' | 'pickup' | 'parry' | 'crit' | 'guardBroken' | 'broken' | 'spawn' | 'hurt' | 'down' | 'getup';

export interface LineupOptions {
  state?: LineupState;
  backdrop?: 'ink' | 'paper' | 'mask';
  only?: EntityKind[];
  scale?: number;
  facing?: 1 | -1;
}

const LINEUP_ORDER: EntityKind[] = ['rin', 'dull', 'rusher', 'spitter', 'gilded', 'neon_rusher', 'curator'];
const LINEUP_ATTACK: Record<EntityKind, { id: string; t: number }> = {
  rin: { id: 'finisher', t: 235 },
  dull: { id: 'dull_swing', t: 480 },
  rusher: { id: 'rusher_dash', t: 430 },
  spitter: { id: 'spitter_throw', t: 650 },
  gilded: { id: 'gilded_slam', t: 680 },
  neon_rusher: { id: 'neon_dash', t: 330 },
  curator: { id: 'boss_slam', t: 800 },
};

const COLORS = {
  ink: 0x080c17, midnight: 0x0b1120, magenta: 0xe58fa8, cyan: 0x79d8f0, yellow: 0xf2d79a,
  paper: 0xf1ece2, green: 0xa8dcc4, violet: 0xb3bfe6, orange: 0xf0b784, red: 0xe88a96, white: 0xffffff, slate: 0x3b4460,
};

export const BACKDROP_COLORS = {
  ink: '#0b1220', paper: '#f1ece2', mask: '#ff00ff',
};

function sourceColor(src?: string): number {
  switch (src) {
    case 'finisher': case 'slam': case 'bomb': return COLORS.yellow;
    case 'crit': return COLORS.yellow;
    case 'burst': return COLORS.magenta;
    case 'divekick': case 'wave': case 'streak': return COLORS.cyan;
    case 'rising': return COLORS.green;
    case 'shock': return COLORS.yellow;
    case 'bolt': case 'puddle': return COLORS.cyan;
    case 'zone': return COLORS.magenta;
    case 'stain': return COLORS.green;
    case 'thorns': return COLORS.magenta;
    default: return COLORS.cyan;
  }
}

function enemyInkColor(kind?: string): number {
  switch (kind) {
    case 'rusher': return COLORS.magenta;
    case 'neon_rusher': return COLORS.green;
    case 'spitter': return COLORS.green;
    case 'gilded': return COLORS.yellow;
    case 'curator': return COLORS.yellow;
    default: return COLORS.violet;
  }
}

function itemColor(kind?: string): number {
  if (kind === 'guard_badge') return COLORS.green;
  if (kind === 'paint_carton') return COLORS.magenta;
  if (kind === 'ink_soda') return COLORS.cyan;
  return COLORS.yellow;
}

function playerVariant(sim: CombatSim | null): SpriteVariant {
  const style = sim?.loadout.style ?? 'street';
  return style === 'flow' ? 'rin_flow' : style === 'ink' ? 'rin_ink' : 'rin';
}

function toView(f: Fighter, isPlayer: boolean): ViewEntity {
  return {
    id: f.id, kind: f.kind, x: f.x, y: f.y, z: f.z, vz: f.vz, facing: f.facing, scale: f.scale, radius: f.radius,
    hp: f.hp, maxHp: f.maxHp, state: f.state, stateMs: f.stateMs, attackId: f.attack?.id ?? null,
    attackT: f.attack?.t ?? 0, moving: f.moving, flashMs: f.flashMs, dead: f.dead, deathMs: f.deathMs,
    invulnMs: f.invulnMs, markedMs: f.markedMs, stainStacks: f.stainStacks, shield: f.shield,
    armor: f.armor, elite: f.elite, isBoss: f.isBoss, doubleJumped: f.doubleJumped, isPlayer,
    poise: f.poise, poiseMax: f.poiseMax, poiseFortifyMs: f.poiseFortifyMs,
  };
}

// ── frame selection ────────────────────────────────────────────────────────

function attackAnim(id: string | null): PixelAnim {
  switch (id) {
    case 'jab': return 'jab';
    case 'cross': return 'cross';
    case 'finisher': return 'finisher';
    case 'streak': case 'rusher_dash': case 'neon_dash': return 'streak';
    case 'burst': return 'burst';
    case 'chroma_wave': return 'wave';
    case 'rising_ink': return 'rising';
    case 'paint_slam': case 'boss_slam': return 'slam';
    case 'item_throw': return 'itemThrow';
    case 'crit_sweep': return 'crit';
    case 'dull_swing': case 'gilded_slam': case 'boss_sweep': return 'swing';
    case 'spitter_throw': return 'throw';
    case 'boss_charge': return 'bossCharge';
    case 'boss_rain': return 'bossRain';
    default: return 'jab';
  }
}

interface FramePick { anim: PixelAnim; frame: number; rim: boolean; }

function pickFrame(e: ViewEntity, timeMs: number, flipMs: number, variant: SpriteVariant): FramePick {
  // Positive phase offset so showcase/lineup actors with negative ids never index a negative frame.
  const off = Math.abs(e.id * 173 + 97);
  switch (e.state) {
    case 'dead':
      return { anim: 'ko', frame: 0, rim: false };
    case 'spawn':
      return { anim: 'spawn', frame: Math.floor((timeMs + off) / 110) % 3, rim: false };
    case 'idle': {
      if (e.attackId) break;
      return { anim: 'idle', frame: Math.floor((timeMs + off) / 230) % 4, rim: false };
    }
    case 'move':
      return { anim: 'walk', frame: Math.floor((timeMs + off) / 95) % 6, rim: false };
    case 'run':
      return { anim: 'run', frame: Math.floor((timeMs + off) / 72) % 6, rim: false };
    case 'jump': {
      if (flipMs > 0) {
        const p = 1 - flipMs / 280;
        return { anim: 'flip', frame: Math.min(3, Math.floor(p * 4)), rim: false };
      }
      return { anim: e.vz > 0 ? 'jump' : 'fall', frame: 0, rim: false };
    }
    case 'divekick':
      return { anim: 'dive', frame: Math.floor(timeMs / 85) % 2, rim: false };
    case 'attack': {
      const anim = attackAnim(e.attackId);
      if (variant === 'dull' || variant === 'rusher' || variant === 'spitter' || variant === 'gilded' || variant === 'neon_rusher' || variant === 'curator') {
        if (variant === 'curator' && e.attackId === 'boss_slam') return { anim: 'bossSlam', frame: attackFrame(e), rim: false };
        if (anim === 'jab' && (variant === 'rusher' || variant === 'neon_rusher')) return { anim: 'streak', frame: attackFrame(e), rim: false };
      }
      return { anim, frame: attackFrame(e), rim: false };
    }
    case 'guard':
      if ((e.parryMs ?? 0) > 0) {
        return { anim: 'parry', frame: (e.parryMs ?? 0) > 110 ? 0 : 1, rim: false };
      }
      return { anim: 'guard', frame: Math.floor(timeMs / 190) % 2, rim: false };
    case 'guardBroken': {
      const p = 1 - Math.max(0, Math.min(1, e.stateMs / GUARD_BREAK_MS));
      return { anim: 'guardBroken', frame: Math.min(2, Math.floor(p * 3)), rim: false };
    }
    case 'pickup': {
      const p = 1 - Math.max(0, Math.min(1, e.stateMs / PICKUP_MS));
      return { anim: 'pickup', frame: Math.min(3, Math.floor(p * 4)), rim: false };
    }
    case 'roll': {
      const f = Math.min(3, Math.floor(e.stateMs / Math.max(1, ROLL_MS / 4)));
      return { anim: 'roll', frame: f, rim: false };
    }
    case 'landing':
      return { anim: 'land', frame: 0, rim: false };
    case 'hurt':
      // Strong enemies that have had their poise broken use a dedicated dazed kneel.
      if ((e.poiseMax ?? 0) > 0 && (e.poise ?? 0) <= 0 && (e.parryMs ?? 0) <= 0) {
        return { anim: 'broken', frame: Math.floor((timeMs + off) / 150) % 2, rim: false };
      }
      return { anim: 'hurt', frame: 0, rim: false };
    case 'launched':
      return { anim: 'launched', frame: 0, rim: false };
    case 'down': {
      // Pale-blue rim blinks every other beat; sprite alternates between two resting poses.
      const blink = Math.floor((timeMs + off) / 95) % 2 === 1;
      return { anim: 'down', frame: Math.floor((timeMs + off) / 150) % 2, rim: blink };
    }
    case 'getup': {
      const f = e.stateMs > 120 ? 0 : 1;
      return { anim: 'getup', frame: f, rim: Math.floor(timeMs / 100) % 2 === 0 };
    }
    case 'phase':
      return { anim: 'phase', frame: Math.floor(timeMs / 170) % 2, rim: false };
    default:
      return { anim: 'idle', frame: 0, rim: false };
  }
  // idle with stale attackId -> idle
  return { anim: 'idle', frame: Math.floor((timeMs + off) / 230) % 4, rim: false };
}

function attackFrame(e: ViewEntity): number {
  const id = e.attackId ?? 'jab';
  const def = COMBAT_MOVES[id];
  if (!def) return 1;
  const anim = attackAnim(id);
  if (anim === 'crit') {
    const total = def.startup + def.active + def.recovery;
    const k = Math.max(0, Math.min(0.999, e.attackT / total));
    return Math.min(4, Math.floor(k * 5));
  }
  if (anim === 'rising' || anim === 'itemThrow') return e.attackT < def.startup ? 0 : 1;
  if (e.attackT < def.startup) return 0;
  if (e.attackT < def.startup + def.active) return 1;
  return 2;
}

// ── actor view ─────────────────────────────────────────────────────────────

class ActorView {
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  glint: Phaser.GameObjects.Image;
  variant: SpriteVariant;
  baseKind: EntityKind;
  extraScale = 1;
  hiddenShadow = false;
  private textureKey = '';
  private lastFlip = false;
  private flipMs = 0;
  private prevDoubleJump = false;
  private lastFlash = false;
  private scene: Phaser.Scene;
  private tintSupported: boolean;

  constructor(scene: Phaser.Scene, variant: SpriteVariant, _shadowTexture: string) {
    this.scene = scene;
    this.variant = variant;
    this.baseKind = baseKindOf(variant);
    this.tintSupported = scene.renderer.type === Phaser.WEBGL;
    this.shadow = scene.add.image(0, 0, 'px_shadow').setOrigin(0.5, 0.5).setAlpha(0.7);
    this.sprite = scene.add.image(0, 0, pixelTextureKey(variant, 'idle', 0)).setOrigin(0.5, PIXEL_ORIGIN_Y);
    this.glint = scene.add.image(0, 0, 'px_glint').setOrigin(0.5, 0.5).setVisible(false);
  }

  destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
    this.glint.destroy();
  }

  private applyFlash(flash: boolean): void {
    if (this.tintSupported) {
      if (flash === this.lastFlash) return;
      this.lastFlash = flash;
      if (flash) {
        this.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      } else {
        this.sprite.clearTint();
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }
  }

  update(e: ViewEntity, dtMs: number, timeMs: number): void {
    if (e.state === 'jump' && e.doubleJumped && !this.prevDoubleJump) this.flipMs = 280;
    if (e.state !== 'jump') this.flipMs = 0;
    else if (this.flipMs > 0) this.flipMs = Math.max(0, this.flipMs - dtMs);
    this.prevDoubleJump = e.doubleJumped && e.state === 'jump';

    const flashing = e.flashMs > 0 && !e.dead;
    this.applyFlash(flashing);

    const pick = pickFrame(e, timeMs, this.flipMs, this.variant);
    // Safety net: a variant that lacks a player-only animation falls back to its idle cycle instead of a missing texture.
    let anim = pick.anim; let frame = pick.frame; let rim = pick.rim;
    if (!animsForVariant(this.variant).includes(anim)) {
      anim = 'idle'; frame = Math.floor((timeMs + Math.abs(e.id * 173 + 97)) / 230) % 4; rim = false;
    }
    const key = pixelTextureKey(this.variant, anim, frame, rim);
    if (key !== this.textureKey) {
      this.textureKey = key;
      this.sprite.setTexture(key);
    }
    const flipped = e.facing < 0;
    if (flipped !== this.lastFlip) {
      this.lastFlip = flipped;
      this.sprite.setFlipX(flipped);
    }

    const scale = this.extraScale;
    this.sprite.setScale(scale);
    const drawY = Math.round((e.y - e.z) / 2) * 2;
    const drawX = Math.round(e.x / 2) * 2;
    this.sprite.setPosition(drawX, drawY);
    this.sprite.setDepth(e.y + 1);

    // pixel shadow blob
    const zShrink = 1 - Math.min(0.45, e.z / 520);
    const deadFade = e.dead ? Math.max(0, 1 - Math.max(0, e.deathMs - 1100) / 500) : 1;
    let alpha = 1;
    if (e.state === 'spawn') alpha = 0.85;
    else if (e.dead) alpha = deadFade;
    else if (e.state === 'roll') alpha = 0.86;
    else if (e.flashMs > 0 && !this.tintSupported) alpha = 0.7;
    this.sprite.setAlpha(Math.max(0, alpha));
    this.sprite.setVisible(alpha > 0.02);

    this.shadow.setVisible(!this.hiddenShadow && deadFade > 0.02);
    this.shadow.setPosition(drawX, Math.round(e.y / 2) * 2 + 2);
    this.shadow.setScale((1.35 * (e.radius / 24)) * (scale > 1.5 ? 1.7 : 1) * zShrink, 1.1 * zShrink * (scale > 1.5 ? 1.6 : 1));
    this.shadow.setAlpha(0.7 * (e.state === 'spawn' ? 0.5 : 1) * deadFade);
    this.shadow.setDepth(e.y - 1);

    // small pale glint while wake-up invulnerability is active (early stand)
    const glinting = (e.state === 'getup' || (e.state === 'idle' && e.invulnMs > 0 && !e.isPlayer)) && !e.dead;
    this.glint.setVisible(glinting && Math.floor(timeMs / 110) % 2 === 0);
    if (this.glint.visible) {
      this.glint.setPosition(drawX + (flipped ? -26 : 26) * scale, drawY - PIXEL_HEIGHT[this.baseKind] * scale + 22 * scale);
      this.glint.setDepth(e.y + 3);
      this.glint.setScale(scale * 0.9);
    }
  }
}

// ── transient FX types ─────────────────────────────────────────────────────

interface Spark {
  x: number; y: number; vx: number; vy: number; gravity: number;
  life: number; maxLife: number; size: number; color: number; streak: boolean;
}
interface RingFx { x: number; y: number; radius: number; maxRadius: number; life: number; maxLife: number; color: number; aspect: number; }
interface SlashFx { x: number; y: number; dir: number; radius: number; start: number; end: number; life: number; maxLife: number; color: number; }
interface Floater { text: string; x: number; y: number; vy: number; life: number; maxLife: number; color: string; size: number; bornMs: number; obj?: Phaser.GameObjects.Text; }
interface FlashFx { color: number; alpha: number; life: number; maxLife: number; }

const FONT = '"Silkscreen", "Courier New", monospace';

export class BattleScene extends Phaser.Scene {
  public created = false;
  private readyCallbacks: Array<() => void> = [];
  private tickHandler: ((deltaMs: number) => void) | null = null;
  private bgBase!: Phaser.GameObjects.Image;
  private bgLit!: Phaser.GameObjects.Image;
  private groundFx!: Phaser.GameObjects.Graphics;
  private airFx!: Phaser.GameObjects.Graphics;
  private actors = new Map<number, ActorView>();
  private pickupViews = new Map<number, Phaser.GameObjects.Image>();
  private showcaseActor: ActorView | null = null;
  private district: District = 1;
  private litAlpha = 1;
  private targetLit = 1;
  private mode: 'showcase' | 'combat' | 'lineup' = 'showcase';
  private sim: CombatSim | null = null;
  private lineupKinds: EntityKind[] = [];
  private lineupState: LineupState = 'idle';
  private lineupBackdrop: 'ink' | 'paper' | 'mask' = 'ink';
  private lineupScale = 1;
  private lineupFacing: 1 | -1 = 1;
  private shakeEnabled = true;
  private clockMs = 0;
  private parryPoseMs = 0;
  private exitLabel!: Phaser.GameObjects.Text;

  private sparks: Spark[] = [];
  private rings: RingFx[] = [];
  private slashes: SlashFx[] = [];
  private floaterPool: Phaser.GameObjects.Text[] = [];
  private floaterUsed = new Set<Phaser.GameObjects.Text>();
  private floaters: Floater[] = [];
  private flashes: FlashFx[] = [];

  constructor(tickHandler?: (deltaMs: number) => void) {
    super('Battle');
    this.tickHandler = tickHandler ?? null;
  }

  setTickHandler(fn: (deltaMs: number) => void): void {
    this.tickHandler = fn;
  }

  create(): void {
    ensurePixelArt(this);
    ensureItemTextures(this);
    for (const d of [1, 2, 3] as District[]) ensureBackground(this, d);
    this.cameras.main.setBackgroundColor('#080d18');
    this.cameras.main.setZoom(1);
    this.bgBase = this.add.image(0, 0, bgKey(1, false)).setOrigin(0, 0).setDepth(0);
    this.bgLit = this.add.image(0, 0, bgKey(1, true)).setOrigin(0, 0).setDepth(1).setAlpha(1);
    this.groundFx = this.add.graphics().setDepth(100);
    this.airFx = this.add.graphics().setDepth(9000);
    this.exitLabel = this.add.text(1242, 378, 'CLOSED', {
      fontFamily: FONT, fontStyle: 'normal', fontSize: '12px', color: '#7d88a6',
      stroke: '#080c17', strokeThickness: 4,
    }).setOrigin(0.5, 0.5).setDepth(102).setVisible(false);

    for (let i = 0; i < 16; i++) {
      const t = this.add.text(0, 0, '', {
        fontFamily: FONT, fontStyle: 'normal', fontSize: '14px', color: '#f1ece2',
        stroke: '#080c17', strokeThickness: 3,
      }).setOrigin(0.5, 0.5).setDepth(9010).setVisible(false);
      this.floaterPool.push(t);
    }

    this.setShowcase(1, true);
    this.created = true;
    const cbs = this.readyCallbacks;
    this.readyCallbacks = [];
    for (const cb of cbs) cb();
  }

  onCreated(cb: () => void): void {
    if (this.created) cb();
    else this.readyCallbacks.push(cb);
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50);
    this.clockMs += dt;
    if (this.tickHandler) this.tickHandler(dt);
    this.renderVisuals(dt);
  }

  // ── public control API ──────────────────────────────────────────────────

  setShakeEnabled(v: boolean): void {
    this.shakeEnabled = v;
  }

  shake(power: number, durationMs = 120): void {
    if (!this.shakeEnabled || power <= 0) return;
    this.cameras.main.shake(durationMs, 0.0012 + Math.min(4, power) * 0.0012);
  }

  showLineup(opts: LineupOptions = {}): void {
    this.mode = 'lineup';
    this.sim = null;
    this.clearActors();
    this.clearPickups();
    this.sparks = [];
    this.rings = [];
    this.slashes = [];
    this.flashes = [];
    this.floatsClear();
    this.lineupKinds = opts.only && opts.only.length ? [...opts.only] : [...LINEUP_ORDER];
    this.lineupState = opts.state ?? 'idle';
    this.lineupBackdrop = opts.backdrop ?? 'ink';
    this.lineupScale = opts.scale ?? 1;
    this.lineupFacing = opts.facing ?? 1;
    this.exitLabel.setVisible(false);
    if (this.showcaseActor) {
      this.showcaseActor.sprite.setVisible(false);
      this.showcaseActor.shadow.setVisible(false);
    }
    this.bgBase.setVisible(false);
    this.bgLit.setVisible(false);
    this.cameras.main.setBackgroundColor(BACKDROP_COLORS[this.lineupBackdrop]);
    this.lineupKinds.forEach((kind, i) => {
      const variant: SpriteVariant = kind === 'rin' ? 'rin' : kind;
      const actor = new ActorView(this, variant, 'px_shadow');
      actor.extraScale = this.lineupScale;
      actor.hiddenShadow = this.lineupBackdrop !== 'ink';
      this.actors.set(i, actor);
    });
  }

  setShowcase(district: District, lit = true): void {
    this.mode = 'showcase';
    this.lineupKinds = [];
    this.cameras.main.setBackgroundColor('#080d18');
    this.bgBase.setVisible(true);
    this.bgLit.setVisible(true);
    this.sim = null;
    this.exitLabel.setVisible(false);
    this.clearActors();
    this.clearPickups();
    this.sparks = [];
    this.rings = [];
    this.slashes = [];
    this.flashes = [];
    this.floatsClear();
    this.setBackground(district, lit ? 1 : 0.35, true);
    if (!this.showcaseActor) {
      this.showcaseActor = new ActorView(this, 'rin', 'px_shadow');
    }
    this.showcaseActor.sprite.setVisible(true);
    this.showcaseActor.shadow.setVisible(true);
    this.targetLit = lit ? 1 : 0.35;
    if (lit) this.litAlpha = 1;
  }

  startCombat(sim: CombatSim): void {
    this.mode = 'combat';
    this.lineupKinds = [];
    this.cameras.main.setBackgroundColor('#080d18');
    this.bgBase.setVisible(true);
    this.bgLit.setVisible(true);
    this.sim = sim;
    this.clearActors();
    this.clearPickups();
    if (this.showcaseActor) {
      this.showcaseActor.sprite.setVisible(false);
      this.showcaseActor.shadow.setVisible(false);
      this.showcaseActor.glint.setVisible(false);
    }
    this.sparks = [];
    this.rings = [];
    this.slashes = [];
    this.floatsClear();
    this.flashes = [];
    this.parryPoseMs = 0;
    this.exitLabel.setVisible(true);
    this.exitLabel.setColor('#7d88a6');
    // Fighting light: bright enough for dark enemy bodies to separate from the navy floor,
    // leaving the full stage "color restored" pop for the cleared room.
    this.setBackground(sim.encounterDistrict, 0.46, true);
    this.targetLit = 0.46;
  }

  endCombatVisuals(): void {
    // handled by setShowcase/startCombat
  }

  setLitTarget(v: number, instant = false): void {
    this.targetLit = Math.max(0, Math.min(1, v));
    if (instant) this.litAlpha = this.targetLit;
  }

  private setBackground(district: District, lit: number, instant: boolean): void {
    this.district = district;
    ensureBackground(this, district);
    this.bgBase.setTexture(bgKey(district, false));
    this.bgLit.setTexture(bgKey(district, true));
    this.targetLit = lit;
    if (instant) {
      this.litAlpha = lit;
      this.bgLit.setAlpha(lit);
    }
  }

  private clearActors(): void {
    for (const a of this.actors.values()) a.destroy();
    this.actors.clear();
  }

  private clearPickups(): void {
    for (const img of this.pickupViews.values()) img.destroy();
    this.pickupViews.clear();
  }

  private floatsClear(): void {
    for (const f of this.floaters) {
      if (f.obj) {
        f.obj.setVisible(false);
        this.floaterUsed.delete(f.obj);
      }
    }
    this.floaters = [];
  }

  // ── combat events → pixel juice ──────────────────────────────────────────

  handleEvents(events: SimEvent[]): void {
    for (const ev of events) this.handleEvent(ev);
  }

  private handleEvent(ev: SimEvent): void {
    const x = ev.x ?? 640;
    const y = ev.y ?? 580;
    switch (ev.type) {
      case 'hit': {
        const zy = y - (ev.z ?? 70);
        const col = sourceColor(ev.kind);
        const heavy = !!ev.heavy;
        this.sparkBurst(x, zy, heavy ? 7 : 4, [col, COLORS.paper, col], heavy ? 290 : 190, heavy ? 2.2 : 1.6);
        if (heavy) {
          this.addRing(x, y - 34, 16, 74, 170, COLORS.paper, 2.4, 0.55);
          this.shake(ev.amount && ev.amount >= 14 ? 1.2 : 0.7, 75);
          this.flashes.push({ color: COLORS.white, alpha: 0.035, life: 45, maxLife: 45 });
        } else {
          this.shake(0.25, 30);
        }
        this.addFloater(String(ev.amount ?? ''), x, zy - 16, heavy ? '#f2d79a' : '#f1ece2', heavy ? 18 : 14);
        break;
      }
      case 'playerHit': {
        const col = COLORS.red;
        this.sparkBurst(x, y - 62, ev.heavy ? 7 : 4, [col, COLORS.paper], 240, 1.8);
        this.addRing(x, y - 40, 16, 64, 160, col, 2.2, 0.6);
        this.addFloater(`-${ev.amount ?? ''}`, x, y - 112, '#e88a96', 18);
        this.shake(ev.heavy ? 1.5 : 0.9, 110);
        this.flashes.push({ color: COLORS.red, alpha: 0.06, life: 100, maxLife: 100 });
        break;
      }
      case 'guardHit': {
        this.sparkBurst(x + (ev.dir ?? 1) * 16, y - 52, 5, [COLORS.cyan, COLORS.paper], 180, 1.5);
        this.addRing(x + (ev.dir ?? 1) * 22, y - 48, 14, 40, 130, COLORS.cyan, 2, 0.9);
        this.addFloater(`BLOCK ${ev.amount ?? 0}`, x, y - 118, '#79d8f0', 12);
        this.shake(0.4, 45);
        break;
      }
      case 'parry': {
        this.parryPoseMs = 240;
        this.sparkBurst(x, y - 58, 8, [COLORS.yellow, COLORS.paper, COLORS.cyan], 260, 2.0);
        this.addRing(x, y - 52, 14, 74, 220, COLORS.yellow, 3, 0.75);
        this.addRing(x, y - 52, 8, 44, 170, COLORS.paper, 2, 0.75);
        this.addFloater('PARRY!', x, y - 132, '#f2d79a', 18);
        this.flashes.push({ color: COLORS.yellow, alpha: 0.06, life: 90, maxLife: 90 });
        this.shake(0.6, 80);
        break;
      }
      case 'critStart': {
        // Sits a clear row above PARRY! so both read separately during the follow-up.
        this.addFloater('CRIT!', x, y - 172, '#f2d79a', 17);
        break;
      }
      case 'crit': {
        const r = ev.radius ?? CRIT_RADIUS;
        this.addRing(x, y - 30, 22, r + 18, 300, COLORS.yellow, 4, 0.5);
        this.addRing(x, y - 30, 14, r * 0.7, 240, COLORS.paper, 2.4, 0.5);
        this.addRing(x, y - 30, 8, r * 0.4, 190, COLORS.magenta, 2.4, 0.5);
        this.sparkBurst(x, y - 46, 14, [COLORS.yellow, COLORS.magenta, COLORS.paper], 380, 2.3);
        this.flashes.push({ color: COLORS.yellow, alpha: 0.08, life: 110, maxLife: 110 });
        this.shake(1.6, 150);
        break;
      }
      case 'guardBreak': {
        this.sparkBurst(x, y - 50, 10, [COLORS.cyan, COLORS.red, COLORS.paper], 250, 2.0);
        this.addRing(x, y - 46, 16, 82, 240, COLORS.red, 3.2, 0.7);
        this.addFloater('GUARD BREAK!', x, y - 130, '#e88a96', 16);
        this.flashes.push({ color: COLORS.red, alpha: 0.06, life: 110, maxLife: 110 });
        this.shake(1.1, 130);
        break;
      }
      case 'guardRecover': {
        this.sparkBurst(x, y - 46, 3, [COLORS.cyan, COLORS.paper], 90, 1.2, 0.1);
        break;
      }
      case 'poiseBreak': {
        const col = enemyInkColor(ev.kind);
        this.addRing(x, y - 54, 12, 68, 230, col, 3, 0.62);
        this.sparkBurst(x, y - 58, 8, [col, COLORS.yellow, COLORS.paper], 260, 2.0);
        this.addFloater('BREAK!', x, y - 126, '#f2d79a', 17);
        this.shake(1.0, 100);
        break;
      }
      case 'poiseHit': {
        // Hits absorbed by strong-enemy armour get a tiny square "clink" instead of a flinch spark.
        this.sparkBurst(x, y - 58, 2, [COLORS.paper, COLORS.yellow], 90, 1.0, 0.2);
        break;
      }
      case 'poiseRestore': {
        const col = enemyInkColor(ev.kind);
        this.addRing(x, y - 52, 10, 52, 190, col, 2.2, 0.62);
        break;
      }
      case 'exitOpen': {
        this.sparkBurst(x - 14, y - 100, 8, [COLORS.yellow, COLORS.cyan, COLORS.paper], 190, 1.8, 0.15);
        this.addRing(x - 16, y - 96, 12, 66, 220, COLORS.yellow, 2.6, 0.8);
        break;
      }
      case 'stageExit': {
        this.flashes.push({ color: COLORS.paper, alpha: 0.12, life: 160, maxLife: 160 });
        break;
      }
      case 'ko': {
        const col = enemyInkColor(ev.kind);
        const big = ev.elite || ev.kind === 'curator';
        if (big) this.addRing(x, y - 40, 18, 108, 240, col, 3, 0.5);
        this.sparkBurst(x, y - 50, big ? 10 : 6, [col, COLORS.paper], 270, 2.0);
        this.shake(big ? 1.1 : 0.45, 90);
        break;
      }
      case 'swing': {
        const move = ev.move ?? 'jab';
        const dir = ev.dir ?? 1;
        const col = move === 'finisher' ? COLORS.yellow : move === 'rising_ink' ? COLORS.green : move === 'cross' ? COLORS.cyan : COLORS.paper;
        const radius = move === 'finisher' ? 86 : 70;
        this.slashes.push({
          x, y: y - 54, dir, radius, start: move === 'finisher' ? -1.15 : -0.75, end: move === 'finisher' ? 0.8 : 0.7,
          life: 110, maxLife: 110, color: col,
        });
        break;
      }
      case 'enemySwing': {
        const dir = ev.dir ?? 1;
        const kind = ev.kind;
        const col = enemyInkColor(kind);
        const radius = ev.move === 'boss_sweep' ? 98 : ev.move === 'gilded_slam' ? 86 : ev.move === 'neon_dash' ? 82 : 72;
        this.slashes.push({
          x, y: y - 54, dir, radius, start: -0.95, end: 0.85,
          life: 120, maxLife: 120, color: col,
        });
        if (ev.move === 'gilded_slam' || ev.move === 'boss_sweep' || ev.move === 'neon_dash') {
          this.sparkBurst(x + dir * 46, y - 34, 4, [col, COLORS.paper], 170, 1.5, 0.4);
        }
        break;
      }
      case 'specialStart': {
        const col = ev.move === 'burst' ? '#e58fa8' : ev.move === 'chroma_wave' ? '#79d8f0' : ev.move === 'rising_ink' ? '#a8dcc4' : '#f2d79a';
        this.addFloater(ev.text ?? String(ev.move ?? '').toUpperCase(), x, y - 132, col, 13);
        this.sparkBurst(x, y - 56, 6, [parseInt(col.slice(1), 16), COLORS.paper], 150, 1.5, 0.3);
        break;
      }
      case 'guardStart': {
        this.sparkBurst(x, y - 44, 2, [COLORS.cyan], 70, 1.0, 0.1);
        break;
      }
      case 'doubleJump': {
        this.addRing(x, y - 40, 12, 46, 150, COLORS.cyan, 2, 0.45);
        this.sparkBurst(x, y - 20, 5, [COLORS.cyan, COLORS.paper, COLORS.slate], 130, 1.4, 0.05);
        this.addFloater('DOUBLE JUMP', x, y - 118, '#79d8f0', 11);
        break;
      }
      case 'roll': {
        this.sparkBurst(x, y - 8, 4, [COLORS.slate, COLORS.paper], 90, 1.3, 0.05);
        break;
      }
      case 'runDust': {
        this.sparkBurst(x, y - 4, 2, [COLORS.slate, 0x56617d], 55, 1.2, -0.05);
        break;
      }
      case 'noMp': {
        this.addFloater(`NEED ${ev.amount ?? 0} MP`, x, y - 126, '#e88a96', 11);
        break;
      }
      case 'shockwave': {
        const r = ev.radius ?? 130;
        this.addRing(x, y - 28, 22, r + 10, 240, COLORS.yellow, 3, 0.5);
        this.shake(0.8, 80);
        break;
      }
      case 'burstStart': {
        this.addRing(x, y - 36, 14, 58, 190, COLORS.cyan, 2.2, 0.7);
        break;
      }
      case 'burst': {
        const r = ev.radius ?? 150;
        this.addRing(x, y - 28, 22, r + 14, 280, COLORS.magenta, 3.4, 0.52);
        this.addRing(x, y - 28, 16, r * 0.68, 230, COLORS.cyan, 2.2, 0.52);
        this.sparkBurst(x, y - 44, 12, [COLORS.magenta, COLORS.cyan, COLORS.paper], 340, 2.1);
        this.flashes.push({ color: COLORS.magenta, alpha: 0.05, life: 80, maxLife: 80 });
        this.shake(1.3, 120);
        break;
      }
      case 'slam': {
        const r = ev.radius ?? 128;
        this.addRing(x, y - 18, 26, r + 10, 260, COLORS.yellow, 3.4, 0.42);
        this.sparkBurst(x, y - 14, 10, [COLORS.yellow, COLORS.orange, COLORS.paper], 280, 2.0, 0.8);
        this.flashes.push({ color: COLORS.yellow, alpha: 0.05, life: 80, maxLife: 80 });
        this.shake(1.2, 110);
        break;
      }
      case 'wave': {
        this.sparkBurst(x, y, 4, [COLORS.cyan, COLORS.paper], 140, 1.4, 0.1);
        break;
      }
      case 'throw': {
        this.sparkBurst(x + (ev.dir ?? 1) * 24, y - 54, 3, [COLORS.yellow, COLORS.paper], 110, 1.3, 0.3);
        break;
      }
      case 'puddleBurst':
      case 'blast': {
        const r = ev.radius ?? 80;
        const isBomb = ev.kind === 'bomb' || ev.kind === 'glob';
        const col = ev.type === 'puddleBurst' ? (ev.kind === 'bomb' ? COLORS.yellow : COLORS.cyan) : isBomb ? COLORS.green : COLORS.magenta;
        this.addRing(x, y - 20, 14, r + 8, 200, col, 2.6, 0.5);
        this.sparkBurst(x, y - 24, isBomb ? 9 : 6, [col, COLORS.paper], 260, 1.8, 0.7);
        if (isBomb) {
          this.flashes.push({ color: col, alpha: 0.045, life: 70, maxLife: 70 });
          this.addRing(x, y - 20, 10, r * 0.6, 160, COLORS.orange, 2, 0.5);
        }
        this.shake(isBomb ? 1.1 : 0.6, 70);
        break;
      }
      case 'pickupDrop': {
        this.sparkBurst(x, y - 16, 3, [itemColor(ev.kind), COLORS.paper], 90, 1.2, 0.5);
        break;
      }
      case 'pickup': {
        const col = itemColor(ev.kind);
        const hexCol = ev.kind === 'ink_soda' ? '#79d8f0' : ev.kind === 'paint_carton' ? '#e58fa8' : ev.kind === 'guard_badge' ? '#a8dcc4' : '#f2d79a';
        this.addRing(x, y - 14, 12, 54, 200, col, 2.2, 0.8);
        this.sparkBurst(x, y - 24, 6, [col, COLORS.paper], 150, 1.5, -0.15);
        const label = ev.kind === 'ink_soda' ? `+${ev.amount ?? 35} MP` : ev.kind === 'paint_carton' ? `+${ev.amount ?? 30} HP` : ev.kind === 'guard_badge' ? 'GUARD BADGE' : 'CHROMA BOMB';
        this.addFloater(label, x, y - 92, hexCol, 13);
        break;
      }
      case 'mark': {
        this.sparkBurst(x, y - 54, 2, [COLORS.magenta], 100, 1.2);
        break;
      }
      case 'markBurst': {
        this.addRing(x, y - 48, 10, 46, 150, COLORS.magenta, 2, 0.7);
        break;
      }
      case 'heal': {
        this.addFloater(`+${ev.amount ?? 5}`, x, y - 112, '#a8dcc4', 15);
        this.sparkBurst(x, y - 58, 4, [COLORS.green], 95, 1.3, -0.3);
        break;
      }
      case 'shieldAbsorb': {
        this.addRing(x, y - 44, 16, 62, 180, COLORS.green, 2.8, 0.75);
        break;
      }
      case 'shieldBreak': {
        this.sparkBurst(x, y - 46, 6, [COLORS.green, COLORS.yellow, COLORS.paper], 190, 1.6);
        break;
      }
      case 'secondWind': {
        this.addRing(x, y - 30, 18, 130, 300, COLORS.yellow, 3, 0.5);
        this.addFloater('SECOND WIND', x, y - 128, '#f2d79a', 15);
        this.flashes.push({ color: COLORS.yellow, alpha: 0.06, life: 160, maxLife: 160 });
        this.shake(1.1, 130);
        break;
      }
      case 'bossSlam': {
        const r = ev.radius ?? 165;
        this.addRing(x, y - 24, 26, r + 14, 280, COLORS.magenta, 3.4, 0.5);
        this.sparkBurst(x, y - 16, 10, [COLORS.magenta, COLORS.yellow, COLORS.paper], 320, 2.0, 0.8);
        this.shake(1.6, 150);
        this.flashes.push({ color: COLORS.magenta, alpha: 0.05, life: 90, maxLife: 90 });
        break;
      }
      case 'bossPhase': {
        this.addRing(x, y - 40, 26, 170, 380, COLORS.magenta, 3.6, 0.5);
        this.flashes.push({ color: COLORS.magenta, alpha: 0.07, life: 200, maxLife: 200 });
        this.shake(1.8, 200);
        break;
      }
      case 'bossDown':
      case 'roomClear': {
        this.flashes.push({ color: COLORS.paper, alpha: 0.05, life: 220, maxLife: 220 });
        this.addRing(x, y - 40, 26, 210, 420, COLORS.yellow, 3, 0.5);
        this.shake(1.1, 160);
        break;
      }
      case 'bossWallHit': {
        this.shake(1.2, 100);
        this.sparkBurst(x, y - 60, 5, [COLORS.yellow, COLORS.paper], 230, 1.8);
        break;
      }
      case 'bossRain': {
        this.shake(0.5, 80);
        break;
      }
      case 'playerDown': {
        this.flashes.push({ color: COLORS.red, alpha: 0.1, life: 300, maxLife: 300 });
        this.shake(1.8, 220);
        break;
      }
      case 'thud': {
        if (ev.heavy) this.shake(0.8, 80);
        break;
      }
      default:
        break;
    }
  }

  private snap2(v: number): number {
    return Math.round(v / 2) * 2;
  }

  private sparkBurst(x: number, y: number, count: number, colors: number[], speed: number, size: number, gravity = 1): void {
    const sx = this.snap2(x); const sy = this.snap2(y);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.8);
      this.sparks.push({
        x: sx, y: sy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        gravity: 840 * gravity,
        life: 150 + Math.random() * 140,
        maxLife: 290,
        size: Math.max(2, Math.round((2 + Math.random() * 2.5) * size)),
        color: colors[Math.floor(Math.random() * colors.length)]!,
        streak: Math.random() < 0.25,
      });
    }
    if (this.sparks.length > 90) this.sparks.splice(0, this.sparks.length - 90);
  }

  private addRing(x: number, y: number, radius: number, maxRadius: number, lifeMs: number, color: number, _width: number, aspect = 0.5): void {
    this.rings.push({ x: this.snap2(x), y: this.snap2(y), radius, maxRadius, life: lifeMs, maxLife: lifeMs, color, aspect });
  }

  private addFloater(text: string, x: number, y: number, color: string, size: number): void {
    const now = this.clockMs;
    // Numeric damage coalesces over time, and simultaneous BLOCK hits sum into one readable number.
    const numeric = /^-?\d+$/.test(text);
    const blockMatch = /^BLOCK (\d+)$/.exec(text);
    if (numeric || blockMatch) {
      for (const f of this.floaters) {
        if (now - f.bornMs > 170) continue;
        if (blockMatch) {
          const prev = /^BLOCK (\d+)$/.exec(f.text);
          if (!prev || Math.abs(f.x - x) > 46 || Math.abs(f.y - y) > 60) continue;
          f.text = `BLOCK ${Number(prev[1]) + Number(blockMatch[1])}`;
          f.bornMs = now;
          f.life = f.maxLife;
          if (f.obj) { f.obj.setText(f.text); this.fitFloater(f.obj, f.text, f.size); }
          return;
        }
        if (!/^-?\d+$/.test(f.text) || Math.abs(f.x - x) > 46 || Math.abs(f.y - y) > 60) continue;
        const sum = Number(f.text) + Number(text);
        f.text = String(sum);
        f.bornMs = now;
        f.life = f.maxLife;
        f.size = Math.max(f.size, size);
        if (f.obj) { f.obj.setText(f.text); this.fitFloater(f.obj, f.text, f.size); }
        return;
      }
    }
    // Non-numeric labels (command names, PARRY!, BREAK!, ...) never draw on top of each other:
    // identical text within 350 ms refreshes the existing floater, and a new label that would collide
    // with a recent one is pushed upward until it has its own row.
    let fx = x;
    let fy = y;
    const margin = numeric ? 26 : 74;
    if (!numeric) {
      for (const f of this.floaters) {
        if (now - f.bornMs > 350 || f.text !== text) continue;
        if (Math.abs(f.x - x) > 64 || Math.abs(f.y - y) > 80) continue;
        f.bornMs = now;
        f.life = f.maxLife;
        return;
      }
    }
    fx = Math.max(margin, Math.min(1280 - margin, fx));
    for (let attempt = 0; attempt < 5; attempt++) {
      const clash = this.floaters.some((f) => now - f.bornMs < 260 && Math.abs(f.x - fx) < 58 && Math.abs(f.y - fy) < 26);
      if (!clash) break;
      fy -= 24;
    }
    this.floaters.push({
      text, x: this.snap2(fx), y: this.snap2(Math.max(30, fy)), vy: numeric ? -48 : -26,
      life: numeric ? 620 : 780, maxLife: numeric ? 620 : 780, color, size, bornMs: now,
    });
  }

  /** Keep a floater inside the 1280×720 stage even near the arena edges. */
  private fitFloater(obj: Phaser.GameObjects.Text, text: string, size: number): void {
    const w = obj.width || text.length * size * 0.62;
    const half = Math.max(26, w / 2 + 8);
    obj.setX(Math.max(half, Math.min(VIEW_W - half, obj.x)));
  }

  // ── per-frame rendering ──────────────────────────────────────────────────

  private drawLineup(): void {
    const n = this.lineupKinds.length;
    const step = n > 1 ? Math.min(170, 1060 / (n - 1)) : 0;
    const baseY = this.lineupScale > 1.2 ? 640 : 606;
    for (let i = 0; i < n; i++) {
      const kind = this.lineupKinds[i]!;
      const actor = this.actors.get(i);
      if (!actor) continue;
      const x = 640 + (i - (n - 1) / 2) * step;
      const view: ViewEntity = {
        id: i + 1, kind, x, y: baseY, z: 0, vz: 0, facing: this.lineupFacing, scale: 1, radius: 24,
        hp: 100, maxHp: 100, state: 'idle', stateMs: 0, attackId: null, attackT: 0, moving: false,
        flashMs: 0, dead: false, deathMs: 0, invulnMs: 0, markedMs: 0, stainStacks: 0, shield: 0,
        armor: false, elite: kind === 'gilded' || kind === 'neon_rusher', isBoss: kind === 'curator', doubleJumped: false, isPlayer: kind === 'rin',
        poise: 0, poiseMax: kind === 'gilded' ? 70 : kind === 'neon_rusher' ? 50 : kind === 'curator' ? 140 : 0, poiseFortifyMs: 0,
      };
      let time = 300 + i * 250;
      switch (this.lineupState) {
        case 'move': view.state = 'move'; view.moving = true; time = 300 + i * 45; break;
        case 'run': view.state = 'run'; view.moving = true; time = 140 + i * 25; break;
        case 'attack': {
          const atk = LINEUP_ATTACK[kind];
          view.state = 'attack'; view.attackId = atk.id; view.attackT = atk.t; time = 0; break;
        }
        case 'burst': view.state = 'attack'; view.attackId = 'burst'; view.attackT = 200; time = 0; break;
        case 'jump': view.state = 'jump'; view.vz = 1; view.z = 24; time = 0; break;
        case 'guard': view.state = 'guard'; time = 100; break;
        case 'roll': view.state = 'roll'; view.stateMs = 160; time = 0; break;
        case 'pickup': view.state = 'pickup'; view.stateMs = PICKUP_MS * 0.45; time = 0; break;
        case 'parry': view.state = 'guard'; view.parryMs = 200; time = 100; break;
        case 'crit': view.state = 'attack'; view.attackId = 'crit_sweep'; view.attackT = 270; time = 0; break;
        case 'guardBroken': view.state = 'guardBroken'; view.stateMs = GUARD_BREAK_MS * 0.55; time = 0; break;
        case 'broken': view.state = 'hurt'; view.poise = 0; view.poiseMax = Math.max(1, view.poiseMax ?? 0); view.stateMs = 500; time = 0; break;
        case 'spawn': view.state = 'spawn'; time = 160; break;
        case 'hurt': view.state = 'hurt'; view.stateMs = 0; time = 0; break;
        case 'down': view.state = 'down'; view.invulnMs = 300; time = 300; break;
        case 'getup': view.state = 'getup'; view.stateMs = 200; view.invulnMs = 180; time = 100; break;
        default: break;
      }
      actor.update(view, 16.7, time);
    }
  }

  private renderVisuals(dt: number): void {
    const sim = this.sim;
    if (this.parryPoseMs > 0) this.parryPoseMs = Math.max(0, this.parryPoseMs - dt);
    if (this.mode === 'lineup') {
      this.exitLabel.setVisible(false);
      this.groundFx.clear();
      this.airFx.clear();
      this.bgBase.setVisible(false);
      this.bgLit.setVisible(false);
      this.drawLineup();
      return;
    }

    this.litAlpha += (this.targetLit - this.litAlpha) * Math.min(1, dt / 180);
    const fullyLit = this.litAlpha >= 0.992;
    this.bgBase.setVisible(!fullyLit);
    this.bgLit.setAlpha(fullyLit ? 1 : Math.max(0, Math.min(1, this.litAlpha)));
    this.bgBase.x = 0; this.bgLit.x = 0;

    this.groundFx.clear();
    this.airFx.clear();

    this.updateAndDrawTransient(dt);
    this.updateFloaters(dt);

    if (this.mode === 'combat' && sim) {
      this.exitLabel.setVisible(true);
      this.exitLabel.setText(sim.exitOpen ? 'EXIT >>' : 'CLOSED');
      this.exitLabel.setColor(sim.exitOpen ? (Math.floor(this.clockMs / 240) % 2 === 0 ? '#f2d79a' : '#ffffff') : '#68738f');
      this.syncCombatActors(sim, dt);
      this.syncPickups(sim);
      this.drawGroundLayer(sim);
      this.drawActorsOverlay(sim);
      this.drawProjectiles(sim);
      this.drawFallingBlasts(sim);
    } else {
      this.exitLabel.setVisible(false);
      if (this.showcaseActor) this.showcaseActor.hiddenShadow = false;
      this.drawShowcase();
    }

    this.drawTransientFx();
  }

  private syncCombatActors(sim: CombatSim, dt: number): void {
    const seen = new Set<number>();
    const views: Array<{ f: Fighter; player: boolean }> = [{ f: sim.player, player: true }, ...sim.enemies.map((f) => ({ f, player: false }))];
    for (const { f, player } of views) {
      seen.add(f.id);
      let view = this.actors.get(f.id);
      if (!view) {
        const variant: SpriteVariant = player ? playerVariant(sim) : f.kind;
        view = new ActorView(this, variant, 'px_shadow');
        this.actors.set(f.id, view);
      }
      const entityView = toView(f, player);
      if (player && this.parryPoseMs > 0) entityView.parryMs = this.parryPoseMs;
      view.update(entityView, dt, this.clockMs);
    }
    for (const [id, view] of this.actors) {
      if (!seen.has(id)) {
        view.destroy();
        this.actors.delete(id);
      }
    }
  }

  private syncPickups(sim: CombatSim): void {
    const seen = new Set<number>();
    for (const pk of sim.pickups) {
      seen.add(pk.id);
      let img = this.pickupViews.get(pk.id);
      if (!img) {
        img = this.add.image(0, 0, itemTextureKey(pk.kind)).setOrigin(0.5, 0.82);
        this.pickupViews.set(pk.id, img);
      }
      if (img.texture.key !== itemTextureKey(pk.kind)) img.setTexture(itemTextureKey(pk.kind));
      const bob = pk.landed ? (Math.floor(pk.ageMs / 200) % 2 === 0 ? -2 : 0) : 0;
      img.setPosition(this.snap2(pk.x), this.snap2(pk.y - pk.z) + bob);
      img.setDepth(pk.y + 2);
      img.setAlpha(pk.landed ? 1 : 0.9);
    }
    for (const [id, img] of this.pickupViews) {
      if (!seen.has(id)) {
        img.destroy();
        this.pickupViews.delete(id);
      }
    }
  }

  private drawShowcase(): void {
    if (!this.showcaseActor) return;
    this.showcaseActor.extraScale = 2;
    const fake: ViewEntity = {
      id: -7, kind: 'rin', x: 1002, y: 624, z: 0, vz: 0, facing: -1, scale: 1, radius: 24,
      hp: 100, maxHp: 100, state: 'idle', stateMs: 0, attackId: null, attackT: 0, moving: false,
      flashMs: 0, dead: false, deathMs: 0, invulnMs: 0, markedMs: 0, stainStacks: 0, shield: 0,
      armor: false, elite: false, isBoss: false, doubleJumped: false, isPlayer: true,
    };
    this.showcaseActor.update(fake, 16.7, this.clockMs);
  }

  // ── ground layer ─────────────────────────────────────────────────────────

  private drawGroundLayer(sim: CombatSim): void {
    const g = this.groundFx;

    // pickup shadows + reach highlight on the item Attack would pick up
    const prompt = sim.pickupPrompt();
    for (const pk of sim.pickups) {
      g.fillStyle(COLORS.ink, 0.45);
      g.fillRect(this.snap2(pk.x) - 12, this.snap2(pk.y) - 2, 24, 6);
      if (pk.landed) {
        const pulse = Math.floor(this.clockMs / 220) % 2;
        g.fillStyle(prompt && prompt.id === pk.id ? (prompt.usable ? COLORS.yellow : COLORS.red) : COLORS.paper, prompt && prompt.id === pk.id ? 0.85 : 0.35);
        g.fillRect(this.snap2(pk.x) - 16, this.snap2(pk.y) - 46 - pulse * 2, 4, 4);
        g.fillRect(this.snap2(pk.x) + 12, this.snap2(pk.y) - 46 - pulse * 2, 4, 4);
      }
    }
    // Crit-ready window: pulsing gold diamond under Rin.
    if (sim.parryCritMs > 0) {
      const p = sim.player;
      const k = sim.parryCritMs / 600;
      const r = 28 + Math.round((1 - k) * 10);
      const cx = this.snap2(p.x); const cy = this.snap2(p.y + 2);
      g.fillStyle(COLORS.yellow, 0.25 + 0.35 * k);
      g.fillRect(cx - 6, cy - r, 12, 4); g.fillRect(cx - 6, cy + r, 12, 4);
    }
    for (const z of sim.zones) this.drawZone(g, z);
    for (const b of sim.blasts) this.drawBlastMarker(g, b);
    this.drawExitGate(g, sim);
    for (const e of sim.enemies) {
      if (e.dead) continue;
      if (e.state === 'attack' && e.attack && e.attack.t < e.attack.def.startup) {
        this.drawTelegraph(g, e, e.attack.id, e.attack.def.startup, e.attack.t);
      } else if (e.state === 'phase') {
        g.lineStyle(4, COLORS.magenta, 0.35);
        g.strokeRect(this.snap2(e.x) - 86, this.snap2(e.y) - 22, 172, 44);
      }
      // Spawn ink puddle while an enemy materialises.
      if (e.state === 'spawn') {
        const ex = this.snap2(e.x); const ey = this.snap2(e.y);
        const pulse = Math.floor(this.clockMs / 120) % 2;
        g.fillStyle(COLORS.ink, 0.62);
        g.fillRect(ex - 22, ey - 4, 44, 8);
        g.fillStyle(enemyInkColor(e.kind), 0.75);
        g.fillRect(ex - 14 - pulse * 4, ey - 2, 28 + pulse * 8, 4);
      }
      // Phase-2 Curator aura: pulsing magenta braces under the boss so the phase change reads in Canvas too.
      if (e.isBoss && e.ai.boss?.phase === 2 && e.state !== 'phase') {
        const ex = this.snap2(e.x); const ey = this.snap2(e.y);
        const beat = Math.floor(this.clockMs / 180) % 2;
        const r = 62 + beat * 4;
        g.fillStyle(COLORS.magenta, 0.55 + 0.25 * beat);
        g.fillRect(ex - r, ey - 6, 16, 4); g.fillRect(ex + r - 16, ey - 6, 16, 4);
        g.fillRect(ex - r, ey + 2, 16, 4); g.fillRect(ex + r - 16, ey + 2, 16, 4);
        g.fillStyle(COLORS.yellow, 0.5);
        g.fillRect(ex - 10, ey - 10 - beat * 2, 20, 4);
      }
    }
  }

  /** Right-hand LF2-style exit gate: shut during the fight, lit and open once the room is cleared. */
  private drawExitGate(g: Phaser.GameObjects.Graphics, sim: CombatSim): void {
    const open = sim.exitOpen;
    const ready = open && sim.exitOpenMs >= EXIT_OPEN_DELAY_MS;
    const gx = ARENA_MAX_X + 10; // 1228
    const gy = 404; const gh = 282; const gw = 44;
    const pulse = Math.floor(this.clockMs / 220) % 2;
    const frame = ready ? COLORS.yellow : open ? COLORS.cyan : COLORS.slate;
    // threshold lane across the right floor + forward chevrons
    g.fillStyle(ready ? COLORS.yellow : COLORS.ink, ready ? 0.12 + 0.06 * pulse : 0.28);
    g.fillRect(EXIT_TRIGGER_X - 8, FLOOR_MIN_Y, 24, FLOOR_MAX_Y - FLOOR_MIN_Y + 24);
    if (open) {
      g.fillStyle(ready ? COLORS.yellow : COLORS.cyan, ready ? 0.55 + 0.3 * pulse : 0.35);
      for (let i = 0; i < 3; i++) {
        const cx = 1122 + i * 30 + (ready ? pulse * 2 : 0);
        const cy = 678;
        g.fillRect(cx, cy, 10, 4); g.fillRect(cx + 6, cy + 4, 10, 4); g.fillRect(cx, cy + 8, 10, 4);
      }
    }
    // door frame
    g.fillStyle(COLORS.ink, 0.96);
    g.fillRect(gx, gy, gw, gh);
    g.fillStyle(frame, 1);
    g.fillRect(gx, gy, gw, 4); g.fillRect(gx, gy + gh - 4, gw, 4);
    g.fillRect(gx, gy, 4, gh); g.fillRect(gx + gw - 4, gy, 4, gh);
    if (!open) {
      // locked shutter slats
      g.fillStyle(COLORS.slate, 0.95);
      for (let yy = gy + 10; yy < gy + gh - 8; yy += 14) g.fillRect(gx + 6, yy, gw - 12, 7);
      g.fillStyle(COLORS.red, 0.9);
      g.fillRect(gx + gw / 2 - 5, gy + gh / 2 - 8, 10, 12);
      g.fillStyle(COLORS.ink, 1);
      g.fillRect(gx + gw / 2 - 2, gy + gh / 2 - 3, 4, 6);
    } else {
      // open doorway: dark interior with rising scan bars
      g.fillStyle(ready ? COLORS.yellow : COLORS.cyan, ready ? 0.14 + 0.08 * pulse : 0.1);
      g.fillRect(gx + 6, gy + 8, gw - 12, gh - 14);
      const barY = gy + gh - 12 - ((Math.floor(this.clockMs / 12) % (gh - 30)));
      g.fillStyle(frame, 0.5);
      g.fillRect(gx + 8, barY, gw - 16, 4);
      g.fillStyle(frame, 0.75);
      for (let yy = gy + 14; yy < gy + gh - 14; yy += 34) {
        g.fillRect(gx + 10, yy, 4, 12); g.fillRect(gx + gw - 14, yy + 8, 4, 12);
      }
    }
    // header lamp
    g.fillStyle(frame, 1);
    g.fillRect(gx + 4, gy - 12, gw - 8, 8);
  }

  private drawZone(g: Phaser.GameObjects.Graphics, z: PaintZone): void {
    const a = Math.min(1, z.msLeft / 350);
    const rx = this.snap2(z.radius); const ry = this.snap2(z.radius * 0.4);
    g.fillStyle(COLORS.magenta, 0.09 * a);
    g.fillRect(z.x - rx, z.y - ry, rx * 2, ry * 2);
    g.lineStyle(4, COLORS.cyan, 0.4 * a);
    g.strokeRect(z.x - rx, z.y - ry, rx * 2, ry * 2);
  }

  private drawBlastMarker(g: Phaser.GameObjects.Graphics, b: TimedBlast): void {
    const isPlayer = b.source === 'player';
    const col = isPlayer ? (b.kind === 'bomb' ? COLORS.yellow : COLORS.cyan) : b.kind === 'glob' ? COLORS.green : COLORS.magenta;
    const progress = Math.min(1, b.elapsedMs / b.delayMs);
    const rx = this.snap2(b.radius); const ry = this.snap2(b.radius * 0.42);
    g.fillStyle(col, isPlayer ? 0.07 : 0.07 + 0.08 * progress);
    g.fillRect(b.x - rx, b.y - ry, rx * 2, ry * 2);
    g.lineStyle(4, col, isPlayer ? 0.5 : 0.55 + 0.25 * progress);
    g.strokeRect(b.x - rx, b.y - ry, rx * 2, ry * 2);
    if (!isPlayer) {
      const inner = 1 - progress * 0.94;
      g.lineStyle(2, COLORS.paper, 0.22 + 0.28 * progress);
      g.strokeRect(b.x - Math.round(rx * inner), b.y - Math.round(ry * inner), Math.round(rx * 2 * inner), Math.round(ry * 2 * inner));
    } else {
      const k = 0.35 + 0.55 * progress;
      g.fillStyle(col, 0.14 * progress);
      g.fillRect(b.x - Math.round(rx * k), b.y - Math.round(ry * k), Math.round(rx * 2 * k), Math.round(ry * 2 * k));
    }
  }

  private drawTelegraph(g: Phaser.GameObjects.Graphics, e: Fighter, moveId: string, startup: number, t: number): void {
    const k = Math.min(1, t / startup);
    const def = COMBAT_MOVES[moveId];
    if (!def) return;
    const alpha = 0.09 + 0.10 * k;
    const dir = e.facing;
    const drawRectWarn = (cx: number, cy: number, w: number, h: number, col: number): void => {
      const x = this.snap2(cx - w / 2); const y = this.snap2(cy - h / 2);
      g.fillStyle(col, alpha);
      g.fillRect(x, y, w, h);
      g.fillStyle(col, 0.12 + 0.16 * k);
      g.fillRect(x, y, Math.round(w * k / 2) * 2, h);
      g.lineStyle(4, col, 0.6 + 0.3 * k);
      g.strokeRect(x, y, w, h);
    };
    switch (moveId) {
      case 'dull_swing':
      case 'gilded_slam':
        drawRectWarn(e.x + dir * def.offset, e.y, def.width, 44, COLORS.red);
        break;
      case 'rusher_dash':
      case 'neon_dash': {
        const len = (def.moveSpeed ?? 600) * (def.active / 1000) + 40;
        drawRectWarn(e.x + dir * (20 + len / 2), e.y, len, 52, COLORS.magenta);
        break;
      }
      case 'boss_slam': {
        const cx = e.x + dir * def.offset;
        drawRectWarn(cx, (FLOOR_MIN_Y + FLOOR_MAX_Y) / 2 + 8, def.width, FLOOR_MAX_Y - FLOOR_MIN_Y + 64, COLORS.magenta);
        break;
      }
      case 'boss_sweep':
        drawRectWarn(e.x + dir * def.offset, e.y, def.width, def.depth + 16, COLORS.orange);
        break;
      case 'boss_charge': {
        const len = (def.moveSpeed ?? 800) * (def.active / 1000);
        const x0 = e.x + dir * 30; let x1 = x0 + dir * len;
        x1 = Math.max(40, Math.min(1240, x1));
        drawRectWarn((x0 + x1) / 2, e.y, Math.abs(x1 - x0), 64, COLORS.magenta);
        break;
      }
      default: break;
    }
  }

  // ── overlay layer (bars, status, projectiles) ────────────────────────────

  private drawActorsOverlay(sim: CombatSim): void {
    const g = this.airFx;
    for (const e of sim.enemies) {
      if (e.dead || e.state === 'spawn') continue;
      const height = PIXEL_HEIGHT[e.kind];
      const topY = this.snap2(e.y - e.z - height - 12);
      const w = e.elite || e.isBoss ? 54 : 32;
      if (!e.isBoss && (e.hp < e.maxHp || e.poiseMax > 0 || e.elite)) {
        const x = this.snap2(e.x - w / 2);
        g.fillStyle(COLORS.ink, 0.9);
        g.fillRect(x - 2, topY - 2, w + 4, e.poiseMax > 0 ? 13 : 8);
        g.fillStyle(e.elite ? COLORS.yellow : COLORS.magenta, 1);
        g.fillRect(x, topY, Math.max(0, Math.round((w * Math.max(0, e.hp / e.maxHp)) / 2) * 2), 4);
        if (e.poiseMax > 0) {
          // Poise bar: cyan while breakable, pulsing paper while fortified, red flash when broken (empty).
          const fortified = e.poiseFortifyMs > 0;
          const ratio = fortified ? 1 : Math.max(0, Math.min(1, e.poise / e.poiseMax));
          g.fillStyle(COLORS.ink, 0.95);
          g.fillRect(x, topY + 5, w, 4);
          const col = fortified ? (Math.floor(this.clockMs / 170) % 2 === 0 ? COLORS.paper : COLORS.slate) : COLORS.cyan;
          g.fillStyle(col, 1);
          g.fillRect(x, topY + 5, Math.max(0, Math.round((w * ratio) / 2) * 2), 4);
        }
      }
      if (e.markedMs > 0) {
        g.fillStyle(COLORS.magenta, 1);
        g.fillRect(e.x - 4, topY - 14, 8, 8);
        g.fillStyle(COLORS.paper, 1);
        g.fillRect(e.x - 2, topY - 12, 4, 4);
      }
      if (e.stainStacks > 0) {
        const n = Math.min(e.stainStacks, 5);
        for (let i = 0; i < n; i++) {
          g.fillStyle(COLORS.green, 0.9);
          g.fillRect(this.snap2(e.x - (n - 1) * 5 + i * 10) - 2, topY + 10, 4, 4);
        }
      }
      // wake-up indicator: a tiny pale-blue pip while wake grace is active in neutral
      if (e.invulnMs > 150 && e.state === 'idle') {
        g.fillStyle(0x9ce6ff, 0.9);
        g.fillRect(e.x - 2, topY - 12, 4, 4);
      }
    }
  }

  private drawProjectiles(sim: CombatSim): void {
    const g = this.airFx;
    for (const pr of sim.projectiles) {
      const sy = this.snap2(pr.y - 58);
      const px = this.snap2(pr.x);
      if (pr.kind === 'wave') {
        const dir = pr.vx >= 0 ? 1 : -1;
        // chunky pixel crescent made of three stacked bars + a faded tail
        g.fillStyle(COLORS.cyan, 0.28);
        g.fillRect(px - dir * 36, sy - 4, 16, 8);
        g.fillStyle(COLORS.cyan, 0.65);
        g.fillRect(px - dir * 22, sy - 10, 14, 20);
        g.fillStyle(COLORS.cyan, 1);
        g.fillRect(px - 4, sy - 16, 12, 32);
        g.fillRect(px + dir * 8, sy - 10, 8, 20);
        g.fillStyle(COLORS.paper, 1);
        g.fillRect(px - dir * 2, sy - 10, 6, 20);
      } else {
        // bolt
        g.fillStyle(COLORS.green, 0.3);
        g.fillRect(px - 12, sy - 4, 10, 8);
        g.fillStyle(COLORS.green, 1);
        g.fillRect(px - 4, sy - 6, 8, 12);
        g.fillStyle(COLORS.paper, 1);
        g.fillRect(px - 2, sy - 2, 4, 4);
      }
    }
  }

  private drawFallingBlasts(sim: CombatSim): void {
    const g = this.airFx;
    for (const b of sim.blasts) {
      const remaining = b.delayMs - b.elapsedMs;
      if (b.kind === 'bomb' && b.fromX !== undefined && b.fromY !== undefined && b.travelMs && remaining >= 0) {
        if (remaining > 0 && remaining <= b.travelMs) {
          const p = 1 - remaining / b.travelMs;
          const sx = this.snap2(b.fromX + (b.x - b.fromX) * p);
          const sy = this.snap2((b.fromY) + ((b.y - 34) - b.fromY) * p - Math.sin(Math.PI * p) * 92);
          // 4-frame spin of a chunky round bomb
          g.fillStyle(COLORS.ink, 0.9);
          g.fillRect(sx - 12, sy - 12, 24, 24);
          g.fillStyle(COLORS.yellow, 1);
          g.fillRect(sx - 8, sy - 10, 8, 6);
          g.fillStyle(COLORS.magenta, 1);
          g.fillRect(sx - 8, sy - 8, 16, 16);
          g.fillStyle(COLORS.paper, 1);
          g.fillRect(sx - 6, sy - 6, 6, 6);
          g.fillStyle(COLORS.yellow, 1);
          g.fillRect(sx + 2, sy - 14, 6, 6);
          if (Math.floor(this.clockMs / 70) % 2 === 0) {
            g.fillRect(sx + 8, sy - 18, 4, 4);
            g.fillRect(sx + 12, sy - 14, 4, 4);
          }
        }
      } else if (b.kind === 'glob' && b.fromX !== undefined && b.fromY !== undefined && b.travelMs && remaining <= b.travelMs) {
        const p = 1 - remaining / b.travelMs;
        const sx = this.snap2(b.fromX + (b.x - b.fromX) * p);
        const sy = this.snap2((b.fromY - 30) + ((b.y - 44) - (b.fromY - 30)) * p - Math.sin(Math.PI * p) * 96);
        g.fillStyle(COLORS.ink, 1);
        g.fillRect(sx - 12, sy - 10, 24, 20);
        g.fillStyle(COLORS.green, 1);
        g.fillRect(sx - 8, sy - 8, 16, 16);
        g.fillStyle(COLORS.paper, 1);
        g.fillRect(sx - 4, sy - 4, 6, 6);
      } else if (b.kind === 'rain' && remaining <= 420) {
        const p = 1 - remaining / 420;
        const sy = this.snap2(-30 + (b.y - 14 + 30) * p);
        g.fillStyle(COLORS.magenta, 0.35);
        g.fillRect(b.x - 4, sy - 22, 8, 22);
        g.fillStyle(COLORS.magenta, 1);
        g.fillRect(b.x - 8, sy - 4, 16, 16);
        g.fillStyle(COLORS.paper, 1);
        g.fillRect(b.x - 4, sy - 2, 6, 6);
      }
    }
  }

  // ── transient FX & floaters ──────────────────────────────────────────────

  private updateAndDrawTransient(dt: number): void {
    let w = 0;
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i]!;
      s.life -= dt;
      if (s.life <= 0) continue;
      s.x += s.vx * (dt / 1000);
      s.y += s.vy * (dt / 1000);
      s.vy += s.gravity * (dt / 1000);
      s.vx *= Math.pow(0.15, dt / 1000);
      this.sparks[w++] = s;
    }
    this.sparks.length = w;

    w = 0;
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i]!;
      r.life -= dt;
      if (r.life > 0) this.rings[w++] = r;
    }
    this.rings.length = w;

    w = 0;
    for (let i = 0; i < this.slashes.length; i++) {
      const s = this.slashes[i]!;
      s.life -= dt;
      if (s.life > 0) this.slashes[w++] = s;
    }
    this.slashes.length = w;

    w = 0;
    for (let i = 0; i < this.flashes.length; i++) {
      const f = this.flashes[i]!;
      f.life -= dt;
      if (f.life > 0) this.flashes[w++] = f;
    }
    this.flashes.length = w;
  }

  private drawTransientFx(): void {
    const g = this.airFx;

    // blocky slash arcs made of square pixels
    for (const s of this.slashes) {
      const k = 1 - s.life / s.maxLife;
      const alpha = 1 - k;
      const r = s.radius * (0.86 + 0.2 * k);
      const steps = 8;
      for (let i = 0; i < steps; i++) {
        const tt = i / (steps - 1);
        const ang = s.dir > 0 ? -(s.start + (s.end - s.start) * tt) : Math.PI + s.start + (s.end - s.start) * tt;
        const px = this.snap2(s.x + Math.cos(ang) * r);
        const py = this.snap2(s.y - Math.sin(ang) * r * 0.9);
        const size = (i === steps - 1 || i === steps - 2) ? 8 : (i < 2 ? 4 : 6);
        g.fillStyle(s.color, alpha);
        g.fillRect(px - size / 2, py - size / 2, size, size);
        if (i === steps - 1) {
          g.fillStyle(COLORS.paper, alpha);
          g.fillRect(px - 2, py - 2, 4, 4);
        }
      }
    }

    // chunky dotted rings (flat ellipses of square pixels)
    for (const r of this.rings) {
      const k = 1 - r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - k, 2.2);
      const rad = r.radius + (r.maxRadius - r.radius) * ease;
      const alpha = Math.pow(1 - k, 0.8);
      const count = rad > 90 ? 20 : 14;
      const block = rad > 110 ? 8 : 6;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + k * 0.5;
        const px = this.snap2(r.x + Math.cos(ang) * rad);
        const py = this.snap2(r.y + Math.sin(ang) * rad * r.aspect);
        g.fillStyle(r.color, alpha);
        g.fillRect(px - block / 2, py - block / 2, block, block);
      }
    }

    // square sparks
    for (const s of this.sparks) {
      const a = Math.min(1, s.life / (s.maxLife * 0.7));
      const sz = Math.round(s.size / 2) * 2;
      g.fillStyle(s.color, a);
      if (s.streak) {
        const nx = s.x - s.vx * 0.022; const ny = s.y - s.vy * 0.022;
        g.fillRect(this.snap2(nx), this.snap2(ny), sz, sz);
        g.fillRect(this.snap2(s.x), this.snap2(s.y), Math.max(2, sz - 2), Math.max(2, sz - 2));
      } else {
        g.fillRect(this.snap2(s.x), this.snap2(s.y), sz, sz);
      }
    }

    for (const f of this.flashes) {
      const a = f.alpha * Math.pow(f.life / f.maxLife, 1.6);
      g.fillStyle(f.color, a);
      g.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  private updateFloaters(dt: number): void {
    let write = 0;
    for (let i = 0; i < this.floaters.length; i++) {
      const f = this.floaters[i]!;
      f.life -= dt;
      if (f.life <= 0) {
        if (f.obj) {
          f.obj.setVisible(false);
          this.floaterUsed.delete(f.obj);
        }
        continue;
      }
      f.y += f.vy * (dt / 1000);
      f.vy *= Math.pow(0.22, dt / 1000);
      if (!f.obj) {
        const free = this.floaterPool.find((t) => !this.floaterUsed.has(t));
        if (!free) {
          this.floaters[write++] = f;
          continue;
        }
        f.obj = free;
        this.floaterUsed.add(free);
        free.setText(f.text);
        free.setColor(f.color);
        free.setFontSize(f.size);
        free.setStroke('#080c17', 3);
        free.setVisible(true);
      }
      const k = f.life / f.maxLife;
      const pop = f.life > f.maxLife - 70 ? 1.12 - 0.12 * ((f.maxLife - f.life) / 70) : 1;
      f.obj.setPosition(this.snap2(f.x), this.snap2(f.y));
      f.obj.setAlpha(Math.min(1, k * 2.6));
      f.obj.setScale(pop);
      this.floaters[write++] = f;
    }
    this.floaters.length = write;
  }

  debugCounts(): { actors: number; sparks: number; rings: number; floaters: number } {
    return { actors: this.actors.size, sparks: this.sparks.length, rings: this.rings.length, floaters: this.floaters.length };
  }
}

export { COLORS as SCENE_COLORS };
