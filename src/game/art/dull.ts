/**
 * DULL — "lineman brute" (LF2-style chibi enemy, 80×80 cell, right-facing).
 *
 * A squat, top-heavy slate-blue hooded brawler: tiny square hood with a glowing pink visor slit,
 * huge rounded shoulder pads and forearms, short thick legs in oversized steel-toed boots, and a
 * gigantic paint-can mallet (slate/steel can, pink label band, cyan rim + drip, dark handle).
 *
 * Rasterised entirely with PixBuf (hard pixels, flat palette, 1 px ink outline; rim = pale blue).
 */
import { PixBuf, hex, INK_RGB, local, twoBoneIK, type RGB } from './kit';
import type { CharacterArtModule, PixelAnim, SpriteVariant } from './types';
import { PIXEL_W, PIXEL_H } from './types';

// ── palette (flat, ink is [8,12,23]) ─────────────────────────────────────────
const INK: RGB = INK_RGB;
const RIM: RGB = [156, 230, 255];
const SLATE: RGB = hex('#6787c8'); // main hooded jacket / pads (lifted slate-blue)
const SLATE_HI: RGB = hex('#9bb2e8'); // lit planes / pad highlights
const SLATE_DK: RGB = hex('#40558f'); // back limbs, shaded pads, hood folds
const DEEP: RGB = hex('#252f5b'); // pants, undersuit, gloves, handle mount
const DEEP_DK: RGB = hex('#171e3f'); // far-side limbs / handle
const STEEL: RGB = hex('#c9d5ee'); // paint can body
const STEEL_HI: RGB = hex('#eff4fd'); // can bevel + steel toes
const STEEL_DK: RGB = hex('#8698be'); // can shade / rivets
const PINK: RGB = hex('#ff7fb4'); // label band, visor, boot soles
const PINK_HI: RGB = hex('#ffd3e6'); // visor hot core / label stripe
const CYAN: RGB = hex('#7fe9ff'); // can rim, glints, impact shards
const CYAN_DK: RGB = hex('#3ca6cd');
const PALE: RGB = hex('#eaf7ff');

// ── skeleton constants ───────────────────────────────────────────────────────
const TORSO_LEN = 17.5;
const SH_SEP = 6.4;
const SH_DROP = 3.2;
const HIP_SEP = 4.2;
const LEG_U = 8.4;
const LEG_L = 8.6;
const ARM_U = 9.8;
const ARM_L = 9.8;
const HAND_R = 4.15;
const PAD_R = 6.4;
const GROUND = 71.3; // ankle height for a flat planted boot (sole core bottom = 76.0)

type Pt = { x: number; y: number };
type Foot = [number, number];

interface Pose {
  hipX: number;
  hipY: number;
  lean: number;
  headTilt: number;
  footF: Foot;
  footB: Foot;
  rotF: number;
  rotB: number;
  handF: Foot;
  handB: Foot;
  bendF: 1 | -1;
  bendB: 1 | -1;
  /** angle of the mallet head from the grip: dir = (sin a, cos a); 0 = straight down. */
  weapon: number;
  twoHanded: boolean;
  twoHandDist: number;
  malletBehind: boolean;
  noDrip: boolean;
}

const BASE: Pose = {
  hipX: 39.2,
  hipY: 55.4,
  lean: 9,
  headTilt: 0,
  footF: [43.6, GROUND],
  footB: [31.4, GROUND],
  rotF: 0,
  rotB: 0,
  handF: [59.0, 51.4],
  handB: [32.2, 54.6],
  bendF: 1,
  bendB: 1,
  weapon: 8,
  twoHanded: false,
  twoHandDist: 7.2,
  malletBehind: false,
  noDrip: true,
};

function mk(o: Partial<Pose>): Pose {
  return { ...BASE, ...o };
}

function dirOf(deg: number): Pt {
  const r = (deg * Math.PI) / 180;
  return { x: Math.sin(r), y: Math.cos(r) };
}

/** Grip height at which the mallet can head just rests on the ground for a given angle (0..90°). */
function groundGripY(angle: number): number {
  const r = (angle * Math.PI) / 180;
  return 75.7 - 23.6 * Math.cos(r) - 9.2 * Math.sin(r);
}

const TAU = Math.PI * 2;

