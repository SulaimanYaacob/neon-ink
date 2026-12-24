/**
 * NEON INK pixel fighters.
 * LF2-style frame sheet: every frame is built from a compact side-view skeleton (IK legs, FK arms)
 * on an 80×80 cell (79×79 sprite area + 1 px transparent safety border), auto-outlined with a
 * 1 px ink line, then upscaled 2× nearest-neighbour to a 160×160 texture.
 * Characters keep seven distinct silhouettes and props: Rin bun+scarf, Dull hood+can-mallet,
 * Rusher crest+forearm blade, Spitter mask+tank+hose, Gilded pauldrons+cape+gauntlets,
 * Neon Rusher ribbon scarf+long blade, Curator halo+coat+giant roller.
 */
import type Phaser from 'phaser';
import type { EntityKind } from './combat';
import { PX, PixBuf, hex, registerCanvasTexture, shade, type RGB } from './pixelCore';

export type { RGB } from './pixelCore';

export type SpriteVariant = EntityKind | 'rin_flow' | 'rin_ink';
export type PixelAnim =
  | 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'flip' | 'land' | 'spawn'
  | 'jab' | 'cross' | 'finisher' | 'streak' | 'dive' | 'guard' | 'roll' | 'parry' | 'crit' | 'pickup' | 'guardBroken'
  | 'hurt' | 'launched' | 'down' | 'getup' | 'ko' | 'broken'
  | 'burst' | 'wave' | 'rising' | 'slam' | 'itemThrow'
  | 'swing' | 'throw' | 'bossSlam' | 'bossCharge' | 'bossRain' | 'phase';

/**
 * LF2-style sprite-sheet convention: every frame is an 80×80 cell containing a 79×79 sprite
 * area with a 1 px transparent safety border. Nothing is ever drawn on the outer ring, so cells
 * can sit edge-to-edge on a sheet without bleeding, and every fighter shares one ground anchor.
 */
export const PIXEL_W = 80;
export const PIXEL_H = 80;
export const PIXEL_GX = 40;
export const PIXEL_GY = 77;
/** Ground anchor inside the 80×80 cell, used as the display origin Y. */
export const PIXEL_ORIGIN_Y = PIXEL_GY / PIXEL_H;

export const PIXEL_ANIM_FRAMES: Record<PixelAnim, number> = {
  idle: 4, walk: 6, run: 6, jump: 1, fall: 1, flip: 4, land: 1, spawn: 3,
  jab: 3, cross: 3, finisher: 3, streak: 3, dive: 2, guard: 2, roll: 4, parry: 2, crit: 5, pickup: 4, guardBroken: 3,
  hurt: 1, launched: 1, down: 2, getup: 2, ko: 1, broken: 2,
  burst: 3, wave: 3, rising: 2, slam: 3, itemThrow: 2,
  swing: 3, throw: 3, bossSlam: 3, bossCharge: 3, bossRain: 3, phase: 2,
};

const COMMON: PixelAnim[] = ['idle', 'walk', 'run', 'jump', 'fall', 'land', 'spawn', 'pickup', 'hurt', 'launched', 'down', 'getup', 'ko'];
const RIN_EXTRA: PixelAnim[] = ['flip', 'jab', 'cross', 'finisher', 'streak', 'dive', 'guard', 'roll', 'parry', 'crit', 'guardBroken', 'burst', 'wave', 'rising', 'slam', 'itemThrow'];
const ENEMY_ANIMS: Record<Exclude<EntityKind, 'rin'>, PixelAnim[]> = {
  dull: ['swing', 'guardBroken'],
  rusher: ['streak', 'guardBroken'],
  spitter: ['throw', 'guardBroken'],
  gilded: ['swing', 'broken', 'guardBroken'],
  neon_rusher: ['streak', 'broken', 'guardBroken'],
  curator: ['swing', 'bossSlam', 'bossCharge', 'bossRain', 'phase', 'broken', 'guardBroken'],
};

export const SPRITE_VARIANTS: SpriteVariant[] = ['rin', 'rin_flow', 'rin_ink', 'dull', 'rusher', 'spitter', 'gilded', 'neon_rusher', 'curator'];

export function animsForVariant(v: SpriteVariant): PixelAnim[] {
  if (v === 'rin' || v === 'rin_flow' || v === 'rin_ink') return [...COMMON, ...RIN_EXTRA];
  return [...COMMON, ...ENEMY_ANIMS[v]];
}

export function baseKindOf(v: SpriteVariant): EntityKind {
  return v === 'rin_flow' || v === 'rin_ink' ? 'rin' : v;
}

export function pixelTextureKey(v: SpriteVariant, anim: PixelAnim, frame: number, rim = false): string {
  return `px_${v}_${anim}_${frame}${rim ? '_rim' : ''}`;
}

/** Display height (screen px) used for enemy health bars. */
export const PIXEL_HEIGHT: Record<EntityKind, number> = {
  rin: 98, dull: 94, rusher: 102, spitter: 96, gilded: 104, neon_rusher: 106, curator: 146,
};

// ── palettes & proportions ─────────────────────────────────────────────────

interface Pal {
  outline: RGB; skin: RGB; hair: RGB; top: RGB; topDark: RGB; sleeve: RGB; forearm: RGB; hand: RGB;
  pants: RGB; pantsDark: RGB; boots: RGB; sole: RGB; accent: RGB; accent2: RGB; visor: RGB;
  collar?: RGB; metal?: RGB; cuff?: RGB; tank?: RGB; tankDark?: RGB; trim?: RGB; scarf?: RGB; paper?: RGB;
}

function pal(parts: Record<string, string>): Pal {
  const out: Record<string, RGB> = {};
  for (const k of Object.keys(parts)) out[k] = hex(parts[k]!);
  return out as unknown as Pal;
}

const INK = '[8,12,23]' as const;

function makePal(s: Omit<Pal, 'outline'>, outline: RGB = [8, 12, 23]): Pal {
  return { outline, ...s };
}

const RIN_BASE: Omit<Pal, 'outline'> = {
  skin: hex('#efc6a6'), hair: hex('#171b2a'), top: hex('#58c3ce'), topDark: hex('#2f7e8b'),
  sleeve: hex('#58c3ce'), forearm: hex('#efc6a6'), hand: hex('#f1e4c8'),
  pants: hex('#1a2236'), pantsDark: hex('#111728'), boots: hex('#e28aa5'), sole: hex('#f1ece2'),
  accent: hex('#eb9cb5'), accent2: hex('#9ce6ff'), visor: hex('#eb9cb5'),
  collar: hex('#f1ece2'), scarf: hex('#e7c59b'),
};

interface CharSpec {
  variant: SpriteVariant;
  base: EntityKind;
  pal: Pal;
  legU: number; legL: number; armU: number; armL: number; torsoLen: number; torsoW: number; headR: number;
  armW: number; legW: number; hipSep: number; shoulderSep: number; handR: number;
  strideWalk: number; liftWalk: number; strideRun: number; liftRun: number; armSwing: number;
  walkArmF: [number, number]; walkArmB: [number, number]; idleArmF: [number, number]; idleArmB: [number, number];
  idleLean: number; walkLean: number; runLean: number; guardLean: number;
  weaponIdle: number; holdWeaponRun: boolean; scarfLen: number;
}

function spec(variant: SpriteVariant, p: Pal, s: Partial<CharSpec> & Pick<CharSpec, 'base' | 'legU' | 'legL' | 'armU' | 'armL' | 'torsoLen' | 'torsoW' | 'headR' | 'armW' | 'legW' | 'hipSep' | 'shoulderSep' | 'handR' | 'strideWalk' | 'liftWalk' | 'strideRun' | 'liftRun' | 'armSwing' | 'walkArmF' | 'walkArmB' | 'idleArmF' | 'idleArmB' | 'idleLean' | 'walkLean' | 'runLean'>): CharSpec {
  return {
    variant, pal: p, guardLean: 2, weaponIdle: 170, holdWeaponRun: false, scarfLen: 10,
    ...s,
  };
}

