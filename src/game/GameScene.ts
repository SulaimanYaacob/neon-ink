/**
 * Phaser 4 battle scene: renders the deterministic CombatSim with code-drawn rigs,
 * procedural backdrops, juice effects and a light showcase mode for menus.
 */
import Phaser from 'phaser';
import type { CombatSim, EntityKind, Fighter, FighterState, SimEvent, TimedBlast, PaintZone } from './combat';
import { COMBAT_MOVES } from './combat';
import { FLOOR_MAX_Y, FLOOR_MIN_Y, VIEW_W, VIEW_H } from './data';
import { PART_ANCHORS, RIG_META, RIG_PARTS, ensureRigTextures, rigTex, rigTexBack, type RigPartName } from './rigs';
import { bgKey, ensureBackground, type District } from './backgrounds';
import { computeBodyRot, computePose, type Pose } from './pose';

type InstKey = 'armUpperB' | 'armLowerB' | 'armUpperF' | 'armLowerF' | 'legUpperB' | 'legLowerB' | 'legUpperF' | 'legLowerF' | 'torso' | 'head' | 'accessory' | 'back' | 'weapon';

interface InstDef {
  key: InstKey;
  part: RigPartName;
  back: boolean;
}

const INST_DEFS: InstDef[] = [
  { key: 'armUpperB', part: 'armUpper', back: true },
  { key: 'armLowerB', part: 'armLower', back: true },
  { key: 'armUpperF', part: 'armUpper', back: false },
  { key: 'armLowerF', part: 'armLower', back: false },
  { key: 'legUpperB', part: 'legUpper', back: true },
  { key: 'legLowerB', part: 'legLower', back: true },
  { key: 'legUpperF', part: 'legUpper', back: false },
  { key: 'legLowerF', part: 'legLower', back: false },
  { key: 'torso', part: 'torso', back: false },
  { key: 'head', part: 'head', back: false },
  { key: 'accessory', part: 'accessory', back: false },
  { key: 'back', part: 'back', back: false },
  { key: 'weapon', part: 'weapon', back: false },
];

const DRAW_ORDER: Record<EntityKind, InstKey[]> = {
  rin: ['legUpperB', 'legLowerB', 'armUpperB', 'armLowerB', 'accessory', 'legUpperF', 'legLowerF', 'torso', 'head', 'armUpperF', 'armLowerF'],
  dull: ['legUpperB', 'legLowerB', 'armUpperB', 'armLowerB', 'legUpperF', 'legLowerF', 'torso', 'head', 'armUpperF', 'armLowerF'],
  rusher: ['legUpperB', 'legLowerB', 'armUpperB', 'armLowerB', 'legUpperF', 'legLowerF', 'torso', 'head', 'armUpperF', 'armLowerF'],
  spitter: ['legUpperB', 'legLowerB', 'armUpperB', 'armLowerB', 'back', 'legUpperF', 'legLowerF', 'torso', 'head', 'armUpperF', 'armLowerF'],
  gilded: ['legUpperB', 'legLowerB', 'armUpperB', 'armLowerB', 'legUpperF', 'legLowerF', 'torso', 'head', 'armUpperF', 'armLowerF'],
  neon_rusher: ['legUpperB', 'legLowerB', 'armUpperB', 'armLowerB', 'accessory', 'legUpperF', 'legLowerF', 'torso', 'head', 'armUpperF', 'armLowerF'],
  curator: ['legUpperB', 'legLowerB', 'armUpperB', 'armLowerB', 'back', 'legUpperF', 'legLowerF', 'torso', 'head', 'armUpperF', 'armLowerF', 'weapon'],
};

/** How far the head sits above the torso top: exposes a collar/neck gap per character. */
const NECK: Record<EntityKind, number> = {
  rin: 8, dull: 4, rusher: 7, spitter: 5, gilded: 4, neon_rusher: 7, curator: 8,
};

export interface ViewEntity {
  id: number;
  kind: EntityKind;
  x: number;
  y: number;
  z: number;
  facing: 1 | -1;
  scale: number;
  radius: number;
  hp: number;
  maxHp: number;
  state: FighterState;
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
}

function partOrigin(kind: EntityKind, part: RigPartName): [number, number] {
  const meta = RIG_META[kind];
  if (part === 'armUpper' || part === 'armLower' || part === 'legUpper' || part === 'legLower') return [0.5, 6 / (meta[part] + 20)];
  if (part === 'torso') return [0.5, (meta.torsoH + 26 - 8) / (meta.torsoH + 26)];
  if (part === 'head') return [0.5, 0.5];
  if (part === 'accessory') {
    if (kind === 'rin') return [0.5, 8 / PART_ANCHORS.rinAccessory[1]];
    if (kind === 'neon_rusher') return [0.5, 8 / PART_ANCHORS.neonRusherAccessory[1]];
    return [0.5, 0.5];
  }
  if (part === 'back') {
    if (kind === 'curator') return [0.5, 8 / PART_ANCHORS.curatorBack[1]];
    return [0.5, 0.5];
  }
  if (part === 'weapon') return [0.5, 8 / PART_ANCHORS.curatorWeapon[1]];
  return [0.5, 0.5];
}

type LimbPart = 'armUpper' | 'armLower' | 'legUpper' | 'legLower';
function isLimbPart(part: RigPartName): part is LimbPart {
  return part === 'armUpper' || part === 'armLower' || part === 'legUpper' || part === 'legLower';
}

function toView(f: Fighter): ViewEntity {
  return {
    id: f.id, kind: f.kind, x: f.x, y: f.y, z: f.z, facing: f.facing, scale: f.scale, radius: f.radius,
    hp: f.hp, maxHp: f.maxHp, state: f.state, stateMs: f.stateMs, attackId: f.attack?.id ?? null,
    attackT: f.attack?.t ?? 0, moving: f.moving, flashMs: f.flashMs, dead: f.dead, deathMs: f.deathMs,
    invulnMs: f.invulnMs, markedMs: f.markedMs, stainStacks: f.stainStacks, shield: f.shield,
    armor: f.armor, elite: f.elite, isBoss: f.isBoss,
  };
}

