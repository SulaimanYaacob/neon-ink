/**
 * NEON INK combat simulation.
 * Pure deterministic TypeScript — no Phaser, DOM, or wall-clock dependencies.
 * Fixed 60 Hz steps; renderer reads public state and consumes events.
 */
import type { StyleId, TagId } from './data';
import {
  ARENA_MAX_X, ARENA_MIN_X, BASE_INK_CAP, FLOOR_MAX_Y, FLOOR_MIN_Y,
} from './data';
import type { DistrictId, EnemyType, NodeType } from './map';
import { Rng } from './rng';
import type { CombatSummary } from './run';

export const STEP_MS = 1000 / 60;

export type EnemyKind = 'dull' | 'rusher' | 'spitter' | 'gilded' | 'neon_rusher' | 'curator';
export type EntityKind = 'rin' | EnemyKind;
export type FighterState =
  | 'idle' | 'move' | 'attack' | 'dash' | 'jump' | 'divekick' | 'landing'
  | 'hurt' | 'launched' | 'down' | 'getup' | 'phase' | 'dead' | 'spawn';
export type SimPhase = 'fighting' | 'victory' | 'defeat';
export type DamageSource =
  | 'jab' | 'cross' | 'finisher' | 'divekick' | 'burst' | 'wave' | 'bolt'
  | 'shock' | 'puddle' | 'zone' | 'stain' | 'thorns';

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
}

export interface CombatLoadout {
  style: StyleId;
  tags: Record<TagId, number>;
  ascension: number;
  hp: number;
  maxHp: number;
  ink: number;
  secondWindUsed: boolean;
}

export interface CombatInit {
  loadout: CombatLoadout;
  waves: EnemyType[][];
  district: DistrictId;
  nodeType: NodeType;
  seed: string | number;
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
  special?: 'bossSlam' | 'bossRain' | 'spitter' | 'burst';
  label?: string;
}

const MOVES: Record<string, MoveDef> = {
  jab: { id: 'jab', startup: 80, active: 90, recovery: 160, offset: 64, width: 86, depth: 62, advance: 10, hitstop: 55, hitstun: 260, kbX: 120, dmgMul: 1 },
  cross: { id: 'cross', startup: 100, active: 100, recovery: 180, offset: 68, width: 94, depth: 66, advance: 14, hitstop: 70, hitstun: 300, kbX: 160, dmgMul: 1 },
  finisher: { id: 'finisher', startup: 160, active: 140, recovery: 320, offset: 74, width: 120, depth: 76, advance: 20, hitstop: 110, hitstun: 430, kbX: 340, dmgMul: 1, launch: true },
  divekick: { id: 'divekick', startup: 30, active: 420, recovery: 120, offset: 24, width: 86, depth: 66, hitstop: 90, hitstun: 350, kbX: 180, dmgMul: 1, launch: true },
  burst: { id: 'burst', startup: 140, active: 160, recovery: 300, offset: 0, width: 0, depth: 0, hitstop: 120, hitstun: 430, kbX: 330, dmgMul: 1, launch: true, special: 'burst' },

  dull_swing: { id: 'dull_swing', startup: 440, active: 100, recovery: 520, offset: 64, width: 88, depth: 60, hitstop: 60, hitstun: 360, kbX: 230, dmgMul: 1 },
  rusher_dash: { id: 'rusher_dash', startup: 360, active: 170, recovery: 520, offset: 30, width: 68, depth: 60, moveSpeed: 640, hitstop: 75, hitstun: 380, kbX: 270, dmgMul: 1 },
  spitter_throw: { id: 'spitter_throw', startup: 600, active: 140, recovery: 700, offset: 0, width: 0, depth: 0, hitstop: 0, hitstun: 0, kbX: 0, dmgMul: 1, special: 'spitter' },
  gilded_slam: { id: 'gilded_slam', startup: 620, active: 130, recovery: 760, offset: 70, width: 112, depth: 78, hitstop: 85, hitstun: 420, kbX: 340, dmgMul: 1, launch: true, armor: true },
  neon_dash: { id: 'neon_dash', startup: 270, active: 180, recovery: 460, offset: 32, width: 74, depth: 60, moveSpeed: 780, hitstop: 85, hitstun: 390, kbX: 310, dmgMul: 1 },

  boss_slam: { id: 'boss_slam', startup: 760, active: 140, recovery: 1000, offset: 150, width: 330, depth: 420, hitstop: 110, hitstun: 460, kbX: 390, dmgMul: 1.07, launch: true, armor: true, special: 'bossSlam', label: 'Ground Slam' },
  boss_sweep: { id: 'boss_sweep', startup: 520, active: 200, recovery: 680, offset: 112, width: 172, depth: 98, hitstop: 95, hitstun: 380, kbX: 310, dmgMul: 0.93, armor: true, label: 'Brush Sweep' },
  boss_charge: { id: 'boss_charge', startup: 650, active: 430, recovery: 900, offset: 34, width: 100, depth: 88, moveSpeed: 860, hitstop: 100, hitstun: 440, kbX: 430, dmgMul: 1.2, launch: true, armor: true, label: 'Paint Charge' },
  boss_rain: { id: 'boss_rain', startup: 650, active: 160, recovery: 800, offset: 0, width: 0, depth: 0, hitstop: 0, hitstun: 0, kbX: 0, dmgMul: 0.8, armor: true, special: 'bossRain', label: 'Paint Rain' },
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
}

