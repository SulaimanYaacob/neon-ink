/**
 * RUSHER — "rubber-limbed speedster" (LF2-style chibi enemy, 80×80 cell, right-facing).
 *
 * Whip-thin, lanky spring of a fighter: very long thin arms and legs with oversized fists and
 * winged cleats, a swept-back hot-pink mohawk crest, magenta sleeveless top, dark pants, cyan
 * knee pads / wrist wraps / soles, and a short cleaver blade strapped to the lead forearm.
 * Always leaning forward, ready to streak or drop into a low slide sweep.
 *
 * Rasterised entirely with PixBuf (hard pixels, flat palette, 1 px ink outline; rim = pale blue).
 */
import { PixBuf, hex, INK_RGB, local, twoBoneIK, type RGB } from './kit';
import type { CharacterArtModule, PixelAnim, SpriteVariant } from './types';
import { PIXEL_W, PIXEL_H } from './types';

// ── palette ──────────────────────────────────────────────────────────────────
const INK: RGB = INK_RGB;
const RIM: RGB = [156, 230, 255];
const SKIN: RGB = hex('#f4c8a3');
const SKIN_DK: RGB = hex('#c88f74');
const CREST: RGB = hex('#ff7fc4');
const CREST_HI: RGB = hex('#ffc8e8');
const CREST_DK: RGB = hex('#c64c94');
const TOP: RGB = hex('#ea5a95');
const TOP_DK: RGB = hex('#a5326b');
const PANTS: RGB = hex('#262e58');
const PANTS_DK: RGB = hex('#171c38');
const CLEAT: RGB = hex('#2c3762');
const CLEAT_DK: RGB = hex('#1b2240');
const CYAN: RGB = hex('#7fe9ff');
const CYAN_DK: RGB = hex('#2f9fc8');
const PALE: RGB = hex('#eff7ff');
const STEEL_DK: RGB = hex('#8496bb');
const BLADE: RGB = hex('#dfeaf8');
const YEL: RGB = hex('#ffe27a');
const YEL_HI: RGB = hex('#fff7cc');

// ── skeleton constants ───────────────────────────────────────────────────────
const TORSO_LEN = 15.5;
const SH_SEP = 3.8;
const SH_DROP = 2.6;
const HIP_SEP = 1.9;
const LEG_U = 12.0;
const LEG_L = 12.4;
const ARM_U = 10.2;
const ARM_L = 10.4;
const HAND_R = 3.55;
const GROUND = 71.8; // ankle height for a flat planted cleat (sole bottom core = 76.0)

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
  /** crest flow: 0 = relaxed, 1.3 = streaming straight back */
  crest: number;
}

const BASE: Pose = {
  hipX: 38.4,
  hipY: 50.8,
  lean: 17,
  headTilt: -8,
  footF: [48.6, GROUND],
  footB: [31.4, 70.1],
  rotF: 0,
  rotB: 11,
  handF: [55.6, 47.4],
  handB: [27.6, 49.6],
  bendF: 1,
  bendB: 1,
  crest: 0.25,
};

function mk(o: Partial<Pose>): Pose {
  return { ...BASE, ...o };
}

