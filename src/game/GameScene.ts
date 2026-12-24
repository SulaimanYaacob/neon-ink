/**
 * Phaser 4 battle scene: renders the deterministic CombatSim with code-drawn rigs,
 * procedural backdrops, juice effects and a light showcase mode for menus.
 */
import Phaser from 'phaser';
import type { CombatSim, EntityKind, Fighter, FighterState, SimEvent, TimedBlast, PaintZone } from './combat';
import { COMBAT_MOVES } from './combat';
import { FLOOR_MAX_Y, FLOOR_MIN_Y, VIEW_W, VIEW_H } from './data';
import { RIG_META, RIG_PARTS, ensureRigTextures, rigTex, type RigPartName } from './rigs';
import { bgKey, ensureBackground, type District } from './backgrounds';
import { computeBodyRot, computePose, type Pose } from './pose';
import { Rng } from './rng';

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
  gilded: ['legUpperB', 'legLowerB', 'armUpperB', 'armLowerB', 'legUpperF', 'legLowerF', 'torso', 'accessory', 'head', 'armUpperF', 'armLowerF'],
  neon_rusher: ['legUpperB', 'legLowerB', 'armUpperB', 'armLowerB', 'legUpperF', 'legLowerF', 'torso', 'head', 'armUpperF', 'armLowerF'],
  curator: ['legUpperB', 'legLowerB', 'armUpperB', 'armLowerB', 'back', 'legUpperF', 'legLowerF', 'torso', 'head', 'armUpperF', 'armLowerF', 'weapon'],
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
    if (kind === 'rin') return [0.93, 0.5];
    return [0.5, 0.5];
  }
  if (part === 'back') {
    if (kind === 'curator') return [0.5, 6 / 82];
    return [0.5, 0.5];
  }
  if (part === 'weapon') return [0.5, 6 / 118];
  return [0.5, 0.5];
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
  backImages: Phaser.GameObjects.Image[] = [];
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
      const img = scene.add.image(0, 0, rigTex(kind, def.part));
      const [ox, oy] = partOrigin(kind, def.part);
      img.setOrigin(ox, oy).setScale(0.5);
      this.images[def.key] = img;
      this.allImages.push(img);
      if (def.back) this.backImages.push(img);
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
    if (!flash) {
      for (const img of this.backImages) img.setTint(0xa8add4).setTintMode(Phaser.TintModes.MULTIPLY);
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
    const shF = add(shBase, mul(fw, 4));
    const shB = add(shBase, mul(fw, -4));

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

    // torso & head
    set('torso', hip.x, hip.y, lean);
    const neck = kind === 'curator' ? 6 : 5;
    const headPos = add(torsoTop, add(mul(up, neck), mul(fw, 1.5)));
    set('head', headPos.x, headPos.y, lean + deg(pose.headTilt));

    // accessories
    if (kind === 'rin') {
      const p = add(hip, add(mul(up, meta.torsoH * 0.84), mul(fw, -7)));
      set('accessory', p.x, p.y, deg(-pose.scarf + pose.lean * 0.4), true);
    } else if (kind === 'gilded') {
      const p = add(headPos, mul(up, -1));
      set('accessory', p.x, p.y, deg(pose.lean * 0.4 + pose.headTilt * 0.3), true);
    } else if (kind === 'spitter') {
      const p = add(hip, add(mul(up, meta.torsoH * 0.58), mul(fw, -meta.legW * 0.62 - 5)));
      set('back', p.x, p.y, lean, true);
    } else if (kind === 'curator') {
      const p = add(hip, add(mul(up, meta.torsoH * 0.16), mul(fw, -2)));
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
  text: string; x: number; y: number; vy: number; life: number; maxLife: number; color: string; size: number;
}
interface FlashFx {
  color: number; alpha: number; life: number; maxLife: number;
}

/** Global display scale for fighter rigs — makes silhouettes read better on the 1280×720 stage. */
const VISUAL_SCALE = 1.16;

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
  private mode: 'showcase' | 'combat' = 'showcase';
  private sim: CombatSim | null = null;
  private shakeEnabled = true;
  private clockMs = 0;

  private sparks: Spark[] = [];
  private rings: RingFx[] = [];
  private slashes: SlashFx[] = [];
  private floaterPool: Phaser.GameObjects.Text[] = [];
  private floaterUsed = new Set<Phaser.GameObjects.Text>();
  private floaters: Array<Floater & { obj?: Phaser.GameObjects.Text }> = [];
  private flashes: FlashFx[] = [];
  private drops: Array<{ x: number; y: number; len: number; speed: number; alpha: number }> = [];
  private dropRng: Rng = new Rng('neon-ink-rain');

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

    // floating text pool — quiet Sora numerals with a slim ink outline
    for (let i = 0; i < 20; i++) {
      const t = this.add.text(0, 0, '', {
        fontFamily: '"Sora", "Helvetica Neue", Arial, sans-serif',
        fontStyle: '600',
        fontSize: '20px',
        color: '#f1ece2',
        stroke: '#080c17',
        strokeThickness: 4,
      }).setOrigin(0.5, 0.5).setDepth(9010).setVisible(false);
      this.floaterPool.push(t);
    }

    // sparse, slow rain — texture rather than noise
    this.drops = [];
    for (let i = 0; i < 34; i++) {
      this.drops.push({
        x: this.dropRng.next() * (VIEW_W + 260) - 150,
        y: this.dropRng.next() * (VIEW_H + 80),
        len: 10 + this.dropRng.next() * 14,
        speed: 520 + this.dropRng.next() * 380,
        alpha: 0.05 + this.dropRng.next() * 0.09,
      });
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

  setShowcase(district: District, lit = true): void {
    this.mode = 'showcase';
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
        this.sparkBurst(x, zy, heavy ? 8 : 4, [col, COLORS.paper, COLORS.yellow], heavy ? 300 : 200, heavy ? 2.0 : 1.4);
        if (heavy) {
          this.addRing(x, y - 36, 18, 104, 200, COLORS.paper, 3);
          this.shake(ev.amount && ev.amount >= 14 ? 1.6 : 0.9, 90);
          this.flashes.push({ color: COLORS.white, alpha: 0.06, life: 60, maxLife: 60 });
        } else {
          this.shake(0.4, 45);
        }
        this.addFloater(String(ev.amount ?? ''), x + (Math.random() * 20 - 10), zy - 18, heavy ? '#f2d79a' : '#f1ece2', heavy ? 24 : 19);
        break;
      }
      case 'playerHit': {
        const col = COLORS.red;
        this.sparkBurst(x, y - 66, ev.heavy ? 10 : 6, [col, COLORS.paper, COLORS.magenta], 260, 1.9);
        this.addRing(x, y - 40, 18, 88, 200, col, 3);
        this.addFloater(`-${ev.amount ?? ''}`, x, y - 128, '#e88a96', 24);
        this.shake(ev.heavy ? 2.2 : 1.5, 140);
        this.flashes.push({ color: COLORS.red, alpha: 0.1, life: 140, maxLife: 140 });
        break;
      }
      case 'ko': {
        const col = enemyInkColor(ev.kind);
        const big = ev.elite || ev.kind === 'curator';
        this.addRing(x, y - 40, 20, big ? 150 : 96, 300, col, big ? 4 : 3);
        this.sparkBurst(x, y - 62, big ? 14 : 7, [col, COLORS.paper, COLORS.magenta], 300, 2.0);
        this.sparkBurst(x, y - 12, 5, [col, col, COLORS.ink], 190, 1.6, 0.67);
        if (ev.chroma) this.addFloater(`+${ev.chroma}`, x, y - 136, '#f2d79a', 17);
        this.shake(big ? 1.8 : 0.8, 120);
        break;
      }
      case 'swing': {
        const move = ev.move ?? 'jab';
        const dir = ev.dir ?? 1;
        const col = move === 'finisher' ? COLORS.yellow : move === 'cross' ? COLORS.cyan : COLORS.paper;
        const radius = move === 'finisher' ? 84 : move === 'cross' ? 70 : 60;
        const width = move === 'finisher' ? 8 : 5;
        this.slashes.push({
          x, y: y - 64, dir, radius, start: move === 'finisher' ? -1.25 : -0.8, end: move === 'finisher' ? 0.85 : 0.7,
          life: 140, maxLife: 140, color: col, width,
        });
        if (move === 'finisher') this.shake(0.5, 50);
        break;
      }
      case 'shockwave': {
        const r = ev.radius ?? 130;
        this.addRing(x, y - 30, 24, r + 16, 300, COLORS.yellow, 4);
        this.addRing(x, y - 30, 10, r * 0.8, 230, COLORS.paper, 2);
        this.shake(1.1, 100);
        break;
      }
      case 'burstStart': {
        this.addRing(x, y - 36, 16, 72, 240, COLORS.cyan, 3);
        this.addRing(x, y - 36, 8, 112, 260, COLORS.magenta, 2);
        break;
      }
      case 'burst': {
        const r = ev.radius ?? 150;
        this.addRing(x, y - 28, 24, r + 24, 320, COLORS.magenta, 5);
        this.addRing(x, y - 28, 16, r * 0.82, 270, COLORS.cyan, 3);
        this.addRing(x, y - 28, 10, r * 0.55, 210, COLORS.paper, 2);
        this.sparkBurst(x, y - 44, 16, [COLORS.magenta, COLORS.cyan, COLORS.yellow, COLORS.paper], 400, 2.2);
        this.flashes.push({ color: COLORS.magenta, alpha: 0.08, life: 120, maxLife: 120 });
        this.shake(1.8, 160);
        break;
      }
      case 'puddleBurst':
      case 'blast': {
        const r = ev.radius ?? 80;
        const col = ev.type === 'puddleBurst' ? COLORS.cyan : ev.kind === 'glob' ? COLORS.green : COLORS.magenta;
        this.addRing(x, y - 22, 16, r + 12, 230, col, 3);
        this.sparkBurst(x, y - 30, 8, [col, COLORS.paper, col], 250, 1.8);
        this.shake(0.8, 80);
        break;
      }
      case 'mark': {
        this.addFloater('MARK', x, y - 112, '#e89ab0', 15);
        this.sparkBurst(x, y - 56, 3, [COLORS.magenta, COLORS.paper], 120, 1.2);
        break;
      }
      case 'markBurst': {
        this.addRing(x, y - 50, 12, 68, 180, COLORS.magenta, 2);
        this.addFloater('CRIT', x, y - 148, '#e89ab0', 19);
        break;
      }
      case 'heal': {
        this.addFloater(`+${ev.amount ?? 5}`, x, y - 130, '#a8dcc4', 20);
        this.sparkBurst(x, y - 70, 5, [COLORS.green, COLORS.paper], 110, 1.4, -0.3);
        break;
      }
      case 'shieldAbsorb': {
        this.addFloater('GUARD', x, y - 128, '#9ce6ff', 17);
        break;
      }
      case 'shieldBreak': {
        this.addRing(x, y - 52, 20, 72, 180, COLORS.cyan, 3);
        break;
      }
      case 'secondWind': {
        this.addRing(x, y - 30, 20, 160, 400, COLORS.yellow, 4);
        this.addRing(x, y - 30, 10, 104, 300, COLORS.paper, 2);
        this.addFloater('SECOND WIND', x, y - 146, '#f2d79a', 24);
        this.flashes.push({ color: COLORS.yellow, alpha: 0.1, life: 180, maxLife: 180 });
        this.shake(1.6, 160);
        break;
      }
      case 'stainTick': {
        this.addFloater(String(ev.amount ?? 2), x - 12 + Math.random() * 24, y - 92, '#a8dcc4', 15);
        break;
      }
      case 'bossSlam': {
        const r = ev.radius ?? 165;
        this.addRing(x, y - 26, 30, r + 26, 360, COLORS.magenta, 5);
        this.addRing(x, y - 26, 16, r, 300, COLORS.yellow, 3);
        this.sparkBurst(x, y - 18, 13, [COLORS.magenta, COLORS.yellow, COLORS.paper], 380, 2.2, 0.8);
        this.shake(2.2, 190);
        this.flashes.push({ color: COLORS.magenta, alpha: 0.08, life: 120, maxLife: 120 });
        break;
      }
      case 'bossPhase': {
        this.addRing(x, y - 40, 30, 220, 480, COLORS.magenta, 5);
        this.addRing(x, y - 40, 20, 150, 400, COLORS.yellow, 3);
        this.addFloater('PHASE 2', x, y - 270, '#e89ab0', 32);
        this.flashes.push({ color: COLORS.magenta, alpha: 0.12, life: 240, maxLife: 240 });
        this.shake(2.4, 240);
        break;
      }
      case 'bossDown':
      case 'roomClear': {
        this.flashes.push({ color: COLORS.paper, alpha: 0.1, life: 260, maxLife: 260 });
        this.addRing(x, y - 40, 30, 280, 500, COLORS.yellow, 4);
        this.shake(1.8, 220);
        break;
      }
      case 'bossWallHit': {
        this.shake(1.8, 140);
        this.sparkBurst(x, y - 60, 8, [COLORS.yellow, COLORS.paper, COLORS.magenta], 260, 2.0);
        break;
      }
      case 'bossRain': {
        this.addFloater('PAINT RAIN', 840, 150, '#e89ab0', 24);
        this.shake(0.8, 120);
        break;
      }
      case 'playerDown': {
        this.flashes.push({ color: COLORS.red, alpha: 0.14, life: 360, maxLife: 360 });
        this.shake(2.4, 260);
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
        gravity: 900 * gravity,
        life: 220 + Math.random() * 200,
        maxLife: 420,
        size: (1.8 + Math.random() * 2.2) * size,
        color: colors[Math.floor(Math.random() * colors.length)]!,
        kind: Math.random() < 0.32 ? 'streak' : 'dot',
      });
    }
    if (this.sparks.length > 150) this.sparks.splice(0, this.sparks.length - 150);
  }

  private addRing(x: number, y: number, radius: number, maxRadius: number, lifeMs: number, color: number, width: number): void {
    this.rings.push({ x, y, radius, maxRadius, life: lifeMs, maxLife: lifeMs, color, width });
  }

  private addFloater(text: string, x: number, y: number, color: string, size: number): void {
    this.floaters.push({ text, x, y, vy: -58, life: 760, maxLife: 760, color, size });
  }

  // ── per-frame rendering ──────────────────────────────────────────────────

  private renderVisuals(dt: number): void {
    const sim = this.sim;

    // background cross-fade
    this.litAlpha += (this.targetLit - this.litAlpha) * Math.min(1, dt / 180);
    const flicker = 0.96 + Math.sin(this.clockMs * 0.0032 + this.district) * 0.02 + Math.sin(this.clockMs * 0.011) * 0.015;
    // Once fully lit, drop the drained base layer entirely (halves full-screen overdraw in menus).
    const fullyLit = this.litAlpha >= 0.992;
    this.bgBase.setVisible(!fullyLit);
    this.bgLit.setAlpha(fullyLit ? 1 : Math.max(0, Math.min(1, this.litAlpha * flicker)));
    const driftX = Math.sin(this.clockMs * 0.00023) * 5;
    this.bgBase.x = driftX;
    this.bgLit.x = driftX;

    this.groundFx.clear();
    this.airFx.clear();

    // update + draw effects & rain first
    this.updateAndDrawTransient(dt);
    this.drawRain(dt);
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
      id: -7, kind: 'rin', x: 1010, y: 604, z: 0, facing: -1, scale: 1.28, radius: 24,
      hp: 100, maxHp: 100, state: 'idle', stateMs: 0, attackId: null, attackT: 0, moving: false,
      flashMs: 0, dead: false, deathMs: 0, invulnMs: 0, markedMs: 0, stainStacks: 0, shield: 0,
      armor: false, elite: false, isBoss: false,
    };
    this.showcaseActor.update(fake, 16.7, this.clockMs);
    // soft, quiet ground ring under the hero
    this.groundFx.fillStyle(COLORS.cyan, 0.045);
    this.groundFx.fillEllipse(fake.x, fake.y + 4, 140, 26);
    this.groundFx.lineStyle(1.5, COLORS.cyan, 0.2);
    this.groundFx.strokeEllipse(fake.x, fake.y + 4, 140, 26);
  }

  // ── ground layer ─────────────────────────────────────────────────────────

  private drawGroundLayer(sim: CombatSim): void {
    const g = this.groundFx;
    const pulse = 0.5 + 0.5 * Math.sin(this.clockMs * 0.012);

    // player ground ring for readability — one slim line
    const p = sim.player;
    if (!p.dead && p.z < 20) {
      g.lineStyle(1.5, COLORS.cyan, 0.26);
      g.strokeEllipse(p.x, p.y + 3, 68, 16);
      g.lineStyle(1, COLORS.cyan, 0.09);
      g.strokeEllipse(p.x, p.y + 3, 82, 21);
    }

    // lingering paint zones
    for (const z of sim.zones) this.drawZone(g, z, pulse);

    // timed blasts (warnings / puddles)
    for (const b of sim.blasts) this.drawBlastMarker(g, b, pulse);

    // attack telegraphs for enemies
    for (const e of sim.enemies) {
      if (e.dead) continue;
      if (e.state === 'attack' && e.attack && e.attack.t < e.attack.def.startup) {
        this.drawTelegraph(g, e, e.attack.id, e.attack.def.startup, e.attack.t, pulse);
      } else if (e.state === 'phase') {
        g.lineStyle(2, COLORS.magenta, 0.22 + 0.16 * pulse);
        g.strokeEllipse(e.x, e.y + 4, 182 + pulse * 16, 50 + pulse * 4);
      }
    }
  }

  private drawZone(g: Phaser.GameObjects.Graphics, z: PaintZone, pulse: number): void {
    const rx = z.radius;
    const ry = z.radius * 0.43;
    const a = Math.min(1, z.msLeft / 350);
    g.fillStyle(COLORS.magenta, 0.07 * a + 0.02);
    g.fillEllipse(z.x, z.y, rx * 2, ry * 2);
    g.lineStyle(2, COLORS.cyan, 0.42 * a);
    g.strokeEllipse(z.x, z.y, rx * 2, ry * 2);
    // two quiet paint pools instead of a field of blotches
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2 + this.clockMs * 0.0006;
      const rr = 0.28 + 0.12 * ((i * 37) % 10) / 10;
      g.fillStyle(i % 2 === 0 ? COLORS.magenta : COLORS.cyan, (0.12 + 0.05 * pulse) * a);
      g.fillEllipse(z.x + Math.cos(ang) * rx * rr, z.y + Math.sin(ang) * ry * rr, rx * 0.3, ry * 0.3);
    }
  }

  private drawBlastMarker(g: Phaser.GameObjects.Graphics, b: TimedBlast, pulse: number): void {
    const isPlayer = b.source === 'player';
    const col = isPlayer ? COLORS.cyan : b.kind === 'glob' ? COLORS.green : COLORS.magenta;
    const progress = Math.min(1, b.elapsedMs / b.delayMs);
    const rx = b.radius;
    const ry = b.radius * 0.43;
    g.fillStyle(col, isPlayer ? 0.05 + 0.04 * pulse : 0.06 + 0.08 * progress);
    g.fillEllipse(b.x, b.y, rx * 2, ry * 2);
    g.lineStyle(2, col, isPlayer ? 0.42 : 0.42 + 0.3 * progress);
    g.strokeEllipse(b.x, b.y, rx * 2, ry * 2);
    if (!isPlayer) {
      // shrinking inner ring: fills as the blast approaches
      const inner = 1 - progress * 0.94;
      g.lineStyle(1.5, COLORS.paper, 0.28 + 0.3 * progress);
      g.strokeEllipse(b.x, b.y, rx * 2 * inner, ry * 2 * inner);
      // crosshair ticks
      g.lineStyle(1.5, col, 0.7);
      g.lineBetween(b.x - 7, b.y, b.x + 7, b.y);
      g.lineBetween(b.x, b.y - 4, b.x, b.y + 4);
    } else {
      g.fillStyle(col, 0.1 + 0.06 * pulse);
      g.fillEllipse(b.x, b.y, rx * 2 * (0.35 + 0.5 * progress), ry * 2 * (0.35 + 0.5 * progress));
    }
  }

  private drawTelegraph(g: Phaser.GameObjects.Graphics, e: Fighter, moveId: string, startup: number, t: number, pulse: number): void {
    const k = Math.min(1, t / startup);
    const def = COMBAT_MOVES[moveId];
    if (!def) return;
    // Restrained fill, but a firm outline: readability is never sacrificed for calm.
    const alpha = 0.08 + 0.13 * k + 0.03 * pulse;
    const dir = e.facing;
    const drawRectWarn = (cx: number, cy: number, w: number, h: number, col: number): void => {
      g.fillStyle(col, alpha);
      g.fillRect(cx - w / 2, cy - h / 2, w, h);
      g.lineStyle(2.5, col, 0.52 + 0.32 * k);
      g.strokeRect(cx - w / 2, cy - h / 2, w, h);
      // progress fill
      g.fillStyle(col, 0.09 + 0.12 * k);
      g.fillRect(cx - w / 2, cy - h / 2, w * k, h);
    };
    const drawEllipseWarn = (cx: number, cy: number, rx: number, ry: number, col: number): void => {
      g.fillStyle(col, alpha);
      g.fillEllipse(cx, cy, rx * 2, ry * 2);
      g.lineStyle(2.5, col, 0.52 + 0.32 * k);
      g.strokeEllipse(cx, cy, rx * 2, ry * 2);
      g.fillStyle(col, 0.09 + 0.11 * k);
      g.fillEllipse(cx, cy, rx * 2 * k, ry * 2 * k);
      // direction arrow
      g.fillStyle(col, 0.82);
      const ax = cx + dir * rx * 0.55;
      const ay = cy;
      g.fillTriangle(ax + dir * 12, ay, ax - dir * 5, ay - 7, ax - dir * 5, ay + 7);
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
      const topY = e.y - e.z - height - 18;
      const w = e.isBoss ? 84 : e.elite ? 46 : 36;

      // slim health bar (skip boss: HUD has the big one)
      if (!e.isBoss && (e.hp < e.maxHp || e.elite)) {
        const x = e.x - w / 2;
        g.fillStyle(COLORS.ink, 0.62);
        g.fillRect(x - 1, topY - 1, w + 2, 6);
        g.fillStyle(e.elite ? COLORS.yellow : COLORS.magenta, 0.95);
        g.fillRect(x, topY, Math.max(0, w * (e.hp / e.maxHp)), 4);
      }
      // marked icon
      if (e.markedMs > 0) {
        const my = topY - 16 - Math.sin(this.clockMs * 0.008) * 2;
        const s = 9;
        g.fillStyle(COLORS.magenta, 0.95);
        g.fillTriangle(e.x, my - s, e.x + s * 0.8, my, e.x, my + s);
        g.fillTriangle(e.x, my - s, e.x - s * 0.8, my, e.x, my + s);
        g.fillStyle(COLORS.paper, 1);
        g.fillTriangle(e.x, my - s * 0.42, e.x + s * 0.34, my, e.x - s * 0.34, my);
        g.fillTriangle(e.x, my + s * 0.42, e.x + s * 0.34, my, e.x - s * 0.34, my);
      }
      // stain dots — a compact arc of small pips
      if (e.stainStacks > 0) {
        for (let i = 0; i < Math.min(e.stainStacks, 6); i++) {
          const ang = (i / 6) * Math.PI * 2 + this.clockMs * 0.0014;
          g.fillStyle(i % 2 === 0 ? COLORS.green : COLORS.violet, 0.65);
          g.fillCircle(e.x + Math.cos(ang) * 19, topY + 13 + Math.sin(ang) * 6, 2.3);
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
        // fading trail
        g.fillStyle(col, 0.16);
        g.fillTriangle(pr.x - dir * 24, sy - 15, pr.x - dir * 60, sy, pr.x - dir * 24, sy + 15);
        g.fillStyle(col, 0.86);
        g.fillTriangle(pr.x + dir * 22, sy, pr.x - dir * 12, sy - 20, pr.x - dir * 6, sy);
        g.fillTriangle(pr.x + dir * 22, sy, pr.x - dir * 12, sy + 20, pr.x - dir * 6, sy);
        g.fillStyle(COLORS.paper, 0.82);
        g.fillTriangle(pr.x + dir * 12, sy, pr.x - dir * 5, sy - 9, pr.x - dir * 1, sy);
        g.fillTriangle(pr.x + dir * 12, sy, pr.x - dir * 5, sy + 9, pr.x - dir * 1, sy);
      } else {
        const col = COLORS.green;
        g.lineStyle(2.5, col, 0.24);
        g.lineBetween(pr.x, sy, pr.x - pr.vx * 0.04, sy - pr.vy * 0.026);
        g.fillStyle(col, 0.92);
        g.fillCircle(pr.x, sy, 8);
        g.fillStyle(COLORS.paper, 0.82);
        g.fillCircle(pr.x - 2, sy - 2, 3);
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
        g.fillStyle(COLORS.green, 0.16);
        g.fillCircle(sx - 5, sy + 3, 11);
        g.fillStyle(COLORS.green, 0.96);
        g.fillCircle(sx, sy, 10);
        g.lineStyle(2, COLORS.ink, 0.7);
        g.strokeCircle(sx, sy, 10);
        g.fillStyle(COLORS.paper, 0.7);
        g.fillCircle(sx - 3, sy - 3, 2.8);
      } else if (b.kind === 'rain' && remaining <= 420) {
        const p = 1 - remaining / 420;
        const sy = -30 + (b.y - 14 + 30) * p;
        const sx = b.x;
        g.fillStyle(COLORS.magenta, 0.22);
        g.fillTriangle(sx, sy - 22, sx - 10, sy + 6, sx + 10, sy + 6);
        g.fillStyle(COLORS.magenta, 0.92);
        g.fillCircle(sx, sy, 8.5);
        g.fillStyle(COLORS.yellow, 0.75);
        g.fillCircle(sx - 2.5, sy - 2.5, 2.6);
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
    // slashes
    for (const s of this.slashes) {
      const k = 1 - s.life / s.maxLife;
      const alpha = (1 - k) * 0.58;
      const r = s.radius * (0.85 + 0.2 * k);
      const start = s.dir > 0 ? -s.end : Math.PI + s.start;
      const end = s.dir > 0 ? -s.start : Math.PI + s.end;
      g.lineStyle(s.width * (1 - k * 0.55), s.color, alpha);
      g.beginPath();
      g.arc(s.x, s.y, r, start, end, false);
      g.strokePath();
      g.lineStyle(Math.max(1.2, s.width * 0.3), COLORS.paper, alpha * 0.55);
      g.beginPath();
      g.arc(s.x, s.y, r, start, end, false);
      g.strokePath();
    }
    // rings
    for (const r of this.rings) {
      const k = 1 - r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - k, 2.4);
      const rad = r.radius + (r.maxRadius - r.radius) * ease;
      const alpha = (1 - k) * 0.55;
      g.lineStyle(Math.max(1, r.width * (1 - k * 0.7)), r.color, alpha);
      g.strokeCircle(r.x, r.y, rad);
      if (r.width > 3.5) {
        g.lineStyle(Math.max(1, r.width * 0.28), COLORS.paper, alpha * 0.4);
        g.strokeCircle(r.x, r.y, rad);
      }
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

  private drawRain(dt: number): void {
    const g = this.airFx;
    const count = this.district === 3 ? this.drops.length : this.district === 2 ? 26 : 18;
    const speedScale = this.district === 1 ? 0.72 : 1;
    const visibility = this.district === 1 ? 0.6 : 1;
    for (let i = 0; i < count; i++) {
      const d = this.drops[i]!;
      d.y += d.speed * speedScale * (dt / 1000);
      d.x -= d.speed * speedScale * 0.22 * (dt / 1000);
      if (d.y > VIEW_H + 30) {
        d.y = -40;
        d.x = this.dropRng.next() * (VIEW_W + 260) - 60;
      }
      if (d.x < -60) d.x += VIEW_W + 200;
      g.lineStyle(1.2, 0xbfd9ec, d.alpha * visibility);
      g.lineBetween(d.x, d.y, d.x - d.len * 0.2, d.y + d.len);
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
        free.setStroke('#080c17', 4);
        free.setVisible(true);
      }
      const k = f.life / f.maxLife;
      const pop = f.life > f.maxLife - 100 ? 1.16 - 0.16 * ((f.maxLife - f.life) / 100) : 1;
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
