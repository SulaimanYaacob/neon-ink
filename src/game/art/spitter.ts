/**
 * SPITTER — "Censer acolyte" (dark-fantasy chibi enemy, 80×80 cell, right-facing).
 *
 * A tiny stooped dark-teal hooded plague acolyte buried under oversized gear: a huge pale ivory
 * plague mask with a long grille snout, big dark eye sockets with a violet glint, a massive
 * verdigris-brass censer tank on the back (bell dome, brass hoops, valve wheel, gauge, purple
 * fluid window, nozzle) and a dark ribbed hose looping from tank to mask. Yellowed leather
 * gloves and boots. Silhouette = mask + tank.
 *
 * Rasterised entirely with PixBuf (hard pixels, flat palette, 1 px ink outline; rim = pale blue).
 */
import { PixBuf, hex, INK_RGB, local, twoBoneIK, type RGB } from './kit';
import type { CharacterArtModule, PixelAnim, SpriteVariant } from './types';
import { PIXEL_W, PIXEL_H } from './types';

// ── palette (muted crypt tones; purple censer glow stays bright) ────────────
const INK: RGB = INK_RGB;
const RIM: RGB = [186, 214, 232];
const MASK: RGB = hex('#e6dbc4'); // aged ivory plague mask
const MASK_HI: RGB = hex('#fff8e4'); // lit mask ridge / fangs
const MASK_SH: RGB = hex('#b09e7c'); // mask shade / sockets
const HOOD: RGB = hex('#2f6058'); // dark crypt-teal habit
const HOOD_HI: RGB = hex('#4f8c7c'); // lit folds
const HOOD_DK: RGB = hex('#1c3c3b'); // shaded hood / coat folds
const DEEP: RGB = hex('#12252b'); // deep cloth, hose body
const TANK: RGB = hex('#4f8f80'); // verdigris censer tank
const TANK_HI: RGB = hex('#8ac4ad'); // lit patina rim
const TANK_DK: RGB = hex('#2c5851'); // tank shade
const METAL: RGB = hex('#b68c4c'); // brass hoops, valve, fittings
const METAL_HI: RGB = hex('#e6bd76'); // brass highlight
const METAL_DK: RGB = hex('#73562c'); // brass shade
const GLOVE: RGB = hex('#c9a548'); // yellowed leather/rubber gloves
const GLOVE_HI: RGB = hex('#ecd27c'); // glove highlight
const GLOVE_SH: RGB = hex('#8a6c2c'); // glove shade
const BOOT: RGB = hex('#3a2a26'); // dark oxblood boot leather
const BOOT_DK: RGB = hex('#231817'); // far boot / deep shade
const BAND: RGB = hex('#d9cba9'); // bone linen wrap / gauge face
const PURPLE: RGB = hex('#b57cff'); // censer fluid / geyser glow
const PURPLE_HI: RGB = hex('#eee0ff'); // hot violet core
const PURPLE_DK: RGB = hex('#6a3fc4'); // violet shade
const PALE: RGB = hex('#f2eff8');

// ── skeleton constants ───────────────────────────────────────────────────────
const TORSO_LEN = 11.2;
const SH_SEP = 4.0;
const SH_DROP = 2.2;
const HIP_SEP = 2.2;
const LEG_U = 6.2;
const LEG_L = 6.6;
const ARM_U = 8.0;
const ARM_L = 8.2;
const HAND_R = 4.25;
const GROUND = 71.5; // ankle height for a flat planted boot (sole bottom core = 76.0)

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
  /** attached tank offset: [dx, dy (local), extra rotation °] */
  tankOff: [number, number, number];
  /** absolute tank override [x, y, angle°] for lying / tumbling frames */
  tankAbs: [number, number, number] | null;
  /** hose loop swing (-1..1.4) */
  hose: number;
  /** purple charge glow 0..1 (geyser special) */
  glow: number;
}