const SPECS: Record<SpriteVariant, CharSpec> = {
  rin: spec('rin', makePal(RIN_BASE), {
    base: 'rin', legU: 10.5, legL: 10.5, armU: 7.6, armL: 7.6, torsoLen: 14.5, torsoW: 9.6, headR: 4.9,
    armW: 3.4, legW: 4.2, hipSep: 2.0, shoulderSep: 4.2, handR: 2.2,
    strideWalk: 7.5, liftWalk: 5, strideRun: 11.5, liftRun: 9, armSwing: 26,
    walkArmF: [18, 30], walkArmB: [-12, 18], idleArmF: [34, 122], idleArmB: [-38, -14], idleLean: 4, walkLean: 5, runLean: 22,
  }),
  rin_flow: spec('rin_flow', makePal({
    ...RIN_BASE, top: hex('#63cfa8'), topDark: hex('#2f8067'), sleeve: hex('#63cfa8'),
    accent: hex('#a8dcc4'), accent2: hex('#9ce6ff'), visor: hex('#a8dcc4'),
    boots: hex('#3aa7c4'), sole: hex('#f1ece2'), scarf: hex('#dff4ea'),
  }), {
    base: 'rin', legU: 10.5, legL: 10.5, armU: 7.6, armL: 7.6, torsoLen: 14.5, torsoW: 9.4, headR: 4.9,
    armW: 3.3, legW: 4.0, hipSep: 2.0, shoulderSep: 4.2, handR: 2.2,
    strideWalk: 8, liftWalk: 5.5, strideRun: 12.5, liftRun: 10, armSwing: 30,
    walkArmF: [18, 30], walkArmB: [-12, 18], idleArmF: [38, 118], idleArmB: [-40, -16], idleLean: 6, walkLean: 6, runLean: 25,
  }),
  rin_ink: spec('rin_ink', makePal({
    ...RIN_BASE, top: hex('#d77f9d'), topDark: hex('#8d4a62'), sleeve: hex('#d77f9d'),
    accent: hex('#f2d79a'), accent2: hex('#eb9cb5'), visor: hex('#f2d79a'),
    boots: hex('#2a3352'), sole: hex('#eb9cb5'), scarf: hex('#f1e4c8'), collar: hex('#f2d79a'),
  }), {
    base: 'rin', legU: 10.5, legL: 10.5, armU: 7.6, armL: 7.6, torsoLen: 14.5, torsoW: 9.8, headR: 4.9,
    armW: 3.5, legW: 4.3, hipSep: 2.0, shoulderSep: 4.3, handR: 2.3,
    strideWalk: 7.5, liftWalk: 5, strideRun: 11.5, liftRun: 9, armSwing: 26,
    walkArmF: [18, 30], walkArmB: [-12, 18], idleArmF: [32, 120], idleArmB: [-36, -12], idleLean: 3, walkLean: 5, runLean: 21,
  }),
  dull: spec('dull', makePal({
    // Lifted slate-blue body so Dull reads against the navy night-market floor even in fighting light.
    skin: hex('#c3cce0'), hair: hex('#6d7c9f'), top: hex('#52628a'), topDark: hex('#34405f'),
    sleeve: hex('#52628a'), forearm: hex('#46557b'), hand: hex('#27314e'),
    pants: hex('#374463'), pantsDark: hex('#252f49'), boots: hex('#2b3552'), sole: hex('#f0a0b8'),
    accent: hex('#f0a0b8'), accent2: hex('#9ce6ff'), visor: hex('#f0a0b8'), metal: hex('#a4b0cc'),
  }), {
    base: 'dull', legU: 7, legL: 7.5, armU: 8.6, armL: 7.6, torsoLen: 14, torsoW: 13.6, headR: 6.2,
    armW: 5.6, legW: 5.6, hipSep: 3.2, shoulderSep: 6.6, handR: 3.7,
    strideWalk: 5.2, liftWalk: 3.2, strideRun: 8, liftRun: 5, armSwing: 16,
    walkArmF: [12, 18], walkArmB: [-12, 10], idleArmF: [16, 22], idleArmB: [-16, -8], idleLean: 5, walkLean: 6, runLean: 18,
  }),
  rusher: spec('rusher', makePal({
    skin: hex('#efc3a1'), hair: hex('#e697ad'), top: hex('#c97892'), topDark: hex('#8b4a62'),
    sleeve: hex('#c97892'), forearm: hex('#c97892'), hand: hex('#f1e4c8'), cuff: hex('#9ce6ff'),
    pants: hex('#1a2137'), pantsDark: hex('#101528'), boots: hex('#222a43'), sole: hex('#9ce6ff'),
    accent: hex('#9ce6ff'), accent2: hex('#eb9cb5'), visor: hex('#9ce6ff'), collar: hex('#f1e4c8'),
  }), {
    base: 'rusher', legU: 11, legL: 11.5, armU: 8.4, armL: 8.4, torsoLen: 14, torsoW: 8, headR: 4.3,
    armW: 3.0, legW: 3.5, hipSep: 1.8, shoulderSep: 3.7, handR: 2.1,
    strideWalk: 8.5, liftWalk: 6, strideRun: 13, liftRun: 10, armSwing: 32,
    walkArmF: [26, 46], walkArmB: [-22, 8], idleArmF: [55, 78], idleArmB: [-55, -35], idleLean: 12, walkLean: 12, runLean: 27,
  }),
  spitter: spec('spitter', makePal({
    skin: hex('#d7dccd'), hair: hex('#438c87'), top: hex('#33716d'), topDark: hex('#214c4b'),
    sleeve: hex('#33716d'), forearm: hex('#33716d'), hand: hex('#a8dcc4'),
    pants: hex('#263146'), pantsDark: hex('#192134'), boots: hex('#2c3850'), sole: hex('#a8dcc4'),
    accent: hex('#a8dcc4'), accent2: hex('#f1e4cf'), visor: hex('#a8dcc4'),
    paper: hex('#f1e4cf'), tank: hex('#a8dcc4'), tankDark: hex('#5e9b86'), metal: hex('#f1ece2'),
  }), {
    base: 'spitter', legU: 8.5, legL: 9, armU: 9, armL: 9, torsoLen: 14, torsoW: 9.4, headR: 4.9,
    armW: 3.3, legW: 3.8, hipSep: 2.2, shoulderSep: 4.3, handR: 2.4,
    strideWalk: 7, liftWalk: 4.5, strideRun: 9.5, liftRun: 6.5, armSwing: 18,
    walkArmF: [35, 60], walkArmB: [-10, 15], idleArmF: [65, 95], idleArmB: [-8, 18], idleLean: 13, walkLean: 14, runLean: 23,
  }),
  gilded: spec('gilded', makePal({
    skin: hex('#d9d3c4'), hair: hex('#d8b36d'), top: hex('#b58f4f'), topDark: hex('#7d6032'),
    sleeve: hex('#b58f4f'), forearm: hex('#b58f4f'), hand: hex('#20243a'), cuff: hex('#f2d79a'),
    pants: hex('#3a2f4d'), pantsDark: hex('#251f36'), boots: hex('#272038'), sole: hex('#f2d79a'),
    accent: hex('#eb9cb5'), accent2: hex('#f2d79a'), visor: hex('#eb9cb5'), metal: hex('#e8cd8f'), collar: hex('#f2d79a'),
  }), {
    base: 'gilded', legU: 9, legL: 9.5, armU: 9.6, armL: 8.6, torsoLen: 16.5, torsoW: 14.8, headR: 6.4,
    armW: 6.0, legW: 6.0, hipSep: 3.6, shoulderSep: 7.2, handR: 4.0,
    strideWalk: 5.8, liftWalk: 3.2, strideRun: 8.5, liftRun: 5, armSwing: 14,
    walkArmF: [16, 20], walkArmB: [-16, 10], idleArmF: [40, 35], idleArmB: [-42, -32], idleLean: 4, walkLean: 6, runLean: 18,
  }),
  neon_rusher: spec('neon_rusher', makePal({
    skin: hex('#efc3a1'), hair: hex('#283352'), top: hex('#283352'), topDark: hex('#141b30'),
    sleeve: hex('#283352'), forearm: hex('#283352'), hand: hex('#9ce6ff'), cuff: hex('#a8dcc4'),
    pants: hex('#171f35'), pantsDark: hex('#0d1324'), boots: hex('#9ce6ff'), sole: hex('#f1ece2'),
    accent: hex('#a8dcc4'), accent2: hex('#9ce6ff'), visor: hex('#a8dcc4'), collar: hex('#a8dcc4'), scarf: hex('#a8dcc4'),
  }), {
    base: 'neon_rusher', legU: 11.5, legL: 12, armU: 9, armL: 9, torsoLen: 14, torsoW: 8.4, headR: 4.4,
    armW: 3.1, legW: 3.6, hipSep: 1.8, shoulderSep: 3.9, handR: 2.2,
    strideWalk: 9, liftWalk: 6.5, strideRun: 13.5, liftRun: 10.5, armSwing: 34,
    walkArmF: [28, 48], walkArmB: [-24, 8], idleArmF: [50, 82], idleArmB: [-62, -45], idleLean: 16, walkLean: 15, runLean: 28,
  }),
  curator: spec('curator', makePal({
    skin: hex('#f1ece2'), hair: hex('#4b3a6c'), top: hex('#4b3a6c'), topDark: hex('#2d2248'),
    sleeve: hex('#4b3a6c'), forearm: hex('#4b3a6c'), hand: hex('#f1ece2'), cuff: hex('#f2d79a'),
    pants: hex('#221b37'), pantsDark: hex('#151024'), boots: hex('#1a142c'), sole: hex('#f2d79a'),
    accent: hex('#eb9cb5'), accent2: hex('#f2d79a'), visor: hex('#eb9cb5'), metal: hex('#f2d79a'),
    paper: hex('#f1ece2'), collar: hex('#f2d79a'), trim: hex('#eb9cb5'),
  }), {
    base: 'curator', legU: 13.5, legL: 13.5, armU: 10.2, armL: 10.6, torsoLen: 24, torsoW: 10.4, headR: 5.6,
    armW: 3.6, legW: 4.2, hipSep: 2.2, shoulderSep: 4.7, handR: 2.6,
    strideWalk: 8.5, liftWalk: 5, strideRun: 11.5, liftRun: 8, armSwing: 10,
    walkArmF: [46, 62], walkArmB: [-12, 10], idleArmF: [48, 68], idleArmB: [-16, 8], idleLean: 2, walkLean: 3, runLean: 11,
  }),
  // Curator keeps the weapon in the lead hand while running.
};
SPECS.curator.weaponIdle = 172;
SPECS.curator.holdWeaponRun = true;
SPECS.curator.scarfLen = 13;
SPECS.dull.weaponIdle = 76; // can-mallet rests forward on the ground
SPECS.dull.holdWeaponRun = false;
SPECS.neon_rusher.holdWeaponRun = true;
SPECS.rin.scarfLen = 9;
SPECS.rin_flow.scarfLen = 9;
SPECS.rin_ink.scarfLen = 9;
SPECS.neon_rusher.scarfLen = 13;

// Ensure legacy labels remain used (some tooling imports this palette name).
export const CHARACTER_PALETTE_HINT = { ink: INK, sample: pal({ c: '#58c3ce' }).top };

// ── pose model ─────────────────────────────────────────────────────────────

interface Pose {
  hipX: number;
  hipY: number;
  lean: number;
  footF: [number, number];
  footB: [number, number];
  armF: [number, number];
  armB: [number, number];
  scarf: number;
  weapon: number;
}

const GX = PIXEL_GX;
const GY = PIXEL_GY;

function baseHipY(s: CharSpec): number {
  return GY - 2 - (s.legU + s.legL) * 0.97;
}

function basePose(s: CharSpec): Pose {
  return {
    hipX: GX, hipY: baseHipY(s), lean: s.idleLean,
    footF: [GX + 4, GY - 3], footB: [GX - 5, GY - 3],
    armF: [s.idleArmF[0], s.idleArmF[1]], armB: [s.idleArmB[0], s.idleArmB[1]],
    scarf: 0, weapon: s.weaponIdle,
  };
}

function withPose(s: CharSpec, o: Partial<Pose>): Pose {
  return { ...basePose(s), ...o };
}

const TAU = Math.PI * 2;