export interface FighterAI {
  token: boolean;
  cooldownMs: number;
  attackId: string | null;
  orbitDir: 1 | -1;
  orbitPhase: number;
  spawnMs: number;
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
  dead: boolean;
  deathMs: number;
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
  kind: 'puddle' | 'glob' | 'rain';
  fromX?: number;
  fromY?: number;
  travelMs?: number;
  exploded: boolean;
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
  dashMs: number;
  jumpMs: number;
}

export interface CombatDebugSnapshot {
  phase: SimPhase;
  timeMs: number;
  hitstopMs: number;
  finishTimerMs: number;
  readyToFinish: boolean;
  player: {
    x: number; y: number; z: number; hp: number; maxHp: number; ink: number; state: FighterState;
    facing: number; invulnMs: number; comboCount: number; comboTimerMs: number;
    shield: number; dashCharges: number; maxDashCharges: number; attack: string | null; attackT: number;
  };
  enemies: Array<{
    id: number; kind: EnemyKind; x: number; y: number; z: number; hp: number; maxHp: number; state: FighterState;
    facing: number; attack: string | null; attackT: number; token: boolean; dead: boolean; armor: boolean;
    markedMs: number; stainStacks: number; elite: boolean; isBoss: boolean;
  }>;
  waveIndex: number;
  waveCount: number;
  aliveEnemies: number;
  blasts: number;
  projectiles: number;
  zones: number;
  rawChroma: number;
  blastInfo: Array<{ x: number; y: number; radius: number; remainingMs: number; source: 'player' | 'enemy'; kind: string; fromX?: number; fromY?: number; travelMs?: number }>;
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

  waves: EnemyType[][];
  waveIndex = 0;
  waveDelayMs = -1;
  private waveQueued = false;
  private rawChroma = 0;
  private events: SimEvent[] = [];
  private nextId = 1;
  private nextEffectId = 1;
  private accumulator = 0;

  // player mechanics
  buffered: PlayerBuffers = { attackMs: 0, dashMs: 0, jumpMs: 0 };
  dashCharges = 1;
  maxDashCharges = 1;
  dashRechargeMs = 0;
  dashRechargeDuration = 500;
  comboCount = 0;
  comboTimerMs = 0;
  maxComboReached = 0;
  airAttackUsed = false;
  dashHitSet = new Set<number>();
  secondWindUsed = false;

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

    this.maxDashCharges = 1 + (this.t('double_step') > 0 ? 1 : 0);
    this.dashCharges = this.maxDashCharges;
    this.dashRechargeDuration = this.dashCooldownMs();

