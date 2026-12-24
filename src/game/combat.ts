/**
 * NEON INK combat simulation.
 * Pure deterministic TypeScript — no Phaser, DOM, or wall-clock dependencies.
 * Fixed 60 Hz steps; renderer reads public state and consumes events.
 */
import type { CurseId, StyleId, TagId, TemperId } from './data';
import type { AffixId, AffixState } from './endless';
import {
  ARENA_MAX_X, ARENA_MIN_X, BASE_INK_CAP, FLOOR_MAX_Y, FLOOR_MIN_Y, VIEW_W,
} from './data';
import type { DistrictId, EnemyType, NodeType, WardenKind } from './map';
import { Rng } from './rng';
import type { CombatSummary } from './run';
import type { ItemKind } from './pixelItems';
import { ITEM_DEFS, ITEM_KINDS } from './pixelItems';

export const STEP_MS = 1000 / 60;
export const MP_CAP = 100;
export const MP_START = 50;
/** Passive MP regeneration per second during a live fight (before gain multipliers). */
export const MP_REGEN_BASE = 2;
export const WAKE_GRACE_MS = 150;
export const ENEMY_DOWN_MS = 430;
export const ENEMY_GETUP_MS = 240;
export const PLAYER_DOWN_MS = 500;
export const PLAYER_GETUP_MS = 250;
export const ROLL_MS = 340;
export const ROLL_COOLDOWN_MS = 420;
/** Fresh Defend press window in which an incoming hit is a Perfect Parry. */
export const PARRY_WINDOW_MS = 180;
/** Time after a Perfect Parry in which Attack performs the Crit Sweep. */
export const PARRY_CRIT_WINDOW_MS = 600;
export const CRIT_RADIUS = 160;
export const PICKUP_MS = 180;
/** Blocked hits fill the guard stagger meter; at 100 the guard breaks. */
export const GUARD_STAGGER_MAX = 100;
export const GUARD_BREAK_MS = 1200;
export const GUARD_REGUARD_LOCK_MS = 300;
export const GUARD_STAGGER_DECAY_DELAY_MS = 1200;
export const GUARD_STAGGER_DECAY_PER_S = 15;
/** The right-hand exit gate becomes live once the room is cleared. */
export const EXIT_TRIGGER_X = ARENA_MAX_X - 8;
export const EXIT_OPEN_DELAY_MS = 450;

/** LF2-style entrance lanes: enemies stage off-screen, warn at the edge, then run in. */
export const ENTRY_WARNING_MS = 800;
export const ENTRY_STAGGER_MS = 420;
export const ENTRY_OFFSCREEN_X = 34;
export const JUMP_EVADE_Z = 26;
export const ENEMY_DEATH_MS_REGULAR = 800;
export const ENEMY_DEATH_MS_ELITE = 1100;
export const ENEMY_DEATH_MS_BOSS = 1800;
export const PLAYER_DEATH_MS = 1600;
export const DEFEAT_DELAY_MS = 1900;

/**
 * Defense classes for enemy attacks:
 *  - normal: block (chip), roll, parry; hits airborne Rin
 *  - purple (Roll-Breaker): block, parry, jump; roll i-frames fail
 *  - red (Guard-Breaker): Perfect Parry negates (+ Crit Sweep), roll, jump or outspace; block fails and the guard is shattered
 *  - yellow (Low / Jump-Only): jump only; block, roll, parry fail
 * Guard Badge absorbs one hit of any class when it would otherwise connect.
 */
export type AttackClass = 'normal' | 'purple' | 'red' | 'yellow';
export const ATTACK_CLASS_LABEL: Record<AttackClass, string> = {
  normal: 'NORMAL', purple: 'ROLL-BREAKER', red: 'GUARD-BREAKER', yellow: 'JUMP-ONLY',
};

export type EnemyKind = 'dull' | 'rusher' | 'spitter' | 'gilded' | 'neon_rusher' | 'curator';
export type EntityKind = 'rin' | EnemyKind;

/** Warden champions: upgraded elite encounters that block Room 5 and every 5th Endless depth. */
export const WARDEN_NAMES: Record<WardenKind, string> = {
  iron: 'Warden of Iron',
  sparks: 'Warden of Sparks',
};
export const WARDEN_PATTERNS: Record<WardenKind, string[]> = {
  iron: ['gilded_slam', 'gilded_stomp', 'fault_line', 'warden_toll'],
  sparks: ['neon_dash', 'neon_crescent', 'neon_cross', 'spark_flurry'],
};
const WARDEN_STATS: Record<WardenKind, { hpMul: number; dmgMul: number }> = {
  iron: { hpMul: 1.7, dmgMul: 1.12 },
  sparks: { hpMul: 1.65, dmgMul: 1.12 },
};
export type FighterState =
  | 'idle' | 'move' | 'attack' | 'dash' | 'jump' | 'divekick' | 'landing' | 'run' | 'guard' | 'roll'
  | 'guardBroken' | 'pickup'
  | 'hurt' | 'launched' | 'down' | 'getup' | 'phase' | 'dead' | 'spawn';
export type SimPhase = 'fighting' | 'victory' | 'defeat';
export type DamageSource =
  | 'jab' | 'cross' | 'finisher' | 'divekick' | 'burst' | 'wave' | 'bolt'
  | 'shock' | 'puddle' | 'zone' | 'stain' | 'thorns' | 'streak' | 'bomb' | 'rising' | 'slam' | 'crit'
  | 'ember';

export type SpecialMoveId = 'burst' | 'chroma_wave' | 'rising_ink' | 'paint_slam';
export type SpecialDir = 'neutral' | 'left' | 'right' | 'up' | 'down';

export interface SimEvent {
  type: string;
  x?: number;
  y?: number;
  z?: number;
  heavy?: boolean;
  amount?: number;
  dir?: number;
  kind?: string;
  move?: string;
  elite?: boolean;
  chroma?: number;
  radius?: number;
  text?: string;
  attackClass?: AttackClass;
  side?: 'left' | 'right';
  deathMs?: number;
  /** Ember Ward / Cinder Pact / Grave Tithe payloads. */
  embers?: number;
}

export interface CombatLoadout {
  style: StyleId;
  tags: Record<TagId, number>;
  ascension: number;
  hp: number;
  maxHp: number;
  ink: number;
  secondWindUsed: boolean;
  /** Shrine curses afflicting this run (bleed over into combat behaviour). */
  curses?: CurseId[];
  /** Forge gauntlet tempers bought for this run. */
  tempers?: TemperId[];
  /** Cinder Pact boon active for this run (first blocked hit each room bursts with ember fire). */
  cinderPact?: boolean;
}

export interface CombatInit {
  loadout: CombatLoadout;
  waves: EnemyType[][];
  district: DistrictId;
  nodeType: NodeType;
  seed: string | number;
  /** Warden node champion (when nodeType === 'warden'). */
  warden?: WardenKind;
  /** Ascendant Curator encounter (Endless boss floors). */
  ascendant?: boolean;
  /** Endless Depths: 1-based depth (0/undefined = story). Drives linear +7% HP / +4% damage per depth. */
  depth?: number;
  /** Endless Depths: active rotating affixes for this depth (max 2). */
  affixes?: AffixState[];
}

export interface MoveDef {
  id: string;
  startup: number;
  active: number;
  recovery: number;
  offset: number;
  width: number;
  depth: number;
  advance?: number;
  moveSpeed?: number;
  hitstop: number;
  hitstun: number;
  kbX: number;
  dmgMul: number;
  launch?: boolean;
  armor?: boolean;
  /** Defense class for enemy attacks; omitted means 'normal'. */
  attackClass?: AttackClass;
  special?:
    | 'spitter' | 'burst' | 'wave' | 'rising' | 'slam' | 'itemThrow' | 'critSweep'
    | 'canCrusher' | 'slideSweep' | 'geyser' | 'faultLine' | 'neonCross' | 'crescent'
    | 'verdict' | 'gallerySweep' | 'colorRain';
  label?: string;
}

const MOVES: Record<string, MoveDef> = {
  jab: { id: 'jab', startup: 80, active: 90, recovery: 170, offset: 64, width: 86, depth: 62, advance: 10, hitstop: 55, hitstun: 260, kbX: 120, dmgMul: 1, label: 'Jab' },
  cross: { id: 'cross', startup: 100, active: 100, recovery: 190, offset: 68, width: 94, depth: 66, advance: 14, hitstop: 70, hitstun: 300, kbX: 160, dmgMul: 1, label: 'Cross' },
  finisher: { id: 'finisher', startup: 160, active: 140, recovery: 330, offset: 74, width: 120, depth: 76, advance: 20, hitstop: 110, hitstun: 430, kbX: 340, dmgMul: 1, launch: true, label: 'Finisher' },
  divekick: { id: 'divekick', startup: 30, active: 420, recovery: 120, offset: 24, width: 86, depth: 66, hitstop: 90, hitstun: 350, kbX: 180, dmgMul: 1, launch: true, label: 'Dive Kick' },
  streak: { id: 'streak', startup: 80, active: 170, recovery: 300, offset: 62, width: 104, depth: 66, advance: 26, hitstop: 80, hitstun: 380, kbX: 270, dmgMul: 1, label: 'Streak' },
  burst: { id: 'burst', startup: 130, active: 160, recovery: 280, offset: 0, width: 0, depth: 0, hitstop: 110, hitstun: 430, kbX: 330, dmgMul: 1, launch: true, special: 'burst', label: 'Ink Burst' },
  chroma_wave: { id: 'chroma_wave', startup: 130, active: 90, recovery: 300, offset: 0, width: 0, depth: 0, hitstop: 60, hitstun: 320, kbX: 200, dmgMul: 1, special: 'wave', label: 'Chroma Wave' },
  rising_ink: { id: 'rising_ink', startup: 100, active: 150, recovery: 330, offset: 34, width: 96, depth: 74, hitstop: 90, hitstun: 430, kbX: 170, dmgMul: 1, launch: true, special: 'rising', label: 'Rising Ink' },
  paint_slam: { id: 'paint_slam', startup: 150, active: 90, recovery: 380, offset: 0, width: 0, depth: 0, hitstop: 110, hitstun: 430, kbX: 330, dmgMul: 1, launch: true, special: 'slam', label: 'Paint Slam' },
  item_throw: { id: 'item_throw', startup: 110, active: 60, recovery: 240, offset: 0, width: 0, depth: 0, hitstop: 0, hitstun: 0, kbX: 0, dmgMul: 1, special: 'itemThrow', label: 'Throw' },
  crit_sweep: { id: 'crit_sweep', startup: 110, active: 130, recovery: 300, offset: 0, width: 0, depth: 0, hitstop: 140, hitstun: 520, kbX: 360, dmgMul: 1, launch: true, special: 'critSweep', label: 'Crit Sweep' },

  // -- enemy attacks: every move carries an explicit defense class --
  dull_swing: { id: 'dull_swing', startup: 440, active: 110, recovery: 520, offset: 66, width: 94, depth: 62, hitstop: 60, hitstun: 360, kbX: 230, dmgMul: 1, attackClass: 'normal', label: 'Mallet Swing' },
  can_crusher: { id: 'can_crusher', startup: 720, active: 140, recovery: 820, offset: 82, width: 150, depth: 92, hitstop: 110, hitstun: 460, kbX: 390, dmgMul: 1.25, launch: true, attackClass: 'red', special: 'canCrusher', label: 'Can Crusher' },

  rusher_dash: { id: 'rusher_dash', startup: 360, active: 170, recovery: 500, offset: 30, width: 70, depth: 60, moveSpeed: 640, hitstop: 75, hitstun: 380, kbX: 270, dmgMul: 1, attackClass: 'normal', label: 'Dash Slash' },
  slide_sweep: { id: 'slide_sweep', startup: 430, active: 260, recovery: 520, offset: 42, width: 92, depth: 58, moveSpeed: 560, hitstop: 85, hitstun: 380, kbX: 280, dmgMul: 1.05, attackClass: 'yellow', special: 'slideSweep', label: 'Slide Sweep' },

  spitter_throw: { id: 'spitter_throw', startup: 600, active: 140, recovery: 700, offset: 0, width: 0, depth: 0, hitstop: 0, hitstun: 0, kbX: 0, dmgMul: 1, attackClass: 'normal', special: 'spitter', label: 'Paint Glob' },
  sticky_geyser: { id: 'sticky_geyser', startup: 560, active: 80, recovery: 760, offset: 0, width: 0, depth: 0, hitstop: 70, hitstun: 360, kbX: 220, dmgMul: 1.12, launch: false, attackClass: 'purple', special: 'geyser', label: 'Sticky Geyser' },

  gilded_slam: { id: 'gilded_slam', startup: 560, active: 140, recovery: 720, offset: 72, width: 118, depth: 78, hitstop: 85, hitstun: 420, kbX: 330, dmgMul: 1.1, launch: true, attackClass: 'normal', label: 'Piston Slam' },
  fault_line: { id: 'fault_line', startup: 800, active: 160, recovery: 900, offset: 96, width: 192, depth: 96, hitstop: 115, hitstun: 460, kbX: 380, dmgMul: 1.35, launch: true, attackClass: 'red', special: 'faultLine', label: 'Fault Line' },

  neon_dash: { id: 'neon_dash', startup: 290, active: 170, recovery: 470, offset: 32, width: 74, depth: 60, moveSpeed: 700, hitstop: 85, hitstun: 390, kbX: 310, dmgMul: 1.05, attackClass: 'normal', label: 'Neon Slash' },
  neon_cross: { id: 'neon_cross', startup: 480, active: 80, recovery: 720, offset: 0, width: 0, depth: 0, hitstop: 80, hitstun: 430, kbX: 320, dmgMul: 1.2, launch: true, attackClass: 'purple', special: 'neonCross', label: 'Neon Cross' },

  boss_sweep: { id: 'boss_sweep', startup: 520, active: 200, recovery: 680, offset: 112, width: 172, depth: 98, hitstop: 95, hitstun: 380, kbX: 310, dmgMul: 0.95, armor: true, attackClass: 'normal', label: 'Roller Sweep' },
  boss_charge: { id: 'boss_charge', startup: 650, active: 430, recovery: 860, offset: 34, width: 100, depth: 88, moveSpeed: 860, hitstop: 100, hitstun: 440, kbX: 430, dmgMul: 1.2, launch: true, armor: true, attackClass: 'normal', label: 'Paint Charge' },
  verdict: { id: 'verdict', startup: 860, active: 160, recovery: 980, offset: 110, width: 300, depth: 160, hitstop: 120, hitstun: 460, kbX: 400, dmgMul: 1.12, launch: true, armor: true, attackClass: 'red', special: 'verdict', label: "Curator's Verdict" },
  gallery_sweep: { id: 'gallery_sweep', startup: 640, active: 80, recovery: 820, offset: 0, width: 0, depth: 0, hitstop: 0, hitstun: 360, kbX: 280, dmgMul: 0.95, launch: false, armor: true, attackClass: 'yellow', special: 'gallerySweep', label: 'Gallery Sweep' },
  color_rain: { id: 'color_rain', startup: 620, active: 80, recovery: 760, offset: 0, width: 0, depth: 0, hitstop: 0, hitstun: 360, kbX: 260, dmgMul: 0.8, launch: false, armor: true, attackClass: 'purple', special: 'colorRain', label: 'Color Rain' },

  // -- second basics (normal class, contrasting range/speed) & Warden signatures --
  dull_ram: { id: 'dull_ram', startup: 340, active: 90, recovery: 380, offset: 30, width: 66, depth: 58, hitstop: 55, hitstun: 300, kbX: 300, dmgMul: 0.85, attackClass: 'normal', label: 'Shoulder Ram' },
  rusher_rip: { id: 'rusher_rip', startup: 350, active: 90, recovery: 380, offset: 38, width: 76, depth: 60, hitstop: 55, hitstun: 300, kbX: 230, dmgMul: 0.85, attackClass: 'normal', label: 'Rising Rip' },
  spitter_whip: { id: 'spitter_whip', startup: 470, active: 110, recovery: 480, offset: 60, width: 118, depth: 60, hitstop: 55, hitstun: 320, kbX: 260, dmgMul: 0.85, attackClass: 'normal', label: 'Hose Whip' },
  gilded_stomp: { id: 'gilded_stomp', startup: 560, active: 120, recovery: 680, offset: 0, width: 232, depth: 124, hitstop: 85, hitstun: 360, kbX: 300, dmgMul: 0.9, attackClass: 'normal', label: 'Quake Stomp' },
  neon_crescent: { id: 'neon_crescent', startup: 420, active: 70, recovery: 420, offset: 0, width: 0, depth: 0, hitstop: 0, hitstun: 320, kbX: 220, dmgMul: 0.85, launch: false, attackClass: 'normal', special: 'crescent', label: 'Crescent Cast' },
  boss_backhand: { id: 'boss_backhand', startup: 540, active: 150, recovery: 660, offset: 0, width: 236, depth: 104, hitstop: 95, hitstun: 400, kbX: 320, dmgMul: 0.9, launch: true, armor: true, attackClass: 'normal', label: 'Backhand Roller' },
  warden_toll: { id: 'warden_toll', startup: 700, active: 130, recovery: 820, offset: 0, width: 250, depth: 124, hitstop: 105, hitstun: 420, kbX: 300, dmgMul: 1.1, launch: true, armor: true, attackClass: 'yellow', label: 'Iron Toll' },
  spark_flurry: { id: 'spark_flurry', startup: 420, active: 200, recovery: 520, offset: 34, width: 116, depth: 74, moveSpeed: 720, hitstop: 95, hitstun: 440, kbX: 380, dmgMul: 1.15, launch: true, armor: true, attackClass: 'red', label: 'Spark Flurry' },
};

const MOVE_ORDER = ['jab', 'cross', 'finisher'] as const;

interface EnemyBase {
  hp: number;
  dmg: number;
  speed: number;
  radius: number;
  scale: number;
  chroma: number;
  elite?: boolean;
  boss?: boolean;
}

const ENEMY_BASE: Record<EnemyKind, EnemyBase> = {
  dull: { hp: 30, dmg: 8, speed: 98, radius: 24, scale: 1.0, chroma: 2 },
  rusher: { hp: 22, dmg: 10, speed: 142, radius: 23, scale: 0.95, chroma: 2 },
  spitter: { hp: 24, dmg: 9, speed: 102, radius: 23, scale: 0.98, chroma: 2 },
  gilded: { hp: 80, dmg: 13, speed: 82, radius: 28, scale: 1.14, chroma: 5, elite: true },
  neon_rusher: { hp: 40, dmg: 12, speed: 170, radius: 24, scale: 1.0, chroma: 5, elite: true },
  curator: { hp: 260, dmg: 15, speed: 94, radius: 46, scale: 1.56, chroma: 15, boss: true },
};

/** Poise (stagger armour) for strong enemies. Regular goons keep responsive hitstun. */
export interface PoiseConfig {
  max: number;
  breakMs: number;
  fortifyMs: number;
  regenDelayMs: number;
  regenPerS: number;
}
export const ENEMY_POISE: Partial<Record<EnemyKind, PoiseConfig>> = {
  gilded: { max: 70, breakMs: 900, fortifyMs: 2000, regenDelayMs: 1500, regenPerS: 25 },
  neon_rusher: { max: 50, breakMs: 700, fortifyMs: 1500, regenDelayMs: 1500, regenPerS: 20 },
  curator: { max: 140, breakMs: 1100, fortifyMs: 3500, regenDelayMs: 2000, regenPerS: 30 },
};

/** Poise for the two Warden champions (overrides the base kind's poise config). */
export const WARDEN_POISE: Record<WardenKind, PoiseConfig> = {
  iron: { max: 100, breakMs: 900, fortifyMs: 1800, regenDelayMs: 1500, regenPerS: 25 },
  sparks: { max: 65, breakMs: 700, fortifyMs: 1400, regenDelayMs: 1500, regenPerS: 20 },
};

/** Poise damage dealt by each player damage source. */
export const POISE_DAMAGE: Partial<Record<DamageSource, number>> = {
  jab: 4, cross: 5, finisher: 12, divekick: 10, streak: 8,
  burst: 24, wave: 8, bolt: 4, rising: 16, slam: 24, bomb: 20, crit: 38,
  shock: 8, puddle: 4, zone: 2, stain: 0, thorns: 0, ember: 16,
};

/** Guard stagger added by enemy attacks (used when hitPlayer isn't given an explicit value). */
const ENEMY_ATTACK_STAGGER: Record<string, number> = {
  dull_swing: 22,
  can_crusher: 45,
  rusher_dash: 24,
  slide_sweep: 26,
  gilded_slam: 34,
  fault_line: 48,
  neon_dash: 28,
  boss_sweep: 32,
  boss_charge: 38,
  verdict: 50,
  dull_ram: 18,
  rusher_rip: 18,
  spitter_whip: 20,
  gilded_stomp: 36,
  boss_backhand: 36,
  warden_toll: 40,
  spark_flurry: 30,
};

const BOSS_PHASE1_PATTERN = ['verdict', 'boss_sweep', 'boss_backhand', 'boss_charge', 'boss_sweep'];
const BOSS_PHASE2_PATTERN = ['color_rain', 'gallery_sweep', 'verdict', 'boss_backhand', 'boss_charge', 'boss_sweep', 'gallery_sweep'];

/** Cooldown between enemy signature specials (normal attacks remain the default pressure). */
const SPECIAL_COOLDOWN_MS: Record<EnemyKind, number> = {
  dull: 3000, rusher: 2800, spitter: 3200, gilded: 3600, neon_rusher: 3200, curator: 0,
};
const ENTRY_RUN_SPEED: Record<EnemyKind, number> = {
  dull: 360, rusher: 520, spitter: 380, gilded: 300, neon_rusher: 500, curator: 300,
};
const ENTRY_OPENING_COOLDOWN: Record<EnemyKind, number> = {
  dull: 620, rusher: 520, spitter: 640, gilded: 640, neon_rusher: 540, curator: 520,
};
export function enemyDeathDuration(kind: EnemyKind): number {
  if (kind === 'curator') return ENEMY_DEATH_MS_BOSS;
  if (kind === 'gilded' || kind === 'neon_rusher') return ENEMY_DEATH_MS_ELITE;
  return ENEMY_DEATH_MS_REGULAR;
}