/** Returns the pose for an animation frame. */
function poseFor(s: CharSpec, anim: PixelAnim, f: number): Pose {
  const b = basePose(s);
  const hip = baseHipY(s);
  const v = s.variant;
  let p: Pose;

  switch (anim) {
    case 'idle': {
      const bob = [0, 1, 0, 0][f] ?? 0;
      const sway = [0, 2, 3, 1][f] ?? 0;
      p = {
        ...b, hipY: hip + bob, lean: s.idleLean + (bob ? 0.5 : 0),
        armF: [b.armF[0] + sway * 0.4, b.armF[1] + sway * 0.5],
        armB: [b.armB[0] - sway * 0.4, b.armB[1] + sway * 0.4],
        scarf: [0.04, 0.1, 0.16, 0.08][f] ?? 0.05,
        weapon: s.weaponIdle + (bob ? 2 : 0),
      };
      break;
    }
    case 'walk': {
      const ph = (f / 6) * TAU;
      const c = Math.cos(ph); const sn = Math.sin(ph);
      p = {
        ...b,
        hipY: hip - 0.3 + 0.6 * Math.abs(c),
        lean: s.walkLean,
        footF: [GX + c * s.strideWalk, GY - 3 - Math.max(0, sn) * s.liftWalk],
        footB: [GX - c * s.strideWalk, GY - 3 - Math.max(0, -sn) * s.liftWalk],
        armF: [s.walkArmF[0] - c * s.armSwing, s.walkArmF[1] + Math.max(0, -c) * s.armSwing * 0.5],
        armB: [s.walkArmB[0] + c * s.armSwing, s.walkArmB[1] + Math.max(0, c) * s.armSwing * 0.5],
        scarf: 0.18 + 0.08 * Math.abs(c),
        weapon: s.holdWeaponRun ? s.weaponIdle : s.weaponIdle - 6,
      };
      break;
    }
    case 'run': {
      const ph = (f / 6) * TAU;
      const c = Math.cos(ph); const sn = Math.sin(ph);
      const pumpF: [number, number] = s.holdWeaponRun
        ? [50, 70]
        : [42 - c * 58, 78 + Math.max(0, -c) * 38];
      const pumpB: [number, number] = s.holdWeaponRun
        ? [30 + c * 50, 80 + Math.max(0, c) * 35]
        : [42 + c * 58, 78 + Math.max(0, c) * 38];
      p = {
        ...b,
        hipX: GX + 1.5,
        hipY: hip + 2 - 1.4 * Math.abs(sn),
        lean: s.runLean,
        footF: [GX + 1 + c * s.strideRun, GY - 4 - Math.max(0, sn) * s.liftRun],
        footB: [GX + 1 - c * s.strideRun, GY - 4 - Math.max(0, -sn) * s.liftRun],
        armF: pumpF, armB: pumpB,
        scarf: 1,
        weapon: s.holdWeaponRun ? 140 : s.weaponIdle - 22,
      };
      break;
    }
    case 'jump': {
      p = {
        ...b, hipY: hip - 3, lean: s.idleLean + 4,
        footF: [GX + 5, GY - 10], footB: [GX - 5, GY - 6],
        armF: [68, 102], armB: [-46, -22], scarf: 0.55, weapon: s.holdWeaponRun ? 150 : s.weaponIdle - 14,
      };
      break;
    }
    case 'fall': {
      p = {
        ...b, hipY: hip - 1, lean: s.idleLean,
        footF: [GX + 6, GY - 5], footB: [GX - 6, GY - 3],
        armF: [86, 66], armB: [-66, -36], scarf: 0.65, weapon: s.holdWeaponRun ? 148 : s.weaponIdle - 10,
      };
      break;
    }
    case 'flip': {
      p = {
        ...b, hipY: hip + 1, lean: 22,
        footF: [GX + 5, GY - 14], footB: [GX - 4, GY - 12],
        armF: [102, 128], armB: [-102, -126], scarf: 0.4, weapon: s.holdWeaponRun ? 150 : s.weaponIdle - 30,
      };
      break;
    }
    case 'land': {
      p = {
        ...b, hipY: hip + 6, lean: s.idleLean + 9,
        footF: [GX + 7, GY - 3], footB: [GX - 7, GY - 3],
        armF: [46, 62], armB: [-32, 8], scarf: 0.08,
      };
      break;
    }
    case 'guard': {
      const bob = f === 1 ? 1 : 0;
      p = {
        ...b, hipY: hip + 2 + bob, lean: s.guardLean,
        footF: [GX + 5, GY - 3], footB: [GX - 6, GY - 3],
        armF: [70, 118], armB: [50, 108], scarf: 0.05,
        weapon: s.holdWeaponRun ? s.weaponIdle + 4 : s.weaponIdle,
      };
      break;
    }
    case 'hurt': {
      p = {
        ...b, hipX: GX - 2, hipY: hip + 1, lean: -18,
        footF: [GX + 3, GY - 3], footB: [GX - 7, GY - 3],
        armF: [95, 112], armB: [60, 96], scarf: 0.3, weapon: s.weaponIdle - 25,
      };
      break;
    }
    case 'launched': {
      p = {
        ...b, hipX: GX - 3, hipY: GY - 24, lean: -42,
        footF: [GX + 11, GY - 13], footB: [GX + 3, GY - 5],
        armF: [128, 148], armB: [-80, -44], scarf: 1, weapon: s.weaponIdle - 40,
      };
      break;
    }
    case 'down': {
      p = {
        ...b, hipX: GX - 11, hipY: GY - (f === 0 ? 6 : 4), lean: f === 0 ? 76 : 84,
        footF: [GX - 18, GY - 3], footB: [GX - 24, GY - 3],
        armF: [78, 104], armB: [-82, -104], scarf: 0.08, weapon: s.weaponIdle + 70,
      };
      break;
    }
    case 'ko': {
      p = {
        ...b, hipX: GX - 12, hipY: GY - 4, lean: 86,
        footF: [GX - 19, GY - 3], footB: [GX - 25, GY - 3],
        armF: [84, 100], armB: [-86, -100], scarf: 0.04, weapon: s.weaponIdle + 72,
      };
      break;
    }
    case 'getup': {
      const k = f === 0 ? 0 : 1;
      p = k === 0
        ? {
          ...b, hipX: GX - 4, hipY: hip + 10, lean: 34,
          footF: [GX + 6, GY - 3], footB: [GX - 7, GY - 3],
          armF: [38, 76], armB: [-36, 28], scarf: 0.1,
        }
        : {
          ...b, hipX: GX - 1, hipY: hip + 5, lean: 18,
          footF: [GX + 5, GY - 3], footB: [GX - 6, GY - 3],
          armF: [36, 98], armB: [-32, 20], scarf: 0.1,
        };
      break;
    }
    case 'roll': {
      p = {
        ...b, hipX: GX, hipY: hip + 10, lean: 38,
        footF: [GX + 5, GY - 12], footB: [GX - 3, GY - 10],
        armF: [72, 128], armB: [60, 120], scarf: 0.2, weapon: s.weaponIdle,
      };
      break;
    }
    case 'parry': {
      // Crisp deflect: front forearm snaps up and across, body stays compact behind it.
      const k = f === 0 ? 0 : 1;
      p = {
        ...b, hipY: hip + 1, lean: -4 + k * 3,
        footF: [GX + 6, GY - 3], footB: [GX - 6, GY - 3],
        armF: [92 + k * 6, 42 - k * 8], armB: [44, 112 - k * 8],
        scarf: 0.35, weapon: s.weaponIdle + 24,
      };
      break;
    }
    case 'guardBroken': {
      // Off-balance, arms flung wide, guard blown open. Vulnerable and readable.
      const k = [0, 1, 2][f] ?? 0;
      const sway = [-3, 3, 1][k]!;
      const lean = [-16, 18, 8][k]!;
      p = {
        ...b, hipX: GX + sway, hipY: hip + [2, 5, 3][k]!, lean,
        footF: [GX + [7, 4, 6][k]!, GY - 3], footB: [GX - [8, 10, 7][k]!, GY - 3],
        armF: ([[118, 96], [58, 24], [80, 64]] as Array<[number, number]>)[k]!,
        armB: ([[-88, -52], [-110, -86], [-70, -34]] as Array<[number, number]>)[k]!,
        scarf: [0.5, 0.2, 0.35][k]!, weapon: s.weaponIdle + [44, -18, 22][k]!,
      };
      break;
    }
    case 'pickup': {
      // Crouch and reach a hand down to the item, then rise with it.
      const k = f;
      const crouch = [7, 10, 7, 2][k] ?? 0;
      p = {
        ...b, hipX: GX + (k >= 3 ? 0 : 1), hipY: hip + crouch, lean: [20, 26, 20, 9][k] ?? 10,
        footF: [GX + 5, GY - 3], footB: [GX - 6, GY - 3],
        armF: ([[62, 138], [72, 152], [84, 108], [68, 78]] as Array<[number, number]>)[k] ?? [68, 78],
        armB: ([[-28, 24], [-34, 10], [-30, 26], [-32, 12]] as Array<[number, number]>)[k] ?? [-32, 12],
        scarf: 0.08, weapon: s.weaponIdle + 18,
      };
      break;
    }
    case 'broken': {
      // Strong enemies only: dazed on one knee during a poise break.
      const k = f === 0 ? 0 : 1;
      if (v === 'curator') {
        // Tall boss needs a much deeper kneel and a planted roller to read as staggered, not lunging.
        p = {
          ...b, hipX: GX - 3 + k * 2, hipY: hip + 11 + k, lean: 34 - k * 10,
          footF: [GX + 9, GY - 3], footB: [GX - 9, GY - 3],
          armF: [52, 66 + k * 10], armB: [24, 42 - k * 8],
          scarf: 0.08, weapon: 44 + k * 6,
        };
      } else {
        p = {
          ...b, hipX: GX - 2 + k * 2, hipY: hip + 7 + k, lean: 20 - k * 8,
          footF: [GX + 7, GY - 3], footB: [GX - 8, GY - 3],
          armF: [34, 46 + k * 10], armB: [-26, 6 - k * 8],
          scarf: 0.12, weapon: s.weaponIdle + 56,
        };
      }
      break;
    }
    case 'spawn': {
      // Materialise out of a low ink pool.
      const k = f;
      p = {
        ...b, hipX: GX, hipY: hip + [14, 8, 3][k]!, lean: [30, 20, 10][k]!,
        footF: [GX + 5, GY - 3], footB: [GX - 6, GY - 3],
        armF: ([[46, 118], [52, 106], [44, 96]] as Array<[number, number]>)[k]!,
        armB: ([[-44, 10], [-42, 2], [-38, -10]] as Array<[number, number]>)[k]!,
        scarf: 0.12, weapon: s.weaponIdle + 26,
      };
      break;
    }
    default:
      p = b;
  }

  if (s.base === 'rin') return rinAttackPose(s, anim, f, p);
  switch (anim) {
    case 'streak': {
      if (v === 'neon_rusher') {
        // Neon Rusher: upright cross-body neon blade draw and slash.
        if (f === 0) p = withPose(s, { hipX: GX - 1, hipY: hip + 3, lean: 16, footF: [GX + 8, GY - 3], footB: [GX - 9, GY - 4], armF: [-54, -142], armB: [70, 112], scarf: 0.65, weapon: 212 });
        else if (f === 1) p = withPose(s, { hipX: GX + 5, hipY: hip + 1, lean: 32, footF: [GX + 14, GY - 7], footB: [GX - 12, GY - 4], armF: [100, 62], armB: [-100, -72], scarf: 1, weapon: 78 });
        else p = withPose(s, { hipX: GX + 2, hipY: hip + 2, lean: 16, footF: [GX + 9, GY - 3], footB: [GX - 8, GY - 3], armF: [76, 92], armB: [-50, -22], scarf: 0.5, weapon: 116 });
      } else {
        // Rusher: low shoulder-first elbow lunge, almost horizontal.
        if (f === 0) p = withPose(s, { hipX: GX - 2, hipY: hip + 4, lean: 34, footF: [GX + 8, GY - 3], footB: [GX - 11, GY - 4], armF: [10, 70], armB: [-60, -30], scarf: 0.65 });
        else if (f === 1) p = withPose(s, { hipX: GX + 6, hipY: hip + 2, lean: 46, footF: [GX + 15, GY - 8], footB: [GX - 14, GY - 5], armF: [96, 84], armB: [-88, -64], scarf: 1 });
        else p = withPose(s, { hipX: GX + 2, hipY: hip + 3, lean: 24, footF: [GX + 10, GY - 3], footB: [GX - 10, GY - 3], armF: [58, 78], armB: [-42, -12], scarf: 0.5 });
      }
      break;
    }
    case 'swing': {
      if (v === 'curator') {
        if (f === 0) p = withPose(s, { hipY: hip + 1, lean: -8, footF: [GX + 6, GY - 3], footB: [GX - 7, GY - 3], armF: [130, 150], armB: [-30, 20], weapon: 200, scarf: 0.1 });
        else if (f === 1) p = withPose(s, { hipX: GX + 4, hipY: hip + 3, lean: 22, footF: [GX + 9, GY - 3], footB: [GX - 9, GY - 3], armF: [88, 92], armB: [-60, -30], weapon: 82, scarf: 0.4 });
        else p = withPose(s, { hipX: GX + 2, hipY: hip + 1, lean: 8, armF: [64, 76], armB: [-24, 8], weapon: 120, scarf: 0.2 });
      } else if (v === 'gilded') {
        // Armoured two-fist ground slam — heavy, wide, and totally different from Dull's overhead mallet.
        if (f === 0) p = withPose(s, { hipY: hip, lean: -10, footF: [GX + 7, GY - 3], footB: [GX - 7, GY - 3], armF: [156, 178], armB: [148, 170], scarf: 0.1 });
        else if (f === 1) p = withPose(s, { hipX: GX + 3, hipY: hip + 7, lean: 26, footF: [GX + 10, GY - 3], footB: [GX - 10, GY - 3], armF: [60, 68], armB: [46, 58], scarf: 0.45 });
        else p = withPose(s, { hipX: GX + 1, hipY: hip + 3, lean: 12, footF: [GX + 8, GY - 3], footB: [GX - 8, GY - 3], armF: [42, 58], armB: [-18, 10], scarf: 0.2 });
      } else {
        // Dull: huge overhead two-handed mallet swing.
        if (f === 0) p = withPose(s, { hipX: GX - 2, hipY: hip + 2, lean: -12, footF: [GX + 5, GY - 3], footB: [GX - 7, GY - 3], armF: [148, 172], armB: [138, 164], weapon: 204, scarf: 0.1 });
        else if (f === 1) p = withPose(s, { hipX: GX + 4, hipY: hip + 4, lean: 26, footF: [GX + 9, GY - 3], footB: [GX - 9, GY - 3], armF: [80, 86], armB: [68, 78], weapon: 84, scarf: 0.45 });
        else p = withPose(s, { hipX: GX + 2, hipY: hip + 2, lean: 12, armF: [58, 86], armB: [42, 72], weapon: 112, scarf: 0.2 });
      }
      break;
    }
    case 'throw': {
      // Spitter: hunched underhand lob with tank recoil.
      if (f === 0) p = withPose(s, { hipX: GX - 1, hipY: hip + 5, lean: 22, footF: [GX + 5, GY - 3], footB: [GX - 7, GY - 3], armF: [-52, -8], armB: [52, 104], scarf: 0.1 });
      else if (f === 1) p = withPose(s, { hipX: GX + 3, hipY: hip + 1, lean: 2, footF: [GX + 8, GY - 3], footB: [GX - 7, GY - 3], armF: [104, 86], armB: [-38, 10], scarf: 0.4 });
      else p = withPose(s, { hipX: GX + 2, hipY: hip + 2, lean: -4, armF: [142, 116], armB: [-28, 18], scarf: 0.2 });
      break;
    }
    case 'bossSlam': {
      if (f === 0) p = withPose(s, { hipY: hip + 1, lean: -10, footF: [GX + 6, GY - 3], footB: [GX - 7, GY - 3], armF: [155, 170], armB: [120, 150], weapon: 210, scarf: 0.1 });
      else if (f === 1) p = withPose(s, { hipX: GX + 2, hipY: hip + 7, lean: 24, footF: [GX + 9, GY - 3], footB: [GX - 9, GY - 3], armF: [56, 38], armB: [30, 50], weapon: 64, scarf: 0.4 });
      else p = withPose(s, { hipX: GX + 1, hipY: hip + 3, lean: 10, armF: [58, 66], armB: [-10, 16], weapon: 120, scarf: 0.2 });
      break;
    }
    case 'bossCharge': {
      if (f === 0) p = withPose(s, { hipY: hip + 4, lean: 34, footF: [GX + 8, GY - 3], footB: [GX - 11, GY - 4], armF: [40, 70], armB: [-50, -20], weapon: 100, scarf: 0.8 });
      else if (f === 1) p = withPose(s, { hipX: GX + 5, hipY: hip + 2, lean: 44, footF: [GX + 14, GY - 8], footB: [GX - 14, GY - 5], armF: [92, 90], armB: [-76, -50], weapon: 86, scarf: 1 });
      else p = withPose(s, { hipX: GX + 2, hipY: hip + 3, lean: 24, armF: [60, 76], armB: [-30, 4], weapon: 110, scarf: 0.6 });
      break;
    }
    case 'bossRain': {
      if (f === 0) p = withPose(s, { lean: -8, armF: [150, 166], armB: [136, 158], weapon: 196, scarf: 0.2 });
      else if (f === 1) p = withPose(s, { hipX: GX + 2, lean: 10, armF: [104, 112], armB: [92, 106], weapon: 150, scarf: 0.5 });
      else p = withPose(s, { lean: 3, armF: [64, 76], armB: [-12, 12], weapon: 160, scarf: 0.25 });
      break;
    }
    case 'phase': {
      p = withPose(s, { hipY: hip - 1 + (f === 1 ? 1 : 0), lean: -10, footF: [GX + 8, GY - 3], footB: [GX - 8, GY - 3], armF: [132, 150], armB: [-130, -150], weapon: 184 + f * 6, scarf: 1 });
      break;
    }
    default: break;
  }
  return p;
}

