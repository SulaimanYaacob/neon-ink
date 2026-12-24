/**
 * Phaser 4 battle scene — pixel-art edition.
 * Draws pre-baked 2× nearest-neighbour fighter frames, hand-built pixel backdrops,
 * flat-colour pixel FX and chunky damage numbers. All positions snap to 2 px.
 */
import Phaser from 'phaser';
import type { AttackClass, CombatSim, EntityKind, Fighter, MoveDef, SimEvent, TimedBlast, PaintZone } from './combat';
import {
  COMBAT_MOVES, WARDEN_NAMES, ROLL_MS, PICKUP_MS, GUARD_BREAK_MS, GUARD_STAGGER_MAX, CRIT_RADIUS, EXIT_TRIGGER_X, EXIT_OPEN_DELAY_MS,
} from './combat';
import type { WardenKind } from './map';
import { FLOOR_MAX_Y, FLOOR_MIN_Y, VIEW_W, VIEW_H, ARENA_MAX_X, ARENA_MIN_X } from './data';
import { bgKey, ensureBackground, type District } from './backgrounds';
import {
  animsForVariant, baseKindOf, enemyVariantOf, ensurePixelArt, headTextureKey, pixelTextureKey,
  PIXEL_ANIM_FRAMES, PIXEL_HEIGHT, PIXEL_ORIGIN_Y,
  type BaseKind, type PixelAnim, type SpriteVariant,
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
  /** Warden champion flag ('iron' | 'sparks'); null for regular enemies. */
  warden: WardenKind | null;
  /** Endless Ascendant Curator flag. */
  ascendant: boolean;
  poise?: number;
  poiseMax?: number;
  poiseFortifyMs?: number;
  parryMs?: number;
  /** Staging pins for Rin's guard stance: ms since entering guard / remaining recoil ms. */
  guardSinceMs?: number;
  guardHitMs?: number;
  attackClass: AttackClass | null;
  entrySide: 'left' | 'right' | null;
  entryWarnMs: number;
  entryWarnTotalMs: number;
  entryEntering: boolean;
  deathDurationMs: number;
  deathDir: 1 | -1;
}

export type LineupState =
  | 'idle' | 'move' | 'run' | 'attack' | 'burst' | 'jump' | 'guard' | 'guardRaise' | 'guardHit' | 'roll' | 'pickup' | 'parry' | 'crit'
  | 'guardBroken' | 'broken' | 'death' | 'hurt' | 'down' | 'getup'
  | 'canCrusher' | 'slideSweep' | 'geyser' | 'faultLine' | 'neonCross' | 'verdict' | 'gallerySweep'
  | 'colorRain' | 'bossCharge' | 'phase' | 'throw'
  | 'ram' | 'rip' | 'whip' | 'stomp' | 'crescent' | 'backhand' | 'wardenToll' | 'sparkFlurry';

export interface LineupOptions {
  state?: LineupState;
  backdrop?: 'ink' | 'paper' | 'mask';
  only?: EntityKind[];
  /** Explicit sprite variants (Wardens, Ascendant, style alts) instead of the default 7-kind LINEUP_ORDER. */
  variants?: SpriteVariant[];
  scale?: number;
  facing?: 1 | -1;
}

const LINEUP_ORDER: EntityKind[] = ['rin', 'dull', 'rusher', 'spitter', 'gilded', 'neon_rusher', 'curator'];
const LINEUP_ATTACK: Record<EntityKind, string> = {
  rin: 'finisher',
  dull: 'dull_swing',
  rusher: 'rusher_dash',
  spitter: 'spitter_throw',
  gilded: 'gilded_slam',
  neon_rusher: 'neon_dash',
  curator: 'boss_sweep',
};

/** Line-up states that pin a specific move id for every fighter (variants without the anim fall back to idle). */
const LINEUP_STATE_MOVE: Partial<Record<LineupState, string>> = {
  burst: 'burst',
  crit: 'crit_sweep',
  canCrusher: 'can_crusher',
  slideSweep: 'slide_sweep',
  geyser: 'sticky_geyser',
  faultLine: 'fault_line',
  neonCross: 'neon_cross',
  verdict: 'verdict',
  gallerySweep: 'gallery_sweep',
  colorRain: 'color_rain',
  bossCharge: 'boss_charge',
  throw: 'spitter_throw',
  ram: 'dull_ram',
  rip: 'rusher_rip',
  whip: 'spitter_whip',
  stomp: 'gilded_stomp',
  crescent: 'neon_crescent',
  backhand: 'boss_backhand',
  wardenToll: 'warden_toll',
  sparkFlurry: 'spark_flurry',
};

/** Rin guard-stance timing: raise transition, block recoil and the frame-0 → frame-1 split of guardHit. */
const GUARD_RAISE_MS = 140;
const GUARD_RECOIL_MS = 160;
const GUARD_RECOIL_F0_MS = 80;

/** Representative strike frame: late in the active window so the move's hit pose is on screen. */
function lineupAttackT(moveId: string): number {
  const def = COMBAT_MOVES[moveId];
  if (!def) return 0;
  return def.startup + def.active * 0.85;
}

function lineupDeathMs(kind: EntityKind): number {
  if (kind === 'curator') return 1800;
  if (kind === 'gilded' || kind === 'neon_rusher') return 1100;
  return 800;
}

const COLORS = {
  ink: 0x080c17, midnight: 0x0b1120, magenta: 0xe58fa8, cyan: 0x79d8f0, yellow: 0xf2d79a,
  paper: 0xf1ece2, green: 0xa8dcc4, violet: 0xb3bfe6, orange: 0xf0b784, red: 0xe88a96, white: 0xffffff, slate: 0x3b4460,
  // Attack-class palette: purple = Roll-Breaker, red = Guard-Breaker, yellow = Jump-Only.
  classViolet: 0xb06cff, classVioletLight: 0xeb9cb5, classRed: 0xff5468, classGold: 0xf2d79a, classGoldLight: 0xfff3c8,
  amber: 0xffc24d,
  // Ember Ward / Cinder Pact palette: ember-orange core, hot gold, deep ember for rims/tints.
  ember: 0xf0a35e, emberGold: 0xffb35c, emberHot: 0xffe7b0, emberDeep: 0xc9613a, emberRose: 0xeb9cb5, roseDeep: 0x9c5674,
};

/** Shared colour + text treatment per enemy attack class. */
const CLASS_STYLE: Record<AttackClass, { main: number; light: number; hex: string; lightHex: string }> = {
  normal: { main: COLORS.orange, light: COLORS.paper, hex: '#f0b784', lightHex: '#f1ece2' },
  purple: { main: COLORS.classViolet, light: COLORS.classVioletLight, hex: '#b06cff', lightHex: '#eb9cb5' },
  red: { main: COLORS.classRed, light: COLORS.classGold, hex: '#ff5468', lightHex: '#f2d79a' },
  yellow: { main: COLORS.classGold, light: COLORS.classGoldLight, hex: '#f2d79a', lightHex: '#fff3c8' },
};

export const BACKDROP_COLORS = {
  ink: '#0b1220', paper: '#f1ece2', mask: '#ff00ff',
};

// ── chunky pixel drawing helpers ───────────────────────────────────────────

function snap2(v: number): number {
  return Math.round(v / 2) * 2;
}

/** Filled pixel diamond (2r px tall, 2r px wide at its middle) built from 2 px strips. */
function fillDiamond(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number, color: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  const x = snap2(cx); const y = snap2(cy);
  for (let j = 0; j < r; j++) {
    const d = Math.abs(j - (r - 1) / 2);
    const half = Math.max(1, Math.round(r - d * 2));
    g.fillRect(x - half, y - r + j * 2, half * 2, 2);
  }
}

/** Filled pixel triangle pointing up (2r px tall, ~2r px wide at the base). */
function fillTriangleUp(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number, color: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  const x = snap2(cx); const y = snap2(cy);
  for (let j = 0; j < r; j++) {
    const w = Math.max(2, Math.round(((j + 1) / r) * r * 1.8 / 2) * 2);
    g.fillRect(x - w / 2, y - r + j * 2, w, 2);
  }
}

/** Filled square with 4 px die-cut corner notches. */
function fillNotchedSquare(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number, color: number, alpha = 1): void {
  const x = snap2(cx); const y = snap2(cy);
  g.fillStyle(color, alpha);
  g.fillRect(x - r, y - r + 4, r * 2, r * 2 - 8);
  g.fillRect(x - r + 4, y - r, r * 2 - 8, r * 2);
}

/** Tiny block glyphs: '!' guard-breaker, 'x' roll-breaker, '^' jump-only, 'o' normal. */
function fillGlyph(g: Phaser.GameObjects.Graphics, glyph: 'x' | '!' | '^' | 'o', cx: number, cy: number, color: number, alpha = 1, scale = 1): void {
  const x = snap2(cx); const y = snap2(cy);
  const u = 4 * scale;
  const b = (dx: number, dy: number, w = 4, h = 4): void => {
    g.fillRect(x + dx * scale - (w * scale) / 2, y + dy * scale - (h * scale) / 2, w * scale, h * scale);
  };
  g.fillStyle(color, alpha);
  if (glyph === '!') {
    g.fillRect(x - u / 2, y - 9 * scale, u, 11 * scale);
    g.fillRect(x - u / 2, y + 5 * scale, u, u);
  } else if (glyph === 'x') {
    for (const [dx, dy] of [[-6, -6], [-2, -2], [2, 2], [6, 6], [-6, 6], [-2, 2], [2, -2], [6, -6]]) b(dx, dy);
  } else if (glyph === '^') {
    b(0, -6); b(-4, -2); b(4, -2); b(-8, 2); b(8, 2); b(-8, 6); b(8, 6);
  } else {
    b(0, 0); b(-4, 0); b(4, 0); b(0, -4); b(0, 4);
  }
}

/** Chunky crescent slash made of square pixels: a `)` (dir=+1) or `(` (dir=-1) bow, optionally split by caller into layers. */
function strokeCrescentBlocks(
  g: Phaser.GameObjects.Graphics, cx: number, cy: number, dir: 1 | -1,
  halfH: number, bow: number, span: number, size: number, color: number, alpha: number,
): void {
  if (halfH < 2 || bow < 1 || alpha <= 0) return;
  const x = snap2(cx); const y = snap2(cy);
  const n = Math.max(5, Math.round((halfH * 2) / 7));
  g.fillStyle(color, alpha);
  for (let i = 0; i <= n; i++) {
    const t = (-1 + (2 * i) / n) * span;
    const k = Math.max(0, 1 - t * t);
    const px = snap2(x + dir * bow * k);
    const py = snap2(y + t * halfH);
    const sz = Math.max(2, Math.round((size * (0.5 + 0.5 * k)) / 2) * 2);
    g.fillRect(px - sz / 2, py - sz / 2, sz, sz);
  }
}

/** Block chevron whose tip points along `dir`; unit = block size (bbox 3u × 5u). */
function strokeChevronBlocks(g: Phaser.GameObjects.Graphics, cx: number, cy: number, dir: 1 | -1, unit: number, color: number, alpha: number): void {
  const x = snap2(cx); const y = snap2(cy);
  const pts: Array<[number, number]> = [[0, -2], [1, -1], [2, 0], [1, 1], [0, 2]];
  g.fillStyle(color, alpha);
  for (const [k, j] of pts) g.fillRect(x + dir * k * unit - unit / 2, y + j * unit - unit / 2, unit, unit);
}

/** Dashed pixel ring around an ellipse (ground markers, guard ring, shells). */
function strokeEllipseBlocks(
  g: Phaser.GameObjects.Graphics, cx: number, cy: number, rx: number, ry: number,
  count: number, size: number, color: number, alpha: number, phase = 0, skipEvery = 0,
): void {
  g.fillStyle(color, alpha);
  for (let i = 0; i < count; i++) {
    if (skipEvery > 0 && i % skipEvery === 0) continue;
    const ang = (Math.PI * 2 * i) / count + phase;
    const px = snap2(cx + Math.cos(ang) * rx);
    const py = snap2(cy + Math.sin(ang) * ry);
    g.fillRect(px - size / 2, py - size / 2, size, size);
  }
}

/** Diagonal X made of chunky blocks, used for the neon cross marker/blast. */
function strokeXBlocks(g: Phaser.GameObjects.Graphics, cx: number, cy: number, hw: number, hh: number, color: number, alpha: number, size = 4, stepX = 10): void {
  const x = snap2(cx); const y = snap2(cy);
  const n = Math.max(2, Math.floor((hw * 2) / stepX));
  g.fillStyle(color, alpha);
  for (let i = 0; i <= n; i++) {
    const t = -1 + (2 * i) / n;
    const px = snap2(x + t * hw);
    const py1 = snap2(y + t * hh);
    const py2 = snap2(y - t * hh);
    g.fillRect(px - size / 2, py1 - size / 2, size, size);
    g.fillRect(px - size / 2, py2 - size / 2, size, size);
  }
}

/** Dotted straight line (targeting links, traces). */
function strokeDottedLink(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number, color: number, alpha: number, dots = 5, size = 4): void {
  g.fillStyle(color, alpha);
  for (let i = 1; i <= dots; i++) {
    const t = i / (dots + 1);
    const px = snap2(x0 + (x1 - x0) * t);
    const py = snap2(y0 + (y1 - y0) * t);
    g.fillRect(px - size / 2, py - size / 2, size, size);
  }
}

const SHARD_ROWS = [2, 4, 6, 6, 6, 6, 4, 2];
/** Standing poise crystal (ink-backed). size 1 ≈ 16 px tall. */
function fillShard(g: Phaser.GameObjects.Graphics, cx: number, cy: number, size: number, color: number, alpha: number, inkBacking = true): void {
  const x = snap2(cx); const y = snap2(cy);
  const rows = SHARD_ROWS.map((w) => Math.max(2, Math.round((w * size) / 2) * 2));
  if (inkBacking) {
    g.fillStyle(COLORS.ink, 0.92 * alpha);
    rows.forEach((w, i) => g.fillRect(x - w / 2 - 2, y - rows.length + i * 2, w + 4, 2));
    g.fillRect(x - 4, y - rows.length - 2, 8, 2);
    g.fillRect(x - 4, y + rows.length, 8, 2);
  }
  g.fillStyle(color, alpha);
  rows.forEach((w, i) => g.fillRect(x - w / 2, y - rows.length + i * 2, w, 2));
  g.fillStyle(COLORS.paper, 0.5 * alpha);
  g.fillRect(x - 2, y - rows.length + 4, 2, 6);
}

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
    case 'ember': return COLORS.ember;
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

/** Sprite variant for a combat enemy, honouring Warden / Ascendant flags. */
function enemyVariantFor(e: { kind: EntityKind; warden?: WardenKind | null; ascendant?: boolean }): SpriteVariant {
  return enemyVariantOf(e.kind as BaseKind, e.warden ?? null, !!e.ascendant);
}

/** Stage accent colour for a combat enemy (Wardens and Ascendant override their base kind's ink colour). */
function enemyAccentColor(e: { kind: EntityKind; warden?: WardenKind | null; ascendant?: boolean }): number {
  if (e.warden === 'iron') return COLORS.classGold;
  if (e.warden === 'sparks') return COLORS.cyan;
  if (e.ascendant) return COLORS.classGold;
  return enemyInkColor(e.kind);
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
    deathDurationMs: f.deathDurationMs, deathDir: f.deathDir,
    invulnMs: f.invulnMs, markedMs: f.markedMs, stainStacks: f.stainStacks, shield: f.shield,
    armor: f.armor, elite: f.elite, isBoss: f.isBoss, doubleJumped: f.doubleJumped, isPlayer,
    warden: isPlayer ? null : f.warden, ascendant: isPlayer ? false : f.ascendant,
    poise: f.poise, poiseMax: f.poiseMax, poiseFortifyMs: f.poiseFortifyMs,
    attackClass: f.attack ? (f.attack.attackClass ?? f.attack.def.attackClass ?? 'normal') : null,
    entrySide: f.entry?.side ?? null,
    entryWarnMs: f.entry?.warnMs ?? 0,
    entryWarnTotalMs: f.entry?.warnTotalMs ?? 0,
    entryEntering: !!f.entry?.entering,
  };
}

/** Blank view entity for showcase / rig line-up staging (overrides fill in the staged fields). */
function blankView(over: Partial<ViewEntity> = {}): ViewEntity {
  return {
    id: 1, kind: 'rin', x: 640, y: 600, z: 0, vz: 0, facing: 1, scale: 1, radius: 24,
    hp: 100, maxHp: 100, state: 'idle', stateMs: 0, attackId: null, attackT: 0, moving: false,
    flashMs: 0, dead: false, deathMs: 0, deathDurationMs: 0, deathDir: 1, invulnMs: 0,
    markedMs: 0, stainStacks: 0, shield: 0, armor: false, elite: false, isBoss: false,
    doubleJumped: false, isPlayer: false, warden: null, ascendant: false, poise: 0, poiseMax: 0, poiseFortifyMs: 0,
    attackClass: null, entrySide: null, entryWarnMs: 0, entryWarnTotalMs: 0, entryEntering: false,
    ...over,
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
    case 'paint_slam': return 'slam';
    case 'item_throw': return 'itemThrow';
    case 'crit_sweep': return 'crit';
    case 'dull_swing': case 'gilded_slam': case 'boss_sweep': return 'swing';
    case 'can_crusher': return 'canCrusher';
    case 'slide_sweep': return 'slideSweep';
    case 'spitter_throw': return 'throw';
    case 'sticky_geyser': return 'geyser';
    case 'fault_line': return 'faultLine';
    case 'neon_cross': return 'neonCross';
    case 'boss_charge': return 'bossCharge';
    case 'verdict': return 'verdict';
    case 'gallery_sweep': return 'gallerySweep';
    case 'color_rain': return 'colorRain';
    // Second basics & Warden signatures (4–5 frame moves; attackFrame spreads them over the full timeline).
    case 'dull_ram': return 'ram';
    case 'rusher_rip': return 'rip';
    case 'spitter_whip': return 'whip';
    case 'gilded_stomp': return 'stomp';
    case 'neon_crescent': return 'crescent';
    case 'boss_backhand': return 'backhand';
    case 'warden_toll': return 'wardenToll';
    case 'spark_flurry': return 'sparkFlurry';
    default: return 'jab';
  }
}

interface FramePick { anim: PixelAnim; frame: number; rim: boolean; }

/** Guard-stance timers tracked per ActorView (scene clock): when guard was entered + remaining block recoil. */
interface GuardPose { enteredAt: number | null; hitMs: number; }

/** Frame inside the 6-frame `death` anim from the tiered death timer. */
function deathFrame(e: ViewEntity): number {
  const dur = e.deathDurationMs > 0 ? e.deathDurationMs : 800;
  const k = Math.max(0, Math.min(1, e.deathMs / dur));
  if (k < 0.17) return 0; // hit snap
  if (k < 0.34) return 1; // stagger back
  if (k < 0.50) return 2; // bounce
  if (k < 0.74) return 3; // settle
  return k < 0.87 ? 4 : 5; // hold before dissolve finishes
}

/** Fraction of the death sequence elapsed (0..1). */
function deathProgress(e: ViewEntity): number {
  const dur = e.deathDurationMs > 0 ? e.deathDurationMs : 800;
  return Math.max(0, Math.min(1, e.deathMs / dur));
}