export function isEnemyKind(kind: EntityKind): kind is EnemyKind {
  return kind !== 'rin';
}

export interface AttackRuntime {
  id: string;
  def: MoveDef;
  t: number;
  hit: Set<number>;
  effectDone: boolean;
  advanced: boolean;
  connected: boolean;
  targetX?: number;
  targetY?: number;
  moveDir?: 1 | -1;
  /** Effective defense class for this cast (Sunder can surface a RED cast as PURPLE). */
  attackClass?: AttackClass;
}

/** Side-lane staging info for an enemy that warns then runs into the arena. */
export interface EntryInfo {
  side: 'left' | 'right';
  laneY: number;
  targetX: number;
  targetY: number;
  /** Remaining warning time before the run-in starts (0 once entering). */
  warnMs: number;
  warnTotalMs: number;
  entering: boolean;
  done: boolean;
  speed: number;
}

export interface SpawnWarning {
  id: number;
  kind: EnemyKind;
  side: 'left' | 'right';
  laneY: number;
  remainingMs: number;
  totalMs: number;
}

export interface FighterAI {
  token: boolean;
  cooldownMs: number;
  attackId: string | null;
  orbitDir: 1 | -1;
  orbitPhase: number;
  /** Cooldown before the next signature special. */
  specialCooldownMs: number;
  /** Warden champions cycle through their own attack pattern instead of the token AI. */
  wardenStep?: number;
  entryOrder?: number;
  hitWall?: boolean;
  boss?: {
    phase: 1 | 2;
    pattern: string[];
    patternIndex: number;
    attackCooldownMs: number;
    phase2Triggered: boolean;
    summonDone: boolean;
  };
}

export interface Fighter {
  id: number;
  kind: EntityKind;
  side: 'player' | 'enemy';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: 1 | -1;
  radius: number;
  scale: number;
  hp: number;
  maxHp: number;
  ink: number;
  damage: number;
  state: FighterState;
  stateMs: number;
  attack: AttackRuntime | null;
  moving: boolean;
  flashMs: number;
  invulnMs: number;
  /** Roll-only i-frames (normal and RED attacks whiff; PURPLE/YELLOW ignore them). */
  rollIFramesMs: number;
  dead: boolean;
  deathMs: number;
  /** Length of the tiered death sequence (0 while alive). */
  deathDurationMs: number;
  deathDir: 1 | -1;
  /** Side-lane staging/entry plan (enemies only; set while state === 'spawn'). */
  entry?: EntryInfo;
  /** Remaining free air jumps (player only; reset on landing). */
  airJumpsLeft: number;
  /** True from the moment the double jump fires until landing — drives the flip frames. */
  doubleJumped: boolean;
  /** One air attack per jump (dive kick). */
  airAttackUsed: boolean;
  /** Cooldown before the next Evade Roll. */
  rollCooldownMs: number;
  // statuses
  stainStacks: number;
  stainMs: number;
  stainTickMs: number;
  stainMax: number;
  markedMs: number;
  armor: boolean;
  shield: number;
  shieldMs: number;
  chromaValue: number;
  elite: boolean;
  isBoss: boolean;
  /** Warden champion variant ('iron' = Gilded-based, 'sparks' = Neon Rusher-based); null for normal enemies. */
  warden: WardenKind | null;
  /** Endless Ascendant Curator variant flag (Endless pass). */
  ascendant: boolean;
  /** Stagger armour for strong enemies (0 for regular goons and the player). */
  poise: number;
  poiseMax: number;
  /** When > 0 poise is locked at full and cannot be broken again. */
  poiseFortifyMs: number;
  poiseRegenDelayMs: number;
  ai: FighterAI;
}

export interface PlayerProjectile {
  id: number;
  kind: 'wave' | 'bolt';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  lifeMs: number;
  ageMs: number;
  hit: Set<number>;
}

export interface TimedBlast {
  id: number;
  x: number;
  y: number;
  radius: number;
  delayMs: number;
  elapsedMs: number;
  damage: number;
  source: 'player' | 'enemy';
  kind: 'puddle' | 'glob' | 'rain' | 'bomb' | 'geyser' | 'cross' | 'gallery' | 'colorRain' | 'crescent';
  attackClass?: AttackClass;
  fromX?: number;
  fromY?: number;
  travelMs?: number;
  exploded: boolean;
  launch?: boolean;
}

/** A utility pickup lying in the arena. */
export interface Pickup {
  id: number;
  kind: ItemKind;
  x: number;
  y: number;
  z: number;
  vz: number;
  ageMs: number;
  landed: boolean;
}

export interface PaintZone {
  id: number;
  x: number;
  y: number;
  radius: number;
  msLeft: number;
  tickMs: number;
  intervalMs: number;
  damage: number;
}

export interface PlayerBuffers {
  attackMs: number;
  jumpMs: number;
  /** Short window after pressing Defend so a same-beat Attack/Jump still counts as a command. */
  defendMs: number;
}

export interface CombatDebugSnapshot {
  phase: SimPhase;
  timeMs: number;
  hitstopMs: number;
  finishTimerMs: number;
  readyToFinish: boolean;
  exitOpen: boolean;
  exitOpenMs: number;
  exitReached: boolean;
  /** Endless Depths readouts (0 / empty / false in story runs). */
  depth: number;
  affixes: AffixState[];
  ascendantEncounter: boolean;
  /** Ember Ward / Cinder Pact state. */
  ember: number;
  emberCap: number;
  cinderPact: boolean;
  cinderPactUsed: boolean;
  player: {
    x: number; y: number; z: number; hp: number; maxHp: number; ink: number; state: FighterState;
    facing: number; invulnMs: number; comboCount: number; comboTimerMs: number;
    shield: number; dashCharges: number; maxDashCharges: number; attack: string | null; attackT: number;
    airJumpsLeft: number; doubleJumped: boolean; rollCooldownMs: number; heldItem: ItemKind | null;
    attackPhase: string | null;
    guardStagger: number; guardFreshMs: number; parryCritMs: number; guardLockMs: number;
    mpRegenPerS: number;
    rollIFramesMs: number; dead: boolean; deathMs: number; deathDurationMs: number;
  };
  warnings: SpawnWarning[];
  enemies: Array<{
    id: number; kind: EnemyKind; x: number; y: number; z: number; hp: number; maxHp: number; state: FighterState;
    facing: number; attack: string | null; attackT: number; attackClass: AttackClass | null;
    token: boolean; dead: boolean; armor: boolean;
    markedMs: number; stainStacks: number; elite: boolean; isBoss: boolean; invulnMs: number;
    warden: WardenKind | null; ascendant: boolean;
    poise: number; poiseMax: number; poiseFortifyMs: number;
    deathMs: number; deathDurationMs: number; deathDir: number;
    entrySide: 'left' | 'right' | null; entryWarnMs: number; entryWarnTotalMs: number;
    entryEntering: boolean; entryLaneY: number;
  }>;
  heldItem: ItemKind | null;
  pickupPrompt: { id: number; kind: ItemKind; usable: boolean; reason: string | null } | null;
  pickups: Array<{ id: number; kind: ItemKind; x: number; y: number; z: number; landed: boolean }>;
  waveIndex: number;
  waveCount: number;
  aliveEnemies: number;
  blasts: number;
  projectiles: number;
  zones: number;
  rawChroma: number;
  blastInfo: Array<{ x: number; y: number; radius: number; remainingMs: number; source: 'player' | 'enemy'; kind: string; attackClass?: AttackClass; fromX?: number; fromY?: number; travelMs?: number }>;
  zoneInfo: Array<{ x: number; y: number; radius: number; msLeft: number }>;
  playerProjectiles: number;
}

export class CombatSim {
  readonly loadout: CombatLoadout;
  readonly encounterDistrict: DistrictId;
  readonly nodeType: NodeType;
  readonly totalWaves: number;
  rng: Rng;

  timeMs = 0;
  hitstopMs = 0;
  finishTimerMs = 0;
  phase: SimPhase = 'fighting';

  player!: Fighter;
  enemies: Fighter[] = [];
  projectiles: PlayerProjectile[] = [];
  blasts: TimedBlast[] = [];
  zones: PaintZone[] = [];
  pickups: Pickup[] = [];
  /** One-slot utility holder: only Chroma Bombs are stored; other pickups apply on touch. */
  heldItem: ItemKind | null = null;

  waves: EnemyType[][];
  waveIndex = 0;
  /** Warden champion guarding this encounter (set for nodeType 'warden'); null otherwise. */
  wardenKind: WardenKind | null = null;
  /** Endless Ascendant Curator variant (Endless pass; false in the story run). */
  ascendantEncounter = false;
  waveDelayMs = -1;
  private waveQueued = false;
  private rawChroma = 0;
  private events: SimEvent[] = [];
  private nextId = 1;
  private nextEffectId = 1;
  private accumulator = 0;

  // exit / cleared state
  exitOpen = false;
  exitOpenMs = 0;
  exitReached = false;

  // player mechanics
  buffered: PlayerBuffers = { attackMs: 0, jumpMs: 0, defendMs: 0 };
  /** Time left in which a freshly started guard counts as a Perfect Parry. */
  guardFreshMs = 0;
  /** Time left in which Attack performs the Crit Sweep after a Perfect Parry. */
  parryCritMs = 0;
  /** 0..GUARD_STAGGER_MAX; filled by blocked hits. */
  guardStagger = 0;
  /** Endless Depths: 1-based depth (0 = story run). Drives linear HP/damage scaling. */
  endlessDepth = 0;
  /** Active Endless affixes for this room (max 2, empty in story runs). */
  affixes: AffixState[] = [];
  /** Cinder Pact boon active for this run. */
  cinderPact = false;
  /** Ember Ward: Embers stored from blocked hits (cap = emberCap()). */
  ember = 0;
  /** Cinder Pact: true once the once-per-room ember burst has fired. */
  cinderPactUsed = false;
  /** Counts down after a block; while positive the meter does not decay. */
  private guardStaggerQuietMs = 0;
  /** Lockout after a Guard Break recovery. */
  guardLockMs = 0;
  /** After a guard break, holding Defend through recovery will not auto-guard. */
  private needDefendRelease = false;
  private parryCount = 0;
  private critCount = 0;
  dashCharges = 1;
  maxDashCharges = 1;
  dashRechargeMs = 0;
  dashRechargeDuration = 500;
  comboCount = 0;
  comboTimerMs = 0;
  maxComboReached = 0;
  dashHitSet = new Set<number>();
  secondWindUsed = false;
  // run detection / input history
  private prevDefend = false;
  /** True only on the fixed step where Defend transitions from up to down. */
  private defendEdge = false;
  private prevMoveSign = 0;
  private runDir: 1 | -1 = 1;
  private runHoldMs = 0;
  private lastTapDir: -1 | 0 | 1 = 0;
  private lastReleaseAt = -9999;
  private runDustMs = 0;
  /** Last recognised command label, surfaced for training/debug UI. */
  lastSpecial: SpecialMoveId | null = null;

  // bookkeeping
  private tokenGrantCooldownMs = 0;
  private stats = {
    kills: 0, elitesKilled: 0, damageDealt: 0, damageTaken: 0,
  };
  private roomBonusGiven = false;

  constructor(init: CombatInit) {
    this.loadout = { ...init.loadout, tags: { ...init.loadout.tags } };
    this.encounterDistrict = init.district;
    this.nodeType = init.nodeType;
    this.waves = init.waves.map((w) => w.slice());
    this.totalWaves = this.waves.length;
    this.rng = new Rng(init.seed);
    this.secondWindUsed = !!init.loadout.secondWindUsed;
    this.wardenKind = init.warden ?? null;
    this.ascendantEncounter = !!init.ascendant;
    this.endlessDepth = Math.max(0, Math.floor(init.depth ?? 0));
    this.affixes = (init.affixes ?? []).slice(0, 2).map((a) => ({ id: a.id, rank: a.rank }));
    this.cinderPact = !!init.loadout.cinderPact;

    this.maxDashCharges = 1;
    this.dashCharges = 1;
    this.dashRechargeDuration = this.dashCooldownMs();

    this.player = this.makePlayer();
    this.player.ink = Math.max(0, Math.min(MP_CAP, this.loadout.ink + this.roomStartInk()));
    // Cinder Pact: rooms start with +1 Ember when Ember Ward is held.
    this.ember = this.cinderPact && this.t('ember_ward') > 0 ? Math.min(1, this.emberCap()) : 0;
    this.spawnWave(0);
  }

  // ── data helpers ─────────────────────────────────────────────────────────

  private t(id: TagId): number {
    return this.loadout.tags[id] ?? 0;
  }

  /** True when a Shrine curse is afflicting this run. */
  hasCurse(id: CurseId): boolean {
    return this.loadout.curses?.includes(id) ?? false;
  }

  /** True when a Forge gauntlet temper has been bought for this run. */
  hasTemper(id: TemperId): boolean {
    return this.loadout.tempers?.includes(id) ?? false;
  }

  /** Endless affix rank (0 = not active, 1 = rank I, 2 = rank II). */
  affixRank(id: AffixId): 0 | 1 | 2 {
    const a = this.affixes.find((x) => x.id === id);
    return a ? a.rank : 0;
  }

  /** Ember Ward storage cap: 3 (+1 per extra stack) + 1 with Cinder Hoard; 0 without Ember Ward. */
  emberCap(): number {
    const stacks = this.t('ember_ward');
    if (stacks <= 0) return 0;
    return 3 + Math.max(0, stacks - 1) + (this.hasTemper('cinder_hoard') ? 1 : 0);
  }

  /** Linear Endless depth scaling: +7% HP per depth beyond 1 (story/story = 1). */
  private depthHpMul(): number {
    return this.endlessDepth > 0 ? 1 + 0.07 * (this.endlessDepth - 1) : 1;
  }

  /** Linear Endless depth scaling: +4% enemy damage per depth beyond 1. */
  private depthDmgMul(): number {
    return this.endlessDepth > 0 ? 1 + 0.04 * (this.endlessDepth - 1) : 1;
  }

  /** Blood Moon: enemy specials recover 15% / 25% faster. */
  private specialCooldownMul(): number {
    const r = this.affixRank('blood_moon');
    return r === 2 ? 0.75 : r === 1 ? 0.85 : 1;
  }

  /** Frenzy: enemies wait 20% / 35% less between attacks. */
  private attackCooldownMul(): number {
    const r = this.affixRank('frenzy');
    return r === 2 ? 0.65 : r === 1 ? 0.8 : 1;
  }

  /** Iron Hide: strong enemies and Wardens gain +40% / +80% poise. */
  private poiseAffixMul(): number {
    const r = this.affixRank('iron_hide');
    return r === 2 ? 1.8 : r === 1 ? 1.4 : 1;
  }

  /** Swift: enemies move 12% / 24% faster. */
  private speedMul(): number {
    const r = this.affixRank('swift');
    return r === 2 ? 1.24 : r === 1 ? 1.12 : 1;
  }

  /** Grasp: Evade Roll cooldown +25% / +50%. */
  private graspRollMul(): number {
    const r = this.affixRank('grasp');
    return r === 2 ? 1.5 : r === 1 ? 1.25 : 1;
  }

  /** Sunder: chance for a RED special to surface as PURPLE (50% / 100%). */
  private sunderChance(): number {
    const r = this.affixRank('sunder');
    return r === 2 ? 1 : r === 1 ? 0.5 : 0;
  }

  get maxHp(): number {
    return this.loadout.maxHp;
  }

  private makePlayer(): Fighter {
    return {
      id: 0, kind: 'rin', side: 'player',
      x: 300, y: 585, z: 0, vx: 0, vy: 0, vz: 0, facing: 1,
      radius: 24, scale: 1.0,
      hp: Math.min(this.loadout.hp, this.loadout.maxHp), maxHp: this.loadout.maxHp, ink: 0, damage: 0,
      state: 'idle', stateMs: 0, attack: null, moving: false,
      flashMs: 0, invulnMs: 0, rollIFramesMs: 0, dead: false, deathMs: 0, deathDurationMs: 0, deathDir: 1,
      airJumpsLeft: 1, doubleJumped: false, airAttackUsed: false, rollCooldownMs: 0,
      stainStacks: 0, stainMs: 0, stainTickMs: 0, stainMax: 0, markedMs: 0,
      armor: false, shield: 0, shieldMs: 0, chromaValue: 0, elite: false, isBoss: false, warden: null, ascendant: false,
      poise: 0, poiseMax: 0, poiseFortifyMs: 0, poiseRegenDelayMs: 0,
      ai: { token: false, cooldownMs: 0, attackId: null, orbitDir: 1, orbitPhase: 0, specialCooldownMs: 0 },
    };
  }

  private styleIs(style: StyleId): boolean {
    return this.loadout.style === style;
  }

  private outMul(): number {
    // Last Stroke: +30% damage while below 35% HP.
    return this.t('last_stroke') > 0 && this.player.hp > 0 && this.player.hp / this.player.maxHp < 0.35 ? 1.3 : 1;
  }

  private meleeStyleMul(): number {
    // Forge temper: Whet Ink raises gauntlet/melee strike damage by 12% for the run.
    return this.hasTemper('whet_ink') ? 1.12 : 1;
  }

  getJabDamage(): number {
    return 6 * this.meleeStyleMul() * (1 + 0.3 * this.t('one_two')) * this.outMul();
  }

  getCrossDamage(): number {
    return 8 * this.meleeStyleMul() * (1 + 0.3 * this.t('one_two')) * this.outMul();
  }

  getFinisherDamage(): number {
    return 14 * this.meleeStyleMul() * (this.styleIs('street') ? 1.15 : 1) * (1 + 0.25 * this.t('heavy_line')) * this.outMul();
  }

  getDiveKickDamage(): number {
    return 10 * this.meleeStyleMul() * (1 + 0.5 * this.t('skyline')) * this.outMul();
  }

  getStreakDamage(): number {
    return 10 * this.meleeStyleMul() * this.outMul();
  }

  getBurstDamage(): number {
    return 20 * (this.styleIs('ink') ? 1.15 : 1) * this.outMul();
  }

  getChromaWaveDamage(): number {
    return 12 * (this.styleIs('ink') ? 1.15 : 1) * this.outMul();
  }

  getRisingDamage(): number {
    return 16 * this.meleeStyleMul() * this.outMul();
  }

  getSlamDamage(): number {
    return 18 * (this.styleIs('ink') ? 1.15 : 1) * this.outMul();
  }

  getBombDamage(): number {
    return 20 * this.outMul();
  }

  burstRadius(): number {
    return 150 * (this.styleIs('ink') ? 1.12 : 1) * (1 + 0.2 * this.t('big_burst'));
  }

  slamRadius(): number {
    return 128 * (1 + 0.2 * this.t('big_burst'));
  }

  /** MP cost of a super; Flow gets Rising Ink cheaper. */
  specialCost(id: SpecialMoveId): number {
    switch (id) {
      case 'chroma_wave': return 25;
      case 'rising_ink': return this.styleIs('flow') ? 24 : 30;
      case 'paint_slam': return 30;
      default: return 35;
    }
  }

  private inkGainMul(): number {
    const base = (1 + 0.25 * (this.styleIs('ink') ? 1 : 0)) * (1 + 0.2 * this.t('quick_dry')) * (1 + 0.15 * this.t('overflow'));
    return base * (this.hasCurse('empty_vessel') ? 0.8 : 1);
  }

  private roomStartInk(): number {
    return (this.styleIs('ink') ? 25 : 0) + 20 * this.t('overflow');
  }

  /** Passive MP regeneration per second. All MP-gain bonuses apply; Steady Drip boosts regen only. */
  mpRegenRate(): number {
    return MP_REGEN_BASE * this.inkGainMul() * (1 + 0.4 * this.t('steady_drip'));
  }

  getCritDamage(): number {
    return 24 * this.meleeStyleMul() * this.outMul();
  }

  private guardLocked(): boolean {
    return this.guardLockMs > 0 || this.needDefendRelease;
  }

  private moveSpeed(): number {
    return 240 * (this.styleIs('flow') ? 1.1 : 1);
  }

  private runSpeed(): number {
    return this.moveSpeed() * (this.styleIs('flow') ? 1.6 : 1.5);
  }

  private doubleJumpVz(): number {
    return this.styleIs('flow') ? 570 : 510;
  }

  /** Evade-roll cooldown; Double Step removes it. */
  rollCooldownMs(): number {
    if (this.t('double_step') > 0) return 0;
    const stackMul = Math.max(0.4, 1 - 0.2 * this.t('slick_steps'));
    const curseMul = this.hasCurse('leaden_arms') ? 1.2 : 1;
    const graspMul = this.graspRollMul();
    return Math.round(ROLL_COOLDOWN_MS * (this.styleIs('flow') ? 0.75 : 1) * stackMul * curseMul * graspMul);
  }

  private rollIFrames(): number {
    return 250 + 40 * this.t('ghost_step') + (this.styleIs('flow') ? 30 : 0);
  }

  /** Legacy dash helper retained for any external tooling: now reflects roll cooldown. */
  dashCooldownMs(): number {
    return this.rollCooldownMs();
  }

  private stainMaxStacks(): number {
    return 5 + 2 * Math.max(0, this.t('stain') - 1);
  }

  private addInk(amount: number): void {
    if (amount <= 0 || this.player.dead) return;
    this.player.ink = Math.max(0, Math.min(BASE_INK_CAP, this.player.ink + amount));
  }

  // ── events ───────────────────────────────────────────────────────────────

  takeEvents(): SimEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  private emit(ev: SimEvent): void {
    this.events.push(ev);
  }

  // ── main stepping ────────────────────────────────────────────────────────

  get readyToFinish(): boolean {
    if (this.phase === 'defeat') return this.finishTimerMs <= 0;
    return this.phase === 'victory' && this.exitReached;
  }