    this.player = this.makePlayer();
    this.player.ink = Math.max(0, Math.min(BASE_INK_CAP, this.loadout.ink + this.roomStartInk()));
    this.spawnWave(0);
  }

  // ── data helpers ─────────────────────────────────────────────────────────

  private t(id: TagId): number {
    return this.loadout.tags[id] ?? 0;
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
      flashMs: 0, invulnMs: 0, dead: false, deathMs: 0,
      stainStacks: 0, stainMs: 0, stainTickMs: 0, stainMax: 0, markedMs: 0,
      armor: false, shield: 0, shieldMs: 0, chromaValue: 0, elite: false, isBoss: false,
      ai: { token: false, cooldownMs: 0, attackId: null, orbitDir: 1, orbitPhase: 0, spawnMs: 0 },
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
    return this.styleIs('ink') ? 0.9 : 1;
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

  getBurstDamage(): number {
    return 20 * (this.styleIs('ink') ? 1.1 : 1) * this.outMul();
  }

  burstRadius(): number {
    return 150 * (this.styleIs('ink') ? 1.15 : 1) * (1 + 0.2 * this.t('big_burst'));
  }

  private inkGainMul(): number {
    return (1 + 0.2 * this.t('quick_dry')) * (1 + 0.15 * this.t('overflow'));
  }

  private roomStartInk(): number {
    return (this.styleIs('ink') ? 25 : 0) + 20 * this.t('overflow');
  }

  private moveSpeed(): number {
    return 240 * (this.styleIs('flow') ? 1.1 : 1);
  }

  dashCooldownMs(): number {
    const stackMul = Math.max(0.4, 1 - 0.2 * this.t('slick_steps'));
    return Math.round(500 * (this.styleIs('flow') ? 0.75 : 1) * stackMul);
  }

  private dashIFrames(): number {
    return 120 + 40 * this.t('ghost_step');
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
    return this.phase !== 'fighting' && this.finishTimerMs <= 0;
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
        : { moveX: input.moveX, moveY: input.moveY, attack: false, jump: false, dash: false, special: false };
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

    // Buffer input edges even during hitstop so combos stay responsive.
    if (this.phase === 'fighting') {
      if (input.attack) this.buffered.attackMs = 200;
      if (input.dash) this.buffered.dashMs = 160;
      if (input.jump) this.buffered.jumpMs = 140;
    }

    if (this.phase !== 'fighting') {
      this.timeMs += dt;
      if (this.finishTimerMs > 0) this.finishTimerMs = Math.max(0, this.finishTimerMs - dt);
      for (const e of this.enemies) {
        if (e.dead) e.deathMs += dt;
      }
      if (this.player.dead) this.player.deathMs += dt;
      return;
    }

    if (this.hitstopMs > 0) {
      this.hitstopMs = Math.max(0, this.hitstopMs - dt);
      this.decayBuffers(dt);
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
    this.resolvePushboxes();
    this.clampAll();
    this.updateWaveFlow(dt);
  }

  private decayBuffers(dt: number): void {
    this.buffered.attackMs = Math.max(0, this.buffered.attackMs - dt);
    this.buffered.dashMs = Math.max(0, this.buffered.dashMs - dt);
    this.buffered.jumpMs = Math.max(0, this.buffered.jumpMs - dt);
  }

  private tickGlobalTimers(dt: number): void {
    this.decayBuffers(dt);
    if (this.tokenGrantCooldownMs > 0) this.tokenGrantCooldownMs = Math.max(0, this.tokenGrantCooldownMs - dt);
    if (this.comboTimerMs > 0) {
      this.comboTimerMs -= dt;
      if (this.comboTimerMs <= 0) {
        this.comboTimerMs = 0;
        this.comboCount = 0;
      }
    }
    // dash recharge
    if (this.dashCharges < this.maxDashCharges) {
      if (this.dashRechargeMs <= 0) this.dashRechargeMs = this.dashRechargeDuration;
      this.dashRechargeMs -= dt;
      if (this.dashRechargeMs <= 0) {
        this.dashCharges += 1;
        this.dashRechargeMs = this.dashCharges < this.maxDashCharges ? this.dashRechargeDuration : 0;
      }
    }
    // common entity timers
    for (const f of [this.player, ...this.enemies]) {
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
      if (f.side === 'enemy' && f.ai.boss && f.ai.boss.attackCooldownMs > 0 && (f.state === 'idle' || f.state === 'move')) {
        f.ai.boss.attackCooldownMs = Math.max(0, f.ai.boss.attackCooldownMs - dt);
      }
    }
    // dead cleanup
    for (const e of this.enemies) {
      if (e.dead) e.deathMs += dt;
    }
    this.enemies = this.enemies.filter((e) => !e.dead || e.deathMs < 1800 || e.isBoss);
  }

  // ── player ───────────────────────────────────────────────────────────────

  private updatePlayer(dt: number, input: InputFrameLike): void {
    const p = this.player;
    if (p.dead) return;

    // Facing / auto-target helper
    const autoFace = (): void => {
      let best: Fighter | null = null;
      let bestDist = 290;
      for (const e of this.enemies) {
        if (e.dead || e.state === 'spawn') continue;
        const d = Math.hypot(e.x - p.x, (e.y - p.y) * 1.5);
        if (d < bestDist) {
          bestDist = d;
          best = e;
        }
      }
      if (best) p.facing = best.x >= p.x ? 1 : -1;
    };

    switch (p.state) {
      case 'idle':
      case 'move': {
        p.armor = false;
        // movement
        const speed = this.moveSpeed();
        const mx = input.moveX;
        const my = input.moveY;
        const mag = Math.hypot(mx, my);
        if (mag > 0.08) {
          p.x += mx * speed * (dt / 1000);
          p.y += my * speed * 0.72 * (dt / 1000);
          if (Math.abs(mx) > 0.25) p.facing = mx > 0 ? 1 : -1;
          p.moving = true;
          p.state = 'move';
        } else {
          p.moving = false;
          p.state = 'idle';
          autoFace();
        }
        p.vx = 0;
        p.vy = 0;

        // Actions: special > dash > jump > attack
        if (input.special && p.ink >= BASE_INK_CAP) {
          this.startBurst();
          return;
        }
        if ((this.buffered.dashMs > 0 || input.dash) && this.dashCharges > 0) {
          this.buffered.dashMs = 0;
          this.startDash(input);
          return;
        }
        if (this.buffered.jumpMs > 0 || input.jump) {
          this.buffered.jumpMs = 0;
          this.startJump(input);
          return;
        }
        if (this.buffered.attackMs > 0) {
          this.buffered.attackMs = 0;
          if (Math.abs(input.moveX) > 0.3) p.facing = input.moveX > 0 ? 1 : -1;
          else autoFace();
          this.startPlayerAttack('jab', 0, input);
        }
        break;
      }

      case 'dash': {
        p.moving = true;
        p.attack = null;
        p.x += p.vx * (dt / 1000);
        p.y += p.vy * (dt / 1000);
        if (this.t('phantom_mark') > 0) {
          for (const e of this.enemies) {
            if (e.dead || e.state === 'spawn') continue;
            if (this.dashHitSet.has(e.id)) continue;
            if (Math.abs(e.x - p.x) < e.radius + 24 && Math.abs(e.y - p.y) < 34) {
              this.dashHitSet.add(e.id);
              e.markedMs = 3000;
              this.emit({ type: 'mark', x: e.x, y: e.y });
            }
          }
        }
        p.stateMs += dt;
        if (p.stateMs >= 180) {
          p.state = 'idle';
          p.stateMs = 0;
          p.vx = 0;
          p.vy = 0;
          p.moving = false;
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
          p.state = 'idle';
          p.moving = false;
          this.emit({ type: 'land', x: p.x, y: p.y });
          return;
        }
        if (this.buffered.attackMs > 0 && !this.airAttackUsed && p.z > 12) {
          this.buffered.attackMs = 0;
          this.startDiveKick();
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
          p.stateMs = 250;
          p.invulnMs = Math.max(p.invulnMs, 650);
          p.vx = 0;
        }
        break;
      }

      case 'getup': {
        p.stateMs -= dt;
        if (p.stateMs <= 0) {
          p.state = 'idle';
          p.stateMs = 0;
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

  private startBurst(): void {
    const p = this.player;
    p.ink = Math.max(0, p.ink - BASE_INK_CAP);
    p.state = 'attack';
    p.stateMs = 0;
    p.moving = false;
    p.vx = 0;
    p.vy = 0;
    p.invulnMs = Math.max(p.invulnMs, 360);
    const def = MOVES.burst!;
    p.attack = { id: 'burst', def, t: 0, hit: new Set(), effectDone: false, advanced: false, connected: false };
    this.buffered.attackMs = 0;
    this.emit({ type: 'burstStart', x: p.x, y: p.y });
  }

  private startDash(input: InputFrameLike): void {
    const p = this.player;
    const dirX = Math.abs(input.moveX) > 0.25 ? (input.moveX > 0 ? 1 : -1) : p.facing;
    p.facing = dirX as 1 | -1;
    p.state = 'dash';
    p.stateMs = 0;
    p.attack = null;
    p.moving = true;
    p.vx = dirX * 720;
    p.vy = 0;
    p.invulnMs = Math.max(p.invulnMs, this.dashIFrames());
    this.dashCharges -= 1;
    if (this.dashRechargeMs <= 0 && this.dashCharges < this.maxDashCharges) {
      this.dashRechargeMs = this.dashRechargeDuration;
    }
    this.dashHitSet.clear();
    this.emit({ type: 'dash', x: p.x, y: p.y, dir: dirX });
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

  private startJump(input: InputFrameLike): void {
    const p = this.player;
    const speed = this.moveSpeed();
    p.state = 'jump';
    p.stateMs = 0;
    p.attack = null;
    p.moving = true;
    p.z = 1;
    p.vz = 520;
    p.vx = input.moveX * speed * 0.88;
    p.vy = input.moveY * speed * 0.56;
    if (Math.abs(input.moveX) > 0.25) p.facing = input.moveX > 0 ? 1 : -1;
    this.airAttackUsed = false;
    this.emit({ type: 'jump', x: p.x, y: p.y });
  }

  private startDiveKick(): void {
    const p = this.player;
    p.state = 'divekick';
    p.stateMs = 0;
    p.attack = { id: 'divekick', def: MOVES.divekick!, t: 0, hit: new Set(), effectDone: false, advanced: false, connected: false };
    this.airAttackUsed = true;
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
      this.emit({ type: 'land', x: p.x, y: p.y, heavy: true });
    } else if (a.t >= 700) {
      // safety: end dive if still airborne
      p.z = 0;
      p.attack = null;
      p.state = 'landing';
      p.stateMs = 120;
    }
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

    if (a.id === 'burst') {
      // Burst: execute once at end of startup, then recover.
      if (a.t >= activeStart && !a.effectDone) {
        a.effectDone = true;
        this.executeBurst(a);
      }
      if (a.t >= total) {
        p.state = 'idle';
        p.stateMs = 0;
        p.attack = null;
        p.moving = false;
      }
      return;
    }

    // Melee moves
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
        if (e.dead || e.state === 'spawn' || a.hit.has(e.id)) continue;
        if (this.hitboxHitsEnemy(p, def, e)) {
          a.hit.add(e.id);
          a.connected = true;
          const damage = a.id === 'jab' ? this.getJabDamage() : a.id === 'cross' ? this.getCrossDamage() : this.getFinisherDamage();
          this.hitEnemy(e, damage, {
            sourceKind: a.id as DamageSource, hitstop: def.hitstop, hitstun: def.hitstun, kbX: def.kbX,
            launch: !!def.launch, dir: p.facing,
          });
          // Finisher can hit multiple enemies with reduced falloff on extras; keep full for satisfying clears.
        }
      }
    }

    // Chain to next combo step during recovery
    const stepIndex = MOVE_ORDER.indexOf(a.id as (typeof MOVE_ORDER)[number]);
    const canChain = stepIndex >= 0 && stepIndex < 2 && a.t >= activeEnd + 35 && a.t < activeEnd + def.recovery;
    if (canChain && this.buffered.attackMs > 0) {
      this.buffered.attackMs = 0;
      const nextMove = MOVE_ORDER[stepIndex + 1]!;
      const vx = p.vx;
      const vy = p.vy;
      this.startPlayerAttack(nextMove, stepIndex + 1, { moveX: 0, moveY: 0, attack: false, jump: false, dash: false, special: false });
      p.vx = vx;
      p.vy = vy;
      return;
    }

    if (a.t >= total) {
      p.state = 'idle';
      p.stateMs = 0;
      p.attack = null;
      p.moving = false;
    }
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
      f.stateMs = f.side === 'player' ? 500 : 430;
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
    dir?: 1 | -1;
    noFlinch?: boolean;
    noCombo?: boolean;
    noInk?: boolean;
    noStain?: boolean;
  }): number {
    if (target.dead || target.state === 'spawn' || target.invulnMs > 0) return 0;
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

    const direct = src === 'jab' || src === 'cross' || src === 'finisher' || src === 'divekick';
    const comboOk = !opts.noCombo && playerSource && src !== 'stain' && src !== 'zone' && src !== 'puddle';
    if (comboOk) this.addCombo();

    if (direct && !opts.noInk) {
      const gain = (10 + (src === 'finisher' ? 15 : 0)) * this.inkGainMul();
      this.addInk(gain);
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
      this.killEnemy(target);
      return finalDmg;
    }

    if (target.isBoss) {
      const bossAi = target.ai.boss;
      if (bossAi && bossAi.phase === 1 && !bossAi.phase2Triggered && target.hp <= target.maxHp * 0.5) {
        this.triggerBossPhase(target);
      }
    }

    if (target.armor || opts.noFlinch) {
      return finalDmg;
    }

    // Flinch / launch
    const kb = opts.kbX ?? 140;
    const dir = opts.dir ?? (target.x >= this.player.x ? 1 : -1);
    const stunned = opts.launch ? 'launched' : 'hurt';
    const hitstun = opts.hitstun ?? 300;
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
      target.vz = 440;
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
  }): boolean {
    const p = this.player;
    if (this.phase !== 'fighting' || p.dead) return false;
    if (p.invulnMs > 0) return false;
    if (p.state === 'down' || p.state === 'getup') return false;

    let dmg = rawDamage;
    if (p.shield > 0) {
      const absorbed = Math.min(p.shield, dmg);
      p.shield -= absorbed;
      dmg -= absorbed;
      p.flashMs = 80;
      this.emit({ type: 'shieldAbsorb', x: p.x, y: p.y, amount: absorbed });
      if (p.shield <= 0) {
        p.shield = 0;
        p.shieldMs = 0;
        this.emit({ type: 'shieldBreak', x: p.x, y: p.y });
      }
      if (dmg <= 0.001) return true;
    }

    const tough = this.t('tough_hide');
    if (tough > 0) dmg *= Math.max(0.5, 1 - 0.1 * tough);
    dmg = Math.max(1, Math.round(dmg));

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
      if (opts.hitstop) this.hitstopMs = Math.max(this.hitstopMs, opts.hitstop);
      this.emit({ type: 'secondWind', x: p.x, y: p.y });
      return true;
    }

    if (opts.hitstop && opts.hitstop > 0) this.hitstopMs = Math.max(this.hitstopMs, opts.hitstop);
    this.emit({ type: 'playerHit', x: p.x, y: p.y, amount: dmg, heavy: !!opts.launch, dir: opts.dir ?? 1 });

    if (p.hp <= 0) {
      this.killPlayer();
      return true;
    }

    const dir = opts.dir ?? (attacker ? (p.x >= attacker.x ? 1 : -1) : 1);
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

  private killPlayer(): void {
    const p = this.player;
    p.hp = 0;
    p.dead = true;
    p.deathMs = 0;
    p.state = 'dead';
    p.attack = null;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    this.phase = 'defeat';
    this.finishTimerMs = 1000;
    this.emit({ type: 'playerDown', x: p.x, y: p.y });
  }

  private killEnemy(e: Fighter): void {
    if (e.dead) return;
    e.dead = true;
    e.hp = 0;
    e.state = 'dead';
    e.deathMs = 0;
    e.attack = null;
    e.armor = false;
    e.ai.token = false;
    e.vx = 0;
    e.vy = 0;

    this.stats.kills += 1;
    if (e.elite) this.stats.elitesKilled += 1;
    this.rawChroma += e.chromaValue;
    this.emit({ type: 'ko', x: e.x, y: e.y, kind: e.kind, elite: e.elite, chroma: e.chromaValue, heavy: e.isBoss });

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
    this.finishTimerMs = 1100;
    this.addCombatVictory(bonusChroma);
    this.emit({ type: 'roomClear', x: 640, y: 360 });
  }

  // ── enemies ──────────────────────────────────────────────────────────────

  private districtHpMul(d: DistrictId): number {
    return d === 1 ? 1 : d === 2 ? 1.18 : 1.36;
  }

  private districtDmgMul(d: DistrictId): number {
    return d === 1 ? 1 : d === 2 ? 1.12 : 1.24;
  }

  private makeEnemy(kind: EnemyKind, x: number, y: number, opts: { spawnMs?: number; isAdd?: boolean } = {}): Fighter {
    const base = ENEMY_BASE[kind];
    const asc = this.loadout.ascension;
    const hpMul = 1 + 0.12 * asc;
    const dmgMul = 1 + 0.08 * asc;
    const hp = Math.max(1, Math.round(base.hp * this.districtHpMul(this.encounterDistrict) * hpMul));
    const dmg = base.dmg * this.districtDmgMul(this.encounterDistrict) * dmgMul;
    const isBoss = kind === 'curator';
    const ai: FighterAI = {
      token: false, cooldownMs: kind === 'rusher' || kind === 'neon_rusher' ? 350 : 250,
      attackId: null, orbitDir: this.rng.chance(0.5) ? 1 : -1,
      orbitPhase: this.rng.next() * Math.PI * 2,
      spawnMs: opts.spawnMs ?? 420,
    };
    if (isBoss) {
      ai.orbitDir = 1;
      ai.orbitPhase = 0;
      ai.spawnMs = opts.spawnMs ?? 850;
      const p1 = ['boss_slam', 'boss_sweep', 'boss_charge', 'boss_sweep'];
      ai.boss = {
        phase: 1,
        pattern: p1,
        patternIndex: this.rng.int(0, 0),
        attackCooldownMs: 450,
        phase2Triggered: false,
        summonDone: false,
      };
    }
    const f: Fighter = {
      id: this.nextId++, kind, side: 'enemy', x, y, z: 0, vx: 0, vy: 0, vz: 0,
      facing: x > 640 ? -1 : 1, radius: base.radius, scale: base.scale,
      hp, maxHp: hp, ink: 0, damage: dmg,
      state: 'spawn', stateMs: 0, attack: null, moving: false,
      flashMs: 0, invulnMs: 0, dead: false, deathMs: 0,
      stainStacks: 0, stainMs: 0, stainTickMs: 0, stainMax: 0, markedMs: 0,
      armor: isBoss, shield: 0, shieldMs: 0, chromaValue: base.chroma,
      elite: !!base.elite, isBoss, ai,
    };
    this.enemies.push(f);
    return f;
  }

  private spawnWave(index: number): void {
    const wave = this.waves[index];
    if (!wave) return;
    this.emit({ type: 'waveStart', amount: index + 1 });
    let side = 1;
    let k = 0;
    for (const kind of wave) {
      if (kind === 'curator') {
        this.makeEnemy('curator', 965, 575, { spawnMs: 850 });
        continue;
      }
      const x = side > 0 ? 1160 - k * 55 : 120 + k * 55;
      const y = 540 + ((k * 47 + index * 23) % 82);
      this.makeEnemy(kind, Math.min(ARENA_MAX_X - 30, Math.max(ARENA_MIN_X + 30, x)), Math.min(FLOOR_MAX_Y - 10, Math.max(FLOOR_MIN_Y + 10, y)), { spawnMs: 420 + k * 95 });
      side *= -1;
      k++;
    }
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    // token budget: boss separate, adds limited to 1 while boss alive
    const bossAlive = this.enemies.some((e) => e.kind === 'curator' && !e.dead);
    const tokenLimit = bossAlive ? 1 : 2;

    for (const e of this.enemies) {
      if (e.dead) continue;

      switch (e.state) {
        case 'spawn': {
          e.ai.spawnMs -= dt;
          if (e.ai.spawnMs <= 0) {
            e.state = 'idle';
            e.armor = e.isBoss;
            e.moving = false;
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
            e.stateMs = 240;
            e.vx = 0;
          }
          break;
        }
        case 'getup': {
          e.stateMs -= dt;
          if (e.stateMs <= 0) {
            e.state = 'idle';
            e.stateMs = 0;
            e.armor = e.isBoss;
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
    const speed = ENEMY_BASE[e.kind as EnemyKind].speed;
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

    if (kind === 'spitter') {
      // Maintain range, lob globs with a token.
      const preferredMin = 300;
      const preferredMax = 470;
      const orbitY = Math.max(FLOOR_MIN_Y + 18, Math.min(FLOOR_MAX_Y - 18, p.y + Math.sin(e.ai.orbitPhase) * 58));
      e.ai.orbitPhase += 0.9 * dt / 1000;
      if (e.ai.token && e.ai.cooldownMs <= 0) {
        // Start throw once roughly in a reasonable range or after a short approach
        if (adx > 150 && adx < 620) {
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
        // in position: dash
        e.facing = dx >= 0 ? 1 : -1;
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
    const a: AttackRuntime = {
      id: moveId, def, t: 0, hit: new Set(), effectDone: false, advanced: false, connected: false,
    };
    if (moveId === 'spitter_throw') {
      a.targetX = p.x;
      a.targetY = p.y;
      // Marker appears immediately at windup; glob lands after windup + travel.
      this.blasts.push({
        id: this.nextEffectId++, x: p.x, y: p.y, radius: 70, delayMs: def.startup + 560,
        elapsedMs: 0, damage: e.damage * def.dmgMul, source: 'enemy', kind: 'glob',
        fromX: e.x, fromY: e.y - 66, travelMs: 560, exploded: false,
      });
    } else if (moveId === 'boss_rain') {
      const tx1 = Math.max(ARENA_MIN_X + 40, Math.min(ARENA_MAX_X - 40, p.x));
      const tx2 = Math.max(ARENA_MIN_X + 40, Math.min(ARENA_MAX_X - 40, p.x - 150));
      const tx3 = Math.max(ARENA_MIN_X + 40, Math.min(ARENA_MAX_X - 40, p.x + 150));
      const targets: Array<[number, number]> = [
        [tx1, p.y], [tx2, Math.max(FLOOR_MIN_Y + 18, Math.min(FLOOR_MAX_Y - 18, p.y - 26))],
        [tx3, Math.max(FLOOR_MIN_Y + 18, Math.min(FLOOR_MAX_Y - 18, p.y + 26))],
      ];
      for (const [tx, ty] of targets) {
        this.blasts.push({
          id: this.nextEffectId++, x: tx, y: ty, radius: 74, delayMs: def.startup + 620,
          elapsedMs: 0, damage: e.damage * def.dmgMul, source: 'enemy', kind: 'rain',
          exploded: false,
        });
      }
      this.emit({ type: 'bossRain', x: e.x, y: e.y });
    }
    e.attack = a;
    this.emit({ type: 'telegraph', kind: e.kind, move: moveId, x: e.x, y: e.y });
  }

  private updateEnemyAttack(e: Fighter, dt: number): void {
    const a = e.attack;
    if (!a) {
      e.state = 'idle';
      return;
    }
    const def = a.def;
    const p = this.player;
    a.t += dt;
    const activeStart = def.startup;
    const activeEnd = def.startup + def.active;
    const total = def.startup + def.active + def.recovery;

    const isBossAttack = e.isBoss;

    // Charge movement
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
      if (def.moveSpeed) {
        a.moveDir = e.facing;
      }
      if (def.id === 'spitter_throw') {
        this.emit({ type: 'shoot', x: e.x, y: e.y });
      } else if (def.special === 'bossSlam') {
        const cx = e.x + e.facing * def.offset;
        this.emit({ type: 'bossSlam', x: cx, y: e.y, dir: e.facing, radius: def.width / 2 });
        if (p.z <= 40 && Math.abs(p.x - cx) <= def.width / 2 + p.radius * 0.5) {
          const dir: 1 | -1 = p.x >= cx ? 1 : -1;
          const hit = this.hitPlayer(e.damage * def.dmgMul, e, {
            hitstop: def.hitstop, hitstun: def.hitstun, kbX: def.kbX, launch: true, dir,
          });
          if (hit) a.hit.add(0);
        }
      } else if (def.special === 'bossRain') {
        // blasts already scheduled; nothing else.
      }
    }

    // Regular hitbox attacks
    if (!def.special && a.t >= activeStart && a.t < activeEnd && !a.hit.has(0)) {
      if (p.z <= 34) {
        const dir = e.facing;
        const cx = e.x + dir * def.offset;
        const halfW = def.width / 2;
        const x1 = cx - halfW;
        const x2 = cx + halfW;
        const withinY = Math.abs(p.y - e.y) <= def.depth / 2 + p.radius * 0.55;
        const overlapX = p.x + p.radius * 0.8 > x1 && p.x - p.radius * 0.8 < x2;
        if (withinY && overlapX) {
          const hitDir: 1 | -1 = p.x >= e.x ? 1 : -1;
          const hit = this.hitPlayer(e.damage * def.dmgMul, e, {
            hitstop: def.hitstop, hitstun: def.hitstun, kbX: def.kbX, launch: !!def.launch, dir: hitDir,
          });
          if (hit) a.hit.add(0);
        }
      }
    }

    // Armor drops during recovery for non-boss elites
    if (!isBossAttack && a.t >= activeEnd) e.armor = false;

    if (a.t >= total) {
      // end attack
      e.state = 'idle';
      e.stateMs = 0;
      e.attack = null;
      e.moving = false;
      e.ai.cooldownMs = this.enemyRecoverCooldown(e);
      if (isBossAttack && e.ai.boss) {
        e.armor = true;
        e.ai.boss.attackCooldownMs = e.ai.boss.phase === 2 ? 330 : 560;
        e.ai.boss.patternIndex += 1;
        e.ai.boss.pattern = e.ai.boss.phase === 2
          ? ['boss_rain', 'boss_slam', 'boss_charge', 'boss_sweep', 'boss_rain', 'boss_charge', 'boss_sweep']
          : ['boss_slam', 'boss_sweep', 'boss_charge', 'boss_sweep'];
        if (e.ai.boss.patternIndex >= e.ai.boss.pattern.length) e.ai.boss.patternIndex = 0;
      } else {
        e.ai.token = false;
        if (e.kind === 'gilded' || e.kind === 'neon_rusher') e.armor = false;
      }
      this.tokenGrantCooldownMs = Math.max(this.tokenGrantCooldownMs, 260);
    }
  }

  private enemyRecoverCooldown(e: Fighter): number {
    switch (e.kind) {
      case 'dull': return 620;
      case 'rusher': return 520;
      case 'spitter': return 850;
      case 'gilded': return 800;
      case 'neon_rusher': return 480;
      default: return 500;
    }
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
        const step = Math.min(d, 92 * (dt / 1000));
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

    if (moveId === 'boss_slam' || moveId === 'boss_sweep') {
      // approach until in a useful range
      if (adx > 235) {
        const targetX = p.x - Math.sign(dx || 1) * 190;
        const tx = Math.max(ARENA_MIN_X + 90, Math.min(ARENA_MAX_X - 90, targetX));
        const ddx = tx - e.x;
        const ddy = p.y - e.y;
        const d = Math.hypot(ddx, ddy);
        if (d > 4) {
          const step = Math.min(d, 118 * (dt / 1000));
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
      this.startEnemyAttack(e, moveId);
      return;
    }
    if (moveId === 'boss_charge') {
      if (ady > 26) {
        const ddy = p.y - e.y;
        const step = Math.sign(ddy) * Math.min(Math.abs(ddy), 105 * (dt / 1000));
        e.y += step;
        e.x += Math.sign(dx || 1) * 30 * (dt / 1000);
        e.moving = true;
        e.state = 'move';
        return;
      }
      this.startEnemyAttack(e, moveId);
      return;
    }
    // boss_rain can start immediately
    this.startEnemyAttack(e, moveId);
    void def;
  }

  private triggerBossPhase(e: Fighter): void {
    const boss = e.ai.boss;
    if (!boss || boss.phase2Triggered) return;
    boss.phase = 2;
    boss.phase2Triggered = true;
    boss.patternIndex = 0;
    boss.attackCooldownMs = 320;
    e.state = 'phase';
    e.stateMs = 900;
    e.attack = null;
    e.armor = true;
    e.invulnMs = Math.max(e.invulnMs, 950);
    e.vx = 0;
    e.vy = 0;
    this.emit({ type: 'bossPhase', x: e.x, y: e.y });
    if (!boss.summonDone) {
      boss.summonDone = true;
      const d1 = this.makeEnemy('dull', 150, 548, { spawnMs: 380, isAdd: true });
      d1.hp = d1.maxHp = Math.max(1, Math.round(d1.maxHp * 0.85));
      const d2 = this.makeEnemy('dull', 1130, 612, { spawnMs: 520, isAdd: true });
      d2.hp = d2.maxHp = Math.max(1, Math.round(d2.maxHp * 0.85));
    }
    this.tokenGrantCooldownMs = Math.max(this.tokenGrantCooldownMs, 500);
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
        if (e.dead || e.state === 'spawn' || pr.hit.has(e.id)) continue;
        if (Math.hypot(e.x - pr.x, (e.y - pr.y) * 1.15) <= e.radius * 0.9 + pr.radius) {
          pr.hit.add(e.id);
          this.hitEnemy(e, pr.damage, {
            sourceKind: pr.kind === 'wave' ? 'wave' : 'bolt',
            hitstop: pr.kind === 'wave' ? 25 : 0, hitstun: pr.kind === 'wave' ? 220 : 120, kbX: pr.kind === 'wave' ? 160 : 70,
            dir: pr.vx >= 0 ? 1 : -1, noCombo: true, noInk: true, noStain: false,
          });
          if (pr.kind === 'wave') this.emit({ type: 'waveHit', x: e.x, y: e.y });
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
          this.emit({ type: 'puddleBurst', x: b.x, y: b.y, radius: b.radius });
          const raw = b.damage * this.outMul();
          for (const e of this.enemies) {
            if (e.dead || e.state === 'spawn') continue;
            if (Math.hypot(e.x - b.x, (e.y - b.y) * 1.15) <= b.radius + e.radius * 0.5) {
              this.hitEnemy(e, raw, {
                sourceKind: 'puddle', hitstop: 35, hitstun: 240, kbX: 180, launch: false,
                dir: e.x >= b.x ? 1 : -1, noCombo: true, noInk: true,
              });
            }
          }
        } else {
          this.emit({ type: 'blast', x: b.x, y: b.y, radius: b.radius, kind: b.kind });
          if (p.z <= 40 && Math.hypot(p.x - b.x, (p.y - b.y) * 1.15) <= b.radius + p.radius * 0.35) {
            const dir: 1 | -1 = p.x >= b.x ? 1 : -1;
            this.hitPlayer(b.damage, null, {
              hitstop: 70, hitstun: 340, kbX: 240, launch: false, dir, noThorns: true,
            });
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
    if (f.side === 'player' && (f.state === 'dash' || f.state === 'divekick')) return false;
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
        // enemy vs player
        if (this.canPush(p)) {
          const minDx = (e.radius + p.radius) * 0.78;
          const dx = p.x - e.x;
          const dyAbs = Math.abs(p.y - e.y);
          if (Math.abs(dx) < minDx && dyAbs < 26) {
            const overlap = (minDx - Math.abs(dx)) * 0.55;
            const dir = dx >= 0 ? 1 : -1;
            const pWeight = e.isBoss ? 0.9 : 0.35;
            const eWeight = e.isBoss ? 0.08 : 0.65;
            if (!(p.state === 'attack' && p.attack && p.attack.connected)) {
              p.x += dir * overlap * pWeight;
            }
            e.x -= dir * overlap * eWeight;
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
      const bonus = this.nodeType === 'elite' ? 14 : 8;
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
      player: {
        x: Math.round(this.player.x), y: Math.round(this.player.y), z: Math.round(this.player.z),
        hp: Math.round(this.player.hp), maxHp: this.player.maxHp, ink: Math.round(this.player.ink),
        state: this.player.state, facing: this.player.facing, invulnMs: Math.round(this.player.invulnMs),
        comboCount: this.comboCount, comboTimerMs: Math.round(this.comboTimerMs), shield: Math.round(this.player.shield),
        dashCharges: this.dashCharges, maxDashCharges: this.maxDashCharges,
        attack: this.player.attack?.id ?? null, attackT: Math.round(this.player.attack?.t ?? 0),
      },
      enemies: this.enemies.map((e) => ({
        id: e.id, kind: e.kind as EnemyKind, x: Math.round(e.x), y: Math.round(e.y), z: Math.round(e.z),
        hp: Math.round(e.hp), maxHp: e.maxHp, state: e.state, facing: e.facing,
        attack: e.attack?.id ?? null, attackT: Math.round(e.attack?.t ?? 0), token: e.ai.token,
        dead: e.dead, armor: e.armor, markedMs: Math.round(e.markedMs), stainStacks: e.stainStacks,
        elite: e.elite, isBoss: e.isBoss,
      })),
      waveIndex: this.waveIndex,
      waveCount: this.waves.length,
      aliveEnemies: this.enemies.filter((e) => !e.dead).length,
      blasts: this.blasts.length,
      projectiles: this.projectiles.length,
      zones: this.zones.length,
      rawChroma: this.rawChroma,
      blastInfo: this.blasts.map((b) => ({
        x: Math.round(b.x), y: Math.round(b.y), radius: b.radius, remainingMs: Math.round(b.delayMs - b.elapsedMs),
        source: b.source, kind: b.kind, fromX: b.fromX, fromY: b.fromY, travelMs: b.travelMs,
      })),
      zoneInfo: this.zones.map((z) => ({ x: Math.round(z.x), y: Math.round(z.y), radius: z.radius, msLeft: Math.round(z.msLeft) })),
      playerProjectiles: this.projectiles.length,
    };
  }
}

/** Minimal input shape accepted by the sim (matches InputFrame). */
export interface InputFrameLike {
  moveX: number;
  moveY: number;
  attack: boolean;
  jump: boolean;
  dash: boolean;
  special: boolean;
}

export function emptyFrame(): InputFrameLike {
  return { moveX: 0, moveY: 0, attack: false, jump: false, dash: false, special: false };
}

export const COMBAT_MOVES = MOVES;