/** Rin's full attack / special set (also reused for the Flow and Ink palette variants). */
function rinAttackPose(s: CharSpec, anim: PixelAnim, f: number, base: Pose): Pose {
  const b = base; const hip = baseHipY(s);
  const mk = (o: Partial<Pose>): Pose => ({ ...b, ...o });
  switch (anim) {
    case 'jab': {
      if (f === 0) return mk({ hipX: GX - 1, hipY: hip + 1, lean: s.idleLean - 2, armF: [16, 132], armB: s.idleArmB, scarf: 0.12 });
      if (f === 1) return mk({ hipX: GX + 3, hipY: hip + 1, lean: 12, footF: [GX + 7, GY - 3], footB: [GX - 6, GY - 3], armF: [88, 92], armB: [-36, -16], scarf: 0.4 });
      return mk({ hipX: GX + 1, hipY: hip + 1, lean: 8, armF: [56, 110], armB: [-34, -14], scarf: 0.2 });
    }
    case 'cross': {
      if (f === 0) return mk({ hipX: GX - 1, lean: -4, armB: [-24, 118], armF: [44, 112], scarf: 0.12 });
      if (f === 1) return mk({ hipX: GX + 4, hipY: hip + 1, lean: 16, footF: [GX + 7, GY - 3], footB: [GX - 6, GY - 3], armB: [86, 90], armF: [34, 118], scarf: 0.45 });
      return mk({ hipX: GX + 2, lean: 8, armB: [50, 100], armF: [34, 118], scarf: 0.22 });
    }
    case 'finisher': {
      if (f === 0) return mk({ hipX: GX - 2, hipY: hip + 2, lean: -6, armF: [40, 100], armB: [-30, 60], scarf: 0.12 });
      if (f === 1) return mk({ hipX: GX + 2, hipY: hip - 1, lean: -14, footF: [GX + 25, GY - 18], footB: [GX - 2, GY - 3], armF: [52, 82], armB: [-68, -24], scarf: 0.75 });
      return mk({ hipX: GX, hipY: hip + 1, lean: -2, footF: [GX + 12, GY - 7], footB: [GX - 4, GY - 3], armF: [36, 100], armB: [-38, 0], scarf: 0.3 });
    }
    case 'streak': {
      if (f === 0) return mk({ hipX: GX, hipY: hip + 3, lean: 30, footF: [GX + 8, GY - 3], footB: [GX - 10, GY - 4], armF: [-18, 52], armB: [40, 82], scarf: 0.7 });
      if (f === 1) return mk({ hipX: GX + 5, hipY: hip + 1, lean: 40, footF: [GX + 14, GY - 8], footB: [GX - 13, GY - 4], armF: [93, 94], armB: [-78, -52], scarf: 1 });
      return mk({ hipX: GX + 2, hipY: hip + 2, lean: 18, footF: [GX + 9, GY - 3], footB: [GX - 8, GY - 3], armF: [40, 62], armB: [-30, 10], scarf: 0.5 });
    }
    case 'dive': {
      const k = f === 0 ? 0 : 1;
      return mk({ hipX: GX + k, hipY: hip - 4, lean: 28 + k * 6, footF: [GX + 15 + k * 2, GY - 7 - k], footB: [GX - 8, GY - 13], armF: [-62, -34], armB: [52, 92], scarf: 0.9 });
    }
    case 'burst': {
      if (f === 0) return mk({ hipY: hip + 5, lean: 8, footF: [GX + 6, GY - 3], footB: [GX - 6, GY - 3], armF: [42, 130], armB: [32, 126], scarf: 0.1 });
      if (f === 1) return mk({ hipY: hip - 1, lean: -4, footF: [GX + 7, GY - 3], footB: [GX - 7, GY - 3], armF: [114, 106], armB: [-108, -100], scarf: 1 });
      return mk({ hipY: hip + 1, lean: 2, footF: [GX + 6, GY - 3], footB: [GX - 6, GY - 3], armF: [72, 102], armB: [-70, -52], scarf: 0.4 });
    }
    case 'wave': {
      if (f === 0) return mk({ hipX: GX - 1, lean: -6, armF: [-28, 110], armB: [22, 100], scarf: 0.15 });
      if (f === 1) return mk({ hipX: GX + 4, lean: 20, footF: [GX + 7, GY - 3], footB: [GX - 7, GY - 3], armF: [100, 95], armB: [-60, -30], scarf: 1 });
      return mk({ hipX: GX + 2, lean: 10, armF: [62, 72], armB: [-42, -18], scarf: 0.5 });
    }
    case 'rising': {
      if (f === 0) return mk({ hipY: hip + 5, lean: 10, armF: [30, 110], armB: [-30, 40], scarf: 0.1 });
      return mk({ hipX: GX + 1, hipY: hip - 6, lean: -6, footF: [GX + 5, GY - 8], footB: [GX - 5, GY - 4], armF: [155, 168], armB: [-42, 20], scarf: 0.8 });
    }
    case 'slam': {
      if (f === 0) return mk({ hipY: hip + 1, lean: -4, armF: [165, 175], armB: [154, 170], scarf: 0.1 });
      if (f === 1) return mk({ hipY: hip + 8, lean: 22, footF: [GX + 7, GY - 3], footB: [GX - 7, GY - 3], armF: [36, 22], armB: [-10, 16], scarf: 0.3 });
      return mk({ hipY: hip + 3, lean: 10, armF: [46, 60], armB: [-24, 16], scarf: 0.15 });
    }
    case 'itemThrow': {
      if (f === 0) return mk({ lean: -2, armF: [-56, 150], armB: [40, 80], scarf: 0.2 });
      return mk({ hipX: GX + 2, lean: 15, armF: [96, 92], armB: [-42, -18], scarf: 0.4 });
    }
    case 'crit': {
      // Crit Sweep: coil -> rising wind-up -> full 360° spin slash -> high follow-through -> settle.
      if (f === 0) return mk({ hipX: GX - 2, hipY: hip + 3, lean: -8, footF: [GX + 5, GY - 3], footB: [GX - 7, GY - 3], armF: [-58, 26], armB: [48, 112], scarf: 0.12 });
      if (f === 1) return mk({ hipX: GX, hipY: hip + 1, lean: 4, footF: [GX + 7, GY - 3], footB: [GX - 7, GY - 3], armF: [-98, -150], armB: [-78, -132], scarf: 0.5 });
      if (f === 2) return mk({ hipX: GX + 3, hipY: hip + 1, lean: 18, footF: [GX + 10, GY - 3], footB: [GX - 9, GY - 3], armF: [102, 96], armB: [-100, -96], scarf: 1 });
      if (f === 3) return mk({ hipX: GX + 4, hipY: hip + 2, lean: 10, footF: [GX + 11, GY - 3], footB: [GX - 9, GY - 3], armF: [138, 172], armB: [62, 104], scarf: 0.9 });
      return mk({ hipX: GX + 1, hipY: hip + 2, lean: 8, footF: [GX + 7, GY - 3], footB: [GX - 6, GY - 3], armF: [58, 82], armB: [-28, 12], scarf: 0.35 });
    }
    default:
      return base;
  }
}