  /** Advance simulation with an accumulator (maxSteps prevents spiral-of-death). */
  advance(dtMs: number, input: InputFrameLike, maxSteps = 12): void {
    if (dtMs <= 0) return;
    this.accumulator += Math.min(dtMs, 100);
    let steps = 0;
    let first = true;
    while (this.accumulator >= STEP_MS && steps < maxSteps) {
      const frame: InputFrameLike = first
        ? input
        : { moveX: input.moveX, moveY: input.moveY, attack: false, jump: false, defend: input.defend };
      this.stepFixed(frame);
      this.accumulator -= STEP_MS;
      first = false;
      steps++;
      if (this.readyToFinish) {
        this.accumulator = 0;
        break;
      }
    }
    if (steps >= maxSteps && this.accumulator > STEP_MS * 4) this.accumulator = 0;
  }

  /** One fixed simulation step (16.666… ms). Exposed for deterministic tests and bots. */
  stepFixed(input: InputFrameLike): void {
    const dt = STEP_MS;

    // Buffer input edges even during hitstop so combo/super/pickup commands stay responsive.
    if (this.phase === 'fighting' || this.phase === 'victory') {
      if (input.attack) this.buffered.attackMs = 200;
      if (input.jump) this.buffered.jumpMs = 140;
      const wasDefend = this.prevDefend;
      if (input.defend && !wasDefend) {
        // A fresh Defend press opens the same-beat command window. Only this edge can arm Perfect Parry.
        this.buffered.defendMs = 200;
      }
      this.defendEdge = input.defend && !wasDefend;
      this.prevDefend = input.defend;
    }

    if (this.phase === 'defeat') {
      this.timeMs += dt;
      if (this.finishTimerMs > 0) this.finishTimerMs = Math.max(0, this.finishTimerMs - dt);
      for (const e of this.enemies) {
        if (e.dead) e.deathMs += dt;
      }
      if (this.player.dead) this.player.deathMs += dt;
      return;
    }

    if (this.phase === 'victory') {
      this.updateCleared(dt, input);
      return;
    }

    if (this.hitstopMs > 0) {
      this.hitstopMs = Math.max(0, this.hitstopMs - dt);
      this.decayBuffers(dt);
      // Keep the held-defend edge state current so face buttons pressed during hitstop still count.
      return;
    }

    this.timeMs += dt;
    this.tickGlobalTimers(dt);
    this.updatePlayer(dt, input);
    this.updateEnemies(dt);
    this.updatePlayerProjectiles(dt);
    this.updateBlasts(dt);
    this.updateZones(dt);
    this.updateStatuses(dt);
    this.updatePickups(dt);
    this.resolvePushboxes();
    this.clampAll();
    this.updateWaveFlow(dt);
  }

  /** Cleared-room simulation: no more combat; run, jump, roll and pick items up, then reach the exit. */
  private updateCleared(dt: number, input: InputFrameLike): void {
    this.timeMs += dt;
    this.exitOpenMs = Math.min(EXIT_OPEN_DELAY_MS, this.exitOpenMs + dt);
    this.tickGlobalTimers(dt);
    this.updatePlayer(dt, input, true);
    this.updatePlayerProjectiles(dt);
    this.updateBlasts(dt);
    this.updateZones(dt);
    this.updatePickups(dt);
    this.clampAll();
    const p = this.player;
    if (this.exitOpenMs >= EXIT_OPEN_DELAY_MS && p.x >= EXIT_TRIGGER_X && p.z <= 20 && !this.exitReached) {
      this.exitReached = true;
      this.emit({ type: 'stageExit', x: p.x, y: p.y });
    }
  }

  private decayBuffers(dt: number): void {
    this.buffered.attackMs = Math.max(0, this.buffered.attackMs - dt);
    this.buffered.jumpMs = Math.max(0, this.buffered.jumpMs - dt);
    this.buffered.defendMs = Math.max(0, this.buffered.defendMs - dt);
  }

  private tickGlobalTimers(dt: number): void {
    const p = this.player;
    this.decayBuffers(dt);
    if (this.tokenGrantCooldownMs > 0) this.tokenGrantCooldownMs = Math.max(0, this.tokenGrantCooldownMs - dt);
    if (this.comboTimerMs > 0) {
      this.comboTimerMs -= dt;
      if (this.comboTimerMs <= 0) {
        this.comboTimerMs = 0;
        this.comboCount = 0;
      }
    }
    if (p.rollCooldownMs > 0) p.rollCooldownMs = Math.max(0, p.rollCooldownMs - dt);
    if (p.rollIFramesMs > 0) p.rollIFramesMs = Math.max(0, p.rollIFramesMs - dt);
    if (this.guardLockMs > 0) this.guardLockMs = Math.max(0, this.guardLockMs - dt);
    if (this.guardFreshMs > 0) this.guardFreshMs = Math.max(0, this.guardFreshMs - dt);
    if (this.parryCritMs > 0) this.parryCritMs = Math.max(0, this.parryCritMs - dt);
    if (this.guardStagger > 0 && this.phase === 'fighting') {
      if (this.guardStaggerQuietMs > 0) this.guardStaggerQuietMs = Math.max(0, this.guardStaggerQuietMs - dt);
      else this.guardStagger = Math.max(0, this.guardStagger - GUARD_STAGGER_DECAY_PER_S * (dt / 1000));
    }
    // Gradual MP regeneration only while a fight is live (no pause/hitstop/cleared/defeat farming).
    if (this.phase === 'fighting' && !p.dead && p.ink < MP_CAP) {
      this.addInk(this.mpRegenRate() * (dt / 1000));
    }
    // common entity timers
    for (const f of [p, ...this.enemies]) {
      if (f.flashMs > 0) f.flashMs = Math.max(0, f.flashMs - dt);
      if (f.invulnMs > 0) f.invulnMs = Math.max(0, f.invulnMs - dt);
      if (f.markedMs > 0) {
        f.markedMs = Math.max(0, f.markedMs - dt);
      }
      if (f.shieldMs > 0) {
        f.shieldMs = Math.max(0, f.shieldMs - dt);
        if (f.shieldMs <= 0) f.shield = 0;
      }
      if (f.ai.cooldownMs > 0) f.ai.cooldownMs = Math.max(0, f.ai.cooldownMs - dt);
      if (f.side === 'enemy' && f.ai.specialCooldownMs > 0) f.ai.specialCooldownMs = Math.max(0, f.ai.specialCooldownMs - dt);
      if (f.side === 'enemy' && f.ai.boss && f.ai.boss.attackCooldownMs > 0 && (f.state === 'idle' || f.state === 'move')) {
        f.ai.boss.attackCooldownMs = Math.max(0, f.ai.boss.attackCooldownMs - dt);
      }
    }
    // Strong-enemy poise: fortify lock, then delayed regeneration after not being hit.
    for (const e of this.enemies) {
      if (e.dead || e.poiseMax <= 0) continue;
      if (e.poiseFortifyMs > 0) {
        e.poiseFortifyMs = Math.max(0, e.poiseFortifyMs - dt);
      } else if (e.poise > 0 && e.poise < e.poiseMax) {
        if (e.poiseRegenDelayMs > 0) e.poiseRegenDelayMs = Math.max(0, e.poiseRegenDelayMs - dt);
        else {
          const cfg = this.poiseCfgOf(e);
          if (cfg) e.poise = Math.min(e.poiseMax, e.poise + cfg.regenPerS * (dt / 1000));
        }
      }
    }
    // dead cleanup: keep bodies alive for the full tiered death sequence + ink dissolve
    for (const e of this.enemies) {
      if (e.dead) e.deathMs += dt;
    }
    this.enemies = this.enemies.filter((e) => {
      if (!e.dead) return true;
      if (e.isBoss) return true;
      const hold = e.deathDurationMs > 0 ? e.deathDurationMs + 380 : 1800;
      return e.deathMs < hold;
    });
  }

  // ── player ───────────────────────────────────────────────────────────────

  /**
   * Super direction is strictly the direction held when Attack executes.
   * There is no remembered "last Defend direction", so Defend + Attack without an arrow
   * is always Ink Burst, never a repeat of the previous super.
   */
  private commandDir(input: InputFrameLike): SpecialDir {
    // A firm 0.5 threshold keeps a half-released analog stick from counting as a held arrow.
    if (input.moveY < -0.5) return 'up';
    if (input.moveY > 0.5) return 'down';
    if (Math.abs(input.moveX) > 0.5) return input.moveX > 0 ? 'right' : 'left';
    return 'neutral';
  }

  private emitNoMp(cost: number): void {
    const p = this.player;
    this.emit({ type: 'noMp', x: p.x, y: p.y, amount: cost });
  }