function poseFor(anim: PixelAnim, f: number): Pose {
  let p: Pose;
  switch (anim) {
    case 'idle': {
      const bob = [0, 0.9, 0.3, -0.5][f] ?? 0;
      const sway = [0, 1, 0.35, -0.7][f] ?? 0;
      p = mk({
        hipY: 55.4 + bob,
        lean: 9 + sway * 0.9,
        headTilt: [0, 1.6, 0.5, -1.6][f] ?? 0,
        handF: [59.0 + sway * 0.3, 51.4],
        weapon: 8 + sway * 0.3,
        handB: [28.6 - sway * 0.6, 54.2 + bob * 0.9],
        bendF: 1,
        bendB: 1,
        noDrip: true,
      });
      break;
    }
    case 'walk': {
      const ph = (f / 6) * TAU;
      const c = Math.cos(ph);
      const s = Math.sin(ph);
      const liftF = Math.max(0, -s) * 5.6;
      const liftB = Math.max(0, s) * 5.6;
      const hipY = 55.0 + 0.9 * Math.abs(c) - 0.3;
      const rotF = liftF > 0.5 ? 9 + liftF * 2.2 : c >= 0 ? -7 * c : 11 * -c;
      const rotB = liftB > 0.5 ? 9 + liftB * 2.2 : c <= 0 ? 7 * c : -11 * c;
      p = mk({
        hipX: 39.4 + 0.5 * s,
        hipY,
        lean: 11 + 2.0 * s,
        headTilt: -3 + 1.8 * s,
        footF: [40.2 + 7.4 * c, groundY(rotF, liftF)],
        footB: [40.2 - 7.4 * c, groundY(rotB, liftB)],
        rotF,
        rotB,
        // giant can shouldered behind the hood, face kept clear
        handF: [43.4 + 0.7 * s, 44.0 - 0.6 * Math.abs(s) + (hipY - 55.4) * 0.45],
        weapon: 234 + 3.0 * Math.sin(ph * 2 + 0.5),
        twoHanded: true,
        malletBehind: true,
        bendF: -1,
        bendB: 1,
        noDrip: false,
      });
      break;
    }
    case 'run': {
      const ph = (f / 6) * TAU;
      const c = Math.cos(ph);
      const s = Math.sin(ph);
      const liftF = Math.max(0, -s) * 7.8;
      const liftB = Math.max(0, s) * 7.8;
      const hipY = 54.0 + 1.5 * Math.abs(s);
      const rotF = liftF > 0.5 ? 12 + liftF * 2.2 : c >= 0 ? -9 * c : 17 * -c;
      const rotB = liftB > 0.5 ? 12 + liftB * 2.2 : c <= 0 ? 9 * c : -17 * c;
      p = mk({
        hipX: 40.0 + 1.0 * c,
        hipY,
        lean: 24 + 3.0 * s,
        headTilt: -10 + 2.0 * s,
        footF: [40.6 + 10.8 * c, groundY(rotF, liftF)],
        footB: [40.6 - 10.8 * c, groundY(rotB, liftB)],
        rotF,
        rotB,
        handF: [42.4 + 0.9 * c, 43.2 - 0.7 * Math.abs(s) - 0.5 * c],
        weapon: 228 + 5.0 * Math.abs(s),
        twoHanded: true,
        malletBehind: true,
        bendF: -1,
        bendB: 1,
        noDrip: false,
      });
      break;
    }
    case 'jump': {
      p = mk({
        hipX: 39.0,
        hipY: 48.5,
        lean: 12,
        headTilt: -5,
        footF: [50.5, 61.5],
        footB: [30.5, 65.5],
        rotF: 22,
        rotB: 36,
        handF: [57.2, 43.5],
        weapon: 160,
        handB: [26.0, 45.0],
        bendF: 1,
        bendB: 1,
        noDrip: false,
      });
      break;
    }
    case 'fall': {
      p = mk({
        hipX: 39.0,
        hipY: 49.5,
        lean: 12,
        headTilt: 3,
        footF: [48.5, 66.2],
        footB: [32.5, 67.8],
        rotF: 8,
        rotB: 14,
        handF: [56.5, 44.0],
        weapon: 154,
        handB: [25.5, 48.5],
        bendF: 1,
        bendB: 1,
        noDrip: false,
      });
      break;
    }
    case 'land': {
      p = mk({
        hipX: 37.6,
        hipY: 60.6,
        lean: 25,
        headTilt: 5,
        footF: [47.5, GROUND],
        footB: [29.0, GROUND],
        handF: [54.6, 50.5],
        weapon: 27,
        handB: [28.5, 52.5],
        bendF: 1,
        bendB: 1,
        noDrip: true,
      });
      break;
    }
    case 'hurt': {
      p = mk({
        hipX: 36.8,
        hipY: 56.0,
        lean: -14,
        headTilt: -12,
        footF: [45.5, 69.4],
        footB: [31.0, groundY(4)],
        rotF: -14,
        rotB: 4,
        handF: [48.0, 49.5],
        weapon: 138,
        handB: [39.5, 36.0],
        bendF: 1,
        bendB: -1,
        noDrip: false,
      });
      break;
    }
    case 'launched': {
      p = mk({
        hipX: 39.0,
        hipY: 42.5,
        lean: -32,
        headTilt: -8,
        footF: [54.5, 52.5],
        footB: [49.0, 60.5],
        rotF: 24,
        rotB: 30,
        handF: [51.5, 33.0],
        weapon: 196,
        handB: [36.5, 22.5],
        bendF: 1,
        bendB: -1,
        noDrip: false,
      });
      break;
    }
    case 'down': {
      if (f === 0) {
        p = mk({
          hipX: 46.2,
          hipY: 61.2,
          lean: -78,
          headTilt: 8,
          footF: [57.5, 62.5],
          footB: [53.0, 66.0],
          rotF: -68,
          rotB: -46,
          handF: [48.2, 59.2],
          weapon: 112,
          handB: [33.5, 46.5],
          bendF: 1,
          bendB: -1,
          noDrip: false,
        });
      } else {
        p = mk({
          hipX: 45.2,
          hipY: 65.4,
          lean: -86,
          headTilt: 2,
          footF: [57.0, 68.5],
          footB: [53.0, 69.6],
          rotF: -60,
          rotB: -24,
          handF: [48.74, 66.28],
          weapon: 94,
          handB: [20.5, 70.2],
          bendF: 1,
          bendB: 1,
          noDrip: true,
        });
      }
      break;
    }
    case 'getup': {
      if (f === 0) {
        p = mk({
          hipX: 36.5,
          hipY: 64.0,
          lean: 30,
          headTilt: -16,
          footF: [47.5, GROUND],
          footB: [30.0, groundY(12)],
          rotF: 0,
          rotB: 12,
          handF: [55.0, 50.4],
          weapon: 22,
          handB: [33.5, 66.5],
          bendF: 1,
          bendB: 1,
          noDrip: true,
        });
      } else {
        p = mk({
          hipX: 38.4,
          hipY: 58.4,
          lean: 18,
          headTilt: -8,
          footF: [46.6, GROUND],
          footB: [31.5, groundY(4)],
          rotF: 0,
          rotB: 4,
          handF: [56.6, 50.8],
          weapon: 12,
          handB: [31.2, 58.5],
          bendF: 1,
          bendB: 1,
          noDrip: true,
        });
      }
      break;
    }
    case 'death': {
      if (f === 0) {
        p = mk({
          hipX: 38.5,
          hipY: 54.0,
          lean: -16,
          headTilt: -16,
          footF: [44.5, 69.4],
          footB: [31.0, groundY(3)],
          rotF: -14,
          rotB: 3,
          handF: [52.0, 39.0],
          weapon: 158,
          handB: [24.5, 41.0],
          bendF: 1,
          bendB: -1,
          noDrip: false,
        });
      } else if (f === 1) {
        p = mk({
          hipX: 37.5,
          hipY: 43.0,
          lean: -60,
          headTilt: -6,
          footF: [55.5, 50.0],
          footB: [47.0, 55.5],
          rotF: 22,
          rotB: 30,
          handF: [46.0, 35.0],
          weapon: 188,
          handB: [27.0, 27.0],
          bendF: 1,
          bendB: -1,
          noDrip: false,
        });
      } else if (f === 2) {
        p = mk({
          hipX: 36.0,
          hipY: 47.0,
          lean: -118,
          headTilt: 4,
          footF: [47.5, 34.5],
          footB: [46.5, 38.5],
          rotF: -15,
          rotB: -25,
          handF: [47.5, 46.5],
          weapon: 80,
          handB: [26.0, 44.0],
          bendF: 1,
          bendB: 1,
          noDrip: false,
        });
      } else if (f === 3) {
        p = mk({
          hipX: 40.5,
          hipY: 57.2,
          lean: -72,
          headTilt: 6,
          footF: [56.5, 52.5],
          footB: [49.5, 57.5],
          rotF: -30,
          rotB: -18,
          handF: [48.0, 56.2],
          weapon: 98,
          handB: [26.0, 50.0],
          bendF: 1,
          bendB: -1,
          noDrip: false,
        });
      } else if (f === 4) {
        p = mk({
          hipX: 44.5,
          hipY: 64.8,
          lean: -85,
          headTilt: 4,
          footF: [58.0, 66.2],
          footB: [54.0, 68.8],
          rotF: -54,
          rotB: -24,
          handF: [49.4, 62.2],
          weapon: 102,
          handB: [24.5, 63.0],
          bendF: 1,
          bendB: 1,
          noDrip: true,
        });
      } else {
        p = mk({
          hipX: 45.2,
          hipY: 65.6,
          lean: -87,
          headTilt: 2,
          footF: [58.5, 68.4],
          footB: [53.8, 69.6],
          rotF: -52,
          rotB: -22,
          handF: [49.0, 66.6],
          weapon: 96,
          handB: [19.0, 70.2],
          bendF: 1,
          bendB: 1,
          noDrip: true,
        });
      }
      break;
    }
    case 'swing': {
      if (f === 0) {
        // huge overhead/back windup
        p = mk({
          hipX: 37.6,
          hipY: 55.8,
          lean: -8,
          headTilt: -6,
          footF: [45.8, groundY(-6)],
          footB: [30.2, GROUND],
          rotF: -6,
          rotB: 0,
          handF: [39.4, 34.0],
          weapon: 200,
          twoHanded: true,
          bendF: -1,
          bendB: -1,
          noDrip: false,
        });
      } else if (f === 1) {
        // downward strike
        const angle = 30;
        p = mk({
          hipX: 37.2,
          hipY: 57.0,
          lean: 27,
          headTilt: -6,
          footF: [48.8, GROUND],
          footB: [26.2, groundY(10)],
          rotB: 10,
          handF: [54.6, groundGripY(angle) + 0.2],
          weapon: angle,
          twoHanded: true,
          bendF: 1,
          bendB: 1,
          noDrip: true,
        });
      } else {
        // recover
        p = mk({
          hipX: 38.8,
          hipY: 56.3,
          lean: 16,
          headTilt: -2,
          footF: [46.2, GROUND],
          footB: [30.2, GROUND],
          handF: [54.0, 50.5],
          weapon: 18,
          twoHanded: true,
          bendF: 1,
          bendB: 1,
          noDrip: true,
        });
      }
      break;
    }
    case 'canCrusher': {
      if (f === 0) {
        // coil: crouch, mallet drawn up behind the hood
        p = mk({
          hipX: 38.5,
          hipY: 58.0,
          lean: 18,
          headTilt: -12,
          footF: [47.2, GROUND],
          footB: [29.0, groundY(6)],
          rotB: 6,
          handF: [47.0, 44.0],
          weapon: 185,
          twoHanded: true,
          malletBehind: true,
          bendF: -1,
          bendB: -1,
          noDrip: false,
        });
      } else if (f === 1) {
        // raise high: stretched tall, mallet looming overhead
        p = mk({
          hipX: 39.5,
          hipY: 53.5,
          lean: -10,
          headTilt: -12,
          footF: [46.2, groundY(-6)],
          footB: [30.0, groundY(4)],
          rotF: -6,
          rotB: 4,
          handF: [42.0, 40.0],
          weapon: 204,
          twoHanded: true,
          malletBehind: true,
          bendF: -1,
          bendB: -1,
          noDrip: false,
        });
      } else if (f === 2) {
        // slam!
        p = mk({
          hipX: 34.5,
          hipY: 59.0,
          lean: 28,
          headTilt: 2,
          footF: [48.5, GROUND],
          footB: [24.2, groundY(10)],
          rotB: 10,
          handF: [52.5, groundGripY(26)],
          weapon: 26,
          twoHanded: true,
          bendF: 1,
          bendB: 1,
          noDrip: true,
        });
      } else if (f === 3) {
        // deepest impact hold
        p = mk({
          hipX: 33.5,
          hipY: 61.5,
          lean: 33,
          headTilt: 6,
          footF: [49.0, GROUND],
          footB: [22.8, groundY(12)],
          rotB: 12,
          handF: [52.8, groundGripY(30)],
          weapon: 30,
          twoHanded: true,
          bendF: 1,
          bendB: 1,
          noDrip: true,
        });
      } else {
        // recover
        p = mk({
          hipX: 37.8,
          hipY: 57.6,
          lean: 16,
          headTilt: -2,
          footF: [46.8, GROUND],
          footB: [30.2, GROUND],
          handF: [54.2, 50.8],
          weapon: 16,
          twoHanded: true,
          bendF: 1,
          bendB: 1,
          noDrip: true,
        });
      }
      break;
    }
    default:
      p = mk({});
  }
  if (p.twoHanded) {
    const d = dirOf(p.weapon);
    p.handB = [p.handF[0] - d.x * p.twoHandDist, p.handF[1] - d.y * p.twoHandDist];
  }
  return p;
}