// ── rasterising the skeleton ───────────────────────────────────────────────

function local(origin: { x: number; y: number }, fw: { x: number; y: number }, up: { x: number; y: number }, a: number, b: number): { x: number; y: number } {
  return { x: origin.x + fw.x * a + up.x * b, y: origin.y + fw.y * a + up.y * b };
}

function solveLeg(hip: { x: number; y: number }, target: [number, number], l1: number, l2: number): { knee: { x: number; y: number }; foot: { x: number; y: number } } {
  let dx = target[0] - hip.x; let dy = target[1] - hip.y;
  let d = Math.hypot(dx, dy);
  if (d < 0.001) { dx = 0.001; d = 0.001; }
  const maxD = l1 + l2 - 0.05;
  const ux = dx / d; const uy = dy / d;
  const dc = Math.min(d, maxD);
  const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const bx = hip.x + ux * a; const by = hip.y + uy * a;
  const px = -uy; const py = ux;
  const c1 = { x: bx + px * h, y: by + py * h };
  const c2 = { x: bx - px * h, y: by - py * h };
  const knee = dx < -1 ? (c1.y < c2.y ? c1 : c2) : (c1.x > c2.x ? c1 : c2);
  const foot = { x: hip.x + ux * dc, y: hip.y + uy * dc };
  return { knee, foot };
}

interface Joints {
  hip: { x: number; y: number };
  neck: { x: number; y: number };
  chest: { x: number; y: number };
  head: { x: number; y: number };
  shF: { x: number; y: number }; shB: { x: number; y: number };
  armF: { elbow: { x: number; y: number }; hand: { x: number; y: number } };
  armB: { elbow: { x: number; y: number }; hand: { x: number; y: number } };
  legF: { knee: { x: number; y: number }; foot: { x: number; y: number } };
  legB: { knee: { x: number; y: number }; foot: { x: number; y: number } };
  fw: { x: number; y: number }; up: { x: number; y: number };
}

function solveJoints(s: CharSpec, p: Pose): Joints {
  const r = (p.lean * Math.PI) / 180;
  const fw = { x: Math.cos(r), y: Math.sin(r) };
  const up = { x: Math.sin(r), y: -Math.cos(r) };
  const hip = { x: p.hipX, y: p.hipY };
  const neck = { x: hip.x + up.x * s.torsoLen, y: hip.y + up.y * s.torsoLen };
  const chest = { x: hip.x + up.x * s.torsoLen * 0.82, y: hip.y + up.y * s.torsoLen * 0.82 };
  const head = { x: neck.x + up.x * (s.headR * 0.86 + 1.0), y: neck.y + up.y * (s.headR * 0.86 + 1.0) };
  const shF = { x: chest.x + fw.x * s.shoulderSep, y: chest.y + fw.y * s.shoulderSep };
  const shB = { x: chest.x - fw.x * s.shoulderSep, y: chest.y - fw.y * s.shoulderSep };
  const arm = (sh: { x: number; y: number }, ang: [number, number]): { elbow: { x: number; y: number }; hand: { x: number; y: number } } => {
    const a1 = (ang[0] * Math.PI) / 180; const a2 = (ang[1] * Math.PI) / 180;
    const elbow = { x: sh.x + Math.sin(a1) * s.armU, y: sh.y + Math.cos(a1) * s.armU };
    const hand = { x: elbow.x + Math.sin(a2) * s.armL, y: elbow.y + Math.cos(a2) * s.armL };
    return { elbow, hand };
  };
  const hipF = { x: hip.x + fw.x * s.hipSep, y: hip.y + fw.y * s.hipSep + 1 };
  const hipB = { x: hip.x - fw.x * s.hipSep, y: hip.y - fw.y * s.hipSep + 1 };
  return {
    hip, neck, chest, head, shF, shB, fw, up,
    armF: arm(shF, p.armF), armB: arm(shB, p.armB),
    legF: solveLeg(hipF, p.footF, s.legU, s.legL),
    legB: solveLeg(hipB, p.footB, s.legU, s.legL),
  };
}

function drawScarf(buf: PixBuf, s: CharSpec, j: Joints, p: Pose, color: RGB, dark: RGB, len: number, width: number): void {
  const anchor = { x: j.shB.x - j.fw.x * 1.3, y: j.shB.y - j.fw.y * 1.3 + 1.5 };
  const st = p.scarf;
  const dx = -0.32 - st * 1.0;
  const dy = 0.9 - st * 0.96;
  const baseAng = Math.atan2(dy, dx);
  const L = len + st * 6;
  const drawTail = (ang: number, l: number, c: RGB, w: number): void => {
    const ex = anchor.x + Math.cos(ang) * l;
    const ey = anchor.y + Math.sin(ang) * l;
    const mx = anchor.x + Math.cos(ang) * l * 0.55 + Math.sin(ang) * (st > 0.5 ? 1.6 : 0.4);
    const my = anchor.y + Math.sin(ang) * l * 0.55 - Math.cos(ang) * (st > 0.5 ? 1.2 : 0.2);
    buf.line(anchor.x, anchor.y, mx, my, w, c);
    buf.line(mx, my, ex, ey, Math.max(1.6, w - 0.6), c);
  };
  drawTail(baseAng + 0.2, L * 0.82, dark, width);
  drawTail(baseAng - 0.08, L, color, width);
}

function drawTank(buf: PixBuf, s: CharSpec, j: Joints): void {
  const c = local(j.hip, j.fw, j.up, -(s.torsoW * 0.5 + 3.2), s.torsoLen * 0.62);
  const top = local(c, j.fw, j.up, 0, 5.4); const bot = local(c, j.fw, j.up, 0, -5.4);
  const tank = s.pal.tank ?? s.pal.accent; const dark = s.pal.tankDark ?? shade(tank, 0.3);
  buf.line(bot.x, bot.y, top.x, top.y, 7.6, tank);
  // dark band + cap
  const b1 = local(c, j.fw, j.up, -3.6, -0.8); const b2 = local(c, j.fw, j.up, 3.6, -0.8);
  buf.line(b1.x, b1.y, b2.x, b2.y, 1.4, dark);
  const cap = local(c, j.fw, j.up, 0, 6.1);
  buf.disc(cap.x, cap.y, 2.1, s.pal.metal ?? s.pal.sole);
  const hi = local(c, j.fw, j.up, -1.4, 2.6);
  buf.disc(hi.x, hi.y, 1.1, s.pal.sole);
}