/** Ankle height that puts the tilted rubber boot's lowest sole corner on the ground line. */
function footY(rot: number, lift = 0): number {
  const a = (rot * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return 76.0 - (4.5 * c + (s >= 0 ? 10.2 * s : -5.8 * s)) - lift;
}

const BASE: Pose = {
  hipX: 39.4,
  hipY: 61.0,
  lean: 30,
  headTilt: -18,
  footF: [47.5, GROUND],
  footB: [32.5, footY(6)],
  rotF: 0,
  rotB: 6,
  handF: [59.0, 65.0],
  handB: [31.6, 63.2],
  bendF: 1,
  bendB: 1,
  tankOff: [0, 0, 0],
  tankAbs: null,
  hose: 0,
  glow: 0,
};

function mk(o: Partial<Pose>): Pose {
  return { ...BASE, ...o };
}

const TAU = Math.PI * 2;

function poseFor(anim: PixelAnim, f: number): Pose {
  let p: Pose;
  switch (anim) {
    case 'idle': {
      const bob = [0, 0.8, 0.3, -0.4][f] ?? 0;
      const sway = [0, 1, 0.35, -0.7][f] ?? 0;
      p = mk({
        hipY: 61.0 + bob,
        lean: 30 + sway * 1.3,
        headTilt: -18 + sway * 1.6,
        handF: [59.0 + sway * 0.4, 65.0 + bob * 0.8],
        handB: [31.6 - sway * 0.4, 63.2 + bob * 0.7],
        tankOff: [0, 0.3 * bob + 0.3, sway * 1.6],
        hose: 0.22 * sway,
        glow: 0,
      });
      break;
    }
    case 'walk': {
      const ph = (f / 6) * TAU;
      const c = Math.cos(ph);
      const s = Math.sin(ph);
      const liftF = Math.max(0, -s) * 4.4;
      const liftB = Math.max(0, s) * 4.4;
      const rotF = liftF > 0.4 ? 10 + liftF * 2.0 : c >= 0 ? -6 * c : 12 * -c;
      const rotB = liftB > 0.4 ? 10 + liftB * 2.0 : c <= 0 ? 6 * c : -12 * c;
      p = mk({
        hipX: 39.2 + 1.0 * s,
        hipY: 60.2 + 0.9 * Math.abs(s),
        lean: 28 + 3.0 * s,
        headTilt: -17 + 2.4 * Math.sin(ph * 2 + 0.4),
        rotF,
        rotB,
        footF: [40.2 + 6.2 * c, footY(rotF, liftF)],
        footB: [40.2 - 6.2 * c, footY(rotB, liftB)],
        handF: [59.0 + 1.5 * c, 64.8 - 1.0 * Math.abs(s) - 0.7 * c],
        handB: [31.5 - 1.9 * c, 62.8 - 0.8 * Math.abs(s) + 0.5 * c],
        tankOff: [0, 0.9 * Math.sin(ph * 2 + 0.7) + 0.4, 3.6 * Math.sin(ph * 2 + 1.1)],
        hose: 0.55 * Math.sin(ph + 0.8),
        glow: 0,
      });
      break;
    }
    case 'run': {
      const ph = (f / 6) * TAU;
      const c = Math.cos(ph);
      const s = Math.sin(ph);
      const liftF = Math.max(0, -s) * 6.4;
      const liftB = Math.max(0, s) * 6.4;
      const rotF = liftF > 0.4 ? 12 + liftF * 2.2 : c >= 0 ? -8 * c : 16 * -c;
      const rotB = liftB > 0.4 ? 12 + liftB * 2.2 : c <= 0 ? 8 * c : -16 * c;
      p = mk({
        hipX: 40.0 + 1.2 * c,
        hipY: 59.6 + 1.3 * Math.abs(s),
        lean: 40 + 3.5 * s,
        headTilt: -24 + 3.0 * s,
        rotF,
        rotB,
        footF: [40.6 + 7.6 * c, footY(rotF, liftF)],
        footB: [40.6 - 7.6 * c, footY(rotB, liftB)],
        handF: [58.8 + 2.2 * c, 63.2 - 1.6 * c - 1.2 * Math.abs(s)],
        handB: [31.8 - 2.4 * c, 62.6 + 1.4 * c - 1.2 * Math.abs(s)],
        tankOff: [0, 1.2 * Math.sin(ph * 2 + 0.5) + 0.5, 6.0 * Math.sin(ph * 2 + 0.9)],
        hose: 0.85 * Math.sin(ph + 0.6),
        glow: 0,
      });
      break;
    }
    case 'jump': {
      p = mk({
        hipX: 40.0,
        hipY: 52.0,
        lean: 24,
        headTilt: -14,
        footF: [49.0, 62.0],
        footB: [32.5, 64.0],
        rotF: 18,
        rotB: 22,
        handF: [58.0, 52.0],
        handB: [29.0, 53.0],
        tankOff: [0, 1.5, -8],
        hose: 1.0,
        glow: 0,
      });
      break;
    }
    case 'fall': {
      p = mk({
        hipX: 40.0,
        hipY: 54.0,
        lean: 22,
        headTilt: -10,
        footF: [48.0, 66.5],
        footB: [32.5, 67.5],
        rotF: 8,
        rotB: 12,
        handF: [59.5, 51.0],
        handB: [27.5, 50.5],
        tankOff: [0, -1.0, 5],
        hose: 1.2,
        glow: 0,
      });
      break;
    }
    case 'land': {
      p = mk({
        hipX: 39.0,
        hipY: 66.0,
        lean: 34,
        headTilt: -20,
        footF: [49.0, GROUND],
        footB: [30.5, footY(8)],
        rotF: 0,
        rotB: 8,
        handF: [57.5, 66.6],
        handB: [28.5, 66.2],
        tankOff: [0, 2.8, -6],
        hose: -0.8,
        glow: 0,
      });
      break;
    }
    case 'hurt': {
      p = mk({
        hipX: 37.0,
        hipY: 61.0,
        lean: -2,
        headTilt: -22,
        footF: [48.0, 69.4],
        footB: [31.5, footY(2)],
        rotF: -16,
        rotB: 2,
        handF: [57.5, 53.5],
        handB: [27.0, 51.0],
        tankOff: [0, -1.0, 10],
        hose: 0.8,
        glow: 0,
      });
      break;
    }
    case 'launched': {
      p = mk({
        hipX: 38.0,
        hipY: 47.5,
        lean: -30,
        headTilt: -14,
        footF: [55.0, 55.0],
        footB: [48.5, 61.0],
        rotF: 25,
        rotB: 32,
        handF: [55.5, 39.0],
        handB: [29.5, 39.0],
        tankOff: [0, -1.5, 14],
        hose: 1.2,
        glow: 0,
      });
      break;
    }
    case 'down': {
      if (f === 0) {
        p = mk({
          hipX: 46.5,
          hipY: 60.5,
          lean: -74,
          headTilt: 8,
          footF: [58.0, 55.0],
          footB: [52.5, 60.0],
          rotF: -30,
          rotB: -14,
          handF: [43.5, 50.0],
          handB: [32.0, 48.0],
          tankAbs: [22.0, 54.5, -28],
          hose: 0.5,
        });
      } else {
        p = mk({
          hipX: 47.0,
          hipY: 69.0,
          lean: -87,
          headTilt: 2,
          footF: [59.0, 68.4],
          footB: [64.0, 70.8],
          rotF: -36,
          rotB: -4,
          handF: [45.5, 69.4],
          handB: [29.5, 69.6],
          tankAbs: [19.0, 57.4, 9],
          hose: -0.3,
        });
      }
      break;
    }
    case 'getup': {
      if (f === 0) {
        p = mk({
          hipX: 36.5,
          hipY: 66.4,
          lean: 36,
          headTilt: -22,
          footF: [47.5, GROUND],
          footB: [30.0, footY(8)],
          rotF: 0,
          rotB: 8,
          handF: [55.0, 66.8],
          handB: [31.5, 67.8],
          tankOff: [0, 1.2, -4],
          hose: -0.3,
        });
      } else {
        p = mk({
          hipX: 38.6,
          hipY: 63.2,
          lean: 33,
          headTilt: -19,
          footF: [47.0, GROUND],
          footB: [31.0, footY(7)],
          rotF: 0,
          rotB: 7,
          handF: [55.6, 63.8],
          handB: [32.0, 63.5],
          tankOff: [0, 0.4, -1],
          hose: 0,
        });
      }
      break;
    }
    case 'death': {
      if (f === 0) {
        p = mk({
          hipX: 38.0,
          hipY: 60.5,
          lean: 2,
          headTilt: -26,
          footF: [46.5, 68.8],
          footB: [31.5, footY(3)],
          rotF: -12,
          rotB: 3,
          handF: [57.0, 51.5],
          handB: [26.5, 50.0],
          tankOff: [0, -1.5, 9],
          hose: 0.9,
        });
      } else if (f === 1) {
        p = mk({
          hipX: 37.5,
          hipY: 45.5,
          lean: -54,
          headTilt: -10,
          footF: [54.5, 51.0],
          footB: [47.5, 57.0],
          rotF: 24,
          rotB: 32,
          handF: [52.0, 34.5],
          handB: [28.0, 30.0],
          tankOff: [-1.0, -2.0, 12],
          hose: 1.1,
        });
      } else if (f === 2) {
        p = mk({
          hipX: 36.0,
          hipY: 46.0,
          lean: -118,
          headTilt: 6,
          footF: [51.0, 29.0],
          footB: [47.5, 33.0],
          rotF: -18,
          rotB: -28,
          handF: [44.5, 52.0],
          handB: [24.0, 47.5],
          tankAbs: [23.0, 34.0, -40],
          hose: 0.8,
        });
      } else if (f === 3) {
        p = mk({
          hipX: 41.5,
          hipY: 61.0,
          lean: -74,
          headTilt: 6,
          footF: [57.0, 55.0],
          footB: [51.5, 59.5],
          rotF: -34,
          rotB: -18,
          handF: [49.0, 55.5],
          handB: [29.0, 52.0],
          tankAbs: [25.5, 56.5, -52],
          hose: 0.5,
        });
      } else if (f === 4) {
        p = mk({
          hipX: 45.5,
          hipY: 68.2,
          lean: -86,
          headTilt: 4,
          footF: [58.0, 66.5],
          footB: [62.5, 70.6],
          rotF: -44,
          rotB: -6,
          handF: [44.5, 69.6],
          handB: [30.5, 69.4],
          tankAbs: [19.5, 56.8, 14],
          hose: -0.1,
        });
      } else {
        p = mk({
          hipX: 47.0,
          hipY: 69.0,
          lean: -88,
          headTilt: 2,
          footF: [59.0, 68.0],
          footB: [64.0, 70.8],
          rotF: -34,
          rotB: -3,
          handF: [45.8, 69.4],
          handB: [28.5, 69.6],
          tankAbs: [18.5, 56.6, 6],
          hose: -0.35,
        });
      }
      break;
    }
    case 'throw': {
      if (f === 0) {
        // wind-down: glove dips low holding the lob
        p = mk({
          hipX: 38.0,
          hipY: 63.4,
          lean: 34,
          headTilt: -20,
          footF: [47.0, GROUND],
          footB: [30.5, footY(8)],
          rotF: 0,
          rotB: 8,
          handF: [45.2, 67.8],
          handB: [30.0, 62.0],
          tankOff: [0, 1.0, -4],
          hose: -0.2,
          glow: 0.25,
        });
      } else if (f === 1) {
        // underhand lob: glove whips forward-up, tank kicks back
        p = mk({
          hipX: 40.0,
          hipY: 59.0,
          lean: 20,
          headTilt: -16,
          footF: [48.0, GROUND],
          footB: [31.0, footY(9)],
          rotF: 0,
          rotB: 9,
          handF: [62.2, 49.0],
          handB: [29.0, 57.0],
          tankOff: [-1.5, -0.5, -12],
          hose: 0.9,
          glow: 0.5,
        });
      } else {
        // follow-through + tank recoil rebound
        p = mk({
          hipX: 38.8,
          hipY: 60.0,
          lean: 14,
          headTilt: -12,
          footF: [47.6, GROUND],
          footB: [31.0, footY(8)],
          rotF: 0,
          rotB: 8,
          handF: [56.5, 42.5],
          handB: [28.0, 58.5],
          tankOff: [1.8, 0.8, 9],
          hose: -1.0,
          glow: 0.35,
        });
      }
      break;
    }
    case 'geyser': {
      if (f === 0) {
        // pressurise: crouch, both gloves clamp the hose, tank starts glowing purple
        p = mk({
          hipX: 37.5,
          hipY: 63.0,
          lean: 36,
          headTilt: -22,
          footF: [47.5, GROUND],
          footB: [29.5, footY(9)],
          rotF: 0,
          rotB: 9,
          handF: [50.5, 60.3],
          handB: [43.5, 58.6],
          tankOff: [0, 1.2, -5],
          hose: -0.6,
          glow: 0.45,
        });
      } else if (f === 1) {
        // hoist the whole tank valve overhead, leaning back, fully charged
        p = mk({
          hipX: 39.0,
          hipY: 58.0,
          lean: 10,
          headTilt: -16,
          footF: [47.0, GROUND],
          footB: [30.5, footY(6)],
          rotF: 0,
          rotB: 6,
          handF: [38.0, 38.0],
          handB: [30.5, 37.5],
          tankOff: [-1.2, -1.6, -16],
          hose: 0.9,
          glow: 0.8,
        });
      } else if (f === 2) {
        // slam both gloves onto the ground, purple eruption bursts out
        p = mk({
          hipX: 37.0,
          hipY: 64.2,
          lean: 34,
          headTilt: -12,
          footF: [48.5, GROUND],
          footB: [28.2, footY(10)],
          rotF: 0,
          rotB: 10,
          handF: [55.0, 69.2],
          handB: [47.2, 67.4],
          tankOff: [1.5, 1.8, 8],
          hose: 1.0,
          glow: 1,
        });
      } else if (f === 3) {
        // deepest hold: geyser column at full height, tank venting purple flame
        p = mk({
          hipX: 36.5,
          hipY: 65.2,
          lean: 37,
          headTilt: -8,
          footF: [49.0, GROUND],
          footB: [27.2, footY(11)],
          rotF: 0,
          rotB: 11,
          handF: [54.6, 69.4],
          handB: [47.4, 68.0],
          tankOff: [1.0, 1.4, 5],
          hose: 0.6,
          glow: 1,
        });
      } else {
        // recover, purple wisps fading
        p = mk({
          hipX: 38.4,
          hipY: 62.0,
          lean: 30,
          headTilt: -16,
          footF: [47.5, GROUND],
          footB: [30.0, footY(7)],
          rotF: 0,
          rotB: 7,
          handF: [58.6, 64.4],
          handB: [36.5, 62.8],
          tankOff: [0, 0.4, 0],
          hose: -0.3,
          glow: 0.35,
        });
      }
      break;
    }
    case 'whip': {
      if (f === 0) {
        // rear back: weight on the back foot, off-glove thrust forward, hose-nozzle coiled up behind
        p = mk({
          hipX: 38.6,
          hipY: 61.4,
          lean: 6,
          headTilt: -10,
          footF: [47.6, GROUND],
          footB: [31.0, footY(8)],
          rotF: 0,
          rotB: 8,
          handF: [47.5, 42.0],
          handB: [55.0, 51.5],
          bendF: 1,
          bendB: 1,
          tankOff: [0, 0.4, -6],
          hose: 0.3,
          glow: 0.55,
        });
      } else if (f === 1) {
        // lash: body lunges forward, lead glove snaps the hose straight out across the lane
        p = mk({
          hipX: 42.2,
          hipY: 60.0,
          lean: 30,
          headTilt: -16,
          footF: [53.2, GROUND],
          footB: [29.8, footY(24)],
          rotF: 0,
          rotB: 24,
          handF: [64.0, 53.5],
          handB: [31.5, 55.0],
          bendF: 1,
          bendB: 1,
          tankOff: [1.0, 0.8, -10],
          hose: 0.9,
          glow: 0.75,
        });
      } else if (f === 2) {
        // crack pose: hose pulled taut low across the body, nozzle snapping forward, acolyte recoiling
        p = mk({
          hipX: 41.0,
          hipY: 60.0,
          lean: 14,
          headTilt: -12,
          footF: [52.4, GROUND],
          footB: [30.0, footY(16)],
          rotF: 0,
          rotB: 16,
          handF: [59.0, 56.0],
          handB: [32.0, 55.5],
          bendF: 1,
          bendB: 1,
          tankOff: [-0.4, 0.8, -2],
          hose: -0.3,
          glow: 0.65,
        });
      } else {
        // retract: hose goes slack and drops, acolyte settles back into his stoop
        p = mk({
          hipX: 39.8,
          hipY: 61.2,
          lean: 24,
          headTilt: -14,
          footF: [48.2, GROUND],
          footB: [31.0, footY(9)],
          rotF: 0,
          rotB: 9,
          handF: [56.5, 60.0],
          handB: [31.0, 58.0],
          bendF: 1,
          bendB: 1,
          tankOff: [0, 0.5, -2],
          hose: 0.3,
          glow: 0.25,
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
    x: neck.x + up.x * 3.6 + fw.x * 3.0,
    y: neck.y + up.y * 3.6 + fw.y * 3.0,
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

function polyInk(buf: PixBuf, pts: Array<[number, number]>, c: RGB, grow = 1.2): void {
  let cx = 0;
  let cy = 0;
  for (const [x, y] of pts) { cx += x; cy += y; }
  cx /= pts.length;
  cy /= pts.length;
  const big = pts.map(([x, y]): [number, number] => {
    const dx = x - cx;
    const dy = y - cy;
    const l = Math.hypot(dx, dy) || 1;
    return [x + (dx / l) * grow * 1.55, y + (dy / l) * grow * 1.55];
  });
  buf.poly(big, INK);
  buf.poly(pts, c);
}

const clampN = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

// ── tank geometry ────────────────────────────────────────────────────────────
interface TankInfo {
  x: number;
  y: number;
  angle: number;
  up: Pt;
  right: Pt;
}

function tankInfoFor(p: Pose, j: Joints): TankInfo {
  if (p.tankAbs) {
    const [x, y, angle] = p.tankAbs;
    const r = (angle * Math.PI) / 180;
    return { x, y, angle, up: { x: Math.sin(r), y: -Math.cos(r) }, right: { x: Math.cos(r), y: Math.sin(r) } };
  }
  const c = local(j.hip, j.fw, j.up, -12.6 + p.tankOff[0], 13.2 + p.tankOff[1]);
  const angle = p.lean * 0.35 + 4 + p.tankOff[2];
  const r = (angle * Math.PI) / 180;
  return { x: c.x, y: c.y, angle, up: { x: Math.sin(r), y: -Math.cos(r) }, right: { x: Math.cos(r), y: Math.sin(r) } };
}

function tankPt(t: TankInfo, a: number, b: number): [number, number] {
  return [t.x + t.up.x * a + t.right.x * b, t.y + t.up.y * a + t.right.y * b];
}

function tankPoly(buf: PixBuf, t: TankInfo, pairs: Array<[number, number]>, c: RGB): void {
  buf.poly(pairs.map(([a, b]) => tankPt(t, a, b)), c);
}

function tankBlob(buf: PixBuf, t: TankInfo, a0: number, b0: number, ra: number, rb: number, c: RGB, n = 30): void {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * TAU;
    pts.push(tankPt(t, a0 + Math.sin(ang) * ra, b0 + Math.cos(ang) * rb));
  }
  buf.poly(pts, c);
}

function tankSeg(buf: PixBuf, t: TankInfo, a0: number, b0: number, a1: number, b1: number, w: number, c: RGB): void {
  const p0 = tankPt(t, a0, b0);
  const p1 = tankPt(t, a1, b1);
  buf.line(p0[0], p0[1], p1[0], p1[1], w, c);
}

/** Verdigris-brass censer tank: bell dome, hoops with rivets, valve wheel, gauge, violet fluid window. */
function drawTank(buf: PixBuf, t: TankInfo, glow: number): void {
  const RX = 7.9;
  const RY = 15.2;
  // ink silhouette
  tankBlob(buf, t, 0, 0, RY + 1.25, RX + 1.25, INK, 36);
  // main verdigris capsule
  tankBlob(buf, t, 0, 0, RY, RX, TANK, 36);
  // bottom shade + top lit shoulder
  tankBlob(buf, t, -12.2, 0, 3.1, 7.0, TANK_DK, 26);
  tankBlob(buf, t, 11.9, 0, 3.3, 6.9, TANK_HI, 26);
  // vertical lit stripe (front) + shaded rear strip
  tankSeg(buf, t, 8.0, 3.4, -9.0, 3.4, 2.8, TANK_HI);
  tankSeg(buf, t, 7.4, -5.1, -9.8, -5.1, 3.4, TANK_DK);
  // patina blotches
  for (const [a, b, r, c] of [
    [2.2, -1.4, 1.5, TANK_HI], [-2.8, 5.2, 1.2, TANK_DK], [8.6, -2.2, 1.25, TANK_DK],
    [-3.6, -2.2, 1.3, TANK_HI], [10.4, 0.8, 1.0, TANK_DK], [0.4, 5.8, 1.0, TANK_HI],
  ] as Array<[number, number, number, RGB]>) {
    const p = tankPt(t, a, b);
    buf.disc(p[0], p[1], r, c);
  }
  // brass hoops with rivets and lit edge
  for (const a of [5.2, -5.8]) {
    tankSeg(buf, t, a - 1.15, -6.9, a - 1.15, 6.9, 1.0, TANK_DK);
    tankSeg(buf, t, a, -7.1, a, 7.1, 2.3, METAL);
    tankSeg(buf, t, a + 0.6, -2.6, a + 0.6, 6.2, 0.8, METAL_HI);
    tankSeg(buf, t, a - 0.65, -7.0, a - 0.65, 7.0, 0.7, METAL_DK);
    for (const b of [-5.0, 0.8, 5.8]) {
      const rv = tankPt(t, a + 0.05, b);
      buf.disc(rv[0], rv[1], 0.85, METAL_DK);
      buf.set(Math.round(rv[0] - 0.4), Math.round(rv[1] - 0.4), METAL_HI);
    }
  }
  // flange ring under the dome
  tankSeg(buf, t, 13.2, -6.2, 13.2, 6.2, 1.7, METAL_DK);
  tankSeg(buf, t, 13.6, -4.6, 13.6, 2.4, 0.8, METAL);
  // domed brass bell cap
  tankBlob(buf, t, 15.2, 0, 2.1, 5.1, METAL, 24);
  tankBlob(buf, t, 14.0, 0, 1.25, 5.2, METAL_DK, 24);
  tankBlob(buf, t, 15.9, 1.5, 1.05, 2.9, METAL_HI, 20);
  // valve stem and hand-wheel on top (dark gap keeps the wheel readable as a T-handle)
  tankSeg(buf, t, 16.8, 0, 19.0, 0, 2.9, INK);
  tankSeg(buf, t, 17.0, 0, 18.8, 0, 1.4, METAL_DK);
  {
    const w0 = tankPt(t, 20.4, -4.6);
    const w1 = tankPt(t, 20.4, 4.6);
    buf.line(w0[0], w0[1], w1[0], w1[1], 4.6, INK);
    const wc = tankPt(t, 20.4, 0);
    buf.disc(wc[0], wc[1], 3.3, INK);
    buf.line(w0[0], w0[1], w1[0], w1[1], 2.4, METAL);
    const wl = tankPt(t, 20.4, 0.6);
    const wr = tankPt(t, 20.4, 4.0);
    buf.line(wl[0], wl[1], wr[0], wr[1], 0.9, METAL_HI);
    buf.disc(wc[0], wc[1], 2.2, METAL_DK);
    buf.disc(wc[0], wc[1], 1.2, METAL);
    buf.set(Math.round(wc[0] - 0.5), Math.round(wc[1] - 0.5), METAL_HI);
  }
  // pressure gauge on the front shoulder
  {
    const g = tankPt(t, 8.6, 5.2);
    buf.disc(g[0], g[1], 2.9, INK);
    buf.disc(g[0], g[1], 2.2, METAL_DK);
    buf.disc(g[0], g[1], 1.6, BAND);
    const n0 = tankPt(t, 8.6, 5.2);
    const n1 = tankPt(t, 9.6, 6.0);
    buf.line(n0[0], n0[1], n1[0], n1[1], 1.0, INK);
    const gp = tankPt(t, 8.3, 4.7);
    buf.set(Math.round(gp[0]), Math.round(gp[1]), glow > 0.4 ? PURPLE : METAL_DK);
  }
  // glowing violet fluid window on the lower flank (always faintly lit; flares with glow)
  {
    tankPoly(buf, t, [[-12.3, 0.7], [-4.5, 0.7], [-4.5, 5.3], [-12.3, 5.3]], INK);
    tankPoly(buf, t, [[-11.9, 1.1], [-4.9, 1.1], [-4.9, 4.9], [-11.9, 4.9]], METAL_DK);
    tankPoly(buf, t, [[-11.5, 1.45], [-5.3, 1.45], [-5.3, 4.55], [-11.5, 4.55]], glow > 0.5 ? PURPLE : PURPLE_DK);
    // liquid upper half + hot core
    tankPoly(buf, t, [[-11.5, 2.85], [-5.3, 2.85], [-5.3, 4.55], [-11.5, 4.55]], glow > 0.5 ? PURPLE_HI : PURPLE);
    tankPoly(buf, t, [[-11.0, 3.25], [-7.4, 3.25], [-7.4, 4.15], [-11.0, 4.15]], glow > 0.75 ? PALE : PURPLE_HI);
    // bubbles
    const bub = tankPt(t, -8.6, 2.3);
    buf.disc(bub[0], bub[1], 0.8, glow > 0.3 ? PURPLE_HI : PURPLE);
    const bub2 = tankPt(t, -6.4, 2.1);
    buf.disc(bub2[0], bub2[1], 0.62, PURPLE);
    // centre brass grille bar
    tankSeg(buf, t, -11.5, 2.9, -5.3, 2.9, 0.75, METAL_DK);
    // glass glint + edge frame tick
    const gl = tankPt(t, -10.7, 4.2);
    buf.set(Math.round(gl[0]), Math.round(gl[1]), MASK_HI);
    const ed = tankPt(t, -11.6, -2.4);
    buf.set(Math.round(ed[0]), Math.round(ed[1]), TANK_HI);
  }
  // riveted brass bands on the lower back
  tankSeg(buf, t, -9.7, -5.9, -9.7, -2.8, 1.8, METAL_DK);
  tankSeg(buf, t, -11.5, -5.9, -11.5, -2.8, 1.8, METAL_DK);
  tankSeg(buf, t, -9.7, -5.1, -9.7, -3.4, 0.7, METAL);
  tankSeg(buf, t, -11.5, -5.1, -11.5, -3.4, 0.6, METAL_DK);
  // bottom brass nozzle
  tankPoly(buf, t, [[-14.8, -2.6], [-17.6, -2.2], [-17.6, 2.2], [-14.8, 2.6]], INK);
  tankPoly(buf, t, [[-15.1, -2.0], [-17.2, -1.7], [-17.2, 1.7], [-15.1, 2.0]], METAL_DK);
  tankSeg(buf, t, -16.1, -1.3, -16.1, 1.3, 0.85, METAL);
  tankSeg(buf, t, -15.4, -1.9, -15.4, -0.9, 0.7, METAL_HI);
  // faint censer chain links dangling from the rear shoulder (clamped above the floor)
  {
    const c0 = tankPt(t, 10.8, -8.4);
    for (let i = 0; i < 3; i++) {
      const lx = Math.max(5.5, Math.min(74.0, c0[0] - 0.4 + (i % 2 === 0 ? -0.3 : 0.4)));
      const ly = Math.max(5.5, Math.min(73.2, c0[1] + 2.0 + i * 2.4));
      buf.disc(lx, ly, 1.6, INK);
      buf.disc(lx, ly, 0.85, i === 1 ? METAL_HI : METAL_DK);
    }
  }
}

// ── legs / oversized yellowed leather boots ─────────────────────────────────
function drawBoot(buf: PixBuf, foot: Foot, rot: number, dark: boolean): void {
  const o: Pt = { x: foot[0], y: foot[1] };
  const rotPts = (pts: Array<[number, number]>): Array<[number, number]> => {
    const r = (rot * Math.PI) / 180;
    const c = Math.cos(r);
    const s = Math.sin(r);
    // local x = along toe, local y = up from the ankle
    return pts.map(([x, y]) => [o.x + x * c + y * s, o.y + x * s - y * c] as [number, number]);
  };
  const bodyC = dark ? BOOT_DK : BOOT;
  const soleC = dark ? BOOT_DK : GLOVE_SH;
  const toeC = dark ? GLOVE_SH : GLOVE;
  // thick yellowed rubber sole slab
  buf.poly(rotPts([[-5.8, -3.0], [10.2, -3.0], [10.2, -4.5], [-5.6, -4.5]]), soleC);
  // oxblood leather upper
  buf.poly(rotPts([
    [-5.8, 2.6], [-4.4, 4.2], [1.8, 4.2], [2.8, 2.6], [6.8, 2.6], [9.2, 1.4],
    [10.2, -0.8], [10.2, -3.0], [-5.6, -3.0], [-6.0, -0.6],
  ]), bodyC);
  // big rounded rubber toe cap in yellowed ochre
  buf.poly(rotPts([[6.2, 2.6], [9.2, 1.4], [10.2, -0.8], [10.2, -3.0], [6.2, -3.0], [7.0, 0.2]]), toeC);
  if (!dark) {
    const sep = rotPts([[6.5, 2.4], [6.3, -3.0]]);
    buf.line(sep[0]![0], sep[0]![1], sep[1]![0], sep[1]![1], 1.15, INK);
    const gl = rotPts([[8.1, 0.6], [8.8, -0.8]]);
    buf.line(gl[0]![0], gl[0]![1], gl[1]![0], gl[1]![1], 1.0, [255, 250, 228]);
    // leather sheen on the instep
    const sh = rotPts([[1.2, 3.0], [2.8, 2.9]]);
    buf.line(sh[0]![0], sh[0]![1], sh[1]![0], sh[1]![1], 1.0, BOOT_DK);
    // brass strap buckle across the instep
    const bk = rotPts([[3.6, 2.4], [3.0, -0.4]]);
    buf.line(bk[0]![0], bk[0]![1], bk[1]![0], bk[1]![1], 1.7, METAL_DK);
    const bkh = rotPts([[3.5, 1.9], [3.2, 0.4]]);
    buf.line(bkh[0]![0], bkh[0]![1], bkh[1]![0], bkh[1]![1], 0.7, METAL_HI);
    // sole tread notches
    for (const sx of [-2.6, 2.4, 6.6]) {
      buf.poly(rotPts([[sx, -3.0], [sx + 1.2, -3.0], [sx + 1.2, -3.8], [sx, -3.8]]), BOOT_DK);
    }
  }
  // dark-teal ragged cuff ring
  buf.poly(rotPts([[-6.0, 1.8], [2.4, 1.8], [2.4, 4.0], [-4.4, 4.0], [-5.8, 2.8]]), dark ? HOOD_DK : HOOD);
  if (!dark) {
    const ch = rotPts([[-4.6, 3.2], [-1.0, 3.2]]);
    buf.line(ch[0]![0], ch[0]![1], ch[1]![0], ch[1]![1], 1.0, HOOD_HI);
  }
}

function drawLeg(buf: PixBuf, hip: Pt, leg: { knee: Pt; foot: Pt }, rot: number, front: boolean): void {
  const pants = front ? BOOT : BOOT_DK;
  if (front) {
    seg(buf, hip, leg.knee, 4.9, pants, true);
    seg(buf, leg.knee, leg.foot, 4.3, pants, true);
  } else {
    seg(buf, hip, leg.knee, 4.7, pants);
    seg(buf, leg.knee, leg.foot, 4.1, pants);
  }
  // little knee pad (dark teal with patina highlight)
  if (front) {
    ball(buf, leg.knee.x, leg.knee.y, 2.15, HOOD_DK, true);
    buf.disc(leg.knee.x + 0.5, leg.knee.y - 0.5, 1.2, HOOD);
    buf.set(Math.round(leg.knee.x + 0.9), Math.round(leg.knee.y - 0.9), HOOD_HI);
  } else {
    buf.disc(leg.knee.x, leg.knee.y, 2.0, HOOD_DK);
  }
  drawBoot(buf, [leg.foot.x, leg.foot.y], rot, !front);
}

// ── ragged dark-teal acolyte coat ───────────────────────────────────────────
function drawTorso(buf: PixBuf, j: Joints): void {
  const { hip, fw, up } = j;
  const L = (a: number, b: number): Pt => local(hip, fw, up, a, b);

  // ragged coat skirt flaring over the tiny legs (ink underlay, torn tips)
  {
    const skirt: Array<[number, number]> = [
      [-5.4, 2.8], [5.6, 2.8], [6.8, -1.4], [5.4, -4.2], [3.8, -1.6], [2.2, -4.6], [0.4, -1.8],
      [-1.4, -4.4], [-3.0, -1.4], [-4.6, -4.0], [-6.4, -1.2],
    ];
    const sc = L(0.4, 0.4);
    const pts = skirt.map(([a, b]) => L(a, b));
    const inked = pts.map((p): [number, number] => {
      const dx = p.x - sc.x; const dy = p.y - sc.y; const l = Math.hypot(dx, dy) || 1;
      return [p.x + (dx / l) * 1.35, p.y + (dy / l) * 1.35];
    });
    buf.poly(inked, INK);
    buf.poly(pts.map((p): [number, number] => [p.x, p.y]), HOOD);
    // torn strip folds + worn lit edge
    const f = (a0: number, b0: number, a1: number, b1: number, w: number, c: RGB): void => {
      const p0 = L(a0, b0); const p1 = L(a1, b1);
      buf.line(p0.x, p0.y, p1.x, p1.y, w, c);
    };
    f(-3.2, 2.2, -3.0, -2.6, 1.4, HOOD_DK);
    f(0.2, 2.2, 0.4, -3.4, 1.5, HOOD_DK);
    f(3.2, 2.2, 3.9, -1.4, 1.3, HOOD_DK);
    f(-5.2, 2.0, -5.6, -2.2, 1.2, HOOD_HI);
    f(5.0, 2.0, 5.8, -0.6, 1.3, HOOD_HI);
    f(-4.6, -1.4, -2.8, 1.8, 1.0, HOOD_DK);
    // pale stitched hem line
    f(-4.6, 1.9, 4.8, 1.9, 0.9, BAND);
  }

  // hunched barrel coat
  const h0 = L(0, 1.0);
  const n0 = L(0, TORSO_LEN - 0.4);
  buf.line(h0.x, h0.y, n0.x, n0.y, 11.6, INK);
  buf.line(h0.x, h0.y, n0.x, n0.y, 9.6, HOOD);
  const belly = L(2.4, 4.0);
  buf.disc(belly.x, belly.y, 5.6, INK);
  buf.disc(belly.x, belly.y, 4.6, HOOD);
  // back shade strip + fold
  const sb0 = L(-3.7, 2.2);
  const sb1 = L(-3.4, TORSO_LEN - 2.2);
  buf.line(sb0.x, sb0.y, sb1.x, sb1.y, 2.2, HOOD_DK);
  const sf0 = L(-2.4, 4.4); const sf1 = L(-2.2, TORSO_LEN - 3.6);
  buf.line(sf0.x, sf0.y, sf1.x, sf1.y, 1.0, DEEP);
  // lit chest panel
  const ch0 = L(2.6, 8.4);
  const ch1 = L(4.4, 4.6);
  buf.line(ch0.x, ch0.y, ch1.x, ch1.y, 1.6, HOOD_HI);
  // stitched patch on the hem
  {
    const p = L(1.2, 3.4);
    buf.rect(Math.round(p.x - 1.4), Math.round(p.y - 1.4), 3, 3, HOOD_DK);
    const s0 = L(1.2, 4.4); const s1 = L(1.2, 2.2);
    buf.line(s0.x, s0.y, s1.x, s1.y, 0.8, BAND);
  }
  // dark leather tank harness strap + brass buckle
  const st0 = L(-3.8, TORSO_LEN - 1.6);
  const st1 = L(4.4, 2.4);
  buf.line(st0.x, st0.y, st1.x, st1.y, 2.7, INK);
  buf.line(st0.x, st0.y, st1.x, st1.y, 2.0, DEEP);
  const bk = L(0.8, 6.2);
  buf.rect(Math.round(bk.x - 1.5), Math.round(bk.y - 1.5), 3, 3, METAL);
  buf.set(Math.round(bk.x), Math.round(bk.y), METAL_DK);
  buf.set(Math.round(bk.x - 1), Math.round(bk.y - 1), METAL_HI);
  // brass coat buttons
  for (const [a, b] of [[3.2, 8.6], [3.8, 6.6]] as Array<[number, number]>) {
    const q = L(a, b);
    buf.disc(q.x, q.y, 1.05, METAL_DK);
    buf.disc(q.x - 0.15, q.y - 0.15, 0.65, METAL_HI);
  }
  // rope belt + hanging censer charm (tiny brass thurible)
  const bl0 = L(-4.4, 2.0);
  const bl1 = L(5.0, 2.0);
  buf.line(bl0.x, bl0.y, bl1.x, bl1.y, 2.0, DEEP);
  buf.line(bl0.x, bl0.y - 0.5, bl1.x, bl1.y - 0.5, 0.8, METAL_DK);
  {
    const top = L(3.4, 1.8); const mid = L(3.8, 0.4); const bot = L(4.0, -1.6);
    buf.line(top.x, top.y, mid.x, mid.y, 1.3, METAL_DK);
    buf.line(mid.x, mid.y, bot.x, bot.y, 1.2, METAL_DK);
    buf.disc(bot.x, bot.y, 2.2, INK);
    buf.disc(bot.x, bot.y, 1.5, METAL);
    buf.set(Math.round(bot.x - 0.4), Math.round(bot.y - 0.4), METAL_HI);
    buf.set(Math.round(bot.x + 0.4), Math.round(bot.y + 0.3), METAL_DK);
  }
  // collar
  const c0 = L(-3.4, TORSO_LEN - 0.8);
  const c1 = L(3.0, TORSO_LEN - 0.8);
  buf.line(c0.x, c0.y, c1.x, c1.y, 2.0, HOOD_DK);
}

// ── plague-mask head + ragged hood ──────────────────────────────────────────
function drawHead(buf: PixBuf, j: Joints, eyeGlow: number): void {
  const a = j.hfw;
  const b = j.hup;
  const L = (u: number, v: number): [number, number] => [
    j.head.x + a.x * u + b.x * v,
    j.head.y + a.y * u + b.y * v,
  ];
  const P = (pts: Array<[number, number]>, c: RGB): void => {
    buf.poly(pts.map(([u, v]) => L(u, v)), c);
  };
  const ellipsePts = (cu: number, cv: number, ru: number, rv: number, n = 20): Array<[number, number]> => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU;
      pts.push([cu + Math.cos(ang) * ru, cv + Math.sin(ang) * rv] as [number, number]);
    }
    return pts;
  };

  // When the head is tipped flat (lying / settled), tuck the cowl behind the mask so it does not
  // sink through the floor; upright poses keep the full tail + back flap for silhouette.
  const flat = j.hfw.x < 0.42;
  // hood behind the mask: ink underlay so the ivory mask/hood pop off the tank and coat
  if (flat) {
    P(ellipsePts(-0.8, 0.4, 8.2, 10.6, 24), INK);
  } else {
    P(ellipsePts(-4.2, 0.6, 10.6, 11.6, 26), INK);
    P([[-6.0, 7.6], [-17.6, 10.4], [-13.0, 2.0], [-7.0, 1.0]], INK);
    P([[-7.4, -1.6], [-13.8, -7.2], [-7.4, -8.8], [-4.2, -5.6]], INK);
  }
  // dark-teal cowl, pointed tail, back flap
  if (flat) {
    P(ellipsePts(-0.8, 0.4, 7.0, 9.4, 22), HOOD);
    P([[-4.4, -6.6], [-2.2, -8.4], [1.6, -8.2], [-0.4, -5.4]], HOOD_DK);
  } else {
    P(ellipsePts(-4.2, 0.6, 9.2, 10.2, 24), HOOD);
    // hood shade lower-back
    P([[-12.6, -1.0], [-11.4, -6.6], [-6.4, -9.6], [-8.2, -5.0], [-9.6, -0.6]], HOOD_DK);
    // ragged pointed hood tail sweeping up-back
    P([[-7.0, 6.4], [-16.4, 9.6], [-13.0, 6.0], [-11.8, 3.2], [-7.6, 2.2]], HOOD_DK);
    P([[-7.6, 6.0], [-14.6, 8.5], [-11.2, 4.6], [-7.8, 3.4]], HOOD);
    // hood highlight rim
    const h0 = L(-7.8, 7.0);
    const h1 = L(-2.2, 9.6);
    buf.line(h0[0], h0[1], h1[0], h1[1], 1.4, HOOD_HI);
    const h2 = L(-13.4, 7.4);
    const h3 = L(-9.2, 5.2);
    buf.line(h2[0], h2[1], h3[0], h3[1], 1.0, HOOD_HI);
    // lower hood flap at the back
    P([[-8.0, -2.0], [-12.4, -6.4], [-7.6, -7.6], [-4.8, -5.2]], HOOD_DK);
    P([[-9.4, -4.4], [-11.4, -6.0], [-8.4, -6.6]], HOOD);
  }

  // leather strap around the back of the mask + brass clip (hidden when the head lies flat)
  if (!flat) {
    const s0 = L(-7.6, 2.6);
    const s1 = L(-12.2, 1.5);
    buf.line(s0[0], s0[1], s1[0], s1[1], 2.4, DEEP);
    const c = L(-10.2, 2.1);
    buf.disc(c[0], c[1], 1.6, METAL_DK);
    buf.disc(c[0], c[1], 0.95, METAL);
    buf.set(Math.round(c[0] - 0.4), Math.round(c[1] - 0.4), METAL_HI);
  }

  // huge pale ivory plague mask with a long drooping beak/snout (ink underlay first)
  const maskPts: Array<[number, number]> = [
    [0.4, 11.8], [5.2, 11.0], [8.8, 7.2], [10.4, 2.4], [11.2, -2.2], [12.6, -6.6],
    [11.6, -9.8], [8.8, -11.6], [5.0, -11.8], [1.6, -10.4], [-2.6, -9.4], [-6.0, -6.6],
    [-8.0, -2.0], [-8.8, 3.2], [-7.2, 8.2], [-3.8, 11.4],
  ];
  {
    let cu = 0;
    let cv = 0;
    for (const [u, v] of maskPts) { cu += u; cv += v; }
    cu /= maskPts.length;
    cv /= maskPts.length;
    const inkPts = maskPts.map(([u, v]): [number, number] => {
      const du = u - cu;
      const dv = v - cv;
      const dl = Math.hypot(du, dv) || 1;
      return [u + (du / dl) * 1.4, v + (dv / dl) * 1.4];
    });
    P(inkPts, INK);
  }
  P(maskPts, MASK);

  // rim shade crescent along the back-lower contour
  P([
    [-8.5, 1.4], [-6.8, 2.0], [-5.4, -2.2], [-4.2, -6.4], [-0.6, -9.4], [3.8, -9.6], [4.6, -11.3],
    [1.2, -10.0], [-2.6, -9.4], [-6.0, -6.6], [-8.0, -2.0], [-8.8, 3.2],
  ], MASK_SH);
  // beak underside shade strip (gives the snout a hard lower plane)
  P([[4.6, -11.8], [8.8, -11.6], [11.6, -9.8], [12.2, -8.6], [10.4, -9.5], [7.6, -10.5], [4.4, -10.5]], MASK_SH);
  // top-front paper highlight ridge
  P([[1.0, 11.1], [5.0, 10.3], [8.2, 6.8], [7.2, 6.8], [4.4, 9.6], [0.8, 10.2]], MASK_HI);
  // brow ridge highlight
  P([[8.4, 5.8], [9.8, 2.2], [9.2, 2.2], [7.8, 5.6]], MASK_HI);

  // stitched parchment patch + hairline crack on the forehead
  P([[-4.8, 8.0], [-1.0, 8.9], [-0.4, 5.6], [-4.4, 4.7]], MASK_SH);
  {
    const s0 = L(-4.2, 7.4);
    const s1 = L(-3.4, 6.4);
    buf.line(s0[0], s0[1], s1[0], s1[1], 0.9, DEEP);
    const s2 = L(-1.6, 8.1);
    const s3 = L(-1.0, 6.9);
    buf.line(s2[0], s2[1], s3[0], s3[1], 0.9, DEEP);
    const cr0 = L(5.6, 9.8);
    const cr1 = L(6.2, 7.6);
    const cr2 = L(5.4, 6.0);
    buf.line(cr0[0], cr0[1], cr1[0], cr1[1], 1.0, MASK_SH);
    buf.line(cr1[0], cr1[1], cr2[0], cr2[1], 0.9, MASK_SH);
  }

  // two big dark eye sockets with shaded rims (rear smaller, front wide open)
  P(ellipsePts(-1.7, 3.3, 2.55, 3.15, 16), MASK_SH);
  P(ellipsePts(-1.7, 3.2, 1.95, 2.55, 16), INK);
  P(ellipsePts(4.7, 2.9, 3.45, 3.95, 18), MASK_SH);
  P(ellipsePts(4.7, 2.8, 2.75, 3.3, 18), INK);
  // dim highlights at the lower rim of the holes
  P([[-0.5, 1.4], [1.2, 1.0], [1.0, 1.7], [-0.5, 2.1]], DEEP);
  P([[2.1, 0.3], [3.3, -0.5], [3.1, 0.4], [2.3, 1.1]], DEEP);

  // faint violet glint deep in the sockets (always; flares during geyser / whip)
  {
    const eager = eyeGlow > 0.55;
    const er = eager ? 1.15 : 0.72;
    const g1 = L(4.4, 2.2);
    buf.disc(g1[0], g1[1], er + 0.35, eager ? PURPLE_DK : INK);
    buf.disc(g1[0], g1[1], er, eager ? PURPLE : PURPLE_DK);
    buf.set(Math.round(g1[0]), Math.round(g1[1]), eager ? PURPLE_HI : PURPLE);
    const g2 = L(-1.9, 2.8);
    buf.disc(g2[0], g2[1], eager ? 0.95 : 0.6, eager ? PURPLE : PURPLE_DK);
    if (eager) buf.set(Math.round(g2[0]), Math.round(g2[1]), PURPLE_HI);
  }

  // long breather grille slits down the tapered beak
  for (const [v, u0, u1] of [
    [-1.5, 4.7, 10.3], [-3.6, 5.2, 11.0], [-5.7, 5.8, 11.0], [-7.6, 6.6, 10.0],
  ] as Array<[number, number, number]>) {
    const g0 = L(u0, v);
    const g1 = L(u1, v - 0.55);
    buf.line(g0[0], g0[1], g1[0], g1[1], 1.15, INK);
    const r0 = L(u0 + 0.3, v - 0.98);
    const r1 = L(u1 - 0.4, v - 1.48);
    buf.line(r0[0], r0[1], r1[0], r1[1], 0.65, MASK_SH);
  }
  // nose bridge crease between the holes
  {
    const n0 = L(1.5, 4.7);
    const n1 = L(1.9, 1.1);
    buf.line(n0[0], n0[1], n1[0], n1[1], 1.0, MASK_SH);
    const n2 = L(1.2, 4.4);
    const n3 = L(1.5, 1.6);
    buf.line(n2[0], n2[1], n3[0], n3[1], 0.6, MASK_HI);
  }
  // brass rim rivets / beak staple
  for (const [u, v] of [[2.8, 10.2], [-6.8, 2.4], [1.6, -9.4], [-3.8, 8.8], [9.8, -0.4]] as Array<[number, number]>) {
    const r = L(u, v);
    buf.disc(r[0], r[1], 1.0, MASK_SH);
    buf.set(Math.round(r[0]), Math.round(r[1]), METAL_DK);
  }
}

// ── arms + oversized yellowed leather gloves ────────────────────────────────
function drawGlove(buf: PixBuf, hand: Pt, ux: number, uy: number, len: number, front: boolean): void {
  const glove = front ? GLOVE : GLOVE_SH;
  const gloveSh = front ? GLOVE_SH : METAL_DK;
  const nx = -uy / len;
  const ny = ux / len;
  if (front) {
    ball(buf, hand.x, hand.y, HAND_R, glove, true);
    // lit dome
    buf.disc(hand.x + 0.7, hand.y - 0.9, HAND_R - 1.6, glove);
    // knuckle folds
    const k0 = { x: hand.x + (ux / len) * 1.2 - nx * 2.2, y: hand.y + (uy / len) * 1.2 - ny * 2.2 };
    const k1 = { x: k0.x + nx * 4.2, y: k0.y + ny * 4.2 };
    buf.line(k0.x, k0.y, k1.x, k1.y, 1.1, gloveSh);
    const k2 = { x: hand.x + (ux / len) * 2.6 - nx * 1.8, y: hand.y + (uy / len) * 2.6 - ny * 1.8 };
    const k3 = { x: k2.x + nx * 3.2, y: k2.y + ny * 3.2 };
    buf.line(k2.x, k2.y, k3.x, k3.y, 1.1, gloveSh);
    // worn leather highlight
    const hi = { x: hand.x - (ux / len) * 1.0 - nx * 1.4, y: hand.y - (uy / len) * 1.0 - ny * 1.4 };
    buf.disc(hi.x, hi.y, 1.15, GLOVE_HI);
    // dark leather strap across the back of the hand + brass stud
    const st0 = { x: hand.x - (ux / len) * 0.4 + nx * 0.2, y: hand.y - (uy / len) * 0.4 + ny * 0.2 };
    const st1 = { x: st0.x + nx * 3.2, y: st0.y + ny * 3.2 };
    buf.line(st0.x, st0.y, st1.x, st1.y, 1.25, gloveSh);
    const stud = { x: st0.x + nx * 1.5, y: st0.y + ny * 1.5 };
    buf.set(Math.round(stud.x), Math.round(stud.y), METAL_HI);
    // thumb bump toward the body
    const th = { x: hand.x - (ux / len) * 1.4 + nx * 2.6, y: hand.y - (uy / len) * 1.4 + ny * 2.6 };
    buf.disc(th.x, th.y, 1.9, glove);
    buf.disc(th.x, th.y, 0.8, gloveSh);
  } else {
    buf.disc(hand.x, hand.y, HAND_R - 0.2, glove);
    buf.disc(hand.x + 0.8, hand.y + 0.9, 1.6, BOOT_DK);
    const k0 = { x: hand.x + (ux / len) * 1.0 - nx * 2.0, y: hand.y + (uy / len) * 1.0 - ny * 2.0 };
    const k1 = { x: k0.x + nx * 4.0, y: k0.y + ny * 4.0 };
    buf.line(k0.x, k0.y, k1.x, k1.y, 1.0, gloveSh);
  }
}

function drawArm(buf: PixBuf, shoulder: Pt, arm: { elbow: Pt; hand: Pt }, front: boolean): void {
  const sleeve = front ? HOOD : HOOD_DK;
  const sleeveSh = front ? HOOD_DK : DEEP;
  const glove = front ? GLOVE : GLOVE_SH;
  const gloveSh = front ? GLOVE_SH : METAL_DK;
  const uw = front ? 4.4 : 4.1;
  const fw = front ? 5.0 : 4.6;
  if (front) {
    seg(buf, shoulder, arm.elbow, uw, sleeve, true);
    seg(buf, arm.elbow, arm.hand, fw, sleeve, true);
  } else {
    seg(buf, shoulder, arm.elbow, uw, sleeve);
    seg(buf, arm.elbow, arm.hand, fw, sleeve);
  }
  const ux = arm.hand.x - arm.elbow.x;
  const uy = arm.hand.y - arm.elbow.y;
  const len = Math.hypot(ux, uy) || 1;
  const nx = -uy / len;
  const ny = ux / len;
  // sleeve shade stripe
  {
    const s0 = { x: arm.elbow.x + (ux / len) * 0.5 - nx * 1.5, y: arm.elbow.y + (uy / len) * 0.5 - ny * 1.5 };
    const s1 = { x: arm.elbow.x + (ux / len) * 3.6 - nx * 1.5, y: arm.elbow.y + (uy / len) * 3.6 - ny * 1.5 };
    buf.line(s0.x, s0.y, s1.x, s1.y, 1.2, sleeveSh);
  }
  // elbow fold highlight + stitched patch on the lead sleeve
  if (front) {
    const e0 = { x: arm.elbow.x - nx * 2.0, y: arm.elbow.y - ny * 2.0 };
    const e1 = { x: arm.elbow.x - nx * 3.6 + (ux / len) * 1.2, y: arm.elbow.y - ny * 3.6 + (uy / len) * 1.2 };
    buf.line(e0.x, e0.y, e1.x, e1.y, 1.1, HOOD_HI);
    const p0 = { x: arm.elbow.x - (ux / len) * 3.4, y: arm.elbow.y - (uy / len) * 3.4 };
    buf.rect(Math.round(p0.x - 1.4), Math.round(p0.y - 1.4), 3, 3, sleeveSh);
    buf.set(Math.round(p0.x), Math.round(p0.y - 1), BAND);
  }
  // flared yellowed leather gauntlet cuff just behind the glove
  const cuff = { x: arm.hand.x - (ux / len) * 4.3, y: arm.hand.y - (uy / len) * 4.3 };
  if (front) {
    ball(buf, cuff.x, cuff.y, 4.35, gloveSh, true);
    buf.disc(cuff.x, cuff.y, 3.4, glove);
    const c0 = { x: cuff.x + nx * 2.6, y: cuff.y + ny * 2.6 };
    const c1 = { x: cuff.x - nx * 2.6, y: cuff.y - ny * 2.6 };
    buf.line(c0.x, c0.y, c1.x, c1.y, 1.2, gloveSh);
    const c2 = { x: cuff.x + nx * 2.0 - (ux / len) * 1.0, y: cuff.y + ny * 2.0 - (uy / len) * 1.0 };
    const c3 = { x: cuff.x - nx * 2.0 - (ux / len) * 1.0, y: cuff.y - ny * 2.0 - (uy / len) * 1.0 };
    buf.line(c2.x, c2.y, c3.x, c3.y, 0.9, GLOVE_HI);
  } else {
    buf.disc(cuff.x, cuff.y, 4.0, gloveSh);
    buf.disc(cuff.x, cuff.y, 3.1, glove);
  }
  drawGlove(buf, arm.hand, ux, uy, len, front);
}

// ── dark ribbed hose loop from tank to mask ────────────────────────────────
function drawHose(buf: PixBuf, t: TankInfo, j: Joints, swing: number, glow: number): void {
  const A = tankPt(t, 10.6, -5.6);
  const B0 = j.head.x + j.hfw.x * -4.4 + j.hup.x * 9.2;
  const B1 = j.head.y + j.hfw.y * -4.4 + j.hup.y * 9.2;
  const s = swing;
  const C1: [number, number] = [
    clampN(A[0] - 9.4 - 2.6 * s, 9.0, 66),
    clampN(A[1] - 10.6 - 4.2 * s, 8.5, 72),
  ];
  const C2: [number, number] = [
    clampN(B0 - 12.4 + 3.4 * s, 9.0, 66),
    clampN(B1 - 11.2 - 3.6 * s, 8.5, 72),
  ];
  const pts: Array<[number, number]> = [];
  const N = 28;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const v = 1 - u;
    const x = v * v * v * A[0] + 3 * v * v * u * C1[0] + 3 * v * u * u * C2[0] + u * u * u * B0;
    const y = v * v * v * A[1] + 3 * v * v * u * C1[1] + 3 * v * u * u * C2[1] + u * u * u * B1;
    pts.push([x, y]);
  }
  // ink underlay then dark hose body
  for (let i = 0; i < N; i++) {
    buf.line(pts[i]![0], pts[i]![1], pts[i + 1]![0], pts[i + 1]![1], 5.2, INK);
  }
  for (let i = 0; i < N; i++) {
    buf.line(pts[i]![0], pts[i]![1], pts[i + 1]![0], pts[i + 1]![1], 3.1, DEEP);
  }
  // ribbed rings along the hose (brass-dark; glow violet when charged)
  const ribC = glow > 0.55 ? PURPLE : METAL_DK;
  for (let i = 2; i < N; i += 3) {
    const pt = pts[i]!;
    const nx = pts[i + 1]![0] - pts[i]![0];
    const ny = pts[i + 1]![1] - pts[i]![1];
    const l = Math.hypot(nx, ny) || 1;
    const ox = (-ny / l) * 1.05;
    const oy = (nx / l) * 1.05;
    buf.line(pt[0] - ox - nx * 0.2, pt[1] - oy - ny * 0.2, pt[0] + ox + nx * 0.25, pt[1] + oy + ny * 0.25, 1.15, ribC);
    buf.set(Math.round(pt[0] + nx * 0.3 + ox * 0.35), Math.round(pt[1] + ny * 0.3 + oy * 0.35), glow > 0.55 ? PURPLE_HI : BAND);
  }
  // hose collar where it plugs into the mask
  buf.disc(B0, B1, 3.0, INK);
  buf.disc(B0, B1, 1.95, glow > 0.55 ? PURPLE_DK : METAL_DK);
  buf.set(Math.round(B0 - 0.5), Math.round(B1 - 0.6), METAL_HI);
  // valve-side brass fitting on the tank
  buf.disc(A[0], A[1], 2.9, INK);
  buf.disc(A[0], A[1], 1.85, METAL);
  buf.set(Math.round(A[0] - 0.4), Math.round(A[1] - 0.6), METAL_HI);
}

// ── Hose Whip lash: releasable hose ending in a flared brass nozzle ─────────
function clampPt(x: number, y: number, lo = 5.5, hi = 74.0): [number, number] {
  return [Math.max(lo, Math.min(hi, x)), Math.max(lo, Math.min(hi, y))];
}

/** Tapered spike used for the nozzle crack star. */
function fxSpikeRay(buf: PixBuf, bx: number, by: number, tx: number, ty: number, w: number, c: RGB, grow: number): void {
  const dx = tx - bx;
  const dy = ty - by;
  const l = Math.hypot(dx, dy) || 1;
  const ux = dx / l;
  const uy = dy / l;
  const px = -uy;
  const py = ux;
  const tipX = tx + ux * grow * 0.35;
  const tipY = ty + uy * grow * 0.35;
  const wIn = w + 2.4;
  buf.poly([
    [bx + px * wIn * 0.5, by + py * wIn * 0.5],
    [bx - px * wIn * 0.5, by - py * wIn * 0.5],
    [tipX + ux * 1.2, tipY + uy * 1.2],
  ], INK);
  buf.poly([
    [bx + (px * w) * 0.5, by + (py * w) * 0.5],
    [bx - (px * w) * 0.5, by - (py * w) * 0.5],
    [tipX, tipY],
  ], c);
}

function drawHoseLash(buf: PixBuf, t: TankInfo, f: number, glow: number): void {
  const A = tankPt(t, -3.4, 7.9);
  const P0 = clampPt(A[0], A[1], 7.0, 72.0);
  let C1: [number, number];
  let C2: [number, number];
  let P3: [number, number];
  if (f === 0) {
    // reared back behind the tank: deep loop down, curling up to the nozzle high behind him
    C1 = [A[0] - 19.5, A[1] + 16.5];
    C2 = [9.5, 35.5];
    P3 = [16.5, 21.5];
  } else if (f === 1) {
    // lash: long low U-sweep from the tank, across the lane, snapping out past the mask
    C1 = [A[0] - 18.0, A[1] + 26.0];
    C2 = [66.0, 56.0];
    P3 = [72.4, 49.4];
  } else if (f === 2) {
    // taut forward line hugging low under the mask, nozzle sticking out past the silhouette
    C1 = [A[0] + 7.0, A[1] + 16.0];
    C2 = [59.0, 62.0];
    P3 = [68.6, 56.0];
  } else {
    // slack S-curve dropping toward the floor as he reels it back in
    C1 = [A[0] - 15.0, A[1] + 21.0];
    C2 = [52.0, 60.5];
    P3 = [57.5, 67.6];
  }
  C1 = clampPt(C1[0], C1[1], 7.5, 72.0);
  C2 = clampPt(C2[0], C2[1], 7.5, 72.0);
  P3 = clampPt(P3[0], P3[1], 7.5, 71.2);
  const N = 34;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const v = 1 - u;
    const x = v * v * v * P0[0] + 3 * v * v * u * C1[0] + 3 * v * u * u * C2[0] + u * u * u * P3[0];
    const y = v * v * v * P0[1] + 3 * v * v * u * C1[1] + 3 * v * u * u * C2[1] + u * u * u * P3[1];
    pts.push(clampPt(x, y, 5.5, 73.0));
  }
  // ink underlay + dark hose body + lit edge
  for (let i = 0; i < N; i++) buf.line(pts[i]![0], pts[i]![1], pts[i + 1]![0], pts[i + 1]![1], 6.2, INK);
  for (let i = 0; i < N; i++) buf.line(pts[i]![0], pts[i]![1], pts[i + 1]![0], pts[i + 1]![1], 4.0, DEEP);
  for (let i = 0; i < N; i++) {
    const dx = pts[i + 1]![0] - pts[i]![0];
    const dy = pts[i + 1]![1] - pts[i]![1];
    const l = Math.hypot(dx, dy) || 1;
    const ox = (-dy / l) * 1.0;
    const oy = (dx / l) * 1.0;
    buf.line(pts[i]![0] + ox, pts[i]![1] + oy, pts[i + 1]![0] + ox, pts[i + 1]![1] + oy, 0.9, glow > 0.6 ? PURPLE_DK : HOOD_HI);
  }
  // brass rib rings (violet-hot when charged)
  for (let i = 2; i < N; i += 2) {
    const pt = pts[i]!;
    const dx = pts[i + 1]![0] - pts[i]![0];
    const dy = pts[i + 1]![1] - pts[i]![1];
    const l = Math.hypot(dx, dy) || 1;
    const ox = (-dy / l) * 1.75;
    const oy = (dx / l) * 1.75;
    buf.line(pt[0] - ox, pt[1] - oy, pt[0] + ox, pt[1] + oy, 1.3, i % 4 === 0 ? METAL : (glow > 0.6 ? PURPLE : METAL_DK));
    buf.set(Math.round(pt[0] + ox * 0.55 - dx / l * 0.2), Math.round(pt[1] + oy * 0.55 - dy / l * 0.2), glow > 0.6 ? PURPLE_HI : METAL_HI);
  }
  // tank-side coupling
  buf.disc(P0[0], P0[1], 3.3, INK);
  buf.disc(P0[0], P0[1], 2.3, METAL_DK);
  buf.disc(P0[0], P0[1], 1.0, METAL);
  buf.set(Math.round(P0[0] - 0.5), Math.round(P0[1] - 0.6), METAL_HI);

  // flared brass nozzle at the tip, aligned with the hose tangent
  const tip = pts[N]!;
  const prev = pts[N - 3]!;
  let tx = tip[0] - prev[0];
  let ty = tip[1] - prev[1];
  const tl = Math.hypot(tx, ty) || 1;
  tx /= tl;
  ty /= tl;
  const px = -ty;
  const py = tx;
  const NP = (a2: number, b2: number): [number, number] => clampPt(tip[0] + tx * a2 + px * b2, tip[1] + ty * a2 + py * b2, 4.6, 73.4);
  const nBack = -7.6;
  const nMouth = 2.4;
  const cone: Array<[number, number]> = [
    NP(nBack, -1.9), NP(nBack + 2.2, -2.3), NP(-1.4, -3.6), NP(nMouth, -3.9),
    NP(nMouth, 3.9), NP(-1.4, 3.6), NP(nBack + 2.2, 2.3), NP(nBack, 1.9),
  ];
  {
    const cc = NP(-2.2, 0);
    const inked = cone.map(([q, w]): [number, number] => {
      const dx = q - cc[0];
      const dy = w - cc[1];
      const l = Math.hypot(dx, dy) || 1;
      return [q + (dx / l) * 1.3, w + (dy / l) * 1.3];
    });
    buf.poly(inked, INK);
  }
  buf.poly(cone, METAL);
  // shaded flank, lit flank, lip ring
  buf.poly([NP(nBack + 0.8, 1.2), NP(-1.2, 1.9), NP(nMouth - 0.4, 1.9), NP(nMouth - 0.4, 3.6), NP(-1.4, 3.4), NP(nBack + 2.0, 2.0)], METAL_DK);
  buf.poly([NP(nBack + 0.8, -1.3), NP(-1.6, -2.0), NP(-1.6, -3.2), NP(nBack + 1.8, -2.0)], METAL_HI);
  {
    const m0 = NP(nMouth - 0.65, -3.45);
    const m1 = NP(nMouth - 0.65, 3.45);
    buf.line(m0[0], m0[1], m1[0], m1[1], 1.6, METAL_DK);
    const m2 = NP(nMouth, -3.2);
    const m3 = NP(nMouth, 3.2);
    buf.line(m2[0], m2[1], m3[0], m3[1], 1.15, METAL_HI);
  }
  // glowing violet ember in the nozzle mouth
  {
    const em = NP(nMouth + 0.2, 0);
    buf.disc(em[0], em[1], 2.1, PURPLE_DK);
    buf.disc(em[0], em[1], 1.35, PURPLE);
    buf.disc(em[0] - 0.2, em[1] - 0.2, 0.7, glow > 0.6 ? PALE : PURPLE_HI);
  }

  // ---- per-frame whip FX ----
  const mouth = NP(nMouth + 0.5, 0);
  if (f === 0) {
    // coiled wind-up: violet droplets + swirl tick around the reared nozzle
    fxDisc(buf, clampN(mouth[0] - 6.8, 7, 68), clampN(mouth[1] - 3.2, 7, 68), 1.2, PURPLE);
    fxDisc(buf, clampN(mouth[0] - 2.6, 7, 68), clampN(mouth[1] - 8.2, 7, 68), 1.05, PURPLE_HI);
    fxLine(buf, clampN(mouth[0] + 7.0, 8, 68), clampN(mouth[1] - 5.5, 8, 68), clampN(mouth[0] + 10.5, 8, 70), clampN(mouth[1] - 9.5, 8, 68), 1.4, PURPLE_DK);
    fxLine(buf, 40.0, 33.0, 45.5, 26.0, 1.4, PURPLE);
  } else if (f === 1) {
    // lash streaks chasing the hose toward the nozzle
    fxLine(buf, 57.5, 62.0, 65.0, 55.4, 1.6, PURPLE_HI);
    fxLine(buf, 61.0, 66.2, 68.6, 58.2, 1.5, PURPLE);
    fxLine(buf, 62.5, 41.6, 68.5, 43.6, 1.5, PURPLE_HI);
    fxLine(buf, 66.0, 38.2, 70.8, 40.0, 1.4, PURPLE);
    fxDisc(buf, clampN(mouth[0] - 8.5, 8, 70), clampN(mouth[1] - 6.8, 8, 70), 1.2, PURPLE_HI);
  } else if (f === 2) {
    // crack! bright violet star burst at the nozzle mouth
    const sx = Math.min(mouth[0], 73.0);
    const sy = mouth[1];
    fxSpikeRay(buf, sx, sy - 0.2, Math.min(sx + 4.8, 73.7), Math.max(sy - 3.0, 8.0), 2.5, PURPLE_HI, 4.6);
    fxSpikeRay(buf, sx, sy + 0.2, Math.min(sx + 5.0, 73.9), sy + 0.8, 2.7, PALE, 4.8);
    fxSpikeRay(buf, sx - 0.2, sy + 0.6, Math.min(sx + 3.8, 73.6), Math.min(sy + 5.0, 72.0), 2.3, PURPLE, 4.4);
    fxSpikeRay(buf, sx - 0.4, sy - 0.8, Math.min(sx + 2.2, 72.4), Math.max(sy - 7.0, 8.0), 2.1, PURPLE_HI, 4.2);
    fxDisc(buf, clampN(sx - 6.5, 7, 68), clampN(sy - 6.8, 7, 68), 1.35, PURPLE);
    fxDisc(buf, clampN(sx - 7.2, 7, 68), clampN(sy + 4.2, 7, 68), 1.25, PURPLE_HI);
    fxDisc(buf, clampN(sx - 2.0, 7, 68), clampN(sy - 10.5, 7, 66), 1.15, PURPLE);
    // taut-hose vibration ticks
    fxLine(buf, 49.0, 50.8, 54.5, 51.4, 1.3, PURPLE_HI);
    fxLine(buf, 46.0, 66.6, 51.5, 65.2, 1.3, PURPLE);
  } else {
    // slack hose: fizzing violet wisps + droplets falling near the dropped nozzle
    fxDisc(buf, clampN(mouth[0] - 4.2, 7, 68), clampN(mouth[1] - 4.2, 7, 68), 1.5, PURPLE);
    fxDisc(buf, clampN(mouth[0] + 4.2, 7, 70), clampN(mouth[1] - 1.2, 7, 68), 1.15, PURPLE_HI);
    fxDisc(buf, clampN(mouth[0] + 1.4, 7, 70), clampN(mouth[1] + 5.2, 7, 72), 1.1, PURPLE_DK);
    fxDisc(buf, clampN(mouth[0] - 7.4, 7, 68), clampN(mouth[1] + 1.6, 7, 70), 1.0, PURPLE_HI);
  }
}

// ── FX: purple geyser / charge / bubbles / dust ──────────────────────────────
function fxLine(buf: PixBuf, x0: number, y0: number, x1: number, y1: number, w: number, c: RGB): void {
  buf.line(x0, y0, x1, y1, w + 2.2, INK);
  buf.line(x0, y0, x1, y1, w, c);
}

function fxDisc(buf: PixBuf, x: number, y: number, r: number, c: RGB): void {
  buf.disc(x, y, r + 1.0, INK);
  buf.disc(x, y, r, c);
}

function fxPoly(buf: PixBuf, pts: Array<[number, number]>, c: RGB): void {
  polyInk(buf, pts, c, 1.1);
}

/** Jagged purple geyser plume rising from the ground line. */
function drawGeyserPlume(buf: PixBuf, x: number, baseY: number, h: number, w: number, seed: number): void {
  const ph = seed * 1.7;
  const tw = Math.sin(ph) * w * 0.22;
  const pts: Array<[number, number]> = [
    [x - w * 0.62, baseY],
    [x + w * 0.62, baseY],
    [x + w * 0.4, baseY - h * 0.24],
    [x + w * 0.78 + tw * 0.4, baseY - h * 0.4],
    [x + w * 0.34, baseY - h * 0.58],
    [x + w * 0.58 + tw, baseY - h * 0.76],
    [x + w * 0.2 + tw, baseY - h * 0.9],
    [x + tw, baseY - h],
    [x - w * 0.26 + tw, baseY - h * 0.82],
    [x - w * 0.56 + tw * 0.4, baseY - h * 0.86],
    [x - w * 0.34, baseY - h * 0.62],
    [x - w * 0.72, baseY - h * 0.44],
    [x - w * 0.38, baseY - h * 0.22],
  ];
  fxPoly(buf, pts, PURPLE);
  // dark inner flank + bright core streak
  const flank: Array<[number, number]> = [
    [x - w * 0.3, baseY - h * 0.06],
    [x - w * 0.12, baseY - h * 0.38],
    [x - w * 0.26 + tw * 0.4, baseY - h * 0.62],
    [x - w * 0.06 + tw * 0.7, baseY - h * 0.56],
    [x + w * 0.02, baseY - h * 0.3],
    [x - w * 0.04, baseY - h * 0.08],
  ];
  buf.poly(flank, PURPLE_DK);
  const core: Array<[number, number]> = [
    [x + w * 0.1, baseY - h * 0.12],
    [x + w * 0.16 + tw * 0.3, baseY - h * 0.4],
    [x + w * 0.24 + tw * 0.7, baseY - h * 0.66],
    [x + w * 0.3 + tw * 0.7, baseY - h * 0.56],
    [x + w * 0.26 + tw * 0.2, baseY - h * 0.32],
    [x + w * 0.24, baseY - h * 0.12],
  ];
  buf.poly(core, PURPLE_HI);
}

function drawGeyserFx(buf: PixBuf, f: number, gx: number): void {
  if (f === 2) {
    // first burst: medium plume + side splash + droplets + ground ring
    drawGeyserPlume(buf, gx, 75.0, 23, 9.0, 2);
    drawGeyserPlume(buf, gx - 8.5, 74.8, 11, 5.2, 5);
    fxDisc(buf, gx - 9.5, 60.5, 1.8, PURPLE);
    fxDisc(buf, gx + 10.0, 56.5, 2.1, PURPLE);
    fxDisc(buf, gx + 6.0, 46.5, 1.6, PURPLE_HI);
    fxDisc(buf, gx - 2.5, 50.0, 1.5, PURPLE);
    fxLine(buf, gx - 17.0, 72.4, gx - 10.5, 72.4, 1.8, PURPLE_HI);
    fxLine(buf, gx - 21.0, 75.0, gx - 15.0, 75.0, 1.5, PURPLE_DK);
    fxDisc(buf, gx - 13.5, 68.8, 1.5, PURPLE);
  } else if (f === 3) {
    // full eruption: tall plume flanked by side jets, high droplets, wide ground ring
    drawGeyserPlume(buf, gx + 0.5, 75.0, 39, 10.6, 3);
    drawGeyserPlume(buf, gx - 8.5, 74.8, 16, 5.8, 6);
    drawGeyserPlume(buf, gx + 7.6, 74.8, 18, 5.4, 8);
    fxDisc(buf, gx - 7.5, 52.0, 2.0, PURPLE);
    fxDisc(buf, gx + 9.8, 50.5, 1.9, PURPLE);
    fxDisc(buf, gx + 6.5, 35.0, 1.8, PURPLE_HI);
    fxDisc(buf, gx - 1.5, 30.5, 1.7, PURPLE);
    fxDisc(buf, gx - 11.0, 57.5, 1.6, PURPLE_HI);
    fxDisc(buf, gx + 3.0, 42.5, 1.5, PURPLE_HI);
    fxLine(buf, gx - 19.5, 72.2, gx - 12.0, 72.2, 1.9, PURPLE_HI);
    fxLine(buf, gx - 23.0, 75.0, gx - 16.0, 75.0, 1.6, PURPLE);
    fxDisc(buf, gx - 15.5, 68.4, 1.6, PURPLE);
  } else if (f === 4) {
    // dissipating wisps
    fxDisc(buf, gx - 1.5, 62.0, 2.2, PURPLE);
    fxDisc(buf, gx + 4.0, 53.5, 1.8, PURPLE_HI);
    fxDisc(buf, gx + 9.5, 64.0, 1.6, PURPLE);
    fxDisc(buf, gx - 6.5, 68.0, 1.4, PURPLE_HI);
    fxLine(buf, gx - 13.5, 73.2, gx - 9.0, 73.2, 1.4, PURPLE_HI);
  }
}

/** Purple vent flames / bubbles rising off the tank valve when charged. */
function drawTankChargeFx(buf: PixBuf, t: TankInfo, glow: number, f: number): void {
  if (glow <= 0.2) return;
  const v = tankPt(t, 20.4, 0);
  const k = glow;
  if (glow > 0.75) {
    // purple flame tongues licking off the valve wheel
    const top = clampN(v[1], 12, 70);
    fxPoly(buf, [[v[0] - 4.8, v[1] - 1.5], [v[0] - 6.4 - k, top - 8.5 * k], [v[0] - 1.6, v[1] - 4.2], [v[0] + 0.4, top - 11.0 * k], [v[0] + 3.0, v[1] - 4.0], [v[0] + 6.6 + k, top - 7.4 * k], [v[0] + 4.8, v[1] - 1.0]], PURPLE);
    buf.poly([[v[0] - 2.0, v[1] - 2.2], [v[0] + 0.2, top - 7.6 * k], [v[0] + 2.2, v[1] - 2.2]], PURPLE_HI);
    fxDisc(buf, v[0] - 9.0, top - 7.0, 1.6, PURPLE);
    fxDisc(buf, v[0] + 8.6, clampN(top - 10.0, 8, 70), 1.5, PURPLE_HI);
  } else {
    // small charging bubbles around the valve and fluid window
    for (let i = 0; i < 3; i++) {
      const p = tankPt(t, 21.8 + i * 3.2 + (f % 2) * 1.2, (i === 1 ? 3.8 : -3.2) - i * 0.8);
      fxDisc(buf, clampN(p[0], 6, 75), clampN(p[1], 7, 71), 1.15 + 0.25 * i, i === 1 ? PURPLE_HI : PURPLE);
    }
    const w0 = tankPt(t, -8.6, 4.6);
    fxDisc(buf, w0[0], w0[1], 1.2, PURPLE_HI);
  }
}

function drawDust(buf: PixBuf, list: Array<[number, number, number]>): void {
  for (const [x, y, r] of list) buf.disc(x, y, r + 1.0, INK);
  for (const [x, y, r] of list) {
    buf.disc(x, y, r, BAND);
    buf.disc(x - 0.4, y + 0.3, r * 0.42, MASK_SH);
  }
}

function drawVentPuff(buf: PixBuf, t: TankInfo, f: number): void {
  // idle / walk steam puff drifting off the valve
  const base = tankPt(t, 22.6, 2.6 + (f % 2) * 1.6);
  fxDisc(buf, clampN(base[0], 6, 73), clampN(base[1] - 1.2, 6, 72), 1.6, BAND);
  if (base[1] - 4.0 > 7 && base[0] + 2.4 < 76) buf.disc(base[0] + 2.0, base[1] - 3.6, 1.0, PALE);
}

// ── frame renderer ───────────────────────────────────────────────────────────
function drawFrame(anim: PixelAnim, f: number, rim: boolean): PixBuf {
  const buf = new PixBuf(PIXEL_W, PIXEL_H);
  const p = poseFor(anim, f);
  const j = solveJoints(p);
  const t = tankInfoFor(p, j);

  // backpack censer tank (always behind the body)
  drawTank(buf, t, p.glow);

  // back arm (shaded)
  drawArm(buf, j.shB, j.armB, false);
  // back leg
  drawLeg(buf, j.hipB, j.legB, p.rotB, false);
  // ragged coat torso
  drawTorso(buf, j);
  // front leg (ink underlay)
  drawLeg(buf, j.hipF, j.legF, p.rotF, true);
  // plague mask + hood head
  drawHead(buf, j, p.glow);
  // lead arm + huge glove
  drawArm(buf, j.shF, j.armF, true);
  // dark ribbed hose loop from tank to mask, over everything
  drawHose(buf, t, j, p.hose, p.glow);

  // Hose Whip: the releasable lash hose + nozzle, with the lead glove re-drawn gripping it
  if (anim === 'whip') {
    drawHoseLash(buf, t, f, p.glow);
    const ux = j.armF.hand.x - j.armF.elbow.x;
    const uy = j.armF.hand.y - j.armF.elbow.y;
    const len = Math.hypot(ux, uy) || 1;
    drawGlove(buf, j.armF.hand, ux, uy, len, true);
  }

  // charged throw: a glob of glowing goo sits in the lead glove on the wind-down
  if (anim === 'throw' && f === 0) {
    const g = j.armF.hand;
    fxDisc(buf, g.x + 2.2, g.y + 3.2, 2.3, TANK_HI);
    buf.disc(g.x + 2.8, g.y + 2.6, 0.8, PALE);
  }

  // ---- FX passes ----
  if (anim === 'idle' && (f === 1 || f === 3)) drawVentPuff(buf, t, f);
  if (anim === 'walk' && f % 3 === 1) drawVentPuff(buf, t, f);
  if (anim === 'land') {
    drawDust(buf, [[27.5, 73.6, 2.1], [57.0, 74.0, 1.8]]);
  }
  if (anim === 'throw') {
    if (f === 1) {
      // lob release ticks
      fxLine(buf, 66.5, 43.0, 70.5, 39.5, 1.5, PALE);
      fxLine(buf, 68.0, 47.5, 73.0, 46.5, 1.5, TANK_HI);
    }
    if (f === 2) {
      // recoil puff at the valve + rebound wobble ticks
      const v = tankPt(t, 21.8, 0.5);
      fxDisc(buf, clampN(v[0], 6, 72), clampN(v[1] - 2.0, 6, 70), 1.5, BAND);
      fxLine(buf, 9.5, 47.5, 15.0, 45.0, 1.5, TANK_HI);
      fxLine(buf, 11.0, 54.0, 16.0, 52.5, 1.4, PALE);
    }
  }
  if (anim === 'geyser') {
    if (p.glow > 0.2) drawTankChargeFx(buf, t, p.glow, f);
    if (f === 2 || f === 3 || f === 4) drawGeyserFx(buf, f, 63.0);
    if (f === 2 || f === 3) {
      // impact burst where the gloves hammer the ground
      const ix = 50.0;
      const iy = 73.6;
      fxPoly(buf, [[ix - 6.5, iy], [ix - 8.5, iy - 5.0], [ix - 3.6, iy - 2.0], [ix - 3.2, iy - 8.2], [ix + 0.6, iy - 3.0], [ix + 4.6, iy - 7.0], [ix + 4.0, iy - 1.8], [ix + 8.2, iy - 3.4], [ix + 6.4, iy]], PURPLE_DK);
      buf.poly([[ix - 3.4, iy], [ix - 4.4, iy - 4.0], [ix - 1.6, iy - 1.6], [ix - 0.4, iy - 5.2], [ix + 1.8, iy - 1.6], [ix + 4.2, iy - 3.2], [ix + 3.8, iy]], PURPLE);
      fxDisc(buf, 43.0, 66.0, 1.5, PURPLE_HI);
      fxDisc(buf, 60.0, 68.5, 1.3, PURPLE);
    }
    if (f === 4) {
      drawDust(buf, [[49.0, 73.8, 1.8], [57.5, 74.0, 1.6]]);
    }
  }

  buf.outline(rim ? RIM : INK);
  return buf;
}

const ANIMS: PixelAnim[] = [
  'idle', 'walk', 'run', 'jump', 'fall', 'land', 'hurt', 'launched', 'down', 'getup', 'death',
  'throw', 'geyser', 'whip',
];

export const spitterArt: CharacterArtModule = {
  variants: ['spitter'],
  anims: ANIMS,
  heights: { spitter: 92 },
  draw(variant: SpriteVariant, anim: PixelAnim, frame: number, rim: boolean): PixBuf {
    void variant;
    const a = ANIMS.includes(anim) ? anim : 'idle';
    return drawFrame(a, frame, rim);
  },
};