  private autoFace(): void {
    const p = this.player;
    let best: Fighter | null = null;
    let bestDist = 290;
    for (const e of this.enemies) {
      if (e.dead || e.state === 'spawn' || e.state === 'down' || e.state === 'getup' || e.invulnMs > 0) continue;
      const d = Math.hypot(e.x - p.x, (e.y - p.y) * 1.5);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    if (best) p.facing = best.x >= p.x ? 1 : -1;
  }

  /** True if Rin's solid body (grounded, not rolling) would overlap a live enemy body at its destination. */
  private playerBlockedAt(nx: number, ny: number): boolean {
    const p = this.player;
    if (p.z > 20 || p.dead) return false;
    for (const e of this.enemies) {
      if (e.dead || e.state === 'spawn' || e.state === 'down' || e.state === 'getup' || e.z > 18) continue;
      const minDx = (e.radius + p.radius) * 0.78;
      if (Math.abs(nx - e.x) < minDx && Math.abs(ny - e.y) < 26) return true;
    }
    return false;
  }

  /**
   * Solid player movement: walking/running into an enemy stops Rin at contact and never
   * displaces the enemy. Axes resolve separately so Rin can slide around a body.
   */
  private movePlayer(dx: number, dy: number): void {
    const p = this.player;
    if (p.z > 20) { p.x += dx; p.y += dy; return; }
    if (!this.playerBlockedAt(p.x + dx, p.y)) p.x += dx;
    if (!this.playerBlockedAt(p.x, p.y + dy)) p.y += dy;
  }

  private updatePlayer(dt: number, input: InputFrameLike, cleared = false): void {
    const p = this.player;
    if (p.dead) return;
    if (!input.defend) this.needDefendRelease = false;

    // ── run detection: double-tap a direction, or hold it for 0.35s ──────────
    const mxSign = Math.abs(input.moveX) > 0.35 ? (input.moveX > 0 ? 1 : -1) : 0;
    const prevSign = this.prevMoveSign;
    this.prevMoveSign = mxSign;
    let runRequested = false;
    if (mxSign === 0 && prevSign !== 0) {
      this.lastTapDir = prevSign as -1 | 1;
      this.lastReleaseAt = this.timeMs;
      this.runHoldMs = 0;
    }
    if ((p.state === 'idle' || p.state === 'move') && p.z <= 0) {
      if (mxSign !== 0) {
        if (prevSign === 0 && this.lastTapDir === mxSign && this.timeMs - this.lastReleaseAt <= 300) runRequested = true;
        if (prevSign === mxSign) this.runHoldMs += dt;
        else this.runHoldMs = 0;
        if (this.runHoldMs >= 350) runRequested = true;
      } else {
        this.runHoldMs = 0;
      }
    } else {
      this.runHoldMs = 0;
    }

    const guardBlocked = this.guardLocked();
    const specialHeld = !cleared && !guardBlocked && (input.defend || this.buffered.defendMs > 0);

    switch (p.state) {
      case 'idle':
      case 'move': {
        p.armor = false;
        // 1) Direct crit follow-up after a Perfect Parry. It beats supers, bomb throw and pickup.
        if (!cleared && this.parryCritMs > 0 && this.buffered.attackMs > 0) {
          this.buffered.attackMs = 0;
          this.startCritSweep(input);
          return;
        }
        // 2) super (Defend + currently-held direction + Attack) > pickup/attack > roll > block > jump > run > walk
        if (!cleared && this.buffered.attackMs > 0 && specialHeld) {
          this.buffered.attackMs = 0;
          this.tryStartSpecial(this.commandDir(input), input);
          return;
        }
        if (this.buffered.attackMs > 0) {
          // In combat, holding Defend (even while guard-locked) never grabs items; Defend + Attack is a command.
          const allowPickup = cleared || (!input.defend && !this.buffered.defendMs);
          if (allowPickup && this.tryPickup()) return;
          this.buffered.attackMs = 0;
          if (!cleared) {
            if (Math.abs(input.moveX) > 0.3) p.facing = input.moveX > 0 ? 1 : -1;
            else this.autoFace();
            if (this.heldItem === 'chroma_bomb') {
              this.startItemThrow();
              return;
            }
            this.startPlayerAttack('jab', 0, input);
            return;
          }
        }
        if (this.buffered.jumpMs > 0 && input.defend && !guardBlocked) {
          this.buffered.jumpMs = 0;
          this.startRoll(input);
          return;
        }
        if (input.defend && !guardBlocked) {
          this.startGuard();
          return;
        }
        if (this.buffered.jumpMs > 0) {
          this.buffered.jumpMs = 0;
          this.startJump(input, false);
          return;
        }
        if (runRequested && mxSign !== 0) {
          this.startRun(mxSign);
          return;
        }

        // free movement
        const speed = this.moveSpeed();
        const mx = input.moveX;
        const my = input.moveY;
        const mag = Math.hypot(mx, my);
        if (mag > 0.08) {
          this.movePlayer(mx * speed * (dt / 1000), my * speed * 0.72 * (dt / 1000));
          if (Math.abs(mx) > 0.25) p.facing = mx > 0 ? 1 : -1;
          p.moving = true;
          p.state = 'move';
        } else {
          p.moving = false;
          p.state = 'idle';
          this.autoFace();
        }
        p.vx = 0;
        p.vy = 0;
        break;
      }

      case 'run': {
        p.moving = true;
        if (!cleared && this.parryCritMs > 0 && this.buffered.attackMs > 0) {
          this.buffered.attackMs = 0;
          this.startCritSweep(input);
          return;
        }
        if (this.buffered.attackMs > 0) {
          const allowPickup = cleared || (!input.defend && !this.buffered.defendMs);
          if (allowPickup && this.tryPickup()) return;
          this.buffered.attackMs = 0;
          if (cleared) {
            // No attacks after the room is cleared; Attack is reserved for manual pickups.
          } else {
            p.facing = this.runDir;
            if (this.heldItem === 'chroma_bomb') {
              this.startItemThrow();
              return;
            }
            this.startPlayerAttack('streak', 0, input);
            return;
          }
        }
        if (this.buffered.jumpMs > 0 && input.defend && !guardBlocked) {
          this.buffered.jumpMs = 0;
          this.startRoll(input);
          return;
        }
        if (input.defend && !guardBlocked) {
          this.startGuard();
          return;
        }
        if (this.buffered.jumpMs > 0) {
          this.buffered.jumpMs = 0;
          this.startJump(input, true);
          return;
        }
        if (mxSign !== this.runDir) {
          p.state = 'idle';
          p.stateMs = 0;
          p.moving = false;
          p.vx = 0;
          p.vy = 0;
          break;
        }
        p.facing = this.runDir;
        this.movePlayer(this.runDir * this.runSpeed() * (dt / 1000), input.moveY * this.moveSpeed() * 0.34 * (dt / 1000));
        this.runDustMs -= dt;
        if (this.runDustMs <= 0) {
          this.runDustMs = 120;
          this.emit({ type: 'runDust', x: p.x - this.runDir * 10, y: p.y });
        }
        break;
      }

      case 'guard': {
        p.moving = false;
        p.vx = 0;
        p.vy = 0;
        if (!cleared && this.parryCritMs > 0 && this.buffered.attackMs > 0) {
          this.buffered.attackMs = 0;
          this.startCritSweep(input);
          return;
        }
        if (this.buffered.attackMs > 0) {
          const picked = cleared && this.tryPickup();
          if (picked) return;
          if (!cleared) {
            this.buffered.attackMs = 0;
            this.tryStartSpecial(this.commandDir(input), input);
            return;
          }
          // Cleared + Defend held + Attack: if no pickup was taken, do nothing (no wasted MP).
          this.buffered.attackMs = 0;
        }
        if (this.buffered.jumpMs > 0) {
          this.buffered.jumpMs = 0;
          this.startRoll(input);
          return;
        }
        // Releasing Defend drops the guard immediately.
        if (!input.defend) {
          p.state = 'idle';
          p.stateMs = 0;
        }
        break;
      }

      case 'guardBroken': {
        p.moving = false;
        p.vx = 0;
        p.vy = 0;
        p.stateMs -= dt;
        if (p.stateMs <= 0) {
          p.state = 'idle';
          p.stateMs = 0;
          this.guardLockMs = Math.max(this.guardLockMs, GUARD_REGUARD_LOCK_MS);
          // Holding Defend through the break does not auto-guard: it must be pressed fresh.
          this.needDefendRelease = input.defend;
          p.invulnMs = Math.max(p.invulnMs, 80);
          this.emit({ type: 'guardRecover', x: p.x, y: p.y });
        }
        break;
      }

      case 'pickup': {
        p.moving = false;
        p.vx = 0;
        p.vy = 0;
        p.stateMs -= dt;
        if (p.stateMs <= 0) {
          p.state = 'idle';
          p.stateMs = 0;
        }
        break;
      }

      case 'roll': {
        p.moving = true;
        p.attack = null;
        p.x += p.vx * (dt / 1000);
        p.y += p.vy * (dt / 1000);
        p.vx *= Math.pow(0.16, dt / 1000);
        p.vy *= Math.pow(0.16, dt / 1000);
        if (this.t('phantom_mark') > 0) {
          for (const e of this.enemies) {
            if (e.dead || e.state === 'spawn') continue;
            if (this.dashHitSet.has(e.id)) continue;
            if (Math.abs(e.x - p.x) < e.radius + 26 && Math.abs(e.y - p.y) < 36) {
              this.dashHitSet.add(e.id);
              e.markedMs = 3000;
              this.emit({ type: 'mark', x: e.x, y: e.y });
            }
          }
        }
        p.stateMs += dt;
        if (p.stateMs >= ROLL_MS) {
          p.state = 'idle';
          p.stateMs = 0;
          p.vx = 0;
          p.vy = 0;
          p.moving = false;
          p.airJumpsLeft = 1;
          p.doubleJumped = false;
          p.airAttackUsed = false;
        }
        break;
      }

      case 'jump': {
        p.moving = true;
        p.x += p.vx * (dt / 1000);
        p.y += p.vy * (dt / 1000);
        p.z += p.vz * (dt / 1000);
        p.vz -= 1500 * (dt / 1000);
        if (p.z <= 0 && p.vz < 0) {
          p.z = 0;
          p.vz = 0;
          p.vx = 0;
          p.vy = 0;
          p.state = 'landing';
          p.stateMs = 110;
          p.moving = false;
          p.airJumpsLeft = 1;
          p.doubleJumped = false;
          p.airAttackUsed = false;
          this.emit({ type: 'land', x: p.x, y: p.y });
          return;
        }
        // Air Paint Slam: Defend + Attack while airborne (disabled once the room is cleared)
        if (!cleared && this.buffered.attackMs > 0 && specialHeld) {
          this.buffered.attackMs = 0;
          const cost = this.specialCost('paint_slam');
          if (p.ink + 0.001 >= cost) {
            this.startPaintSlamAir(input);
            return;
          }
          this.emitNoMp(cost);
          return;
        }
        // Double jump (one free air jump; Flow jumps higher)
        if (this.buffered.jumpMs > 0 && p.airJumpsLeft > 0) {
          this.buffered.jumpMs = 0;
          p.airJumpsLeft -= 1;
          p.doubleJumped = true;
          p.z = Math.max(p.z, 6);
          p.vz = this.doubleJumpVz();
          if (Math.abs(input.moveX) > 0.3) {
            const d = input.moveX > 0 ? 1 : -1;
            p.facing = d;
            p.vx = d * Math.max(Math.abs(p.vx), this.moveSpeed() * 0.9);
          } else {
            p.vx *= 0.75;
          }
          p.vy = input.moveY * this.moveSpeed() * 0.42;
          this.emit({ type: 'doubleJump', x: p.x, y: p.y });
        }
        if (!cleared && this.buffered.attackMs > 0 && !p.airAttackUsed && p.z > 10) {
          this.buffered.attackMs = 0;
          this.startDiveKick();
        } else if (cleared && this.buffered.attackMs > 0) {
          this.buffered.attackMs = 0;
        }
        break;
      }

      case 'divekick': {
        this.updatePlayerDive(dt);
        break;
      }

      case 'attack': {
        this.updatePlayerAttack(dt);
        break;
      }

      case 'landing': {
        p.stateMs -= dt;
        if (p.stateMs <= 0) {
          p.state = 'idle';
          p.stateMs = 0;
          if (input.defend && !guardBlocked) this.startGuard();
        }
        break;
      }

      case 'hurt': {
        p.x += p.vx * (dt / 1000);
        p.vx *= Math.pow(0.001, dt / 1000);
        p.stateMs -= dt;
        if (p.stateMs <= 0) {
          p.state = 'idle';
          p.stateMs = 0;
          p.vx = 0;
        }
        break;
      }

      case 'launched': {
        this.updateLaunchPhysics(p, dt);
        break;
      }

      case 'down': {
        p.stateMs -= dt;
        p.x += p.vx * (dt / 1000);
        p.vx *= Math.pow(0.01, dt / 1000);
        if (p.stateMs <= 0) {
          p.state = 'getup';
          p.stateMs = PLAYER_GETUP_MS;
          p.invulnMs = Math.max(p.invulnMs, PLAYER_GETUP_MS + WAKE_GRACE_MS);
          p.vx = 0;
        }
        break;
      }

      case 'getup': {
        p.stateMs -= dt;
        if (p.stateMs <= 0) {
          p.state = 'idle';
          p.stateMs = 0;
          p.invulnMs = Math.max(p.invulnMs, WAKE_GRACE_MS);
        }
        break;
      }

      default:
        break;
    }
  }

  private startPlayerAttack(moveId: string, comboStep: number, input: InputFrameLike): void {
    const p = this.player;
    const def = MOVES[moveId]!;
    p.state = 'attack';
    p.stateMs = 0;
    p.moving = false;
    p.vx = 0;
    p.vy = 0;
    p.attack = { id: moveId, def, t: 0, hit: new Set(), effectDone: false, advanced: false, connected: false };
    p.stateMs = 0;
    void comboStep;
    void input;
  }

  private startRun(dir: 1 | -1): void {
    const p = this.player;
    p.state = 'run';
    p.stateMs = 0;
    p.attack = null;
    p.moving = true;
    p.vx = 0;
    p.vy = 0;
    p.facing = dir;
    this.runDir = dir;
    this.runHoldMs = 0;
    this.lastTapDir = 0;
    this.runDustMs = 30;
    this.emit({ type: 'runStart', x: p.x, y: p.y, dir });
  }

  private startGuard(): void {
    const p = this.player;
    if (p.state !== 'guard') {
      // Only a fresh Defend press opens the Perfect Parry window. Holding Defend while landing,
      // recovering, or already guarding starts/keeps guard but never arms a parry.
      // Forge temper: Deep Breath widens the fresh-guard Perfect Parry window by 30 ms.
    this.guardFreshMs = this.defendEdge ? PARRY_WINDOW_MS + (this.hasTemper('deep_breath') ? 30 : 0) : 0;
      this.emit({ type: 'guardStart', x: p.x, y: p.y });
    }
    p.state = 'guard';
    p.stateMs = 0;
    p.attack = null;
    p.moving = false;
    p.vx = 0;
    p.vy = 0;
    p.armor = false;
  }

  private startCritSweep(input: InputFrameLike): void {
    const p = this.player;
    this.parryCritMs = 0;
    this.critCount += 1;
    p.state = 'attack';
    p.stateMs = 0;
    p.attack = null;
    p.moving = false;
    p.vx = 0;
    p.vy = 0;
    p.z = 0;
    p.vz = 0;
    if (Math.abs(input.moveX) > 0.3) p.facing = input.moveX > 0 ? 1 : -1;
    else this.autoFace();
    p.invulnMs = Math.max(p.invulnMs, 120);
    const def = MOVES.crit_sweep!;
    p.attack = { id: 'crit_sweep', def, t: 0, hit: new Set(), effectDone: false, advanced: false, connected: false };
    this.lastSpecial = null;
    this.emit({ type: 'critStart', x: p.x, y: p.y, dir: p.facing });
  }

  /** Fill the guard stagger meter; returns true when the guard breaks. */
  private addGuardStagger(amount: number): boolean {
    if (amount <= 0) return false;
    this.guardStagger = Math.min(GUARD_STAGGER_MAX, this.guardStagger + amount);
    this.guardStaggerQuietMs = GUARD_STAGGER_DECAY_DELAY_MS;
    return this.guardStagger >= GUARD_STAGGER_MAX - 0.001;
  }

  private breakGuard(dir: number): void {
    const p = this.player;
    p.state = 'guardBroken';
    p.stateMs = GUARD_BREAK_MS;
    p.attack = null;
    p.moving = false;
    p.vx = 0;
    p.vy = 0;
    p.z = 0;
    p.vz = 0;
    this.guardFreshMs = 0;
    this.parryCritMs = 0;
    this.guardStagger = 0;
    this.guardStaggerQuietMs = 0;
    this.needDefendRelease = false;
    this.buffered.attackMs = 0;
    this.buffered.jumpMs = 0;
    this.emit({ type: 'guardBreak', x: p.x, y: p.y, dir });
  }

  /** Perfect Parry: negate a hit inside the fresh-guard window, recoil the attacker, open the crit window. */
  private resolveParry(rawDamage: number, attacker: Fighter | null, dirIn: 1 | -1, hitstop?: number): void {
    const p = this.player;
    this.guardFreshMs = 0;
    this.parryCritMs = PARRY_CRIT_WINDOW_MS;
    this.parryCount += 1;
    p.invulnMs = Math.max(p.invulnMs, 250);
    this.hitstopMs = Math.max(this.hitstopMs, Math.min(70, Math.max(50, hitstop ?? 55)));
    this.emit({ type: 'parry', x: p.x, y: p.y, amount: Math.round(rawDamage), dir: dirIn });
    if (attacker && !attacker.dead) {
      const recoilMs = attacker.isBoss ? 200 : attacker.elite ? 250 : 450;
      attacker.attack = null;
      attacker.state = 'hurt';
      attacker.stateMs = recoilMs;
      attacker.armor = false;
      attacker.moving = false;
      attacker.vx = -dirIn * (attacker.isBoss ? 40 : attacker.elite ? 90 : 140);
      attacker.vy = 0;
      attacker.ai.token = false;
      attacker.ai.cooldownMs = Math.max(attacker.ai.cooldownMs, 320);
      if (attacker.ai.boss) attacker.ai.boss.attackCooldownMs = Math.max(attacker.ai.boss.attackCooldownMs, 420);
      // Parry chips a little poise on strong enemies but never breaks it by itself.
      if (attacker.poiseMax > 0 && attacker.poiseFortifyMs <= 0 && attacker.poise > 1) {
        attacker.poise = Math.max(1, attacker.poise - 6);
        attacker.poiseRegenDelayMs = this.poiseCfgOf(attacker)?.regenDelayMs ?? 1500;
      }
    }
  }

  private tryStartSpecial(dir: SpecialDir, input: InputFrameLike): boolean {
    const p = this.player;
    let id: SpecialMoveId;
    if (dir === 'left' || dir === 'right') id = 'chroma_wave';
    else if (dir === 'up') id = 'rising_ink';
    else if (dir === 'down') id = 'paint_slam';
    else id = 'burst';
    const cost = this.specialCost(id);
    if (p.ink + 0.001 < cost) {
      this.emitNoMp(cost);
      if (input.defend) this.startGuard();
      return false;
    }
    p.ink = Math.max(0, p.ink - cost);
    p.state = 'attack';
    p.stateMs = 0;
    p.attack = null;
    p.moving = false;
    p.vx = 0;
    p.vy = 0;
    p.z = 0;
    p.vz = 0;
    if (id === 'chroma_wave') {
      p.facing = dir === 'left' ? -1 : 1;
    }
    if (id === 'burst') {
      p.invulnMs = Math.max(p.invulnMs, 340);
      this.emit({ type: 'burstStart', x: p.x, y: p.y });
    } else if (id === 'rising_ink') {
      p.invulnMs = Math.max(p.invulnMs, 200);
    }
    const def = MOVES[id]!;
    p.attack = { id, def, t: 0, hit: new Set(), effectDone: false, advanced: false, connected: false };
    this.lastSpecial = id;
    this.emit({ type: 'specialStart', x: p.x, y: p.y, move: id, text: def.label, amount: cost });
    return true;
  }

  private startRoll(input: InputFrameLike): void {
    const p = this.player;
    if (p.rollCooldownMs > 0) return;
    const dirX = Math.abs(input.moveX) > 0.35 ? (input.moveX > 0 ? 1 : -1) : 0;
    const dirY = input.moveY < -0.5 ? -1 : input.moveY > 0.5 ? 1 : 0;
    let vx: number;
    let vy: number;
    if (dirX === 0 && dirY === 0) {
      vx = -p.facing;
      vy = 0;
    } else {
      const len = Math.hypot(dirX, dirY);
      vx = dirX / len;
      vy = dirY / len;
    }
    if (dirX !== 0) p.facing = dirX as 1 | -1;
    p.state = 'roll';
    p.stateMs = 0;
    p.attack = null;
    p.moving = true;
    p.vx = vx * 560;
    p.vy = vy * 430;
    p.z = 0;
    p.vz = 0;
    // Roll i-frames are tracked separately: normal + RED attacks whiff, PURPLE/YELLOW ignore them.
    p.rollIFramesMs = this.rollIFrames();
    p.rollCooldownMs = this.rollCooldownMs();
    p.airJumpsLeft = 1;
    p.doubleJumped = false;
    p.airAttackUsed = false;
    this.buffered.attackMs = 0;
    this.buffered.jumpMs = 0;
    this.buffered.defendMs = 0;
    this.runHoldMs = 0;
    this.dashHitSet.clear();
    this.emit({ type: 'roll', x: p.x, y: p.y, dir: dirX !== 0 ? dirX : -p.facing, text: 'Evade Roll' });
    const stacks = this.t('splat_dash');
    if (stacks > 0) {
      const radius = 85 + 15 * (stacks - 1);
      this.blasts.push({
        id: this.nextEffectId++, x: p.x, y: p.y, radius,
        delayMs: 450, elapsedMs: 0, damage: 8 * stacks, source: 'player', kind: 'puddle',
        fromX: p.x, fromY: p.y, exploded: false,
      });
      this.emit({ type: 'puddle', x: p.x, y: p.y, radius });
    }
  }

  private startPaintSlamAir(input: InputFrameLike): void {
    const p = this.player;
    const cost = this.specialCost('paint_slam');
    p.ink = Math.max(0, p.ink - cost);
    const def = MOVES.paint_slam!;
    p.state = 'attack';
    p.stateMs = 0;
    p.attack = { id: 'paint_slam', def, t: 0, hit: new Set(), effectDone: false, advanced: false, connected: false };
    p.vz = Math.min(p.vz, -760);
    p.vx = (Math.abs(p.vx) > 40 ? Math.sign(p.vx) : p.facing) * 90;
    p.vy = input.moveY * 60;
    this.lastSpecial = 'paint_slam';
    this.emit({ type: 'specialStart', x: p.x, y: p.y, move: 'paint_slam', text: def.label, amount: cost });
  }

  private startItemThrow(): void {
    const p = this.player;
    this.heldItem = null;
    p.state = 'attack';
    p.stateMs = 0;
    p.moving = false;
    p.vx = 0;
    p.vy = 0;
    const def = MOVES.item_throw!;
    p.attack = { id: 'item_throw', def, t: 0, hit: new Set(), effectDone: false, advanced: false, connected: false };
    this.buffered.attackMs = 0;
  }

  private startJump(input: InputFrameLike, fromRun: boolean): void {
    const p = this.player;
    const speed = this.moveSpeed();
    p.state = 'jump';
    p.stateMs = 0;
    p.attack = null;
    p.moving = true;
    p.z = 1;
    p.vz = 540;
    if (fromRun) {
      p.facing = this.runDir;
      p.vx = this.runDir * this.runSpeed() * 0.82;
      p.vy = input.moveY * speed * 0.36;
    } else {
      p.vx = input.moveX * speed * 0.88;
      p.vy = input.moveY * speed * 0.56;
      if (Math.abs(input.moveX) > 0.25) p.facing = input.moveX > 0 ? 1 : -1;
    }
    p.airJumpsLeft = 1;
    p.doubleJumped = false;
    p.airAttackUsed = false;
    this.emit({ type: 'jump', x: p.x, y: p.y });
  }

  private startDiveKick(): void {
    const p = this.player;
    p.state = 'divekick';
    p.stateMs = 0;
    p.attack = { id: 'divekick', def: MOVES.divekick!, t: 0, hit: new Set(), effectDone: false, advanced: false, connected: false };
    p.airAttackUsed = true;
    // Soft auto-aim on nearby enemy in facing direction
    let target: Fighter | null = null;
    let best = 999;
    for (const e of this.enemies) {
      if (e.dead || e.state === 'spawn') continue;
      const dx = (e.x - p.x) * p.facing;
      if (dx > -30 && dx < 230 && Math.abs(e.y - p.y) < 55) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < best) { best = d; target = e; }
      }
    }
    p.vz = -980;
    p.vx = p.facing * 330;
    p.vy = target ? Math.max(-180, Math.min(180, (target.y - p.y) * 5)) : 0;
    this.emit({ type: 'diveStart', x: p.x, y: p.y });
  }

  private updatePlayerDive(dt: number): void {
    const p = this.player;
    const a = p.attack;
    if (!a) {
      p.state = 'idle';
      return;
    }
    const def = a.def;
    a.t += dt;
    p.x += p.vx * (dt / 1000);
    p.y += p.vy * (dt / 1000);
    p.z += p.vz * (dt / 1000);
    p.moving = true;

    if (a.t >= def.startup && p.z > 4) {
      const skyline = this.t('skyline');
      const wScale = 1 + 0.3 * skyline;
      for (const e of this.enemies) {
        if (e.dead || e.state === 'spawn' || a.hit.has(e.id)) continue;
        if (this.hitboxHitsEnemy(p, def, e, wScale)) {
          a.hit.add(e.id);
          a.connected = true;
          this.hitEnemy(e, this.getDiveKickDamage(), {
            sourceKind: 'divekick', hitstop: def.hitstop, hitstun: def.hitstun, kbX: def.kbX,
            launch: true, dir: (e.x >= p.x ? 1 : -1),
          });
        }
      }
    }

    if (p.z <= 0) {
      p.z = 0;
      p.vz = 0;
      p.vx = 0;
      p.vy = 0;
      p.attack = null;
      p.state = 'landing';
      p.stateMs = 150;
      p.moving = false;
      p.airJumpsLeft = 1;
      p.doubleJumped = false;
      this.emit({ type: 'land', x: p.x, y: p.y, heavy: true });
    } else if (a.t >= 700) {
      // safety: end dive if still airborne
      p.z = 0;
      p.attack = null;
      p.state = 'landing';
      p.stateMs = 120;
      p.airJumpsLeft = 1;
      p.doubleJumped = false;
    }
  }

  private finishPlayerAttack(): void {
    const p = this.player;
    p.state = 'idle';
    p.stateMs = 0;
    p.attack = null;
    p.moving = false;
    p.z = 0;
    p.vz = 0;
  }

  private updatePlayerAttack(dt: number): void {
    const p = this.player;
    const a = p.attack;
    if (!a) {
      p.state = 'idle';
      return;
    }
    const def = a.def;
    a.t += dt;
    const activeStart = def.startup;
    const activeEnd = def.startup + def.active;
    const total = def.startup + def.active + def.recovery;

    // ── super: Ink Burst (radial knockback around the fighter) ───────────────
    if (a.id === 'burst') {
      if (a.t >= activeStart && !a.effectDone) {
        a.effectDone = true;
        this.executeBurst(a);
      }
      if (a.t >= total) this.finishPlayerAttack();
      return;
    }

    // ── super: Chroma Wave (piercing crescent projectile) ────────────────────
    if (a.id === 'chroma_wave') {
      if (a.t >= activeStart && !a.effectDone) {
        a.effectDone = true;
        this.executeChromaWave();
      }
      if (a.t >= total) this.finishPlayerAttack();
      return;
    }

    // ── held item: Chroma Bomb throw ─────────────────────────────────────────
    if (a.id === 'item_throw') {
      if (a.t >= activeStart && !a.effectDone) {
        a.effectDone = true;
        this.spawnBomb();
      }
      if (a.t >= total) this.finishPlayerAttack();
      return;
    }

    // ── Perfect Parry follow-up: Crit Sweep (free radial crit) ───────────────
    if (a.id === 'crit_sweep') {
      if (a.t >= activeStart && !a.effectDone) {
        a.effectDone = true;
        this.executeCritSweep(a);
      }
      if (a.t >= total) this.finishPlayerAttack();
      return;
    }

    // ── super: Paint Slam (ground AoE, also a dive slam from the air) ────────
    if (a.id === 'paint_slam') {
      if (p.z > 0) {
        p.z += p.vz * (dt / 1000);
        p.vz -= 2400 * (dt / 1000);
        p.x += p.vx * (dt / 1000);
        p.moving = true;
        if (p.z <= 0 || a.t >= activeStart + 220) {
          p.z = 0;
          p.vz = 0;
          p.vx = 0;
          p.vy = 0;
          if (!a.effectDone) {
            a.effectDone = true;
            this.executeSlam(a);
          }
          p.state = 'landing';
          p.stateMs = 140;
          p.attack = null;
          p.moving = false;
          p.airJumpsLeft = 1;
          p.doubleJumped = false;
          p.airAttackUsed = false;
          this.emit({ type: 'land', x: p.x, y: p.y, heavy: true });
          return;
        }
        return;
      }
      if (a.t >= activeStart && !a.effectDone) {
        a.effectDone = true;
        this.executeSlam(a);
      }
      if (a.t >= total) this.finishPlayerAttack();
      return;
    }

    // ── super: Rising Ink (leaping launcher) ─────────────────────────────────
    if (a.id === 'rising_ink') {
      if (a.t >= activeStart && !a.effectDone) {
        a.effectDone = true;
        a.advanced = true;
        p.z = Math.max(p.z, 1);
        p.vz = 430;
        this.emit({ type: 'swing', move: a.id, x: p.x, y: p.y, dir: p.facing });
        this.executeRising(a);
      }
      if (a.t >= activeStart) {
        p.z += p.vz * (dt / 1000);
        p.vz -= 1500 * (dt / 1000);
        p.x += p.facing * 120 * (dt / 1000);
        if (p.z < 0) { p.z = 0; p.vz = 0; }
      }
      if (a.t >= total) this.finishPlayerAttack();
      return;
    }

    // ── normal melee moves (jab / cross / finisher / Streak) ─────────────────
    if (a.t >= activeStart && !a.advanced) {
      a.advanced = true;
      p.x += p.facing * (def.advance ?? 0);
      this.emit({ type: 'swing', move: a.id, x: p.x, y: p.y, dir: p.facing });
    }

    if (a.t >= activeStart && !a.effectDone) {
      a.effectDone = true;
      this.onMeleeActiveStart(a);
    }

    if (a.t >= activeStart && a.t < activeEnd) {
      for (const e of this.enemies) {
        if (a.hit.has(e.id) || !this.hittable(e)) continue;
        if (this.hitboxHitsEnemy(p, def, e)) {
          a.hit.add(e.id);
          a.connected = true;
          const damage = a.id === 'jab' ? this.getJabDamage()
            : a.id === 'cross' ? this.getCrossDamage()
            : a.id === 'streak' ? this.getStreakDamage()
            : this.getFinisherDamage();
          this.hitEnemy(e, damage, {
            sourceKind: a.id as DamageSource, hitstop: def.hitstop, hitstun: def.hitstun, kbX: def.kbX,
            launch: !!def.launch, dir: p.facing,
          });
        }
      }
    }

    // Chain to the next combo step during recovery.
    const stepIndex = MOVE_ORDER.indexOf(a.id as (typeof MOVE_ORDER)[number]);
    const canChain = stepIndex >= 0 && stepIndex < 2 && a.t >= activeEnd + 35 && a.t < activeEnd + def.recovery;
    if (canChain && this.buffered.attackMs > 0) {
      this.buffered.attackMs = 0;
      const nextMove = MOVE_ORDER[stepIndex + 1]!;
      this.startPlayerAttack(nextMove, stepIndex + 1, { moveX: 0, moveY: 0, attack: false, jump: false, defend: false });
      return;
    }

    if (a.t >= total) this.finishPlayerAttack();
  }

  private hittable(e: Fighter): boolean {
    return !e.dead && e.state !== 'spawn' && e.state !== 'down' && e.state !== 'getup' && e.invulnMs <= 0;
  }

  private executeChromaWave(): void {
    const p = this.player;
    const x = p.x + p.facing * 34;
    this.projectiles.push({
      id: this.nextEffectId++, kind: 'wave', x, y: p.y, z: 0.55,
      vx: p.facing * 720, vy: 0, radius: 34, damage: this.getChromaWaveDamage(),
      lifeMs: 950, ageMs: 0, hit: new Set(),
    });
    this.emit({ type: 'wave', x, y: p.y - 52, dir: p.facing });
  }

  private executeRising(a: AttackRuntime): void {
    const p = this.player;
    const def = a.def;
    let hits = 0;
    for (const e of this.enemies) {
      if (!this.hittable(e) || a.hit.has(e.id)) continue;
      const dx = (e.x - p.x) * p.facing;
      if (Math.abs(e.y - p.y) <= def.depth / 2 + e.radius * 0.5 && dx >= -24 && dx <= def.width + e.radius * 0.5) {
        a.hit.add(e.id);
        this.hitEnemy(e, this.getRisingDamage(), {
          sourceKind: 'rising', hitstop: 90, hitstun: 460, kbX: 170, launch: true, launchVz: 640, dir: p.facing,
        });
        hits++;
      }
    }
    a.connected = hits > 0;
    if (hits > 0) this.hitstopMs = Math.max(this.hitstopMs, 90);
  }

  private executeCritSweep(a: AttackRuntime): void {
    const p = this.player;
    // Forge temper: Wide Arc grows the Crit Sweep radius by 15%.
    const radius = Math.round(CRIT_RADIUS * (this.hasTemper('wide_arc') ? 1.15 : 1));
    const dmg = this.getCritDamage();
    let hits = 0;
    this.emit({ type: 'crit', x: p.x, y: p.y, radius, dir: p.facing });
    for (const e of this.enemies) {
      if (!this.hittable(e) || a.hit.has(e.id)) continue;
      if (e.z > 90) continue;
      const dist = Math.hypot(e.x - p.x, (e.y - p.y) * 1.12);
      if (dist <= radius + e.radius * 0.45) {
        a.hit.add(e.id);
        this.hitEnemy(e, dmg, {
          sourceKind: 'crit', hitstop: 140, hitstun: 520, kbX: 360, launch: true, launchVz: 480,
          dir: e.x >= p.x ? 1 : -1, poiseDamage: 38,
        });
        hits++;
      }
    }
    // Ember Ward: the next Crit Sweep spends every stored Ember on an ink nova.
    if (this.ember > 0) {
      const embers = this.ember;
      this.ember = 0;
      hits += this.releaseEmberNova(embers);
    }
    a.connected = hits > 0;
    if (hits > 0) this.hitstopMs = Math.max(this.hitstopMs, 140);
  }

  /** Ember Ward ink nova: 14 damage and 16 poise per Ember, radius grows with the payload. */
  private releaseEmberNova(embers: number): number {
    const p = this.player;
    const n = Math.max(1, embers);
    const radius = 150 + 22 * (n - 1);
    const dmg = 14 * n;
    const poise = 16 * n;
    this.emit({ type: 'emberNova', x: p.x, y: p.y, radius, amount: dmg, embers: n });
    let hits = 0;
    for (const e of [...this.enemies]) {
      if (!this.hittable(e) || e.z > 80) continue;
      const dist = Math.hypot(e.x - p.x, (e.y - p.y) * 1.12);
      if (dist <= radius + e.radius * 0.5) {
        this.hitEnemy(e, dmg, {
          sourceKind: 'ember', hitstop: 70, hitstun: 380, kbX: 300, launch: false,
          dir: e.x >= p.x ? 1 : -1, poiseDamage: poise, noInk: true, fromCrit: true,
        });
        hits++;
      }
    }
    return hits;
  }

  /**
   * Ember / Cinder hook fired right after a guard-block is resolved (player survived the hit):
   *  - Ember Ward: store +1 Ember up to the cap.
   *  - Cinder Pact: once per room, the first blocked hit bursts for 18 fire damage around Rin.
   */
  private onBlockedHit(): void {
    const cap = this.emberCap();
    if (cap > 0 && this.ember < cap) {
      this.ember += 1;
      this.emit({ type: 'emberGain', x: this.player.x, y: this.player.y, embers: this.ember });
    }
    if (this.cinderPact && !this.cinderPactUsed) {
      this.cinderPactUsed = true;
      this.cinderBurst();
    }
  }

  private cinderBurst(): void {
    const p = this.player;
    if (this.phase !== 'fighting') return;
    const radius = 132;
    const dmg = 18;
    this.emit({ type: 'cinderBurst', x: p.x, y: p.y, radius, amount: dmg });
    let hits = 0;
    for (const e of [...this.enemies]) {
      if (!this.hittable(e) || e.z > 80) continue;
      const dist = Math.hypot(e.x - p.x, (e.y - p.y) * 1.12);
      if (dist <= radius + e.radius * 0.5) {
        this.hitEnemy(e, dmg, {
          sourceKind: 'ember', hitstop: 60, hitstun: 320, kbX: 220, launch: false,
          dir: e.x >= p.x ? 1 : -1, poiseDamage: 14, noInk: true,
        });
        hits++;
      }
    }
    if (hits > 0) this.hitstopMs = Math.max(this.hitstopMs, 60);
  }

  /** Grave Tithe: Finisher / Crit kills heal 2 HP per stack. */
  private onKillBySource(src: DamageSource, fromCrit?: boolean): void {
    const tithe = this.t('grave_tithe');
    if (tithe <= 0) return;
    const counts = src === 'finisher' || src === 'crit' || (src === 'ember' && !!fromCrit);
    if (!counts) return;
    const p = this.player;
    if (p.dead) return;
    const heal = 2 * tithe;
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + heal);
    const gained = Math.round((p.hp - before) * 10) / 10;
    if (gained > 0) this.emit({ type: 'titheHeal', x: p.x, y: p.y, amount: gained });
  }

  private executeSlam(a: AttackRuntime): void {
    const p = this.player;
    const radius = this.slamRadius();
    const dmg = this.getSlamDamage();
    let hits = 0;
    this.emit({ type: 'slam', x: p.x, y: p.y, radius });
    for (const e of this.enemies) {
      if (!this.hittable(e) || a.hit.has(e.id)) continue;
      if (e.z > 70) continue;
      const dist = Math.hypot(e.x - p.x, (e.y - p.y) * 1.15);
      if (dist <= radius + e.radius * 0.5) {
        a.hit.add(e.id);
        this.hitEnemy(e, dmg, {
          sourceKind: 'slam', hitstop: 100, hitstun: 430, kbX: 330, launch: true,
          dir: e.x >= p.x ? 1 : -1, noInk: true,
        });
        hits++;
      }
    }
    a.connected = hits > 0;
    if (hits > 0) this.hitstopMs = Math.max(this.hitstopMs, 110);
  }

  private spawnBomb(): void {
    const p = this.player;
    const tx = Math.max(ARENA_MIN_X + 24, Math.min(ARENA_MAX_X - 24, p.x + p.facing * 200));
    const radius = 70;
    this.blasts.push({
      id: this.nextEffectId++, x: tx, y: p.y, radius, delayMs: 440, elapsedMs: 0,
      damage: this.getBombDamage(), source: 'player', kind: 'bomb',
      fromX: p.x, fromY: p.y - 58, travelMs: 440, exploded: false, launch: true,
    });
    this.emit({ type: 'throw', x: p.x, y: p.y, dir: p.facing });
  }

  private onMeleeActiveStart(a: AttackRuntime): void {
    const p = this.player;
    if (a.id === 'jab' && this.t('echo_jab') > 0) {
      const dmg = this.getJabDamage() * 0.5;
      this.spawnWaveProjectile(p.x + p.facing * 44, p.y, p.facing, dmg, 'wave');
      this.emit({ type: 'wave', x: p.x + p.facing * 44, y: p.y - 52, dir: p.facing });
    }
    if (a.id === 'finisher') {
      if (this.t('ricochet_ink') > 0) {
        const dmg = this.getFinisherDamage() * 0.6;
        this.spawnWaveProjectile(p.x + p.facing * 50, p.y, p.facing, dmg, 'wave');
        this.emit({ type: 'wave', x: p.x + p.facing * 50, y: p.y - 52, dir: p.facing });
      }
      if (this.t('aftershock') > 0) {
        const radius = 130;
        this.emit({ type: 'shockwave', x: p.x, y: p.y, radius });
        for (const e of this.enemies) {
          if (e.dead || e.state === 'spawn') continue;
          const dist = Math.hypot(e.x - p.x, (e.y - p.y) * 1.15);
          if (dist <= radius + e.radius * 0.5) {
            this.hitEnemy(e, 10 * this.outMul(), {
              sourceKind: 'shock', hitstop: 35, hitstun: 300, kbX: 300, launch: false,
              dir: e.x >= p.x ? 1 : -1, noStain: false,
            });
          }
        }
      }
    }
  }

  private executeBurst(a: AttackRuntime): void {
    const p = this.player;
    const radius = this.burstRadius();
    const dmg = this.getBurstDamage();
    let hits = 0;
    this.emit({ type: 'burst', x: p.x, y: p.y, radius });
    for (const e of this.enemies) {
      if (e.dead || e.state === 'spawn') continue;
      const dist = Math.hypot(e.x - p.x, (e.y - p.y) * 1.15);
      if (dist <= radius + e.radius * 0.5) {
        hits++;
        a.hit.add(e.id);
        this.hitEnemy(e, dmg, {
          sourceKind: 'burst', hitstop: 100, hitstun: 430, kbX: 330, launch: true,
          dir: e.x >= p.x ? 1 : -1, noInk: true,
        });
      }
    }
    a.connected = hits > 0;
    if (hits > 0) {
      this.hitstopMs = Math.max(this.hitstopMs, 100);
      const vamp = this.t('vampiric_ink');
      if (vamp > 0 && !p.dead) {
        const heal = Math.min(5 * vamp * hits, 20 * vamp);
        if (heal > 0 && p.hp < p.maxHp) {
          p.hp = Math.min(p.maxHp, p.hp + heal);
          this.emit({ type: 'heal', x: p.x, y: p.y, amount: heal });
        }
      }
    }
    if (this.t('lingering_color') > 0) {
      this.zones.push({
        id: this.nextEffectId++, x: p.x, y: p.y, radius, msLeft: 3000, tickMs: 500, intervalMs: 500,
        damage: 5,
      });
      this.emit({ type: 'zone', x: p.x, y: p.y, radius });
    }
    const echo = this.t('chromatic_echo');
    if (echo > 0) {
      const boltDmg = 6 * (this.styleIs('ink') ? 1.1 : 1) * this.outMul();
      for (let i = 0; i < 8; i++) {
        const angle = (Math.PI * 2 * i) / 8;
        this.projectiles.push({
          id: this.nextEffectId++, kind: 'bolt', x: p.x, y: p.y, z: 0.55,
          vx: Math.cos(angle) * 520, vy: Math.sin(angle) * 380, radius: 16, damage: boltDmg,
          lifeMs: 480, ageMs: 0, hit: new Set(),
        });
      }
      this.emit({ type: 'bolt', x: p.x, y: p.y });
    }
  }

  private spawnWaveProjectile(x: number, y: number, dir: 1 | -1, damage: number, kind: 'wave' | 'bolt'): void {
    this.projectiles.push({
      id: this.nextEffectId++, kind, x, y, z: 0.55, vx: dir * 620, vy: 0, radius: 28, damage,
      lifeMs: 620, ageMs: 0, hit: new Set(),
    });
  }

  private hitboxHitsEnemy(attacker: Fighter, def: MoveDef, target: Fighter, widthScale = 1): boolean {
    if (target.dead || target.state === 'spawn') return false;
    const z = target.z ?? 0;
    if (z > 36) return false;
    const dir = attacker.facing;
    const cx = attacker.x + dir * def.offset;
    const halfW = (def.width * widthScale) / 2;
    const x1 = cx - halfW;
    const x2 = cx + halfW;
    const ty = target.y;
    if (Math.abs(ty - attacker.y) > def.depth / 2 + target.radius * 0.55) return false;
    return target.x + target.radius * 0.85 > x1 && target.x - target.radius * 0.85 < x2;
  }

  private updateLaunchPhysics(f: Fighter, dt: number): void {
    f.x += f.vx * (dt / 1000);
    f.vx *= Math.pow(0.02, dt / 1000);
    f.z += f.vz * (dt / 1000);
    f.vz -= 1550 * (dt / 1000);
    if (f.z <= 0 && f.vz < 0) {
      f.z = 0;
      f.vz = 0;
      f.vx *= 0.25;
      f.state = 'down';
      const downMs = f.side === 'player' ? PLAYER_DOWN_MS : ENEMY_DOWN_MS;
      const getupMs = f.side === 'player' ? PLAYER_GETUP_MS : ENEMY_GETUP_MS;
      f.stateMs = downMs;
      // Knockdown immunity begins on ground impact and covers down + getup + 150ms of wake-up grace.
      f.invulnMs = Math.max(f.invulnMs, downMs + getupMs + WAKE_GRACE_MS);
      this.emit({ type: 'thud', x: f.x, y: f.y, heavy: f.side === 'player' });
    }
  }

  // ── damage ───────────────────────────────────────────────────────────────

  private applyStain(e: Fighter): void {
    const stacks = this.t('stain');
    if (stacks <= 0) return;
    e.stainMax = this.stainMaxStacks();
    e.stainStacks = Math.min(e.stainMax, e.stainStacks + 1);
    e.stainMs = 3000;
    if (e.stainTickMs <= 0) e.stainTickMs = 500;
    this.emit({ type: 'stain', x: e.x, y: e.y, amount: e.stainStacks });
  }

  private addCombo(): void {
    this.comboCount += 1;
    this.comboTimerMs = 1600;
    if (this.comboCount > this.maxComboReached) this.maxComboReached = this.comboCount;
  }

  private hitEnemy(target: Fighter, rawDamage: number, opts: {
    sourceKind: DamageSource;
    hitstop?: number;
    hitstun?: number;
    kbX?: number;
    launch?: boolean;
    launchVz?: number;
    dir?: 1 | -1;
    noFlinch?: boolean;
    noCombo?: boolean;
    noInk?: boolean;
    noStain?: boolean;
    poiseDamage?: number;
    /** Ember nova kills count as Crit kills for Grave Tithe. */
    fromCrit?: boolean;
  }): number {
    // Knockdown immunity: no damage, hitstop, status, sparks or knockback while down / getting up / in wake grace.
    if (!this.hittable(target)) return 0;
    if (this.phase !== 'fighting') return 0;
    const src = opts.sourceKind;
    const playerSource = src !== 'thorns';
    let dmg = rawDamage;

    // Phantom Mark consume
    let markTriggered = false;
    if (target.markedMs > 0 && playerSource && src !== 'stain' && src !== 'zone') {
      dmg *= 1.5;
      target.markedMs = 0;
      markTriggered = true;
      this.addInk(10 * this.inkGainMul());
      this.emit({ type: 'markBurst', x: target.x, y: target.y });
    }

    const finalDmg = Math.max(1, Math.round(dmg));
    target.hp -= finalDmg;
    target.flashMs = Math.max(target.flashMs, 110);
    this.stats.damageDealt += finalDmg;

    const direct = src === 'jab' || src === 'cross' || src === 'finisher' || src === 'divekick' || src === 'streak';
    const comboOk = !opts.noCombo && playerSource && src !== 'stain' && src !== 'zone' && src !== 'puddle';
    if (comboOk) this.addCombo();

    // LF2-style mana economy: every clean melee hit returns a little MP.
    if (direct && !opts.noInk) {
      this.addInk(3 * this.inkGainMul());
    }
    if (!opts.noStain && playerSource && src !== 'stain' && this.t('stain') > 0) {
      this.applyStain(target);
    }

    if (opts.hitstop && opts.hitstop > 0) this.hitstopMs = Math.max(this.hitstopMs, opts.hitstop);

    this.emit({
      type: 'hit', x: target.x, y: target.y, z: target.z + 66, amount: finalDmg,
      heavy: finalDmg >= 10 || !!opts.launch, dir: opts.dir ?? 1, kind: src,
    });
    if (markTriggered) {
      // small extra flash signal is already emitted as markBurst; amount not repeated
    }

    if (target.hp <= 0) {
      this.onKillBySource(src, opts.fromCrit);
      this.killEnemy(target);
      return finalDmg;
    }

    if (target.isBoss) {
      const bossAi = target.ai.boss;
      if (bossAi && bossAi.phase === 1 && !bossAi.phase2Triggered && target.hp <= target.maxHp * 0.5) {
        this.triggerBossPhase(target);
        return finalDmg;
      }
    }

    // ── Strong-enemy poise: absorb hits until poise breaks, then fortify after recovery ──
    const poiseCfg = this.poiseCfgOf(target);
    let poiseBroke = false;
    if (poiseCfg && target.poiseMax > 0) {
      target.poiseRegenDelayMs = poiseCfg.regenDelayMs;
      if (target.poiseFortifyMs > 0) {
        this.emit({ type: 'poiseHit', x: target.x, y: target.y, amount: Math.round(target.poise), kind: target.kind });
        return finalDmg;
      }
      if (target.poise <= 0) {
        // Already broken: further hits deal damage but never extend or refresh the stagger.
        this.emit({ type: 'poiseHit', x: target.x, y: target.y, amount: 0, kind: target.kind });
        return finalDmg;
      }
      const pd = opts.poiseDamage ?? POISE_DAMAGE[src] ?? 0;
      target.poise = Math.max(0, target.poise - pd);
      if (target.poise > 0) {
        this.emit({ type: 'poiseHit', x: target.x, y: target.y, amount: Math.round(target.poise), kind: target.kind });
        return finalDmg;
      }
      poiseBroke = true;
      this.emit({ type: 'poiseBreak', x: target.x, y: target.y, kind: target.kind });
    }

    if (!poiseBroke && (target.armor || opts.noFlinch)) {
      return finalDmg;
    }

    // Flinch / launch (a poise break overrides attack armour and uses the longer break window)
    const kb = opts.kbX ?? 140;
    const dir = opts.dir ?? (target.x >= this.player.x ? 1 : -1);
    const stunned = opts.launch ? 'launched' : 'hurt';
    const hitstun = poiseBroke && poiseCfg ? poiseCfg.breakMs : (opts.hitstun ?? 300);
    target.attack = null;
    target.ai.token = false;
    target.armor = false;
    target.ai.cooldownMs = Math.max(target.ai.cooldownMs, 420);
    this.tokenGrantCooldownMs = Math.max(this.tokenGrantCooldownMs, 220);
    target.state = stunned;
    target.stateMs = hitstun;
    target.facing = (-dir) as 1 | -1;
    target.vx = dir * kb * (opts.launch ? 0.85 : 1);
    target.vy = 0;
    if (opts.launch) {
      target.z = Math.max(target.z, 1);
      target.vz = opts.launchVz ?? 440;
    } else {
      target.z = 0;
      target.vz = 0;
    }
    return finalDmg;
  }

  private hitPlayer(rawDamage: number, attacker: Fighter | null, opts: {
    hitstop?: number;
    hitstun?: number;
    kbX?: number;
    launch?: boolean;
    dir?: 1 | -1;
    noThorns?: boolean;
    /** Guard stagger added by this hit when blocked. Defaults to a damage/weight estimate. */
    stagger?: number;
    /** Defense class. Omitted = normal. RED/YELLOW bypass guard; PURPLE/YELLOW ignore roll i-frames. */
    attackClass?: AttackClass;
  }): boolean {
    const p = this.player;
    const cls = opts.attackClass ?? 'normal';
    if (this.phase !== 'fighting' || p.dead) return false;
    if (p.state === 'down' || p.state === 'getup') return false;
    // Jumping avoids special classes only (normal attacks connect against airborne Rin in-footprint).
    if (cls !== 'normal' && p.z > JUMP_EVADE_Z) return false;
    // True invulnerability: Burst startup, wake grace, Second Wind, Guard Badge i-frames, post-hit grace.
    if (p.invulnMs > 0) return false;

    // Roll i-frames dodge normal and RED attacks; PURPLE (Roll-Breaker) and YELLOW ignore them.
    if (p.state === 'roll' && p.rollIFramesMs > 0 && (cls === 'normal' || cls === 'red')) {
      this.emit({ type: 'evade', x: p.x, y: p.y, text: 'ROLL', attackClass: cls });
      return false;
    }

    const dirIn: 1 | -1 = opts.dir ?? (attacker ? (p.x >= attacker.x ? 1 : -1) : 1);
    // RED Guard-Breakers can be answered by a Perfect Parry (but never by holding block). YELLOW cannot be parried.
    const parryable = cls === 'normal' || cls === 'purple' || cls === 'red';
    const blockable = cls === 'normal' || cls === 'purple';
    const incomingMul = this.hasCurse('blood_price') ? 1.2 : 1;

    if (p.state === 'guard') {
      // Perfect Parry: a hit inside the fresh-guard window is negated and opens the crit window.
      if (parryable && this.guardFreshMs > 0) {
        this.resolveParry(rawDamage, attacker, dirIn, opts.hitstop);
        return true;
      }
      if (blockable) {
        // Block: holding Defend absorbs most of a hit as chip damage, no launch; blocked hits fill stagger.
        let chip = rawDamage * 0.2 * incomingMul;
        const tough = this.t('tough_hide');
        if (tough > 0) chip *= Math.max(0.5, 1 - 0.1 * tough);
        chip = Math.max(1, Math.round(chip));
        p.hp -= chip;
        p.flashMs = Math.max(p.flashMs, 90);
        if (attacker && !attacker.dead) p.facing = attacker.x >= p.x ? 1 : -1;
        if (opts.hitstop && opts.hitstop > 0) this.hitstopMs = Math.max(this.hitstopMs, Math.min(50, opts.hitstop));
        const stagger = opts.stagger ?? Math.max(10, Math.round(rawDamage * 1.1 + (opts.launch ? 6 : 0)));
        const broke = this.addGuardStagger(stagger);
        this.emit({ type: 'guardHit', x: p.x, y: p.y, amount: chip, dir: dirIn, radius: stagger, attackClass: cls });
        if (p.hp <= 0) {
          if (this.t('second_wind') > 0 && !this.secondWindUsed) {
            this.secondWindUsed = true;
            p.hp = Math.max(1, Math.round(p.maxHp * 0.3));
            p.invulnMs = 1500;
            p.attack = null;
            p.state = 'idle';
            p.stateMs = 0;
            p.vx = 0; p.vy = 0; p.z = 0; p.vz = 0;
            this.guardFreshMs = 0;
            this.emit({ type: 'secondWind', x: p.x, y: p.y });
            return true;
          }
          this.killPlayer(dirIn);
          return true;
        }
        // Blocked hit survived: Ember Ward stores an Ember / Cinder Pact may burst, then stagger check.
        this.onBlockedHit();
        if (broke) this.breakGuard(dirIn);
        return true;
      }
      // RED beyond the parry window (or YELLOW Low): guard is bypassed and knocked away. Fall through to
      // Guard Badge (a true one-hit shield) and then normal damage if no badge is active.
      p.state = 'idle';
      p.stateMs = 0;
      p.attack = null;
      p.moving = false;
      p.vx = 0;
      p.vy = 0;
      this.guardFreshMs = 0;
      this.guardStagger = 0;
      this.guardStaggerQuietMs = 0;
      this.needDefendRelease = true;
      this.guardLockMs = Math.max(this.guardLockMs, 280);
      if (attacker && !attacker.dead) p.facing = attacker.x >= p.x ? 1 : -1;
      this.emit({ type: 'guardShattered', x: p.x, y: p.y, dir: dirIn, attackClass: cls });
    }

    // Guard Badge: a true one-hit shield that absorbs any class when an unguarded hit connects.
    if (p.shield > 0) {
      p.shield = 0;
      p.shieldMs = 0;
      p.flashMs = Math.max(p.flashMs, 80);
      p.invulnMs = Math.max(p.invulnMs, 500);
      if (opts.hitstop && opts.hitstop > 0) this.hitstopMs = Math.max(this.hitstopMs, 60);
      this.emit({ type: 'shieldAbsorb', x: p.x, y: p.y, amount: Math.round(rawDamage), text: 'GUARD BADGE', attackClass: cls });
      this.emit({ type: 'shieldBreak', x: p.x, y: p.y });
      return true;
    }

    let dmg = rawDamage * incomingMul;
    const tough = this.t('tough_hide');
    if (tough > 0) dmg *= Math.max(0.5, 1 - 0.1 * tough);
    dmg = Math.max(1, Math.round(dmg));
    const dir: 1 | -1 = opts.dir ?? (attacker ? (p.x >= attacker.x ? 1 : -1) : 1);

    p.hp -= dmg;
    this.stats.damageTaken += dmg;
    p.flashMs = Math.max(p.flashMs, 150);
    this.comboCount = 0;
    this.comboTimerMs = 0;

    // Paint Blood retaliation
    const thorns = this.t('paint_blood');
    if (thorns > 0 && attacker && !attacker.dead && !opts.noThorns) {
      const dirBack: 1 | -1 = attacker.x >= p.x ? 1 : -1;
      this.hitEnemy(attacker, 6 * thorns, {
        sourceKind: 'thorns', kbX: 70, hitstun: 160, hitstop: 0, dir: dirBack,
        noCombo: true, noInk: true, noStain: true,
      });
    }

    // Second Wind: survive lethal once per run
    if (p.hp <= 0 && this.t('second_wind') > 0 && !this.secondWindUsed) {
      this.secondWindUsed = true;
      p.hp = Math.max(1, Math.round(p.maxHp * 0.3));
      p.invulnMs = 1500;
      p.attack = null;
      p.state = 'idle';
      p.stateMs = 0;
      p.vx = 0;
      p.vy = 0;
      p.z = 0;
      p.rollIFramesMs = 0;
      this.guardFreshMs = 0;
      this.guardStagger = 0;
      if (opts.hitstop) this.hitstopMs = Math.max(this.hitstopMs, opts.hitstop);
      this.emit({ type: 'secondWind', x: p.x, y: p.y });
      return true;
    }

    if (opts.hitstop && opts.hitstop > 0) this.hitstopMs = Math.max(this.hitstopMs, opts.hitstop);
    this.emit({ type: 'playerHit', x: p.x, y: p.y, amount: dmg, heavy: !!opts.launch, dir, attackClass: cls });

    if (p.hp <= 0) {
      this.killPlayer(dir);
      return true;
    }

    const kb = opts.kbX ?? 240;
    const hitstun = opts.hitstun ?? 360;
    p.attack = null;
    p.armor = false;
    p.invulnMs = Math.max(p.invulnMs, 180);
    p.state = opts.launch ? 'launched' : 'hurt';
    p.stateMs = hitstun;
    p.vx = dir * kb * (opts.launch ? 0.85 : 1);
    p.vy = 0;
    if (opts.launch) {
      p.z = Math.max(p.z, 1);
      p.vz = 470;
    } else {
      p.z = 0;
      p.vz = 0;
    }
    return true;
  }

  private killPlayer(dir: 1 | -1 = 1): void {
    const p = this.player;
    p.hp = 0;
    p.dead = true;
    p.deathMs = 0;
    p.deathDurationMs = PLAYER_DEATH_MS;
    p.deathDir = dir;
    p.rollIFramesMs = 0;
    p.state = 'dead';
    p.attack = null;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    this.phase = 'defeat';
    this.finishTimerMs = DEFEAT_DELAY_MS;
    this.emit({ type: 'playerDown', x: p.x, y: p.y, dir, deathMs: PLAYER_DEATH_MS });
  }

  private killEnemy(e: Fighter): void {
    if (e.dead) return;
    const deathDir: 1 | -1 = e.x >= this.player.x ? 1 : -1;
    const deathMs = e.kind === 'rin' ? PLAYER_DEATH_MS : enemyDeathDuration(e.kind as EnemyKind);
    e.dead = true;
    e.hp = 0;
    e.state = 'dead';
    e.deathMs = 0;
    e.deathDurationMs = deathMs;
    e.deathDir = deathDir;
    e.rollIFramesMs = 0;
    e.attack = null;
    e.armor = false;
    e.ai.token = false;
    e.vx = 0;
    e.vy = 0;

    this.stats.kills += 1;
    if (e.elite) this.stats.elitesKilled += 1;
    this.rawChroma += e.chromaValue;
    this.maybeDropPickup(e);
    this.emit({
      type: 'ko', x: e.x, y: e.y, kind: e.kind, elite: e.elite, chroma: e.chromaValue,
      heavy: e.isBoss, dir: deathDir, deathMs,
    });

    if (e.kind === 'curator') {
      // Boss defeated: all remaining adds collapse too.
      for (const other of this.enemies) {
        if (other !== e && !other.dead) this.killEnemy(other);
      }
      this.onVictory(25);
      this.emit({ type: 'bossDown', x: e.x, y: e.y });
    }
  }

  private addCombatVictory(bonusChroma: number): void {
    if (!this.roomBonusGiven) {
      this.roomBonusGiven = true;
      this.rawChroma += bonusChroma;
    }
  }

  private onVictory(bonusChroma: number): void {
    if (this.phase !== 'fighting') return;
    this.phase = 'victory';
    this.addCombatVictory(bonusChroma);
    // Room clear: +20 MP. Leftover items stay on the floor; nothing is vacuumed up.
    this.addInk(20);
    this.finishTimerMs = 0;
    this.hitstopMs = 0;
    this.exitOpen = true;
    this.exitOpenMs = 0;
    this.exitReached = false;
    // No post-victory hits from delayed enemy blasts.
    this.blasts = this.blasts.filter((b) => b.source !== 'enemy');
    // Guard/parry state is irrelevant once the fight is over; reset so the exit run is clean.
    this.guardFreshMs = 0;
    this.parryCritMs = 0;
    this.guardStagger = 0;
    this.guardStaggerQuietMs = 0;
    this.guardLockMs = 0;
    this.needDefendRelease = false;
    this.buffered.attackMs = 0;
    if (this.player.state === 'guard' || this.player.state === 'guardBroken') this.player.state = 'idle';
    this.emit({ type: 'roomClear', x: 640, y: 360 });
    this.emit({ type: 'exitOpen', x: EXIT_TRIGGER_X, y: 590 });
  }

  // ── enemies ──────────────────────────────────────────────────────────────

  private districtHpMul(d: DistrictId): number {
    return d === 1 ? 1 : d === 2 ? 1.18 : 1.36;
  }

  private districtDmgMul(d: DistrictId): number {
    return d === 1 ? 1 : d === 2 ? 1.12 : 1.24;
  }

  /**
   * Create an enemy staged in a side lane. `targetX/targetY` is where it stops after running in;
   * the actual spawn position is off-screen on `side`, with `warnMs` of edge warning first.
   */
  private poiseCfgOf(e: Fighter): PoiseConfig | undefined {
    return e.warden ? WARDEN_POISE[e.warden] : ENEMY_POISE[e.kind as EnemyKind];
  }

  private makeEnemy(kind: EnemyKind, targetX: number, targetY: number, opts: {
    isAdd?: boolean; side?: 'left' | 'right'; warnMs?: number; spawnMs?: number; entryOrder?: number;
    warden?: WardenKind;
  } = {}): Fighter {
    const base = ENEMY_BASE[kind];
    const asc = this.loadout.ascension;
    const hpMul = 1 + 0.12 * asc;
    const dmgMul = 1 + 0.08 * asc;
    const warden = opts.warden ?? null;
    const wStats = warden ? WARDEN_STATS[warden] : null;
    const isBoss = kind === 'curator';
    const ascendant = isBoss && this.ascendantEncounter;
    // Shrine curse: Hunted makes Wardens and elites tougher.
    const huntedMul = this.hasCurse('hunted') && (warden !== null || !!base.elite) ? 1.15 : 1;
    const hp = Math.max(1, Math.round(
      base.hp
      * (this.endlessDepth > 0 ? 1 : this.districtHpMul(this.encounterDistrict))
      * this.depthHpMul() * hpMul * (wStats?.hpMul ?? 1) * huntedMul,
    ));
    const dmg = base.dmg * (this.endlessDepth > 0 ? 1 : this.districtDmgMul(this.encounterDistrict)) * this.depthDmgMul() * dmgMul * (wStats?.dmgMul ?? 1);
    const poiseBase = warden ? WARDEN_POISE[warden] : ENEMY_POISE[kind];
    const poiseCfg = poiseBase ? { ...poiseBase, max: Math.round(poiseBase.max * this.poiseAffixMul()) } : undefined;
    const order = opts.entryOrder ?? 0;
    const side: 'left' | 'right' = opts.side ?? (order % 2 === 0 ? 'left' : 'right');
    const tx = Math.max(ARENA_MIN_X + 60, Math.min(ARENA_MAX_X - 60, targetX));
    const ty = Math.max(FLOOR_MIN_Y + 18, Math.min(FLOOR_MAX_Y - 12, targetY));
    const warn = opts.warnMs ?? opts.spawnMs ?? (isBoss ? 900 : warden ? 900 : ENTRY_WARNING_MS + order * ENTRY_STAGGER_MS);
    const entry: EntryInfo = {
      side, laneY: ty, targetX: tx, targetY: ty,
      warnMs: warn, warnTotalMs: warn, entering: false, done: false,
      speed: ENTRY_RUN_SPEED[kind],
    };
    const offX = side === 'left' ? -ENTRY_OFFSCREEN_X : VIEW_W + ENTRY_OFFSCREEN_X;
    const ai: FighterAI = {
      token: false,
      cooldownMs: isBoss ? 999999 : warden ? 760 : ENTRY_OPENING_COOLDOWN[kind],
      attackId: null,
      orbitDir: this.rng.chance(0.5) ? 1 : -1,
      orbitPhase: this.rng.next() * Math.PI * 2,
      specialCooldownMs: kind === 'curator' || warden ? 0 : 1500 + (order % 2) * 500,
      entryOrder: order,
    };
    if (warden) ai.wardenStep = 0;
    if (isBoss) {
      ai.orbitDir = 1;
      ai.orbitPhase = 0;
      ai.boss = {
        phase: 1,
        pattern: [...BOSS_PHASE1_PATTERN],
        patternIndex: 0,
        attackCooldownMs: 480,
        phase2Triggered: false,
        summonDone: false,
      };
    }
    const f: Fighter = {
      id: this.nextId++, kind, side: 'enemy', x: offX, y: ty, z: 0, vx: 0, vy: 0, vz: 0,
      facing: side === 'left' ? 1 : -1, radius: base.radius, scale: base.scale,
      hp, maxHp: hp, ink: 0, damage: dmg,
      state: 'spawn', stateMs: 0, attack: null, moving: false,
      flashMs: 0, invulnMs: 0, rollIFramesMs: 0, dead: false, deathMs: 0, deathDurationMs: 0, deathDir: 1,
      entry,
      airJumpsLeft: 0, doubleJumped: false, airAttackUsed: false, rollCooldownMs: 0,
      stainStacks: 0, stainMs: 0, stainTickMs: 0, stainMax: 0, markedMs: 0,
      armor: isBoss || warden !== null, shield: 0, shieldMs: 0, chromaValue: base.chroma,
      elite: !!base.elite || warden !== null, isBoss, warden, ascendant,
      poise: poiseCfg?.max ?? 0, poiseMax: poiseCfg?.max ?? 0,
      poiseFortifyMs: 0, poiseRegenDelayMs: poiseCfg?.regenDelayMs ?? 0,
      ai,
    };
    this.enemies.push(f);
    return f;
  }

  private spawnWave(index: number): void {
    const wave = this.waves[index];
    if (!wave) return;
    this.emit({ type: 'waveStart', amount: index + 1 });
    let k = 0;
    for (const kind of wave) {
      const order = k++;
      if (kind === 'curator') {
        const side: 'left' | 'right' = this.player.x < 640 ? 'right' : 'left';
        this.makeEnemy('curator', side === 'right' ? 930 : 350, 590, { side, warnMs: 900, entryOrder: 0 });
        continue;
      }
      // Warden chamber: the champion enters from a side lane as a single glowing presence.
      if (this.nodeType === 'warden' && this.wardenKind && order === 0 && (kind === 'gilded' || kind === 'neon_rusher')) {
        const side: 'left' | 'right' = this.player.x < 640 ? 'right' : 'left';
        this.makeEnemy(kind, side === 'right' ? 980 : 300, 590, { side, warnMs: 900, entryOrder: 0, warden: this.wardenKind });
        continue;
      }
      const side: 'left' | 'right' = (order + index) % 2 === 0 ? 'left' : 'right';
      const slot = Math.floor(order / 2);
      const x = side === 'left' ? 150 + slot * 64 : ARENA_MAX_X - 70 - slot * 64;
      const y = 532 + ((order * 43 + index * 29) % 92);
      this.makeEnemy(kind, x, y, { side, entryOrder: order, warnMs: ENTRY_WARNING_MS + order * ENTRY_STAGGER_MS });
    }
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    // Token budget: boss separate, adds limited to 1 while boss alive. Endless Depths raises the regular
    // token cap with depth (2 -> 3 at Depth 10 -> 4 at Depth 20) so deep hordes attack together.
    const bossAlive = this.enemies.some((e) => e.kind === 'curator' && !e.dead);
    const tokenLimit = bossAlive ? 1 : 2 + Math.min(2, Math.floor(this.endlessDepth / 10));

    for (const e of this.enemies) {
      if (e.dead) continue;

      switch (e.state) {
        case 'spawn': {
          // LF2-style side-lane entry: edge warning first, then a run-in from off-screen.
          const en = e.entry;
          if (!en || en.done) {
            e.state = 'idle';
            e.armor = e.isBoss;
            e.moving = false;
            break;
          }
          if (en.warnMs > 0) {
            en.warnMs = Math.max(0, en.warnMs - dt);
            e.moving = false;
            if (en.warnMs <= 0) {
              en.entering = true;
              e.x = en.side === 'left' ? -ENTRY_OFFSCREEN_X : VIEW_W + ENTRY_OFFSCREEN_X;
              e.y = en.targetY;
              this.emit({ type: 'entryStart', x: en.side === 'left' ? 0 : VIEW_W, y: en.targetY, side: en.side, kind: e.kind });
            }
            break;
          }
          en.entering = true;
          const dx = en.targetX - e.x;
          const dy = en.targetY - e.y;
          const d = Math.hypot(dx, dy);
          e.facing = dx >= 0 ? 1 : -1;
          e.moving = true;
          const step = en.speed * (dt / 1000);
          if (d <= step + 0.01) {
            e.x = en.targetX;
            e.y = en.targetY;
            en.entering = false;
            en.done = true;
            e.moving = false;
            e.state = 'idle';
            e.stateMs = 0;
            e.armor = e.isBoss;
            e.ai.cooldownMs = e.isBoss ? 999999 : ENTRY_OPENING_COOLDOWN[e.kind as EnemyKind];
            if (e.isBoss && e.ai.boss) e.ai.boss.attackCooldownMs = 480;
            this.emit({ type: 'entryDone', x: e.x, y: e.y, kind: e.kind });
          } else {
            e.x += (dx / d) * step;
            e.y += (dy / d) * step;
          }
          break;
        }
        case 'hurt': {
          e.x += e.vx * (dt / 1000);
          e.vx *= Math.pow(0.001, dt / 1000);
          e.stateMs -= dt;
          if (e.stateMs <= 0) {
            e.state = 'idle';
            e.stateMs = 0;
            e.vx = 0;
            e.armor = e.isBoss;
            if (e.poiseMax > 0) {
              // Was this a poise break (not a parry recoil)? Refill and fortify.
              if (e.poise <= 0) this.restorePoiseAfterBreak(e);
              else e.poiseRegenDelayMs = this.poiseCfgOf(e)?.regenDelayMs ?? 1500;
            }
          }
          break;
        }
        case 'launched': {
          this.updateLaunchPhysics(e, dt);
          break;
        }
        case 'down': {
          e.stateMs -= dt;
          e.x += e.vx * (dt / 1000);
          e.vx *= Math.pow(0.01, dt / 1000);
          if (e.stateMs <= 0) {
            e.state = 'getup';
            e.stateMs = ENEMY_GETUP_MS;
            e.vx = 0;
            e.invulnMs = Math.max(e.invulnMs, ENEMY_GETUP_MS + WAKE_GRACE_MS);
          }
          break;
        }
        case 'getup': {
          e.stateMs -= dt;
          if (e.stateMs <= 0) {
            e.state = 'idle';
            e.stateMs = 0;
            e.armor = e.isBoss;
            this.restorePoiseAfterBreak(e);
            // Wake-up grace: stays invulnerable for 150 ms after fully standing.
            e.invulnMs = Math.max(e.invulnMs, WAKE_GRACE_MS);
            e.ai.cooldownMs = Math.max(e.ai.cooldownMs, 220);
          }
          break;
        }
        case 'phase': {
          e.stateMs -= dt;
          if (e.stateMs <= 0) {
            e.state = 'idle';
            e.stateMs = 0;
            if (e.ai.boss) e.ai.boss.attackCooldownMs = 320;
          }
          break;
        }
        case 'attack': {
          this.updateEnemyAttack(e, dt);
          break;
        }
        case 'idle':
        case 'move': {
          if (p.dead) {
            e.moving = false;
            e.state = 'idle';
            break;
          }
          // Safety: a strong enemy that somehow reaches neutral with zero poise always recovers fortified.
          if (e.poiseMax > 0 && e.poise <= 0 && e.poiseFortifyMs <= 0) this.restorePoiseAfterBreak(e);
          if (e.isBoss) {
            this.updateBossAI(e, dt);
          } else {
            this.updateRegularAI(e, dt, tokenLimit);
          }
          break;
        }
        default:
          break;
      }
    }
  }

  private countTokens(): number {
    let n = 0;
    for (const e of this.enemies) {
      if (!e.dead && e.ai.token) n++;
    }
    return n;
  }

  private updateRegularAI(e: Fighter, dt: number, tokenLimit: number): void {
    const p = this.player;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    const dist = Math.hypot(dx, dy);
    const speed = ENEMY_BASE[e.kind as EnemyKind].speed * this.speedMul();
    e.facing = dx >= 0 ? 1 : -1;

    const wantToken = e.ai.cooldownMs <= 0 && !e.ai.token;
    if (wantToken && this.tokenGrantCooldownMs <= 0 && this.countTokens() < tokenLimit) {
      e.ai.token = true;
      this.tokenGrantCooldownMs = 430;
    }

    // If holding a token, risk being dropped if somehow invalid
    if (e.ai.token && e.ai.cooldownMs > 0) {
      e.ai.token = false;
    }

    const setMove = (nx: number, ny: number): boolean => {
      const len = Math.hypot(nx, ny);
      if (len > 22) {
        e.moving = true;
        e.state = 'move';
        return true;
      }
      e.moving = false;
      e.state = 'idle';
      return false;
    };
    const stepTo = (tx: number, ty: number, sp: number): void => {
      const ddx = tx - e.x;
      const ddy = ty - e.y;
      const d = Math.hypot(ddx, ddy);
      if (d > 1) {
        const step = Math.min(d, sp * (dt / 1000));
        e.x += (ddx / d) * step;
        e.y += (ddy / d) * step;
      }
      if (Math.abs(ddx) > 3) e.facing = ddx > 0 ? 1 : -1;
    };

    const kind = e.kind;

    // Warden champions (Warden of Iron / Warden of Sparks) use a dedicated pattern AI.
    if (e.warden) {
      this.updateWardenAI(e, dt);
      return;
    }

    if (kind === 'spitter') {
      // Maintain range, lob globs with a token.
      const preferredMin = 300;
      const preferredMax = 470;
      const orbitY = Math.max(FLOOR_MIN_Y + 18, Math.min(FLOOR_MAX_Y - 18, p.y + Math.sin(e.ai.orbitPhase) * 58));
      e.ai.orbitPhase += 0.9 * dt / 1000;
      if (e.ai.token && e.ai.cooldownMs <= 0) {
        // Close-range defence: lash with the hose when Rin hugs the Spitter.
        if (adx <= 120 && ady <= 26) {
          this.startEnemyAttack(e, 'spitter_whip');
          return;
        }
        // Start throw once roughly in a reasonable range or after a short approach
        if (adx > 150 && adx < 620) {
          if (e.ai.specialCooldownMs <= 0) {
            this.startEnemyAttack(e, 'sticky_geyser');
            return;
          }
          this.startEnemyAttack(e, 'spitter_throw');
          return;
        }
        const targetX = p.x + (dx >= 0 ? 1 : -1) * 360;
        const tx = Math.max(ARENA_MIN_X + 30, Math.min(ARENA_MAX_X - 30, targetX));
        stepTo(tx, orbitY, speed * 1.1);
        setMove(tx - e.x, orbitY - e.y);
        return;
      }
      let tx: number;
      if (adx < preferredMin) tx = e.x - Math.sign(dx || 1) * 200;
      else if (adx > preferredMax) tx = e.x + Math.sign(dx || 1) * 180;
      else tx = e.x + Math.sin(e.ai.orbitPhase) * 50;
      tx = Math.max(ARENA_MIN_X + 30, Math.min(ARENA_MAX_X - 30, tx));
      stepTo(tx, orbitY, speed * 0.95);
      setMove(tx - e.x, orbitY - e.y);
      return;
    }

    if (e.ai.token) {
      if (kind === 'dull' || kind === 'gilded') {
        const range = kind === 'gilded' ? 78 : 68;
        const depthTol = kind === 'gilded' ? 22 : 18;
        const specialRange = kind === 'gilded' ? 156 : 116;
        const specialTol = kind === 'gilded' ? 26 : 22;
        if (e.ai.specialCooldownMs <= 0 && adx <= specialRange && ady <= specialTol) {
          this.startEnemyAttack(e, kind === 'gilded' ? 'fault_line' : 'can_crusher');
          return;
        }
        if (kind === 'gilded') {
          // Quake Stomp is a radial answer to hugging; Piston Slam is the longer reach punch.
          if (adx <= 104 && ady <= 28 && (adx > 78 || this.rng.chance(0.4))) {
            this.startEnemyAttack(e, 'gilded_stomp');
            return;
          }
        } else if (adx <= 56 && ady <= 20 && this.rng.chance(0.6)) {
          // Shoulder Ram: quick close barge when Rin stands right on top of the Dull.
          this.startEnemyAttack(e, 'dull_ram');
          return;
        }
        if (adx <= range && ady <= depthTol) {
          this.startEnemyAttack(e, kind === 'gilded' ? 'gilded_slam' : 'dull_swing');
          return;
        }
        // approach with slight vertical alignment
        const targetX = p.x - Math.sign(dx || 1) * (range - 12);
        stepTo(targetX, p.y, speed * 1.22);
        setMove(targetX - e.x, p.y - e.y);
        return;
      }
      // rusher / neon
      if (kind === 'rusher' || kind === 'neon_rusher') {
        // Neon Cross is a targeted delayed slash field: usable from mid range without y alignment.
        if (kind === 'neon_rusher' && e.ai.specialCooldownMs <= 0 && adx > 110 && adx < 440 && ady < 56) {
          e.facing = dx >= 0 ? 1 : -1;
          this.startEnemyAttack(e, 'neon_cross');
          return;
        }
        // Close-range cleaver riposte for Rusher; mid-range crescent slash-wave for Neon Rusher.
        if (kind === 'rusher' && adx <= 56 && ady <= 18 && this.rng.chance(0.6)) {
          this.startEnemyAttack(e, 'rusher_rip');
          return;
        }
        if (kind === 'neon_rusher' && adx >= 80 && adx <= 290 && ady <= 24 && this.rng.chance(0.5)) {
          e.facing = dx >= 0 ? 1 : -1;
          this.startEnemyAttack(e, 'neon_crescent');
          return;
        }
        if (ady > 16) {
          // align y first
          stepTo(p.x - Math.sign(dx || 1) * 200, p.y, speed * 1.1);
          setMove(p.x - Math.sign(dx || 1) * 200 - e.x, p.y - e.y);
          return;
        }
        if (adx < 76) {
          // back off to get dash room
          const tx = e.x - Math.sign(dx || 1) * 120;
          stepTo(tx, p.y, speed * 1.15);
          setMove(tx - e.x, p.y - e.y);
          return;
        }
        if (adx > 350) {
          const tx = p.x - Math.sign(dx || 1) * 260;
          stepTo(tx, p.y, speed * 1.05);
          setMove(tx - e.x, p.y - e.y);
          return;
        }
        // in position: Slide Sweep (YELLOW jump-only) if ready, otherwise the normal dash slash
        e.facing = dx >= 0 ? 1 : -1;
        if (kind === 'rusher' && e.ai.specialCooldownMs <= 0) {
          this.startEnemyAttack(e, 'slide_sweep');
          return;
        }
        this.startEnemyAttack(e, kind === 'neon_rusher' ? 'neon_dash' : 'rusher_dash');
        return;
      }
    }

    // No token (or waiting): orbit the player at a stand-off distance.
    const radiusX = kind === 'rusher' || kind === 'neon_rusher' ? 195 : kind === 'gilded' ? 190 : 175;
    const radiusY = 58;
    e.ai.orbitPhase += e.ai.orbitDir * 0.85 * dt / 1000;
    let tx = p.x + Math.cos(e.ai.orbitPhase) * radiusX;
    let ty = p.y + Math.sin(e.ai.orbitPhase) * radiusY;
    if (tx < ARENA_MIN_X + 32) { tx = ARENA_MIN_X + 32; e.ai.orbitDir *= -1; }
    if (tx > ARENA_MAX_X - 32) { tx = ARENA_MAX_X - 32; e.ai.orbitDir *= -1; }
    ty = Math.max(FLOOR_MIN_Y + 16, Math.min(FLOOR_MAX_Y - 12, ty));
    stepTo(tx, ty, speed * 0.86);
    setMove(tx - e.x, ty - e.y);
    if (dist < 24) e.moving = false;
  }

  private startEnemyAttack(e: Fighter, moveId: string): void {
    const def = MOVES[moveId];
    if (!def) return;
    const p = this.player;
    e.state = 'attack';
    e.stateMs = 0;
    e.moving = false;
    e.vx = 0;
    e.vy = 0;
    e.facing = p.x >= e.x ? 1 : -1;
    e.armor = !!def.armor || e.isBoss;
    let cls: AttackClass = def.attackClass ?? 'normal';
    // Sunder affix: some/all RED casts surface as PURPLE (Roll-Breaker).
    if (cls === 'red' && this.sunderChance() > 0 && this.rng.next() < this.sunderChance()) {
      cls = 'purple';
    }
    if (cls !== 'normal' && !e.isBoss) {
      e.ai.specialCooldownMs = Math.round((SPECIAL_COOLDOWN_MS[e.kind as EnemyKind] ?? 3000) * this.specialCooldownMul());
    }
    const a: AttackRuntime = {
      id: moveId, def, t: 0, hit: new Set(), effectDone: false, advanced: false, connected: false,
      attackClass: cls,
    };
    const clampX = (x: number): number => Math.max(ARENA_MIN_X + 36, Math.min(ARENA_MAX_X - 36, x));
    const clampY = (y: number): number => Math.max(FLOOR_MIN_Y + 18, Math.min(FLOOR_MAX_Y - 18, y));
    if (moveId === 'spitter_throw') {
      a.targetX = p.x;
      a.targetY = p.y;
      // Marker appears immediately at windup; glob lands after windup + travel. Normal class: hits air.
      this.blasts.push({
        id: this.nextEffectId++, x: clampX(p.x), y: clampY(p.y), radius: 70, delayMs: def.startup + 560,
        elapsedMs: 0, damage: e.damage * def.dmgMul, source: 'enemy', kind: 'glob', attackClass: 'normal',
        fromX: e.x, fromY: e.y - 66, travelMs: 560, exploded: false, launch: false,
      });
    } else if (moveId === 'sticky_geyser') {
      // PURPLE roll-breaker: bursts under Rin; block/parry/jump save, roll i-frames do not.
      const tx = clampX(p.x); const ty = clampY(p.y);
      a.targetX = tx; a.targetY = ty;
      this.blasts.push({
        id: this.nextEffectId++, x: tx, y: ty, radius: 78, delayMs: def.startup + 620,
        elapsedMs: 0, damage: e.damage * def.dmgMul, source: 'enemy', kind: 'geyser', attackClass: 'purple',
        exploded: false, launch: false,
      });
    } else if (moveId === 'neon_cross') {
      // PURPLE roll-breaker: delayed slash cross centred on Rin's position.
      const tx = clampX(p.x); const ty = clampY(p.y);
      a.targetX = tx; a.targetY = ty;
      this.blasts.push({
        id: this.nextEffectId++, x: tx, y: ty, radius: 88, delayMs: def.startup + 560,
        elapsedMs: 0, damage: e.damage * def.dmgMul, source: 'enemy', kind: 'cross', attackClass: 'purple',
        exploded: false, launch: true,
      });
    } else if (moveId === 'color_rain') {
      // PURPLE roll-breaker: three tracking paint drops around Rin.
      const tx1 = clampX(p.x);
      const tx2 = clampX(p.x - 150);
      const tx3 = clampX(p.x + 150);
      const targets: Array<[number, number]> = [
        [tx1, clampY(p.y)], [tx2, clampY(p.y - 26)], [tx3, clampY(p.y + 26)],
      ];
      for (const [tx, ty] of targets) {
        this.blasts.push({
          id: this.nextEffectId++, x: tx, y: ty, radius: 74, delayMs: def.startup + 700,
          elapsedMs: 0, damage: e.damage * def.dmgMul, source: 'enemy', kind: 'colorRain', attackClass: 'purple',
          exploded: false, launch: false,
        });
      }
      this.emit({ type: 'bossRain', x: e.x, y: e.y });
    } else if (moveId === 'neon_crescent') {
      // Normal-class slash-wave projectile: a fast crescent blast lands a short step ahead of the duelist.
      const dir = e.facing;
      const bx = clampX(e.x + dir * 150);
      const by = clampY(e.y);
      a.targetX = bx; a.targetY = by;
      this.blasts.push({
        id: this.nextEffectId++, x: bx, y: by, radius: 56, delayMs: def.startup,
        elapsedMs: 0, damage: e.damage * def.dmgMul, source: 'enemy', kind: 'crescent', attackClass: 'normal',
        exploded: false, launch: false,
      });
    } else if (moveId === 'gallery_sweep') {
      // YELLOW jump-only floor wave: a row of low paint waves rolling down Rin's lane.
      const dir = e.facing;
      const laneY = clampY(p.y);
      const startX = clampX(e.x + dir * 100);
      for (let k = 0; k < 5; k++) {
        const bx = Math.max(ARENA_MIN_X + 26, Math.min(ARENA_MAX_X - 26, startX + dir * k * 112));
        this.blasts.push({
          id: this.nextEffectId++, x: bx, y: laneY, radius: 66, delayMs: def.startup + k * 155,
          elapsedMs: 0, damage: e.damage * def.dmgMul, source: 'enemy', kind: 'gallery', attackClass: 'yellow',
          exploded: false, launch: false,
        });
      }
      this.emit({ type: 'gallerySweep', x: e.x, y: laneY, dir, attackClass: 'yellow' });
    }
    e.attack = a;
    this.emit({ type: 'telegraph', kind: e.kind, move: moveId, x: e.x, y: e.y, attackClass: cls });
  }

  private updateEnemyAttack(e: Fighter, dt: number): void {
    const a = e.attack;
    if (!a) {
      e.state = 'idle';
      return;
    }
    const def = a.def;
    const p = this.player;
    const cls = a.attackClass ?? def.attackClass ?? 'normal';
    a.t += dt;
    const activeStart = def.startup;
    const activeEnd = def.startup + def.active;
    const total = def.startup + def.active + def.recovery;
    const isBossAttack = e.isBoss;

    // Charge / slide movement
    if (def.moveSpeed && a.t >= activeStart && a.t < activeEnd) {
      const dir = a.moveDir ?? e.facing;
      e.x += dir * def.moveSpeed * (dt / 1000);
      e.moving = true;
      if (e.x <= ARENA_MIN_X + e.radius + 8 || e.x >= ARENA_MAX_X - e.radius - 8) {
        e.x = Math.max(ARENA_MIN_X + e.radius + 8, Math.min(ARENA_MAX_X - e.radius - 8, e.x));
        e.ai.hitWall = true;
        if (e.isBoss) this.emit({ type: 'bossWallHit', x: e.x, y: e.y });
      }
    }

    // Active start effects
    if (a.t >= activeStart && !a.effectDone) {
      a.effectDone = true;
      if (def.moveSpeed) a.moveDir = e.facing;
      if (def.width > 0) {
        // Role/class-coloured swing arc so enemy releases read at a glance (distinct from player arcs).
        this.emit({ type: 'enemySwing', x: e.x, y: e.y, dir: e.facing, kind: e.kind, move: def.id, attackClass: cls });
      }
      if (def.id === 'spitter_throw' || def.id === 'sticky_geyser') {
        this.emit({ type: 'shoot', x: e.x, y: e.y });
      }
    }

    // Melee hitboxes (normal attacks + RED melee specials + dashes/slides/charges).
    if (def.width > 0 && a.t >= activeStart && a.t < activeEnd && !a.hit.has(0)) {
      const dir = e.facing;
      const cx = e.x + dir * def.offset;
      const halfW = def.width / 2;
      const x1 = cx - halfW;
      const x2 = cx + halfW;
      const withinY = Math.abs(p.y - e.y) <= def.depth / 2 + p.radius * 0.55;
      const overlapX = p.x + p.radius * 0.8 > x1 && p.x - p.radius * 0.8 < x2;
      if (withinY && overlapX) {
        if (cls !== 'normal' && p.z > JUMP_EVADE_Z) {
          // Jump evasion: RED/PURPLE/YELLOW specials whiff once Rin is clearly airborne.
          a.hit.add(0);
          this.emit({ type: 'evade', x: p.x, y: p.y, text: 'JUMP', attackClass: cls });
        } else {
          const hitDir: 1 | -1 = p.x >= e.x ? 1 : -1;
          const hit = this.hitPlayer(e.damage * def.dmgMul, e, {
            hitstop: def.hitstop, hitstun: def.hitstun, kbX: def.kbX, launch: !!def.launch, dir: hitDir,
            attackClass: cls,
            stagger: ENEMY_ATTACK_STAGGER[def.id] ?? Math.max(12, Math.round(e.damage * 1.4 + (def.launch ? 6 : 0))),
          });
          if (hit) a.hit.add(0);
        }
      }
    }

    // Armor drops during recovery for non-boss elites
    if (!isBossAttack && a.t >= activeEnd) e.armor = false;

    if (a.t >= total) {
      e.state = 'idle';
      e.stateMs = 0;
      e.attack = null;
      e.moving = false;
      e.ai.cooldownMs = this.enemyRecoverCooldown(e);
      if (isBossAttack && e.ai.boss) {
        e.armor = true;
        e.ai.boss.attackCooldownMs = Math.round((e.ai.boss.phase === 2 ? 380 : 560) * this.attackCooldownMul());
        e.ai.boss.patternIndex += 1;
        e.ai.boss.pattern = e.ai.boss.phase === 2
          ? BOSS_PHASE2_PATTERN
          : BOSS_PHASE1_PATTERN;
        if (e.ai.boss.patternIndex >= e.ai.boss.pattern.length) e.ai.boss.patternIndex = 0;
      } else {
        e.ai.token = false;
        if (e.kind === 'gilded' || e.kind === 'neon_rusher') e.armor = false;
      }
      this.tokenGrantCooldownMs = Math.max(this.tokenGrantCooldownMs, 260);
    }
  }

  /** Called whenever a broken strong enemy finishes its stagger/knockdown and is ready to act again. */
  private restorePoiseAfterBreak(e: Fighter): void {
    if (e.poiseMax <= 0 || e.poise > 0) return;
    const cfg = this.poiseCfgOf(e);
    if (!cfg) return;
    e.poise = e.poiseMax;
    e.poiseFortifyMs = cfg.fortifyMs;
    e.poiseRegenDelayMs = cfg.regenDelayMs;
    this.emit({ type: 'poiseRestore', x: e.x, y: e.y, kind: e.kind });
  }

  private enemyRecoverCooldown(e: Fighter): number {
    // Frenzy: enemies wait less between attacks.
    const baseRecover = (() => {
      switch (e.kind) {
        case 'dull': return 620;
        case 'rusher': return 520;
        case 'spitter': return 850;
        case 'gilded': return 800;
        case 'neon_rusher': return 480;
        default: return 500;
      }
    })();
    return Math.round(baseRecover * this.attackCooldownMul());
  }

  /** Warden champion AI: approach into range of the next pattern move, then execute it. */
  private updateWardenAI(e: Fighter, dt: number): void {
    const p = this.player;
    const w = e.warden!;
    const pattern = WARDEN_PATTERNS[w];
    const step = (e.ai.wardenStep ?? 0) % pattern.length;
    const moveId = pattern[step]!;
    const kind = e.kind as EnemyKind;
    const speed = ENEMY_BASE[kind].speed * 1.08 * this.speedMul();
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    if (dx !== 0) e.facing = dx > 0 ? 1 : -1;

    // Recover between pattern moves while keeping pressure on the player.
    if (e.ai.cooldownMs > 0) {
      const tx = Math.max(ARENA_MIN_X + 70, Math.min(ARENA_MAX_X - 70, p.x - Math.sign(dx || 1) * 150));
      const ddx = tx - e.x;
      const ddy = p.y - e.y;
      const d = Math.hypot(ddx, ddy);
      if (d > 6) {
        const st = Math.min(d, speed * 0.85 * (dt / 1000));
        e.x += (ddx / d) * st;
        e.y += (ddy / d) * st;
        e.moving = true;
        e.state = 'move';
      } else {
        e.moving = false;
        e.state = 'idle';
      }
      return;
    }

    const spec: Record<string, { min: number; max: number; tol: number; offset: number }> = {
      gilded_slam: { min: 0, max: 72, tol: 18, offset: 60 },
      gilded_stomp: { min: 0, max: 84, tol: 22, offset: 54 },
      fault_line: { min: 0, max: 150, tol: 24, offset: 120 },
      warden_toll: { min: 0, max: 92, tol: 24, offset: 62 },
      neon_dash: { min: 80, max: 260, tol: 20, offset: 180 },
      spark_flurry: { min: 60, max: 280, tol: 20, offset: 190 },
      neon_crescent: { min: 80, max: 300, tol: 22, offset: 150 },
      neon_cross: { min: 110, max: 430, tol: 30, offset: 250 },
    };
    const s = spec[moveId] ?? { min: 0, max: 90, tol: 22, offset: 70 };
    const ready = adx >= s.min && adx <= s.max && ady <= s.tol;
    if (!ready) {
      const side = dx >= 0 ? 1 : -1;
      const tx = Math.max(ARENA_MIN_X + 70, Math.min(ARENA_MAX_X - 70, p.x - side * s.offset));
      const ty = Math.max(FLOOR_MIN_Y + 18, Math.min(FLOOR_MAX_Y - 14, p.y));
      const ddx = tx - e.x;
      const ddy = ty - e.y;
      const d = Math.hypot(ddx, ddy);
      if (d > 2) {
        const st = Math.min(d, speed * (dt / 1000));
        e.x += (ddx / d) * st;
        e.y += (ddy / d) * st;
        e.moving = true;
        e.state = 'move';
      } else {
        e.moving = false;
        e.state = 'idle';
      }
      return;
    }
    e.ai.wardenStep = (step + 1) % pattern.length;
    this.startEnemyAttack(e, moveId);
  }

  private updateBossAI(e: Fighter, dt: number): void {
    const p = this.player;
    const boss = e.ai.boss!;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    if (dx !== 0) e.facing = dx > 0 ? 1 : -1;
    e.armor = true;

    if (boss.attackCooldownMs > 0) {
      // reposition gently while waiting
      const targetX = p.x - Math.sign(dx || 1) * 200;
      const tx = Math.max(ARENA_MIN_X + 90, Math.min(ARENA_MAX_X - 90, targetX));
      const ddx = tx - e.x;
      const ddy = p.y - e.y;
      const d = Math.hypot(ddx, ddy);
      if (d > 8) {
        const step = Math.min(d, 92 * this.speedMul() * (dt / 1000));
        e.x += (ddx / d) * step;
        e.y += (ddy / d) * step;
        e.moving = true;
        e.state = 'move';
      } else {
        e.moving = false;
        e.state = 'idle';
      }
      return;
    }

    const moveId = boss.pattern[boss.patternIndex % boss.pattern.length]!;
    const def = MOVES[moveId]!;

    if (moveId === 'boss_sweep' || moveId === 'verdict' || moveId === 'boss_backhand') {
      // approach until in a useful range (Verdict is the wide RED parry exam; Backhand punishes hugging)
      const wantRange = moveId === 'verdict' ? 255 : moveId === 'boss_backhand' ? 120 : 235;
      // close distance until the move's useful range is actually reached (e.g. Backhand wants a hug,
      // Sweep/Verdict want mid range); the old fixed standoff could stall outside wantRange
      if (adx > wantRange) {
        const step = Math.min(adx - wantRange + 2, 118 * this.speedMul() * (dt / 1000));
        e.x = Math.max(ARENA_MIN_X + 90, Math.min(ARENA_MAX_X - 90, e.x + Math.sign(dx || 1) * step));
        const ddy2 = p.y - e.y;
        if (Math.abs(ddy2) > 2) e.y += Math.sign(ddy2) * Math.min(Math.abs(ddy2), 100 * this.speedMul() * (dt / 1000));
        e.moving = true;
        e.state = 'move';
        return;
      }
      this.startEnemyAttack(e, moveId);
      return;
    }
    if (moveId === 'boss_charge') {
      if (ady > 26) {
        const ddy = p.y - e.y;
        const step = Math.sign(ddy) * Math.min(Math.abs(ddy), 105 * this.speedMul() * (dt / 1000));
        e.y += step;
        e.x += Math.sign(dx || 1) * 30 * this.speedMul() * (dt / 1000);
        e.moving = true;
        e.state = 'move';
        return;
      }
      this.startEnemyAttack(e, moveId);
      return;
    }
    // color_rain and gallery_sweep are ranged specials: they can start from any distance.
    void def;
    this.startEnemyAttack(e, moveId);
  }

  private triggerBossPhase(e: Fighter): void {
    const boss = e.ai.boss;
    if (!boss || boss.phase2Triggered) return;
    boss.phase = 2;
    boss.phase2Triggered = true;
    boss.patternIndex = 0;
    boss.pattern = [...BOSS_PHASE2_PATTERN];
    boss.attackCooldownMs = Math.round(320 * this.attackCooldownMul());
    e.state = 'phase';
    e.stateMs = 900;
    e.attack = null;
    e.armor = true;
    e.invulnMs = Math.max(e.invulnMs, 950);
    e.vx = 0;
    e.vy = 0;
    // Phase 2 resets the poise bar and briefly fortifies it; the transition itself cannot be broken.
    e.poise = e.poiseMax;
    e.poiseFortifyMs = ENEMY_POISE.curator?.fortifyMs ?? 3000;
    e.poiseRegenDelayMs = ENEMY_POISE.curator?.regenDelayMs ?? 2000;
    this.emit({ type: 'bossPhase', x: e.x, y: e.y });
    if (!boss.summonDone) {
      boss.summonDone = true;
      // Phase adds are announced on the side lanes and run in, like every other entry.
      const d1 = this.makeEnemy('dull', 170, 546, { side: 'left', warnMs: 420, entryOrder: 0, isAdd: true });
      d1.hp = d1.maxHp = Math.max(1, Math.round(d1.maxHp * 0.85));
      const d2 = this.makeEnemy('dull', 1090, 616, { side: 'right', warnMs: 760, entryOrder: 1, isAdd: true });
      d2.hp = d2.maxHp = Math.max(1, Math.round(d2.maxHp * 0.85));
    }
    this.tokenGrantCooldownMs = Math.max(this.tokenGrantCooldownMs, 500);
  }

  // ── utility pickups ──────────────────────────────────────────────────────

  private killsSinceDrop = 0;

  /** Spawn a utility pickup (public so tests and QA tools can stage one deterministically). */
  spawnPickup(kind: ItemKind, x?: number, y?: number, opts: { z?: number; vz?: number } = {}): Pickup {
    const p = this.player;
    const pk: Pickup = {
      id: this.nextEffectId++,
      kind,
      x: Math.max(ARENA_MIN_X + 16, Math.min(ARENA_MAX_X - 16, x ?? p.x + p.facing * 60)),
      y: Math.max(FLOOR_MIN_Y + 14, Math.min(FLOOR_MAX_Y - 12, y ?? p.y)),
      z: opts.z ?? 16,
      vz: opts.vz ?? 190,
      ageMs: 0,
      landed: false,
    };
    this.pickups.push(pk);
    this.emit({ type: 'pickupDrop', kind, x: pk.x, y: pk.y });
    return pk;
  }

  private pickDropKind(): ItemKind {
    const p = this.player;
    const weights: Array<[ItemKind, number]> = [
      ['ink_soda', 28 + (p.ink < 55 ? 18 : 0)],
      ['paint_carton', 24 + (p.hp < p.maxHp * 0.6 ? 22 : 0)],
      ['chroma_bomb', this.heldItem === 'chroma_bomb' ? 4 : 28],
      ['guard_badge', 18],
    ];
    const total = weights.reduce((a, [, w]) => a + w, 0);
    let roll = this.rng.next() * total;
    for (const [kind, w] of weights) {
      roll -= w;
      if (roll <= 0) return kind;
    }
    return 'ink_soda';
  }

  private maybeDropPickup(e: Fighter): void {
    this.killsSinceDrop += 1;
    const chance = e.isBoss ? 1 : e.elite ? 0.7 : 0.32;
    const forced = this.killsSinceDrop >= (e.elite ? 2 : 3);
    if (!forced && this.rng.next() > chance) return;
    this.killsSinceDrop = 0;
    const kind = e.isBoss ? 'paint_carton' : this.pickDropKind();
    this.spawnPickup(kind, e.x, e.y);
  }

  /** Returns why an item cannot be picked up right now, or null when it can. */
  private pickupBlockReason(kind: ItemKind): string | null {
    const p = this.player;
    if (kind === 'ink_soda' && p.ink >= MP_CAP - 0.5) return 'MP FULL';
    if (kind === 'paint_carton' && p.hp >= p.maxHp - 0.5) return 'HP FULL';
    if (kind === 'guard_badge' && p.shield > 0) return 'BADGE READY';
    if (kind === 'chroma_bomb' && this.heldItem === 'chroma_bomb') return 'SLOT FULL';
    return null;
  }

  /** The nearest landed pickup in reach, with usability, for prompts and manual pickup. */
  pickupPrompt(): { id: number; kind: ItemKind; usable: boolean; reason: string | null } | null {
    const p = this.player;
    if (p.dead || p.z > 20) return null;
    let best: Pickup | null = null;
    let bestDist = Infinity;
    for (const pk of this.pickups) {
      if (!pk.landed) continue;
      const dist = Math.hypot(p.x - pk.x, (p.y - pk.y) * 1.3);
      if (dist <= ITEM_DEFS[pk.kind].pickupRadius && dist < bestDist) {
        bestDist = dist;
        best = pk;
      }
    }
    if (!best) return null;
    const reason = this.pickupBlockReason(best.kind);
    return { id: best.id, kind: best.kind, usable: reason === null, reason };
  }

  /** Attack near a usable item: pick it up/use it instead of attacking. */
  private tryPickup(): boolean {
    const prompt = this.pickupPrompt();
    if (!prompt || !prompt.usable) return false;
    const pk = this.pickups.find((k) => k.id === prompt.id);
    if (!pk) return false;
    this.startPickup(pk);
    return true;
  }

  private startPickup(pk: Pickup): void {
    const p = this.player;
    this.buffered.attackMs = 0;
    p.state = 'pickup';
    p.stateMs = PICKUP_MS;
    p.attack = null;
    p.moving = false;
    p.vx = 0;
    p.vy = 0;
    p.z = 0;
    p.vz = 0;
    if (Math.abs(pk.x - p.x) > 3) p.facing = pk.x > p.x ? 1 : -1;
    this.pickups = this.pickups.filter((k) => k.id !== pk.id);
    this.emit({ type: 'pickupStart', x: pk.x, y: pk.y, kind: pk.kind });
    this.applyPickup(pk);
  }

  private applyPickup(pk: Pickup): void {
    const p = this.player;
    const def = ITEM_DEFS[pk.kind];
    let amount = 0;
    if (pk.kind === 'ink_soda') {
      amount = Math.min(35, MP_CAP - p.ink);
      p.ink = Math.min(MP_CAP, p.ink + 35);
    } else if (pk.kind === 'paint_carton') {
      amount = Math.min(30, p.maxHp - p.hp);
      p.hp = Math.min(p.maxHp, p.hp + 30);
    } else if (pk.kind === 'guard_badge') {
      p.shield = 1;
      p.shieldMs = 0;
      amount = 1;
    } else {
      this.heldItem = 'chroma_bomb';
      amount = 1;
    }
    this.emit({ type: 'pickup', kind: pk.kind, x: p.x, y: p.y - 40, amount, text: def.name });
  }

  /** Pickups only fall and settle. Nothing is collected on contact; Attack near an item picks it up. */
  private updatePickups(dt: number): void {
    if (this.pickups.length === 0) return;
    for (const pk of this.pickups) {
      pk.ageMs += dt;
      if (!pk.landed) {
        pk.vz -= 1200 * (dt / 1000);
        pk.z += pk.vz * (dt / 1000);
        if (pk.z <= 0) {
          pk.z = 0;
          pk.vz = 0;
          pk.landed = true;
        }
      }
    }
  }

  // ── projectiles / blasts / zones / statuses ──────────────────────────────

  private updatePlayerProjectiles(dt: number): void {
    const next: PlayerProjectile[] = [];
    for (const pr of this.projectiles) {
      pr.ageMs += dt;
      pr.x += pr.vx * (dt / 1000);
      pr.y += pr.vy * (dt / 1000);
      if (pr.ageMs >= pr.lifeMs || pr.x < -40 || pr.x > 1320 || pr.y < FLOOR_MIN_Y - 60 || pr.y > FLOOR_MAX_Y + 40) continue;
      for (const e of this.enemies) {
        // Piercing wave passes through downed / waking enemies without being consumed.
        if (pr.hit.has(e.id) || !this.hittable(e)) continue;
        if (Math.hypot(e.x - pr.x, (e.y - pr.y) * 1.15) <= e.radius * 0.9 + pr.radius) {
          pr.hit.add(e.id);
          const dealt = this.hitEnemy(e, pr.damage, {
            sourceKind: pr.kind === 'wave' ? 'wave' : 'bolt',
            hitstop: pr.kind === 'wave' ? 55 : 0, hitstun: pr.kind === 'wave' ? 320 : 120, kbX: pr.kind === 'wave' ? 220 : 70,
            dir: pr.vx >= 0 ? 1 : -1, noCombo: true, noInk: true, noStain: false,
          });
          if (pr.kind === 'wave' && dealt > 0) this.emit({ type: 'waveHit', x: e.x, y: e.y });
        }
      }
      next.push(pr);
    }
    this.projectiles = next;
  }

  private updateBlasts(dt: number): void {
    const p = this.player;
    const next: TimedBlast[] = [];
    for (const b of this.blasts) {
      b.elapsedMs += dt;
      if (b.elapsedMs >= b.delayMs && !b.exploded) {
        b.exploded = true;
        if (b.source === 'player') {
          const isBomb = b.kind === 'bomb';
          this.emit({ type: 'puddleBurst', x: b.x, y: b.y, radius: b.radius, kind: b.kind });
          const raw = b.damage * this.outMul();
          let bombHits = 0;
          for (const e of this.enemies) {
            if (!this.hittable(e)) continue;
            if (Math.hypot(e.x - b.x, (e.y - b.y) * 1.15) <= b.radius + e.radius * 0.5) {
              this.hitEnemy(e, raw, isBomb ? {
                sourceKind: 'bomb', hitstop: 80, hitstun: 430, kbX: 330, launch: true,
                dir: e.x >= b.x ? 1 : -1, noInk: true,
              } : {
                sourceKind: 'puddle', hitstop: 35, hitstun: 240, kbX: 180, launch: false,
                dir: e.x >= b.x ? 1 : -1, noCombo: true, noInk: true,
              });
              if (isBomb) bombHits++;
            }
          }
          if (bombHits > 0) this.hitstopMs = Math.max(this.hitstopMs, 90);
        } else {
          const cls = b.attackClass ?? 'normal';
          this.emit({ type: 'blast', x: b.x, y: b.y, radius: b.radius, kind: b.kind, attackClass: cls });
          if (Math.hypot(p.x - b.x, (p.y - b.y) * 1.15) <= b.radius + p.radius * 0.35) {
            if (cls !== 'normal' && p.z > JUMP_EVADE_Z) {
              // Jump evasion for special blasts (geyser/cross/color rain/gallery waves).
              this.emit({ type: 'evade', x: p.x, y: p.y, text: 'JUMP', attackClass: cls, kind: b.kind });
            } else {
              const dir: 1 | -1 = p.x >= b.x ? 1 : -1;
              const stagger = b.kind === 'colorRain' ? 10 : b.kind === 'gallery' ? 26 : b.kind === 'glob' ? 14 : b.kind === 'crescent' ? 18 : 24;
              this.hitPlayer(b.damage, null, {
                hitstop: 70, hitstun: 340, kbX: b.launch ? 320 : 240, launch: !!b.launch, dir, noThorns: true,
                stagger, attackClass: cls,
              });
            }
          }
        }
        continue;
      }
      next.push(b);
    }
    this.blasts = next;
  }

  private updateZones(dt: number): void {
    const next: PaintZone[] = [];
    for (const z of this.zones) {
      z.msLeft -= dt;
      z.tickMs -= dt;
      if (z.tickMs <= 0) {
        z.tickMs += z.intervalMs;
        const raw = z.damage * this.outMul();
        let any = false;
        for (const e of this.enemies) {
          if (e.dead || e.state === 'spawn') continue;
          if (Math.hypot(e.x - z.x, (e.y - z.y) * 1.15) <= z.radius + e.radius * 0.4) {
            any = true;
            this.hitEnemy(e, raw, {
              sourceKind: 'zone', hitstop: 0, hitstun: 0, kbX: 0, launch: false, dir: 1,
              noFlinch: true, noCombo: true, noInk: true,
            });
          }
        }
        if (any) this.emit({ type: 'zoneTick', x: z.x, y: z.y, radius: z.radius });
      }
      if (z.msLeft > 0) next.push(z);
    }
    this.zones = next;
  }

  private updateStatuses(dt: number): void {
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.stainStacks > 0) {
        e.stainMs -= dt;
        e.stainTickMs -= dt;
        if (e.stainTickMs <= 0) {
          e.stainTickMs += 500;
          const tickDmg = 2 * e.stainStacks;
          // Damage bypasses armor, no flinch.
          if (e.hp > 0 && e.state !== 'spawn' && e.invulnMs <= 0) {
            const dmg = Math.max(1, Math.round(tickDmg));
            e.hp -= dmg;
            e.flashMs = Math.max(e.flashMs, 60);
            this.stats.damageDealt += dmg;
            this.emit({ type: 'stainTick', x: e.x, y: e.y, amount: dmg });
            if (e.hp <= 0) this.killEnemy(e);
          }
        }
        if (e.stainMs <= 0) {
          e.stainStacks = 0;
        }
      }
      if (e.markedMs > 0 && e.markedMs <= 0) e.markedMs = 0;
    }
  }

  // ── physics / bounds ─────────────────────────────────────────────────────

  private canPush(f: Fighter): boolean {
    if (f.dead || f.state === 'spawn' || f.state === 'down' || f.state === 'getup' || f.z > 18) return false;
    if (f.side === 'player' && (f.state === 'roll' || f.state === 'divekick')) return false;
    return true;
  }

  private resolvePushboxes(): void {
    const p = this.player;
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i]!;
        if (!this.canPush(e)) continue;
        // enemy vs enemy
        for (let j = i + 1; j < this.enemies.length; j++) {
          const o = this.enemies[j]!;
          if (!this.canPush(o)) continue;
          const minDx = (e.radius + o.radius) * 0.82;
          const dx = o.x - e.x;
          const dy = (o.y - e.y) * 1.7;
          if (Math.abs(dx) < minDx && Math.abs(dy) < 38) {
            const push = (minDx - Math.abs(dx)) * 0.5 * (dx >= 0 ? 1 : -1);
            const wE = o.isBoss ? 0.1 : 1;
            const wO = e.isBoss ? 0.1 : 1;
            e.x -= push * wE;
            o.x += push * wO;
          }
        }
        // enemy vs player: Rin never pushes enemies by walking/running. Her own movement is
        // blocked before overlap; any residual overlap is resolved by nudging the enemy out.
        if (this.canPush(p)) {
          const minDx = (e.radius + p.radius) * 0.78;
          const dx = p.x - e.x;
          const dyAbs = Math.abs(p.y - e.y);
          if (Math.abs(dx) < minDx && dyAbs < 26) {
            const overlap = (minDx - Math.abs(dx)) * (e.isBoss ? 0.12 : 0.65);
            const dir = dx >= 0 ? 1 : -1;
            e.x -= dir * overlap;
          }
        }
      }
    }
  }

  private clampAll(): void {
    const clampF = (f: Fighter): void => {
      f.x = Math.max(ARENA_MIN_X, Math.min(ARENA_MAX_X, f.x));
      f.y = Math.max(FLOOR_MIN_Y, Math.min(FLOOR_MAX_Y, f.y));
      if (f.z < 0) f.z = 0;
    };
    clampF(this.player);
    for (const e of this.enemies) {
      // Staged/entering enemies live outside the arena until their run-in finishes.
      if (e.state === 'spawn' || e.dead) continue;
      // Boss gets a wider margin from edges
      e.x = Math.max(ARENA_MIN_X + (e.isBoss ? 60 : 0), Math.min(ARENA_MAX_X - (e.isBoss ? 60 : 0), e.x));
      e.y = Math.max(FLOOR_MIN_Y, Math.min(FLOOR_MAX_Y, e.y));
      if (e.z < 0) e.z = 0;
    }
  }

  // ── waves / outcome ──────────────────────────────────────────────────────

  private updateWaveFlow(dt: number): void {
    if (this.phase !== 'fighting') return;
    const anyAlive = this.enemies.some((e) => !e.dead);
    if (anyAlive) return;
    const isBossRoom = this.nodeType === 'boss' || this.waves.some((w) => w.includes('curator'));
    if (isBossRoom) return; // boss death handles victory directly

    if (this.waveIndex < this.waves.length - 1) {
      if (!this.waveQueued) {
        this.waveQueued = true;
        this.waveDelayMs = 850;
        this.emit({ type: 'waveClear', amount: this.waveIndex + 1 });
      } else {
        this.waveDelayMs -= dt;
        if (this.waveDelayMs <= 0) {
          this.waveQueued = false;
          this.waveIndex += 1;
          this.waveDelayMs = -1;
          for (const dead of this.enemies) {
            if (dead.dead) dead.deathMs = Math.max(dead.deathMs, 0);
          }
          this.enemies = this.enemies.filter((e) => !e.dead || e.deathMs < 900);
          this.spawnWave(this.waveIndex);
        }
      }
    } else {
      const bonus = this.nodeType === 'elite' ? 14 : this.nodeType === 'warden' ? 18 : 8;
      this.onVictory(bonus);
    }
  }

  /** Snapshot of the current run result (only meaningful when readyToFinish or phase != fighting). */
  getOutcome(): CombatSummary {
    const chromaMul = Math.max(0.5, 1 - 0.05 * this.loadout.ascension);
    return {
      victory: this.phase === 'victory',
      hp: Math.max(0, Math.round(this.player.hp)),
      ink: Math.max(0, Math.min(BASE_INK_CAP, Math.round(this.player.ink))),
      chromaEarned: Math.round(this.rawChroma * chromaMul),
      kills: this.stats.kills,
      elitesKilled: this.stats.elitesKilled,
      maxCombo: this.maxComboReached,
      damageDealt: Math.round(this.stats.damageDealt),
      damageTaken: Math.round(this.stats.damageTaken),
      timeMs: Math.round(this.timeMs),
      secondWindUsed: this.secondWindUsed,
    };
  }

  debugSnapshot(): CombatDebugSnapshot {
    return {
      phase: this.phase,
      timeMs: Math.round(this.timeMs),
      hitstopMs: Math.round(this.hitstopMs),
      finishTimerMs: Math.round(this.finishTimerMs),
      readyToFinish: this.readyToFinish,
      exitOpen: this.exitOpen,
      exitOpenMs: Math.round(this.exitOpenMs),
      exitReached: this.exitReached,
      depth: this.endlessDepth,
      affixes: this.affixes.map((a) => ({ id: a.id, rank: a.rank })),
      ascendantEncounter: this.ascendantEncounter,
      ember: this.ember,
      emberCap: this.emberCap(),
      cinderPact: this.cinderPact,
      cinderPactUsed: this.cinderPactUsed,
      player: {
        x: Math.round(this.player.x), y: Math.round(this.player.y), z: Math.round(this.player.z),
        hp: Math.round(this.player.hp), maxHp: this.player.maxHp, ink: Math.round(this.player.ink),
        state: this.player.state, facing: this.player.facing, invulnMs: Math.round(this.player.invulnMs),
        comboCount: this.comboCount, comboTimerMs: Math.round(this.comboTimerMs), shield: Math.round(this.player.shield),
        dashCharges: 1, maxDashCharges: 1,
        attack: this.player.attack?.id ?? null, attackT: Math.round(this.player.attack?.t ?? 0),
        airJumpsLeft: this.player.airJumpsLeft, doubleJumped: this.player.doubleJumped,
        rollCooldownMs: Math.round(this.player.rollCooldownMs), heldItem: this.heldItem,
        attackPhase: this.attackPhaseOf(this.player),
        guardStagger: Math.round(this.guardStagger), guardFreshMs: Math.round(this.guardFreshMs),
        parryCritMs: Math.round(this.parryCritMs), guardLockMs: Math.round(this.guardLockMs),
        mpRegenPerS: Number(this.mpRegenRate().toFixed(2)),
        rollIFramesMs: Math.round(this.player.rollIFramesMs),
        dead: this.player.dead, deathMs: Math.round(this.player.deathMs),
        deathDurationMs: this.player.deathDurationMs,
      },
      warnings: this.enemies
        .filter((e) => !e.dead && e.state === 'spawn' && e.entry && e.entry.warnMs > 0)
        .map((e) => ({
          id: e.id, kind: e.kind as EnemyKind, side: e.entry!.side, laneY: Math.round(e.entry!.targetY),
          remainingMs: Math.ceil(e.entry!.warnMs), totalMs: Math.round(e.entry!.warnTotalMs),
        })),
      enemies: this.enemies.map((e) => ({
        id: e.id, kind: e.kind as EnemyKind, x: Math.round(e.x), y: Math.round(e.y), z: Math.round(e.z),
        hp: Math.round(e.hp), maxHp: e.maxHp, state: e.state, facing: e.facing,
        attack: e.attack?.id ?? null, attackT: Math.round(e.attack?.t ?? 0),
        attackClass: e.attack ? (e.attack.attackClass ?? e.attack.def.attackClass ?? 'normal') : null,
        token: e.ai.token,
        dead: e.dead, armor: e.armor, markedMs: Math.round(e.markedMs), stainStacks: e.stainStacks,
        elite: e.elite, isBoss: e.isBoss, invulnMs: Math.round(e.invulnMs),
        warden: e.warden, ascendant: e.ascendant,
        poise: Math.round(e.poise * 10) / 10, poiseMax: e.poiseMax,
        poiseFortifyMs: Math.round(e.poiseFortifyMs),
        deathMs: Math.round(e.deathMs), deathDurationMs: e.deathDurationMs, deathDir: e.deathDir,
        entrySide: e.entry?.side ?? null, entryWarnMs: Math.round(e.entry?.warnMs ?? 0),
        entryWarnTotalMs: Math.round(e.entry?.warnTotalMs ?? 0),
        entryEntering: !!e.entry?.entering, entryLaneY: Math.round(e.entry?.targetY ?? e.y),
      })),
      heldItem: this.heldItem,
      pickupPrompt: this.pickupPrompt(),
      pickups: this.pickups.map((pk) => ({ id: pk.id, kind: pk.kind, x: Math.round(pk.x), y: Math.round(pk.y), z: Math.round(pk.z), landed: pk.landed })),
      waveIndex: this.waveIndex,
      waveCount: this.waves.length,
      aliveEnemies: this.enemies.filter((e) => !e.dead).length,
      blasts: this.blasts.length,
      projectiles: this.projectiles.length,
      zones: this.zones.length,
      rawChroma: this.rawChroma,
      blastInfo: this.blasts.map((b) => ({
        x: Math.round(b.x), y: Math.round(b.y), radius: b.radius, remainingMs: Math.round(b.delayMs - b.elapsedMs),
        source: b.source, kind: b.kind, attackClass: b.attackClass, fromX: b.fromX, fromY: b.fromY, travelMs: b.travelMs,
      })),
      zoneInfo: this.zones.map((z) => ({ x: Math.round(z.x), y: Math.round(z.y), radius: z.radius, msLeft: Math.round(z.msLeft) })),
      playerProjectiles: this.projectiles.length,
    };
  }

  private attackPhaseOf(f: Fighter): string | null {
    const a = f.attack;
    if (!a) return null;
    if (a.t < a.def.startup) return 'startup';
    if (a.t < a.def.startup + a.def.active) return 'active';
    return 'recover';
  }
}

/** Minimal input shape accepted by the sim (matches InputFrame). */
export interface InputFrameLike {
  moveX: number;
  moveY: number;
  attack: boolean;
  jump: boolean;
  defend: boolean;
}

export function emptyFrame(): InputFrameLike {
  return { moveX: 0, moveY: 0, attack: false, jump: false, defend: false };
}

export const COMBAT_MOVES = MOVES;