function pickFrame(e: ViewEntity, timeMs: number, flipMs: number, _variant: SpriteVariant, guard: GuardPose = { enteredAt: null, hitMs: 0 }): FramePick {
  // Positive phase offset so showcase/lineup actors with negative ids never index a negative frame.
  const off = Math.abs(e.id * 173 + 97);
  switch (e.state) {
    case 'dead':
      return { anim: 'death', frame: deathFrame(e), rim: false };
    case 'spawn': {
      // Enemies in the off-screen side-lane run-in sprint toward their arena slot.
      const cycle = Math.floor((timeMs + off) / 78 + Math.abs(e.x) / 44) % 6;
      return { anim: 'run', frame: cycle, rim: false };
    }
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
    case 'attack':
      return { anim: attackAnim(e.attackId), frame: attackFrame(e), rim: false };
    case 'guard':
      // 1) Perfect Parry pose (set from the parry event / parryMs staging).
      if ((e.parryMs ?? 0) > 0) {
        return { anim: 'parry', frame: (e.parryMs ?? 0) > 110 ? 0 : 1, rim: false };
      }
      // 2) Blocked-chip recoil: guardHit frame 0 for the first ~80 ms, then frame 1 while recovering.
      if (guard.hitMs > 0) {
        return { anim: 'guardHit', frame: guard.hitMs > GUARD_RECOIL_F0_MS ? 0 : 1, rim: false };
      }
      // 3) Fresh guard: guardRaise (frame 0 → 1) for ~140 ms after entering guard from a non-guard state.
      if (guard.enteredAt !== null && timeMs - guard.enteredAt < GUARD_RAISE_MS) {
        return { anim: 'guardRaise', frame: timeMs - guard.enteredAt < GUARD_RAISE_MS * 0.5 ? 0 : 1, rim: false };
      }
      // 4) Held guard: slow 2-frame loop.
      return { anim: 'guard', frame: Math.floor(timeMs / 320) % 2, rim: false };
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
  const anim = attackAnim(id);
  const frames = PIXEL_ANIM_FRAMES[anim] ?? 3;
  if (!def) return Math.min(1, frames - 1);
  const t = e.attackT;
  if (frames <= 1) return 0;
  // Short 2–3 frame moves keep the readable startup / active / recovery mapping.
  if (frames === 2) return t < def.startup ? 0 : 1;
  if (frames === 3) {
    if (t < def.startup) return 0;
    if (t < def.startup + def.active) return 1;
    return 2;
  }
  // 4–6 frame moves (finisher, specials, crit, boss kit) spread all frames over startup + active + recovery.
  const total = Math.max(1, def.startup + def.active + def.recovery);
  const k = Math.max(0, Math.min(0.9999, t / total));
  return Math.max(0, Math.min(frames - 1, Math.floor(k * frames)));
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
  /** Accessibility high-contrast mode: brighter, slightly larger ground shadow. */
  contrast = false;
  private textureKey = '';
  private lastFlip = false;
  private flipMs = 0;
  private prevDoubleJump = false;
  private lastFlash = false;
  private scene: Phaser.Scene;
  private tintSupported: boolean;
  // Guard-stance tracking (Rin): time of entering guard + remaining block-recoil timer.
  private prevState: Fighter['state'] | null = null;
  private guardEnterAt: number | null = null;
  private guardHitMs = 0;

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

  /** Blocked-chip feedback: snap Rin's guard pose into the guardHit recoil for `ms` (frame 0 → frame 1). */
  triggerGuardRecoil(ms = GUARD_RECOIL_MS): void {
    this.guardHitMs = Math.max(this.guardHitMs, ms);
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

    // Guard stance timers: arm the raise on entering guard, clear on leaving, decay recoil every frame.
    if (e.state === 'guard' && this.prevState !== 'guard') {
      this.guardEnterAt = timeMs;
      this.guardHitMs = 0;
    } else if (e.state !== 'guard') {
      this.guardEnterAt = null;
      this.guardHitMs = 0;
    }
    this.prevState = e.state;
    if (this.guardHitMs > 0) this.guardHitMs = Math.max(0, this.guardHitMs - dtMs);
    // Lineup / rig staging pins.
    if (e.guardSinceMs !== undefined) this.guardEnterAt = timeMs - Math.max(0, e.guardSinceMs);
    if (e.guardHitMs !== undefined) this.guardHitMs = Math.max(0, e.guardHitMs);

    const pick = pickFrame(e, timeMs, this.flipMs, this.variant, { enteredAt: this.guardEnterAt, hitMs: this.guardHitMs });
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
    // Dead bodies fall away from the hit (flip by deathDir); living fighters face by facing.
    const flipped = e.dead ? e.deathDir < 0 : e.facing < 0;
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

    // Dead entities dissolve over their tiered death duration (bosses persist at alpha 0 once it ends).
    const deadK = e.dead ? deathProgress(e) : 0;
    const deadFade = e.dead ? (deadK < 0.55 ? 1 : deadK >= 1 ? 0 : Math.max(0, 1 - (deadK - 0.55) / 0.45)) : 1;
    // Enemies waiting on their edge warning stay hidden; entering enemies are real sprites moving in.
    const warnHidden = e.state === 'spawn' && !e.entryEntering;
    let alpha = 1;
    if (warnHidden) alpha = 0;
    else if (e.dead) alpha = deadFade;
    else if (e.state === 'roll') alpha = 0.86;
    else if (e.flashMs > 0 && !this.tintSupported) alpha = 0.7;
    this.sprite.setAlpha(Math.max(0, alpha));
    this.sprite.setVisible(alpha > 0.02);

    // pixel shadow blob
    const zShrink = 1 - Math.min(0.45, e.z / 520);
    const shadowVisible = !this.hiddenShadow && !warnHidden && alpha > 0.02 && deadFade > 0.02;
    this.shadow.setVisible(shadowVisible);
    this.shadow.setPosition(drawX, Math.round(e.y / 2) * 2 + 2);
    const contrastMul = this.contrast ? 1.14 : 1;
    this.shadow.setScale((1.35 * (e.radius / 24)) * (scale > 1.5 ? 1.7 : 1) * zShrink * contrastMul, 1.1 * zShrink * (scale > 1.5 ? 1.6 : 1) * contrastMul);
    this.shadow.setAlpha((this.contrast ? 0.95 : 0.7) * (e.state === 'spawn' ? 0.6 : 1) * deadFade * (warnHidden ? 0 : 1));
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
interface CrossFx { x: number; y: number; radius: number; life: number; maxLife: number; color: number; light: number; }
/** Crescent slash-wave burst (Neon Rusher's Crescent Cast): expanding bow that sweeps forward then fades. */
interface ArcFx { x: number; y: number; dir: 1 | -1; halfH: number; bow: number; life: number; maxLife: number; color: number; light: number; }
interface Floater { text: string; x: number; y: number; vy: number; life: number; maxLife: number; color: string; size: number; bornMs: number; obj?: Phaser.GameObjects.Text; }
interface FlashFx { color: number; alpha: number; life: number; maxLife: number; }
/** Flat pixel-strip ground flash disc (Cinder Pact burst / Ember Nova / Tithe): expands, fades, never allocates sprites. */
interface DiscFx { x: number; y: number; radius: number; life: number; maxLife: number; color: number; alpha: number; }

const FONT = '"Silkscreen", "Courier New", monospace';

export class BattleScene extends Phaser.Scene {
  public created = false;
  private readyCallbacks: Array<() => void> = [];
  private tickHandler: ((deltaMs: number) => void) | null = null;
  private bgBase!: Phaser.GameObjects.Image;
  private bgLit!: Phaser.GameObjects.Image;
  private groundFx!: Phaser.GameObjects.Graphics;
  private airFx!: Phaser.GameObjects.Graphics;
  private warnFx!: Phaser.GameObjects.Graphics;
  private warnHeads = new Map<number, Phaser.GameObjects.Image>();
  private guardFlashMs = 0;
  private poiseFlash = new Map<number, number>();
  private poiseBreakAt = new Map<number, number>();
  private actors = new Map<number, ActorView>();
  private pickupViews = new Map<number, Phaser.GameObjects.Image>();
  private showcaseActor: ActorView | null = null;
  private district: District = 1;
  private litAlpha = 1;
  private targetLit = 1;
  private mode: 'showcase' | 'combat' | 'lineup' = 'showcase';
  private sim: CombatSim | null = null;
  private lineupKinds: EntityKind[] = [];
  /** Explicit sprite variants staged via LineupOptions.variants (null = default LINEUP_ORDER). */
  private lineupVariants: SpriteVariant[] | null = null;
  private lineupState: LineupState = 'idle';
  private lineupBackdrop: 'ink' | 'paper' | 'mask' = 'ink';
  private lineupScale = 1;
  private lineupFacing: 1 | -1 = 1;
  private shakeEnabled = true;
  /** Accessibility: bolder telegraphs/markers/actor underlight for combat readability. */
  private a11yHighContrast = false;
  /** Accessibility: trim particles, full-screen flashes and camera shake while keeping gameplay tells. */
  private a11yReducedFx = false;
  private wardenPlates = new Map<number, Phaser.GameObjects.Text>();
  private clockMs = 0;
  private parryPoseMs = 0;
  private exitLabel!: Phaser.GameObjects.Text;

  private sparks: Spark[] = [];
  private rings: RingFx[] = [];
  private slashes: SlashFx[] = [];
  private arcWaves: ArcFx[] = [];
  private crossMarks: CrossFx[] = [];
  private floaterPool: Phaser.GameObjects.Text[] = [];
  private floaterUsed = new Set<Phaser.GameObjects.Text>();
  private floaters: Floater[] = [];
  private flashes: FlashFx[] = [];
  private discs: DiscFx[] = [];
  /** Ember Ward gain-pop timer (ms, scene clock): newest Ember pops and shows the gain ring; reset at combat start. */
  private emberGainMs = 0;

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
    for (const d of [1, 2, 3, 4] as District[]) ensureBackground(this, d);
    this.cameras.main.setBackgroundColor('#080d18');
    this.cameras.main.setZoom(1);
    this.bgBase = this.add.image(0, 0, bgKey(1, false)).setOrigin(0, 0).setDepth(0);
    this.bgLit = this.add.image(0, 0, bgKey(1, true)).setOrigin(0, 0).setDepth(1).setAlpha(1);
    this.groundFx = this.add.graphics().setDepth(100);
    this.warnFx = this.add.graphics().setDepth(8800);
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

  /**
   * Accessibility hooks (called by the app on boot and whenever settings change):
   *  - highContrast: thicker/brighter telegraphs + blast markers, paper outlines, larger class badges,
   *    brighter actor shadows and cyan/paper foot rings so actors + tells pop on dark stages.
   *  - reducedFx: fewer particles, dimmer full-screen flashes and ~0.3× camera shake; tells stay intact.
   */
  setAccessibility(opts: { highContrast: boolean; reducedFx: boolean }): void {
    this.a11yHighContrast = !!opts.highContrast;
    this.a11yReducedFx = !!opts.reducedFx;
  }

  shake(power: number, durationMs = 120): void {
    if (!this.shakeEnabled || power <= 0) return;
    const p = this.a11yReducedFx ? power * 0.3 : power;
    this.cameras.main.shake(durationMs, 0.0012 + Math.min(4, p) * 0.0012);
  }

  /** High-contrast line-style helper for telegraphs/blast markers (×~1.6 width, ×~1.5 alpha). */
  private warnLine(g: Phaser.GameObjects.Graphics, width: number, color: number, alpha: number): void {
    if (this.a11yHighContrast) {
      g.lineStyle(Math.max(width + 2, Math.round(width * 1.6)), color, Math.min(1, alpha * 1.5));
    } else {
      g.lineStyle(width, color, alpha);
    }
  }

  /** High-contrast alpha lift for block-drawn marker/telegraph dots (×~1.45, clamped to 1). */
  private warnA(alpha: number): number {
    return this.a11yHighContrast ? Math.min(1, alpha * 1.45) : alpha;
  }

  /** High-contrast block-size lift for marker/telegraph pixel dots. */
  private warnSz(size: number): number {
    return this.a11yHighContrast ? size + 2 : size;
  }

  showLineup(opts: LineupOptions = {}): void {
    this.mode = 'lineup';
    this.sim = null;
    this.clearActors();
    this.clearPickups();
    this.resetCombatTracking();
    this.sparks = [];
    this.rings = [];
    this.slashes = [];
    this.arcWaves = [];
    this.crossMarks = [];
    this.flashes = [];
    this.discs = [];
    this.floatsClear();
    const variantList = opts.variants && opts.variants.length ? [...opts.variants] : null;
    this.lineupVariants = variantList;
    this.lineupKinds = variantList
      ? variantList.map((v) => baseKindOf(v) as EntityKind)
      : (opts.only && opts.only.length ? [...opts.only] : [...LINEUP_ORDER]);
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
      const variant: SpriteVariant = variantList ? variantList[i]! : kind === 'rin' ? 'rin' : kind;
      const actor = new ActorView(this, variant, 'px_shadow');
      actor.extraScale = this.lineupScale;
      actor.hiddenShadow = this.lineupBackdrop !== 'ink';
      actor.contrast = this.a11yHighContrast;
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
    this.resetCombatTracking();
    this.sparks = [];
    this.rings = [];
    this.slashes = [];
    this.arcWaves = [];
    this.crossMarks = [];
    this.flashes = [];
    this.discs = [];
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
    this.resetCombatTracking();
    if (this.showcaseActor) {
      this.showcaseActor.sprite.setVisible(false);
      this.showcaseActor.shadow.setVisible(false);
      this.showcaseActor.glint.setVisible(false);
    }
    this.sparks = [];
    this.rings = [];
    this.slashes = [];
    this.arcWaves = [];
    this.crossMarks = [];
    this.floatsClear();
    this.flashes = [];
    this.discs = [];
    this.parryPoseMs = 0;
    this.emberGainMs = 0;
    this.exitLabel.setVisible(true);
    this.exitLabel.setColor('#7d88a6');
    // Fighting light: bright enough for dark enemy bodies to separate from the navy floor,
    // leaving the full stage "color restored" pop for the cleared room.
    this.setBackground(sim.encounterDistrict as District, 0.46, true);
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

  /** Hide pooled edge-warning heads and clear their plates (mode switches). */
  private hideWarningHeads(): void {
    if (this.warnFx) this.warnFx.clear();
    for (const img of this.warnHeads.values()) img.setVisible(false);
  }

  private resetCombatTracking(): void {
    this.hideWarningHeads();
    for (const t of this.wardenPlates.values()) t.setVisible(false);
    this.guardFlashMs = 0;
    this.emberGainMs = 0;
    this.poiseFlash.clear();
    this.poiseBreakAt.clear();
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
        const emberHit = ev.kind === 'ember';
        // Ember-paid hits read as fire/ink; Cinder Pact adds warm ember sparks to Rin's melee & burst hits.
        const sparkCols = emberHit
          ? [COLORS.ember, COLORS.emberGold, COLORS.paper, COLORS.magenta]
          : this.pactTint([col, COLORS.paper, col]);
        this.sparkBurst(x, zy, heavy ? 7 : emberHit ? 5 : 4, sparkCols, heavy ? 290 : 190, heavy ? 2.2 : 1.6);
        if (heavy) {
          this.addRing(x, y - 34, 16, 74, 170, emberHit ? COLORS.emberGold : COLORS.paper, 2.4, 0.55);
          this.shake(ev.amount && ev.amount >= 14 ? 1.2 : 0.7, 75);
          this.flashes.push({ color: COLORS.white, alpha: 0.035, life: 45, maxLife: 45 });
        } else {
          this.shake(0.25, 30);
        }
        this.addFloater(String(ev.amount ?? ''), x, zy - 16, emberHit ? '#ffb35c' : heavy ? '#f2d79a' : '#f1ece2', heavy ? 18 : 14);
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
        this.guardFlashMs = 130;
        // Blocked chip: Rin's sprite snaps into the guardHit recoil pose (frame 0 → frame 1), then settles back.
        const playerActor = this.sim ? this.actors.get(this.sim.player.id) : undefined;
        playerActor?.triggerGuardRecoil(GUARD_RECOIL_MS);
        this.sparkBurst(x + (ev.dir ?? 1) * 16, y - 52, 5, [COLORS.cyan, COLORS.paper], 180, 1.5);
        this.addRing(x + (ev.dir ?? 1) * 22, y - 48, 14, 40, 130, COLORS.cyan, 2, 0.9);
        this.addFloater(`BLOCK ${ev.amount ?? 0}`, x, y - 118, '#79d8f0', 12);
        this.shake(0.4, 45);
        break;
      }
      case 'guardShattered': {
        // A RED/YELLOW attack bypassed the guard outright: bigger, hotter shatter than a normal break.
        this.sparkBurst(x, y - 48, 13, [COLORS.classRed, COLORS.classGold, COLORS.classVioletLight, COLORS.paper], 340, 2.2);
        this.addRing(x, y - 44, 18, 98, 270, COLORS.classRed, 3.6, 0.6);
        this.addRing(x, y - 44, 10, 62, 200, COLORS.classGold, 2.4, 0.6);
        this.addFloater('GUARD BROKEN!', x, y - 136, '#ff5468', 17);
        this.flashes.push({ color: COLORS.classRed, alpha: 0.07, life: 120, maxLife: 120 });
        this.shake(1.35, 140);
        break;
      }
      case 'evade': {
        // Clean dodge of a classed attack: tip text in the class colour + a quick slip ring.
        const cls = ev.attackClass ?? 'normal';
        const style = CLASS_STYLE[cls];
        const label = ev.text === 'ROLL' ? 'ROLL!' : 'JUMP!';
        this.addRing(x, y - 26, 10, 46, 170, style.main, 2, 0.5);
        this.addRing(x, y - 26, 6, 28, 130, style.light, 2, 0.5);
        this.addFloater(label, x, y - 112, style.lightHex === '#f1ece2' ? style.hex : style.lightHex, 13);
        this.sparkBurst(x, y - 30, 3, [style.main, COLORS.paper], 110, 1.2, 0.1);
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
        this.sparkBurst(x, y - 46, 14, this.pactTint([COLORS.yellow, COLORS.magenta, COLORS.paper]), 380, 2.3);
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
        const target = this.nearestEnemy(x, y);
        if (target) {
          this.poiseFlash.set(target.id, this.clockMs);
          this.poiseBreakAt.set(target.id, this.clockMs);
        }
        this.addRing(x, y - 50, 12, 72, 240, COLORS.cyan, 3, 0.62);
        this.addRing(x, y - 50, 8, 48, 190, COLORS.classGold, 2.2, 0.62);
        this.sparkBurst(x, y - 54, 10, [COLORS.cyan, COLORS.classGold, COLORS.paper], 280, 2.0);
        this.addFloater('BREAK!', x, y - 128, '#f2d79a', 17);
        this.shake(1.0, 100);
        break;
      }
      case 'poiseHit': {
        // Hits absorbed by strong-enemy armour get a tiny square "clink" instead of a flinch spark.
        const target = this.nearestEnemy(x, y);
        if (target) this.poiseFlash.set(target.id, this.clockMs);
        this.sparkBurst(x, y - 54, 3, [COLORS.paper, COLORS.classGold, COLORS.cyan], 100, 1.1, 0.2);
        this.addRing(x, y - 50, 6, 26, 110, COLORS.cyan, 2, 0.6);
        break;
      }
      case 'poiseRestore': {
        // Poise refilled + fortify lock armed: golden shell snaps on.
        this.addRing(x, y - 52, 10, 62, 210, COLORS.classGold, 2.6, 0.68);
        this.addRing(x, y - 52, 6, 38, 160, COLORS.paper, 1.8, 0.68);
        this.sparkBurst(x, y - 54, 6, [COLORS.classGold, COLORS.paper], 150, 1.5, 0.15);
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
        const deathMs = ev.deathMs ?? (ev.kind === 'curator' ? 1800 : big ? 1100 : 800);
        // Longer death sequence = bigger send-off ring.
        this.addRing(x, y - 40, 18, 78 + Math.min(70, deathMs / 16), 250, col, 3, 0.5);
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
        const dir: 1 | -1 = (ev.dir ?? 1) >= 0 ? 1 : -1;
        const move = ev.move ?? '';
        const cls = ev.attackClass ?? 'normal';
        const style = CLASS_STYLE[cls];
        // Special classes always use their class colour; normal moves keep the attacker's ink colour.
        const col = cls === 'normal' ? enemyInkColor(ev.kind) : style.main;
        const light = cls === 'normal' ? COLORS.paper : style.light;
        // Radial both-sides sweeps (Quake Stomp, Backhand Roller, Iron Toll) read as a circular shock sweep.
        const radial = move === 'gilded_stomp' || move === 'boss_backhand' || move === 'warden_toll';
        let radius = 76;
        if (move === 'verdict') radius = 158;
        else if (move === 'fault_line') radius = 142;
        else if (move === 'warden_toll') radius = 126;
        else if (move === 'can_crusher') radius = 124;
        else if (move === 'boss_backhand') radius = 122;
        else if (move === 'spitter_whip') radius = 122;
        else if (move === 'gilded_stomp') radius = 118;
        else if (move === 'boss_sweep') radius = 116;
        else if (move === 'boss_charge') radius = 104;
        else if (move === 'gilded_slam') radius = 98;
        else if (move === 'spark_flurry') radius = 94;
        else if (move === 'slide_sweep') radius = 86;
        else if (move === 'neon_dash') radius = 86;
        else if (move === 'rusher_dash') radius = 82;
        else if (move === 'rusher_rip') radius = 80;
        else if (move === 'dull_ram') radius = 70;
        if (radial) {
          const sweepCol = move === 'warden_toll' ? COLORS.classGold : COLORS.orange;
          const sweepLight = move === 'warden_toll' ? COLORS.classGoldLight : COLORS.paper;
          const lowStomp = move === 'gilded_stomp';
          const sy = lowStomp ? y - 26 : y - 56;
          // Mirrored half-arcs meet into a full both-sides circular sweep.
          this.slashes.push({ x, y: sy, dir: 1, radius, start: -1.25, end: 1.25, life: 180, maxLife: 180, color: sweepCol });
          this.slashes.push({ x, y: sy, dir: -1, radius, start: -1.25, end: 1.25, life: 180, maxLife: 180, color: sweepCol });
          this.slashes.push({ x, y: sy, dir: 1, radius: radius * 0.7, start: -1.05, end: 1.05, life: 150, maxLife: 150, color: sweepLight });
          this.slashes.push({ x, y: sy, dir: -1, radius: radius * 0.7, start: -1.05, end: 1.05, life: 150, maxLife: 150, color: sweepLight });
          this.addRing(x, y - 16, radius * 0.35, radius * 1.04, 230, sweepCol, 3.2, 0.42);
          this.addRing(x, y - 16, radius * 0.22, radius * 0.78, 190, sweepLight, 2.4, 0.42);
          if (move === 'warden_toll') this.addRing(x, y - 16, radius * 0.6, radius * 1.16, 240, COLORS.classGoldLight, 2.2, 0.42);
          this.sparkBurst(x - 46, y - 30, 5, [sweepCol, sweepLight], 210, 1.6, 0.4);
          this.sparkBurst(x + 46, y - 30, 5, [sweepCol, sweepLight], 210, 1.6, 0.4);
          this.shake(move === 'warden_toll' ? 1.15 : 0.9, 110);
          break;
        }
        const low = move === 'slide_sweep';
        const cy = low ? y - 24 : y - 54;
        this.slashes.push({
          x, y: cy, dir, radius, start: low ? -0.95 : -0.95, end: low ? 0.95 : 0.85,
          life: low ? 160 : 120, maxLife: low ? 160 : 120, color: col,
        });
        const bigMove = move === 'verdict' || move === 'fault_line' || move === 'can_crusher';
        if (bigMove || move === 'spitter_whip' || move === 'spark_flurry') {
          // Second, wider slash pass so whip / flurry / breaker arcs read as a stronger swing.
          this.slashes.push({
            x: x + (move === 'spark_flurry' ? dir * 34 : 0), y: cy, dir, radius: move === 'spitter_whip' ? radius * 0.82 : radius * 0.68,
            start: move === 'spitter_whip' ? -1.08 : -0.8, end: move === 'spitter_whip' ? 1.08 : 0.72,
            life: 145, maxLife: 145, color: light,
          });
        }
        if (bigMove || move === 'gilded_slam' || move === 'boss_sweep' || move === 'boss_charge' || move === 'neon_dash'
          || move === 'slide_sweep' || move === 'dull_ram' || move === 'rusher_rip' || move === 'spitter_whip' || move === 'spark_flurry') {
          this.sparkBurst(x + dir * Math.min(64, radius * 0.5), low ? y - 16 : y - 34, bigMove || move === 'spark_flurry' ? 6 : 4, [col, light], bigMove ? 210 : 170, 1.5, 0.4);
        }
        if (move === 'spark_flurry') {
          this.addRing(x + dir * 30, y - 46, 10, 52, 150, COLORS.classRed, 2.4, 0.8);
          this.shake(0.65, 70);
        }
        if (move === 'slide_sweep') this.shake(0.5, 70);
        if (bigMove) this.shake(0.9, 90);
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
        this.sparkBurst(x, y - 44, 12, this.pactTint([COLORS.magenta, COLORS.cyan, COLORS.paper]), 340, 2.1);
        this.flashes.push({ color: COLORS.magenta, alpha: 0.05, life: 80, maxLife: 80 });
        this.shake(1.3, 120);
        break;
      }
      case 'slam': {
        const r = ev.radius ?? 128;
        this.addRing(x, y - 18, 26, r + 10, 260, COLORS.yellow, 3.4, 0.42);
        this.sparkBurst(x, y - 14, 10, this.pactTint([COLORS.yellow, COLORS.orange, COLORS.paper]), 280, 2.0, 0.8);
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
        const kind = ev.kind ?? '';
        if (ev.type === 'puddleBurst') {
          // Player paint puddle / chroma bomb bursts keep their cyan / yellow read.
          const isBomb = kind === 'bomb';
          const col = isBomb ? COLORS.yellow : COLORS.cyan;
          this.addRing(x, y - 20, 14, r + 8, 200, col, 2.6, 0.5);
          this.sparkBurst(x, y - 24, isBomb ? 9 : 6, [col, COLORS.paper], 260, 1.8, 0.7);
          if (isBomb) {
            this.flashes.push({ color: col, alpha: 0.045, life: 70, maxLife: 70 });
            this.addRing(x, y - 20, 10, r * 0.6, 160, COLORS.orange, 2, 0.5);
          }
          this.shake(isBomb ? 1.1 : 0.6, 70);
          break;
        }
        // Enemy blasts are class-coloured: glob green, geyser/cross/colorRain violet, gallery gold.
        const cls = ev.attackClass ?? 'normal';
        const style = CLASS_STYLE[cls];
        if (kind === 'glob') {
          this.addRing(x, y - 20, 14, r + 8, 200, COLORS.green, 2.6, 0.5);
          this.addRing(x, y - 20, 8, Math.round(r * 0.55), 150, COLORS.paper, 2, 0.5);
          this.sparkBurst(x, y - 24, 7, [COLORS.green, COLORS.paper], 240, 1.8, 0.7);
          this.shake(0.55, 70);
          break;
        }
        if (kind === 'geyser') {
          this.addRing(x, y - 14, 16, r * 0.92, 230, style.main, 3.2, 0.5);
          this.addRing(x, y - 14, 10, r * 0.46, 170, style.light, 2.4, 0.5);
          // violet spout shooting upward out of the ground marker (trimmed in reduced-FX mode)
          const spoutN = this.a11yReducedFx ? 4 : 12;
          for (let i = 0; i < spoutN; i++) {
            const col = i % 2 === 0 ? style.main : style.light;
            this.sparks.push({
              x: this.snap2(x + (Math.random() * 2 - 1) * r * 0.55),
              y: this.snap2(y - 6 - Math.random() * 12),
              vx: (Math.random() * 2 - 1) * 46,
              vy: -260 - Math.random() * 240,
              gravity: 560,
              life: 220 + Math.random() * 150,
              maxLife: 370,
              size: 6 + Math.round(Math.random() * 2) * 2,
              color: col,
              streak: i % 3 === 0,
            });
          }
          const spoutCap = this.a11yReducedFx ? 40 : 110;
          if (this.sparks.length > spoutCap) this.sparks.splice(0, this.sparks.length - spoutCap);
          this.shake(0.7, 80);
          break;
        }
        if (kind === 'cross') {
          this.addRing(x, y - 18, 14, r * 0.85, 190, style.main, 2.8, 0.5);
          this.crossMarks.push({
            x: this.snap2(x), y: this.snap2(y - 20), radius: r * 0.9,
            life: 200, maxLife: 200, color: style.main, light: style.light,
          });
          this.sparkBurst(x, y - 22, 7, [style.main, style.light, COLORS.paper], 260, 1.8, 0.5);
          this.shake(0.75, 80);
          break;
        }
        if (kind === 'gallery') {
          // Low rolling gold wave: wide flat ring just above the floor.
          this.addRing(x, y - 8, 12, r + 16, 190, COLORS.classGold, 2.6, 0.3);
          this.addRing(x, y - 8, 8, r * 0.6, 150, COLORS.classGoldLight, 2, 0.3);
          this.sparkBurst(x, y - 8, 5, [COLORS.classGold, COLORS.classGoldLight, COLORS.paper], 170, 1.5, 0.9);
          this.shake(0.4, 60);
          break;
        }
        if (kind === 'colorRain') {
          this.addRing(x, y - 16, 12, r * 0.82, 200, style.main, 2.8, 0.55);
          this.addRing(x, y - 16, 8, r * 0.46, 150, style.light, 2.2, 0.55);
          this.sparkBurst(x, y - 20, 6, [style.main, style.light, COLORS.paper], 220, 1.7, 0.7);
          this.shake(0.45, 60);
          break;
        }
        if (kind === 'crescent') {
          // Neon Rusher's Crescent Cast: a waist-height crescent slash wave sweeping forward (ink-outlined arc waves).
          const dir = this.crescentDirAt(x, y);
          const cy = y - 34;
          this.arcWaves.push({ x, y: cy, dir, halfH: 62, bow: 34, life: 240, maxLife: 240, color: COLORS.amber, light: COLORS.orange });
          this.arcWaves.push({ x: x - dir * 8, y: cy - 2, dir, halfH: 48, bow: 24, life: 190, maxLife: 190, color: COLORS.paper, light: COLORS.amber });
          this.addRing(x, y - 16, 14, r + 14, 210, style.main, 3, 0.46);
          this.addRing(x, y - 16, 8, Math.round(r * 0.62), 160, COLORS.amber, 2.2, 0.46);
          this.sparkBurst(x, y - 34, 7, [style.main, COLORS.amber, COLORS.paper], 260, 1.9, 0.4);
          this.shake(0.6, 70);
          break;
        }
        this.addRing(x, y - 18, 14, r + 8, 200, style.main, 2.6, 0.5);
        this.sparkBurst(x, y - 22, 6, [style.main, style.light, COLORS.paper], 240, 1.8, 0.7);
        this.shake(0.6, 70);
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
      case 'emberGain': {
        // Ember Ward: a stored Ember pops into place beside Rin's gauntlet (small puff + ring, no floater).
        this.emberGainMs = 220;
        const sim = this.sim;
        const idx = Math.max(0, (ev.embers ?? (sim ? sim.ember : 1)) - 1);
        const slot = sim ? this.emberSlotPos(sim, idx) : { x, y: y - 64 };
        const ex = this.snap2(slot.x);
        const ey = this.snap2(slot.y);
        this.sparkBurst(ex, ey, 5, [COLORS.ember, COLORS.emberGold, COLORS.classGoldLight, COLORS.paper], 130, 1.5, -0.35);
        this.addRing(ex, ey, 6, 26, 190, COLORS.ember, 2, 0.9);
        this.addRing(ex, ey, 4, 16, 150, COLORS.classGoldLight, 2, 0.9);
        break;
      }
      case 'cinderBurst': {
        // Cinder Pact once-per-room burst: ember/gold rings expand to the true radius over a warm ground flash.
        const r = ev.radius ?? 132;
        const gy = y - 14;
        this.addDisc(x, gy, r * 0.98, 210, COLORS.emberGold, 0.15);
        this.addDisc(x, gy, r * 0.62, 180, COLORS.ember, 0.17);
        this.addRing(x, gy, 22, r, 300, COLORS.ember, 3.6, 0.46);
        this.addRing(x, gy, 16, Math.round(r * 0.8), 250, COLORS.emberGold, 3, 0.46);
        this.addRing(x, y - 40, 14, Math.round(r * 0.55), 220, COLORS.classGoldLight, 2.2, 0.7);
        this.sparkBurst(x, y - 34, 12, [COLORS.ember, COLORS.emberGold, COLORS.amber, COLORS.paper], 340, 2.1, 0.35);
        this.sparkBurst(x, y - 52, 5, [COLORS.classGoldLight, COLORS.emberGold, COLORS.paper], 220, 1.6, 0.2);
        this.risingEmbers(x, y - 18, 5, 78, 150, [COLORS.ember, COLORS.emberGold, COLORS.classGoldLight]);
        this.addFloater('CINDER PACT', x, y - 136, '#ffb35c', 17);
        this.shake(1.2, 160);
        break;
      }
      case 'emberNova': {
        // Ember Ward Crit Sweep payoff: ink-rose nova with an ember-gold outline out to the exact ev.radius.
        const r = ev.radius ?? 150;
        const n = Math.max(1, Math.min(5, ev.embers ?? 1));
        const gy = y - 14;
        this.addDisc(x, gy, r * 0.96, 260, COLORS.magenta, 0.10);
        this.addDisc(x, gy, r * 0.62, 230, COLORS.ember, 0.12);
        this.addDisc(x, gy, r * 0.3, 190, COLORS.emberGold, 0.14);
        this.addRing(x, gy, 26, r, 340, COLORS.magenta, 4.4, 0.5);
        this.addRing(x, gy, 22, r, 430, COLORS.emberGold, 3.4, 0.5);
        this.addRing(x, gy, 14, Math.round(r * 0.62), 270, COLORS.ember, 3, 0.5);
        this.addRing(x, gy, 8, Math.round(r * 0.34), 220, COLORS.classGoldLight, 2.4, 0.5);
        // slow trailing ink-rose shockwave so the nova stays readable out near its full radius
        this.addRing(x, gy, 40, r, 520, COLORS.emberRose, 3, 0.5);
        this.sparkBurst(x, y - 36, 8 + 5 * n, [COLORS.ember, COLORS.emberGold, COLORS.amber, COLORS.paper, COLORS.magenta], 380, 2.4, 0.3);
        this.sparkBurst(x, y - 48, 4 + 2 * n, [COLORS.magenta, COLORS.emberGold, COLORS.classGoldLight], 230, 1.8, 0.2);
        this.risingEmbers(x, y - 20, 2 + n, 92, 165, [COLORS.ember, COLORS.emberGold, COLORS.magenta, COLORS.classGoldLight]);
        this.flashes.push({ color: COLORS.emberGold, alpha: 0.04 + 0.01 * n, life: 120, maxLife: 120 });
        this.addFloater(`EMBER NOVA x${n}`, x, y - 148, '#ffc24d', 18);
        this.shake(1.8, 190);
        break;
      }
      case 'titheHeal': {
        // Grave Tithe: dark-rose/bone wisps rise off Rin + rose heal number (amount can be fractional).
        const amt = ev.amount ?? 2;
        this.addRing(x, y - 8, 12, 54, 260, COLORS.emberRose, 2, 0.42);
        this.risingEmbers(x, y - 6, 9, 42, 150, [COLORS.emberRose, COLORS.emberRose, COLORS.paper, COLORS.roseDeep], 560, true);
        this.addFloater(`+${amt}`, x, y - 118, '#eb9cb5', 16);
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
      case 'entryStart': {
        // An off-screen lane warning just flipped into a run-in.
        const col = enemyInkColor(ev.kind);
        this.sparkBurst(x, y - 8, 6, [COLORS.slate, COLORS.paper, col], 170, 1.5, 0.05);
        this.addRing(x + (ev.side === 'left' ? 18 : -18), y - 10, 8, 38, 150, col, 2, 0.4);
        break;
      }
      case 'entryDone': {
        this.sparkBurst(x, y - 6, 3, [COLORS.slate, 0x56617d], 80, 1.2, 0.05);
        break;
      }
      case 'telegraph': {
        // Enemy windup started: small class-coloured snap at their feet.
        const cls = ev.attackClass ?? 'normal';
        const style = CLASS_STYLE[cls];
        this.addRing(x, y - 10, 10, 44, 200, style.main, 2, 0.42);
        // Sunder affix cue: a RED cast that surfaced as PURPLE (Roll-Breaker) snaps with a violet spark + ring.
        const baseCls = COMBAT_MOVES[ev.move ?? '']?.attackClass ?? 'normal';
        if (cls === 'purple' && baseCls === 'red') {
          this.addRing(x, y - 44, 10, 46, 220, COLORS.classViolet, 2.4, 0.62);
          this.sparkBurst(x, y - 46, 6, [COLORS.classViolet, COLORS.classVioletLight, COLORS.paper], 170, 1.5, 0.25);
        }
        break;
      }
      case 'gallerySweep': {
        const dir = ev.dir ?? 1;
        this.addRing(x + dir * 26, y - 10, 12, 62, 210, COLORS.classGold, 2.4, 0.36);
        break;
      }
      case 'shoot': {
        this.sparkBurst(x, y - 56, 3, [COLORS.green, COLORS.paper], 110, 1.3, 0.2);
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

  /** Closest living enemy to an event position (for matching poise feedback to its actor). */
  private nearestEnemy(x: number, y: number): Fighter | null {
    const sim = this.sim;
    if (!sim) return null;
    let best: Fighter | null = null;
    let bestD = 80 * 80;
    for (const e of sim.enemies) {
      if (e.dead) continue;
      const dx = e.x - x; const dy = e.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  /** Forward direction (+1/-1) of a Crescent Cast at (bx, by): away from its Neon Rusher caster. */
  private crescentDirAt(bx: number, by: number): 1 | -1 {
    const sim = this.sim;
    if (!sim) return 1;
    let best: Fighter | null = null;
    let bestD = Infinity;
    for (const castersOnly of [true, false]) {
      for (const e of sim.enemies) {
        if (e.dead) continue;
        if (castersOnly && !(e.kind === 'neon_rusher' || e.warden === 'sparks')) continue;
        const d = Math.abs(e.x - bx) + Math.abs(e.y - by) * 1.5;
        if (d < bestD) { bestD = d; best = e; }
      }
      if (best) break;
    }
    if (!best) return 1;
    return bx >= best.x ? 1 : -1;
  }

  private snap2(v: number): number {
    return Math.round(v / 2) * 2;
  }

  /** Cinder Pact: warm ember sparks mixed into Rin's melee/special hit palettes while the pact is active. */
  private pactTint(colors: number[]): number[] {
    return this.sim?.cinderPact ? [...colors, COLORS.ember, COLORS.emberGold] : colors;
  }

  /** Queue a flat pixel-strip ground flash disc (ember nova / cinder burst / tithe). */
  private addDisc(x: number, y: number, radius: number, lifeMs: number, color: number, alpha: number): void {
    this.discs.push({ x: this.snap2(x), y: this.snap2(y), radius: this.snap2(radius), life: lifeMs, maxLife: lifeMs, color, alpha });
  }

  /** Low-count rising pixel motes (ember breath / tithe wisps); reduced-FX trims the count to ~40%. */
  private risingEmbers(x: number, y: number, count: number, spread: number, speed: number, colors: number[], lifeMs = 480, big = false): void {
    const want = this.a11yReducedFx ? Math.max(1, Math.round(count * 0.4)) : count;
    for (let i = 0; i < want; i++) {
      const sx = this.snap2(x + (Math.random() * 2 - 1) * spread);
      const sy = this.snap2(y - Math.random() * 46);
      const life = lifeMs * (0.75 + Math.random() * 0.5);
      this.sparks.push({
        x: sx, y: sy,
        vx: (Math.random() * 2 - 1) * 22,
        vy: -speed * (0.55 + Math.random() * 0.65),
        gravity: -70,
        life, maxLife: life,
        size: (big ? 6 : 4) + Math.round(Math.random()) * 2,
        color: colors[Math.floor(Math.random() * colors.length)]!,
        streak: false,
      });
    }
    const cap = this.a11yReducedFx ? 48 : 110;
    if (this.sparks.length > cap) this.sparks.splice(0, this.sparks.length - cap);
  }

  /** Rin's lead (cursed ink) gauntlet anchor in screen space: facing side, chest height (raised while guarding). */
  private gauntletPos(sim: CombatSim): { x: number; y: number; facing: 1 | -1 } {
    const p = sim.player;
    const facing: 1 | -1 = p.facing >= 0 ? 1 : -1;
    const drawX = this.snap2(p.x);
    const drawY = this.snap2(p.y - p.z);
    const raised = p.state === 'guard' || p.state === 'guardBroken';
    return {
      x: this.snap2(drawX + facing * (raised ? 24 : 20)),
      y: this.snap2(drawY - (raised ? 84 : 70)),
      facing,
    };
  }

  /**
   * Base hover slot for Ember #index (0-based): a loose two-column arc fanning out beside the gauntlet
   * on Rin's facing side (even indices inner column at chest height, odd indices a touch further out/up).
   */
  private emberSlotPos(sim: CombatSim, index: number): { x: number; y: number; facing: 1 | -1 } {
    const ga = this.gauntletPos(sim);
    const col = index % 2;
    const row = Math.floor(index / 2);
    return {
      x: ga.x + ga.facing * (22 + col * 20 + row * 4),
      y: ga.y - 14 - col * 10 + row * 18,
      facing: ga.facing,
    };
  }

  private sparkBurst(x: number, y: number, count: number, colors: number[], speed: number, size: number, gravity = 1): void {
    const sx = this.snap2(x); const sy = this.snap2(y);
    // Reduced-FX accessibility trims particle counts to ~35% (min 1) and lowers the live-spark cap.
    const want = count <= 0 ? 0 : this.a11yReducedFx ? Math.max(1, Math.round(count * 0.35)) : count;
    for (let i = 0; i < want; i++) {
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
    const cap = this.a11yReducedFx ? 36 : 90;
    if (this.sparks.length > cap) this.sparks.splice(0, this.sparks.length - cap);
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
      actor.contrast = this.a11yHighContrast;
      const x = 640 + (i - (n - 1) / 2) * step;
      const variant = actor.variant;
      const warden: WardenKind | null = variant === 'warden_iron' ? 'iron' : variant === 'warden_sparks' ? 'sparks' : null;
      const ascendant = variant === 'curator_ascendant';
      const view = blankView({
        id: i + 1, kind, x, y: baseY, facing: this.lineupFacing,
        elite: kind === 'gilded' || kind === 'neon_rusher', isBoss: kind === 'curator', isPlayer: kind === 'rin',
        warden, ascendant,
        poiseMax: kind === 'gilded' ? 70 : kind === 'neon_rusher' ? 50 : kind === 'curator' ? 140 : 0,
        poise: 0,
      });
      let time = 300 + i * 250;
      const stateMove = LINEUP_STATE_MOVE[this.lineupState];
      if (stateMove) {
        // Pinned special / super / crit move at its representative hit frame.
        view.state = 'attack';
        view.attackId = stateMove;
        view.attackT = lineupAttackT(stateMove);
        view.attackClass = COMBAT_MOVES[stateMove]?.attackClass ?? 'normal';
        time = 0;
      } else switch (this.lineupState) {
        case 'move': view.state = 'move'; view.moving = true; time = 300 + i * 45; break;
        case 'run': view.state = 'run'; view.moving = true; time = 140 + i * 25; break;
        case 'attack': {
          const moveId = LINEUP_ATTACK[kind];
          view.state = 'attack';
          view.attackId = moveId;
          view.attackT = lineupAttackT(moveId);
          view.attackClass = COMBAT_MOVES[moveId]?.attackClass ?? 'normal';
          time = 0;
          break;
        }
        case 'jump': view.state = 'jump'; view.vz = 1; view.z = 24; time = 0; break;
        // Rin guard stance set: held guard loop, fresh raise (frame 1) and block recoil (frame 0).
        case 'guard': view.state = 'guard'; view.guardSinceMs = 640; time = 100; break;
        case 'guardRaise': view.state = 'guard'; view.guardSinceMs = 90; time = 100; break;
        case 'guardHit': view.state = 'guard'; view.guardSinceMs = 640; view.guardHitMs = 120; time = 100; break;
        case 'roll': view.state = 'roll'; view.stateMs = 160; time = 0; break;
        case 'pickup': view.state = 'pickup'; view.stateMs = PICKUP_MS * 0.45; time = 0; break;
        case 'parry': view.state = 'guard'; view.parryMs = 200; time = 100; break;
        case 'guardBroken': view.state = 'guardBroken'; view.stateMs = GUARD_BREAK_MS * 0.55; time = 0; break;
        case 'broken': view.state = 'hurt'; view.poise = 0; view.poiseMax = Math.max(1, view.poiseMax ?? 0); view.stateMs = 500; time = 0; break;
        case 'death': {
          // Mid-bounce of the tiered death sequence (before the dissolve starts) so the pose reads clearly.
          const dur = lineupDeathMs(kind);
          view.state = 'dead'; view.dead = true; view.hp = 0;
          view.deathDurationMs = dur; view.deathMs = dur * 0.42; view.deathDir = 1;
          time = 0;
          break;
        }
        case 'phase': view.state = 'phase'; view.stateMs = 450; time = 260; break;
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
    if (this.guardFlashMs > 0) this.guardFlashMs = Math.max(0, this.guardFlashMs - dt);
    if (this.emberGainMs > 0) this.emberGainMs = Math.max(0, this.emberGainMs - dt);
    if (this.mode === 'lineup') {
      this.exitLabel.setVisible(false);
      this.hideWarningHeads();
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
      this.drawWarnings(sim);
    } else {
      this.hideWarningHeads();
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
      // Variant follows the simulated fighter: Rin style variants, Warden champions, Ascendant Curator.
      const variant: SpriteVariant = player ? playerVariant(sim) : enemyVariantFor(f);
      let view = this.actors.get(f.id);
      if (view && view.variant !== variant) {
        view.destroy();
        this.actors.delete(f.id);
        view = undefined;
      }
      if (!view) {
        view = new ActorView(this, variant, 'px_shadow');
        this.actors.set(f.id, view);
      }
      view.contrast = this.a11yHighContrast;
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
    this.showcaseActor.contrast = this.a11yHighContrast;
    const fake = blankView({ id: -7, kind: 'rin', x: 1002, y: 624, facing: -1, isPlayer: true });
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
    for (const b of sim.blasts) this.drawBlastMarker(g, b, sim);
    // High-contrast accessibility: bright cyan/paper foot rings behind every live actor.
    if (this.a11yHighContrast) this.drawActorUnderlights(g, sim);
    // Champion identity auras (behind sprites, never covering them): Warden ember/gold ring, Ascendant crown ring.
    for (const e of sim.enemies) {
      if (e.dead) continue;
      if (e.warden) this.drawWardenAura(g, e);
      else if (e.ascendant) this.drawAscendantAura(g, e);
    }
    // Cinder Pact: warm ember back-glow behind Rin's lead gauntlet (under the sprite, never hides it).
    if (sim.cinderPact && !sim.player.dead) this.drawGauntletBackglow(g, sim);
    this.drawExitGate(g, sim);
    for (const e of sim.enemies) {
      if (e.dead) continue;
      if (e.state === 'attack' && e.attack && e.attack.t < e.attack.def.startup) {
        this.drawTelegraph(g, e, e.attack.id, e.attack.def, e.attack.t, sim);
      } else if (e.state === 'phase') {
        g.lineStyle(4, COLORS.magenta, 0.35);
        g.strokeRect(this.snap2(e.x) - 86, this.snap2(e.y) - 22, 172, 44);
      }
      // Side-lane entry: floor lane marker for enemies still in their off-screen edge warning.
      if (e.state === 'spawn' && e.entry && !e.entry.entering && e.entry.warnMs > 0) {
        const side = e.entry.side;
        const ly = this.snap2(e.entry.targetY);
        const col = e.isBoss ? COLORS.classRed : enemyInkColor(e.kind);
        const blink = Math.floor(this.clockMs / 130) % 2 === 0;
        const len = 44 + (blink ? 8 : 0);
        const dir: 1 | -1 = side === 'left' ? 1 : -1;
        g.fillStyle(COLORS.ink, 0.55);
        g.fillRect(side === 'left' ? 0 : VIEW_W - len - 4, ly + 6, len + 4, 12);
        g.fillStyle(col, blink ? 0.85 : 0.45);
        g.fillRect(side === 'left' ? 0 : VIEW_W - len, ly + 9, len, 4);
        const cx = side === 'left' ? 30 : VIEW_W - 30;
        strokeChevronBlocks(g, cx, ly + 11, dir, 3, col, blink ? 0.95 : 0.55);
        if (e.isBoss) strokeChevronBlocks(g, cx + dir * 14, ly + 11, dir, 3, COLORS.yellow, 0.95);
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

  /** High-contrast accessibility: bright foot rings (drawn in the ground layer, behind sprites) so actors pop on dark floors. */
  private drawActorUnderlights(g: Phaser.GameObjects.Graphics, sim: CombatSim): void {
    const p = sim.player;
    if (!p.dead) {
      const px = this.snap2(p.x); const py = this.snap2(p.y) + 2;
      const rx = p.z > 8 ? 34 : 30;
      strokeEllipseBlocks(g, px, py, rx, Math.round(rx * 0.42), 20, 6, COLORS.ink, 0.55);
      strokeEllipseBlocks(g, px, py, rx, Math.round(rx * 0.42), 20, 4, COLORS.cyan, 0.98);
      strokeEllipseBlocks(g, px, py, rx - 10, Math.round((rx - 10) * 0.42), 14, 4, COLORS.paper, 0.85);
    }
    for (const e of sim.enemies) {
      if (e.dead || (e.state === 'spawn' && !e.entry?.entering)) continue;
      const ex = this.snap2(e.x); const ey = this.snap2(e.y) + 2;
      const rx = Math.round(e.radius * 1.5 + (e.isBoss ? 24 : 0));
      const accent = enemyAccentColor(e);
      strokeEllipseBlocks(g, ex, ey, rx, Math.round(rx * 0.42), 22, 6, COLORS.ink, 0.55);
      strokeEllipseBlocks(g, ex, ey, rx, Math.round(rx * 0.42), 22, 4, COLORS.paper, 0.98);
      strokeEllipseBlocks(g, ex, ey, rx - 8, Math.round((rx - 8) * 0.42), 16, 4, accent === COLORS.paper ? COLORS.cyan : accent, 0.9, Math.PI / 16);
    }
  }

  /** Warden champion ground aura: subtle pulsing ember/gold ring at the feet (dark-outlined, behind the sprite). */
  private drawWardenAura(g: Phaser.GameObjects.Graphics, e: Fighter): void {
    const ex = this.snap2(e.x); const ey = this.snap2(e.y) + 2;
    const iron = e.warden === 'iron';
    const rx = Math.round(e.radius * (iron ? 2.0 : 1.85));
    const ry = Math.round(rx * 0.4);
    const slow = Math.floor(this.clockMs / 260) % 2;
    const ember = iron ? COLORS.orange : COLORS.amber;
    const main = iron ? COLORS.classGold : COLORS.classGoldLight;
    const phase = slow * 0.16;
    // dark pixel underlay keeps the ring legible on bright painted floors
    strokeEllipseBlocks(g, ex, ey, rx, ry, 24, 8, COLORS.ink, 0.6, phase);
    strokeEllipseBlocks(g, ex, ey, rx, ry, 24, 4, ember, 0.72 + 0.22 * slow, phase);
    strokeEllipseBlocks(g, ex, ey, rx - 12, Math.max(4, ry - 4), 18, 4, main, 0.82 + 0.18 * slow, Math.PI / 18 - phase);
    strokeEllipseBlocks(g, ex, ey, rx - 24, Math.max(4, ry - 8), 12, 4, main, 0.42 + 0.22 * slow, 0);
    // four drifting ember pips around the rim
    for (let i = 0; i < 4; i++) {
      const ang = (Math.PI * 2 * i) / 4 + (this.clockMs / 1400) * (i % 2 === 0 ? 1 : -1);
      const px = this.snap2(ex + Math.cos(ang) * (rx + 2));
      const py = this.snap2(ey + Math.sin(ang) * (ry + 2) - ((Math.floor(this.clockMs / 220) + i) % 3) * 3);
      g.fillStyle(COLORS.ink, 0.7);
      g.fillRect(px - 4, py - 4, 8, 8);
      g.fillStyle(ember, 0.9);
      g.fillRect(px - 2, py - 2, 4, 4);
    }
  }

  /** Cinder Pact gauntlet back-glow: hard-pixel ember diamond halo behind Rin's lead fist (drawn under the sprite). */
  private drawGauntletBackglow(g: Phaser.GameObjects.Graphics, sim: CombatSim): void {
    const ga = this.gauntletPos(sim);
    const pulse = Math.floor(this.clockMs / 240) % 2;
    const r = 26 + pulse * 2;
    fillDiamond(g, ga.x, ga.y, r, COLORS.emberDeep, 0.07);
    fillDiamond(g, ga.x, ga.y, r - 8, COLORS.ember, 0.08);
    fillDiamond(g, ga.x, ga.y, r - 16, COLORS.emberGold, pulse ? 0.12 : 0.08);
  }

  /** Cinder Pact gauntlet pigment: a flickering pixel flame tongue rising from behind/above the lead fist. */
  private drawEmberTongue(g: Phaser.GameObjects.Graphics, cx: number, baseY: number, h: number, sway: number): void {
    const x = this.snap2(cx);
    const y = this.snap2(baseY);
    g.fillStyle(COLORS.ink, 0.92);
    g.fillRect(x - 6, y - h - 2, 12, h + 4);
    g.fillStyle(COLORS.ember, 0.98);
    g.fillRect(x - 4, y - h, 8, h + 2);
    g.fillStyle(COLORS.emberGold, 1);
    g.fillRect(x - 2 + sway, y - h + 2, 4, Math.max(2, h - 4));
    g.fillStyle(COLORS.classGoldLight, 0.95);
    g.fillRect(x - 2 + (sway >= 0 ? 2 : 0), y - h + 4, 2, Math.max(2, Math.round((h - 6) / 2)));
  }

  /** Endless Ascendant Curator ground aura: ember/bone crown ring at the feet (behind the sprite). */
  private drawAscendantAura(g: Phaser.GameObjects.Graphics, e: Fighter): void {
    const ex = this.snap2(e.x); const ey = this.snap2(e.y) + 2;
    const rx = Math.round(e.radius * 1.65);
    const ry = Math.round(rx * 0.36);
    const beat = Math.floor(this.clockMs / 210) % 2;
    strokeEllipseBlocks(g, ex, ey, rx, ry, 26, 8, COLORS.ink, 0.6, 0.12);
    strokeEllipseBlocks(g, ex, ey, rx, ry, 26, 4, beat ? COLORS.paper : COLORS.classGoldLight, 0.88, 0.12);
    strokeEllipseBlocks(g, ex, ey, rx - 12, Math.max(4, ry - 5), 18, 4, COLORS.orange, 0.62 + 0.26 * beat, Math.PI / 18);
    // crown points rising from the rim, alternating bone and ember
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8 + 0.12;
      const px = this.snap2(ex + Math.cos(ang) * rx);
      const py = this.snap2(ey + Math.sin(ang) * ry);
      const lift = i % 2 === 0 ? 10 : 6;
      g.fillStyle(COLORS.ink, 0.8);
      g.fillRect(px - 4, py - lift - 2, 8, lift + 4);
      g.fillStyle(i % 2 === 0 ? COLORS.paper : COLORS.orange, 0.95);
      g.fillRect(px - 2, py - lift, 4, lift + 2);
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

  /** High-contrast outer paper halo behind a stroked rect (no-op in normal mode). */
  private hcRectHalo(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, width: number, alpha: number): void {
    if (!this.a11yHighContrast) return;
    g.lineStyle(width + 4, COLORS.paper, Math.min(1, alpha));
    g.strokeRect(x, y, w, h);
  }

  /** Ground warning marker for a timed blast; colour + shape encode its attack class. */
  private drawBlastMarker(g: Phaser.GameObjects.Graphics, b: TimedBlast, sim: CombatSim): void {
    const isPlayer = b.source === 'player';
    const progress = Math.max(0, Math.min(1, b.elapsedMs / Math.max(1, b.delayMs)));
    const bx = this.snap2(b.x);
    const by = this.snap2(b.y);
    const rx = Math.max(8, this.snap2(b.radius));
    const ry = Math.max(6, this.snap2(b.radius * 0.42));

    if (isPlayer) {
      // Player paint puddle (cyan) and Chroma Bomb (yellow) keep their original markers.
      const col = b.kind === 'bomb' ? COLORS.yellow : COLORS.cyan;
      g.fillStyle(col, 0.07);
      g.fillRect(bx - rx, by - ry, rx * 2, ry * 2);
      this.hcRectHalo(g, bx - rx, by - ry, rx * 2, ry * 2, 4, 0.9);
      this.warnLine(g, 4, col, 0.5);
      g.strokeRect(bx - rx, by - ry, rx * 2, ry * 2);
      const k = 0.35 + 0.55 * progress;
      g.fillStyle(col, 0.14 * progress);
      g.fillRect(bx - Math.round(rx * k), by - Math.round(ry * k), Math.round(rx * 2 * k), Math.round(ry * 2 * k));
      return;
    }

    const cls: AttackClass = b.attackClass ?? 'normal';
    const style = CLASS_STYLE[cls];
    // Blink near detonation so the timing reads.
    const pulse = progress > 0.72 ? (Math.floor(this.clockMs / 70) % 2 === 0 ? 1 : 0.68) : 1;
    const a = (0.72 + 0.28 * progress) * pulse;

    if (b.kind === 'glob') {
      // Normal glob: green rectangle with a shrinking paper timer box (existing behaviour).
      g.fillStyle(COLORS.green, 0.07 + 0.08 * progress);
      g.fillRect(bx - rx, by - ry, rx * 2, ry * 2);
      this.hcRectHalo(g, bx - rx, by - ry, rx * 2, ry * 2, 4, pulse);
      this.warnLine(g, 4, COLORS.green, 0.55 + 0.25 * progress);
      g.strokeRect(bx - rx, by - ry, rx * 2, ry * 2);
      const inner = 1 - progress * 0.94;
      this.warnLine(g, 2, COLORS.paper, 0.22 + 0.28 * progress);
      g.strokeRect(bx - Math.round(rx * inner), by - Math.round(ry * inner), Math.round(rx * 2 * inner), Math.round(ry * 2 * inner));
      return;
    }

    if (b.kind === 'geyser') {
      // PURPLE: filled ground diamond + dashed rings + inner shrinking timer square.
      fillDiamond(g, bx, by, rx, style.main, (0.10 + 0.16 * progress) * pulse);
      strokeEllipseBlocks(g, bx, by, rx * 0.84, ry * 0.84, 18, this.warnSz(5), style.main, this.warnA(0.75 * a), progress * 2.4);
      strokeEllipseBlocks(g, bx, by, rx * 1.02, ry * 1.02, 16, this.warnSz(4), style.light, this.warnA(0.55 * a), -progress * 1.8);
      const inner = Math.max(0.12, 1 - progress * 0.9);
      const iw = Math.max(4, Math.round((rx * inner) / 2) * 2);
      const ih = Math.max(4, Math.round((ry * inner) / 2) * 2);
      this.hcRectHalo(g, bx - iw, by - ih, iw * 2, ih * 2, 4, pulse);
      this.warnLine(g, 4, style.light, 0.9 * pulse);
      g.strokeRect(bx - iw, by - ih, iw * 2, ih * 2);
      fillDiamond(g, bx, by, 8, style.light, 0.9 * pulse);
      return;
    }

    if (b.kind === 'cross') {
      // PURPLE: square field with X-slash lines growing to the corners.
      const hw = Math.max(10, this.snap2(rx * 0.78));
      const hh = Math.max(8, this.snap2(ry * 0.82));
      g.fillStyle(style.main, (0.09 + 0.14 * progress) * pulse);
      g.fillRect(bx - hw, by - hh, hw * 2, hh * 2);
      this.hcRectHalo(g, bx - hw, by - hh, hw * 2, hh * 2, 4, pulse);
      this.warnLine(g, 4, style.main, (0.72 + 0.28 * progress) * pulse);
      g.strokeRect(bx - hw, by - hh, hw * 2, hh * 2);
      const grow = 0.45 + 0.55 * progress;
      strokeXBlocks(g, bx, by, hw * grow, hh * grow, style.light, this.warnA(0.95 * pulse), this.warnSz(4), 10);
      g.fillStyle(style.light, 0.9 * pulse);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        g.fillRect(bx + sx * hw - (sx > 0 ? 0 : 4), by + sy * hh - (sy > 0 ? 0 : 4), 4, 4);
      }
      return;
    }

    if (b.kind === 'gallery') {
      // YELLOW: low horizontal floor stripe with marching chevrons pointing away from the Curator.
      const boss = sim.enemies.find((e) => e.kind === 'curator' && !e.dead);
      const dir: 1 | -1 = boss && Math.abs(bx - boss.x) > 6 ? (bx >= boss.x ? 1 : -1) : 1;
      const halfW = rx; const h = 22;
      g.fillStyle(style.main, (0.10 + 0.16 * progress) * pulse);
      g.fillRect(bx - halfW, by - h / 2, halfW * 2, h);
      const fillW = Math.round((halfW * 2 * progress) / 2) * 2;
      g.fillStyle(style.light, 0.18 + 0.16 * progress);
      g.fillRect(dir > 0 ? bx - halfW : bx + halfW - fillW, by - h / 2 + 2, fillW, h - 4);
      this.hcRectHalo(g, bx - halfW, by - h / 2, halfW * 2, h, 3, pulse);
      this.warnLine(g, 3, style.main, (0.78 + 0.22 * progress) * pulse);
      g.strokeRect(bx - halfW, by - h / 2, halfW * 2, h);
      const drift = Math.floor(this.clockMs / 90) % 4;
      for (let i = 0; i < 3; i++) {
        const span = halfW * 2 - 30;
        const frac = (i / 3 + drift * 0.04) % 1;
        const cxp = bx - halfW + 15 + (dir > 0 ? frac : 1 - frac) * span;
        strokeChevronBlocks(g, cxp, by, dir, 3, style.light, 0.85 * pulse);
      }
      return;
    }

    if (b.kind === 'colorRain') {
      // PURPLE: square rain marker with inner timer box and falling drop pips.
      const halfW = Math.max(12, this.snap2(rx * 0.72));
      const halfH = Math.max(10, this.snap2(ry * 0.78));
      g.fillStyle(style.main, (0.09 + 0.14 * progress) * pulse);
      g.fillRect(bx - halfW, by - halfH, halfW * 2, halfH * 2);
      this.hcRectHalo(g, bx - halfW, by - halfH, halfW * 2, halfH * 2, 4, pulse);
      this.warnLine(g, 4, style.main, (0.75 + 0.25 * progress) * pulse);
      g.strokeRect(bx - halfW, by - halfH, halfW * 2, halfH * 2);
      const inner = Math.max(0.18, 1 - progress * 0.86);
      const iw = Math.max(4, Math.round((halfW * inner) / 2) * 2);
      const ih = Math.max(4, Math.round((halfH * inner) / 2) * 2);
      this.warnLine(g, 2, style.light, 0.7 * pulse);
      g.strokeRect(bx - iw, by - ih, iw * 2, ih * 2);
      for (let i = 0; i < 3; i++) {
        const dx = this.snap2(bx + (i - 1) * Math.max(10, halfW * 0.52));
        const ph = (progress * 1.5 + i * 0.33) % 1;
        const dy = this.snap2(by - halfH * 0.55 + ph * halfH * 1.05);
        g.fillStyle(style.light, 0.95 * pulse);
        g.fillRect(dx - 3, dy - 4, 6, 10);
        g.fillRect(dx - 1, dy - 8, 2, 4);
      }
      return;
    }

    if (b.kind === 'crescent') {
      // Normal-class slash wave: a waist-height crescent arc that tightens toward the blast point as the timer runs down.
      // (drawFallingBlasts re-draws the same arc over the actors so it stays readable when Rin stands inside the zone.)
      const dir = this.crescentDirAt(b.x, b.y);
      const cx = bx + dir * 6;
      const cy = by - 30;
      const halfH = Math.max(34, Math.round(rx * 0.78));
      const bow = Math.max(14, this.snap2(rx * 0.42));
      const span = Math.max(0.16, 1 - progress * 0.82);
      // floor footprint so the blast zone reads on the ground plane
      g.fillStyle(style.main, (0.08 + 0.1 * progress) * pulse);
      g.fillRect(bx - rx, by - ry, rx * 2, ry * 2);
      this.hcRectHalo(g, bx - rx, by - ry, rx * 2, ry * 2, 3, pulse);
      this.warnLine(g, 3, COLORS.amber, (0.62 + 0.3 * progress) * pulse);
      g.strokeRect(bx - rx, by - ry, rx * 2, ry * 2);
      // dotted shock ring around the landing zone
      strokeEllipseBlocks(g, bx, by, rx, ry, 20, this.warnSz(4), style.main, this.warnA((0.6 + 0.3 * progress) * pulse), progress * 2.2);
      // ghost guide crescent (full size, faint) behind the shrinking bright slash
      strokeCrescentBlocks(g, cx, cy, dir, halfH + 8, bow + 8, 1, 4, COLORS.amber, (0.3 + 0.2 * progress) * pulse);
      // ink underlay → ember → amber → paper core (thick pixel crescent that shrinks with the timer)
      strokeCrescentBlocks(g, cx, cy, dir, halfH * span + 3, bow * span + 3, span, this.warnSz(10), COLORS.ink, 0.72 * pulse);
      strokeCrescentBlocks(g, cx, cy, dir, halfH * span, bow * span, span, this.warnSz(8), COLORS.amber, Math.min(1, (0.9 + 0.1 * progress) * pulse));
      strokeCrescentBlocks(g, cx, cy, dir, halfH * 0.92 * span, bow * 0.74 * span, span, this.warnSz(6), COLORS.orange, Math.min(1, 0.95 * pulse));
      strokeCrescentBlocks(g, cx, cy, dir, halfH * 0.82 * span, bow * 0.48 * span, span, this.warnSz(4), style.light, Math.min(1, 0.98 * pulse));
      // leading-edge notch at the bow apex (where the wave breaks), pulsing faster near detonation
      const apexX = this.snap2(cx + dir * (bow * span + 10));
      const tick = progress > 0.72 ? (Math.floor(this.clockMs / 70) % 2 === 0 ? 12 : 8) : 9;
      g.fillStyle(COLORS.ink, 0.85);
      g.fillRect(apexX - 4, cy - tick - 2, 8, tick * 2 + 4);
      g.fillStyle(style.light, 0.98 * pulse);
      g.fillRect(apexX - 2, cy - tick, 4, tick * 2);
      return;
    }

    // Fallback (future enemy blasts): class-coloured rectangle with shrinking inner timer.
    g.fillStyle(style.main, 0.08 + 0.1 * progress);
    g.fillRect(bx - rx, by - ry, rx * 2, ry * 2);
    this.hcRectHalo(g, bx - rx, by - ry, rx * 2, ry * 2, 4, pulse);
    this.warnLine(g, 4, style.main, (0.6 + 0.3 * progress) * pulse);
    g.strokeRect(bx - rx, by - ry, rx * 2, ry * 2);
    const inner = 1 - progress * 0.94;
    this.warnLine(g, 2, style.light, 0.25 + 0.3 * progress);
    g.strokeRect(bx - Math.round(rx * inner), by - Math.round(ry * inner), Math.round(rx * 2 * inner), Math.round(ry * 2 * inner));
  }

  /** Class-coloured ground windup telegraphs for every enemy move (normal / purple / red / yellow). */
  private drawTelegraph(g: Phaser.GameObjects.Graphics, e: Fighter, moveId: string, def: MoveDef, t: number, sim: CombatSim): void {
    const k = Math.max(0, Math.min(1, t / Math.max(1, def.startup)));
    const dir: 1 | -1 = e.facing;
    // Effective class from the live attack runtime so Sunder-converted RED → PURPLE casts draw in violet.
    const cls: AttackClass = e.attack?.attackClass ?? def.attackClass ?? 'normal';
    const style = CLASS_STYLE[cls];
    const hc = this.a11yHighContrast;
    const pulse = k > 0.68 && Math.floor(this.clockMs / 90) % 2 === 0 ? 0.72 : 1;
    // High-contrast accessibility: thicker + brighter line work, bigger dots and paper-white halos.
    const block = (size: number): number => (hc ? size + 2 : size);
    const alpha = (a: number): number => (hc ? Math.min(1, a * 1.45) : a);
    const line = (w: number, c: number, a: number): void => this.warnLine(g, w, c, a);

    const drawRectWarn = (cx: number, cy: number, w: number, h: number, col: number, opts: { light?: number; chevrons?: boolean; big?: boolean; radial?: boolean; forceChevrons?: boolean } = {}): void => {
      const sw = Math.max(8, Math.round(w / 2) * 2);
      const sh = Math.max(8, Math.round(h / 2) * 2);
      const x = this.snap2(cx - sw / 2);
      const y = this.snap2(cy - sh / 2);
      const light = opts.light ?? COLORS.paper;
      const edge = hc ? 6 : 4;
      g.fillStyle(col, ((opts.big ? 0.13 : 0.09) + 0.11 * k) * pulse + (hc ? 0.04 : 0));
      g.fillRect(x, y, sw, sh);
      // progress sweep: forward from the attacker, or outward from the center for radial both-sides moves
      const fillW = Math.round((sw * k) / 2) * 2;
      g.fillStyle(light, (0.10 + 0.15 * k) * pulse + (hc ? 0.06 : 0));
      if (opts.radial) {
        const fx0 = this.snap2(x + (sw - fillW) / 2);
        g.fillRect(fx0, y, fillW, sh);
        if (fillW > 4 && fillW < sw - 4) {
          g.fillStyle(light, (hc ? 0.85 : 0.55) * pulse);
          g.fillRect(fx0 - edge, y, edge, sh);
          g.fillRect(fx0 + fillW, y, edge, sh);
        }
      } else {
        g.fillRect(dir > 0 ? x : x + sw - fillW, y, fillW, sh);
        if (fillW > 4 && fillW < sw - 4) {
          g.fillStyle(light, (hc ? 0.85 : 0.55) * pulse);
          g.fillRect(dir > 0 ? x + fillW - edge : x + sw - fillW, y, edge, sh);
        }
      }
      this.hcRectHalo(g, x, y, sw, sh, 4, pulse);
      line(4, col, (0.64 + 0.3 * k) * pulse);
      g.strokeRect(x, y, sw, sh);
      if (opts.big) {
        line(2, light, (0.42 + 0.35 * k) * pulse);
        g.strokeRect(x + 6, y + 6, sw - 12, sh - 12);
      }
      if (opts.chevrons && (sw >= 80 || opts.forceChevrons)) {
        const n = sw >= 240 ? 4 : sw >= 140 ? 3 : sw >= 80 ? 2 : 1;
        const cyMid = y + Math.round(sh / 4) * 2;
        const slide = (Math.floor(this.clockMs / 100) % 3) * 3;
        const chevAlpha = (0.5 + 0.32 * k) * pulse;
        if (opts.radial) {
          // mirrored chevrons marching outward on both sides
          const perSide = Math.max(1, Math.round(n / 2));
          for (const side of [-1, 1] as const) {
            for (let i = 0; i < perSide; i++) {
              const frac = (i + 0.5) / perSide;
              const px = x + sw / 2 + side * (14 + frac * (sw / 2 - 28));
              strokeChevronBlocks(g, px + side * slide, cyMid, side, 3, light, chevAlpha);
            }
          }
        } else {
          for (let i = 0; i < n; i++) {
            const frac = (i + 0.5) / n;
            const px = dir > 0 ? x + 16 + frac * (sw - 32) : x + sw - 16 - frac * (sw - 32);
            strokeChevronBlocks(g, px + dir * slide, cyMid, dir, 3, light, chevAlpha);
          }
        }
      }
    };

    switch (moveId) {
      case 'dull_swing':
        drawRectWarn(e.x + dir * def.offset, e.y, def.width, 54, COLORS.red, { light: COLORS.paper });
        break;
      case 'gilded_slam':
        drawRectWarn(e.x + dir * def.offset, e.y, def.width, 52, COLORS.orange, { light: COLORS.yellow });
        break;
      case 'can_crusher':
        // RED guard-breaker (violet when Sunder surfaces it as a Roll-Breaker): wide hot front cone/rect.
        drawRectWarn(e.x + dir * def.offset, e.y, def.width + 12, def.depth, style.main, { light: style.light, chevrons: true, big: true });
        break;
      case 'fault_line': {
        // RED guard-breaker: long fault lane with a bright crack running down the middle.
        drawRectWarn(e.x + dir * def.offset, e.y, def.width, def.depth, style.main, { light: style.light, chevrons: true, big: true });
        const x0 = this.snap2(e.x + dir * 18);
        const x1 = this.snap2(e.x + dir * (def.offset + def.width / 2 - 10));
        const segs = 9;
        for (let i = 0; i <= segs; i++) {
          if (i / segs > 0.12 + k * 0.88) break;
          const px = this.snap2(x0 + ((x1 - x0) * i) / segs);
          const py = this.snap2(e.y + (i % 2 === 0 ? -8 : 8));
          g.fillStyle(COLORS.ink, 0.7);
          g.fillRect(px - 6, py - 6, 12, 12);
          g.fillStyle(style.light, 0.9 * pulse);
          g.fillRect(px - 4, py - 4, 8, 8);
        }
        break;
      }
      case 'verdict':
        // RED guard-breaker: huge front slam zone with a bright inner core.
        drawRectWarn(e.x + dir * def.offset, e.y, def.width, def.depth, style.main, { light: style.light, chevrons: true, big: true });
        line(3, style.light, (0.5 + 0.35 * k) * pulse);
        g.strokeRect(this.snap2(e.x + dir * def.offset - 64), this.snap2(e.y - 46), 128, 92);
        break;
      case 'slide_sweep': {
        // YELLOW jump-only: low gold forward lane.
        const len = (def.moveSpeed ?? 560) * (def.active / 1000) + 72;
        drawRectWarn(e.x + dir * (24 + len / 2), e.y, len, 52, COLORS.classGold, { light: COLORS.classGoldLight, chevrons: true });
        break;
      }
      case 'rusher_dash': {
        const len = (def.moveSpeed ?? 600) * (def.active / 1000) + 44;
        drawRectWarn(e.x + dir * (20 + len / 2), e.y, len, 52, COLORS.magenta, { chevrons: true });
        break;
      }
      case 'neon_dash': {
        const len = (def.moveSpeed ?? 600) * (def.active / 1000) + 44;
        drawRectWarn(e.x + dir * (20 + len / 2), e.y, len, 52, COLORS.green, { chevrons: true });
        break;
      }
      case 'boss_sweep':
        drawRectWarn(e.x + dir * def.offset, e.y, def.width, def.depth + 8, COLORS.orange, { chevrons: true });
        break;
      case 'boss_charge': {
        const len = (def.moveSpeed ?? 800) * (def.active / 1000);
        const x0 = e.x + dir * 30; let x1 = x0 + dir * len;
        x1 = Math.max(40, Math.min(1240, x1));
        drawRectWarn((x0 + x1) / 2, e.y, Math.abs(x1 - x0), 64, COLORS.magenta, { chevrons: true });
        break;
      }
      // ── second basics & Warden signatures ──────────────────────────────────
      case 'dull_ram':
        // Normal: short, quick shoulder ram — compact amber box with a forward chevron (offset 30, width 66).
        drawRectWarn(e.x + dir * def.offset, e.y, def.width, 56, COLORS.amber, { light: COLORS.paper, chevrons: true, forceChevrons: true });
        break;
      case 'rusher_rip': {
        // Normal: close riposte — tight box with a bright rising slash line inside (offset 38, width 76).
        drawRectWarn(e.x + dir * def.offset, e.y, def.width, 58, COLORS.magenta, { light: COLORS.paper });
        const x0 = this.snap2(e.x + dir * (def.offset - def.width / 2 + 6));
        const x1 = this.snap2(e.x + dir * (def.offset + def.width / 2 - 6));
        const yA = this.snap2(e.y + 14);
        const yB = this.snap2(e.y - 18);
        const segs = 8;
        for (let i = 0; i <= segs; i++) {
          if (i / segs > 0.2 + k * 0.8) break;
          const px = this.snap2(x0 + ((x1 - x0) * i) / segs);
          const py = this.snap2(yA + ((yB - yA) * i) / segs);
          g.fillStyle(COLORS.ink, 0.85);
          g.fillRect(px - 5, py - 5, 10, 10);
          g.fillStyle(i >= segs - 1 ? COLORS.paper : COLORS.cyan, 0.95 * pulse);
          g.fillRect(px - 3, py - 3, 6, 6);
        }
        break;
      }
      case 'spitter_whip': {
        // Normal: mid-range hose lash — wide green box plus a curved lash line sweeping across it (offset 60, width 118).
        drawRectWarn(e.x + dir * def.offset, e.y, def.width, 58, COLORS.green, { light: COLORS.paper, chevrons: true });
        const cx0 = this.snap2(e.x + dir * 10);
        const cx1 = this.snap2(e.x + dir * (def.offset + def.width / 2 - 4));
        const segs = 10;
        for (let i = 0; i <= segs; i++) {
          if (i / segs > 0.15 + k * 0.85) break;
          const tp = i / segs;
          const px = this.snap2(cx0 + (cx1 - cx0) * tp);
          const py = this.snap2(e.y - 10 - Math.sin(tp * Math.PI) * 22 + (tp - 0.5) * 14);
          g.fillStyle(COLORS.ink, 0.85);
          g.fillRect(px - 5, py - 5, 10, 10);
          g.fillStyle(i % 3 === 0 ? COLORS.paper : COLORS.green, (0.75 + 0.2 * k) * pulse);
          g.fillRect(px - 3, py - 3, 6, 6);
        }
        break;
      }
      case 'gilded_stomp': {
        // Normal radial: double box around Gilded + expanding ground ring on both sides (offset 0, width 232, depth 124).
        drawRectWarn(e.x, e.y, def.width, def.depth, COLORS.orange, { light: COLORS.yellow, chevrons: true, radial: true, big: true });
        const rx = Math.round(def.width / 2);
        const grow = 0.42 + 0.58 * k;
        strokeEllipseBlocks(g, e.x, e.y + 4, rx * grow, rx * 0.42 * grow, 26, block(5), COLORS.orange, alpha(0.75 + 0.2 * k), k * 1.6);
        strokeEllipseBlocks(g, e.x, e.y + 4, rx * 0.7 * grow, rx * 0.29 * grow, 18, block(4), COLORS.yellow, alpha(0.7 * pulse), -k * 1.2);
        break;
      }
      case 'boss_backhand': {
        // Normal radial: wide both-sides backhand sweep — radial box + heavy arcs over both shoulders (offset 0, width 236).
        drawRectWarn(e.x, e.y, def.width, def.depth, COLORS.orange, { light: COLORS.paper, chevrons: true, radial: true, big: true });
        const rx = Math.round(def.width / 2);
        const sweep = 0.35 + 0.65 * k;
        for (const side of [-1, 1] as const) {
          for (let i = 0; i < 7; i++) {
            if (i / 7 > sweep) break;
            const ang = -1.25 + (2.5 * i) / 6;
            const px = this.snap2(e.x + side * Math.cos(ang) * rx * 0.94);
            const py = this.snap2(e.y - 44 - Math.sin(ang) * 52);
            g.fillStyle(COLORS.ink, 0.8);
            g.fillRect(px - 5, py - 5, 10, 10);
            g.fillStyle(i % 2 === 0 ? COLORS.orange : COLORS.paper, (0.72 + 0.2 * k) * pulse);
            g.fillRect(px - 3, py - 3, 6, 6);
          }
        }
        break;
      }
      case 'warden_toll': {
        // YELLOW jump-only: radial double ring around the Warden of Iron — pulsing gold; jump is the only answer (width 250).
        const rx = Math.round(def.width / 2);
        const beat = Math.floor(this.clockMs / (110 + (1 - k) * 180)) % 2;
        const strong = 1 - k > 0.25 ? beat : 1;
        g.fillStyle(COLORS.classGold, (0.08 + 0.12 * k + 0.05 * strong) * pulse);
        g.fillRect(this.snap2(e.x - rx), this.snap2(e.y - rx * 0.42), rx * 2, Math.round((rx * 0.84) / 2) * 2);
        strokeEllipseBlocks(g, e.x, e.y + 4, rx, rx * 0.42, 30, block(6), COLORS.ink, 0.6, 0);
        strokeEllipseBlocks(g, e.x, e.y + 4, rx, rx * 0.42, 30, block(4), COLORS.classGold, alpha(0.82 + 0.18 * strong), k * 1.2);
        strokeEllipseBlocks(g, e.x, e.y + 4, rx * 0.74, rx * 0.31, 22, block(5), COLORS.classGoldLight, alpha(0.85 * pulse), -k * 1.4);
        strokeEllipseBlocks(g, e.x, e.y + 4, rx * 0.46, rx * 0.19, 16, block(4), COLORS.classGold, alpha(0.7 + 0.25 * strong), k * 1.8);
        // gold outward chevrons at the ring's left and right edges
        for (const side of [-1, 1] as const) {
          strokeChevronBlocks(g, e.x + side * (rx * (0.42 + 0.4 * k)), e.y - 12, side, 3, COLORS.classGoldLight, alpha(0.62 + 0.32 * k));
          strokeChevronBlocks(g, e.x + side * (rx * (0.54 + 0.4 * k)), e.y - 12, side, 3, COLORS.paper, alpha(0.35 + 0.35 * k));
        }
        fillDiamond(g, e.x, e.y - 6, 10, COLORS.classGoldLight, 0.9 * pulse);
        fillDiamond(g, e.x, e.y - 6, 5, COLORS.ink, 0.95);
        break;
      }
      case 'neon_crescent': {
        // Normal: forward lane from Neon Rusher to the blast point + faint crescent notch at the target.
        const tx = this.snap2(e.attack?.targetX ?? Math.max(ARENA_MIN_X + 36, Math.min(ARENA_MAX_X - 36, e.x + dir * 150)));
        const ty = this.snap2(e.attack?.targetY ?? e.y);
        const sx = this.snap2(e.x + dir * 22);
        const laneLen = Math.max(24, Math.abs(tx - sx));
        const laneX = dir > 0 ? sx : tx;
        const laneH = 28;
        g.fillStyle(COLORS.green, (0.1 + 0.12 * k) * pulse);
        g.fillRect(laneX, ty - laneH / 2, laneLen, laneH);
        this.hcRectHalo(g, laneX, ty - laneH / 2, laneLen, laneH, 4, pulse);
        line(4, COLORS.green, (0.68 + 0.28 * k) * pulse);
        g.strokeRect(laneX, ty - laneH / 2, laneLen, laneH);
        const drift = (this.clockMs / 90) % 1;
        for (let i = 0; i < 4; i++) {
          const frac = (i / 4 + drift / 4) % 1;
          const px = this.snap2(sx + dir * frac * laneLen);
          g.fillStyle(COLORS.ink, 0.72);
          g.fillRect(px - 5, ty - 11, 10, 22);
          g.fillStyle(i === 0 ? COLORS.paper : COLORS.amber, (0.6 + 0.3 * k) * pulse);
          g.fillRect(px - 3, ty - 9, 6, 18);
        }
        // faint crescent notch where the slash wave bursts (drawBlastMarker draws the live timed crescent on top)
        strokeCrescentBlocks(g, tx, ty - 28, dir, 34, 18, 1, block(6), COLORS.green, alpha(0.42 + 0.2 * k));
        strokeCrescentBlocks(g, tx, ty - 28, dir, 29, 11, 1, block(4), COLORS.amber, alpha(0.52 + 0.25 * k));
        strokeChevronBlocks(g, this.snap2(sx + dir * Math.max(18, laneLen * 0.5)), ty, dir, 3, COLORS.green, 0.6 + 0.3 * k);
        break;
      }
      case 'spark_flurry': {
        // RED guard-breaker (violet under Sunder): fast forward lane with slash ticks — clear class read.
        const len = Math.max(def.width, (def.moveSpeed ?? 720) * (def.active / 1000) + def.width);
        drawRectWarn(e.x + dir * (14 + len / 2), e.y, len, 58, style.main, { light: style.light, chevrons: true, big: true });
        const ticks = 5;
        for (let i = 0; i < ticks; i++) {
          const frac = (i + 0.5) / ticks;
          if (frac > 0.25 + k * 0.85) continue;
          const px = this.snap2(e.x + dir * (18 + frac * (len - 36)));
          const py = this.snap2(e.y + (i % 2 === 0 ? -10 : 10));
          g.fillStyle(COLORS.ink, 0.8);
          g.fillRect(px - 3, py - 12, 6, 24);
          g.fillStyle(i % 2 === 0 ? style.main : style.light, (0.7 + 0.3 * k) * pulse);
          g.fillRect(px - 1, py - 10, 2, 20);
        }
        break;
      }
      case 'sticky_geyser': {
        // PURPLE roll-breaker: target circle marker at the geyser blast spot.
        const tx = this.snap2(e.attack?.targetX ?? Math.max(ARENA_MIN_X + 36, Math.min(ARENA_MAX_X - 36, e.x + dir * 140)));
        const ty = this.snap2(e.attack?.targetY ?? e.y);
        strokeDottedLink(g, e.x + dir * 20, e.y - 44, tx, ty - 10, COLORS.classViolet, alpha(0.55 + 0.3 * k), 6, block(4));
        strokeEllipseBlocks(g, tx, ty, 78, 32, 20, block(6), COLORS.classViolet, alpha(0.85 * pulse), k * 2.4);
        strokeEllipseBlocks(g, tx, ty, 62, 25, 14, block(4), COLORS.classVioletLight, alpha(0.85 * pulse), -k * 1.8);
        fillDiamond(g, tx, ty, 12, COLORS.classVioletLight, 0.85 * pulse);
        fillDiamond(g, tx, ty, 6, COLORS.ink, 0.95);
        break;
      }
      case 'neon_cross': {
        // PURPLE roll-breaker: diamond/square target marker with pre-drawn X slashes.
        const tx = this.snap2(e.attack?.targetX ?? Math.max(ARENA_MIN_X + 36, Math.min(ARENA_MAX_X - 36, e.x + dir * 140)));
        const ty = this.snap2(e.attack?.targetY ?? e.y);
        strokeDottedLink(g, e.x + dir * 20, e.y - 44, tx, ty - 10, COLORS.classViolet, alpha(0.55 + 0.3 * k), 6, block(4));
        strokeEllipseBlocks(g, tx, ty, 82, 32, 18, block(4), COLORS.classViolet, alpha(0.55 + 0.3 * k), k * 2, 3);
        strokeXBlocks(g, tx, ty, 56, 24, COLORS.classViolet, alpha(0.9 * pulse), block(4), 10);
        strokeXBlocks(g, tx, ty, 34, 15, COLORS.classVioletLight, alpha(0.95 * pulse), block(4), 12);
        fillDiamond(g, tx, ty, 10, COLORS.classVioletLight, 0.9 * pulse);
        fillDiamond(g, tx, ty, 5, COLORS.ink, 0.95);
        break;
      }
      case 'color_rain': {
        // PURPLE roll-breaker: vertical sky-drop lines above each timed rain marker.
        for (const b of sim.blasts) {
          if (b.source !== 'enemy' || b.kind !== 'colorRain') continue;
          const bx = this.snap2(b.x); const by = this.snap2(b.y);
          const top = Math.max(170, by - 300);
          for (let yy = top; yy < by - 30; yy += 28) {
            const shimmer = (Math.floor(this.clockMs / 70 + yy / 14) % 2) * 8;
            g.fillStyle(COLORS.classViolet, alpha(0.3 + 0.3 * k));
            g.fillRect(bx - 2, yy + shimmer, 4, 12);
            g.fillStyle(COLORS.classVioletLight, alpha(0.4 + 0.3 * k));
            g.fillRect(bx - 3, yy + shimmer + 10, 6, 4);
          }
          fillDiamond(g, bx, by, 12, COLORS.classVioletLight, 0.85 * pulse);
          fillDiamond(g, bx, by, 6, COLORS.ink, 0.95);
        }
        break;
      }
      case 'gallery_sweep': {
        // YELLOW jump-only: low gold lane stripe from the boss along the wave path.
        const gal = sim.blasts.find((b) => b.source === 'enemy' && b.kind === 'gallery');
        const laneY = this.snap2(gal?.y ?? e.y);
        const startX = this.snap2(e.x + dir * 66);
        const len = 360;
        const x = dir > 0 ? startX : startX - len;
        g.fillStyle(COLORS.classGold, (0.08 + 0.09 * k) * pulse);
        g.fillRect(x, laneY - 12, len, 24);
        this.hcRectHalo(g, x, laneY - 12, len, 24, 3, pulse);
        line(3, COLORS.classGold, (0.55 + 0.3 * k) * pulse);
        g.strokeRect(x, laneY - 12, len, 24);
        const drift = (this.clockMs / 700) % 1;
        for (let i = 0; i < 4; i++) {
          const tpos = (i / 4 + drift) % 1;
          const cx = startX + dir * (24 + tpos * (len - 48));
          strokeChevronBlocks(g, cx, laneY, dir, 3, COLORS.classGoldLight, 0.65 + 0.25 * k);
        }
        break;
      }
      default:
        // Safety net for any future classed melee move: class-coloured front rectangle.
        if (cls !== 'normal' && def.width > 0) {
          drawRectWarn(e.x + dir * def.offset, e.y, def.width, Math.max(44, def.depth), style.main, { light: style.light, chevrons: true });
        }
        break;
    }
  }

  // ── overlay layer (health strips, diegetic defense, class badges, entry FX, warnings) ──

  private drawActorsOverlay(sim: CombatSim): void {
    const g = this.airFx;
    this.drawPlayerGuard(g, sim);
    this.drawPlayerEmberFx(g, sim);
    const platesUsed = new Set<number>();
    for (const e of sim.enemies) {
      if (e.dead || e.state === 'spawn') continue;
      const variant = enemyVariantFor(e);
      const height = PIXEL_HEIGHT[baseKindOf(variant)];
      const topY = this.snap2(e.y - e.z - height - 12);
      const w = e.elite || e.isBoss ? 54 : 32;
      // Simple health strip for non-boss enemies (strong enemies no longer carry a second HUD poise bar).
      if (!e.isBoss && (e.hp < e.maxHp || e.elite)) {
        const x = this.snap2(e.x - w / 2);
        g.fillStyle(COLORS.ink, 0.9);
        g.fillRect(x - 2, topY - 2, w + 4, 8);
        g.fillStyle(e.elite ? COLORS.yellow : COLORS.magenta, 1);
        g.fillRect(x, topY, Math.max(0, Math.round((w * Math.max(0, e.hp / e.maxHp)) / 2) * 2), 4);
      }
      // Strong enemies: diegetic poise shards / golden shell / broken fragments around the torso.
      if (e.poiseMax > 0) this.drawEnemyPoise(g, e);
      // Windup class badge above the strip: normal / roll-breaker (X) / guard-breaker (!) / jump-only (^).
      if (e.state === 'attack' && e.attack && e.attack.t < e.attack.def.startup) {
        // Badge follows the live attack's effective class (Sunder can flip RED → PURPLE).
        const cls: AttackClass = e.attack.attackClass ?? e.attack.def.attackClass ?? 'normal';
        this.drawClassBadge(g, this.snap2(e.x), this.snap2(topY - 24), cls, e.attack.t / Math.max(1, e.attack.def.startup));
      }
      // Champion nameplate (Warden of Iron / Warden of Sparks / Ascendant Curator) sits one row above the class badge.
      if (e.warden || (e.ascendant && e.isBoss)) {
        platesUsed.add(e.id);
        this.drawChampionPlate(g, e, topY - 58);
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
    for (const [id, t] of this.wardenPlates) {
      if (!platesUsed.has(id)) t.setVisible(false);
    }
    this.drawEntryFx(g, sim);
  }

  /** Champion nameplate above a Warden / Ascendant Curator: dark backing plate, bone/gold Silkscreen text + diamond crest. */
  private drawChampionPlate(g: Phaser.GameObjects.Graphics, e: Fighter, cyRaw: number): void {
    const label = e.warden ? WARDEN_NAMES[e.warden].toUpperCase() : 'ASCENDANT CURATOR';
    const textHex = e.warden === 'iron' ? '#f2d79a' : e.warden === 'sparks' ? '#f1ece2' : '#ffd9a0';
    const accent = e.warden === 'iron' ? COLORS.classGold : e.warden === 'sparks' ? COLORS.cyan : COLORS.orange;
    const edge = e.warden === 'iron' ? COLORS.classGold : e.warden === 'sparks' ? COLORS.paper : COLORS.orange;
    let text = this.wardenPlates.get(e.id);
    if (!text) {
      text = this.add.text(0, 0, label, {
        fontFamily: FONT, fontStyle: 'normal', fontSize: '10px', color: textHex,
        stroke: '#080c17', strokeThickness: 3,
      }).setOrigin(0.5, 0.5).setDepth(9012).setVisible(false);
      this.wardenPlates.set(e.id, text);
    }
    if (text.text !== label) text.setText(label);
    text.setColor(textHex);
    text.setVisible(true);
    const tw = Math.ceil(text.width || label.length * 7);
    const halfW = Math.ceil(tw / 2) + 14;
    // Keep the plate inside the stage even when the champion hugs an arena edge.
    const cx = this.snap2(Math.max(halfW + 6, Math.min(VIEW_W - halfW - 6, e.x)));
    const cy = this.snap2(Math.max(40, cyRaw));
    text.setPosition(cx + 4, cy);
    const halfH = 9;
    // dark die-cut backing (2 px corner notches)
    g.fillStyle(COLORS.ink, 0.92);
    g.fillRect(cx - halfW + 2, cy - halfH, halfW * 2 - 4, halfH * 2);
    g.fillRect(cx - halfW, cy - halfH + 2, halfW * 2, halfH * 2 - 4);
    // bone/gold frame lines
    g.fillStyle(edge, 0.95);
    g.fillRect(cx - halfW + 4, cy - halfH, halfW * 2 - 8, 2);
    g.fillRect(cx - halfW + 4, cy + halfH - 2, halfW * 2 - 8, 2);
    g.fillRect(cx - halfW, cy - halfH + 4, 2, halfH * 2 - 8);
    g.fillRect(cx + halfW - 2, cy - halfH + 4, 2, halfH * 2 - 8);
    // diamond crest at the left of the plate
    const ex = cx - halfW + 8;
    fillDiamond(g, ex, cy, 7, COLORS.ink, 0.95);
    fillDiamond(g, ex, cy, 5, accent, 1);
    fillDiamond(g, ex, cy, 2, COLORS.paper, 1);
  }

  /**
   * Ember Ward + Cinder Pact gauntlet layer (drawn over actors in airFx):
   *  - Ember Ward: one hovering pixel ember per stored Ember (live sim.ember), beside Rin's lead gauntlet.
   *  - Cinder Pact: flickering ember pigment tongues on the gauntlet, rising ember motes, and a pulsing
   *    "ready" sigil ring that disappears once the once-per-room burst is spent (pigment/motes persist).
   */
  private drawPlayerEmberFx(g: Phaser.GameObjects.Graphics, sim: CombatSim): void {
    const p = sim.player;
    if (p.dead) return;
    const t = this.clockMs;
    const ga = this.gauntletPos(sim);

    // ── Cinder Pact gauntlet pigment ───────────────────────────────────────
    if (sim.cinderPact) {
      const beat = Math.floor(t / 130) % 4;
      // flame tongues licking up from the gauntlet (minor / tall / minor + slight lateral sway)
      this.drawEmberTongue(g, ga.x - ga.facing * 8, ga.y - 4, [10, 14, 12, 8][beat]!, beat % 2 === 0 ? 0 : -2 * ga.facing);
      this.drawEmberTongue(g, ga.x + ga.facing * 2, ga.y - 6, [16, 12, 18, 14][beat]!, beat % 2 === 0 ? 2 * ga.facing : 0);
      this.drawEmberTongue(g, ga.x + ga.facing * 10, ga.y - 2, [8, 12, 10, 14][(beat + 1) % 4]!, (beat + 1) % 2 === 0 ? 2 * ga.facing : 0);
      // ember rim ticks hugging the fist edges so the pigment stays legible in freeze frames
      const rimPulse = Math.floor(t / 170) % 2 === 0;
      g.fillStyle(COLORS.ink, 0.9);
      g.fillRect(ga.x - ga.facing * 14 - 2, ga.y + 2, 8, 8);
      g.fillRect(ga.x + ga.facing * 10 - 2, ga.y - 4, 8, 8);
      g.fillStyle(rimPulse ? COLORS.emberGold : COLORS.ember, 0.95);
      g.fillRect(ga.x - ga.facing * 14, ga.y + 4, 4, 4);
      g.fillRect(ga.x + ga.facing * 10, ga.y - 2, 4, 4);
      // rising ember motes: deterministic from frame time (~230 ms cycle per lane; reduced-FX keeps one lane)
      const moteCount = this.a11yReducedFx ? 1 : 2;
      const period = 230;
      for (let i = 0; i < moteCount; i++) {
        const u = ((t + (i * period) / moteCount) % period) / period;
        const wobble = Math.round(Math.sin(t / 190 + i * 2.1) * 3);
        const mx = this.snap2(ga.x + (i === 0 ? -1 : 1) * (6 + u * 10) + wobble);
        const my = this.snap2(ga.y - 8 - u * 38);
        const a = Math.max(0, 1 - u) * (1 - u * 0.25);
        const sz = u < 0.3 ? 6 : u < 0.68 ? 4 : 2;
        g.fillStyle(COLORS.ink, 0.8 * a);
        g.fillRect(mx - sz / 2 - 2, my - sz / 2 - 2, sz + 4, sz + 4);
        g.fillStyle(u < 0.45 ? COLORS.emberGold : COLORS.ember, a);
        g.fillRect(mx - sz / 2, my - sz / 2, sz, sz);
        if (u < 0.3) { g.fillStyle(COLORS.classGoldLight, a); g.fillRect(mx - 1, my - 1, 2, 2); }
      }
      // "Ready" sigil: pulsing ember-gold ring around the gauntlet, gone once the room's burst is spent.
      if (!sim.cinderPactUsed) {
        const pulse = Math.floor(t / 280) % 2;
        const rr = 22 + pulse * 2;
        const spin = t / 1300;
        strokeEllipseBlocks(g, ga.x, ga.y, rr, rr, 8, 8, COLORS.ink, 0.85, spin);
        strokeEllipseBlocks(g, ga.x, ga.y, rr, rr, 8, 4, pulse ? COLORS.emberGold : COLORS.amber, 0.96, spin);
        strokeEllipseBlocks(g, ga.x, ga.y, rr - 8, rr - 8, 4, 4, COLORS.classGoldLight, 0.9, -spin * 1.6);
      }
    }

    // ── Ember Ward embers (up to sim.ember) ────────────────────────────────
    const n = Math.max(0, Math.min(8, Math.floor(sim.ember)));
    for (let i = 0; i < n; i++) {
      const slot = this.emberSlotPos(sim, i);
      const bob = Math.round(Math.sin(t / 260 + i * 1.9) * 3);
      const sway = Math.round(Math.cos(t / 340 + i * 2.3) * 2);
      const ex = this.snap2(slot.x + sway);
      const ey = this.snap2(slot.y + bob);
      const pop = i === n - 1 && this.emberGainMs > 0 ? 2 : 0;
      const flick = Math.floor(t / 130 + i * 2) % 4;
      // flame lick behind the gem (flickers height + sideways tip)
      const lickH = [6, 10, 8, 4][flick]! + pop;
      const lickSway = [0, 0, 2, -2][flick]! * slot.facing;
      g.fillStyle(COLORS.ink, 0.95);
      g.fillRect(ex - 4 + lickSway, ey - 6 - pop - lickH, 8, lickH + 2);
      g.fillStyle(COLORS.ember, 1);
      g.fillRect(ex - 2 + lickSway, ey - 4 - pop - lickH, 4, lickH + 2);
      g.fillStyle(COLORS.classGoldLight, 0.96);
      g.fillRect(ex - 2 + lickSway, ey - 4 - pop - lickH, 2, Math.max(2, Math.floor(lickH * 0.45) / 2 * 2));
      // soft warm halo (blocky diamond, flat alpha) keeps the ember readable on dark floors
      fillDiamond(g, ex, ey, 11 + pop, COLORS.ember, 0.13);
      // ink outline → ember-orange body → ember-gold → gold-white hot core
      fillDiamond(g, ex, ey, 8 + pop, COLORS.ink, 0.96);
      fillDiamond(g, ex, ey, 6 + pop, COLORS.ember, 1);
      fillDiamond(g, ex, ey - 2, 4 + pop, COLORS.emberGold, 1);
      fillDiamond(g, ex, ey - 2, 2 + pop, COLORS.classGoldLight, 1);
      g.fillStyle(COLORS.emberHot, 1);
      g.fillRect(ex - 2, ey - 4 - pop, 4, 4);
    }
  }

  /**
   * Diegetic guard meter around Rin:
   *  - guarding: 6 chunky arc segments around the torso (cyan → gold → pulsing red as stagger climbs, gone as it fills)
   *  - guardBroken: the ring shatters outward in red/paper shards
   *  - not guarding but stagger remains: a small cracked shield icon beside Rin fading with the stagger
   */
  private drawPlayerGuard(g: Phaser.GameObjects.Graphics, sim: CombatSim): void {
    const p = sim.player;
    if (p.dead) return;
    const stagger = Math.max(0, Math.min(GUARD_STAGGER_MAX, sim.guardStagger));
    const cx = this.snap2(p.x);
    const cy = this.snap2(p.y - p.z - 60);
    const rx = 60; const ry = 22;

    if (p.state === 'guardBroken') {
      const k = 1 - Math.max(0, Math.min(1, p.stateMs / GUARD_BREAK_MS));
      const alpha = Math.max(0, 1 - k * 0.85);
      const flash = k < 0.3;
      for (let i = 0; i < 12; i++) {
        const ang = (Math.PI * 2 * i) / 12 + 0.26;
        const dist = 1 + k * 1.9;
        const px = this.snap2(cx + Math.cos(ang) * rx * dist * 1.12);
        const py = this.snap2(cy + Math.sin(ang) * ry * dist + k * k * 54);
        const sz = i % 2 === 0 ? 8 : 6;
        g.fillStyle(COLORS.ink, 0.85 * alpha);
        g.fillRect(px - sz / 2 - 2, py - sz / 2 - 2, sz + 4, sz + 4);
        g.fillStyle(i % 3 === 0 ? COLORS.classRed : flash ? COLORS.paper : COLORS.red, alpha);
        g.fillRect(px - sz / 2, py - sz / 2, sz, sz);
      }
      if (k < 0.35) {
        g.lineStyle(4, COLORS.classRed, 0.85 * (1 - k / 0.35));
        g.strokeEllipse(cx, cy, rx * 2.1, ry * 2.1);
      }
      return;
    }

    if (p.state === 'guard') {
      const integrity = Math.max(0, Math.min(1, 1 - stagger / GUARD_STAGGER_MAX));
      const fresh = sim.guardFreshMs > 0;
      const hitFlash = this.guardFlashMs > 0;
      const pulse = Math.floor(this.clockMs / 110) % 2 === 0;
      const col = fresh ? (pulse ? COLORS.paper : COLORS.yellow)
        : stagger >= 70 ? (pulse ? COLORS.classRed : 0xff9aa6)
        : stagger >= 40 ? COLORS.amber : COLORS.cyan;
      const segs = 6;
      const filled = integrity * segs;
      for (let s = 0; s < segs; s++) {
        const mid = -Math.PI / 2 + (Math.PI * 2 * s) / segs;
        const halfSpan = (Math.PI * 2 / segs) * 0.37;
        const segFill = Math.max(0, Math.min(1, filled - s));
        if (segFill <= 0.02) continue;
        const blocks = 4;
        for (let j = 0; j < blocks; j++) {
          const tp = j / (blocks - 1);
          if (segFill < 1 && tp > segFill + 0.06) continue;
          const ang = mid - halfSpan + halfSpan * 2 * tp;
          const px = this.snap2(cx + Math.cos(ang) * rx);
          const py = this.snap2(cy + Math.sin(ang) * ry);
          const sz = j === 1 || j === 2 ? 8 : 6;
          g.fillStyle(COLORS.ink, 0.92);
          g.fillRect(px - sz / 2 - 2, py - sz / 2 - 2, sz + 4, sz + 4);
          g.fillStyle(hitFlash ? COLORS.white : col, 0.96);
          g.fillRect(px - sz / 2, py - sz / 2, sz, sz);
          if (segFill < 1 && j === 1) {
            g.fillStyle(COLORS.ink, 0.95);
            g.fillRect(px - 2, py - 2, 4, 4);
          }
        }
      }
      // Critical-stagger ember orbiting just outside the ring.
      if (stagger >= 70) {
        const ang = -Math.PI / 2 + Math.PI * (pulse ? 0.5 : 1.5);
        g.fillStyle(COLORS.classRed, 0.95);
        g.fillRect(this.snap2(cx + Math.cos(ang) * (rx + 10)) - 3, this.snap2(cy + Math.sin(ang) * (ry + 12)) - 3, 6, 6);
      }
      return;
    }

    // Not guarding: lingering stagger decays as a small cracked shield icon beside Rin.
    if (stagger > 0.5) {
      const ratio = 1 - stagger / GUARD_STAGGER_MAX; // remaining guard integrity
      const sev = stagger >= 70 ? 2 : stagger >= 40 ? 1 : 0;
      const col = sev === 2 ? COLORS.classRed : sev === 1 ? COLORS.amber : COLORS.cyan;
      const alpha = Math.max(0.45, Math.min(1, 0.5 + stagger / 100));
      const bob = Math.floor(this.clockMs / 260) % 2 === 0 ? 0 : -2;
      const ix = this.snap2(p.x + 44);
      const iy = this.snap2(p.y - p.z - 84 + bob);
      this.drawShieldIcon(g, ix, iy, col, ratio, sev, alpha);
    }
  }

  /** Cracked kite-shield icon beside Rin: dark die-cut backing, fill level = guard integrity, cracks by severity. */
  private drawShieldIcon(g: Phaser.GameObjects.Graphics, ix: number, iy: number, col: number, integrity: number, sev: number, alpha: number): void {
    const widths = [24, 24, 24, 24, 24, 24, 20, 16, 12, 8];
    const rows = widths.length; // 10 rows × 4 px = 40 px tall, 24 px wide
    const top = iy - rows * 2;
    // ink die-cut backing (4 px wider + extra caps)
    g.fillStyle(COLORS.ink, 0.92 * alpha);
    for (let r = 0; r < rows; r++) g.fillRect(ix - widths[r]! / 2 - 4, top - 2 + r * 4, widths[r]! + 8, 4);
    g.fillRect(ix - 10, top - 6, 20, 4);
    g.fillRect(ix - 6, top + rows * 4 - 2, 12, 4);
    const litRows = Math.ceil(Math.max(0, Math.min(1, integrity)) * rows);
    for (let r = 0; r < rows; r++) {
      const w = widths[r]!;
      const on = r >= rows - litRows;
      g.fillStyle(on ? col : COLORS.slate, on ? alpha : 0.45 * alpha);
      g.fillRect(ix - w / 2, top + r * 4, w, 4);
    }
    // bright edge where the filled section ends
    if (litRows > 0 && litRows < rows) {
      const rEdge = rows - litRows;
      g.fillStyle(COLORS.paper, 0.85 * alpha);
      g.fillRect(ix - widths[rEdge]! / 2, top + rEdge * 4, widths[rEdge]!, 2);
    }
    // dark inner sheen for readability on bright floors? keep light top-left glint
    g.fillStyle(COLORS.paper, 0.35 * alpha);
    g.fillRect(ix - 8, top + 3, 3, 10);
    // cracks grow with stagger severity
    g.fillStyle(COLORS.ink, 0.96 * alpha);
    g.fillRect(ix - 2, top - 2, 4, 8);
    g.fillRect(ix, top + 6, 4, 6);
    g.fillRect(ix - 4, top + 12, 6, 4);
    g.fillRect(ix - 2, top + 16, 4, 5);
    if (sev >= 1) {
      g.fillRect(ix - 10, top + 10, 6, 4);
      g.fillRect(ix - 12, top + 14, 4, 6);
      g.fillRect(ix + 4, top + 4, 6, 4);
    }
    if (sev >= 2) {
      g.fillRect(ix + 4, top + 18, 6, 4);
      g.fillRect(ix + 6, top + 22, 4, 8);
      g.fillRect(ix - 10, top + 24, 6, 4);
      g.fillRect(ix - 4, top + 28, 8, 4);
    }
  }

  /**
   * Diegetic poise for strong enemies (poiseMax > 0):
   *  - 6 crystal shards orbit the torso; they crack/gap and shift cyan → gold → red as poise drains
   *  - poiseFortifyMs > 0: solid pulsing golden shell around the body with a padlock
   *  - poise <= 0: shattered fragments scatter away (the sim emits BREAK! separately)
   */
  private drawEnemyPoise(g: Phaser.GameObjects.Graphics, e: Fighter): void {
    const sf = e.isBoss ? 1.5 : e.kind === 'gilded' ? 1.08 : 1.0;
    const cx = this.snap2(e.x);
    const cy = this.snap2(e.y - e.z - Math.round(56 * sf));
    const rx = Math.round((44 * sf) / 2) * 2;
    const ry = Math.round((15 * sf) / 2) * 2;
    const ratio = Math.max(0, Math.min(1, e.poise / Math.max(1, e.poiseMax)));

    if (ratio <= 0) {
      // Broken: fragments blown off the torso settle around the body (kept until poise restores).
      const since = this.clockMs - (this.poiseBreakAt.get(e.id) ?? -9999);
      const burst = Math.max(0, Math.min(1, since / 380));
      const flicker = Math.floor(this.clockMs / 150) % 2 === 0 ? 1 : 0.72;
      for (let i = 0; i < 6; i++) {
        const ang = -Math.PI / 2 + (Math.PI * 2 * i) / 6 + 0.3;
        const dist = 0.85 + burst * 0.85 + (i % 2) * 0.22;
        const px = this.snap2(cx + Math.cos(ang) * rx * dist);
        const py = this.snap2(cy + Math.sin(ang) * ry * dist + burst * 22 + (i % 3) * 4);
        fillShard(g, px, py, i % 2 === 0 ? 0.6 : 0.45, i % 3 === 0 ? COLORS.cyan : i % 3 === 1 ? COLORS.classRed : COLORS.slate, 0.9 * flicker);
      }
      return;
    }

    if (e.poiseFortifyMs > 0) {
      const pulse = Math.floor(this.clockMs / 180) % 2 === 0;
      const srx = rx + 8;
      const sry = Math.round((58 * sf) / 2) * 2;
      const n = e.isBoss ? 30 : 24;
      for (let i = 0; i < n; i++) {
        const ang = (Math.PI * 2 * i) / n;
        const px = this.snap2(cx + Math.cos(ang) * srx);
        const py = this.snap2(cy + Math.sin(ang) * sry);
        const sz = i % 4 === 0 ? 10 : 8;
        g.fillStyle(COLORS.ink, 0.9);
        g.fillRect(px - sz / 2 - 2, py - sz / 2 - 2, sz + 4, sz + 4);
        g.fillStyle(i % 2 === 0 ? COLORS.classGold : COLORS.classGoldLight, pulse ? 1 : 0.74);
        g.fillRect(px - sz / 2, py - sz / 2, sz, sz);
      }
      // padlock badge on the upper-right of the shell
      const lx = this.snap2(cx + srx * 0.76);
      const ly = this.snap2(cy - sry * 0.78);
      g.fillStyle(COLORS.ink, 0.96);
      g.fillRect(lx - 11, ly - 16, 22, 30);
      g.fillStyle(COLORS.classGold, 1);
      g.fillRect(lx - 5, ly - 11, 10, 5);
      g.fillRect(lx - 8, ly - 8, 5, 8); g.fillRect(lx + 3, ly - 8, 5, 8);
      g.fillRect(lx - 8, ly, 16, 12);
      g.fillStyle(COLORS.ink, 1);
      g.fillRect(lx - 3, ly + 3, 6, 6);
      return;
    }

    // Six crystal shards around the torso: intact → cracked → gap, colour cyan → gold → red.
    const col = ratio > 0.6 ? COLORS.cyan : ratio > 0.3 ? COLORS.classGold : COLORS.classRed;
    const hitFlash = this.clockMs - (this.poiseFlash.get(e.id) ?? -9999) < 130;
    const filled = ratio * 6;
    const full = Math.floor(filled + 0.001);
    const partial = filled - full;
    for (let i = 0; i < 6; i++) {
      const ang = -Math.PI / 2 + (Math.PI * 2 * i) / 6;
      const px = this.snap2(cx + Math.cos(ang) * rx);
      const py = this.snap2(cy + Math.sin(ang) * ry);
      if (i < full) {
        fillShard(g, px, py, 1, hitFlash ? COLORS.paper : col, 1);
      } else if (i === full && partial > 0.08) {
        // Cracked crystal: split halves shrink + separate as the segment depletes.
        const sz = partial > 0.5 ? 0.72 : 0.5;
        fillShard(g, px - 2, py - 2, sz, hitFlash ? COLORS.paper : col, 0.85, false);
        fillShard(g, px + 2, py + 3, sz, COLORS.slate, 0.8, false);
      } else if (i === full) {
        // Empty socket where the next shard used to be.
        g.fillStyle(COLORS.ink, 0.75);
        g.fillRect(px - 4, py - 4, 8, 8);
        g.fillStyle(COLORS.slate, 0.8);
        g.fillRect(px - 2, py - 2, 4, 4);
      }
    }
  }

  /** Floating windup badge above an attacking enemy; shape + glyph encode the defense class. */
  private drawClassBadge(g: Phaser.GameObjects.Graphics, cx: number, cy: number, cls: AttackClass, k: number): void {
    const urgent = k > 0.66 && Math.floor(this.clockMs / 90) % 2 === 0;
    const x = this.snap2(cx); const y = this.snap2(cy);
    // High-contrast accessibility: badges grow ~26% and gain a paper-white rim so class reads stay bold.
    const hc = this.a11yHighContrast;
    const s = hc ? 1.26 : 1;
    const r = (v: number): number => Math.round(v * s);
    if (cls === 'normal') {
      // Compact orange hollow diamond — deliberately quieter than the three breakers.
      fillDiamond(g, x, y, r(11), COLORS.ink, 0.92);
      if (hc) fillDiamond(g, x, y, r(10), COLORS.paper, 0.95);
      fillDiamond(g, x, y, r(9), COLORS.orange, 1);
      fillDiamond(g, x, y, r(5), COLORS.ink, 0.95);
      g.fillStyle(COLORS.orange, 1);
      const d = Math.round(4 * s / 2) * 2;
      g.fillRect(x - d / 2, y - d / 2, d, d);
      return;
    }
    if (cls === 'purple') {
      // Roll-breaker: violet diamond + X.
      fillDiamond(g, x, y, r(15), COLORS.ink, 0.95);
      if (hc) fillDiamond(g, x, y, r(14), COLORS.paper, 0.95);
      fillDiamond(g, x, y, r(13), urgent ? COLORS.classVioletLight : COLORS.classViolet, 1);
      fillGlyph(g, 'x', x, y, COLORS.ink, 1, s);
      return;
    }
    if (cls === 'red') {
      // Guard-breaker: hot-red notched square + ! (blinks gold just before release).
      fillNotchedSquare(g, x, y, r(15), COLORS.ink, 0.95);
      if (hc) fillNotchedSquare(g, x, y, r(14), COLORS.paper, 0.95);
      fillNotchedSquare(g, x, y, r(13), urgent ? COLORS.classGoldLight : COLORS.classRed, 1);
      fillGlyph(g, '!', x, y, COLORS.ink, 1, s);
      return;
    }
    // Jump-only: gold triangle + ^.
    fillTriangleUp(g, x, y, r(16), COLORS.ink, 0.95);
    if (hc) fillTriangleUp(g, x, y, r(15), COLORS.paper, 0.95);
    fillTriangleUp(g, x, y, r(13), urgent ? COLORS.paper : COLORS.classGold, 1);
    fillGlyph(g, '^', x, y + Math.round(3 * s), COLORS.ink, 1, s);
  }

  /** Cheap run-in juice for enemies sprinting in from off-screen: trailing speed lines + foot dust. */
  private drawEntryFx(g: Phaser.GameObjects.Graphics, sim: CombatSim): void {
    for (const e of sim.enemies) {
      if (e.dead || e.state !== 'spawn' || !e.entry?.entering) continue;
      const back = -e.facing;
      const fx = this.snap2(e.x + back * (e.radius + 14));
      const fy = this.snap2(e.y);
      for (let i = 0; i < 3; i++) {
        const phase = (Math.floor(this.clockMs / 60) + i) % 3;
        const len = 18 + (2 - phase) * 8;
        const ly = fy - 24 - i * 18;
        const lx = fx + back * (4 + phase * 10);
        g.fillStyle(COLORS.ink, 0.4);
        g.fillRect(lx - 2, ly - 2, len + 4, 8);
        g.fillStyle(i === 1 ? COLORS.paper : COLORS.cyan, 0.35 + (2 - phase) * 0.12);
        g.fillRect(lx, ly, len, 4);
      }
      const puff = Math.floor(this.clockMs / 80) % 3;
      for (let i = 0; i < 2; i++) {
        const p = (puff + i) % 3;
        const dx = this.snap2(fx + back * (p * 12));
        const dy = this.snap2(fy - 6 - p * 4);
        g.fillStyle(COLORS.ink, 0.45);
        g.fillRect(dx - 2, dy - 2, 12 - p * 2, 8);
        g.fillStyle(p === 0 ? COLORS.paper : COLORS.slate, 0.62 - p * 0.16);
        g.fillRect(dx, dy, 8 - p * 2, 4);
      }
    }
  }

  /** LF2-style side-lane entry warnings: edge plates with the enemy head, inward chevrons and 1–3 countdown pips. */
  private drawWarnings(sim: CombatSim): void {
    const g = this.warnFx;
    g.clear();
    interface WarnSlot { e: Fighter; side: 'left' | 'right'; laneY: number; boss: boolean; cx: number; cy: number; bw: number; bh: number; }
    const slots: WarnSlot[] = [];
    for (const e of sim.enemies) {
      if (e.dead || e.state !== 'spawn' || !e.entry) continue;
      if (e.entry.entering || e.entry.warnMs <= 0) continue;
      const boss = e.isBoss;
      slots.push({
        e, side: e.entry.side, laneY: this.snap2(e.entry.targetY), boss,
        cx: 0, cy: 0, bw: boss ? 74 : 62, bh: boss ? 82 : 70,
      });
    }
    // Stack plates per side vertically when lanes are close (never above y=170 so nothing sits near the HUD).
    for (const side of ['left', 'right'] as const) {
      const arr = slots.filter((s) => s.side === side).sort((a, b) => a.laneY - b.laneY);
      let prevBottom = -Infinity;
      for (const s of arr) {
        let cy = Math.max(170 + s.bh / 2, s.laneY - s.bh / 2 - 4);
        if (cy - s.bh / 2 < prevBottom + 8) cy = prevBottom + 8 + s.bh / 2;
        if (cy + s.bh / 2 > 712) cy = 712 - s.bh / 2;
        s.cx = side === 'left' ? 10 + s.bw / 2 : VIEW_W - 10 - s.bw / 2;
        s.cy = this.snap2(cy);
        prevBottom = s.cy + s.bh / 2;
      }
    }
    const used = new Set<number>();
    for (const s of slots) {
      used.add(s.e.id);
      const en = s.e.entry!;
      const ratio = Math.max(0, Math.min(1, en.warnMs / Math.max(1, en.warnTotalMs)));
      const urgent = ratio < 0.36;
      const blinkOn = Math.floor(this.clockMs / (urgent ? 85 : 170)) % 2 === 0;
      const variant = enemyVariantFor(s.e);
      const col = s.boss ? COLORS.classRed : enemyAccentColor(s.e);
      const accent = s.boss || s.e.warden ? COLORS.classGold : COLORS.paper;
      const x0 = this.snap2(s.cx - s.bw / 2);
      const x1 = x0 + s.bw;
      const top = this.snap2(s.cy - s.bh / 2);
      const bottom = top + s.bh;
      // dark die-cut back plate (4 px corner notches)
      g.fillStyle(COLORS.ink, 0.9);
      g.fillRect(x0 + 4, top, s.bw - 8, s.bh);
      g.fillRect(x0, top + 4, s.bw, s.bh - 8);
      g.fillRect(x0 + 2, top + 2, s.bw - 4, s.bh - 4);
      g.fillStyle(s.boss ? 0x2a1220 : 0x121a2e, 0.92);
      g.fillRect(x0 + 5, top + 5, s.bw - 10, s.bh - 10);
      const pipH = s.boss ? 15 : 13;
      if (s.boss) {
        // Curator: distinct red-gold frame.
        g.fillStyle(COLORS.classRed, 1);
        g.fillRect(x0 + 4, top + 2, s.bw - 8, 4);
        g.fillRect(x0 + 4, bottom - 6, s.bw - 8, 4);
        g.fillRect(x0 + 2, top + 4, 4, s.bh - 8);
        g.fillRect(x1 - 6, top + 4, 4, s.bh - 8);
        g.fillStyle(blinkOn ? COLORS.classGold : COLORS.classGoldLight, 1);
        g.fillRect(x0 + 8, top + 8, s.bw - 16, 2);
        g.fillRect(x0 + 8, bottom - 9, s.bw - 16, 2);
        g.fillStyle(COLORS.classGold, 1);
        g.fillRect(x0 + 9, top + 4, 6, 4); g.fillRect(x1 - 15, top + 4, 6, 4);
        g.fillRect(x0 + 9, bottom - 8, 6, 4); g.fillRect(x1 - 15, bottom - 8, 6, 4);
      } else {
        const frameCol = urgent && !blinkOn ? accent : col;
        g.fillStyle(frameCol, urgent ? 1 : 0.92);
        g.fillRect(x0 + 4, top + 2, s.bw - 8, 3);
        g.fillRect(x0 + 4, bottom - 5, s.bw - 8, 3);
        g.fillRect(x0 + 2, top + 4, 3, s.bh - 8);
        g.fillRect(x1 - 5, top + 4, 3, s.bh - 8);
        g.fillStyle(accent, 0.9);
        for (const [sx, sy] of [[x0 + 4, top + 2], [x1 - 8, top + 2], [x0 + 4, bottom - 6], [x1 - 8, bottom - 6]]) {
          g.fillRect(sx, sy, 4, 4);
        }
        g.fillStyle(col, 0.55);
        g.fillRect(x0 + 6, bottom - pipH - 5, s.bw - 12, 2);
      }
      // countdown pips: 1–3 blocks; lit count drops with the remaining warning time.
      const lit = Math.max(1, Math.min(3, Math.ceil(ratio * 3 - 0.001)));
      const pw = s.boss ? 10 : 8;
      const ph = 4;
      const gap = 4;
      const totalW = 3 * pw + 2 * gap;
      const px0 = this.snap2(s.cx - totalW / 2);
      const pipY = bottom - pipH - 2;
      for (let i = 0; i < 3; i++) {
        const px = px0 + i * (pw + gap);
        g.fillStyle(COLORS.ink, 0.95);
        g.fillRect(px - 1, pipY - 1, pw + 2, ph + 2);
        if (i < lit) {
          const lastLit = urgent && i === lit - 1 && !blinkOn;
          g.fillStyle(lastLit ? accent : s.boss ? COLORS.classRed : col, 1);
          g.fillRect(px, pipY, pw, ph);
        } else {
          g.fillStyle(COLORS.slate, 0.8);
          g.fillRect(px, pipY, pw, ph);
        }
      }
      // inward-pointing chevrons just inside the arena, marching in alternating brightness
      const dir: 1 | -1 = s.side === 'left' ? 1 : -1;
      const chevA = s.side === 'left' ? x1 + 18 : x0 - 18;
      const chevB = s.side === 'left' ? x1 + 36 : x0 - 36;
      const chevY = this.snap2(s.cy - 4);
      const slide = blinkOn ? 2 : 0;
      strokeChevronBlocks(g, chevA + dir * (slide - 2), chevY, dir, 4, COLORS.ink, 0.85);
      strokeChevronBlocks(g, chevA + dir * slide, chevY, dir, 4, s.boss ? COLORS.classGold : accent, blinkOn ? 1 : 0.55);
      strokeChevronBlocks(g, chevB + dir * (slide - 2), chevY, dir, 3, COLORS.ink, 0.85);
      strokeChevronBlocks(g, chevB + dir * slide, chevY, dir, 3, col, blinkOn ? 0.55 : 1);
      // head icon (real 28 px head crop for the staged variant; base-kind / silhouette fallback if a texture is missing)
      const headKey = headTextureKey(variant, false);
      const baseHeadKey = headTextureKey(s.e.kind, false);
      const silKey = headTextureKey(variant, true);
      const baseSilKey = headTextureKey(s.e.kind, true);
      let head = this.warnHeads.get(s.e.id);
      if (!head) {
        head = this.add.image(0, 0, headKey).setOrigin(0.5, 0.5).setDepth(8802);
        this.warnHeads.set(s.e.id, head);
      }
      const useKey = [headKey, baseHeadKey, silKey, baseSilKey].find((k) => this.textures.exists(k)) ?? baseSilKey;
      if (head.texture.key !== useKey) head.setTexture(useKey);
      const headCy = top + 4 + Math.floor((s.bh - 8 - pipH) / 2);
      head.setPosition(s.cx, headCy);
      head.setScale(s.boss ? 1.02 : 0.86);
      head.setAlpha(urgent && !blinkOn ? 0.8 : 1);
      head.setVisible(true);
    }
    for (const [id, img] of this.warnHeads) {
      if (!used.has(id)) img.setVisible(false);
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

  /** In-flight visuals for delayed blasts: thrown bomb/glob, violet sky drops, gold low wave, pre-detonation cues. */
  private drawFallingBlasts(sim: CombatSim): void {
    const g = this.airFx;
    const boss = sim.enemies.find((e) => e.kind === 'curator' && !e.dead);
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
        const p = 1 - Math.max(0, remaining) / b.travelMs;
        const sx = this.snap2(b.fromX + (b.x - b.fromX) * p);
        const sy = this.snap2((b.fromY - 30) + ((b.y - 44) - (b.fromY - 30)) * p - Math.sin(Math.PI * p) * 96);
        g.fillStyle(COLORS.ink, 1);
        g.fillRect(sx - 12, sy - 10, 24, 20);
        g.fillStyle(COLORS.green, 1);
        g.fillRect(sx - 8, sy - 8, 16, 16);
        g.fillStyle(COLORS.paper, 1);
        g.fillRect(sx - 4, sy - 4, 6, 6);
      } else if (b.kind === 'colorRain' && b.source === 'enemy' && remaining > 0 && remaining <= 540) {
        // PURPLE sky drops: three violet columns falling into the marker square.
        const p = 1 - remaining / 540;
        const bx = this.snap2(b.x);
        for (let j = 0; j < 3; j++) {
          const ph = Math.max(0, Math.min(1, p * 1.18 - j * 0.07));
          if (ph <= 0) continue;
          const x = bx + (j - 1) * 18;
          const sy = this.snap2(-46 + (b.y - 8 + 46) * ph);
          g.fillStyle(COLORS.classViolet, 0.32);
          g.fillRect(x - 2, sy - 34, 4, 30);
          g.fillStyle(COLORS.classVioletLight, 0.5);
          g.fillRect(x - 1, sy - 18, 2, 12);
          g.fillStyle(COLORS.ink, 0.9);
          g.fillRect(x - 7, sy - 7, 14, 16);
          g.fillStyle(COLORS.classViolet, 1);
          g.fillRect(x - 5, sy - 5, 10, 12);
          g.fillStyle(COLORS.classVioletLight, 1);
          g.fillRect(x - 3, sy - 1, 6, 6);
          g.fillRect(x - 2, sy - 9, 4, 4);
        }
      } else if (b.kind === 'gallery' && b.source === 'enemy' && remaining > 0 && remaining <= 300) {
        // YELLOW low wave crest rising at ground level just before the wave breaks.
        const p = 1 - remaining / 300;
        const dir: 1 | -1 = boss && Math.abs(b.x - boss.x) > 6 ? (b.x >= boss.x ? 1 : -1) : 1;
        const bx = this.snap2(b.x);
        const h = Math.max(4, Math.round((5 + 22 * (1 - Math.pow(1 - p, 2))) / 2) * 2);
        const w = Math.round((b.radius * 1.35) / 2) * 2;
        g.fillStyle(COLORS.classGold, 0.85);
        g.fillRect(bx - w / 2, b.y - h, w, 4);
        g.fillStyle(COLORS.classGold, 0.5);
        g.fillRect(bx - w / 2 + 10, b.y - h + 4, w - 20, 4);
        g.fillStyle(COLORS.classGoldLight, 0.95);
        g.fillRect(bx - 10 - dir * 8, b.y - h - 4, 20, 4);
        g.fillRect(bx - 4 - dir * 8, b.y - h - 8, 8, 4);
        strokeChevronBlocks(g, bx - dir * 22, b.y - h / 2 - 2, dir, 2, COLORS.classGoldLight, 0.95);
        strokeChevronBlocks(g, bx + dir * 6, b.y - h / 2 - 2, dir, 2, COLORS.classGoldLight, 0.95);
      } else if (b.kind === 'geyser' && b.source === 'enemy' && remaining > 0 && remaining <= 320) {
        // PURPLE pre-eruption bubbles rising inside the geyser ring.
        const p = 1 - remaining / 320;
        const bx = this.snap2(b.x);
        for (let i = 0; i < 4; i++) {
          const ph = (p * 1.6 + i * 0.27) % 1;
          const py = this.snap2(b.y - 4 - ph * 44);
          const px = bx + (i - 1.5) * 16;
          const sz = i % 2 === 0 ? 8 : 6;
          g.fillStyle(COLORS.ink, 0.75);
          g.fillRect(px - sz / 2 - 2, py - sz / 2 - 2, sz + 4, sz + 4);
          g.fillStyle(i % 2 === 0 ? COLORS.classViolet : COLORS.classVioletLight, 0.9);
          g.fillRect(px - sz / 2, py - sz / 2, sz, sz);
        }
      } else if (b.kind === 'cross' && b.source === 'enemy' && remaining > 0 && remaining <= 300) {
        // PURPLE pre-slash: the X inside the cross marker grows edge to edge.
        const p = 1 - remaining / 300;
        const bx = this.snap2(b.x); const by = this.snap2(b.y);
        const grow = 0.4 + 0.6 * p;
        strokeXBlocks(g, bx, by, 52 * grow, 22 * grow, COLORS.classVioletLight, 0.85, 4, 10);
      } else if (b.kind === 'crescent' && b.source === 'enemy' && remaining > 0) {
        // NORMAL Crescent Cast: the ink-outlined crescent arc is re-drawn over the actors (same geometry as the
        // ground marker in drawBlastMarker) so the shrinking slash timer stays readable when Rin stands on the blast point.
        const progress = Math.max(0, Math.min(1, b.elapsedMs / Math.max(1, b.delayMs)));
        const pulse = progress > 0.72 ? (Math.floor(this.clockMs / 70) % 2 === 0 ? 1 : 0.68) : 1;
        const style = CLASS_STYLE[b.attackClass ?? 'normal'];
        const dir = this.crescentDirAt(b.x, b.y);
        const bx = this.snap2(b.x); const by = this.snap2(b.y);
        const rx = Math.max(8, this.snap2(b.radius));
        const cx = bx + dir * 6;
        const cy = by - 30;
        const halfH = Math.max(34, Math.round(rx * 0.78));
        const bow = Math.max(14, this.snap2(rx * 0.42));
        const span = Math.max(0.16, 1 - progress * 0.82);
        strokeCrescentBlocks(g, cx, cy, dir, halfH * span + 3, bow * span + 3, span, this.warnSz(10), COLORS.ink, 0.78 * pulse);
        strokeCrescentBlocks(g, cx, cy, dir, halfH * span, bow * span, span, this.warnSz(8), COLORS.amber, Math.min(1, (0.9 + 0.1 * progress) * pulse));
        strokeCrescentBlocks(g, cx, cy, dir, halfH * 0.92 * span, bow * 0.74 * span, span, this.warnSz(6), COLORS.orange, Math.min(1, 0.95 * pulse));
        strokeCrescentBlocks(g, cx, cy, dir, halfH * 0.82 * span, bow * 0.48 * span, span, this.warnSz(4), style.light, Math.min(1, 0.98 * pulse));
        const apexX = this.snap2(cx + dir * (bow * span + 10));
        const tick = progress > 0.72 ? (Math.floor(this.clockMs / 70) % 2 === 0 ? 12 : 8) : 9;
        g.fillStyle(COLORS.ink, 0.85);
        g.fillRect(apexX - 4, cy - tick - 2, 8, tick * 2 + 4);
        g.fillStyle(style.light, 0.98 * pulse);
        g.fillRect(apexX - 2, cy - tick, 4, tick * 2);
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
    for (let i = 0; i < this.arcWaves.length; i++) {
      const a = this.arcWaves[i]!;
      a.life -= dt;
      if (a.life > 0) this.arcWaves[w++] = a;
    }
    this.arcWaves.length = w;

    w = 0;
    for (let i = 0; i < this.crossMarks.length; i++) {
      const c = this.crossMarks[i]!;
      c.life -= dt;
      if (c.life > 0) this.crossMarks[w++] = c;
    }
    this.crossMarks.length = w;

    w = 0;
    for (let i = 0; i < this.flashes.length; i++) {
      const f = this.flashes[i]!;
      f.life -= dt;
      if (f.life > 0) this.flashes[w++] = f;
    }
    this.flashes.length = w;

    w = 0;
    for (let i = 0; i < this.discs.length; i++) {
      const d = this.discs[i]!;
      d.life -= dt;
      if (d.life > 0) this.discs[w++] = d;
    }
    this.discs.length = w;
  }

  private drawTransientFx(): void {
    const g = this.airFx;

    // Endless affix ambience — Blood Moon: warm-red sky/overlay wash (kept faint so sprites and tells stay readable).
    const sim = this.sim;
    if (this.mode === 'combat' && sim && sim.endlessDepth > 0) {
      const moonRank = sim.affixRank('blood_moon');
      if (moonRank > 0) {
        const a = moonRank >= 2 ? 0.06 : 0.035;
        g.fillStyle(0xd93a4e, a);
        g.fillRect(0, 0, VIEW_W, VIEW_H);
        g.fillStyle(0xff5468, a * 0.85);
        g.fillRect(0, 0, VIEW_W, 49);
        g.fillRect(2, 49, VIEW_W - 4, 32);
        g.fillRect(4, 81, VIEW_W - 8, 20);
      }
    }

    // flat pixel-strip ground flash discs (ember burst / nova / tithe)
    for (const d of this.discs) {
      const k = 1 - d.life / d.maxLife;
      const rx = Math.max(8, d.radius * (0.5 + 0.5 * (1 - Math.pow(1 - k, 2))));
      const ry = Math.round((rx * 0.42) / 2) * 2;
      const a = d.alpha * Math.pow(1 - k, 1.25) * (this.a11yReducedFx ? 0.6 : 1);
      if (a <= 0.004) continue;
      g.fillStyle(d.color, a);
      const step = 4;
      for (let dy = -ry; dy <= ry; dy += step) {
        const q = dy / Math.max(1, ry);
        const halfW = Math.sqrt(Math.max(0, 1 - q * q)) * rx;
        const w = Math.round((halfW * 2) / 2) * 2;
        if (w >= 4) g.fillRect(this.snap2(d.x - w / 2), this.snap2(d.y + dy), w, step);
      }
    }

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

    // crescent slash-wave bursts (Neon Rusher's Crescent Cast): ink-outlined bow that sweeps forward then fades
    for (const a of this.arcWaves) {
      const k = 1 - a.life / a.maxLife;
      const fade = Math.max(0, 1 - k * k);
      const span = Math.min(1, 0.42 + k * 1.9);
      const halfH = a.halfH * (0.84 + 0.22 * k);
      const bow = a.bow * (0.82 + 0.7 * k);
      const slideX = a.x + a.dir * Math.round(2 + 24 * k);
      strokeCrescentBlocks(g, slideX, a.y, a.dir, halfH + 3, bow + 3, span, 12, COLORS.ink, fade * 0.72);
      strokeCrescentBlocks(g, slideX, a.y, a.dir, halfH, bow, span, 10, a.color, fade);
      strokeCrescentBlocks(g, slideX, a.y, a.dir, halfH * 0.92, bow * 0.76, span, 8, a.light, fade);
      strokeCrescentBlocks(g, slideX, a.y, a.dir, halfH * 0.82, bow * 0.48, span, 4, COLORS.paper, fade);
    }

    // crossing neon X slashes (neon_cross blast)
    for (const c of this.crossMarks) {
      const k = 1 - c.life / c.maxLife;
      const alpha = 1 - k;
      const grow = 0.55 + 0.45 * k;
      strokeXBlocks(g, c.x, c.y, c.radius * grow, c.radius * 0.46 * grow, c.color, alpha * 0.75, 8, 14);
      strokeXBlocks(g, c.x, c.y, c.radius * grow * 0.92, c.radius * 0.42 * grow, c.light, alpha, 4, 14);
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
      // Reduced-FX accessibility: full-screen flash overlays drop to ~25% opacity (tells live in the markers).
      const a = f.alpha * Math.pow(f.life / f.maxLife, 1.6) * (this.a11yReducedFx ? 0.25 : 1);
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

  debugCounts(): {
    actors: number; sparks: number; rings: number; floaters: number; discs: number;
    embers: number; cinderPact: boolean; cinderPactUsed: boolean; emberGainMs: number;
    ringMax: number[]; floaterTexts: string[]; sparkColors: number[];
  } {
    return {
      actors: this.actors.size, sparks: this.sparks.length, rings: this.rings.length, floaters: this.floaters.length,
      discs: this.discs.length, embers: this.sim ? this.sim.ember : 0,
      cinderPact: !!this.sim?.cinderPact, cinderPactUsed: !!this.sim?.cinderPactUsed, emberGainMs: this.emberGainMs,
      ringMax: this.rings.map((r) => r.maxRadius), floaterTexts: this.floaters.map((f) => f.text),
      sparkColors: this.sparks.map((s) => s.color),
    };
  }
}

export { COLORS as SCENE_COLORS };