// ── joints ───────────────────────────────────────────────────────────────────
interface Joints {
  hip: Pt;
  neck: Pt;
  chest: Pt;
  head: Pt;
  fw: Pt;
  up: Pt;
  hfw: Pt;
  hup: Pt;
  shF: Pt;
  shB: Pt;
  armF: { elbow: Pt; hand: Pt };
  armB: { elbow: Pt; hand: Pt };
  legF: { knee: Pt; foot: Pt };
  legB: { knee: Pt; foot: Pt };
  hipF: Pt;
  hipB: Pt;
}

function solveJoints(p: Pose): Joints {
  const r = (p.lean * Math.PI) / 180;
  const fw = { x: Math.cos(r), y: Math.sin(r) };
  const up = { x: Math.sin(r), y: -Math.cos(r) };
  const hip = { x: p.hipX, y: p.hipY };
  const neck = { x: hip.x + up.x * TORSO_LEN, y: hip.y + up.y * TORSO_LEN };
  const shRoot = { x: neck.x - up.x * SH_DROP, y: neck.y - up.y * SH_DROP };
  const chest = { x: hip.x + up.x * (TORSO_LEN - 4.5), y: hip.y + up.y * (TORSO_LEN - 4.5) };
  const shF = { x: shRoot.x + fw.x * SH_SEP, y: shRoot.y + fw.y * SH_SEP };
  const shB = { x: shRoot.x - fw.x * SH_SEP, y: shRoot.y - fw.y * SH_SEP };
  const hr = ((p.lean + p.headTilt) * Math.PI) / 180;
  const hfw = { x: Math.cos(hr), y: Math.sin(hr) };
  const hup = { x: Math.sin(hr), y: -Math.cos(hr) };
  const head = {
    x: neck.x + up.x * 6.6 + fw.x * 1.6,
    y: neck.y + up.y * 6.6 + fw.y * 1.6,
  };
  const hipF = { x: hip.x + fw.x * HIP_SEP, y: hip.y + fw.y * HIP_SEP + 0.3 };
  const hipB = { x: hip.x - fw.x * HIP_SEP, y: hip.y - fw.y * HIP_SEP + 0.3 };

  const ikF = twoBoneIK(shF, { x: p.handF[0], y: p.handF[1] }, ARM_U, ARM_L, p.bendF);
  const ikB = twoBoneIK(shB, { x: p.handB[0], y: p.handB[1] }, ARM_U, ARM_L, p.bendB);
  const lkF = twoBoneIK(hipF, { x: p.footF[0], y: p.footF[1] }, LEG_U, LEG_L, -1);
  const lkB = twoBoneIK(hipB, { x: p.footB[0], y: p.footB[1] }, LEG_U, LEG_L, -1);
  const armF = { elbow: ikF.joint, hand: ikF.end };
  const armB = { elbow: ikB.joint, hand: ikB.end };
  const legF = { knee: lkF.joint, foot: lkF.end };
  const legB = { knee: lkB.joint, foot: lkB.end };
  return { hip, neck, chest, head, fw, up, hfw, hup, shF, shB, armF, armB, legF, legB, hipF, hipB };
}