function drawCoatTails(buf: PixBuf, s: CharSpec, j: Joints, p: Pose): void {
  const anchor = local(j.hip, j.fw, j.up, -(s.torsoW * 0.46), 0.5);
  const st = p.scarf;
  const dirx = -0.3 - st * 0.85; const diry = 0.88 - st * 0.42;
  const a = Math.atan2(diry, dirx);
  const L = 14 + st * 5;
  const tail = (ang: number, l: number, c: RGB, w: number): void => {
    const ex = anchor.x + Math.cos(ang) * l; const ey = anchor.y + Math.sin(ang) * l;
    buf.line(anchor.x, anchor.y, ex, ey, w, c);
  };
  tail(a + 0.16, L * 0.82, s.pal.topDark, 3.4);
  tail(a - 0.04, L, s.pal.hair, 3.6);
  tail(a - 0.04, L * 0.86, s.pal.trim ?? s.pal.accent, 1.1);
}

function drawHalo(buf: PixBuf, s: CharSpec, j: Joints): void {
  if (s.base !== 'curator') return;
  const c = { x: j.head.x - j.fw.x * 1.2 + j.up.x * 0.8, y: j.head.y - j.fw.y * 1.2 + j.up.y * 0.8 };
  const outer = s.headR + 5.2; const inner = s.headR + 2.5;
  buf.disc(c.x, c.y, outer, s.pal.metal ?? s.pal.accent);
  buf.disc(c.x, c.y, inner, null);
  // a single darker notch gives the ring some pixel weight
  const n = local(c, j.fw, j.up, outer - 0.9, 1.2);
  buf.disc(n.x, n.y, 0.9, s.pal.topDark);
}

/** Dull's signature: a dented paint-can mallet swung with both hands. */
function drawCanMallet(buf: PixBuf, s: CharSpec, hand: { x: number; y: number }, angleDeg: number): void {
  const r = (angleDeg * Math.PI) / 180;
  const dx = Math.sin(r); const dy = Math.cos(r);
  const px = -dy; const py = dx;
  const pal = s.pal;
  // handle from behind the grip through the can head
  buf.line(hand.x - dx * 5, hand.y - dy * 5, hand.x + dx * 12, hand.y + dy * 12, 2.2, pal.pantsDark);
  // Hard rectangular paint-can head (flat ends, reads as a can-mallet instead of a rounded paddle).
  const corner = (along: number, side: number): [number, number] => [
    hand.x + dx * along + px * side, hand.y + dy * along + py * side,
  ];
  buf.poly([corner(12, -5), corner(12, 5), corner(22, 5), corner(22, -5)], pal.metal ?? pal.sole);
  // top lid + bottom rim bands
  buf.line(hand.x + dx * 21 + px * -5, hand.y + dy * 21 + py * -5, hand.x + dx * 21 + px * 5, hand.y + dy * 21 + py * 5, 2.4, pal.accent2 ?? pal.sole);
  buf.line(hand.x + dx * 12.5 + px * -5, hand.y + dy * 12.5 + py * -5, hand.x + dx * 12.5 + px * 5, hand.y + dy * 12.5 + py * 5, 2.0, pal.pantsDark);
  // paint label band + drip
  buf.line(hand.x + dx * 17 + px * -4.4, hand.y + dy * 17 + py * -4.4, hand.x + dx * 17 + px * 4.4, hand.y + dy * 17 + py * 4.4, 3.0, pal.accent);
  buf.disc(hand.x + dx * 22.4, hand.y + dy * 22.4, 1.25, pal.accent2 ?? pal.sole);
}

/** Rusher's forearm scraper blade. */
function drawArmBlade(buf: PixBuf, s: CharSpec, elbow: { x: number; y: number }, hand: { x: number; y: number }, long: boolean): void {
  const pal = s.pal;
  let ux = hand.x - elbow.x; let uy = hand.y - elbow.y;
  const len = Math.hypot(ux, uy) || 1;
  ux /= len; uy /= len;
  if (!long) {
    // short bracer blade bolted to the forearm
    buf.line(elbow.x + ux * len * 0.45, elbow.y + uy * len * 0.45, hand.x + ux * 7.5, hand.y + uy * 7.5, 2.0, pal.accent);
    buf.line(hand.x + ux * 6.5, hand.y + uy * 6.5, hand.x + ux * 10.5, hand.y + uy * 10.5, 1.0, pal.sole);
    return;
  }
  buf.line(elbow.x + ux * 2, elbow.y + uy * 2, hand.x + ux * 3, hand.y + uy * 3, 2.6, pal.pantsDark);
  buf.line(hand.x + ux * 2, hand.y + uy * 2, hand.x + ux * 18, hand.y + uy * 18, 2.2, pal.accent2);
  buf.line(hand.x + ux * 5, hand.y + uy * 5, hand.x + ux * 16.5, hand.y + uy * 16.5, 1.0, pal.sole);
  const kx = -uy; const ky = ux;
  buf.line(hand.x + ux * 2 - kx * 2.4, hand.y + uy * 2 - ky * 2.4, hand.x + ux * 2 + kx * 2.4, hand.y + uy * 2 + ky * 2.4, 1.6, pal.metal ?? pal.sole);
}

/** Spitter's tank hose snaking up to the mask. */
function drawHose(buf: PixBuf, s: CharSpec, j: Joints): void {
  const pal = s.pal;
  const anchor = local(j.hip, j.fw, j.up, -(s.torsoW * 0.5 + 3.2), s.torsoLen * 0.62);
  const top = local(anchor, j.fw, j.up, 1.2, 5.6);
  const mid = local(j.neck, j.fw, j.up, -s.torsoW * 0.45, -1.6);
  const mask = local(j.head, j.fw, j.up, 3.2, -1.2);
  buf.line(top.x, top.y, mid.x, mid.y, 2.2, pal.pantsDark);
  buf.line(mid.x, mid.y, mask.x, mask.y, 2.2, pal.pantsDark);
  buf.line(top.x + 1, top.y + 1, mid.x + 1, mid.y + 1, 0.9, pal.tankDark ?? pal.accent);
}

/** Gilded's short heavy cape. */
function drawCape(buf: PixBuf, s: CharSpec, j: Joints, p: Pose): void {
  const pal = s.pal;
  const neckBack = local(j.chest, j.fw, j.up, -s.torsoW * 0.35, 1.6);
  const sway = p.scarf;
  const end = { x: neckBack.x - 14 - sway * 6, y: neckBack.y + 18 - sway * 2.5 };
  const mid = { x: neckBack.x - 8.6 - sway * 3, y: neckBack.y + 8 };
  buf.line(neckBack.x, neckBack.y, mid.x, mid.y, 7.6, pal.topDark);
  buf.line(mid.x, mid.y, end.x, end.y, 6.2, pal.topDark);
  buf.line(neckBack.x, neckBack.y + 1, end.x + 0.4, end.y - 1, 1.5, pal.metal ?? pal.accent);
  // hem stripe
  const hx = end.x + 1.5; const hy = end.y - 2.5;
  buf.line(hx - 1, hy, hx + 3.5, hy - 1.5, 1.6, pal.accent);
}

function drawRoller(buf: PixBuf, s: CharSpec, hand: { x: number; y: number }, angleDeg: number): void {
  const r = (angleDeg * Math.PI) / 180;
  const dx = Math.sin(r); const dy = Math.cos(r);
  // handle from slightly behind the hand to the roller head
  const hx = hand.x - dx * 4; const hy = hand.y - dy * 4;
  const tx = hand.x + dx * 21; const ty = hand.y + dy * 21;
  buf.line(hx, hy, tx, ty, 2.2, s.pal.pantsDark);
  // gold ferrule
  const fx = hand.x + dx * 16; const fy = hand.y + dy * 16;
  buf.disc(fx, fy, 2.2, s.pal.metal ?? s.pal.accent);
  // big flat roller perpendicular to the handle
  const px = -dy; const py = dx;
  const rx = hand.x + dx * 26; const ry = hand.y + dy * 26;
  buf.line(rx - px * 7.2, ry - py * 7.2, rx + px * 7.2, ry + py * 7.2, 5.2, s.pal.accent);
  buf.line(rx - px * 6.4 + dx * 1.2, ry - py * 6.4 + dy * 1.2, rx + px * 6.4 + dx * 1.2, ry + py * 6.4 + dy * 1.2, 1.2, s.pal.topDark);
  // highlight stripe
  buf.line(rx - px * 5.4 - dx * 1.0, ry - py * 5.4 - dy * 1.0, rx + px * 0.5 - dx * 1.0, ry + py * 0.5 - dy * 1.0, 1.1, s.pal.sole);
}