/** Ankle height that puts the tilted cleat's lowest sole/stud corner exactly on the ground line. */
function footY(rot: number, lift = 0): number {
  const a = (rot * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const ext = Math.max(
    4.2 * c + 6.3 * s, // front stud
    2.2 * c + 9.8 * s, // toe bottom corner
    3.5 * c - 5.2 * s, // heel bottom corner
    4.2 * c - 2.5 * s, // rear stud
  );
  return 76.0 - ext - lift;
}

const TAU = Math.PI * 2;

function poseFor(anim: PixelAnim, f: number): Pose {
  let p: Pose;
  switch (anim) {
    case 'idle': {
      const bob = [0, 1.0, 0.3, -0.6][f] ?? 0;
      const sway = [0, 1, 0.3, -0.8][f] ?? 0;
      const rotB = 11 + sway * 1.6;
      p = mk({
        hipY: 50.8 + bob,
        lean: 17 + sway * 1.2,
        headTilt: -8 - sway * 0.8,
        footF: [48.6, GROUND],
        footB: [31.4, footY(rotB)],
        rotF: 0,
        rotB,
        handF: [55.6 + sway * 0.6, 47.4 - bob * 0.7],
        handB: [27.6 - sway * 0.7, 49.6 + bob * 0.8],
        bendF: 1,
        bendB: 1,
        crest: 0.25 + 0.06 * Math.sin(f * 1.4),
      });
      break;
    }
    case 'walk': {
      const ph = (f / 6) * TAU;
      const c = Math.cos(ph);
      const s = Math.sin(ph);
      const liftF = Math.max(0, -s) * 6.6;
      const liftB = Math.max(0, s) * 6.6;
      const rotF = liftF > 0.4 ? 14 + liftF * 1.8 : c >= 0 ? -7 * c : 13 * -c;
      const rotB = liftB > 0.4 ? 14 + liftB * 1.8 : c <= 0 ? 7 * c : -13 * c;
      p = mk({
        hipX: 39.2 + 0.6 * s,
        hipY: 49.9 + 1.0 * Math.abs(s),
        lean: 13 + 2.0 * s,
        headTilt: -7 + 2.0 * s,
        rotF,
        rotB,
        footF: [40.4 + 9.0 * c, footY(rotF, liftF)],
        footB: [40.4 - 9.0 * c, footY(rotB, liftB)],
        handF: [51.8 - 5.4 * c, 47.8 - 1.6 * c + 1.0 * Math.abs(s)],
        handB: [30.6 + 4.6 * c, 49.2 - 1.2 * c + 1.0 * Math.abs(s)],
        bendF: 1,
        bendB: 1,
        crest: 0.35 + 0.14 * Math.abs(s) + 0.05 * s,
      });
      break;
    }
    case 'run': {
      const ph = (f / 6) * TAU;
      const c = Math.cos(ph);
      const s = Math.sin(ph);
      const liftF = Math.max(0, -s) * 10.5;
      const liftB = Math.max(0, s) * 10.5;
      const rotF = liftF > 0.5 ? 14 + liftF * 1.8 : c >= 0 ? -8 * c : 20 * -c;
      const rotB = liftB > 0.5 ? 14 + liftB * 1.8 : c <= 0 ? 8 * c : -20 * c;
      p = mk({
        hipX: 40.0 + 1.1 * c,
        hipY: 50.2 + 1.7 * Math.abs(s) - 0.6 * Math.abs(c),
        lean: 33 + 3.0 * s,
        headTilt: -15 + 2.5 * s,
        rotF,
        rotB,
        footF: [40.8 + 11.6 * c, footY(rotF, liftF)],
        footB: [40.8 - 11.6 * c, footY(rotB, liftB)],
        handF: [58.5 - 4.0 * c, 45.4 - 2.2 * c + 1.6 * Math.abs(s)],
        handB: [31.8 + 6.6 * c, 48.8 + 2.0 * c + 1.4 * Math.abs(s)],
        bendF: 1,
        bendB: 1,
        crest: 1.05 + 0.22 * Math.abs(s),
      });
      break;
    }
    case 'jump': {
      p = mk({
        hipX: 40.0,
        hipY: 44.8,
        lean: 14,
        headTilt: -8,
        footF: [50.0, 57.5],
        footB: [30.5, 60.5],
        rotF: -12,
        rotB: 30,
        handF: [55.5, 35.0],
        handB: [27.5, 39.5],
        bendF: 1,
        bendB: 1,
        crest: 0.9,
      });
      break;
    }
    case 'fall': {
      p = mk({
        hipX: 39.5,
        hipY: 47.2,
        lean: 10,
        headTilt: -2,
        footF: [47.8, 64.5],
        footB: [31.2, 66.5],
        rotF: 10,
        rotB: 18,
        handF: [58.0, 41.0],
        handB: [25.5, 41.0],
        bendF: 1,
        bendB: 1,
        crest: 1.1,
      });
      break;
    }
    case 'land': {
      p = mk({
        hipX: 37.8,
        hipY: 58.6,
        lean: 27,
        headTilt: -16,
        footF: [48.5, GROUND],
        footB: [29.8, footY(10)],
        rotF: 0,
        rotB: 10,
        handF: [57.0, 63.5],
        handB: [25.8, 47.5],
        bendF: 1,
        bendB: 1,
        crest: 0.25,
      });
      break;
    }
    case 'hurt': {
      p = mk({
        hipX: 36.6,
        hipY: 51.8,
        lean: -16,
        headTilt: -18,
        footF: [48.2, 67.4],
        footB: [31.0, GROUND],
        rotF: -24,
        rotB: 2,
        handF: [49.5, 35.5],
        handB: [25.5, 33.0],
        bendF: 1,
        bendB: 1,
        crest: 0.08,
      });
      break;
    }
    case 'launched': {
      p = mk({
        hipX: 37.5,
        hipY: 40.5,
        lean: -42,
        headTilt: -10,
        footF: [55.5, 48.0],
        footB: [48.5, 53.0],
        rotF: 28,
        rotB: 36,
        handF: [48.0, 27.0],
        handB: [24.5, 28.5],
        bendF: 1,
        bendB: 1,
        crest: 1.15,
      });
      break;
    }
    case 'down': {
      if (f === 0) {
        p = mk({
          hipX: 46.0,
          hipY: 58.0,
          lean: -74,
          headTilt: 6,
          footF: [58.5, 52.5],
          footB: [53.5, 56.5],
          rotF: -35,
          rotB: -18,
          handF: [40.0, 45.5],
          handB: [30.5, 42.5],
          bendF: 1,
          bendB: 1,
          crest: 0.25,
        });
      } else {
        p = mk({
          hipX: 45.5,
          hipY: 70.6,
          lean: -86,
          headTilt: 0,
          footF: [56.5, 66.2],
          footB: [61.0, 70.2],
          rotF: -55,
          rotB: -6,
          handF: [40.5, 68.5],
          handB: [22.0, 71.2],
          bendF: -1,
          bendB: 1,
          crest: 0.05,
        });
      }
      break;
    }
    case 'getup': {
      if (f === 0) {
        p = mk({
          hipX: 36.5,
          hipY: 60.5,
          lean: 34,
          headTilt: -20,
          footF: [48.5, GROUND],
          footB: [29.8, footY(9)],
          rotF: 0,
          rotB: 9,
          handF: [57.0, 64.0],
          handB: [33.5, 66.5],
          bendF: 1,
          bendB: 1,
          crest: 0.2,
        });
      } else {
        p = mk({
          hipX: 38.2,
          hipY: 54.6,
          lean: 24,
          headTilt: -12,
          footF: [47.5, GROUND],
          footB: [31.0, footY(9)],
          rotF: 0,
          rotB: 9,
          handF: [56.0, 51.5],
          handB: [29.5, 53.5],
          bendF: 1,
          bendB: 1,
          crest: 0.35,
        });
      }
      break;
    }
    case 'death': {
      if (f === 0) {
        p = mk({
          hipX: 38.0,
          hipY: 50.5,
          lean: -18,
          headTilt: -22,
          footF: [47.0, 68.0],
          footB: [31.0, GROUND - 1.0],
          rotF: -18,
          rotB: 6,
          handF: [51.5, 34.5],
          handB: [25.0, 31.5],
          bendF: 1,
          bendB: 1,
          crest: 0.2,
        });
      } else if (f === 1) {
        p = mk({
          hipX: 37.5,
          hipY: 40.0,
          lean: -64,
          headTilt: -8,
          footF: [57.5, 46.0],
          footB: [50.5, 51.0],
          rotF: 26,
          rotB: 34,
          handF: [47.0, 31.0],
          handB: [24.5, 24.5],
          bendF: 1,
          bendB: 1,
          crest: 1.15,
        });
      } else if (f === 2) {
        p = mk({
          hipX: 36.0,
          hipY: 45.0,
          lean: -122,
          headTilt: 4,
          footF: [51.5, 27.0],
          footB: [50.0, 31.0],
          rotF: -20,
          rotB: -30,
          handF: [42.0, 51.0],
          handB: [24.0, 43.0],
          bendF: 1,
          bendB: 1,
          crest: 0.8,
        });
      } else if (f === 3) {
        p = mk({
          hipX: 40.5,
          hipY: 61.2,
          lean: -74,
          headTilt: 6,
          footF: [57.5, 52.5],
          footB: [51.5, 56.5],
          rotF: -42,
          rotB: -24,
          handF: [44.0, 57.5],
          handB: [23.5, 52.5],
          bendF: 1,
          bendB: 1,
          crest: 0.3,
        });
      } else if (f === 4) {
        p = mk({
          hipX: 44.5,
          hipY: 68.8,
          lean: -85,
          headTilt: 4,
          footF: [56.5, 64.5],
          footB: [59.8, 69.4],
          rotF: -48,
          rotB: -10,
          handF: [40.5, 67.6],
          handB: [23.5, 66.8],
          bendF: -1,
          bendB: 1,
          crest: 0.12,
        });
      } else {
        p = mk({
          hipX: 45.5,
          hipY: 70.6,
          lean: -87,
          headTilt: 2,
          footF: [57.5, 67.6],
          footB: [61.5, 70.3],
          rotF: -32,
          rotB: -4,
          handF: [41.8, 70.6],
          handB: [21.5, 70.6],
          bendF: -1,
          bendB: 1,
          crest: 0.03,
        });
      }
      break;
    }
    case 'streak': {
      if (f === 0) {
        // coil: blade arm cocked back/up, crouched on the balls of the feet
        p = mk({
          hipX: 38.2,
          hipY: 55.0,
          lean: 22,
          headTilt: -14,
          footF: [48.2, GROUND],
          footB: [30.2, footY(12)],
          rotF: 0,
          rotB: 12,
          handF: [35.2, 37.5],
          handB: [47.5, 50.5],
          bendF: 1,
          bendB: 1,
          crest: 0.25,
        });
      } else if (f === 1) {
        // dash slash: low forward lunge, blade arm whipping forward
        p = mk({
          hipX: 42.2,
          hipY: 53.6,
          lean: 39,
          headTilt: -15,
          footF: [55.0, 69.2],
          footB: [28.0, 67.6],
          rotF: 12,
          rotB: 32,
          handF: [64.0, 47.0],
          handB: [28.5, 44.0],
          bendF: 1,
          bendB: 1,
          crest: 1.3,
        });
      } else if (f === 2) {
        // full follow-through: arm swept low across, back leg trailing in the air
        p = mk({
          hipX: 43.2,
          hipY: 54.6,
          lean: 43,
          headTilt: -17,
          footF: [54.2, GROUND],
          footB: [26.5, 66.6],
          rotF: 0,
          rotB: 40,
          handF: [62.5, 57.0],
          handB: [30.0, 48.0],
          bendF: 1,
          bendB: 1,
          crest: 1.35,
        });
      } else {
        // recover: settling back upright, blade trailing low
        p = mk({
          hipX: 40.6,
          hipY: 52.8,
          lean: 22,
          headTilt: -10,
          footF: [47.8, GROUND],
          footB: [32.0, footY(14)],
          rotF: 0,
          rotB: 14,
          handF: [47.5, 55.0],
          handB: [28.0, 46.5],
          bendF: 1,
          bendB: 1,
          crest: 0.7,
        });
      }
      break;
    }
    case 'slideSweep': {
      if (f === 0) {
        // drop: deep coil, blade arm pulled back
        p = mk({
          hipX: 37.6,
          hipY: 59.6,
          lean: 27,
          headTilt: -16,
          footF: [48.0, GROUND],
          footB: [30.0, footY(14)],
          rotF: 0,
          rotB: 14,
          handF: [34.8, 51.0],
          handB: [47.0, 52.0],
          bendF: 1,
          bendB: 1,
          crest: 0.3,
        });
      } else if (f === 1) {
        // slide start: torso drops back, lead leg shoots forward, blade arm trails along the floor
        p = mk({
          hipX: 37.0,
          hipY: 64.0,
          lean: -22,
          headTilt: -10,
          footF: [62.0, 70.1],
          footB: [33.5, 69.4],
          rotF: -35,
          rotB: 15,
          handF: [19.5, 61.5],
          handB: [47.0, 50.0],
          bendF: 1,
          bendB: 1,
          crest: 1.3,
        });
      } else if (f === 2) {
        // full low slide: lead leg extended flat, skid sparks spraying behind
        p = mk({
          hipX: 39.0,
          hipY: 64.5,
          lean: -26,
          headTilt: -12,
          footF: [62.8, 69.9],
          footB: [35.5, 69.4],
          rotF: -40,
          rotB: 15,
          handF: [20.5, 60.5],
          handB: [49.0, 51.0],
          bendF: 1,
          bendB: 1,
          crest: 1.4,
        });
      } else {
        // sweep finish: torso rising while the lead boot sweeps a crescent
        p = mk({
          hipX: 40.5,
          hipY: 61.8,
          lean: -6,
          headTilt: -10,
          footF: [61.0, 70.5],
          footB: [34.0, 69.0],
          rotF: -22,
          rotB: 18,
          handF: [25.5, 62.5],
          handB: [52.0, 55.5],
          bendF: 1,
          bendB: 1,
          crest: 1.0,
        });
      }
      break;
    }
    default:
      p = mk({});
  }
  return p;
}

// ── joints ───────────────────────────────────────────────────────────────────
interface Joints {
  hip: Pt;
  neck: Pt;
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
  const shF = { x: shRoot.x + fw.x * SH_SEP, y: shRoot.y + fw.y * SH_SEP };
  const shB = { x: shRoot.x - fw.x * SH_SEP, y: shRoot.y - fw.y * SH_SEP };
  const hr = ((p.lean + p.headTilt) * Math.PI) / 180;
  const hfw = { x: Math.cos(hr), y: Math.sin(hr) };
  const hup = { x: Math.sin(hr), y: -Math.cos(hr) };
  const head = {
    x: neck.x + up.x * 6.2 + fw.x * 1.2,
    y: neck.y + up.y * 6.2 + fw.y * 1.2,
  };
  const hipF = { x: hip.x + fw.x * HIP_SEP, y: hip.y + fw.y * HIP_SEP + 0.3 };
  const hipB = { x: hip.x - fw.x * HIP_SEP, y: hip.y - fw.y * HIP_SEP + 0.3 };

  const ikF = twoBoneIK(shF, { x: p.handF[0], y: p.handF[1] }, ARM_U, ARM_L, p.bendF);
  const ikB = twoBoneIK(shB, { x: p.handB[0], y: p.handB[1] }, ARM_U, ARM_L, p.bendB);
  const lkF = twoBoneIK(hipF, { x: p.footF[0], y: p.footF[1] }, LEG_U, LEG_L, -1);
  const lkB = twoBoneIK(hipB, { x: p.footB[0], y: p.footB[1] }, LEG_U, LEG_L, -1);
  return {
    hip, neck, head, fw, up, hfw, hup, shF, shB,
    armF: { elbow: ikF.joint, hand: ikF.end },
    armB: { elbow: ikB.joint, hand: ikB.end },
    legF: { knee: lkF.joint, foot: lkF.end },
    legB: { knee: lkB.joint, foot: lkB.end },
    hipF, hipB,
  };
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

function polyInk(buf: PixBuf, pts: Array<[number, number]>, c: RGB, grow = 1.25): void {
  let cx = 0;
  let cy = 0;
  for (const [x, y] of pts) { cx += x; cy += y; }
  cx /= pts.length;
  cy /= pts.length;
  const big = pts.map(([x, y]): [number, number] => {
    const dx = x - cx;
    const dy = y - cy;
    const l = Math.hypot(dx, dy) || 1;
    return [x + (dx / l) * grow * 1.6, y + (dy / l) * grow * 1.6];
  });
  buf.poly(big, INK);
  buf.poly(pts, c);
}

/** Rotate boot-local points where x = along the toe and y = up from the ankle. */
function rotPts(o: Pt, deg: number, pts: Array<[number, number]>): Array<[number, number]> {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return pts.map(([x, y]) => [o.x + x * c + y * s, o.y + x * s - y * c] as [number, number]);
}

// ── head: swept-back pink crest + big shonen eye ─────────────────────────────
function drawHead(buf: PixBuf, j: Joints, flow: number, blink: boolean): void {
  const a = j.hfw;
  const b = j.hup;
  const L = (u: number, v: number): [number, number] => [
    j.head.x + a.x * u + b.x * v,
    j.head.y + a.y * u + b.y * v,
  ];
  const P = (pts: Array<[number, number]>, c: RGB): void => {
    buf.poly(pts.map(([u, v]) => L(u, v)), c);
  };
  const fl = 3.4 * flow;
  const fd = 1.0 * flow;
  // When lying on his back the swept-back crest splays out along the ground instead of sinking below it.
  const flat = j.hup.x < -0.45;
  const C = (u: number, v: number): [number, number] => {
    const p = L(u, v);
    return [p[0], flat ? Math.min(p[1], 73.6) : p[1]];
  };
  const PC = (pts: Array<[number, number]>, c: RGB): void => {
    buf.poly(pts.map(([u, v]) => C(u, v)), c);
  };

  // three swept-back crest fins (drawn before the skull so their roots tuck behind it)
  // rear fin
  PC([[-2.8 - fl * 0.6, 3.4 - fd], [-10.2 - fl * 1.05, 5.8 - fd * 0.4], [-4.2, 0.6]], CREST_DK);
  PC([[-3.2 - fl * 0.6, 3.0 - fd * 0.8], [-9.0 - fl * 1.0, 4.8 - fd * 0.4], [-4.4, 1.2]], CREST);
  // mid fin
  PC([[-0.6 - fl * 0.5, 4.8 - fd * 0.6], [-8.2 - fl, 10.8 - fd], [-3.6, 3.6]], CREST_DK);
  PC([[-1.0 - fl * 0.5, 4.5 - fd * 0.5], [-7.2 - fl, 9.6 - fd], [-3.4, 4.2]], CREST);
  // front/top fin (tallest)
  PC([[0.7 - fl * 0.25, 5.0 - fd * 0.4], [-3.2 - fl, 12.8 - fd * 1.2], [-1.7, 4.5]], CREST_DK);
  PC([[0.3 - fl * 0.25, 4.9 - fd * 0.4], [-2.4 - fl, 11.7 - fd * 1.1], [-1.7, 4.9]], CREST);
  // hot highlight tips
  PC([[0.1 - fl * 0.2, 5.9], [-2.1 - fl * 0.85, 10.8 - fd], [0.1 - fl * 0.10, 7.4]], CREST_HI);
  PC([[-1.5 - fl * 0.4, 5.7], [-6.1 - fl * 0.8, 9.1 - fd * 0.8], [-2.6, 5.6]], CREST_HI);

  // skull (shifted slightly forward)
  const skull = L(0.15, 0.25);
  buf.disc(skull[0], skull[1], 5.45, SKIN);
  // jaw / chin bump
  const chin = L(2.4, -2.9);
  buf.disc(chin[0], chin[1], 2.7, SKIN);
  // shaded back of head / temple
  const back = L(-3.1, 0.4);
  buf.disc(back[0], back[1], 2.5, SKIN_DK);
  // hairline stubble on the shaved side (dark pink) + sideburn
  P([[-3.9, 2.6], [-2.6, 3.6], [-1.2, 2.4], [-2.4, 1.2], [-3.2, -0.2], [-4.4, 0.6]], CREST_DK);
  P([[-2.6, 0.8], [-1.6, 0.2], [-2.2, -1.8], [-3.4, -1.2]], CREST_DK);
  // little ear notch
  {
    const ear = L(-1.0, 0.1);
    buf.disc(ear[0], ear[1], 1.45, SKIN_DK);
    buf.set(ear[0] + 0.4, ear[1], CREST_DK);
  }

  // big eye: white block, ink pupil, cyan glint; angry pink brow
  if (blink) {
    const m0 = L(1.7, 0.7);
    const m1 = L(4.6, 0.4);
    buf.line(m0[0], m0[1], m1[0], m1[1], 1.3, INK);
    const br0 = L(0.8, 2.9);
    const br1 = L(4.9, 3.7);
    buf.line(br0[0], br0[1], br1[0], br1[1], 1.6, CREST_DK);
  } else {
    P([[1.3, -0.5], [4.5, -0.3], [4.4, 3.1], [1.5, 2.8]], PALE);
    const pup = L(2.55, 1.2);
    buf.disc(pup[0], pup[1], 1.05, INK);
    buf.rect(Math.round(pup[0] - 0.3), Math.round(pup[1] - 0.6), 2, 2, INK);
    const gl = L(3.15, 2.2);
    buf.set(gl[0], gl[1], CYAN);
    // upper lid + brow slash
    const lid0 = L(1.2, 2.9);
    const lid1 = L(4.6, 3.2);
    buf.line(lid0[0], lid0[1], lid1[0], lid1[1], 1.1, INK);
    const br0 = L(0.4, 3.6);
    const br1 = L(5.1, 4.3);
    buf.line(br0[0], br0[1], br1[0], br1[1], 1.7, CREST_DK);
  }

  // nose tick + confident smirk with a tooth glint
  const n0 = L(4.9, -0.7);
  const n1 = L(5.5, -1.3);
  buf.line(n0[0], n0[1], n1[0], n1[1], 1.1, SKIN_DK);
  const m0 = L(2.6, -2.7);
  const m1 = L(4.9, -2.0);
  buf.line(m0[0], m0[1], m1[0], m1[1], 1.3, INK);
  const t0 = L(4.4, -2.35);
  buf.set(t0[0], t0[1], PALE);
  // cheek mark
  const ck = L(2.4, -1.6);
  buf.set(ck[0], ck[1], SKIN_DK);
}

// ── oversized winged cleat ───────────────────────────────────────────────────
function drawCleat(buf: PixBuf, foot: Foot, rot: number, dark: boolean): void {
  const o: Pt = { x: foot[0], y: foot[1] };
  const soleC = dark ? CYAN_DK : CYAN;
  const toeC = dark ? STEEL_DK : PALE;
  const bodyC = dark ? CLEAT_DK : CLEAT;
  const wingC = dark ? CYAN_DK : CYAN;

  // heel wing fin (behind the boot body)
  buf.poly(rotPts(o, rot, [[-5.0, 1.6], [-8.6, 4.8], [-6.8, 1.0], [-5.6, -0.8]] as Array<[number, number]>), wingC);
  // sole
  buf.poly(rotPts(o, rot, [[-5.2, -2.2], [9.8, -2.2], [9.8, -3.5], [-5.2, -3.5]] as Array<[number, number]>), soleC);
  // studs
  for (const s0 of [-2.5, 1.5, 4.8]) {
    buf.poly(rotPts(o, rot, [[s0, -3.4], [s0 + 1.5, -3.4], [s0 + 1.3, -4.2], [s0 + 0.2, -4.2]] as Array<[number, number]>), soleC);
  }
  // upper
  buf.poly(rotPts(o, rot, [
    [-5.4, 2.4], [-3.6, 3.6], [1.8, 3.6], [2.7, 2.1], [6.0, 2.1], [8.8, 1.2],
    [9.8, -0.8], [9.8, -2.2], [-5.2, -2.2], [-5.6, 0.6],
  ] as Array<[number, number]>), bodyC);
  // toe cap
  buf.poly(rotPts(o, rot, [[6.1, 2.0], [8.8, 1.2], [9.8, -0.8], [9.8, -2.2], [6.1, -2.2], [6.8, 0.2]] as Array<[number, number]>), toeC);
  if (!dark) {
    const sep = rotPts(o, rot, [[6.3, 1.9], [6.1, -2.2]]);
    buf.line(sep[0]![0], sep[0]![1], sep[1]![0], sep[1]![1], 1.1, INK);
    const gl = rotPts(o, rot, [[7.9, 0.5], [8.6, -0.9]]);
    buf.line(gl[0]![0], gl[0]![1], gl[1]![0], gl[1]![1], 1.0, [255, 255, 255]);
    // tongue / strap
    buf.poly(rotPts(o, rot, [[1.2, 3.6], [2.6, 3.6], [2.0, 1.4], [0.6, 1.4]] as Array<[number, number]>), CREST);
    // laces
    const l0 = rotPts(o, rot, [[3.4, 2.0], [5.6, 1.7]]);
    buf.line(l0[0]![0], l0[0]![1], l0[1]![0], l0[1]![1], 1.1, CREST_DK);
  }
  // ankle cuff line
  const c0 = rotPts(o, rot, [[-4.6, 2.8], [1.4, 2.8]]);
  buf.line(c0[0]![0], c0[0]![1], c0[1]![0], c0[1]![1], 1.2, dark ? CLEAT_DK : CYAN_DK);
}

function drawLeg(buf: PixBuf, hip: Pt, leg: { knee: Pt; foot: Pt }, rot: number, front: boolean): void {
  const pants = front ? PANTS : PANTS_DK;
  const shin = front ? PANTS : PANTS_DK;
  const kw = front ? 3.7 : 3.5;
  const sw = front ? 3.1 : 2.9;
  if (front) {
    seg(buf, hip, leg.knee, kw, pants, true);
    seg(buf, leg.knee, leg.foot, sw, shin, true);
  } else {
    seg(buf, hip, leg.knee, kw, pants);
    seg(buf, leg.knee, leg.foot, sw, shin);
  }
  // cyan side stripe down the thigh
  {
    const dx = leg.knee.x - hip.x;
    const dy = leg.knee.y - hip.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const s0 = { x: hip.x + dx * 0.35 + nx * (front ? 1.3 : -1.3), y: hip.y + dy * 0.35 + ny * (front ? 1.3 : -1.3) };
    const s1 = { x: hip.x + dx * 0.85 + nx * (front ? 1.3 : -1.3), y: hip.y + dy * 0.85 + ny * (front ? 1.3 : -1.3) };
    buf.line(s0.x, s0.y, s1.x, s1.y, 0.9, front ? CYAN_DK : PANTS);
  }
  // knee pad
  const kp = leg.knee;
  if (front) {
    ball(buf, kp.x, kp.y, 2.45, CYAN_DK, true);
    buf.disc(kp.x + 0.55, kp.y - 0.55, 1.55, CYAN);
    buf.set(kp.x + 1.1, kp.y - 1.0, PALE);
  } else {
    buf.disc(kp.x, kp.y, 2.25, CYAN_DK);
    buf.disc(kp.x + 0.4, kp.y - 0.4, 1.0, PANTS_DK);
  }
  drawCleat(buf, [leg.foot.x, leg.foot.y], rot, !front);
}

// ── sleeveless top / torso ───────────────────────────────────────────────────
function drawTorso(buf: PixBuf, j: Joints): void {
  const { hip, fw, up } = j;
  const L = (a: number, b: number): Pt => local(hip, fw, up, a, b);

  // pelvis in dark pants
  const pv = L(0.2, 0.6);
  ball(buf, pv.x, pv.y, 4.1, PANTS, true);
  const pvb = L(-2.2, 0.2);
  buf.disc(pvb.x, pvb.y, 2.0, PANTS_DK);

  // torso barrel with ink underlay
  const h0 = L(0, 1.6);
  const n0 = L(0, TORSO_LEN - 0.6);
  buf.line(h0.x, h0.y, n0.x, n0.y, 10.4, INK);
  const chest = L(0.7, TORSO_LEN - 4.4);
  buf.disc(chest.x, chest.y, 5.75, INK);
  buf.line(h0.x, h0.y, n0.x, n0.y, 8.4, TOP);
  buf.disc(chest.x, chest.y, 4.7, TOP);

  // back shade strip
  const sb0 = L(-3.3, 2.4);
  const sb1 = L(-3.1, TORSO_LEN - 3.2);
  buf.line(sb0.x, sb0.y, sb1.x, sb1.y, 2.1, TOP_DK);

  // cyan collar trim + hem
  const c0 = L(-3.2, TORSO_LEN - 1.3);
  const c1 = L(3.3, TORSO_LEN - 1.3);
  buf.line(c0.x, c0.y, c1.x, c1.y, 1.5, CYAN);
  const hl0 = L(-3.4, 1.4);
  const hl1 = L(3.6, 1.4);
  buf.line(hl0.x, hl0.y, hl1.x, hl1.y, 1.6, CYAN);
  // chest slash emblem (pale pink bolt)
  const e0 = L(-1.2, TORSO_LEN - 5.4);
  const e1 = L(2.2, TORSO_LEN - 9.0);
  buf.line(e0.x, e0.y, e1.x, e1.y, 1.7, CREST_HI);
  // armhole trim on the front side
  const ah0 = L(3.2, TORSO_LEN - 4.2);
  const ah1 = L(2.6, TORSO_LEN - 7.2);
  buf.line(ah0.x, ah0.y, ah1.x, ah1.y, 1.2, CYAN_DK);
  // fold tick at the waist
  const f0 = L(0.8, 4.2);
  const f1 = L(2.6, 3.0);
  buf.line(f0.x, f0.y, f1.x, f1.y, 1.1, TOP_DK);
}

// ── arms + forearm cleaver ───────────────────────────────────────────────────
function drawArm(buf: PixBuf, shoulder: Pt, arm: { elbow: Pt; hand: Pt }, front: boolean, withBlade: boolean): void {
  const skin = front ? SKIN : SKIN_DK;
  const shade = front ? SKIN_DK : PANTS_DK;
  const uw = front ? 3.2 : 3.0;
  const fw = front ? 3.5 : 3.2;
  // shoulder cap (bare skin, sleeveless)
  if (front) ball(buf, shoulder.x, shoulder.y, 2.55, SKIN, true);
  else buf.disc(shoulder.x, shoulder.y, 2.4, SKIN_DK);
  // upper arm + forearm (ink underlay on the lead arm keeps it readable over the torso)
  if (front) {
    seg(buf, shoulder, arm.elbow, uw, skin, true);
    seg(buf, arm.elbow, arm.hand, fw, skin, true);
  } else {
    seg(buf, shoulder, arm.elbow, uw, skin);
    seg(buf, arm.elbow, arm.hand, fw, skin);
  }
  // elbow crease
  const ux = arm.hand.x - arm.elbow.x;
  const uy = arm.hand.y - arm.elbow.y;
  const len = Math.hypot(ux, uy) || 1;
  const nx = -uy / len;
  const ny = ux / len;
  if (front) {
    buf.disc(arm.elbow.x + 0.3, arm.elbow.y + 0.3, 1.3, SKIN);
    // cyan wrist wrap just before the fist
    const c = { x: arm.hand.x - (ux / len) * 3.9, y: arm.hand.y - (uy / len) * 3.9 };
    buf.line(c.x + nx * 2.5, c.y + ny * 2.5, c.x - nx * 2.5, c.y - ny * 2.5, 2.3, CYAN_DK);
    buf.line(c.x + nx * 1.6 - 0.3, c.y + ny * 1.6 - 0.3, c.x - nx * 1.6 - 0.3, c.y - ny * 1.6 - 0.3, 0.9, CYAN);
  } else {
    const c = { x: arm.hand.x - (ux / len) * 3.9, y: arm.hand.y - (uy / len) * 3.9 };
    buf.line(c.x + nx * 2.3, c.y + ny * 2.3, c.x - nx * 2.3, c.y - ny * 2.3, 2.0, PANTS);
  }
  // oversized fist
  if (front) {
    ball(buf, arm.hand.x, arm.hand.y, HAND_R, SKIN, true);
    // knuckle ridge + thumb
    const k0 = { x: arm.hand.x + (ux / len) * 1.6 - nx * 1.2, y: arm.hand.y + (uy / len) * 1.6 - ny * 1.2 };
    const k1 = { x: k0.x + nx * 2.6, y: k0.y + ny * 2.6 };
    buf.line(k0.x, k0.y, k1.x, k1.y, 1.1, SKIN_DK);
    const th = { x: arm.hand.x - (ux / len) * 1.8 - nx * 2.2, y: arm.hand.y - (uy / len) * 1.8 - ny * 2.2 };
    buf.disc(th.x, th.y, 1.45, SKIN_DK);
  } else {
    buf.disc(arm.hand.x, arm.hand.y, HAND_R - 0.15, SKIN_DK);
    buf.disc(arm.hand.x - 0.9, arm.hand.y + 0.9, 1.2, PANTS_DK);
  }

  if (!withBlade || !front) return;

  // forearm cleaver: strapped on the outer forearm, extends past the fist
  const n2: Pt = { x: uy / len, y: -ux / len };
  const W = (a2: number, b2: number): [number, number] => [
    arm.elbow.x + (ux / len) * a2 + n2.x * b2,
    arm.elbow.y + (uy / len) * a2 + n2.y * b2,
  ];
  const LL = len;
  const bladePts: Array<[number, number]> = [
    W(LL * 0.34, 1.0),
    W(LL * 0.5, 4.3),
    W(LL * 0.86, 4.4),
    W(LL + 5.6, 1.7),
    W(LL + 2.0, 0.5),
    W(LL * 0.55, 0.5),
  ];
  // bracer strap across the forearm
  const st0 = W(LL * 0.52, -2.3);
  const st1 = W(LL * 0.52, 2.6);
  buf.line(st0[0], st0[1], st1[0], st1[1], 2.0, CYAN_DK);
  polyInk(buf, bladePts, BLADE, 1.15);
  // blade bevel + cutting edge
  const e0 = W(LL * 0.54, 3.6);
  const e1 = W(LL * 0.86, 3.6);
  const e2 = W(LL + 4.8, 1.9);
  buf.line(e0[0], e0[1], e1[0], e1[1], 1.25, CYAN);
  buf.line(e1[0], e1[1], e2[0], e2[1], 1.25, CYAN);
  // dark spine along the base
  const sp0 = W(LL * 0.42, 1.3);
  const sp1 = W(LL * 0.78, 1.0);
  buf.line(sp0[0], sp0[1], sp1[0], sp1[1], 1.0, STEEL_DK);
  // glint at the heel of the blade
  const gh = W(LL * 0.62, 3.1);
  buf.set(gh[0], gh[1], PALE);
}

// ── FX ───────────────────────────────────────────────────────────────────────
const clampN = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function fxLine(buf: PixBuf, x0: number, y0: number, x1: number, y1: number, w: number, c: RGB): void {
  buf.line(x0, y0, x1, y1, w + 2.2, INK);
  buf.line(x0, y0, x1, y1, w, c);
}

function fxDisc(buf: PixBuf, x: number, y: number, r: number, c: RGB): void {
  buf.disc(x, y, r + 1.1, INK);
  buf.disc(x, y, r, c);
}

/** Tapered crescent slash trail. Angles in degrees, screen space (0 = right, -90 = up). */
function fxArc(buf: PixBuf, cx: number, cy: number, r: number, a0: number, a1: number, w: number, c: RGB): void {
  const steps = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 4));
  const pts: Array<{ x: number; y: number; w: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = ((a0 + (a1 - a0) * t) * Math.PI) / 180;
    const taper = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.05));
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, w: w * taper });
  }
  for (const p of pts) buf.disc(p.x, p.y, p.w * 0.5 + 1.1, INK);
  for (const p of pts) buf.disc(p.x, p.y, Math.max(0.55, p.w * 0.5), c);
}