// ── pixel helpers ────────────────────────────────────────────────────────────
function seg(buf: PixBuf, a: Pt, b: Pt, w: number, c: RGB, ink = false): void {
  if (ink) buf.line(a.x, a.y, b.x, b.y, w + 2.0, INK);
  buf.line(a.x, a.y, b.x, b.y, w, c);
}

function ball(buf: PixBuf, x: number, y: number, r: number, c: RGB, ink = false): void {
  if (ink) buf.disc(x, y, r + 1.0, INK);
  buf.disc(x, y, r, c);
}

function box(buf: PixBuf, x: number, y: number, w: number, h: number, c: RGB, ink = false): void {
  if (ink) buf.rect(x - 1, y - 1, w + 2, h + 2, INK);
  buf.rect(x, y, w, h, c);
}

function rotPts(o: Pt, deg: number, pts: Array<[number, number]>): Array<[number, number]> {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return pts.map(([x, y]) => [o.x + x * c + y * s, o.y + x * s - y * c] as [number, number]);
}

/** Ankle height that puts the tilted boot's lowest sole corner on the ground line (rot in degrees). */
function groundY(rot: number, lift = 0): number {
  const a = (rot * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return 76.0 - (4.7 * c + (s >= 0 ? 9.8 * s : -4.9 * s)) - lift;
}

// ── the paint-can mallet ─────────────────────────────────────────────────────
const CAN_A0 = 13.0;
const CAN_A1 = 23.6;
const CAN_HALF = 9.2;

/** Can-head rectangle in (along, side) coordinates, with clipped corners. */
function canRect(a0: number, a1: number, s0: number, s1: number, cut: number): Array<[number, number]> {
  return [
    [a0 + cut, s0],
    [a1 - cut, s0],
    [a1, s0 + cut],
    [a1, s1 - cut],
    [a1 - cut, s1],
    [a0 + cut, s1],
    [a0, s1 - cut],
    [a0, s0 + cut],
  ];
}

function malletCenter(grip: Pt, angle: number): Pt {
  const d = dirOf(angle);
  return { x: grip.x + d.x * 18.3, y: grip.y + d.y * 18.3 };
}

function drawCanMallet(buf: PixBuf, grip: Pt, angleDeg: number, drip = true): void {
  const d = dirOf(angleDeg);
  const sd: Pt = { x: -d.y, y: d.x };
  const W = (a: number, s: number): [number, number] => [
    grip.x + d.x * a + sd.x * s,
    grip.y + d.y * a + sd.y * s,
  ];
  const polyAt = (pts: Array<[number, number]>, c: RGB): void => {
    buf.poly(pts.map(([a, s]) => W(a, s)), c);
  };

  // handle (ink underlay so it reads over the jacket/boots)
  const h0 = W(-9.0, 0);
  const h1 = W(15.6, 0);
  buf.line(h0[0], h0[1], h1[0], h1[1], 5.2, INK);
  buf.line(h0[0], h0[1], h1[0], h1[1], 3.4, DEEP_DK);
  // butt cap
  const butt = W(-9.0, 0);
  ball(buf, butt[0], butt[1], 2.0, CYAN_DK, true);
  const buttHi = W(-9.4, -0.5);
  buf.set(buttHi[0], buttHi[1], CYAN);

  // can head silhouette (ink underlay, slightly expanded)
  polyAt(canRect(CAN_A0 - 1.15, CAN_A1 + 1.15, -CAN_HALF - 1.15, CAN_HALF + 1.15, 2.4), INK);
  // steel body
  polyAt(canRect(CAN_A0, CAN_A1, -CAN_HALF, CAN_HALF, 1.6), STEEL);
  // trailing mount band (dark) + rivets
  polyAt(canRect(CAN_A0, CAN_A0 + 2.1, -CAN_HALF + 0.6, CAN_HALF - 0.6, 1.2), DEEP);
  for (const s of [-6.3, 6.3]) {
    const rv = W(14.1, s);
    buf.disc(rv[0], rv[1], 0.95, STEEL);
  }
  // steel bevel: bright then base
  polyAt(canRect(15.1, 16.4, -CAN_HALF + 0.8, CAN_HALF - 0.8, 0.6), STEEL_HI);
  polyAt(canRect(16.4, 17.4, -CAN_HALF + 0.4, CAN_HALF - 0.4, 0.5), STEEL);
  // pink label band + narrow pale stripe
  polyAt(canRect(17.4, 20.2, -CAN_HALF + 0.3, CAN_HALF - 0.3, 0.6), PINK);
  polyAt(canRect(18.4, 19.2, -CAN_HALF + 1.6, CAN_HALF - 1.6, 0.4), PINK_HI);
  // thin shade line before the cyan rim
  polyAt(canRect(20.2, 21.1, -CAN_HALF + 0.5, CAN_HALF - 0.5, 0.5), STEEL_DK);
  // side caps (ends of the can)
  for (const sg of [-1, 1]) {
    const c0 = W(15.1, sg * (CAN_HALF - 0.5));
    const c1 = W(21.1, sg * (CAN_HALF - 0.5));
    buf.line(c0[0], c0[1], c1[0], c1[1], 1.4, STEEL_DK);
  }
  // cyan leading rim + pale glint
  polyAt(canRect(21.1, CAN_A1, -CAN_HALF, CAN_HALF, 1.6), CYAN);
  polyAt(canRect(22.55, 23.15, -CAN_HALF + 1.8, CAN_HALF - 1.8, 0.4), PALE);
  // rim edge shade
  const e0 = W(21.3, -CAN_HALF + 2.0);
  const e1 = W(21.3, CAN_HALF - 2.0);
  buf.line(e0[0], e0[1], e1[0], e1[1], 0.8, CYAN_DK);

  if (!drip) return;
  // paint drip from the lower side of the cyan rim, drooping straight down in world space
  const dripSide = sd.y > 0 ? 1 : -1;
  const da = 22.3;
  const p0 = W(da, dripSide * 5.8);
  const p1 = W(da, dripSide * (CAN_HALF + 0.3));
  // ink underlay for the whole drip
  buf.line(p0[0], p0[1], p1[0], p1[1], 4.2, INK);
  const tip = { x: p1[0] + 0.3, y: p1[1] + 2.8 };
  buf.line(p1[0], p1[1], tip.x, tip.y, 4.4, INK);
  buf.disc(tip.x, tip.y, 2.35, INK);
  // cyan paint
  buf.line(p0[0], p0[1], p1[0], p1[1], 2.5, CYAN);
  const tipC = { x: p1[0] + 0.3, y: p1[1] + 2.4 };
  buf.line(p1[0], p1[1], tipC.x, tipC.y, 2.5, CYAN);
  buf.disc(tipC.x, tipC.y, 1.45, CYAN);
  const hi = W(da - 0.4, dripSide * (CAN_HALF - 0.4));
  buf.set(hi[0], hi[1], PALE);
}

// ── body parts ───────────────────────────────────────────────────────────────

function drawBoot(buf: PixBuf, foot: Foot, rot: number, dark: boolean): void {
  const o: Pt = { x: foot[0], y: foot[1] };
  const body: Array<[number, number]> = [
    [-5.0, 4.4], [2.2, 4.4], [3.0, 2.0], [6.4, 2.0], [8.8, 0.8], [9.8, -1.4],
    [9.8, -3.4], [8.6, -4.4], [-4.4, -4.4], [-5.2, -3.0], [-5.2, 3.0],
  ];
  const sole: Array<[number, number]> = [[-4.9, -4.7], [9.8, -4.7], [9.8, -3.2], [-5.0, -3.2]];
  const toe: Array<[number, number]> = [[6.0, 2.0], [9.0, 0.8], [9.8, -1.4], [9.8, -3.2], [6.0, -3.2], [6.6, 0.2]];
  const bootC = dark ? DEEP_DK : DEEP;
  const bootEdge = dark ? INK : SLATE_DK;
  // sole (with a dark tread notch)
  buf.poly(rotPts(o, rot, sole), dark ? STEEL_DK : PINK);
  if (!dark) {
    buf.poly(rotPts(o, rot, [[-1.4, -4.7], [0.2, -4.7], [0.2, -3.7], [-1.4, -3.7]] as Array<[number, number]>), DEEP);
    buf.poly(rotPts(o, rot, [[4.4, -4.7], [5.8, -4.7], [5.8, -3.7], [4.4, -3.7]] as Array<[number, number]>), DEEP);
  }
  // upper
  buf.poly(rotPts(o, rot, body), bootC);
  // steel toe cap
  buf.poly(rotPts(o, rot, toe), dark ? STEEL_DK : STEEL);
  if (!dark) {
    const tl0 = rotPts(o, rot, [[6.4, 1.4], [6.0, -3.2]]);
    buf.line(tl0[0]![0], tl0[0]![1], tl0[1]![0], tl0[1]![1], 1.2, DEEP);
    const gl = rotPts(o, rot, [[7.6, 0.4], [8.4, -1.2]]);
    buf.line(gl[0]![0], gl[0]![1], gl[1]![0], gl[1]![1], 1.0, STEEL_HI);
  }
  // ankle cuff band
  buf.poly(rotPts(o, rot, [[-5.2, 3.1], [2.6, 3.1], [2.6, 4.6], [-5.2, 4.6]] as Array<[number, number]>), bootEdge);
  if (!dark) {
    buf.poly(rotPts(o, rot, [[-3.4, 3.4], [-1.8, 3.4], [-1.8, 4.3], [-3.4, 4.3]] as Array<[number, number]>), PINK);
  }
}

function drawLeg(buf: PixBuf, hip: Pt, leg: { knee: Pt; foot: Pt }, rot: number, front: boolean): void {
  const pants = front ? DEEP : DEEP_DK;
  const shin = front ? DEEP : DEEP_DK;
  if (front) {
    seg(buf, hip, leg.knee, 7.4, pants, true);
    seg(buf, leg.knee, leg.foot, 6.8, shin, true);
  } else {
    seg(buf, hip, leg.knee, 7.4, pants);
    seg(buf, leg.knee, leg.foot, 6.8, shin);
  }
  // knee pad
  const kp = leg.knee;
  if (front) {
    ball(buf, kp.x, kp.y, 2.9, SLATE_DK, true);
    buf.disc(kp.x + 0.6, kp.y - 0.7, 1.6, SLATE);
    buf.set(kp.x + 1.4, kp.y - 1.3, SLATE_HI);
  } else {
    buf.disc(kp.x, kp.y, 2.7, SLATE_DK);
    buf.disc(kp.x + 0.4, kp.y - 0.4, 1.2, DEEP);
  }
  drawBoot(buf, [leg.foot.x, leg.foot.y], rot, !front);
}

function drawPad(buf: PixBuf, pos: Pt, r: number, front: boolean): void {
  if (front) ball(buf, pos.x, pos.y, r, SLATE_DK, true);
  else buf.disc(pos.x, pos.y, r, SLATE_DK);
  // lit dome shifted up-forward, leaving a shaded crescent low/back
  buf.disc(pos.x + (front ? 0.9 : 0.4), pos.y - 0.9, r - 1.1, front ? SLATE : SLATE_DK);
  if (front) {
    // top highlight arc
    buf.line(pos.x - 3.4, pos.y - 2.6, pos.x + 1.2, pos.y - 4.3, 1.4, SLATE_HI);
    // pink hazard chevron across the pad
    buf.line(pos.x - 2.4, pos.y - 2.4, pos.x + 3.4, pos.y + 0.6, 2.0, PINK);
    buf.line(pos.x - 2.2, pos.y - 2.5, pos.x + 3.0, pos.y + 0.2, 0.8, PINK_HI);
    // rivet
    ball(buf, pos.x - 2.2, pos.y + 1.4, 1.15, STEEL, true);
  } else {
    buf.line(pos.x - 3.2, pos.y - 2.4, pos.x + 0.6, pos.y - 3.8, 1.1, DEEP);
  }
}

function drawArm(buf: PixBuf, shoulder: Pt, arm: { elbow: Pt; hand: Pt }, front: boolean): void {
  const sleeve = front ? SLATE : SLATE_DK;
  const fore = front ? SLATE : SLATE_DK;
  if (front) {
    seg(buf, shoulder, arm.elbow, 7.4, sleeve, true);
    seg(buf, arm.elbow, arm.hand, 8.2, fore, true);
  } else {
    seg(buf, shoulder, arm.elbow, 7.4, sleeve);
    seg(buf, arm.elbow, arm.hand, 8.0, fore);
  }
  // elbow/forearm seam
  if (front) {
    const dirx = arm.hand.x - arm.elbow.x;
    const diry = arm.hand.y - arm.elbow.y;
    const len = Math.hypot(dirx, diry) || 1;
    const nx = -diry / len;
    const ny = dirx / len;
    // wrist cuff
    const c = { x: arm.hand.x - (dirx / len) * 4.6, y: arm.hand.y - (diry / len) * 4.6 };
    buf.line(c.x + nx * 3.6, c.y + ny * 3.6, c.x - nx * 3.6, c.y - ny * 3.6, 2.2, DEEP);
    buf.line(c.x + nx * 2.8, c.y + ny * 2.8 - 0.8, c.x - nx * 2.0, c.y - ny * 2.0 - 0.8, 0.9, SLATE_HI);
    // forearm plate highlight
    const m0 = { x: arm.elbow.x + (dirx / len) * 3.0 - nx * 1.8, y: arm.elbow.y + (diry / len) * 3.0 - ny * 1.8 };
    const m1 = { x: arm.elbow.x + (dirx / len) * 6.4 - nx * 1.8, y: arm.elbow.y + (diry / len) * 6.4 - ny * 1.8 };
    buf.line(m0.x, m0.y, m1.x, m1.y, 1.2, SLATE_HI);
  } else {
    const dirx = arm.hand.x - arm.elbow.x;
    const diry = arm.hand.y - arm.elbow.y;
    const len = Math.hypot(dirx, diry) || 1;
    const c = { x: arm.hand.x - (dirx / len) * 4.6, y: arm.hand.y - (diry / len) * 4.6 };
    const nx = -diry / len;
    const ny = dirx / len;
    buf.line(c.x + nx * 3.5, c.y + ny * 3.5, c.x - nx * 3.5, c.y - ny * 3.5, 2.0, DEEP_DK);
  }
}

function drawGlove(buf: PixBuf, pos: Pt, front: boolean): void {
  ball(buf, pos.x, pos.y, HAND_R, front ? DEEP : DEEP_DK, true);
  // knuckle plate / highlight
  buf.disc(pos.x + 1.2, pos.y - 1.3, 1.8, front ? SLATE : DEEP);
  if (front) {
    ball(buf, pos.x + 1.5, pos.y - 1.6, 1.05, STEEL_HI, true);
    buf.line(pos.x - 2.4, pos.y + 1.4, pos.x + 2.2, pos.y + 1.8, 1.0, DEEP_DK);
  }
}

function drawTorso(buf: PixBuf, j: Joints): void {
  const { hip, fw, up } = j;
  const L = (a: number, b: number): Pt => local(hip, fw, up, a, b);
  // upper-back hump (skipped when the brute is flat on the ground, where it would sink below the floor)
  const hump = L(-6.0, 12.2);
  if (hump.y + 7.8 <= 74.6) {
    ball(buf, hump.x, hump.y, 7.8, SLATE_DK);
    const hs = L(-7.6, 15.0);
    buf.line(hump.x - 2.6, hump.y - 4.4, hs.x - 1.0, hs.y - 1.0, 1.3, DEEP);
  }

  // barrel torso with ink underlay
  const h0 = L(0, 0.6);
  const n0 = L(0, TORSO_LEN - 0.8);
  buf.line(h0.x, h0.y, n0.x, n0.y, 21.4, INK);
  const gut = L(2.2, 5.2);
  buf.disc(gut.x, gut.y, 8.8, INK);
  buf.line(h0.x, h0.y, n0.x, n0.y, 19.4, SLATE);
  buf.disc(gut.x, gut.y, 7.6, SLATE);

  // striped back shading
  const sb0 = L(-7.4, 2.2);
  const sb1 = L(-6.8, TORSO_LEN - 4.6);
  buf.line(sb0.x, sb0.y, sb1.x, sb1.y, 4.6, SLATE_DK);

  // chest highlight arc
  const ch0 = L(2.8, TORSO_LEN - 3.2);
  const ch1 = L(7.2, TORSO_LEN - 6.6);
  buf.line(ch0.x, ch0.y, ch1.x, ch1.y, 1.7, SLATE_HI);
  // belly seam
  const bm0 = L(-2.2, 3.4);
  const bm1 = L(-2.6, TORSO_LEN - 5.2);
  buf.line(bm0.x, bm0.y, bm1.x, bm1.y, 1.2, SLATE_DK);

  // diagonal harness strap + steel buckle
  const st0 = L(-5.4, TORSO_LEN - 2.4);
  const st1 = L(6.4, 4.6);
  buf.line(st0.x, st0.y, st1.x, st1.y, 2.9, DEEP);
  const bk = L(0.4, 9.6);
  box(buf, Math.round(bk.x - 1.6), Math.round(bk.y - 1.6), 3, 3, STEEL);
  buf.set(bk.x, bk.y, DEEP);

  // belt + pink buckle
  const bl0 = L(-8.6, 1.9);
  const bl1 = L(8.8, 1.9);
  buf.line(bl0.x, bl0.y, bl1.x, bl1.y, 2.5, DEEP);
  const pb = L(2.6, 1.9);
  box(buf, Math.round(pb.x - 1.4), Math.round(pb.y - 1.4), 3, 3, PINK);
  buf.set(pb.x, pb.y, PINK_HI);

  // collar cowl peeking behind the hood
  const cowl = L(0, TORSO_LEN - 1.2);
  buf.line(cowl.x - 7.2, cowl.y - 0.6, cowl.x + 7.2, cowl.y + 1.4, 3.0, SLATE_DK);
}

function drawHood(buf: PixBuf, j: Joints, frame: number, visorGlow = true): void {
  const a = j.hfw;
  const b = j.hup;
  const L = (u: number, v: number): [number, number] => [
    j.head.x + a.x * u + b.x * v,
    j.head.y + a.y * u + b.y * v,
  ];
  const P = (pts: Array<[number, number]>, c: RGB): void => {
    buf.poly(pts.map(([u, v]) => L(u, v)), c);
  };

  // rear hood fold / peak (swept back and slightly up)
  P([[-4.6, 6.4], [-11.4, 5.0], [-9.8, 1.0], [-5.0, 1.8]], SLATE_DK);
  P([[-5.4, 2.2], [-9.2, 2.4], [-9.6, 4.0], [-5.6, 4.8]], DEEP);

  // square hood block
  P([
    [-8.6, 5.8], [-8.6, -5.4], [-7.0, -8.0], [6.8, -8.0], [8.8, -5.8],
    [8.8, 5.4], [7.0, 8.0], [-6.8, 8.0],
  ], SLATE);
  // lit top brim plane
  P([[-7.8, 7.6], [-6.4, 5.6], [6.4, 5.6], [8.0, 7.4], [6.6, 8.4], [-6.4, 8.4]], SLATE_HI);
  // top seam line
  {
    const s0 = L(-3.2, 8.4);
    const s1 = L(-3.2, 5.0);
    buf.line(s0[0], s0[1], s1[0], s1[1], 1.15, SLATE_DK);
  }
  // back panel shade
  P([[-7.0, -8.0], [-3.8, -6.4], [-3.8, 5.8], [-8.6, 5.8], [-8.6, -5.4]], SLATE_DK);
  P([[-8.6, 5.8], [-5.6, 5.8], [-5.6, -5.2], [-7.0, -2.2]], DEEP);
  // jaw guard strip under the visor
  P([[-5.0, -6.2], [7.8, -6.2], [8.8, -4.8], [7.2, -3.6], [-5.0, -3.6]], SLATE_DK);
  // small steel hood fastener
  {
    const r = L(-6.2, 0.4);
    buf.disc(r[0], r[1], 1.15, STEEL_DK);
    buf.set(r[0] - 0.4, r[1] - 0.4, STEEL_HI);
  }

  // dark face opening
  P([[0.0, 5.0], [7.8, 5.0], [8.6, 3.6], [8.6, -4.6], [7.0, -5.8], [0.0, -5.8], [-0.4, -4.4], [-0.4, 3.6]], DEEP_DK);
  // inner face rim highlight (visor housing)
  {
    const f0 = L(0.4, 4.4);
    const f1 = L(7.2, 4.4);
    buf.line(f0[0], f0[1], f1[0], f1[1], 0.9, SLATE_DK);
  }

  if (visorGlow) {
    // glowing pink visor bar (slanted up toward the front)
    P([[0.7, -1.5], [1.9, 1.7], [8.1, 1.7], [8.5, 0.2], [8.0, -1.6], [1.8, -1.6]], PINK);
    // hot core
    P([[3.1, -0.6], [7.4, -0.6], [7.6, 0.7], [3.1, 0.7]], PINK_HI);
    // traveling glint pixel
    const gx = 4.4 + (frame % 4) * 0.55;
    const g = L(gx, 0.3);
    buf.disc(g[0], g[1], 0.95, [255, 255, 255]);
    // glow spill pixels on the housing
    const sp = L(8.2, 1.9);
    buf.set(sp[0], sp[1], PINK_HI);
    const sp2 = L(1.3, 2.2);
    buf.set(sp2[0], sp2[1], PINK_HI);
  } else {
    // dimmed visor (death settle)
    P([[1.1, -1.0], [2.0, 1.0], [7.8, 1.0], [8.1, 0.0], [7.7, -1.2], [1.8, -1.2]], SLATE_DK);
    const g = L(5.8, -0.1);
    buf.set(g[0], g[1], PINK);
  }

  // breather grille slits under the visor
  for (const u of [2.6, 4.5, 6.4]) {
    const g0 = L(u, -2.9);
    const g1 = L(u + 0.5, -4.8);
    buf.line(g0[0], g0[1], g1[0], g1[1], 1.2, SLATE);
  }
}

// ── impact FX for the can-crusher special ────────────────────────────────────
function fxSpike(buf: PixBuf, bx: number, by: number, tx: number, ty: number, w: number, c: RGB): void {
  const dx = tx - bx;
  const dy = ty - by;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const wIn = w + 2.4;
  buf.poly([
    [bx + px * wIn * 0.5, by + py * wIn * 0.5],
    [bx - px * wIn * 0.5, by - py * wIn * 0.5],
    [tx + ux * 1.5, ty + uy * 1.5],
  ], INK);
  buf.poly([
    [bx + (px * w) / 2, by + (py * w) / 2],
    [bx - (px * w) / 2, by - (py * w) / 2],
    [tx, ty],
  ], c);
}

function fxDebris(buf: PixBuf, x: number, y: number, s: number, c: RGB): void {
  box(buf, Math.round(x - s / 2), Math.round(y - s / 2), Math.max(2, Math.round(s)), Math.max(2, Math.round(s)), c, true);
}

function fxDash(buf: PixBuf, x0: number, y0: number, x1: number, y1: number, w: number, c: RGB): void {
  buf.line(x0, y0, x1, y1, w + 2.2, INK);
  buf.line(x0, y0, x1, y1, w, c);
}

const clampN = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Shock burst fanning out around the can head (drawn after the body, before the mallet). */
function drawBurstBack(buf: PixBuf, cx: number, cy: number, k: number): void {
  const tip = (x: number, y: number): [number, number] => [clampN(x, 4.5, 73.6), clampN(y, 4.5, 74.0)];
  // far-left low prong
  const p1 = tip(cx - 13 - 4.0 * k, cy - 4 - 9 * k);
  fxSpike(buf, cx - 5, cy + 1, p1[0], p1[1], 4.8 * k + 1.2, CYAN);
  // up-left prong
  const p2 = tip(cx - 9 - 2.0 * k, cy - 14 - 17 * k);
  fxSpike(buf, cx - 3, cy - 3, p2[0], p2[1], 5.0 * k + 1.4, PINK);
  // tall center plume
  const p3 = tip(cx + 1.0, cy - 14 - 22 * k);
  fxSpike(buf, cx + 0.5, cy - 3, p3[0], p3[1], 5.6 * k + 1.6, PALE);
  // up-right prong
  const p4 = tip(cx + 9 + 2.5 * k, cy - 12 - 16 * k);
  fxSpike(buf, cx + 4, cy - 2, p4[0], p4[1], 5.0 * k + 1.4, CYAN);
  // right low prong
  const p5 = tip(cx + 10 + 4.0 * k, cy - 3 - 7 * k);
  fxSpike(buf, cx + 4, cy + 1, p5[0], p5[1], 4.6 * k + 1.2, PINK);
}

/** Ground shards + debris in front of the can head. */
function drawBurstFront(buf: PixBuf, cx: number, cy: number, k: number): void {
  // ground fracture dashes each side of the can
  fxDash(buf, clampN(cx - 19.5, 7, 60), 75.0, clampN(cx - 11.5, 12, 66), 75.3, 2.0, PALE);
  fxDash(buf, clampN(cx - 23.0, 6, 58), 74.7, clampN(cx - 19.8, 8, 60), 75.1, 1.5, CYAN);
  fxDash(buf, clampN(cx + 10.5, 46, 68), 75.2, clampN(cx + 16.5, 52, 74.2), 74.9, 2.0, CYAN);
  // debris chips
  fxDebris(buf, clampN(cx + 12.0, 20, 72.5), clampN(cy - 14, 14, 70), 2.6, CYAN);
  fxDebris(buf, clampN(cx + 8.0, 20, 72), clampN(cy - 24, 12, 68), 2.2, PALE);
  fxDebris(buf, clampN(cx - 6.0, 10, 68), clampN(cy - 27, 12, 66), 2.2, PINK);
  fxDebris(buf, clampN(cx - 17.5, 8, 64), clampN(cy - 12, 14, 68), 2.0, PALE);
  fxDebris(buf, clampN(cx + 13.5, 20, 73), clampN(cy - 5, 20, 70), 2.0, PINK);
}

function drawChargeTicks(buf: PixBuf, cx: number, cy: number): void {
  // short hard acceleration ticks hugging the raised can
  fxDash(buf, cx - 10, cy - 6, cx - 15, cy - 9, 1.7, PINK);
  fxDash(buf, cx - 10, cy + 6, cx - 15, cy + 8, 1.7, CYAN);
  fxDash(buf, cx + 0.5, cy - 12, cx + 1.5, cy - 17, 1.7, PALE);
  fxDash(buf, cx + 11, cy + 1, cx + 16, cy - 1, 1.7, PINK);
  fxDash(buf, cx + 10, cy + 9, cx + 15, cy + 12, 1.7, CYAN);
}

function drawDustPuffs(buf: PixBuf, list: Array<[number, number, number]>): void {
  for (const [x, y, r] of list) {
    buf.disc(x, y, r + 1.0, INK);
  }
  for (const [x, y, r] of list) {
    buf.disc(x, y, r, PALE);
    buf.disc(x - 0.5, y + 0.3, r * 0.45, STEEL_DK);
  }
}

// ── frame renderer ───────────────────────────────────────────────────────────
function drawFrame(anim: PixelAnim, f: number, rim: boolean): PixBuf {
  const buf = new PixBuf(PIXEL_W, PIXEL_H);
  const p = poseFor(anim, f);
  const j = solveJoints(p);
  const grip = j.armF.hand;
  const canC = malletCenter(grip, p.weapon);

  // strike burst strength for the mallet-headed attacks
  let burstK = 0;
  if (anim === 'canCrusher') {
    if (f === 2) burstK = 1.0;
    if (f === 3) burstK = 1.25;
  } else if (anim === 'swing' && f === 1) {
    burstK = 0.5;
  }

  // mallet first when it is carried raised behind the head
  if (p.malletBehind) drawCanMallet(buf, grip, p.weapon, !p.noDrip);

  // back arm (dark, no underlay)
  drawArm(buf, j.shB, j.armB, false);
  if (j.shB.y + PAD_R + 2.4 <= 76.5) {
    drawPad(buf, { x: j.shB.x - 0.4, y: j.shB.y - 0.3 }, PAD_R, false);
  }

  // back leg
  drawLeg(buf, j.hipB, j.legB, p.rotB, false);

  // torso
  drawTorso(buf, j);

  // front leg (ink underlaid over the torso hem)
  drawLeg(buf, j.hipF, j.legF, p.rotF, true);

  // strike burst fans out from behind the weapon arm and head, in front of the torso
  if (burstK > 0 && !p.malletBehind) drawBurstBack(buf, canC.x, canC.y, burstK);

  // front upper arm + shoulder pad, then head on top
  drawArm(buf, j.shF, j.armF, true);
  drawPad(buf, { x: j.shF.x + 0.7, y: j.shF.y - 0.5 }, PAD_R, true);
  drawHood(buf, j, f, anim !== 'death' || f < 4);

  // mallet in front (or behind, already drawn)
  if (!p.malletBehind) drawCanMallet(buf, grip, p.weapon, !p.noDrip);

  // gloves wrap the handle
  if (p.twoHanded) {
    drawGlove(buf, j.armB.hand, false);
    drawGlove(buf, j.armF.hand, true);
  } else {
    drawGlove(buf, j.armB.hand, false);
    drawGlove(buf, j.armF.hand, true);
  }

  // attack FX
  if (burstK > 0 && !p.malletBehind) {
    if (burstK >= 0.9) {
      drawBurstFront(buf, canC.x, canC.y, burstK);
    } else {
      fxDash(buf, clampN(canC.x - 16, 8, 60), 75.2, clampN(canC.x - 11.5, 12, 64), 75.5, 1.5, PALE);
    }
  }
  if (anim === 'canCrusher') {
    if (f === 1) drawChargeTicks(buf, canC.x, canC.y);
    if (f === 4) drawDustPuffs(buf, [[canC.x + 9, 72.6, 2.4], [canC.x - 9, 73.0, 2.0]]);
    if (f === 0) {
      // small tension ticks near the coiled mallet
      fxDash(buf, canC.x - 11, canC.y - 6, canC.x - 15, canC.y - 9, 1.5, PINK);
      fxDash(buf, canC.x + 11, canC.y - 5, canC.x + 15, canC.y - 7, 1.5, CYAN);
    }
  }
  if (anim === 'land') {
    drawDustPuffs(buf, [[26.0, 73.0, 2.2], [54.0, 74.0, 1.8]]);
  }

  buf.outline(rim ? RIM : INK);
  return buf;
}

const ANIMS: PixelAnim[] = [
  'idle', 'walk', 'run', 'jump', 'fall', 'land', 'hurt', 'launched', 'down', 'getup', 'death',
  'swing', 'canCrusher',
];

export const dullArt: CharacterArtModule = {
  variants: ['dull'],
  anims: ANIMS,
  heights: { dull: 96 },
  draw(variant: SpriteVariant, anim: PixelAnim, frame: number, rim: boolean): PixBuf {
    void variant;
    const a = ANIMS.includes(anim) ? anim : 'idle';
    return drawFrame(a, frame, rim);
  },
};