function drawHead(buf: PixBuf, s: CharSpec, j: Joints): void {
  const p = s.pal; const pos = j.head; const r = s.headR;
  const L = (a: number, b: number): { x: number; y: number } => local(pos, j.fw, j.up, a, b);
  const set = (pt: { x: number; y: number }, c: RGB): void => buf.set(pt.x, pt.y, c);
  switch (s.variant) {
    case 'rin':
    case 'rin_flow':
    case 'rin_ink': {
      // hair mass, face, bun + short ponytail, one eye
      const hairC = L(-0.5, 0.2);
      buf.disc(hairC.x, hairC.y, r + 0.4, p.hair);
      const faceC = L(0.9, -0.2);
      buf.disc(faceC.x, faceC.y, r - 0.65, p.skin);
      const bun = L(-2.0, r + 0.5);
      buf.disc(bun.x, bun.y, 2.15, p.hair);
      const tie = L(-2.3, r - 0.4); buf.disc(tie.x, tie.y, 1.15, p.accent);
      const tail0 = L(-2.8, r - 0.6); const tail1 = L(-r - 2.2, r - 2.8);
      buf.line(tail0.x, tail0.y, tail1.x, tail1.y, 2.0, p.hair);
      const eye = L(2.5, 0.25);
      buf.disc(eye.x, eye.y, 0.82, p.hair);
      // fringe sweep
      const fr0 = L(0.6, r - 0.6); const fr1 = L(2.8, r - 1.4);
      buf.line(fr0.x, fr0.y, fr1.x, fr1.y, 1.4, p.hair);
      // cheek accent pixel
      set({ x: eye.x + j.fw.x * 1.9, y: eye.y + j.fw.y * 1.9 + 0.6 }, shade(p.skin, 0.18));
      break;
    }
    case 'dull':
    case 'gilded': {
      const hoodC = s.variant === 'gilded' ? p.metal! : p.hair;
      const hoodD = s.variant === 'gilded' ? shade(p.metal!, 0.22) : shade(p.hair, 0.22);
      // square hood block
      const corners: Array<[number, number]> = [[-r, -r * 0.9], [r, -r * 0.9], [r, r * 0.9], [-r, r * 0.9]];
      buf.poly(corners.map(([a, b]) => { const q = L(a, b); return [q.x, q.y] as [number, number]; }), hoodC);
      // rear peak / crest
      if (s.variant === 'gilded') {
        const crest = [L(-r * 0.7, r * 0.65), L(-1.0, r * 1.85), L(1.4, r * 0.75)];
        buf.poly(crest.map((q) => [q.x, q.y] as [number, number]), p.accent2);
      } else {
        const peak = [L(-r * 0.75, r * 0.55), L(-r * 0.35, r * 1.5), L(r * 0.15, r * 0.78)];
        buf.poly(peak.map((q) => [q.x, q.y] as [number, number]), hoodD);
      }
      // dark face opening
      const fo = [L(-0.4, -r * 0.55), L(r * 0.88, -r * 0.55), L(r * 0.88, r * 0.5), L(-0.4, r * 0.5)];
      buf.poly(fo.map((q) => [q.x, q.y] as [number, number]), p.pantsDark);
      // visor slit with highlight
      const v0 = L(0.5, 0.45); const v1 = L(r - 0.5, 0.45);
      buf.line(v0.x, v0.y, v1.x, v1.y, 2.2, p.visor);
      const vh = L(0.9, 0.95);
      set(vh, p.sole);
      // hood rim highlight
      const rim0 = L(-r * 0.8, -r * 0.85); const rim1 = L(r * 0.7, -r * 0.85);
      buf.line(rim0.x, rim0.y, rim1.x, rim1.y, 1.1, s.variant === 'gilded' ? p.sole : hoodD);
      break;
    }
    case 'rusher':
    case 'neon_rusher': {
      const hood = s.variant === 'neon_rusher' ? p.top : p.hair;
      const accent = s.variant === 'neon_rusher' ? p.accent : p.hair;
      const baseC = L(-0.3, 0.1);
      buf.disc(baseC.x, baseC.y, r + 0.5, hood);
      // face (skin for Rusher, dark hood opening for Neon Rusher)
      const faceC = L(0.9, -0.25);
      buf.disc(faceC.x, faceC.y, r - 0.55, s.variant === 'neon_rusher' ? p.pantsDark : p.skin);
      // swept-back two-point crest
      const cr1 = [L(-0.8, r * 0.5), L(-r - 5.2, r * 1.75), L(0.4, r * 0.95)];
      buf.poly(cr1.map((q) => [q.x, q.y] as [number, number]), accent);
      const cr2 = [L(-1.2, r * 0.05), L(-r - 4.2, -r * 0.45), L(0.1, r * 0.55)];
      buf.poly(cr2.map((q) => [q.x, q.y] as [number, number]), shade(accent, 0.2));
      // framed visor
      const d0 = L(0.1, 0.55); const d1 = L(r + 0.3, 0.55);
      buf.line(d0.x, d0.y, d1.x, d1.y, 2.8, s.variant === 'neon_rusher' ? p.topDark : p.hair);
      const va0 = L(0.7, 0.7); const va1 = L(r + 0.1, 0.7);
      buf.line(va0.x, va0.y, va1.x, va1.y, 1.5, p.visor);
      set(L(r - 0.2, 1.1), p.sole);
      break;
    }
    case 'spitter': {
      const hoodC = L(-0.5, 0.3);
      buf.disc(hoodC.x, hoodC.y, r + 0.7, p.hair);
      const peak = [L(-r - 0.2, r * 0.25), L(-r - 1.2, r * 1.95), L(0.6, r * 0.95)];
      buf.poly(peak.map((q) => [q.x, q.y] as [number, number]), shade(p.hair, 0.14));
      // big paper mask
      const maskC = L(0.9, -0.25);
      buf.disc(maskC.x, maskC.y, r - 0.15, p.paper!);
      const e1 = L(1.4, 1.35); const e2 = L(3.5, 0.55);
      buf.disc(e1.x, e1.y, 1.15, p.accent);
      buf.disc(e2.x, e2.y, 1.1, p.accent);
      set(e1, p.pantsDark); set(e2, p.pantsDark);
      const m0 = L(1.9, -1.55); const m1 = L(4.1, -1.25);
      buf.line(m0.x, m0.y, m1.x, m1.y, 1.2, p.pantsDark);
      break;
    }
    case 'curator': {
      const hoodC = L(-0.4, 0.4);
      buf.disc(hoodC.x, hoodC.y, r + 0.6, p.hair);
      // tall hood peak leaning back
      const peak = [L(-r * 0.9, r * 0.55), L(-2.2, r * 1.92), L(r * 0.45, r * 0.95)];
      buf.poly(peak.map((q) => [q.x, q.y] as [number, number]), p.hair);
      // ivory mask
      const maskC = L(0.85, -0.35);
      buf.disc(maskC.x, maskC.y, r - 0.35, p.paper!);
      // rose eye slit
      const s0 = L(1.75, 2.0); const s1 = L(2.35, 0.15);
      buf.line(s0.x, s0.y, s1.x, s1.y, 1.35, p.visor);
      const s2 = L(3.1, 1.3);
      set(s2, p.visor);
      // gold collar
      const c0 = L(-r * 0.9, -r * 0.95); const c1 = L(r * 0.6, -r * 0.95);
      buf.line(c0.x, c0.y, c1.x, c1.y, 1.6, p.collar!);
      break;
    }
  }
}