function drawStreakFx(buf: PixBuf, f: number): void {
  if (f === 1) {
    fxLine(buf, 7.5, 48.5, 17.5, 47.8, 1.6, PALE);
    fxLine(buf, 6.2, 55.0, 15.0, 54.6, 1.6, CYAN);
    fxLine(buf, 9.0, 61.5, 18.0, 61.0, 1.4, PALE);
  } else if (f === 2) {
    fxLine(buf, 6.5, 42.5, 14.0, 41.6, 1.8, CYAN);
    fxLine(buf, 5.8, 49.5, 13.0, 49.0, 1.6, PALE);
    fxLine(buf, 6.4, 57.0, 15.0, 56.4, 1.8, CYAN);
    fxArc(buf, 49.5, 49.5, 21.0, -76, 11, 2.3, PALE);
    fxArc(buf, 49.5, 49.5, 17.3, -62, 15, 1.7, CYAN);
  } else if (f === 3) {
    fxLine(buf, 9.0, 47.5, 16.5, 47.2, 1.4, CYAN);
    fxLine(buf, 8.2, 55.0, 14.5, 55.2, 1.3, PALE);
  }
}

// ── frame renderer ───────────────────────────────────────────────────────────
function drawFrame(anim: PixelAnim, f: number, rim: boolean): PixBuf {
  const buf = new PixBuf(PIXEL_W, PIXEL_H);
  const p = poseFor(anim, f);
  const j = solveJoints(p);

  // background speed / skid FX behind the fighter
  if (anim === 'streak') drawStreakFx(buf, f);
  if (anim === 'slideSweep') {
    // long speed lines behind the slide are drawn under the body so the silhouette stays crisp
    if (f === 1) {
      fxLine(buf, 7.6, 58.5, 15.0, 58.0, 1.6, PALE);
      fxLine(buf, 6.2, 52.0, 13.0, 51.4, 1.5, CYAN);
    } else if (f === 2) {
      fxLine(buf, 6.6, 56.0, 14.0, 55.2, 1.7, CYAN);
      fxLine(buf, 6.0, 49.0, 12.5, 48.2, 1.6, PALE);
    } else if (f === 3) {
      fxLine(buf, 8.2, 56.0, 15.0, 56.4, 1.5, CYAN);
    }
  }

  // back arm (shaded)
  drawArm(buf, j.shB, j.armB, false, false);
  // back leg
  drawLeg(buf, j.hipB, j.legB, p.rotB, false);
  // torso
  drawTorso(buf, j);
  // front leg (ink underlay over the pelvis)
  drawLeg(buf, j.hipF, j.legF, p.rotF, true);
  // head + crest on top
  const blink = anim === 'idle' && f === 2;
  drawHead(buf, j, p.crest, blink);
  // lead arm with forearm cleaver
  drawArm(buf, j.shF, j.armF, true, true);

  // foreground FX (skid sparks and the finishing sweep crescent)
  if (anim === 'streak' && f === 1) {
    fxLine(buf, 67.5, 42.0, 72.5, 38.0, 1.6, PALE);
    fxLine(buf, 68.0, 50.5, 73.0, 50.0, 1.5, CYAN);
  }
  if (anim === 'slideSweep') {
    if (f === 1) {
      fxLine(buf, 21.5, 73.2, 29.0, 72.4, 1.9, YEL);
      fxLine(buf, 14.5, 70.2, 22.0, 70.8, 1.6, YEL_HI);
      fxLine(buf, 10.0, 66.8, 18.0, 67.4, 1.5, PALE);
    } else if (f === 2) {
      fxLine(buf, 23.5, 73.2, 32.0, 71.8, 2.0, YEL);
      fxLine(buf, 16.5, 70.6, 26.0, 71.2, 1.6, YEL_HI);
      fxLine(buf, 11.5, 67.2, 21.0, 65.8, 1.7, YEL);
      fxDisc(buf, 27.5, 72.0, 1.6, PALE);
      fxDisc(buf, 22.5, 73.2, 1.25, YEL_HI);
    } else if (f === 3) {
      fxArc(buf, 57.0, 68.0, 16.0, -36, 16, 2.0, YEL);
      fxArc(buf, 57.0, 68.0, 11.6, -26, 11, 1.5, YEL_HI);
      fxLine(buf, 13.0, 68.8, 21.0, 68.3, 1.4, PALE);
    } else if (f === 0) {
      fxLine(buf, 20.5, 73.6, 27.5, 73.4, 1.5, YEL);
    }
  }
  if (anim === 'land') {
    fxDisc(buf, 26.0, 74.4, 1.8, PALE);
    fxDisc(buf, 54.5, 74.6, 1.6, CYAN);
  }
  buf.outline(rim ? RIM : INK);
  return buf;
}

const ANIMS: PixelAnim[] = [
  'idle', 'walk', 'run', 'jump', 'fall', 'land', 'hurt', 'launched', 'down', 'getup', 'death',
  'streak', 'slideSweep',
];

export const rusherArt: CharacterArtModule = {
  variants: ['rusher'],
  anims: ANIMS,
  heights: { rusher: 104 },
  draw(variant: SpriteVariant, anim: PixelAnim, frame: number, rim: boolean): PixBuf {
    void variant;
    const a = ANIMS.includes(anim) ? anim : 'idle';
    return drawFrame(a, frame, rim);
  },
};