function deg(d: number): number {
  return (d * Math.PI) / 180;
}

interface Vec { x: number; y: number; }
function add(a: Vec, b: Vec): Vec { return { x: a.x + b.x, y: a.y + b.y }; }
function mul(a: Vec, k: number): Vec { return { x: a.x * k, y: a.y * k }; }
function forwardDir(degAngle: number): Vec {
  const r = deg(degAngle);
  return { x: Math.sin(r), y: Math.cos(r) };
}

class ActorView {
  root: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Image;
  rig: Phaser.GameObjects.Container;
  kind: EntityKind;
  images: Partial<Record<InstKey, Phaser.GameObjects.Image>> = {};
  allImages: Phaser.GameObjects.Image[] = [];
  private lastFlash = false;
  private spawnAge = 0;
  private scene: Phaser.Scene;
  private tintSupported: boolean;

  constructor(scene: Phaser.Scene, kind: EntityKind, shadowTexture: string) {
    this.scene = scene;
    this.kind = kind;
    this.tintSupported = scene.renderer.type === Phaser.WEBGL;
    this.root = scene.add.container(0, 0);
    this.shadow = scene.add.image(0, 0, shadowTexture).setOrigin(0.5, 0.5).setScale(0.5).setAlpha(0.75);
    this.root.add(this.shadow);
    this.rig = scene.add.container(0, 0);
    this.root.add(this.rig);

    const needed = new Set(RIG_PARTS[kind]);
    const map = new Map<InstKey, InstDef>();
    for (const def of INST_DEFS) {
      if (!needed.has(def.part)) continue;
      map.set(def.key, def);
      // Back limbs use darker baked textures so readability does not depend on WebGL tint.
      const texture = def.back && isLimbPart(def.part) ? rigTexBack(kind, def.part) : rigTex(kind, def.part);
      const img = scene.add.image(0, 0, texture);
      const [ox, oy] = partOrigin(kind, def.part);
      img.setOrigin(ox, oy).setScale(0.5);
      this.images[def.key] = img;
      this.allImages.push(img);
      if (def.part === 'accessory' || def.part === 'back' || def.part === 'weapon') img.setVisible(false);
    }
    for (const key of DRAW_ORDER[kind]) {
      const img = this.images[key];
      if (img) this.rig.add(img);
    }
    this.applyTint(false);
  }

  destroy(): void {
    this.root.destroy(true);
  }