function drawFrame(s: CharSpec, anim: PixelAnim, f: number, rim: boolean): PixBuf {
  const buf = new PixBuf(PIXEL_W, PIXEL_H);
  const p = poseFor(s, anim, f);
  const j = solveJoints(s, p);
  const pal = s.pal;
  const dark = (c: RGB, t = 0.34): RGB => shade(c, t);
  const outlineColor: RGB = rim ? [156, 230, 255] : pal.outline;

  // behind-body signature props
  drawHalo(buf, s, j);
  if (s.variant === 'spitter') drawTank(buf, s, j);
  if (s.variant === 'curator') drawCoatTails(buf, s, j, p);
  if (s.variant === 'gilded') drawCape(buf, s, j, p);
  if (s.variant === 'rin' || s.variant === 'rin_flow' || s.variant === 'rin_ink' || s.variant === 'neon_rusher') {
    const sc = pal.scarf ?? pal.accent;
    drawScarf(buf, s, j, p, sc, dark(sc, 0.24), s.scarfLen, s.variant === 'neon_rusher' ? 2.8 : 2.5);
  }

  // back arm
  {
    const a = j.armB;
    buf.line(j.shB.x, j.shB.y, a.elbow.x, a.elbow.y, s.armW, dark(pal.sleeve));
    buf.line(a.elbow.x, a.elbow.y, a.hand.x, a.hand.y, Math.max(2, s.armW - 0.5), dark(pal.forearm));
    if (pal.cuff) {
      const c = { x: a.hand.x + (a.elbow.x - a.hand.x) * 0.18, y: a.hand.y + (a.elbow.y - a.hand.y) * 0.18 };
      buf.disc(c.x, c.y, s.armW * 0.56, dark(pal.cuff, 0.2));
    }
    if (s.variant === 'gilded') {
      const c = { x: a.hand.x + (a.elbow.x - a.hand.x) * 0.32, y: a.hand.y + (a.elbow.y - a.hand.y) * 0.32 };
      buf.disc(c.x, c.y, s.armW * 0.78, dark(pal.metal ?? pal.accent, 0.12));
    }
    buf.disc(a.hand.x, a.hand.y, s.handR, dark(pal.hand));
  }

  // back leg
  {
    const l = j.legB; const hipB = { x: j.hip.x - j.fw.x * s.hipSep, y: j.hip.y - j.fw.y * s.hipSep + 1 };
    buf.line(hipB.x, hipB.y, l.knee.x, l.knee.y, s.legW, dark(pal.pants));
    buf.line(l.knee.x, l.knee.y, l.foot.x, l.foot.y, Math.max(2.2, s.legW - 0.4), dark(pal.pants, 0.24));
    buf.line(l.foot.x - 1.2, l.foot.y + 0.4, l.foot.x + 3.2, l.foot.y + 1.7, s.legW + 0.5, dark(pal.boots));
    buf.line(l.foot.x - 0.4, l.foot.y + 2.5, l.foot.x + 3.9, l.foot.y + 2.5, 1.7, dark(pal.sole, 0.18));
  }

  // front leg
  {
    const l = j.legF; const hipF = { x: j.hip.x + j.fw.x * s.hipSep, y: j.hip.y + j.fw.y * s.hipSep + 1 };
    buf.line(hipF.x, hipF.y, l.knee.x, l.knee.y, s.legW, pal.pants);
    buf.line(l.knee.x, l.knee.y, l.foot.x, l.foot.y, Math.max(2.2, s.legW - 0.3), dark(pal.pants, 0.12));
    buf.line(l.foot.x - 1.2, l.foot.y + 0.4, l.foot.x + 3.2, l.foot.y + 1.7, s.legW + 0.6, pal.boots);
    buf.line(l.foot.x - 0.4, l.foot.y + 2.5, l.foot.x + 3.9, l.foot.y + 2.5, 1.8, pal.sole);
    // knee accent on the tall runners
    if (s.variant === 'rusher' || s.variant === 'neon_rusher') {
      buf.disc(l.knee.x, l.knee.y, 1.0, pal.accent);
    }
  }

  // torso
  buf.line(j.hip.x, j.hip.y, j.neck.x, j.neck.y, s.torsoW, pal.top);
  {
    const backOff = s.torsoW * 0.24;
    const h0 = local(j.hip, j.fw, j.up, -backOff, 0.8); const n0 = local(j.neck, j.fw, j.up, -backOff, -1.2);
    buf.line(h0.x, h0.y, n0.x, n0.y, s.torsoW * 0.28, pal.topDark);
  }
  // torso details
  if (s.variant === 'rin' || s.variant === 'rin_flow' || s.variant === 'rin_ink') {
    const c0 = local(j.neck, j.fw, j.up, -s.torsoW * 0.35, -0.5); const c1 = local(j.neck, j.fw, j.up, s.torsoW * 0.35, -0.5);
    buf.line(c0.x, c0.y, c1.x, c1.y, 1.9, pal.collar ?? pal.sole);
    const h0 = local(j.hip, j.fw, j.up, -s.torsoW * 0.32, 1.4); const h1 = local(j.hip, j.fw, j.up, s.torsoW * 0.32, 1.4);
    buf.line(h0.x, h0.y, h1.x, h1.y, 1.6, pal.collar ?? pal.sole);
    const z0 = local(j.hip, j.fw, j.up, 1.3, 3.0); const z1 = local(j.neck, j.fw, j.up, 1.3, -2.2);
    buf.line(z0.x, z0.y, z1.x, z1.y, 1.0, pal.topDark);
  } else if (s.variant === 'rusher') {
    const z0 = local(j.hip, j.fw, j.up, 1.2, 2.2); const z1 = local(j.neck, j.fw, j.up, 1.2, -1.8);
    buf.line(z0.x, z0.y, z1.x, z1.y, 1.2, pal.accent);
    const c0 = local(j.neck, j.fw, j.up, -s.torsoW * 0.34, -0.8); const c1 = local(j.neck, j.fw, j.up, s.torsoW * 0.34, -0.8);
    buf.line(c0.x, c0.y, c1.x, c1.y, 1.6, pal.collar ?? pal.sole);
  } else if (s.variant === 'spitter') {
    const a0 = local(j.neck, j.fw, j.up, s.torsoW * 0.25, -1.5); const a1 = local(j.hip, j.fw, j.up, -s.torsoW * 0.22, 4.0);
    buf.line(a0.x, a0.y, a1.x, a1.y, 1.5, pal.accent);
  } else if (s.variant === 'neon_rusher') {
    const a0 = local(j.chest, j.fw, j.up, s.torsoW * 0.34, 2.8); const b0 = local(j.chest, j.fw, j.up, -s.torsoW * 0.08, 0.8); const c0 = local(j.chest, j.fw, j.up, s.torsoW * 0.34, -1.2);
    buf.line(a0.x, a0.y, b0.x, b0.y, 1.5, pal.accent);
    buf.line(b0.x, b0.y, c0.x, c0.y, 1.5, pal.accent);
  } else if (s.variant === 'gilded') {
    const a0 = local(j.chest, j.fw, j.up, -2.4, 2.4); const a1 = local(j.chest, j.fw, j.up, 2.4, 2.4);
    buf.line(a0.x, a0.y, a1.x, a1.y, 1.8, pal.metal ?? pal.accent);
    const h0 = local(j.hip, j.fw, j.up, -s.torsoW * 0.32, 1.6); const h1 = local(j.hip, j.fw, j.up, s.torsoW * 0.32, 1.6);
    buf.line(h0.x, h0.y, h1.x, h1.y, 1.7, pal.metal ?? pal.accent);
  } else if (s.variant === 'curator') {
    const o0 = local(j.neck, j.fw, j.up, -0.6, -2.2); const o1 = local(j.hip, j.fw, j.up, -0.6, 2.6);
    buf.line(o0.x, o0.y, o1.x, o1.y, 2.0, pal.topDark);
    const l0 = local(j.chest, j.fw, j.up, 1.4, 4.8); const l1 = local(j.hip, j.fw, j.up, 1.2, 1.0);
    buf.line(l0.x, l0.y, l1.x, l1.y, 1.25, pal.accent);
    const h0 = local(j.hip, j.fw, j.up, -s.torsoW * 0.34, 1.0); const h1 = local(j.hip, j.fw, j.up, s.torsoW * 0.34, 1.0);
    buf.line(h0.x, h0.y, h1.x, h1.y, 1.6, pal.metal ?? pal.accent);
  }

  // head
  drawHead(buf, s, j);
  // Spitter's hose sits over the torso so the tank-to-mask line stays readable.
  if (s.variant === 'spitter') drawHose(buf, s, j);

  // pauldrons on Gilded sit over the shoulder joins
  if (s.variant === 'gilded') {
    const metal = pal.metal ?? pal.accent;
    buf.disc(j.shB.x - j.fw.x * 0.6, j.shB.y - j.fw.y * 0.6, 3.6, dark(metal, 0.18));
    buf.line(j.shB.x - 3.6, j.shB.y - 2.4, j.shB.x + 1.8, j.shB.y - 3.6, 1.8, metal);
  }

  // front arm
  {
    const a = j.armF;
    buf.line(j.shF.x, j.shF.y, a.elbow.x, a.elbow.y, s.armW, pal.sleeve);
    buf.line(a.elbow.x, a.elbow.y, a.hand.x, a.hand.y, Math.max(2, s.armW - 0.3), pal.forearm);
    if (pal.cuff) {
      const c = { x: a.hand.x + (a.elbow.x - a.hand.x) * 0.18, y: a.hand.y + (a.elbow.y - a.hand.y) * 0.18 };
      buf.disc(c.x, c.y, s.armW * 0.56, pal.cuff);
    }
    if (s.variant === 'gilded') {
      const c = { x: a.hand.x + (a.elbow.x - a.hand.x) * 0.3, y: a.hand.y + (a.elbow.y - a.hand.y) * 0.3 };
      buf.disc(c.x, c.y, s.armW * 0.82, pal.metal ?? pal.accent);
      // knuckle ridge
      buf.disc(a.hand.x - j.fw.x * 0.6, a.hand.y - j.fw.y * 0.6, 1.0, pal.sole);
    }
    buf.disc(a.hand.x, a.hand.y, s.handR, pal.hand);
    if (s.variant === 'rin' || s.variant === 'rin_flow' || s.variant === 'rin_ink') {
      // wrapped fist crease
      const c = { x: a.hand.x - j.fw.x * 0.8, y: a.hand.y - j.fw.y * 0.8 };
      buf.set(c.x, c.y, shade(pal.hand, 0.25));
    }
  }

  if (s.variant === 'gilded') {
    const metal = pal.metal ?? pal.accent;
    buf.disc(j.shF.x + j.fw.x * 0.8, j.shF.y + j.fw.y * 0.8, 3.9, metal);
    buf.disc(j.shF.x + j.fw.x * 0.8 - 0.8, j.shF.y + j.fw.y * 0.8 - 0.8, 2.1, shade(metal, 0.16));
    buf.line(j.shF.x - 1.4, j.shF.y - 4.0, j.shF.x + 3.8, j.shF.y - 2.6, 1.4, pal.sole);
  }

  if (s.variant === 'curator') {
    drawRoller(buf, s, j.armF.hand, p.weapon);
  }
  if (s.variant === 'dull') {
    drawCanMallet(buf, s, j.armF.hand, p.weapon);
  }
  if (s.variant === 'rusher') {
    drawArmBlade(buf, s, j.armF.elbow, j.armF.hand, false);
  }
  if (s.variant === 'neon_rusher') {
    drawArmBlade(buf, s, j.armF.elbow, j.armF.hand, true);
  }

  buf.outline(outlineColor);
  return buf;
}

function maybeRotate(anim: PixelAnim, f: number, buf: PixBuf): PixBuf {
  if (anim === 'flip') return buf.rotate90(f, PIXEL_GX, 45);
  if (anim === 'roll') return buf.rotate90(f, PIXEL_GX, 56);
  return buf;
}

/** LF2 cell rule: the outermost 1 px ring of every 80×80 frame is always transparent. */
export function enforceCellBorder(buf: PixBuf, border = 1): PixBuf {
  const w = buf.w; const h = buf.h;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < border || y < border || x >= w - border || y >= h - border) buf.set(x, y, null);
    }
  }
  return buf;
}

/** Render one logical-pixel frame on an 80×80 cell (used by textures, HUD portraits and QA sheets). */
export function renderCharacterFrame(variant: SpriteVariant, anim: PixelAnim, frame: number, rim = false): PixBuf {
  const s = SPECS[variant];
  const max = PIXEL_ANIM_FRAMES[anim] - 1;
  const f = Math.max(0, Math.min(max, frame));
  return enforceCellBorder(maybeRotate(anim, f, drawFrame(s, anim, f, rim)));
}

/** Bake every fighter frame into Phaser textures once at boot. */
export function ensurePixelArt(scene: Phaser.Scene): void {
  for (const variant of SPRITE_VARIANTS) {
    for (const anim of animsForVariant(variant)) {
      const frames = PIXEL_ANIM_FRAMES[anim];
      for (let f = 0; f < frames; f++) {
        registerCanvasTexture(scene, pixelTextureKey(variant, anim, f), renderCharacterFrame(variant, anim, f).toCanvas(PX));
        if (anim === 'down' || anim === 'getup') {
          registerCanvasTexture(scene, pixelTextureKey(variant, anim, f, true), renderCharacterFrame(variant, anim, f, true).toCanvas(PX));
        }
      }
    }
  }
  // hard-edged pixel shadow blob (logical 22×7 → 44×14 px, scaled per fighter)
  const sh = new PixBuf(22, 7);
  sh.ellipse(11, 3.5, 10.2, 3.0, [4, 7, 14]);
  registerCanvasTexture(scene, 'px_shadow', sh.toCanvas(PX));
  // pale rim-flash overlay for knockback hits (a frame-independent glint)
  const glint = new PixBuf(9, 9);
  glint.rect(4, 0, 1, 9, [241, 236, 226]);
  glint.rect(4, 4, 1, 1, [255, 255, 255]);
  glint.rect(0, 4, 9, 1, [241, 236, 226]);
  glint.rect(1, 1, 1, 1, [156, 230, 255]);
  glint.rect(7, 7, 1, 1, [156, 230, 255]);
  registerCanvasTexture(scene, 'px_glint', glint.toCanvas(PX));
}

/** Small HUD portrait: crop Rin's current frame around the head into a 60×60 canvas. */
export function portraitDataUrl(variant: SpriteVariant): string {
  const buf = renderCharacterFrame(variant, 'idle', 0).mirrorX();
  const crop = new PixBuf(30, 30);
  // head area of the mirrored (now facing-left) idle frame: 30×30 logical crop centred on the head
  for (let y = 0; y < 30; y++) {
    for (let x = 0; x < 30; x++) {
      const sx = 22 + x; const sy = 18 + y;
      if (sx >= 0 && sy >= 0 && sx < buf.w && sy < buf.h && buf.alphaAt(sx, sy) > 0) {
        const i = (sy * buf.w + sx) * 4;
        crop.set(x, y, [buf.d[i]!, buf.d[i + 1]!, buf.d[i + 2]!]);
      }
    }
  }
  const c = crop.toCanvas(2);
  return c.toDataURL('image/png');
}
