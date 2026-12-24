/**
 * DULL — "Tomb-bell penitent" brute (dark-fantasy chibi enemy, 80×80 cell, right-facing).
 *
 * A squat, top-heavy hooded gravedigger-penitent in a ragged charcoal/slate habit: tiny square
 * cowl with a glowing rose-ember slit, rusted iron shoulder plates, a bone-bead rosary, heavy
 * hobnailed boots with iron toes, massive leather forearms. Weapon: a huge iron reliquary
 * censer-mallet ("bell-can") — riveted iron/copper head, glowing rose-ember label band, ember
 * slit vents, faint ghost-cyan striking rim, hanging chain + wax drip.
 *
 * Rasterised entirely with PixBuf (hard pixels, flat palette, 1 px ink outline; rim = pale blue).
 */
import { PixBuf, hex, INK_RGB, local, twoBoneIK, type RGB } from './kit';
import type { CharacterArtModule, PixelAnim, SpriteVariant } from './types';
import { PIXEL_W, PIXEL_H } from './types';

// ── palette (muted crypt tones, ember/cyan accents stay bright) ─────────────
const INK: RGB = INK_RGB;
const RIM: RGB = [186, 214, 232];
const HABIT: RGB = hex('#43485b'); // ragged habit / cowl (charcoal slate)
const HABIT_HI: RGB = hex('#69718b'); // lit folds / cowl brim
const HABIT_DK: RGB = hex('#2b2f3f'); // back folds, shaded cowl
const SOOT: RGB = hex('#1c1c26'); // undersuit, leather gloves, boots
const SOOT_DK: RGB = hex('#111219'); // far limbs, haft, deep shade
const IRON: RGB = hex('#5b6074'); // rusted iron pauldrons / can body
const IRON_HI: RGB = hex('#8f97b0'); // lit iron rims, rivets, bevels
const IRON_DK: RGB = hex('#393d4d'); // shaded iron
const RUST: RGB = hex('#96532f'); // copper bands, rust streaks
const RUST_HI: RGB = hex('#cf8650'); // lit copper / rust highlights
const RUST_DK: RGB = hex('#552d1f'); // rust shade
const BONE: RGB = hex('#c9b68d'); // rosary beads, wax, haft wraps
const BONE_HI: RGB = hex('#f2e6c2'); // hot bone / wax highlight
const EMBER: RGB = hex('#ff5b3d'); // rose-ember visor, label band, embers
const EMBER_HI: RGB = hex('#ffd28c'); // hot ember core
const EMBER_DK: RGB = hex('#a82b30'); // ember shade / cooled glow
const CYAN: RGB = hex('#7cdcde'); // faint ghost-cyan reliquary rim
const CYAN_HI: RGB = hex('#d6fdf8'); // rim glint
const CYAN_DK: RGB = hex('#2e7f8b'); // rim shade
const STEEL: RGB = hex('#4b5063'); // iron can body (kept readable vs dark crypt)
const STEEL_HI: RGB = hex('#7b839c'); // can bevel / specular
const STEEL_DK: RGB = hex('#2c303e'); // can shade
const PALE: RGB = EMBER_HI; // legacy alias used by a few FX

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
    case 'ram': {
      if (f === 0) {
        // quick coil: low crouch, mallet dropped behind the rear hip, lead shoulder dipped
        p = mk({
          hipX: 36.0,
          hipY: 60.6,
          lean: -6,
          headTilt: 4,
          footF: [45.8, GROUND],
          footB: [28.8, groundY(12)],
          rotF: 0,
          rotB: 12,
          handF: [39.6, 52.4],
          weapon: -62,
          handB: [46.0, 49.5],
          bendF: -1,
          bendB: 1,
          malletBehind: true,
          noDrip: false,
        });
      } else if (f === 1) {
        // explosive barge: torso pitched forward, shoulder driving, mallet whipping up behind
        p = mk({
          hipX: 42.4,
          hipY: 57.6,
          lean: 38,
          headTilt: -20,
          footF: [56.2, GROUND],
          footB: [27.2, groundY(34)],
          rotF: 0,
          rotB: 34,
          handF: [41.0, 50.0],
          weapon: 226,
          handB: [48.2, 55.2],
          bendF: -1,
          bendB: 1,
          malletBehind: true,
          noDrip: false,
        });
      } else if (f === 2) {
        // contact: deepest forward shoulder/forearm extension, counterweight mallet trailing back
        p = mk({
          hipX: 44.0,
          hipY: 58.6,
          lean: 44,
          headTilt: -22,
          footF: [58.0, GROUND],
          footB: [28.2, groundY(38)],
          rotF: 0,
          rotB: 38,
          handF: [44.0, 50.5],
          weapon: 218,
          handB: [30.8, 49.5],
          bendF: -1,
          bendB: 1,
          malletBehind: true,
          noDrip: true,
        });
      } else {
        // recover: settling upright, mallet swinging back down to guard
        p = mk({
          hipX: 40.6,
          hipY: 56.6,
          lean: 18,
          headTilt: -8,
          footF: [48.6, GROUND],
          footB: [29.0, groundY(12)],
          rotF: 0,
          rotB: 12,
          handF: [56.2, 50.0],
          weapon: 6,
          handB: [30.8, 54.0],
          bendF: 1,
          bendB: 1,
          malletBehind: false,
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

// ── the reliquary censer-mallet ("bell-can") ──────────────────────────────────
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
  const W = (a: number, s: number): [number, number] => [grip.x + d.x * a + sd.x * s, grip.y + d.y * a + sd.y * s];
  const polyAt = (pts: Array<[number, number]>, c: RGB): void => { buf.poly(pts.map(([a, s]) => W(a, s)), c); };
  const lineAt = (a0: number, s0: number, a1: number, s1: number, w: number, c: RGB): void => {
    const p0 = W(a0, s0); const p1 = W(a1, s1);
    buf.line(p0[0], p0[1], p1[0], p1[1], w, c);
  };
  const dotAt = (a: number, s: number, r: number, c: RGB): void => {
    const p = W(a, s); buf.disc(p[0], p[1], r, c);
  };
  // whichever flank of the head points screen-down for this angle carries the drip/chain
  const lowSide = sd.y > 0 ? 1 : -1;

  // ── hanging censer chain + glowing ember bead off the rear hoop
  {
    const c0 = W(14.3, lowSide * (CAN_HALF - 0.2));
    for (let i = 0; i < 4; i++) {
      const lx = Math.min(74.4, c0[0] + (i % 2 === 0 ? -0.5 : 0.6));
      const ly = Math.min(73.3, c0[1] + 1.8 + i * 2.35);
      buf.disc(lx, ly, 1.6, INK);
      buf.disc(lx, ly, 0.9, i % 2 === 0 ? RUST_HI : BONE);
    }
    const ty = Math.min(73.8, c0[1] + 10.9);
    const tx = Math.min(74.4, c0[0] + 0.6);
    buf.disc(tx, ty, 1.75, INK);
    buf.disc(tx, ty, 0.95, EMBER);
    buf.set(Math.round(tx), Math.round(ty - 0.4), EMBER_HI);
  }

  // ── ironwood haft: dark shaft, bone/copper grip wraps, rusted iron collar
  {
    const h0 = W(-9.6, 0);
    const h1 = W(14.6, 0);
    buf.line(h0[0], h0[1], h1[0], h1[1], 5.2, INK);
    buf.line(h0[0], h0[1], h1[0], h1[1], 3.4, SOOT_DK);
    for (const [a0, a1, c] of [
      [-7.4, -5.6, BONE], [-4.4, -2.6, RUST_DK], [-0.6, 1.2, BONE], [2.6, 4.2, RUST], [6.0, 7.4, HABIT_DK],
    ] as Array<[number, number, RGB]>) {
      lineAt(a0, 0, a1, 0, 3.7, c);
    }
    lineAt(-7.2, -0.7, 1.0, -0.7, 0.8, BONE_HI);
    lineAt(2.8, -0.7, 4.0, -0.7, 0.8, RUST_HI);
    // rusted collar/ferrule where the haft enters the head
    lineAt(10.6, 0, 14.8, 0, 5.6, INK);
    lineAt(10.6, 0, 14.8, 0, 4.4, RUST_DK);
    lineAt(11.2, -1.2, 14.2, -1.2, 1.3, RUST_HI);
    dotAt(12.6, 0, 1.0, BONE);
    // butt cap: small iron pommel ring with an ember pip
    const butt = W(-10.4, 0);
    buf.disc(butt[0], butt[1], 2.5, INK);
    buf.disc(butt[0], butt[1], 1.65, RUST_DK);
    const bh = W(-10.7, -0.5);
    buf.set(bh[0], bh[1], RUST_HI);
    const be = W(-10.2, 0.2);
    buf.set(be[0], be[1], EMBER);
  }

  // ── reliquary bell-can head (ink silhouette, slightly expanded)
  polyAt(canRect(CAN_A0 - 1.15, CAN_A1 + 1.15, -CAN_HALF - 1.15, CAN_HALF + 1.15, 2.4), INK);

  // iron body shell with flat cylindrical planes (dark flank / lit flank)
  polyAt(canRect(CAN_A0, CAN_A1, -CAN_HALF, CAN_HALF, 1.6), STEEL);
  polyAt(canRect(CAN_A0 + 1.0, CAN_A1 - 1.0, 3.4, CAN_HALF - 0.4, 1.2), STEEL_DK);
  polyAt(canRect(CAN_A0 + 1.0, CAN_A1 - 1.0, -CAN_HALF + 0.4, -4.4, 1.2), STEEL_HI);
  lineAt(CAN_A0 + 1.6, -5.4, CAN_A1 - 1.4, -5.4, 1.0, IRON_HI);

  // rear copper hoop (a 13.0..15.2) with bone-lit rivets
  polyAt(canRect(CAN_A0, 15.2, -CAN_HALF, CAN_HALF, 1.6), RUST);
  polyAt(canRect(CAN_A0 + 0.3, 15.0, 3.4, CAN_HALF - 0.3, 1.0), RUST_DK);
  polyAt(canRect(CAN_A0 + 0.3, 15.0, -CAN_HALF + 0.3, -4.4, 1.0), RUST_HI);
  for (const s of [-6.2, 0.0, 6.2]) {
    dotAt(14.1, s, 1.05, SOOT_DK);
    dotAt(14.0, s - 0.25, 0.7, BONE_HI);
  }

  // glowing rose-ember label band (a 16.6..18.8): crimson frame, ember body, hot stripe
  polyAt(canRect(16.5, 18.9, -CAN_HALF + 0.5, CAN_HALF - 0.5, 0.8), EMBER_DK);
  polyAt(canRect(16.8, 18.6, -CAN_HALF + 0.75, CAN_HALF - 0.75, 0.6), EMBER);
  polyAt(canRect(17.25, 17.95, -CAN_HALF + 1.1, CAN_HALF - 1.1, 0.4), EMBER_HI);
  polyAt(canRect(16.8, 18.6, 5.6, CAN_HALF - 0.75, 0.5), EMBER_DK);
  // black bell glyph stamped on the band
  polyAt([[17.35, -2.1], [18.35, -2.1], [18.45, 0.3], [18.95, 1.3], [16.75, 1.3], [17.25, 0.3]], SOOT);
  dotAt(17.85, 1.9, 0.62, SOOT);

  // ember slit vents across the iron belly (three glowing slashes)
  for (const s0 of [-6.0, 0.0, 6.0]) {
    lineAt(19.72, s0 - 1.6, 19.72, s0 + 1.6, 2.5, EMBER_DK);
    lineAt(19.72, s0 - 1.25, 19.72, s0 + 1.25, 1.45, EMBER);
    lineAt(19.72, s0 - 0.85, 19.72, s0 + 0.85, 0.65, EMBER_HI);
  }

  // front copper hoop (a 20.5..21.4)
  polyAt(canRect(20.5, 21.4, -CAN_HALF, CAN_HALF, 1.4), RUST);
  polyAt(canRect(20.7, 21.2, 3.4, CAN_HALF - 0.2, 1.0), RUST_DK);
  polyAt(canRect(20.7, 21.2, -CAN_HALF + 0.2, -4.4, 1.0), RUST_HI);
  for (const s of [-6.0, 6.0]) dotAt(20.95, s, 0.95, BONE_HI);

  // faint ghost-cyan striking rim (a 21.4..23.6)
  polyAt(canRect(21.4, CAN_A1, -CAN_HALF, CAN_HALF, 1.6), CYAN_DK);
  polyAt(canRect(21.9, CAN_A1 - 0.3, -CAN_HALF + 0.35, CAN_HALF - 0.35, 1.3), CYAN);
  polyAt(canRect(22.5, CAN_A1 - 0.55, -CAN_HALF + 2.2, CAN_HALF - 2.6, 0.8), CYAN_HI);
  dotAt(22.9, -6.4, 0.75, [240, 255, 252]);
  dotAt(22.7, 6.2, 0.65, CYAN_HI);
  lineAt(21.45, -CAN_HALF + 1.2, 21.45, CAN_HALF - 1.2, 0.9, SOOT_DK);

  if (!drip) return;
  // melting rose-ember candle wax drooping off the lower lip of the rim
  const da = 22.35;
  const wa = W(da, lowSide * 5.8);
  const wb = W(da, lowSide * (CAN_HALF + 0.35));
  const p0 = { x: Math.min(72.6, wa[0]), y: wa[1] };
  const p1 = { x: Math.min(72.9, wb[0]), y: wb[1] };
  buf.line(p0.x, p0.y, p1.x, p1.y, 4.4, INK);
  const drop = Math.min(2.9, Math.max(1.2, 74.4 - p1.y));
  const tip = { x: Math.min(73.1, p1.x + 0.2), y: p1.y + drop };
  buf.line(p1.x, p1.y, tip.x, tip.y, 4.6, INK);
  buf.disc(tip.x, tip.y, 2.5, INK);
  buf.line(p0.x, p0.y, p1.x, p1.y, 2.7, EMBER);
  const tipC = { x: Math.min(73.1, p1.x + 0.2), y: p1.y + Math.max(0.8, drop - 0.4) };
  buf.line(p1.x, p1.y, tipC.x, tipC.y, 2.7, EMBER);
  buf.disc(tipC.x, tipC.y, 1.55, EMBER);
  buf.line(p0.x - 0.5, p0.y, p1.x - 0.5, p1.y, 1.1, EMBER_HI);
  buf.disc(tipC.x - 0.45, tipC.y - 0.3, 0.8, EMBER_HI);
  const hi = W(da - 0.3, lowSide * (CAN_HALF - 0.8));
  if (hi[0] < 73.5) buf.set(hi[0], hi[1], BONE_HI);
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
  // sole slab: dark oxblood leather with iron hobnails
  buf.poly(rotPts(o, rot, sole), dark ? SOOT_DK : RUST_DK);
  if (!dark) {
    buf.poly(rotPts(o, rot, [[1.8, -4.7], [3.0, -4.7], [3.0, -3.7], [1.8, -3.7]] as Array<[number, number]>), SOOT_DK);
    for (const p of rotPts(o, rot, [[-2.6, -4.2], [-0.2, -4.0], [5.0, -4.2], [7.6, -4.2]])) {
      buf.set(p[0], p[1], BONE);
    }
  }
  // boot upper
  buf.poly(rotPts(o, rot, body), dark ? SOOT_DK : SOOT);
  // leather strap across the instep + copper buckle
  if (!dark) {
    const s0 = rotPts(o, rot, [[0.8, 2.8], [-0.4, -2.4]]);
    buf.line(s0[0]![0], s0[0]![1], s0[1]![0], s0[1]![1], 1.8, RUST_DK);
    const s1 = rotPts(o, rot, [[0.5, 2.0], [-0.2, -0.8]]);
    buf.line(s1[0]![0], s1[0]![1], s1[1]![0], s1[1]![1], 0.8, RUST_HI);
  }
  // riveted iron toe cap
  buf.poly(rotPts(o, rot, toe), dark ? IRON_DK : IRON);
  if (!dark) {
    const tl0 = rotPts(o, rot, [[6.4, 1.4], [6.0, -3.2]]);
    buf.line(tl0[0]![0], tl0[0]![1], tl0[1]![0], tl0[1]![1], 1.2, SOOT_DK);
    const gl = rotPts(o, rot, [[7.5, 0.4], [8.4, -1.2]]);
    buf.line(gl[0]![0], gl[0]![1], gl[1]![0], gl[1]![1], 1.1, IRON_HI);
    const gl2 = rotPts(o, rot, [[7.9, -2.0], [8.6, -2.6]]);
    buf.line(gl2[0]![0], gl2[0]![1], gl2[1]![0], gl2[1]![1], 0.8, RUST_HI);
  } else {
    const gl = rotPts(o, rot, [[7.4, 0.2], [8.0, -1.0]]);
    buf.line(gl[0]![0], gl[0]![1], gl[1]![0], gl[1]![1], 0.8, RUST_DK);
  }
  // ragged habit ankle cuff + rusty buckle
  buf.poly(rotPts(o, rot, [[-5.2, 3.1], [2.6, 3.1], [2.6, 4.6], [-5.2, 4.6]] as Array<[number, number]>), dark ? SOOT_DK : HABIT_DK);
  if (!dark) {
    buf.poly(rotPts(o, rot, [[-3.4, 3.3], [-1.8, 3.3], [-1.8, 4.4], [-3.4, 4.4]] as Array<[number, number]>), RUST);
    const bk = rotPts(o, rot, [[-2.6, 3.8]])[0]!;
    buf.set(bk[0], bk[1], RUST_HI);
  }
}

function drawLeg(buf: PixBuf, hip: Pt, leg: { knee: Pt; foot: Pt }, rot: number, front: boolean): void {
  const pants = front ? SOOT : SOOT_DK;
  const shin = front ? SOOT : SOOT_DK;
  if (front) {
    seg(buf, hip, leg.knee, 7.4, pants, true);
    seg(buf, leg.knee, leg.foot, 6.8, shin, true);
  } else {
    seg(buf, hip, leg.knee, 7.4, pants);
    seg(buf, leg.knee, leg.foot, 6.8, shin);
  }
  const kp = leg.knee;
  if (front) {
    // rusty iron knee boss
    ball(buf, kp.x, kp.y, 3.0, IRON, true);
    buf.disc(kp.x + 0.55, kp.y - 0.55, 1.9, RUST_DK);
    buf.disc(kp.x + 0.75, kp.y - 0.75, 1.25, RUST);
    buf.set(kp.x + 1.2, kp.y - 1.2, RUST_HI);
    // shin strap
    const m0 = { x: leg.knee.x * 0.62 + leg.foot.x * 0.38, y: leg.knee.y * 0.62 + leg.foot.y * 0.38 };
    const dxs = leg.foot.x - leg.knee.x; const dys = leg.foot.y - leg.knee.y;
    const ll = Math.hypot(dxs, dys) || 1;
    const nx = -dys / ll; const ny = dxs / ll;
    buf.line(m0.x + nx * 3.2, m0.y + ny * 3.2, m0.x - nx * 3.2, m0.y - ny * 3.2, 1.8, RUST_DK);
    buf.line(m0.x + nx * 2.4 - 0.5, m0.y + ny * 2.4 - 0.5, m0.x - nx * 0.6 - 0.5, m0.y - ny * 0.6 - 0.5, 0.8, RUST_HI);
  } else {
    buf.disc(kp.x, kp.y, 2.7, IRON_DK);
    buf.disc(kp.x + 0.4, kp.y - 0.4, 1.2, SOOT_DK);
  }
  drawBoot(buf, [leg.foot.x, leg.foot.y], rot, !front);
}

function drawPad(buf: PixBuf, pos: Pt, r: number, front: boolean): void {
  if (front) {
    // forward-swept iron fin off the outer crown of the pauldron (ink underlay, then iron blade)
    buf.poly([[pos.x + 0.2, pos.y - 4.0], [pos.x + 5.9, pos.y - 9.2], [pos.x + 4.8, pos.y - 3.0]], INK);
    buf.poly([[pos.x + 1.2, pos.y - 4.2], [pos.x + 5.1, pos.y - 7.6], [pos.x + 4.1, pos.y - 3.4]], IRON);
    buf.line(pos.x + 4.7, pos.y - 7.0, pos.x + 4.0, pos.y - 4.2, 0.95, IRON_HI);
    buf.line(pos.x + 1.6, pos.y - 4.3, pos.x + 4.2, pos.y - 6.5, 0.8, RUST_DK);
  } else {
    buf.poly([[pos.x - 0.6, pos.y - 3.8], [pos.x - 4.6, pos.y - 8.0], [pos.x - 3.6, pos.y - 3.0]], INK);
    buf.poly([[pos.x - 1.2, pos.y - 3.9], [pos.x - 4.0, pos.y - 6.7], [pos.x - 3.2, pos.y - 3.5]], IRON_DK);
    buf.line(pos.x - 3.7, pos.y - 6.2, pos.x - 3.1, pos.y - 4.2, 0.8, RUST_DK);
  }
  if (front) ball(buf, pos.x, pos.y, r, IRON, true);
  else buf.disc(pos.x, pos.y, r, IRON_DK);
  // lit dome shifted up-forward, shaded crescent low/back
  buf.disc(pos.x + (front ? 0.9 : 0.4), pos.y - 0.9, r - 1.0, front ? IRON : IRON_DK);
  if (front) {
    // rusted lower flank
    buf.line(pos.x - 3.6, pos.y + 2.4, pos.x + 2.6, pos.y + 4.1, 1.8, RUST_DK);
    buf.line(pos.x + 0.4, pos.y + 3.9, pos.x + 3.4, pos.y + 2.6, 1.4, RUST);
    // lit top rim
    buf.line(pos.x - 3.6, pos.y - 2.7, pos.x + 1.2, pos.y - 4.4, 1.5, IRON_HI);
    // copper trim chevron across the plate
    buf.line(pos.x - 2.9, pos.y - 2.1, pos.x + 3.3, pos.y + 0.5, 2.0, RUST);
    buf.line(pos.x - 2.5, pos.y - 2.6, pos.x + 2.7, pos.y - 0.2, 0.85, RUST_HI);
    // rivets
    ball(buf, pos.x - 2.6, pos.y + 1.7, 1.15, IRON_HI, true);
    ball(buf, pos.x + 2.0, pos.y + 2.2, 1.05, RUST_HI, true);
    // torn habit scrap dangling under the pauldron
    buf.line(pos.x - 2.4, pos.y + 5.0, pos.x - 3.4, pos.y + 7.2, 1.7, HABIT_DK);
    buf.line(pos.x + 0.4, pos.y + 5.6, pos.x + 0.2, pos.y + 7.0, 1.3, HABIT);
  } else {
    buf.line(pos.x - 3.2, pos.y - 2.4, pos.x + 0.6, pos.y - 3.8, 1.1, RUST_DK);
  }
}

function drawArm(buf: PixBuf, shoulder: Pt, arm: { elbow: Pt; hand: Pt }, front: boolean): void {
  const sleeve = front ? HABIT : HABIT_DK;
  const fore = front ? HABIT : HABIT_DK;
  if (front) {
    seg(buf, shoulder, arm.elbow, 7.4, sleeve, true);
    seg(buf, arm.elbow, arm.hand, 8.2, fore, true);
  } else {
    seg(buf, shoulder, arm.elbow, 7.4, sleeve);
    seg(buf, arm.elbow, arm.hand, 8.0, fore);
  }
  const dirx = arm.hand.x - arm.elbow.x;
  const diry = arm.hand.y - arm.elbow.y;
  const len = Math.hypot(dirx, diry) || 1;
  const nx = -diry / len;
  const ny = dirx / len;
  const c = { x: arm.hand.x - (dirx / len) * 4.6, y: arm.hand.y - (diry / len) * 4.6 };
  if (front) {
    // ragged sleeve fold at the elbow
    buf.line(arm.elbow.x - (dirx / len) * 1.2 + nx * 3.2, arm.elbow.y - (diry / len) * 1.2 + ny * 3.2,
      arm.elbow.x + (dirx / len) * 0.4 + nx * 0.8, arm.elbow.y + (diry / len) * 0.4 + ny * 0.8, 1.6, HABIT_DK);
    // rusted iron wrist cuff
    buf.line(c.x + nx * 3.8, c.y + ny * 3.8, c.x - nx * 3.8, c.y - ny * 3.8, 2.5, RUST_DK);
    buf.line(c.x + nx * 3.0 - 0.4, c.y + ny * 3.0 - 0.5, c.x - nx * 2.4 - 0.4, c.y - ny * 2.4 - 0.5, 1.0, RUST_HI);
    // forearm fold highlight
    const m0 = { x: arm.elbow.x + (dirx / len) * 2.6 - nx * 1.9, y: arm.elbow.y + (diry / len) * 2.6 - ny * 1.9 };
    const m1 = { x: arm.elbow.x + (dirx / len) * 6.4 - nx * 1.9, y: arm.elbow.y + (diry / len) * 6.4 - ny * 1.9 };
    buf.line(m0.x, m0.y, m1.x, m1.y, 1.3, HABIT_HI);
  } else {
    buf.line(c.x + nx * 3.4, c.y + ny * 3.4, c.x - nx * 3.4, c.y - ny * 3.4, 2.0, SOOT_DK);
  }
}

function drawGlove(buf: PixBuf, pos: Pt, front: boolean): void {
  ball(buf, pos.x, pos.y, HAND_R, front ? SOOT : SOOT_DK, true);
  // rusty iron knuckle plate
  if (front) {
    buf.disc(pos.x + 1.3, pos.y - 1.2, 2.05, RUST_DK);
    buf.disc(pos.x + 1.45, pos.y - 1.4, 1.35, RUST);
    buf.set(pos.x + 1.9, pos.y - 1.9, RUST_HI);
    // finger seams + palm fold
    buf.line(pos.x - 1.2, pos.y - 2.6, pos.x - 2.0, pos.y + 0.4, 0.9, SOOT_DK);
    buf.line(pos.x - 2.6, pos.y + 1.6, pos.x + 1.6, pos.y + 2.0, 1.0, SOOT_DK);
  } else {
    buf.disc(pos.x + 1.2, pos.y - 1.2, 1.6, SOOT_DK);
    buf.set(pos.x + 1.6, pos.y - 1.7, RUST_DK);
  }
}

function drawTorso(buf: PixBuf, j: Joints): void {
  const { hip, fw, up } = j;
  const L = (a: number, b: number): Pt => local(hip, fw, up, a, b);
  // upper-back ragged hump (skipped when the brute is flat on the ground, where it would sink below the floor)
  const hump = L(-6.0, 12.2);
  if (hump.y + 7.8 <= 74.6) {
    ball(buf, hump.x, hump.y, 7.8, HABIT_DK);
    const hs = L(-7.8, 15.0);
    buf.line(hump.x - 2.6, hump.y - 4.4, hs.x - 1.0, hs.y - 1.0, 1.3, SOOT);
    const hu = L(-4.2, 17.4);
    buf.line(hump.x - 4.4, hump.y - 2.0, hu.x, hu.y, 1.1, HABIT);
  }

  // barrel torso with ink underlay
  const h0 = L(0, 0.6);
  const n0 = L(0, TORSO_LEN - 0.8);
  buf.line(h0.x, h0.y, n0.x, n0.y, 21.4, INK);
  const gut = L(2.2, 5.2);
  buf.disc(gut.x, gut.y, 8.8, INK);
  buf.line(h0.x, h0.y, n0.x, n0.y, 19.4, HABIT);
  buf.disc(gut.x, gut.y, 7.6, HABIT);

  // tattered habit skirt hanging below the belt (ragged strips over the breeches)
  {
    const hemPts: Array<[number, number]> = [
      [-8.4, 4.8], [9.2, 4.8], [10.0, 1.2], [9.0, -3.8], [6.4, -0.6], [4.4, -4.6], [1.8, -0.8],
      [-0.8, -5.0], [-3.2, -0.4], [-5.6, -4.4], [-7.8, 0.2], [-9.0, -2.8],
    ];
    const hc = L(0.4, 0.6);
    const inked = hemPts.map(([a, b]): [number, number] => {
      const q = L(a, b);
      const dx = q.x - hc.x; const dy = q.y - hc.y; const l = Math.hypot(dx, dy) || 1;
      return [q.x + (dx / l) * 1.45, q.y + (dy / l) * 1.45];
    });
    buf.poly(inked, INK);
    buf.poly(hemPts.map(([a, b]): [number, number] => {
      const q = L(a, b);
      return [q.x, q.y];
    }), HABIT);
    // dark folds between the strips + lit front strip
    const f1a = L(-8.0, 4.2); const f1b = L(-8.2, -2.4);
    buf.line(f1a.x, f1a.y, f1b.x, f1b.y, 1.7, HABIT_DK);
    const f2a = L(-0.4, 4.2); const f2b = L(-0.4, -4.4);
    buf.line(f2a.x, f2a.y, f2b.x, f2b.y, 1.8, HABIT_DK);
    const f3a = L(4.2, 4.2); const f3b = L(4.6, -4.0);
    buf.line(f3a.x, f3a.y, f3b.x, f3b.y, 1.6, HABIT_DK);
    const f4a = L(8.8, 4.0); const f4b = L(9.2, 0.6);
    buf.line(f4a.x, f4a.y, f4b.x, f4b.y, 1.5, HABIT_HI);
    // tattered hem trim just above the strips
    const t0 = L(-7.0, 4.3); const t1 = L(7.6, 4.3);
    buf.line(t0.x, t0.y, t1.x, t1.y, 1.3, HABIT_DK);
  }

  // striped back shading
  const sb0 = L(-7.4, 2.2);
  const sb1 = L(-6.8, TORSO_LEN - 4.6);
  buf.line(sb0.x, sb0.y, sb1.x, sb1.y, 4.6, HABIT_DK);
  // deep back fold
  const sb2 = L(-5.2, 8.0); const sb3 = L(-5.0, 13.6);
  buf.line(sb2.x, sb2.y, sb3.x, sb3.y, 1.2, SOOT);

  // chest highlight arc
  const ch0 = L(2.8, TORSO_LEN - 3.2);
  const ch1 = L(7.2, TORSO_LEN - 6.6);
  buf.line(ch0.x, ch0.y, ch1.x, ch1.y, 1.7, HABIT_HI);
  // belly seam
  const bm0 = L(-2.2, 3.4);
  const bm1 = L(-2.6, TORSO_LEN - 5.2);
  buf.line(bm0.x, bm0.y, bm1.x, bm1.y, 1.2, HABIT_DK);
  // crude stitched rents on the chest
  for (const [ca, cb] of [[4.0, 11.6], [5.6, 9.2]] as Array<[number, number]>) {
    const a0 = L(ca - 1.2, cb - 0.5); const a1 = L(ca + 1.2, cb + 0.5);
    buf.line(a0.x, a0.y, a1.x, a1.y, 1.0, SOOT);
    const b0 = L(ca - 0.8, cb + 0.9); const b1 = L(ca + 0.8, cb - 0.9);
    buf.line(b0.x, b0.y, b1.x, b1.y, 0.9, BONE);
  }

  // diagonal harness strap + copper buckle
  const st0 = L(-5.4, TORSO_LEN - 2.4);
  const st1 = L(6.4, 4.6);
  buf.line(st0.x, st0.y, st1.x, st1.y, 3.1, INK);
  buf.line(st0.x, st0.y, st1.x, st1.y, 2.2, SOOT_DK);
  const bk = L(0.4, 9.6);
  box(buf, Math.round(bk.x - 1.6), Math.round(bk.y - 1.6), 3, 3, RUST_HI);
  buf.set(bk.x, bk.y, SOOT);

  // bone-bead rosary draped across the chest, ending in an iron bell
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const a = -5.4 + 11.0 * t;
    const b = 14.4 - 9.6 * t - 2.3 * Math.sin(Math.PI * t);
    const q = L(a, b);
    buf.disc(q.x, q.y, 1.55, INK);
    buf.disc(q.x, q.y, 0.9, i === 3 ? RUST_HI : BONE);
    buf.set(Math.round(q.x - 0.5), Math.round(q.y - 0.5), BONE_HI);
  }
  {
    const pen = L(6.4, 2.9);
    buf.disc(pen.x, pen.y, 2.35, INK);
    buf.disc(pen.x, pen.y, 1.6, RUST);
    buf.set(Math.round(pen.x - 0.45), Math.round(pen.y - 0.45), RUST_HI);
    buf.set(Math.round(pen.x + 0.2), Math.round(pen.y + 0.3), SOOT_DK);
  }

  // rope belt + ember-studded copper buckle
  const bl0 = L(-8.6, 1.9);
  const bl1 = L(8.8, 1.9);
  buf.line(bl0.x, bl0.y, bl1.x, bl1.y, 2.8, SOOT);
  buf.line(bl0.x, bl0.y, bl1.x, bl1.y, 1.8, RUST_DK);
  const pb = L(2.6, 1.9);
  box(buf, Math.round(pb.x - 1.7), Math.round(pb.y - 1.7), 4, 4, RUST);
  buf.set(pb.x, pb.y, EMBER);
  const pbh = L(3.4, 1.0);
  buf.set(pbh.x, pbh.y, RUST_HI);

  // collar cowl peeking behind the hood
  const cowl = L(0, TORSO_LEN - 1.2);
  buf.line(cowl.x - 7.2, cowl.y - 0.6, cowl.x + 7.2, cowl.y + 1.4, 3.0, HABIT_DK);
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

  // rear ragged cowl fold / peak (swept back and slightly up) + trailing tatter
  P([[-4.6, 6.4], [-11.8, 5.2], [-10.0, 1.0], [-5.0, 1.8]], HABIT_DK);
  P([[-5.4, 2.2], [-9.4, 2.4], [-9.8, 4.0], [-5.6, 4.8]], SOOT);
  P([[-7.6, -4.4], [-10.6, -8.2], [-8.2, -7.6], [-6.4, -7.0], [-7.2, -5.0]], HABIT_DK);

  // square hood block
  P([
    [-8.6, 5.8], [-8.6, -5.4], [-7.0, -8.0], [6.8, -8.0], [8.8, -5.8],
    [8.8, 5.4], [7.0, 8.0], [-6.8, 8.0],
  ], HABIT);
  // lit top brim plane
  P([[-7.8, 7.6], [-6.4, 5.6], [6.4, 5.6], [8.0, 7.4], [6.6, 8.4], [-6.4, 8.4]], HABIT_HI);
  // top seam line
  {
    const s0 = L(-3.2, 8.4);
    const s1 = L(-3.2, 5.0);
    buf.line(s0[0], s0[1], s1[0], s1[1], 1.15, HABIT_DK);
  }
  // back panel shade + deep fold
  P([[-7.0, -8.0], [-3.8, -6.4], [-3.8, 5.8], [-8.6, 5.8], [-8.6, -5.4]], HABIT_DK);
  P([[-8.6, 5.8], [-5.6, 5.8], [-5.6, -5.2], [-7.0, -2.2]], SOOT);
  // jaw guard strip under the visor
  P([[-5.0, -6.2], [7.8, -6.2], [8.8, -4.8], [7.2, -3.6], [-5.0, -3.6]], HABIT_DK);
  // copper hood rivets
  {
    const r = L(-6.2, 0.4);
    buf.disc(r[0], r[1], 1.25, RUST_DK);
    buf.set(r[0] - 0.4, r[1] - 0.4, RUST_HI);
    const r2 = L(-5.4, -5.0);
    buf.disc(r2[0], r2[1], 1.05, RUST);
    buf.set(r2[0] - 0.3, r2[1] - 0.3, RUST_HI);
  }
  // ragged seam/stitch across the crown
  {
    const c0 = L(1.2, 8.2); const c1 = L(1.8, 6.1);
    buf.line(c0[0], c0[1], c1[0], c1[1], 1.0, HABIT_DK);
    const c2 = L(3.6, 8.2); const c3 = L(4.1, 6.1);
    buf.line(c2[0], c2[1], c3[0], c3[1], 1.0, HABIT_DK);
  }

  // dark face opening (deep soot)
  P([[0.0, 5.0], [7.8, 5.0], [8.6, 3.6], [8.6, -4.6], [7.0, -5.8], [0.0, -5.8], [-0.4, -4.4], [-0.4, 3.6]], SOOT_DK);
  // inner face rim highlight (visor housing)
  {
    const f0 = L(0.4, 4.4);
    const f1 = L(7.2, 4.4);
    buf.line(f0[0], f0[1], f1[0], f1[1], 0.9, HABIT_DK);
  }

  if (visorGlow) {
    // ember glow spilling inside the housing
    P([[0.2, -2.3], [2.0, 2.5], [8.2, 2.5], [8.9, 0.6], [8.4, -2.5], [1.8, -2.5]], EMBER_DK);
    // glowing rose-ember visor slit (slanted up toward the front)
    P([[0.7, -1.5], [1.9, 1.7], [8.1, 1.7], [8.5, 0.2], [8.0, -1.6], [1.8, -1.6]], EMBER);
    // hot core
    P([[3.1, -0.6], [7.4, -0.6], [7.6, 0.7], [3.1, 0.7]], EMBER_HI);
    // traveling glint pixel
    const gx = 4.2 + (frame % 4) * 0.62;
    const g = L(gx, 0.3);
    buf.disc(g[0], g[1], 0.95, [255, 246, 224]);
    // ember spill pixels on the housing lip
    const sp = L(8.2, 2.0);
    buf.set(sp[0], sp[1], EMBER);
    const sp2 = L(1.4, 2.2);
    buf.set(sp2[0], sp2[1], EMBER);
  } else {
    // dimmed visor (death settle)
    P([[1.1, -1.0], [2.0, 1.0], [7.8, 1.0], [8.1, 0.0], [7.7, -1.2], [1.8, -1.2]], EMBER_DK);
    const g = L(5.8, -0.1);
    buf.set(g[0], g[1], EMBER);
  }

  // breather grille slits under the visor
  for (const u of [2.6, 4.5, 6.4]) {
    const g0 = L(u, -2.9);
    const g1 = L(u + 0.5, -4.8);
    buf.line(g0[0], g0[1], g1[0], g1[1], 1.2, HABIT_DK);
  }
}

// ── impact FX for the can-crusher & shoulder ram ─────────────────────────────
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

/** Shock burst fanning out around the censer head (drawn after the body, before the mallet). */
function drawBurstBack(buf: PixBuf, cx: number, cy: number, k: number): void {
  const tip = (x: number, y: number): [number, number] => [clampN(x, 5.0, 72.8), clampN(y, 5.0, 73.2)];
  // far-left low prong (ghost-cyan rim fire)
  const p1 = tip(cx - 13 - 4.0 * k, cy - 4 - 9 * k);
  fxSpike(buf, cx - 5, cy + 1, p1[0], p1[1], 4.8 * k + 1.2, CYAN);
  // up-left prong (rose-ember)
  const p2 = tip(cx - 9 - 2.0 * k, cy - 14 - 17 * k);
  fxSpike(buf, cx - 3, cy - 3, p2[0], p2[1], 5.0 * k + 1.4, EMBER);
  // tall center plume (hot ember core)
  const p3 = tip(cx + 1.0, cy - 14 - 22 * k);
  fxSpike(buf, cx + 0.5, cy - 3, p3[0], p3[1], 5.6 * k + 1.6, EMBER_HI);
  // up-right prong
  const p4 = tip(cx + 9 + 2.5 * k, cy - 12 - 16 * k);
  fxSpike(buf, cx + 4, cy - 2, p4[0], p4[1], 5.0 * k + 1.4, EMBER);
  // right low prong
  const p5 = tip(cx + 10 + 4.0 * k, cy - 3 - 7 * k);
  fxSpike(buf, cx + 4, cy + 1, p5[0], p5[1], 4.6 * k + 1.2, CYAN);
}

/** Ground shards + debris in front of the censer head. */
function drawBurstFront(buf: PixBuf, cx: number, cy: number, k: number): void {
  // ground fracture dashes each side of the can
  fxDash(buf, clampN(cx - 19.5, 7, 60), 74.6, clampN(cx - 11.5, 12, 66), 74.9, 2.0, EMBER_HI);
  fxDash(buf, clampN(cx - 23.0, 6, 58), 74.3, clampN(cx - 19.8, 8, 60), 74.7, 1.5, CYAN);
  fxDash(buf, clampN(cx + 10.5, 46, 67), 74.4, clampN(cx + 16.0, 52, 72), 74.2, 2.0, EMBER);
  // debris chips
  fxDebris(buf, clampN(cx + 12.0, 20, 72.0), clampN(cy - 14, 14, 70), 2.6, EMBER);
  fxDebris(buf, clampN(cx + 8.0, 20, 72), clampN(cy - 24, 12, 68), 2.2, EMBER_HI);
  fxDebris(buf, clampN(cx - 6.0, 10, 68), clampN(cy - 27, 12, 66), 2.2, CYAN);
  fxDebris(buf, clampN(cx - 17.5, 8, 64), clampN(cy - 12, 14, 68), 2.0, BONE);
  fxDebris(buf, clampN(cx + 13.5, 20, 72), clampN(cy - 5, 20, 70), 2.0, EMBER_HI);
}

function drawChargeTicks(buf: PixBuf, cx: number, cy: number): void {
  // short hard acceleration ticks hugging the raised can
  fxDash(buf, clampN(cx - 10, 8, 68), clampN(cy - 6, 8, 68), clampN(cx - 15, 6, 68), clampN(cy - 9, 6, 68), 1.7, EMBER);
  fxDash(buf, clampN(cx - 10, 8, 68), clampN(cy + 6, 8, 68), clampN(cx - 15, 6, 68), clampN(cy + 8, 8, 70), 1.7, CYAN);
  fxDash(buf, clampN(cx + 0.5, 8, 70), clampN(cy - 12, 8, 68), clampN(cx + 1.5, 8, 70), clampN(cy - 17, 6, 68), 1.7, EMBER_HI);
  fxDash(buf, clampN(cx + 11, 8, 70), clampN(cy + 1, 8, 68), clampN(cx + 16, 8, 71), clampN(cy - 1, 8, 68), 1.7, EMBER);
  fxDash(buf, clampN(cx + 10, 8, 70), clampN(cy + 9, 8, 68), clampN(cx + 15, 8, 71), clampN(cy + 12, 8, 70), 1.7, CYAN);
}

function drawDustPuffs(buf: PixBuf, list: Array<[number, number, number]>): void {
  for (const [x, y, r] of list) {
    buf.disc(x, y, r + 1.0, INK);
  }
  for (const [x, y, r] of list) {
    buf.disc(x, y, r, BONE);
    buf.disc(x - 0.5, y + 0.3, r * 0.45, RUST_DK);
  }
}

/** Shoulder-ram FX: coil ticks → launch streaks → pauldron impact + skid dust → settling dust. */
function drawRamFx(buf: PixBuf, f: number, j: Joints, canC: Pt): void {
  if (f === 0) {
    // tension ticks off the dropped mallet head + coiled rear boot
    fxDash(buf, clampN(canC.x - 11.5, 6, 68), clampN(canC.y - 6, 6, 68), clampN(canC.x - 16.5, 5.5, 68), clampN(canC.y - 9, 5.5, 68), 1.5, EMBER);
    fxDash(buf, clampN(canC.x - 8.0, 6, 68), clampN(canC.y + 9.5, 6, 71), clampN(canC.x - 13.5, 5.5, 68), clampN(canC.y + 11.5, 6, 71), 1.4, CYAN);
    fxDash(buf, 19.5, 73.4, 25.5, 74.0, 1.5, CYAN);
  } else if (f === 1) {
    // launch streaks dragging behind the barge
    fxDash(buf, 6.0, 47.6, 16.0, 46.8, 1.7, EMBER);
    fxDash(buf, 5.0, 55.2, 14.0, 54.6, 1.6, BONE_HI);
    fxDash(buf, 7.4, 62.2, 15.0, 61.6, 1.5, CYAN);
    fxDash(buf, 8.6, 39.6, 15.5, 38.8, 1.4, CYAN);
    // scuff dust at the pushing rear boot
    fxDebris(buf, 17.2, 71.6, 2.2, BONE);
    fxDebris(buf, 12.6, 73.4, 1.9, HABIT_HI);
  } else if (f === 2) {
    // shoulder impact: three hot prongs off the pauldron front + launch streaks + skid dust
    const pad = { x: j.shF.x + 0.7, y: j.shF.y - 0.5 };
    const cx = clampN(pad.x + PAD_R + 0.2, 20, 65.4);
    const cy = clampN(pad.y + 0.1, 12, 68);
    fxSpike(buf, cx, cy - 0.4, clampN(cx + 8.6, 20, 72.2), clampN(cy - 6.2, 5.6, 72), 4.2, EMBER);
    fxSpike(buf, cx, cy + 0.2, clampN(cx + 9.4, 20, 72.8), clampN(cy + 0.8, 5.6, 72.6), 4.6, EMBER_HI);
    fxSpike(buf, cx, cy + 0.9, clampN(cx + 7.8, 20, 72.0), clampN(cy + 7.2, 5.6, 72.8), 4.0, CYAN);
    fxDash(buf, 5.2, 46.6, 14.6, 46.0, 1.6, BONE_HI);
    fxDash(buf, 6.2, 54.6, 13.6, 54.2, 1.6, EMBER);
    fxDash(buf, 7.6, 61.6, 14.2, 61.2, 1.4, CYAN);
    // rear boot skid dust
    fxDebris(buf, 20.0, 71.6, 2.4, BONE);
    fxDebris(buf, 15.6, 73.6, 2.0, HABIT_HI);
    fxDebris(buf, 23.4, 74.0, 1.7, RUST_HI);
    fxDebris(buf, 60.0, 73.6, 1.8, BONE);
  } else {
    // settling: fading dust + ember flecks
    fxDebris(buf, 24.0, 72.6, 1.9, BONE);
    fxDebris(buf, 67.0, 69.6, 1.6, EMBER);
    fxDash(buf, 69.0, 63.8, 72.0, 62.8, 1.4, EMBER_HI);
    fxDash(buf, 17.5, 73.2, 22.0, 72.8, 1.4, CYAN);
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

  // censer-mallet first when it is carried raised/trailing behind the body
  if (p.malletBehind) drawCanMallet(buf, grip, p.weapon, !p.noDrip);

  // back arm (dark, no underlay)
  drawArm(buf, j.shB, j.armB, false);
  if (j.shB.y + PAD_R + 2.4 <= 76.5) {
    drawPad(buf, { x: j.shB.x - 0.4, y: j.shB.y - 0.3 }, PAD_R, false);
  }

  // back leg
  drawLeg(buf, j.hipB, j.legB, p.rotB, false);

  // torso + ragged habit skirt
  drawTorso(buf, j);

  // front leg (ink underlaid over the habit hem)
  drawLeg(buf, j.hipF, j.legF, p.rotF, true);

  // strike burst fans out from behind the weapon arm and head, in front of the torso
  if (burstK > 0 && !p.malletBehind) drawBurstBack(buf, canC.x, canC.y, burstK);

  // front upper arm + iron pauldron (fin sweeping out past the cowl), then cowl on top
  drawArm(buf, j.shF, j.armF, true);
  drawPad(buf, { x: j.shF.x + 0.7, y: j.shF.y - 0.5 }, PAD_R, true);
  drawHood(buf, j, f, anim !== 'death' || f < 4);

  // censer-mallet in front (or behind, already drawn)
  if (!p.malletBehind) drawCanMallet(buf, grip, p.weapon, !p.noDrip);

  // oversized leather gloves wrap the haft
  drawGlove(buf, j.armB.hand, false);
  drawGlove(buf, j.armF.hand, true);

  // attack FX
  if (burstK > 0 && !p.malletBehind) {
    if (burstK >= 0.9) {
      drawBurstFront(buf, canC.x, canC.y, burstK);
    } else {
      fxDash(buf, clampN(canC.x - 16, 8, 58), 74.7, clampN(canC.x - 10.5, 12, 64), 74.9, 1.5, EMBER_HI);
      fxDash(buf, clampN(canC.x + 9, 46, 68), 74.5, clampN(canC.x + 14, 50, 72), 74.3, 1.4, CYAN);
    }
  }
  if (anim === 'canCrusher') {
    if (f === 1) drawChargeTicks(buf, canC.x, canC.y);
    if (f === 4) drawDustPuffs(buf, [[clampN(canC.x + 9, 20, 72), 72.4, 2.4], [clampN(canC.x - 9, 12, 68), 72.8, 2.0]]);
    if (f === 0) {
      // small tension ticks near the coiled mallet
      fxDash(buf, clampN(canC.x - 11, 6, 68), clampN(canC.y - 6, 6, 68), clampN(canC.x - 15, 5.5, 68), clampN(canC.y - 9, 5.5, 68), 1.5, EMBER);
      fxDash(buf, clampN(canC.x + 11, 8, 70), clampN(canC.y - 5, 6, 68), clampN(canC.x + 15, 8, 71), clampN(canC.y - 7, 6, 68), 1.5, CYAN);
    }
  }
  if (anim === 'ram') drawRamFx(buf, f, j, canC);
  if (anim === 'land') {
    drawDustPuffs(buf, [[26.0, 72.8, 2.2], [54.0, 73.6, 1.8]]);
  }

  buf.outline(rim ? RIM : INK);
  return buf;
}

const ANIMS: PixelAnim[] = [
  'idle', 'walk', 'run', 'jump', 'fall', 'land', 'hurt', 'launched', 'down', 'getup', 'death',
  'swing', 'canCrusher', 'ram',
];

export const dullArt: CharacterArtModule = {
  variants: ['dull'],
  anims: ANIMS,
  heights: { dull: 92 },
  draw(variant: SpriteVariant, anim: PixelAnim, frame: number, rim: boolean): PixBuf {
    void variant;
    const a = ANIMS.includes(anim) ? anim : 'idle';
    return drawFrame(a, frame, rim);
  },
};