  private applyTint(flash: boolean): void {
    if (!this.tintSupported) return;
    if (flash === this.lastFlash) return;
    this.lastFlash = flash;
    for (const img of this.allImages) {
      if (flash) {
        img.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      } else {
        img.clearTint();
        img.setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }
  }

  update(e: ViewEntity, dtMs: number, timeMs: number): void {
    const kind = e.kind;
    const meta = RIG_META[kind];
    const flashing = e.flashMs > 0 && !e.dead;
    this.applyTint(flashing);

    if (e.state === 'spawn') this.spawnAge += dtMs;
    else this.spawnAge = 0;

    const fakeTime = timeMs + e.id * 137;
    const poseInput = {
      kind, state: e.state, timeMs: fakeTime, attackId: e.attackId, attackT: e.attackT,
      stateMs: e.stateMs, moving: e.moving, z: e.z, dead: e.dead, deathMs: e.deathMs, isBoss: e.isBoss,
    };
    const pose = computePose(poseInput);
    const bodyRot = computeBodyRot(poseInput);

    // Root + shadow
    this.root.setPosition(e.x, e.y);
    this.root.setDepth(e.y);
    const z = e.z;
    // Shadow texture is drawn at 2x (192px wide); 70/192 gives a ~70px shadow for a radius-24 fighter.
    const shadowBase = (70 / 192) * (e.radius / 24) * VISUAL_SCALE * (1 - Math.min(0.4, z / 520));
    const deadFade = e.dead ? Math.max(0, 1 - Math.max(0, e.deathMs - 1150) / 520) : 1;
    this.shadow.setScale(shadowBase);
    this.shadow.setAlpha((0.78 - Math.min(0.5, z / 500)) * (e.state === 'spawn' ? 0.3 : 1) * deadFade);
    this.shadow.setVisible(deadFade > 0.01);
    this.shadow.y = 2;

    this.rig.setPosition(0, -z);
    this.rig.setScale(e.facing * e.scale * VISUAL_SCALE, e.scale * VISUAL_SCALE * pose.squash);
    this.rig.setRotation(deg(bodyRot * e.facing));

    let alpha = 1;
    if (e.state === 'spawn') alpha = 0.25 + 0.75 * Math.min(1, this.spawnAge / 360);
    else if (e.dead) alpha = Math.max(0, 1 - Math.max(0, e.deathMs - 1150) / 520);
    else if (e.state === 'dash' && e.invulnMs > 0) alpha = 0.62;
    else if (e.state === 'getup' && e.invulnMs > 0) alpha = 0.75 + 0.25 * Math.abs(Math.sin(timeMs * 0.03));
    this.rig.setAlpha(alpha);
    this.rig.setVisible(alpha > 0.01);

    this.applyPose(pose, meta, e, timeMs);
  }

  private applyPose(pose: Pose, meta: typeof RIG_META[EntityKind], e: ViewEntity, timeMs: number): void {
    const kind = e.kind;
    const set = (key: InstKey, x: number, y: number, rotRad: number, visible = true): void => {
      const img = this.images[key];
      if (!img) return;
      img.setPosition(x, y);
      img.setRotation(rotRad);
      img.setVisible(visible);
    };

    const lean = deg(pose.lean);
    const hip: Vec = { x: pose.hipX, y: -(meta.legUpper + meta.legLower - 2) + pose.hipDrop };
    const up: Vec = { x: Math.sin(lean), y: -Math.cos(lean) };
    const fw: Vec = { x: Math.cos(lean), y: Math.sin(lean) };
    const torsoTop = add(hip, mul(up, meta.torsoH));
    const shBase = add(hip, mul(up, meta.torsoH - meta.shoulderDrop));
    const shF = add(shBase, mul(fw, meta.shoulderX));
    const shB = add(shBase, mul(fw, -meta.shoulderX));

    const arm = (sh: Vec, pair: [number, number]): { elbow: Vec; hand: Vec } => {
      const elbow = add(sh, mul(forwardDir(pair[0]), meta.armUpper));
      const hand = add(elbow, mul(forwardDir(pair[1]), meta.armLower));
      return { elbow, hand };
    };
    const armB = arm(shB, pose.armB);
    const armF = arm(shF, pose.armF);
    set('armUpperB', shB.x, shB.y, -deg(pose.armB[0]));
    set('armLowerB', armB.elbow.x, armB.elbow.y, -deg(pose.armB[1]));
    set('armUpperF', shF.x, shF.y, -deg(pose.armF[0]));
    set('armLowerF', armF.elbow.x, armF.elbow.y, -deg(pose.armF[1]));

    const hipF = add(hip, add(mul(fw, 4), { x: 0, y: 2 }));
    const hipB = add(hip, add(mul(fw, -4), { x: 0, y: 2 }));
    const kneeF = add(hipF, mul(forwardDir(pose.legF[0]), meta.legUpper));
    const kneeB = add(hipB, mul(forwardDir(pose.legB[0]), meta.legUpper));
    set('legUpperB', hipB.x, hipB.y, -deg(pose.legB[0]));
    set('legLowerB', kneeB.x, kneeB.y, -deg(pose.legB[1]));
    set('legUpperF', hipF.x, hipF.y, -deg(pose.legF[0]));
    set('legLowerF', kneeF.x, kneeF.y, -deg(pose.legF[1]));

    // torso & head — neck gap exposes the collar so head and body never merge into one blob
    set('torso', hip.x, hip.y, lean);
    const neck = NECK[kind];
    const headPos = add(torsoTop, add(mul(up, neck), mul(fw, 2)));
    set('head', headPos.x, headPos.y, lean + deg(pose.headTilt));

    // one signature prop/accessory per character
    if (kind === 'rin' || kind === 'neon_rusher') {
      // scarf anchored behind the shoulder; tails hang down the back and stream when moving
      const p = add(hip, add(mul(up, meta.torsoH * 0.95), mul(fw, -(meta.legW * 0.98 + 3))));
      set('accessory', p.x, p.y, deg(-pose.scarf * 0.85 + pose.lean * 0.25), true);
    } else if (kind === 'spitter') {
      const p = add(hip, add(mul(up, meta.torsoH * 0.57), mul(fw, -meta.legW * 1.15 - 10)));
      set('back', p.x, p.y, lean, true);
    } else if (kind === 'curator') {
      const p = add(hip, add(mul(up, meta.torsoH * 0.14), mul(fw, -3)));
      set('back', p.x, p.y, deg(pose.lean * 0.35), true);
      set('weapon', armF.hand.x, armF.hand.y, -deg(pose.weaponAngle), pose.weaponVisible);
    }
    void timeMs;
  }
}

interface Spark {
  x: number; y: number; vx: number; vy: number; gravity: number;
  life: number; maxLife: number; size: number; color: number; kind: 'dot' | 'streak' | 'ring';
}
interface RingFx {
  x: number; y: number; radius: number; maxRadius: number; life: number; maxLife: number; color: number; width: number;
}
interface SlashFx {
  x: number; y: number; dir: number; radius: number; start: number; end: number;
  life: number; maxLife: number; color: number; width: number;
}
interface Floater {
  text: string; x: number; y: number; vy: number; life: number; maxLife: number; color: string; size: number; bornMs: number;
}
interface FlashFx {
  color: number; alpha: number; life: number; maxLife: number;
}

/** Global display scale for fighter rigs — compact LF2-like fighters on the 1280×720 stage. */
const VISUAL_SCALE = 0.94;

// Restrained neo-noir effects palette (matches the CSS design tokens and rig accents).
const COLORS = {
  ink: 0x080c17, midnight: 0x0b1120, magenta: 0xe89ab0, cyan: 0x9ce6ff, yellow: 0xf2d79a,
  paper: 0xf1ece2, green: 0xa8dcc4, violet: 0xb3bfe6, orange: 0xf0b784, red: 0xe88a96, white: 0xffffff,
};

function sourceColor(src?: string): number {
  switch (src) {
    case 'finisher': return COLORS.yellow;
    case 'burst': return COLORS.magenta;
    case 'divekick': return COLORS.cyan;
    case 'shock': return COLORS.yellow;
    case 'wave': return COLORS.cyan;
    case 'bolt': return COLORS.green;
    case 'puddle': return COLORS.cyan;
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

export type LineupState = 'idle' | 'move' | 'attack' | 'hurt';

export interface LineupOptions {
  state?: LineupState;
  /** paper/mask hide the shadows and use a plain backdrop for silhouette extraction. */
  backdrop?: 'ink' | 'paper' | 'mask';
  only?: EntityKind[];
  scale?: number;
  facing?: 1 | -1;
}

const LINEUP_ORDER: EntityKind[] = ['rin', 'dull', 'rusher', 'spitter', 'gilded', 'neon_rusher', 'curator'];
const LINEUP_ATTACK: Record<EntityKind, { id: string; t: number }> = {
  rin: { id: 'cross', t: 150 },
  dull: { id: 'dull_swing', t: 480 },
  rusher: { id: 'rusher_dash', t: 430 },
  spitter: { id: 'spitter_throw', t: 650 },
  gilded: { id: 'gilded_slam', t: 680 },
  neon_rusher: { id: 'neon_dash', t: 330 },
  curator: { id: 'boss_slam', t: 800 },
};

export class BattleScene extends Phaser.Scene {
  public created = false;
  private readyCallbacks: Array<() => void> = [];
  private tickHandler: ((deltaMs: number) => void) | null = null;
  private bgBase!: Phaser.GameObjects.Image;
  private bgLit!: Phaser.GameObjects.Image;
  private groundFx!: Phaser.GameObjects.Graphics;
  private airFx!: Phaser.GameObjects.Graphics;
  private actors = new Map<number, ActorView>();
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

  private sparks: Spark[] = [];
  private rings: RingFx[] = [];
  private slashes: SlashFx[] = [];
  private floaterPool: Phaser.GameObjects.Text[] = [];
  private floaterUsed = new Set<Phaser.GameObjects.Text>();
  private floaters: Array<Floater & { obj?: Phaser.GameObjects.Text }> = [];
  private flashes: FlashFx[] = [];

  constructor(tickHandler?: (deltaMs: number) => void) {
    super('Battle');
    this.tickHandler = tickHandler ?? null;
  }

  setTickHandler(fn: (deltaMs: number) => void): void {
    this.tickHandler = fn;
  }

  create(): void {
    ensureRigTextures(this);
    // Bake all six backdrops during the boot screen so switching districts mid-run never hitches.
    ensureBackground(this, 1);
    ensureBackground(this, 2);
    ensureBackground(this, 3);
    this.cameras.main.setBackgroundColor('#060911');
    this.cameras.main.setZoom(1.015);
    this.bgBase = this.add.image(0, 0, bgKey(1, false)).setOrigin(0, 0).setDepth(0);
    this.bgLit = this.add.image(0, 0, bgKey(1, true)).setOrigin(0, 0).setDepth(1).setAlpha(1);
    this.groundFx = this.add.graphics().setDepth(100);
    this.airFx = this.add.graphics().setDepth(9000);

    // floating text pool — a small, quiet set of Sora numerals
    for (let i = 0; i < 12; i++) {
      const t = this.add.text(0, 0, '', {
        fontFamily: '"Sora", "Helvetica Neue", Arial, sans-serif',
        fontStyle: '600',
        fontSize: '18px',
        color: '#f1ece2',
        stroke: '#080c17',
        strokeThickness: 3,
      }).setOrigin(0.5, 0.5).setDepth(9010).setVisible(false);
      this.floaterPool.push(t);
    }

    this.setShowcase(1, true);
    this.created = true;
    const cbs = this.readyCallbacks;
    this.readyCallbacks = [];
    for (const cb of cbs) cb();
  }

  /** Register a callback for when create() has finished (fires immediately if already created). */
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
    this.cameras.main.shake(durationMs, 0.0016 + Math.min(4, power) * 0.0014);
  }

  /**
   * Dev/QA only (exposed under ?test=1): lays rigs out on a blank stage for contact-sheet
   * screenshots. Never called by normal gameplay flow.
   */
  showLineup(opts: LineupOptions = {}): void {
    this.mode = 'lineup';
    this.sim = null;
    this.clearActors();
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
    if (this.showcaseActor) this.showcaseActor.root.setVisible(false);
    this.bgBase.setVisible(false);
    this.bgLit.setVisible(false);
    const bg = this.lineupBackdrop === 'mask' ? '#ff00ff' : this.lineupBackdrop === 'paper' ? '#f1ece2' : '#0b1220';
    this.cameras.main.setBackgroundColor(bg);
    this.lineupKinds.forEach((kind, i) => this.actors.set(i, new ActorView(this, kind, 'fx_shadow')));
  }

  setShowcase(district: District, lit = true): void {
    this.mode = 'showcase';
    this.lineupKinds = [];
    this.cameras.main.setBackgroundColor('#060911');
    this.bgBase.setVisible(true);
    this.bgLit.setVisible(true);
    this.sim = null;
    this.clearActors();
    this.sparks = [];
    this.rings = [];
    this.slashes = [];
    this.flashes = [];
    this.floatsClear();
    this.setBackground(district, lit ? 1 : 0.35, true);
    if (!this.showcaseActor) {
      this.showcaseActor = new ActorView(this, 'rin', 'fx_shadow');
    }
    this.showcaseActor.root.setVisible(true);
    this.targetLit = lit ? 1 : 0.35;
    if (lit) this.litAlpha = 1;
  }

  startCombat(sim: CombatSim): void {
    this.mode = 'combat';
    this.lineupKinds = [];
    this.cameras.main.setBackgroundColor('#060911');
    this.bgBase.setVisible(true);
    this.bgLit.setVisible(true);
    this.sim = sim;
    this.clearActors();
    if (this.showcaseActor) {
      this.showcaseActor.root.setVisible(false);
    }
    this.sparks = [];
    this.rings = [];
    this.slashes = [];
    this.floatsClear();
    this.flashes = [];
    this.setBackground(sim.encounterDistrict, 0.3, true);
    this.targetLit = 0.3;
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

  private floatsClear(): void {
    for (const f of this.floaters) {
      if (f.obj) {
        f.obj.setVisible(false);
        this.floaterUsed.delete(f.obj);
      }
    }
    this.floaters = [];
  }

  // ── combat events → juice ────────────────────────────────────────────────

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
        this.sparkBurst(x, zy, heavy ? 6 : 3, [col, COLORS.paper, col], heavy ? 260 : 170, heavy ? 1.6 : 1.15);
        if (heavy) {
          this.addRing(x, y - 36, 16, 86, 170, COLORS.paper, 2.4);
          this.shake(ev.amount && ev.amount >= 14 ? 1.2 : 0.7, 75);
          this.flashes.push({ color: COLORS.white, alpha: 0.035, life: 45, maxLife: 45 });
        } else {
          this.shake(0.3, 35);
        }
        this.addFloater(String(ev.amount ?? ''), x, zy - 14, heavy ? '#f2d79a' : '#f1ece2', heavy ? 22 : 18);
        break;
      }
      case 'playerHit': {
        const col = COLORS.red;
        this.sparkBurst(x, y - 66, ev.heavy ? 6 : 4, [col, COLORS.paper], 220, 1.5);
        this.addRing(x, y - 40, 16, 70, 170, col, 2.4);
        this.addFloater(`-${ev.amount ?? ''}`, x, y - 112, '#e88a96', 22);
        this.shake(ev.heavy ? 1.6 : 1.0, 110);
        this.flashes.push({ color: COLORS.red, alpha: 0.07, life: 110, maxLife: 110 });
        break;
      }
      case 'ko': {
        const col = enemyInkColor(ev.kind);
        const big = ev.elite || ev.kind === 'curator';
        if (big) this.addRing(x, y - 40, 18, 118, 240, col, 3);
        this.sparkBurst(x, y - 54, big ? 9 : 5, [col, COLORS.paper], 250, 1.6);
        this.shake(big ? 1.2 : 0.5, 90);
        break;
      }
      case 'swing': {
        const move = ev.move ?? 'jab';
        const dir = ev.dir ?? 1;
        const col = move === 'finisher' ? COLORS.yellow : move === 'cross' ? COLORS.cyan : COLORS.paper;
        const radius = move === 'finisher' ? 78 : move === 'cross' ? 66 : 58;
        const width = move === 'finisher' ? 6 : 4;
        this.slashes.push({
          x, y: y - 56, dir, radius, start: move === 'finisher' ? -1.25 : -0.8, end: move === 'finisher' ? 0.85 : 0.7,
          life: 125, maxLife: 125, color: col, width,
        });
        break;
      }
      case 'shockwave': {
        const r = ev.radius ?? 130;
        this.addRing(x, y - 30, 22, r + 10, 250, COLORS.yellow, 3);
        this.shake(0.8, 80);
        break;
      }
      case 'burstStart': {
        this.addRing(x, y - 36, 14, 64, 200, COLORS.cyan, 2.4);
        break;
      }
      case 'burst': {
        const r = ev.radius ?? 150;
        this.addRing(x, y - 28, 22, r + 14, 260, COLORS.magenta, 3.6);
        this.addRing(x, y - 28, 16, r * 0.68, 220, COLORS.cyan, 2);
        this.sparkBurst(x, y - 44, 10, [COLORS.magenta, COLORS.cyan, COLORS.paper], 330, 1.6);
        this.flashes.push({ color: COLORS.magenta, alpha: 0.05, life: 90, maxLife: 90 });
        this.shake(1.3, 120);
        break;
      }
      case 'puddleBurst':
      case 'blast': {
        const r = ev.radius ?? 80;
        const col = ev.type === 'puddleBurst' ? COLORS.cyan : ev.kind === 'glob' ? COLORS.green : COLORS.magenta;
        this.addRing(x, y - 22, 14, r + 8, 190, col, 2.4);
        this.sparkBurst(x, y - 30, 5, [col, COLORS.paper], 210, 1.4);
        this.shake(0.6, 60);
        break;
      }
      case 'mark': {
        this.sparkBurst(x, y - 56, 2, [COLORS.magenta], 100, 1.0);
        break;
      }
      case 'markBurst': {
        this.addRing(x, y - 50, 10, 52, 150, COLORS.magenta, 2);
        break;
      }
      case 'heal': {
        this.addFloater(`+${ev.amount ?? 5}`, x, y - 112, '#a8dcc4', 20);
        this.sparkBurst(x, y - 64, 3, [COLORS.green], 90, 1.2, -0.3);
        break;
      }
      case 'shieldAbsorb': {
        break;
      }
      case 'shieldBreak': {
        this.addRing(x, y - 52, 16, 56, 150, COLORS.cyan, 2.2);
        break;
      }
      case 'secondWind': {
        this.addRing(x, y - 30, 18, 130, 300, COLORS.yellow, 3);
        this.addFloater('SECOND WIND', x, y - 128, '#f2d79a', 22);
        this.flashes.push({ color: COLORS.yellow, alpha: 0.06, life: 160, maxLife: 160 });
        this.shake(1.1, 130);
        break;
      }
      case 'stainTick': {
        // Stain is shown through the enemy pips; no tick floaters.
        break;
      }
      case 'bossSlam': {
        const r = ev.radius ?? 165;
        this.addRing(x, y - 26, 26, r + 14, 280, COLORS.magenta, 3.6);
        this.sparkBurst(x, y - 18, 8, [COLORS.magenta, COLORS.yellow, COLORS.paper], 300, 1.7, 0.8);
        this.shake(1.6, 150);
        this.flashes.push({ color: COLORS.magenta, alpha: 0.05, life: 90, maxLife: 90 });
        break;
      }
      case 'bossPhase': {
        this.addRing(x, y - 40, 26, 180, 380, COLORS.magenta, 3.6);
        this.flashes.push({ color: COLORS.magenta, alpha: 0.07, life: 200, maxLife: 200 });
        this.shake(1.8, 200);
        break;
      }
      case 'bossDown':
      case 'roomClear': {
        this.flashes.push({ color: COLORS.paper, alpha: 0.055, life: 220, maxLife: 220 });
        this.addRing(x, y - 40, 26, 220, 420, COLORS.yellow, 3);
        this.shake(1.2, 170);
        break;
      }
      case 'bossWallHit': {
        this.shake(1.2, 100);
        this.sparkBurst(x, y - 60, 5, [COLORS.yellow, COLORS.paper], 220, 1.5);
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
      case 'telegraph': {
        if (ev.kind === 'curator') {
          this.sparks.push({
            x, y: y - 120, vx: 0, vy: -30, gravity: 0, life: 180, maxLife: 180, size: 3, color: COLORS.yellow, kind: 'dot',
          });
        }
        break;
      }
      default:
        break;
    }
  }

  private sparkBurst(x: number, y: number, count: number, colors: number[], speed: number, size: number, gravity = 1): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.8);
      this.sparks.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        gravity: 840 * gravity,
        life: 170 + Math.random() * 150,
        maxLife: 320,
        size: (1.5 + Math.random() * 1.6) * size,
        color: colors[Math.floor(Math.random() * colors.length)]!,
        kind: Math.random() < 0.25 ? 'streak' : 'dot',
      });
    }
    if (this.sparks.length > 70) this.sparks.splice(0, this.sparks.length - 70);
  }

  private addRing(x: number, y: number, radius: number, maxRadius: number, lifeMs: number, color: number, width: number): void {
    this.rings.push({ x, y, radius, maxRadius, life: lifeMs, maxLife: lifeMs, color, width });
  }

  private addFloater(text: string, x: number, y: number, color: string, size: number): void {
    // Coalesce rapid hits on the same target into one quiet number.
    const now = this.clockMs;
    for (const f of this.floaters) {
      if (now - f.bornMs > 150) continue;
      if (Math.abs(f.x - x) > 46 || Math.abs(f.y - y) > 60) continue;
      const a = Number(f.text.replace(/[^0-9.-]/g, ''));
      const b = Number(text.replace(/[^0-9.-]/g, ''));
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      const sum = a + b;
      f.text = text.includes('-') ? `-${Math.abs(sum)}` : String(Math.abs(sum));
      f.bornMs = now;
      f.size = Math.max(f.size, size);
      return;
    }
    this.floaters.push({ text, x, y, vy: -42, life: 620, maxLife: 620, color, size, bornMs: now });
  }

  // ── per-frame rendering ──────────────────────────────────────────────────

  private drawLineup(): void {
    const n = this.lineupKinds.length;
    const step = n > 1 ? Math.min(170, 1060 / (n - 1)) : 0;
    for (let i = 0; i < n; i++) {
      const kind = this.lineupKinds[i]!;
      const actor = this.actors.get(i);
      if (!actor) continue;
      const x = 640 + (i - (n - 1) / 2) * step;
      const view: ViewEntity = {
        id: 0, kind, x, y: 604, z: 0, facing: this.lineupFacing, scale: this.lineupScale, radius: 24,
        hp: 100, maxHp: 100, state: 'idle', stateMs: 0, attackId: null, attackT: 0, moving: false,
        flashMs: 0, dead: false, deathMs: 0, invulnMs: 0, markedMs: 0, stainStacks: 0, shield: 0,
        armor: false, elite: kind === 'gilded' || kind === 'neon_rusher', isBoss: kind === 'curator',
      };
      let time = this.clockMs + i * 250;
      if (this.lineupState === 'move') {
        view.state = 'move'; view.moving = true; time = 1200 + i * 45;
      } else if (this.lineupState === 'attack') {
        const atk = LINEUP_ATTACK[kind];
        view.state = 'attack'; view.attackId = atk.id; view.attackT = atk.t; time = 0;
      } else if (this.lineupState === 'hurt') {
        view.state = 'hurt'; view.stateMs = 0; time = 0;
      }
      actor.update(view, 16.7, time);
      if (this.lineupBackdrop !== 'ink') actor.shadow.setVisible(false);
    }
  }

  private renderVisuals(dt: number): void {
    const sim = this.sim;

    if (this.mode === 'lineup') {
      this.groundFx.clear();
      this.airFx.clear();
      this.bgBase.setVisible(false);
      this.bgLit.setVisible(false);
      this.drawLineup();
      return;
    }

    // background cross-fade — a single calm transition, no flicker or drift
    this.litAlpha += (this.targetLit - this.litAlpha) * Math.min(1, dt / 180);
    // Once fully lit, drop the drained base layer entirely (halves full-screen overdraw in menus).
    const fullyLit = this.litAlpha >= 0.992;
    this.bgBase.setVisible(!fullyLit);
    this.bgLit.setAlpha(fullyLit ? 1 : Math.max(0, Math.min(1, this.litAlpha)));
    this.bgBase.x = 0;
    this.bgLit.x = 0;

    this.groundFx.clear();
    this.airFx.clear();

    // update + draw effects first
    this.updateAndDrawTransient(dt);
    this.updateFloaters(dt);

    if (this.mode === 'combat' && sim) {
      this.syncCombatActors(sim, dt);
      this.drawGroundLayer(sim);
      this.drawActorsOverlay(sim);
      this.drawProjectiles(sim);
      this.drawFallingBlasts(sim);
    } else {
      this.drawShowcase();
    }

    // draw sparks/rings/slashes/float screens (above everything except floaters text pool)
    this.drawTransientFx();
  }

  private syncCombatActors(sim: CombatSim, dt: number): void {
    const seen = new Set<number>();
    const views: Fighter[] = [sim.player, ...sim.enemies];
    for (const f of views) {
      seen.add(f.id);
      let view = this.actors.get(f.id);
      if (!view) {
        view = new ActorView(this, f.kind, 'fx_shadow');
        this.actors.set(f.id, view);
      }
      view.update(toView(f), dt, this.clockMs);
    }
    for (const [id, view] of this.actors) {
      if (!seen.has(id)) {
        view.destroy();
        this.actors.delete(id);
      }
    }
  }

  private drawShowcase(): void {
    if (!this.showcaseActor) return;
    const fake: ViewEntity = {
      id: -7, kind: 'rin', x: 992, y: 598, z: 0, facing: -1, scale: 1.46, radius: 24,
      hp: 100, maxHp: 100, state: 'idle', stateMs: 0, attackId: null, attackT: 0, moving: false,
      flashMs: 0, dead: false, deathMs: 0, invulnMs: 0, markedMs: 0, stainStacks: 0, shield: 0,
      armor: false, elite: false, isBoss: false,
    };
    this.showcaseActor.update(fake, 16.7, this.clockMs);
  }

  // ── ground layer ─────────────────────────────────────────────────────────

  private drawGroundLayer(sim: CombatSim): void {
    const g = this.groundFx;

    // lingering paint zones
    for (const z of sim.zones) this.drawZone(g, z);

    // timed blasts (warnings / puddles)
    for (const b of sim.blasts) this.drawBlastMarker(g, b);

    // attack telegraphs for enemies
    for (const e of sim.enemies) {
      if (e.dead) continue;
      if (e.state === 'attack' && e.attack && e.attack.t < e.attack.def.startup) {
        this.drawTelegraph(g, e, e.attack.id, e.attack.def.startup, e.attack.t);
      } else if (e.state === 'phase') {
        g.lineStyle(2, COLORS.magenta, 0.26);
        g.strokeEllipse(e.x, e.y + 4, 182, 50);
      }
    }
  }

  private drawZone(g: Phaser.GameObjects.Graphics, z: PaintZone): void {
    const rx = z.radius;
    const ry = z.radius * 0.43;
    const a = Math.min(1, z.msLeft / 350);
    g.fillStyle(COLORS.magenta, 0.075 * a);
    g.fillEllipse(z.x, z.y, rx * 2, ry * 2);
    g.lineStyle(2, COLORS.cyan, 0.44 * a);
    g.strokeEllipse(z.x, z.y, rx * 2, ry * 2);
  }

  private drawBlastMarker(g: Phaser.GameObjects.Graphics, b: TimedBlast): void {
    const isPlayer = b.source === 'player';
    const col = isPlayer ? COLORS.cyan : b.kind === 'glob' ? COLORS.green : COLORS.magenta;
    const progress = Math.min(1, b.elapsedMs / b.delayMs);
    const rx = b.radius;
    const ry = b.radius * 0.43;
    g.fillStyle(col, isPlayer ? 0.055 : 0.06 + 0.07 * progress);
    g.fillEllipse(b.x, b.y, rx * 2, ry * 2);
    g.lineStyle(2.5, col, isPlayer ? 0.45 : 0.52 + 0.25 * progress);
    g.strokeEllipse(b.x, b.y, rx * 2, ry * 2);
    if (!isPlayer) {
      // one shrinking ring shows the timer — no crosshair clutter
      const inner = 1 - progress * 0.94;
      g.lineStyle(1.5, COLORS.paper, 0.22 + 0.28 * progress);
      g.strokeEllipse(b.x, b.y, rx * 2 * inner, ry * 2 * inner);
    } else {
      g.fillStyle(col, 0.12 * progress);
      g.fillEllipse(b.x, b.y, rx * 2 * (0.35 + 0.55 * progress), ry * 2 * (0.35 + 0.55 * progress));
    }
  }

  private drawTelegraph(g: Phaser.GameObjects.Graphics, e: Fighter, moveId: string, startup: number, t: number): void {
    const k = Math.min(1, t / startup);
    const def = COMBAT_MOVES[moveId];
    if (!def) return;
    // One shape per attack: soft fill, firm outline, simple progress fill.
    const alpha = 0.07 + 0.09 * k;
    const dir = e.facing;
    const drawRectWarn = (cx: number, cy: number, w: number, h: number, col: number): void => {
      g.fillStyle(col, alpha);
      g.fillRect(cx - w / 2, cy - h / 2, w, h);
      g.fillStyle(col, 0.08 + 0.13 * k);
      g.fillRect(cx - w / 2, cy - h / 2, w * k, h);
      g.lineStyle(2.5, col, 0.55 + 0.3 * k);
      g.strokeRect(cx - w / 2, cy - h / 2, w, h);
    };
    const drawEllipseWarn = (cx: number, cy: number, rx: number, ry: number, col: number): void => {
      g.fillStyle(col, alpha);
      g.fillEllipse(cx, cy, rx * 2, ry * 2);
      g.fillStyle(col, 0.08 + 0.12 * k);
      g.fillEllipse(cx, cy, rx * 2 * k, ry * 2 * k);
      g.lineStyle(2.5, col, 0.55 + 0.3 * k);
      g.strokeEllipse(cx, cy, rx * 2, ry * 2);
    };

    switch (moveId) {
      case 'dull_swing':
      case 'gilded_slam': {
        const cx = e.x + dir * def.offset;
        drawEllipseWarn(cx, e.y, def.width * 0.55, def.depth * 0.5, COLORS.red);
        break;
      }
      case 'rusher_dash':
      case 'neon_dash': {
        const len = (def.moveSpeed ?? 600) * (def.active / 1000) + 40;
        const x0 = e.x + dir * 20;
        const cx = x0 + dir * len / 2;
        drawRectWarn(cx, e.y, len, 58, COLORS.magenta);
        break;
      }
      case 'boss_slam': {
        const cx = e.x + dir * def.offset;
        drawRectWarn(cx, (FLOOR_MIN_Y + FLOOR_MAX_Y) / 2 + 10, def.width, (FLOOR_MAX_Y - FLOOR_MIN_Y) + 70, COLORS.magenta);
        break;
      }
      case 'boss_sweep': {
        const cx = e.x + dir * def.offset;
        drawRectWarn(cx, e.y, def.width, def.depth + 18, COLORS.orange);
        break;
      }
      case 'boss_charge': {
        const len = (def.moveSpeed ?? 800) * (def.active / 1000);
        const x0 = e.x + dir * 30;
        let x1 = x0 + dir * len;
        if (x1 > 1240) x1 = 1240;
        if (x1 < 40) x1 = 40;
        const cx = (x0 + x1) / 2;
        drawRectWarn(cx, e.y, Math.abs(x1 - x0), 70, COLORS.magenta);
        break;
      }
      case 'spitter_throw':
      case 'boss_rain':
        // markers come from timed blasts
        break;
      default:
        break;
    }
  }

  // ── overlay layer (bars, status, projectiles) ────────────────────────────

  private drawActorsOverlay(sim: CombatSim): void {
    const g = this.airFx;
    for (const e of sim.enemies) {
      if (e.dead || e.state === 'spawn') continue;
      const meta = RIG_META[e.kind];
      const height = (meta.legUpper + meta.legLower + meta.torsoH + meta.headSize * 0.72) * e.scale * VISUAL_SCALE;
      const topY = e.y - e.z - height - 16;
      const w = e.elite ? 40 : 30;

      // Very slim health bar, only after the enemy has been hurt (boss uses the HUD bar).
      if (!e.isBoss && e.hp < e.maxHp) {
        const x = e.x - w / 2;
        g.fillStyle(COLORS.ink, 0.55);
        g.fillRect(x - 1, topY - 1, w + 2, 5);
        g.fillStyle(e.elite ? COLORS.yellow : COLORS.magenta, 0.92);
        g.fillRect(x, topY, Math.max(0, w * (e.hp / e.maxHp)), 3);
      }
      // Phantom Mark: one quiet rose pip
      if (e.markedMs > 0) {
        g.fillStyle(COLORS.magenta, 0.95);
        g.fillCircle(e.x, topY - 11, 4.5);
        g.fillStyle(COLORS.paper, 0.95);
        g.fillCircle(e.x, topY - 11, 1.8);
      }
      // Stain: compact static pips
      if (e.stainStacks > 0) {
        const n = Math.min(e.stainStacks, 5);
        for (let i = 0; i < n; i++) {
          g.fillStyle(COLORS.green, 0.75);
          g.fillCircle(e.x - (n - 1) * 4 + i * 8, topY + 10, 2);
        }
      }
    }
  }

  private drawProjectiles(sim: CombatSim): void {
    const g = this.airFx;
    for (const pr of sim.projectiles) {
      const sy = pr.y - 62;
      if (pr.kind === 'wave') {
        const dir = pr.vx >= 0 ? 1 : -1;
        const col = COLORS.cyan;
        // a single chevron blade with a short fading tail
        g.fillStyle(col, 0.12);
        g.fillTriangle(pr.x - dir * 22, sy - 13, pr.x - dir * 54, sy, pr.x - dir * 22, sy + 13);
        g.fillStyle(col, 0.9);
        g.fillTriangle(pr.x + dir * 20, sy, pr.x - dir * 12, sy - 18, pr.x - dir * 5, sy);
        g.fillTriangle(pr.x + dir * 20, sy, pr.x - dir * 12, sy + 18, pr.x - dir * 5, sy);
      } else {
        const col = COLORS.green;
        g.lineStyle(2, col, 0.18);
        g.lineBetween(pr.x, sy, pr.x - pr.vx * 0.035, sy - pr.vy * 0.022);
        g.fillStyle(col, 0.95);
        g.fillCircle(pr.x, sy, 7);
      }
    }
  }

  private drawFallingBlasts(sim: CombatSim): void {
    const g = this.airFx;
    for (const b of sim.blasts) {
      const remaining = b.delayMs - b.elapsedMs;
      if (b.kind === 'glob' && b.fromX !== undefined && b.fromY !== undefined && b.travelMs && remaining <= b.travelMs) {
        const p = 1 - remaining / b.travelMs;
        const sx = b.fromX + (b.x - b.fromX) * p;
        const sy = (b.fromY - 30) + ((b.y - 44) - (b.fromY - 30)) * p - Math.sin(Math.PI * p) * 96;
        g.fillStyle(COLORS.green, 0.12);
        g.fillCircle(sx - 5, sy + 3, 11);
        g.fillStyle(COLORS.green, 0.96);
        g.fillCircle(sx, sy, 9);
        g.lineStyle(2, COLORS.ink, 0.7);
        g.strokeCircle(sx, sy, 9);
      } else if (b.kind === 'rain' && remaining <= 420) {
        const p = 1 - remaining / 420;
        const sy = -30 + (b.y - 14 + 30) * p;
        const sx = b.x;
        g.fillStyle(COLORS.magenta, 0.18);
        g.fillTriangle(sx, sy - 20, sx - 9, sy + 6, sx + 9, sy + 6);
        g.fillStyle(COLORS.magenta, 0.94);
        g.fillCircle(sx, sy, 8);
      }
    }
  }

  // ── transient FX & floaters ──────────────────────────────────────────────

  private updateAndDrawTransient(dt: number): void {
    // update sparks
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
      if (r.life <= 0) continue;
      this.rings[w++] = r;
    }
    this.rings.length = w;

    w = 0;
    for (let i = 0; i < this.slashes.length; i++) {
      const s = this.slashes[i]!;
      s.life -= dt;
      if (s.life <= 0) continue;
      this.slashes[w++] = s;
    }
    this.slashes.length = w;

    w = 0;
    for (let i = 0; i < this.flashes.length; i++) {
      const f = this.flashes[i]!;
      f.life -= dt;
      if (f.life <= 0) continue;
      this.flashes[w++] = f;
    }
    this.flashes.length = w;
  }

  private drawTransientFx(): void {
    const g = this.airFx;
    // slashes — one clean arc
    for (const s of this.slashes) {
      const k = 1 - s.life / s.maxLife;
      const alpha = (1 - k) * 0.46;
      const r = s.radius * (0.85 + 0.2 * k);
      const start = s.dir > 0 ? -s.end : Math.PI + s.start;
      const end = s.dir > 0 ? -s.start : Math.PI + s.end;
      g.lineStyle(s.width * (1 - k * 0.55), s.color, alpha);
      g.beginPath();
      g.arc(s.x, s.y, r, start, end, false);
      g.strokePath();
    }
    // rings — a single thin line
    for (const r of this.rings) {
      const k = 1 - r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - k, 2.4);
      const rad = r.radius + (r.maxRadius - r.radius) * ease;
      const alpha = (1 - k) * 0.42;
      g.lineStyle(Math.max(1, r.width * (1 - k * 0.7)), r.color, alpha);
      g.strokeCircle(r.x, r.y, rad);
    }
    // sparks
    for (const s of this.sparks) {
      const a = Math.min(1, s.life / (s.maxLife * 0.7));
      g.fillStyle(s.color, a);
      if (s.kind === 'streak') {
        const nx = s.x - s.vx * 0.028;
        const ny = s.y - s.vy * 0.028;
        g.lineStyle(Math.max(1.5, s.size * 0.65), s.color, a);
        g.lineBetween(s.x, s.y, nx, ny);
      } else {
        g.fillCircle(s.x, s.y, Math.max(1, s.size * 0.55));
      }
    }
    // full-screen flashes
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
      f.vy *= Math.pow(0.2, dt / 1000);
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
      const pop = f.life > f.maxLife - 80 ? 1.08 - 0.08 * ((f.maxLife - f.life) / 80) : 1;
      f.obj.setPosition(f.x, f.y);
      f.obj.setAlpha(Math.min(1, k * 2.4));
      f.obj.setScale(pop);
      this.floaters[write++] = f;
    }
    this.floaters.length = write;
  }

  /** Debug helper for tests: counts live display objects. */
  debugCounts(): { actors: number; sparks: number; rings: number; floaters: number } {
    return { actors: this.actors.size, sparks: this.sparks.length, rings: this.rings.length, floaters: this.floaters.length };
  }
}

export { COLORS as SCENE_COLORS };
