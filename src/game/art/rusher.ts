/**
 * RUSHER — "Flagellant speedster" (dark-fantasy chibi enemy, 80×80 cell, right-facing).
 *
 * A whip-thin, hunched ascetic scourge: swept-back wine-red crest fins tipped with bone,
 * bandage-wrapped limbs, a ragged plum/wine tabard scrap trailing behind, cyan-tinted knee
 * bands and wrist wraps, oversized ashen hands, winged dark cleats, and a jagged bone-steel
 * cleaver strapped along the lead forearm with a bright cyan-white edge.
 *
 * Rasterised entirely with PixBuf (hard pixels, flat palette, 1 px ink outline; rim = pale blue).
 */
import { PixBuf, hex, INK_RGB, local, twoBoneIK, type RGB } from './kit';
import type { CharacterArtModule, PixelAnim, SpriteVariant } from './types';
import { PIXEL_W, PIXEL_H } from './types';

// ── palette (muted crypt tones; wine crest, cyan wraps, gold Slide Sweep) ────
const INK: RGB = INK_RGB;
const RIM: RGB = [190, 216, 232];
const SKIN: RGB = hex('#d2bfa6'); // ashen flagellant skin
const SKIN_DK: RGB = hex('#978370'); // shaded skin / far hand
const WINE: RGB = hex('#a6323f'); // wine-red crest fins
const WINE_HI: RGB = hex('#dd6a60'); // lit crest edge
const WINE_DK: RGB = hex('#641d2b'); // shaded crest / brow
const PLUM: RGB = hex('#5d2b49'); // ragged plum tabard / top
const PLUM_DK: RGB = hex('#391a30'); // tabard shade
const PLUM_HI: RGB = hex('#864869'); // tabard lit fold
const PANTS: RGB = hex('#2a1c31'); // dark breeches
const PANTS_DK: RGB = hex('#19101f'); // far leg / deep folds
const WRAP: RGB = hex('#b9ad96'); // dirty linen bandages
const WRAP_DK: RGB = hex('#84786a'); // wrap shade / far wraps
const CLEAT: RGB = hex('#2d2638'); // dark leather cleats
const CLEAT_DK: RGB = hex('#1b1523');
const CYAN: RGB = hex('#6fc3cd'); // cyan-tinted wraps, wing fins
const CYAN_HI: RGB = hex('#c9f3f4');
const CYAN_DK: RGB = hex('#327d8b');
const STEEL: RGB = hex('#c7d0d6'); // cleat toe cap / blade steel
const STEEL_DK: RGB = hex('#788692');
const BLADE: RGB = hex('#ded8c8'); // bone-ivory cleaver
const BONE: RGB = hex('#e6dac2'); // bone crest tips / wraps glint
const PALE: RGB = hex('#f7f1e4');
const YEL: RGB = hex('#ffd45a'); // Slide Sweep gold
const YEL_HI: RGB = hex('#fff2ae');
const YEL_DK: RGB = hex('#b8791c');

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
    case 'rip': {
      if (f === 0) {
        // low coil: deep crouch, cleaver arm dropped low in front, blade hovering off the ground
        p = mk({
          hipX: 37.2,
          hipY: 58.2,
          lean: 34,
          headTilt: -18,
          footF: [47.8, GROUND],
          footB: [30.0, footY(12)],
          rotF: 0,
          rotB: 12,
          handF: [54.6, 65.0],
          handB: [29.8, 51.0],
          bendF: 1,
          bendB: 1,
          crest: 0.25,
        });
      } else if (f === 1) {
        // rising diagonal riposte: body uncoiling upward, cleaver whipping up past the face
        p = mk({
          hipX: 40.4,
          hipY: 53.4,
          lean: 22,
          headTilt: -14,
          footF: [48.6, GROUND],
          footB: [31.4, footY(14)],
          rotF: 0,
          rotB: 14,
          handF: [63.0, 36.5],
          handB: [28.0, 46.5],
          bendF: 1,
          bendB: 1,
          crest: 0.8,
        });
      } else if (f === 2) {
        // peak follow-through: chest thrown open, cleaver high overhead, torn wraps trailing
        p = mk({
          hipX: 40.2,
          hipY: 51.2,
          lean: -6,
          headTilt: -6,
          footF: [48.4, GROUND],
          footB: [31.8, footY(16)],
          rotF: 0,
          rotB: 16,
          handF: [54.0, 25.2],
          handB: [28.4, 48.0],
          bendF: 1,
          bendB: 1,
          crest: 0.45,
        });
      } else {
        // recover: blade sinks back down toward the forward guard
        p = mk({
          hipX: 39.4,
          hipY: 53.2,
          lean: 14,
          headTilt: -8,
          footF: [48.2, GROUND],
          footB: [31.2, footY(12)],
          rotF: 0,
          rotB: 12,
          handF: [59.0, 41.5],
          handB: [28.6, 48.0],
          bendF: 1,
          bendB: 1,
          crest: 0.5,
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

// ── head: wine-red bone-tipped crest, linen head wrap, ashen face ───────────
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
    return [p[0], flat ? Math.min(p[1], 73.4) : p[1]];
  };
  const PC = (pts: Array<[number, number]>, c: RGB): void => {
    buf.poly(pts.map(([u, v]) => C(u, v)), c);
  };
  /** Bone cap covering the last third of a crest fin toward its apex. */
  const finTip = (apex: [number, number], v1: [number, number], v3: [number, number], t = 0.6): Array<[number, number]> => {
    const mid = (v: [number, number]): [number, number] => [apex[0] + (v[0] - apex[0]) * t, apex[1] + (v[1] - apex[1]) * t];
    return [apex, mid(v1), mid(v3)];
  };

  // three swept-back crest fins (drawn before the skull so their roots tuck behind it)
  // rear fin (dark wine, bone tip)
  {
    const apex: [number, number] = [-10.2 - fl * 1.05, 5.8 - fd * 0.4];
    const v1: [number, number] = [-2.8 - fl * 0.6, 3.4 - fd];
    const v3: [number, number] = [-4.2, 0.6];
    PC([v1, apex, v3], WINE_DK);
    PC([[-3.2 - fl * 0.6, 3.0 - fd * 0.8], [-9.0 - fl * 1.0, 4.8 - fd * 0.4], [-4.4, 1.2]], WINE);
    PC(finTip(apex, [-3.2 - fl * 0.6, 3.0 - fd * 0.8], [-4.4, 1.2], 0.52), BONE);
  }
  // mid fin
  {
    const apex: [number, number] = [-8.2 - fl, 10.8 - fd];
    const v1: [number, number] = [-0.6 - fl * 0.5, 4.8 - fd * 0.6];
    const v3: [number, number] = [-3.6, 3.6];
    PC([v1, apex, v3], WINE_DK);
    PC([[-1.0 - fl * 0.5, 4.5 - fd * 0.5], [-7.2 - fl, 9.6 - fd], [-3.4, 4.2]], WINE);
    PC(finTip(apex, [-1.0 - fl * 0.5, 4.5 - fd * 0.5], [-3.4, 4.2], 0.58), BONE);
    PC([[-4.4 - fl * 0.72, 7.0 - fd * 0.8], [-6.4 - fl * 0.86, 8.8 - fd], [-5.0 - fl * 0.78, 7.8 - fd * 0.9]], WINE_HI);
  }
  // front/top fin (tallest)
  {
    const apex: [number, number] = [-3.2 - fl, 12.8 - fd * 1.2];
    const v1: [number, number] = [0.7 - fl * 0.25, 5.0 - fd * 0.4];
    const v3: [number, number] = [-1.7, 4.5];
    PC([v1, apex, v3], WINE_DK);
    PC([[0.3 - fl * 0.25, 4.9 - fd * 0.4], [-2.4 - fl, 11.7 - fd * 1.1], [-1.7, 4.9]], WINE);
    PC(finTip(apex, [0.3 - fl * 0.25, 4.9 - fd * 0.4], [-1.7, 4.9], 0.62), BONE);
    // hot wine highlight streak
    PC([[0.1 - fl * 0.2, 5.9], [-2.1 - fl * 0.85, 10.8 - fd], [0.1 - fl * 0.10, 7.4]], WINE_HI);
  }

  // skull (shifted slightly forward)
  const skull = L(0.15, 0.25);
  buf.disc(skull[0], skull[1], 5.45, SKIN);
  // jaw / chin bump
  const chin = L(2.4, -2.9);
  buf.disc(chin[0], chin[1], 2.7, SKIN);
  // shaded back of head / temple
  const back = L(-3.1, 0.4);
  buf.disc(back[0], back[1], 2.5, SKIN_DK);
  // shaved side stubble / old scarification (dark wine)
  P([[-3.9, 2.6], [-2.6, 3.4], [-1.2, 2.2], [-2.4, 1.0], [-3.2, -0.4], [-4.4, 0.6]], WINE_DK);
  P([[-2.6, 0.6], [-1.7, 0.0], [-2.3, -1.8], [-3.5, -1.2]], WINE_DK);
  // little ear notch
  {
    const ear = L(-1.0, 0.1);
    buf.disc(ear[0], ear[1], 1.45, SKIN_DK);
    buf.set(ear[0] + 0.4, ear[1], WINE_DK);
  }

  // stained linen head wrap binding the crest roots, with a frayed tail streaming back
  PC([[-4.6, 5.9], [4.9, 6.3], [5.1, 4.7], [-4.4, 4.2]], WRAP);
  PC([[-4.6, 5.9], [-2.0, 6.0], [-1.8, 4.4], [-4.4, 4.2]], WRAP_DK);
  {
    const w0 = L(-3.4, 4.6); const w1 = L(4.6, 4.9);
    buf.line(w0[0], w0[1], w1[0], w1[1], 0.95, WRAP_DK);
    const w2 = L(0.4, 6.2); const w3 = L(0.2, 4.6);
    buf.line(w2[0], w2[1], w3[0], w3[1], 0.95, WRAP_DK);
    const w4 = L(2.8, 6.3); const w5 = L(2.6, 4.7);
    buf.line(w4[0], w4[1], w5[0], w5[1], 0.95, WRAP_DK);
  }
  // headband knot + tattered tail (clamped on the ground when flat)
  {
    const t0: [number, number] = [-4.4, 5.0];
    const t1: [number, number] = [-8.2 - 1.9 * flow, 4.0 - 0.7 * flow];
    const t2: [number, number] = [-11.0 - 2.6 * flow, 2.4 - 0.2 * flow];
    const t3: [number, number] = [-9.0 - 2.0 * flow, 1.6 + 0.2 * flow];
    const t4: [number, number] = [-8.4 - 1.8 * flow, 3.0 - 0.2 * flow];
    const t5: [number, number] = [-4.2, 3.8];
    PC([t0, t1, t2, t3, t4, t5], WRAP_DK);
    PC([[-4.4, 4.8], [-8.0 - 1.8 * flow, 3.9 - 0.6 * flow], [-9.4 - 2.1 * flow, 3.2 - 0.4 * flow], [-4.3, 4.3]], WRAP);
    // wine thread binding the knot
    const k0 = L(-4.6, 5.4); const k1 = L(-4.2, 3.4);
    buf.line(k0[0], k0[1], k1[0], k1[1], 1.5, WINE_DK);
  }

  // big eye: pale sclera, ink pupil, cyan glint; angry wine brow
  if (blink) {
    const m0 = L(1.7, 0.7);
    const m1 = L(4.6, 0.4);
    buf.line(m0[0], m0[1], m1[0], m1[1], 1.3, INK);
    const br0 = L(0.8, 2.5);
    const br1 = L(4.9, 3.3);
    buf.line(br0[0], br0[1], br1[0], br1[1], 1.6, WINE_DK);
  } else {
    P([[1.3, -0.5], [4.5, -0.3], [4.4, 3.1], [1.5, 2.8]], PALE);
    const pup = L(2.55, 1.2);
    buf.disc(pup[0], pup[1], 1.05, INK);
    buf.rect(Math.round(pup[0] - 0.3), Math.round(pup[1] - 0.6), 2, 2, INK);
    const gl = L(3.15, 2.2);
    buf.set(gl[0], gl[1], CYAN_HI);
    // upper lid + wine brow slash
    const lid0 = L(1.2, 2.9);
    const lid1 = L(4.6, 3.2);
    buf.line(lid0[0], lid0[1], lid1[0], lid1[1], 1.1, INK);
    const br0 = L(0.4, 3.6);
    const br1 = L(5.1, 4.2);
    buf.line(br0[0], br0[1], br1[0], br1[1], 1.7, WINE_DK);
    // under-eye hollow
    const ue = L(2.4, -0.9);
    buf.set(ue[0], ue[1], SKIN_DK);
  }

  // nose tick + defiant smirk with a tooth glint
  const n0 = L(4.9, -0.7);
  const n1 = L(5.5, -1.3);
  buf.line(n0[0], n0[1], n1[0], n1[1], 1.1, SKIN_DK);
  const m0 = L(2.6, -2.7);
  const m1 = L(4.9, -2.0);
  buf.line(m0[0], m0[1], m1[0], m1[1], 1.3, INK);
  const t0 = L(4.4, -2.35);
  buf.set(t0[0], t0[1], PALE);
  // flagellation scar across the cheek
  P([[1.2, -1.9], [2.9, -2.3], [3.1, -1.5], [1.3, -1.1]], WINE);
  P([[1.5, -1.6], [2.6, -1.8], [2.7, -1.5], [1.6, -1.3]], WINE_DK);
}

// ── oversized winged cleats (dark leather, grey-cyan feathers, steel toe) ───
function drawCleat(buf: PixBuf, foot: Foot, rot: number, dark: boolean): void {
  const o: Pt = { x: foot[0], y: foot[1] };
  const soleC = dark ? PANTS_DK : CYAN_DK;
  const toeC = dark ? STEEL_DK : STEEL;
  const bodyC = dark ? CLEAT_DK : CLEAT;
  const wingC = dark ? CYAN_DK : CYAN;
  const wingLit = dark ? CYAN_DK : CYAN_HI;

  // heel wing fin (behind the boot body): two cyan-tinted feather blades
  buf.poly(rotPts(o, rot, [[-4.9, 1.7], [-9.2, 5.2], [-6.8, 1.2], [-5.6, -0.8]] as Array<[number, number]>), wingC);
  buf.poly(rotPts(o, rot, [[-5.0, 2.4], [-7.6, 4.4], [-6.2, 2.0]] as Array<[number, number]>), wingLit);
  buf.poly(rotPts(o, rot, [[-5.2, 0.2], [-8.4, -0.4], [-5.4, -1.3]] as Array<[number, number]>), wingC);
  // sole slab
  buf.poly(rotPts(o, rot, [[-5.2, -2.2], [9.8, -2.2], [9.8, -3.5], [-5.2, -3.5]] as Array<[number, number]>), soleC);
  if (!dark) {
    // pale cyan midsole line on the lit front half
    buf.poly(rotPts(o, rot, [[1.6, -2.3], [9.6, -2.3], [9.6, -2.95], [1.6, -2.95]] as Array<[number, number]>), CYAN);
  }
  // studs
  for (const s0 of [-2.5, 1.5, 4.8]) {
    buf.poly(rotPts(o, rot, [[s0, -3.4], [s0 + 1.5, -3.4], [s0 + 1.3, -4.2], [s0 + 0.2, -4.2]] as Array<[number, number]>), dark ? PANTS_DK : CYAN_DK);
  }
  // upper
  buf.poly(rotPts(o, rot, [
    [-5.4, 2.4], [-3.6, 3.6], [1.8, 3.6], [2.7, 2.1], [6.0, 2.1], [8.8, 1.2],
    [9.8, -0.8], [9.8, -2.2], [-5.2, -2.2], [-5.6, 0.6],
  ] as Array<[number, number]>), bodyC);
  // steel toe cap
  buf.poly(rotPts(o, rot, [[6.1, 2.0], [8.8, 1.2], [9.8, -0.8], [9.8, -2.2], [6.1, -2.2], [6.8, 0.2]] as Array<[number, number]>), toeC);
  if (!dark) {
    const sep = rotPts(o, rot, [[6.3, 1.9], [6.1, -2.2]]);
    buf.line(sep[0]![0], sep[0]![1], sep[1]![0], sep[1]![1], 1.1, INK);
    const gl = rotPts(o, rot, [[7.9, 0.5], [8.6, -0.9]]);
    buf.line(gl[0]![0], gl[0]![1], gl[1]![0], gl[1]![1], 1.0, [246, 250, 250]);
    // wine leather strap over the instep
    buf.poly(rotPts(o, rot, [[1.2, 3.6], [2.6, 3.6], [2.0, 1.4], [0.6, 1.4]] as Array<[number, number]>), WINE);
    buf.set(...rotPts(o, rot, [[1.7, 2.8]])[0]!, WINE_HI);
    // dark laces
    const l0 = rotPts(o, rot, [[3.4, 2.0], [5.6, 1.7]]);
    buf.line(l0[0]![0], l0[0]![1], l0[1]![0], l0[1]![1], 1.1, WINE_DK);
    const l1 = rotPts(o, rot, [[1.2, 1.2], [6.0, 0.2]]);
    buf.line(l1[0]![0], l1[0]![1], l1[1]![0], l1[1]![1], 1.0, INK);
  } else {
    // far cleat: faint cyan-toe edge so the wing reads
    const gl = rotPts(o, rot, [[7.6, 0.8], [8.4, -0.8]]);
    buf.line(gl[0]![0], gl[0]![1], gl[1]![0], gl[1]![1], 0.85, CYAN_DK);
  }
  // ragged linen wrap + cyan band at the ankle cuff
  buf.poly(rotPts(o, rot, [[-5.2, 2.8], [1.6, 2.8], [1.6, 3.9], [-4.6, 3.9], [-5.4, 3.4]] as Array<[number, number]>), dark ? PANTS_DK : WRAP_DK);
  if (!dark) {
    const c0 = rotPts(o, rot, [[-4.6, 3.3], [0.8, 3.3]]);
    buf.line(c0[0]![0], c0[0]![1], c0[1]![0], c0[1]![1], 1.1, CYAN_DK);
    const c1 = rotPts(o, rot, [[-4.2, 3.6], [-1.6, 3.6]]);
    buf.line(c1[0]![0], c1[0]![1], c1[1]![0], c1[1]![1], 0.8, CYAN);
  }
}

function drawLeg(buf: PixBuf, hip: Pt, leg: { knee: Pt; foot: Pt }, rot: number, front: boolean): void {
  const thigh = front ? PANTS : PANTS_DK;
  const shin = front ? WRAP : WRAP_DK;
  const kw = front ? 3.7 : 3.5;
  const sw = front ? 3.1 : 2.9;
  if (front) {
    seg(buf, hip, leg.knee, kw, thigh, true);
    seg(buf, leg.knee, leg.foot, sw, shin, true);
  } else {
    seg(buf, hip, leg.knee, kw, thigh);
    seg(buf, leg.knee, leg.foot, sw, shin);
  }
  const dx = leg.knee.x - hip.x;
  const dy = leg.knee.y - hip.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  // ragged trouser hem / plum rag tied on the thigh
  if (front) {
    const s0 = { x: hip.x + dx * 0.42 + nx * 1.2, y: hip.y + dy * 0.42 + ny * 1.2 };
    const s1 = { x: hip.x + dx * 0.84 + nx * 1.2, y: hip.y + dy * 0.84 + ny * 1.2 };
    buf.line(s0.x, s0.y, s1.x, s1.y, 0.9, PLUM_HI);
  } else {
    const s0 = { x: hip.x + dx * 0.35 - nx * 1.3, y: hip.y + dy * 0.35 - ny * 1.3 };
    const s1 = { x: hip.x + dx * 0.85 - nx * 1.3, y: hip.y + dy * 0.85 - ny * 1.3 };
    buf.line(s0.x, s0.y, s1.x, s1.y, 0.9, PANTS);
  }
  // bandage rings down the wrapped shin
  {
    const sx = leg.foot.x - leg.knee.x;
    const sy = leg.foot.y - leg.knee.y;
    const sl = Math.hypot(sx, sy) || 1;
    const snx = -sy / sl;
    const sny = sx / sl;
    for (const t of [0.32, 0.56, 0.8]) {
      const px = leg.knee.x + sx * t;
      const py = leg.knee.y + sy * t;
      buf.line(px + snx * (sw * 0.55), py + sny * (sw * 0.55), px - snx * (sw * 0.48) + (sx / sl) * 0.7, py - sny * (sw * 0.48) + (sy / sl) * 0.7, 1.0, front ? WRAP_DK : PANTS_DK);
    }
    // cyan-tinted wrap band just below the knee
    if (front) {
      const bx = leg.knee.x + sx * 0.13;
      const by = leg.knee.y + sy * 0.13;
      buf.line(bx + snx * (sw * 0.6), by + sny * (sw * 0.6), bx - snx * (sw * 0.6), by - sny * (sw * 0.6), 1.8, CYAN_DK);
      buf.line(bx + snx * (sw * 0.45) - 0.35, by + sny * (sw * 0.45) - 0.45, bx - snx * 0.15 - 0.35, by - sny * 0.15 - 0.45, 0.8, CYAN);
    }
  }
  // cyan-tinted knee band (wrapped pad + frayed knot)
  const kp = leg.knee;
  if (front) {
    ball(buf, kp.x, kp.y, 2.5, CYAN_DK, true);
    buf.disc(kp.x + 0.55, kp.y - 0.55, 1.6, CYAN);
    buf.set(kp.x + 1.1, kp.y - 1.0, CYAN_HI);
    // bandage knot tail (only while the shin hangs downward, so it never dips through the floor)
    if (leg.foot.y > kp.y + 2.5) {
      buf.line(kp.x - 1.6, kp.y + 2.1, kp.x - 2.6, kp.y + 3.6, 1.35, WRAP);
      buf.line(kp.x - 2.6, kp.y + 3.6, kp.x - 3.0, kp.y + 5.0, 1.15, WRAP_DK);
    }
  } else {
    buf.disc(kp.x, kp.y, 2.25, CYAN_DK);
    buf.disc(kp.x + 0.4, kp.y - 0.4, 1.0, PANTS_DK);
  }
  drawCleat(buf, [leg.foot.x, leg.foot.y], rot, !front);
}

// ── ragged plum tabard torso ─────────────────────────────────────────────────
function drawTorso(buf: PixBuf, j: Joints, flow: number): void {
  const { hip, fw, up } = j;
  const L = (a: number, b: number): Pt => local(hip, fw, up, a, b);

  // trailing ragged back tabard scrap (skipped when the torso is tumbling flat)
  if (up.y < -0.55) {
    const fl = 3.0 * flow;
    const tailPts: Array<[number, number]> = [
      [-3.6, 3.6], [-9.0 - fl, 4.6 - fl * 0.35], [-12.8 - fl * 1.45, 2.6 - fl * 0.3],
      [-10.4 - fl * 1.1, 0.8], [-12.2 - fl * 1.3, -1.8 - fl * 0.2], [-8.6 - fl * 0.9, -0.6],
      [-8.0 - fl * 0.8, -3.2 - fl * 0.1], [-4.6, -1.6],
    ];
    const q = tailPts.map(([a, b]) => L(a, b));
    const tc = L(-8.4, 0.8);
    const inked = q.map((p): [number, number] => {
      const ddx = p.x - tc.x; const ddy = p.y - tc.y; const l = Math.hypot(ddx, ddy) || 1;
      return [p.x + (ddx / l) * 1.4, p.y + (ddy / l) * 1.4];
    });
    buf.poly(inked, INK);
    buf.poly(q.map((p): [number, number] => [p.x, p.y]), PLUM_DK);
    // lit upper fold + pale stitched hem tick
    const u0 = L(-4.2, 3.0);
    const u1 = L(-9.6 - fl, 3.8 - fl * 0.32);
    const u2 = L(-12.0 - fl * 1.34, 2.2 - fl * 0.3);
    buf.line(u0.x, u0.y, u1.x, u1.y, 1.9, PLUM);
    buf.line(u1.x, u1.y, u2.x, u2.y, 1.5, PLUM_HI);
    const t0 = L(-9.4 - fl, 2.4 - fl * 0.3);
    const t1 = L(-11.0 - fl * 1.18, 1.0 - fl * 0.1);
    buf.line(t0.x, t0.y, t1.x, t1.y, 0.95, WRAP_DK);
    const t2 = L(-8.6 - fl * 0.9, -0.2);
    const t3 = L(-10.2 - fl * 1.08, -1.4 - fl * 0.16);
    buf.line(t2.x, t2.y, t3.x, t3.y, 0.9, WINE_DK);
  }

  // pelvis in dark breeches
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
  buf.line(h0.x, h0.y, n0.x, n0.y, 8.4, PLUM);
  buf.disc(chest.x, chest.y, 4.7, PLUM);

  // ragged tabard hem strips hanging over the breeches
  {
    const hemPts: Array<[number, number]> = [
      [-5.6, 4.4], [5.8, 4.4], [6.4, 0.8], [4.8, -3.2], [2.6, -0.4], [0.8, -4.4],
      [-1.4, -0.6], [-3.6, -3.8], [-5.0, 0.0],
    ];
    const hc = L(0.4, 0.8);
    const inked = hemPts.map(([a, b]): [number, number] => {
      const q2 = L(a, b);
      const ddx = q2.x - hc.x; const ddy = q2.y - hc.y; const l = Math.hypot(ddx, ddy) || 1;
      return [q2.x + (ddx / l) * 1.4, q2.y + (ddy / l) * 1.4];
    });
    buf.poly(inked, INK);
    buf.poly(hemPts.map(([a, b]): [number, number] => {
      const q2 = L(a, b);
      return [q2.x, q2.y];
    }), PLUM);
    // dark strip folds + pale worn edge
    const f1a = L(-3.4, 4.0); const f1b = L(-3.5, -3.0);
    buf.line(f1a.x, f1a.y, f1b.x, f1b.y, 1.5, PLUM_DK);
    const f2a = L(0.6, 4.0); const f2b = L(0.8, -3.6);
    buf.line(f2a.x, f2a.y, f2b.x, f2b.y, 1.6, PLUM_DK);
    const f3a = L(4.4, 4.0); const f3b = L(4.8, -2.6);
    buf.line(f3a.x, f3a.y, f3b.x, f3b.y, 1.5, PLUM_DK);
    const f4a = L(-5.0, 3.6); const f4b = L(-5.2, 0.4);
    buf.line(f4a.x, f4a.y, f4b.x, f4b.y, 1.3, PLUM_HI);
    // stained hem stitch line
    const t0 = L(-4.4, 3.9); const t1 = L(4.6, 3.9);
    buf.line(t0.x, t0.y, t1.x, t1.y, 1.0, WINE_DK);
  }

  // back shade strip
  const sb0 = L(-3.3, 2.4);
  const sb1 = L(-3.1, TORSO_LEN - 3.2);
  buf.line(sb0.x, sb0.y, sb1.x, sb1.y, 2.1, PLUM_DK);
  // deep back fold near the shoulder blade
  const sb2 = L(-2.2, TORSO_LEN - 6.4); const sb3 = L(-2.0, TORSO_LEN - 2.6);
  buf.line(sb2.x, sb2.y, sb3.x, sb3.y, 1.1, PANTS_DK);

  // lit chest plane
  const ch0 = L(2.0, TORSO_LEN - 3.8);
  const ch1 = L(3.8, TORSO_LEN - 7.4);
  buf.line(ch0.x, ch0.y, ch1.x, ch1.y, 1.6, PLUM_HI);

  // flagellant scourge lashes stitched across the chest (wine + bone stitches)
  {
    const m0 = L(-2.6, 11.8); const m1 = L(3.2, 8.4);
    buf.line(m0.x, m0.y, m1.x, m1.y, 2.5, WINE_DK);
    buf.line(m0.x, m0.y, m1.x, m1.y, 1.15, WINE);
    const m2 = L(-2.8, 8.2); const m3 = L(2.8, 11.4);
    buf.line(m2.x, m2.y, m3.x, m3.y, 2.3, WINE_DK);
    buf.line(m2.x, m2.y, m3.x, m3.y, 1.05, WINE);
    for (const t of [0.22, 0.74]) {
      const sx = m0.x + (m1.x - m0.x) * t; const sy = m0.y + (m1.y - m0.y) * t;
      buf.disc(sx, sy, 1.05, BONE);
      buf.set(sx - 0.3, sy - 0.3, PALE);
    }
    // small bone-thread cross stitch under the lashes
    const x0 = L(0.4, 6.6); const x1 = L(1.9, 7.6);
    buf.line(x0.x, x0.y, x1.x, x1.y, 1.0, BONE);
    const x2 = L(0.5, 7.6); const x3 = L(1.8, 6.6);
    buf.line(x2.x, x2.y, x3.x, x3.y, 1.0, BONE);
  }

  // hem trim / cyan rope belt with knot + hanging tassel
  const hl0 = L(-4.4, 1.8);
  const hl1 = L(4.8, 1.8);
  buf.line(hl0.x, hl0.y, hl1.x, hl1.y, 2.1, CYAN_DK);
  buf.line(hl0.x + 0.3, hl0.y - 0.4, hl1.x - 0.5, hl1.y - 0.4, 0.9, CYAN);
  {
    const kn = L(2.6, 1.8);
    buf.disc(kn.x, kn.y, 1.75, CYAN_DK);
    buf.disc(kn.x - 0.25, kn.y - 0.3, 0.8, CYAN_HI);
    const ta = L(3.3, 1.2); const tb = L(4.0, -2.2); const tc = L(4.3, -3.4);
    buf.line(ta.x, ta.y, tb.x, tb.y, 1.5, INK);
    buf.line(ta.x, ta.y, tb.x, tb.y, 0.9, CYAN_DK);
    buf.line(tb.x, tb.y, tc.x, tc.y, 1.1, WRAP);
  }
  // collar
  const c0 = L(-3.2, TORSO_LEN - 1.0);
  const c1 = L(3.2, TORSO_LEN - 1.0);
  buf.line(c0.x, c0.y, c1.x, c1.y, 1.7, PLUM_DK);
}

// ── arms: bandage-wrapped limbs + jagged bone-steel forearm cleaver ─────────
function drawArm(buf: PixBuf, shoulder: Pt, arm: { elbow: Pt; hand: Pt }, front: boolean, withBlade: boolean): void {
  const band = front ? WRAP : WRAP_DK;
  const bandSh = front ? WRAP_DK : PANTS_DK;
  const uw = front ? 3.2 : 3.0;
  const fw = front ? 3.5 : 3.2;

  // bare shoulder cap (ashen skin)
  if (front) ball(buf, shoulder.x, shoulder.y, 2.55, SKIN, true);
  else buf.disc(shoulder.x, shoulder.y, 2.4, SKIN_DK);

  // wrapped upper arm + forearm (ink underlay on the lead arm keeps it readable over the torso)
  if (front) {
    seg(buf, shoulder, arm.elbow, uw, band, true);
    seg(buf, arm.elbow, arm.hand, fw, band, true);
  } else {
    seg(buf, shoulder, arm.elbow, uw, band);
    seg(buf, arm.elbow, arm.hand, fw, band);
  }

  // bandage rings along both segments
  const ring = (p0: Pt, p1: Pt, w: number, ts: number[], c: RGB): void => {
    const dx = p1.x - p0.x; const dy = p1.y - p0.y; const l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l; const ny = dx / l;
    for (const t of ts) {
      const px = p0.x + dx * t; const py = p0.y + dy * t;
      buf.line(px + nx * (w * 0.55), py + ny * (w * 0.55), px - nx * (w * 0.5) + (dx / l) * 0.6, py - ny * (w * 0.5) + (dy / l) * 0.6, 1.05, c);
    }
  };
  ring(shoulder, arm.elbow, uw, [0.46, 0.78], bandSh);
  ring(arm.elbow, arm.hand, fw, [0.26, 0.54], bandSh);

  // ragged plum sleeve scrap knotted on the upper arm
  {
    const dx = arm.elbow.x - shoulder.x; const dy = arm.elbow.y - shoulder.y; const l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l; const ny = dx / l;
    const cx2 = shoulder.x + dx * 0.3; const cy2 = shoulder.y + dy * 0.3;
    const hw = uw * 0.64;
    buf.line(cx2 + nx * hw, cy2 + ny * hw, cx2 - nx * hw, cy2 - ny * hw, 2.3, front ? PLUM : PLUM_DK);
    if (front) {
      buf.line(cx2 + nx * (hw - 0.3) - 0.4, cy2 + ny * (hw - 0.3) - 0.5, cx2 - nx * (hw - 0.3) - 0.4, cy2 - ny * (hw - 0.3) - 0.5, 0.8, PLUM_HI);
      // torn scrap tail trailing toward the shoulder
      const t0 = { x: cx2 - nx * hw, y: cy2 - ny * hw };
      const t1 = { x: t0.x - (dx / l) * 3.2 + nx * 1.7, y: t0.y - (dy / l) * 3.2 + ny * 1.7 };
      buf.line(t0.x, t0.y, t1.x, t1.y, 1.8, PLUM);
      buf.set(t1.x, t1.y, PLUM_HI);
    }
  }

  const ux = arm.hand.x - arm.elbow.x;
  const uy = arm.hand.y - arm.elbow.y;
  const len = Math.hypot(ux, uy) || 1;
  const nx = -uy / len;
  const ny = ux / len;
  if (front) {
    // elbow crease
    buf.disc(arm.elbow.x + 0.3, arm.elbow.y + 0.3, 1.3, WRAP);
    // cyan-tinted wrist wrap just before the fist
    const c = { x: arm.hand.x - (ux / len) * 3.9, y: arm.hand.y - (uy / len) * 3.9 };
    buf.line(c.x + nx * 2.6, c.y + ny * 2.6, c.x - nx * 2.6, c.y - ny * 2.6, 2.5, CYAN_DK);
    buf.line(c.x + nx * 1.8 - 0.3, c.y + ny * 1.8 - 0.4, c.x - nx * 1.8 - 0.3, c.y - ny * 1.8 - 0.4, 0.95, CYAN);
    buf.set(Math.round(c.x + nx * 0.5 - 0.4), Math.round(c.y + ny * 0.5 - 0.5), CYAN_HI);
    // frayed linen thread poking off the wrap
    buf.line(c.x + nx * 2.5, c.y + ny * 2.5, c.x + nx * 2.5 - (ux / len) * 2.4 + 0.5, c.y + ny * 2.5 - (uy / len) * 2.4, 1.0, WRAP);
  } else {
    const c = { x: arm.hand.x - (ux / len) * 3.9, y: arm.hand.y - (uy / len) * 3.9 };
    buf.line(c.x + nx * 2.3, c.y + ny * 2.3, c.x - nx * 2.3, c.y - ny * 2.3, 2.0, WRAP_DK);
  }

  // oversized ashen fist
  if (front) {
    ball(buf, arm.hand.x, arm.hand.y, HAND_R, SKIN, true);
    // knuckle ridge + finger fold + thumb
    const k0 = { x: arm.hand.x + (ux / len) * 1.6 - nx * 1.2, y: arm.hand.y + (uy / len) * 1.6 - ny * 1.2 };
    const k1 = { x: k0.x + nx * 2.6, y: k0.y + ny * 2.6 };
    buf.line(k0.x, k0.y, k1.x, k1.y, 1.1, SKIN_DK);
    const k2 = { x: arm.hand.x + (ux / len) * 2.0 + nx * 0.6, y: arm.hand.y + (uy / len) * 2.0 + ny * 0.6 };
    buf.line(k2.x, k2.y, k2.x - nx * 1.6, k2.y - ny * 1.6, 0.9, SKIN_DK);
    const th = { x: arm.hand.x - (ux / len) * 1.8 - nx * 2.2, y: arm.hand.y - (uy / len) * 1.8 - ny * 2.2 };
    buf.disc(th.x, th.y, 1.45, SKIN_DK);
    // raw knuckle nick (dried wine)
    const kn = { x: arm.hand.x + (ux / len) * 2.3 - nx * 1.5, y: arm.hand.y + (uy / len) * 2.3 - ny * 1.5 };
    buf.set(Math.round(kn.x), Math.round(kn.y), WINE);
  } else {
    buf.disc(arm.hand.x, arm.hand.y, HAND_R - 0.15, SKIN_DK);
    buf.disc(arm.hand.x - 0.9, arm.hand.y + 0.9, 1.2, PANTS_DK);
  }

  if (!withBlade || !front) return;

  // jagged bone-steel cleaver strapped on the outer forearm, extending past the fist
  const n2: Pt = { x: uy / len, y: -ux / len };
  const W = (a2: number, b2: number): [number, number] => [
    arm.elbow.x + (ux / len) * a2 + n2.x * b2,
    arm.elbow.y + (uy / len) * a2 + n2.y * b2,
  ];
  // clamp to the floor line so the blade never pokes through the ground when he lies flat
  const WC = (a2: number, b2: number): [number, number] => {
    const p = W(a2, b2);
    return [p[0], Math.min(p[1], 74.3)];
  };
  const LL = len;
  const bladePts: Array<[number, number]> = [
    WC(LL * 0.30, 0.9), WC(LL * 0.46, 4.7), WC(LL * 0.60, 4.1), WC(LL * 0.72, 5.3),
    WC(LL * 0.90, 4.3), WC(LL + 6.2, 2.3), WC(LL + 2.6, 0.4), WC(LL * 0.78, 0.6),
    WC(LL * 0.68, -0.5), WC(LL * 0.56, 0.5),
  ];
  // wine leather binding across the blade root
  const st0 = W(LL * 0.50, -2.5);
  const st1 = W(LL * 0.50, 2.9);
  buf.line(st0[0], st0[1], st1[0], st1[1], 2.3, WINE_DK);
  buf.line(st0[0] - 0.4, st0[1] - 0.4, st1[0] - 0.4, st1[1] - 0.4, 0.9, WINE_HI);
  polyInk(buf, bladePts, BLADE, 1.15);
  // dark spine / serration crease at the root
  const sp0 = W(LL * 0.40, 1.5);
  const sp1 = W(LL * 0.80, 1.2);
  buf.line(sp0[0], sp0[1], sp1[0], sp1[1], 1.1, STEEL_DK);
  const nt0 = W(LL * 0.61, 3.5);
  const nt1 = W(LL * 0.70, 2.7);
  buf.line(nt0[0], nt0[1], nt1[0], nt1[1], 0.95, STEEL_DK);
  // bright cyan-white cutting edge
  const e0 = WC(LL * 0.52, 4.35);
  const e1 = WC(LL * 0.72, 5.05);
  const e2 = WC(LL * 0.90, 4.05);
  const e3 = WC(LL + 5.6, 2.25);
  buf.line(e0[0], e0[1], e1[0], e1[1], 1.25, CYAN);
  buf.line(e1[0], e1[1], e2[0], e2[1], 1.25, CYAN);
  buf.line(e2[0], e2[1], e3[0], e3[1], 1.35, CYAN_HI);
  // edge glints at the heel and near the tip
  const gh = WC(LL * 0.66, 3.65);
  buf.set(Math.round(gh[0]), Math.round(gh[1]), PALE);
  const gt = WC(LL + 3.3, 2.5);
  buf.set(Math.round(gt[0]), Math.round(gt[1]), [255, 255, 252]);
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

/** Low horizontal dash-slash trails for `streak` (drawn behind + in front of body). */
function drawStreakFx(buf: PixBuf, f: number): void {
  if (f === 1) {
    fxLine(buf, 7.5, 48.5, 17.5, 47.8, 1.6, PALE);
    fxLine(buf, 6.2, 55.0, 15.0, 54.6, 1.6, CYAN);
    fxLine(buf, 9.0, 61.5, 18.0, 61.0, 1.4, WRAP);
  } else if (f === 2) {
    fxLine(buf, 6.5, 42.5, 14.0, 41.6, 1.8, CYAN);
    fxLine(buf, 5.8, 49.5, 13.0, 49.0, 1.6, PALE);
    fxLine(buf, 6.4, 57.0, 15.0, 56.4, 1.8, WRAP);
    fxArc(buf, 49.5, 49.5, 21.0, -76, 11, 2.3, PALE);
    fxArc(buf, 49.5, 49.5, 17.3, -62, 15, 1.7, CYAN);
    fxArc(buf, 49.5, 49.5, 13.8, -48, 12, 1.5, WINE_HI);
  } else if (f === 3) {
    fxLine(buf, 9.0, 47.5, 16.5, 47.2, 1.4, CYAN);
    fxLine(buf, 8.2, 55.0, 14.5, 55.2, 1.3, PALE);
  }
}

/** Gold skid sparks + finishing sweep crescent for `slideSweep`. */
function drawSlideSweepFx(buf: PixBuf, f: number, front: boolean): void {
  if (!front) {
    // long speed lines behind the skid, drawn under the body so the silhouette stays crisp
    if (f === 1) {
      fxLine(buf, 7.6, 58.5, 15.0, 58.0, 1.6, YEL_HI);
      fxLine(buf, 6.2, 52.0, 13.0, 51.4, 1.5, YEL);
    } else if (f === 2) {
      fxLine(buf, 6.6, 56.0, 14.0, 55.2, 1.7, YEL);
      fxLine(buf, 6.0, 49.0, 12.5, 48.2, 1.6, YEL_HI);
    } else if (f === 3) {
      fxLine(buf, 8.2, 56.0, 15.0, 56.4, 1.5, YEL);
    }
    return;
  }
  if (f === 0) {
    fxLine(buf, 20.5, 72.8, 27.5, 72.6, 1.5, YEL);
    // coiled heel spark
    fxDisc(buf, 25.0, 73.2, 1.2, YEL_DK);
  } else if (f === 1) {
    fxLine(buf, 21.5, 72.8, 29.0, 72.0, 1.9, YEL);
    fxLine(buf, 14.5, 69.8, 22.0, 70.4, 1.6, YEL_HI);
    fxLine(buf, 10.0, 66.4, 18.0, 67.0, 1.5, YEL);
    // loose gold sparks kicked off the heel
    fxDisc(buf, 28.0, 70.4, 1.2, YEL_HI);
    fxDisc(buf, 31.5, 67.4, 1.05, YEL);
  } else if (f === 2) {
    fxLine(buf, 23.5, 72.8, 32.0, 71.4, 2.0, YEL);
    fxLine(buf, 16.5, 70.2, 26.0, 70.8, 1.6, YEL_HI);
    fxLine(buf, 11.5, 66.8, 21.0, 65.4, 1.7, YEL);
    fxDisc(buf, 27.5, 71.6, 1.6, YEL_HI);
    fxDisc(buf, 22.5, 72.8, 1.25, YEL_HI);
    fxDisc(buf, 33.5, 68.8, 1.15, YEL_HI);
    fxDisc(buf, 31.0, 65.2, 1.0, YEL_DK);
    fxDisc(buf, 37.0, 71.0, 1.2, YEL);
    // gold skid crescent sweeping ahead of the lead boot
    fxArc(buf, 56.5, 62.5, 12.6, -14, 48, 2.2, YEL);
    fxArc(buf, 56.5, 62.5, 9.2, -8, 40, 1.6, YEL_HI);
  } else if (f === 3) {
    // finishing sweep crescent under the lifted heel
    fxArc(buf, 57.0, 68.0, 16.0, -36, 16, 2.0, YEL);
    fxArc(buf, 57.0, 68.0, 11.6, -26, 11, 1.5, YEL_HI);
    fxLine(buf, 13.0, 68.4, 21.0, 67.9, 1.4, YEL_HI);
    fxDisc(buf, 70.6, 65.4, 1.15, YEL_HI);
  }
}

/** Rising vertical riposte FX: low coil scuff → diagonal slash arcs → high follow-through wisps. */
function drawRipFx(buf: PixBuf, f: number): void {
  if (f === 0) {
    // low coil tension: scuffed ground where the dropped cleaver will tear up
    fxLine(buf, 57.5, 72.4, 64.0, 72.0, 1.5, CYAN_DK);
    fxLine(buf, 12.5, 73.2, 19.0, 73.6, 1.4, WRAP_DK);
    fxDisc(buf, 34.5, 73.0, 1.3, WRAP);
    // ankle coil ticks
    fxLine(buf, 33.0, 66.0, 25.0, 67.5, 1.4, CYAN);
    fxLine(buf, 34.0, 69.5, 27.5, 71.0, 1.3, WRAP);
  } else if (f === 1) {
    // rising diagonal slash trail: arcs sweeping from low-front up to high-front
    fxArc(buf, 46.5, 47.5, 26.0, 60, -32, 2.6, CYAN_HI);
    fxArc(buf, 46.5, 47.5, 21.8, 56, -26, 2.0, CYAN);
    fxArc(buf, 46.5, 47.5, 18.2, 50, -18, 1.7, WINE_HI);
    // torn-up sparks where the blade ripped off the ground
    fxDisc(buf, 58.4, 70.2, 1.45, CYAN_HI);
    fxDisc(buf, 62.8, 67.2, 1.2, PALE);
    fxDisc(buf, 54.0, 72.4, 1.15, WINE_HI);
    // trailing headband / tabard streaks behind the uncoiling body
    fxLine(buf, 9.5, 61.5, 17.0, 60.8, 1.4, WINE_HI);
    fxLine(buf, 11.5, 45.0, 18.0, 43.4, 1.4, WRAP);
  } else if (f === 2) {
    // peak follow-through: upper remnant of the arc + glint at the raised cleaver tip
    fxArc(buf, 46.5, 47.5, 26.0, 14, -76, 2.1, CYAN);
    fxArc(buf, 46.5, 47.5, 21.6, 0, -64, 1.7, CYAN_HI);
    // stray torn ribbon wisps behind the open chest
    fxLine(buf, 16.5, 39.5, 24.0, 35.0, 1.5, WINE_HI);
    fxLine(buf, 15.0, 48.5, 23.5, 45.6, 1.5, WRAP);
    fxLine(buf, 17.5, 57.0, 24.0, 56.2, 1.4, PLUM_HI);
    // glint diamond at the raised cleaver tip
    fxLine(buf, 50.6, 16.6, 57.4, 16.6, 1.15, CYAN_HI);
    fxLine(buf, 54.0, 13.2, 54.0, 20.0, 1.15, CYAN_HI);
    fxDisc(buf, 54.0, 16.6, 1.25, PALE);
  } else {
    // settle: leftover wisps and a fading edge glint
    fxLine(buf, 63.0, 30.0, 68.0, 24.4, 1.4, CYAN);
    fxLine(buf, 67.0, 35.5, 70.8, 31.2, 1.3, CYAN_HI);
    fxDisc(buf, 21.5, 51.5, 1.15, WRAP_DK);
    fxDisc(buf, 17.0, 56.0, 1.0, WINE_HI);
  }
}

// ── frame renderer ───────────────────────────────────────────────────────────
function drawFrame(anim: PixelAnim, f: number, rim: boolean): PixBuf {
  const buf = new PixBuf(PIXEL_W, PIXEL_H);
  const p = poseFor(anim, f);
  const j = solveJoints(p);

  // background speed / skid FX behind the fighter
  if (anim === 'streak') drawStreakFx(buf, f);
  if (anim === 'slideSweep') drawSlideSweepFx(buf, f, false);

  // back arm (shaded)
  drawArm(buf, j.shB, j.armB, false, false);
  // back leg
  drawLeg(buf, j.hipB, j.legB, p.rotB, false);
  // ragged plum tabard torso (with trailing back scrap)
  drawTorso(buf, j, p.crest);
  // front leg (ink underlay over the pelvis)
  drawLeg(buf, j.hipF, j.legF, p.rotF, true);
  // head + bone-tipped wine crest + head wrap
  const blink = anim === 'idle' && f === 2;
  drawHead(buf, j, p.crest, blink);
  // lead arm in wraps with the jagged forearm cleaver
  drawArm(buf, j.shF, j.armF, true, true);

  // foreground FX
  if (anim === 'streak' && f === 1) {
    fxLine(buf, 67.5, 42.0, 72.5, 38.0, 1.6, PALE);
    fxLine(buf, 68.0, 50.5, 73.0, 50.0, 1.5, CYAN);
  }
  if (anim === 'slideSweep') drawSlideSweepFx(buf, f, true);
  if (anim === 'rip') drawRipFx(buf, f);
  if (anim === 'land') {
    fxDisc(buf, 26.0, 74.0, 1.8, WRAP);
    fxDisc(buf, 54.5, 74.2, 1.6, CYAN_DK);
  }
  buf.outline(rim ? RIM : INK);
  return buf;
}

const ANIMS: PixelAnim[] = [
  'idle', 'walk', 'run', 'jump', 'fall', 'land', 'hurt', 'launched', 'down', 'getup', 'death',
  'streak', 'slideSweep', 'rip',
];

export const rusherArt: CharacterArtModule = {
  variants: ['rusher'],
  anims: ANIMS,
  heights: { rusher: 98 },
  draw(variant: SpriteVariant, anim: PixelAnim, frame: number, rim: boolean): PixBuf {
    void variant;
    const a = ANIMS.includes(anim) ? anim : 'idle';
    return drawFrame(a, frame, rim);
  },
};
