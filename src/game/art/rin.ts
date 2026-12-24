/**
 * Rin — "The Inkbound Exile" (Street / Flow / Ink palette variants).
 *
 * A lean wandering exorcist-monk (~4 heads tall, ~70 logical px standing in the 80×80 cell):
 *   - right-facing, ground anchor x=40, planted sole bottoms land on y≈76 (outline row 77)
 *   - tattered charcoal hooded mantle + long ragged cloak (swept back for motion)
 *   - bandage-wrapped off-hand/arms, wrapped shins, worn leather boots with iron toe caps
 *   - oxblood sash with a trailing ragged end, iron/brass buckles and chest strap
 *   - ONE oversized cursed ink-gauntlet on the lead (near / right) fist: dark iron plates,
 *     brass cuff/knuckle guard and the only saturated colours in the frame — a neon "ink" glow
 *     (white-hot core, bright mid, edge + halo pixels) that flickers from dead embers to blazing.
 *
 * Hard pixels only: PixBuf primitives + rotated pixel-sampled shapes, a baked top/back rim-light
 * pass on cloth, one 1 px ink outline pass. Every frame is authored as an explicit pose.
 */
import { PixBuf, twoBoneIK, type RGB } from './kit';
import type { CharacterArtModule, PixelAnim, SpriteVariant } from './types';

// ---------------------------------------------------------------------------
// constants / math
// ---------------------------------------------------------------------------
const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
/** Warm tinted ink outline (dark-fantasy, replaces the old navy ink). */
const INK: RGB = [10, 9, 14];
/** Pale-blue outline alternate used for `down` / `getup` invulnerability frames. */
const RIM: RGB = [156, 230, 255];

// rig constants (logical px)
const SPINE = 18.8;
const HEAD_PULL = 8.3;
const THIGH = 12.4;
const SHIN = 12.8;
const G_UP = 8.6;      // gauntlet arm
const G_FORE = 8.8;
const O_UP = 8.4;      // bare/wrapped off arm
const O_FORE = 8.2;

type RinVariant = 'rin' | 'rin_flow' | 'rin_ink';

interface Pt { x: number; y: number }
const P = (x: number, y: number): Pt => ({ x, y });
function rot(x: number, y: number, deg: number): Pt {
  const a = deg * RAD; const c = Math.cos(a); const s = Math.sin(a);
  return { x: x * c - y * s, y: x * s + y * c };
}
function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }
function shadeRgb(c: RGB, t: number, toward: RGB = INK): RGB {
  return [
    Math.round(c[0] + (toward[0] - c[0]) * t),
    Math.round(c[1] + (toward[1] - c[1]) * t),
    Math.round(c[2] + (toward[2] - c[2]) * t),
  ];
}

// ---------------------------------------------------------------------------
// palettes — dark-fantasy, muted cloth + ONE saturated glow per style variant
// ---------------------------------------------------------------------------
interface Pal {
  ink: RGB; rim: RGB;
  cloak: RGB; cloakShade: RGB; cloakHi: RGB;            // hood + mantle + cloak
  tunic: RGB; tunicShade: RGB; tunicHi: RGB;            // under-tunic
  pants: RGB; pantsShade: RGB; pantsHi: RGB;            // trousers
  sash: RGB; sashShade: RGB; sashHi: RGB;               // oxblood waist sash
  leather: RGB; leatherShade: RGB; leatherHi: RGB; sole: RGB;
  brass: RGB; brassShade: RGB; brassHi: RGB;
  wrap: RGB; wrapShade: RGB; wrapHi: RGB;               // bone bandages
  skin: RGB; skinShade: RGB; skinHi: RGB;
  faceInk: RGB; eyePale: RGB; iris: RGB; glint: RGB; brow: RGB;
  iron: RGB; ironShade: RGB; ironHi: RGB;               // boot caps, buckles
  gMetal: RGB; gMetalShade: RGB; gMetalHi: RGB;         // gauntlet plates
  gCore: RGB; gMid: RGB; gEdge: RGB; gHalo: RGB; gDim: RGB; // neon-ink glow ramp
  dust: RGB; dustShade: RGB; dustHi: RGB;
  item: RGB; itemHi: RGB;
}

/** `rin` (Street): charcoal + oxblood sash, aged leather, cyan-teal gauntlet glow. */
const STREET: Pal = {
  ink: INK, rim: RIM,
  cloak: [68, 70, 82], cloakShade: [44, 46, 58], cloakHi: [106, 108, 126],
  tunic: [58, 60, 74], tunicShade: [38, 39, 52], tunicHi: [86, 88, 104],
  pants: [56, 57, 70], pantsShade: [38, 39, 52], pantsHi: [84, 86, 102],
  sash: [124, 38, 46], sashShade: [84, 24, 32], sashHi: [166, 64, 66],
  leather: [100, 72, 54], leatherShade: [66, 46, 38], leatherHi: [136, 100, 72], sole: [58, 48, 44],
  brass: [186, 148, 86], brassShade: [122, 92, 52], brassHi: [232, 200, 130],
  wrap: [184, 173, 151], wrapShade: [130, 121, 104], wrapHi: [214, 205, 184],
  skin: [214, 176, 146], skinShade: [162, 126, 104], skinHi: [238, 206, 176],
  faceInk: [22, 21, 30], eyePale: [214, 222, 224], iris: [128, 198, 218], glint: [255, 255, 255], brow: [24, 20, 26],
  iron: [118, 120, 136], ironShade: [74, 76, 92], ironHi: [164, 168, 182],
  gMetal: [60, 56, 78], gMetalShade: [36, 34, 50], gMetalHi: [98, 100, 130],
  gCore: [240, 255, 254], gMid: [150, 246, 240], gEdge: [63, 224, 208], gHalo: [156, 230, 255], gDim: [36, 116, 128],
  dust: [96, 90, 98], dustShade: [58, 54, 64], dustHi: [140, 134, 140],
  item: [232, 214, 150], itemHi: [255, 246, 214],
};

/** `rin_flow` (Flow): slate-teal / blue-grey cloth, bone-ivory wraps, pale ghost-green/mint glow. */
const FLOW: Pal = {
  ink: INK, rim: RIM,
  cloak: [66, 92, 104], cloakShade: [42, 60, 72], cloakHi: [100, 132, 144],
  tunic: [58, 80, 94], tunicShade: [36, 50, 62], tunicHi: [84, 110, 124],
  pants: [48, 66, 82], pantsShade: [32, 46, 60], pantsHi: [76, 98, 114],
  sash: [44, 92, 104], sashShade: [28, 60, 74], sashHi: [88, 148, 152],
  leather: [92, 86, 80], leatherShade: [60, 56, 54], leatherHi: [128, 120, 108], sole: [52, 52, 54],
  brass: [158, 166, 148], brassShade: [102, 110, 96], brassHi: [210, 218, 198],
  wrap: [204, 202, 188], wrapShade: [146, 148, 140], wrapHi: [230, 230, 216],
  skin: [212, 184, 160], skinShade: [160, 134, 116], skinHi: [238, 212, 186],
  faceInk: [20, 23, 28], eyePale: [220, 228, 222], iris: [150, 236, 206], glint: [255, 255, 255], brow: [22, 22, 26],
  iron: [126, 134, 134], ironShade: [80, 88, 90], ironHi: [174, 184, 180],
  gMetal: [56, 66, 78], gMetalShade: [34, 44, 54], gMetalHi: [94, 110, 122],
  gCore: [244, 255, 246], gMid: [186, 252, 220], gEdge: [126, 238, 186], gHalo: [176, 255, 226], gDim: [44, 116, 98],
  dust: [96, 100, 104], dustShade: [58, 64, 68], dustHi: [142, 148, 150],
  item: [232, 224, 180], itemHi: [255, 250, 226],
};

/** `rin_ink` (Ink): black-violet cloth, gold/brass trim, deep blood-rose/magenta glow. */
const INK_PAL: Pal = {
  ink: INK, rim: RIM,
  cloak: [68, 56, 94], cloakShade: [42, 34, 62], cloakHi: [104, 86, 140],
  tunic: [56, 46, 80], tunicShade: [36, 30, 54], tunicHi: [82, 70, 112],
  pants: [54, 46, 78], pantsShade: [36, 30, 56], pantsHi: [80, 70, 112],
  sash: [128, 36, 64], sashShade: [86, 22, 44], sashHi: [176, 68, 92],
  leather: [96, 64, 68], leatherShade: [62, 40, 46], leatherHi: [134, 96, 92], sole: [50, 42, 46],
  brass: [210, 164, 88], brassShade: [142, 102, 50], brassHi: [250, 222, 142],
  wrap: [200, 188, 178], wrapShade: [142, 130, 126], wrapHi: [226, 216, 206],
  skin: [212, 178, 156], skinShade: [160, 128, 112], skinHi: [238, 208, 184],
  faceInk: [22, 18, 28], eyePale: [224, 218, 224], iris: [250, 150, 200], glint: [255, 255, 255], brow: [26, 20, 28],
  iron: [122, 112, 136], ironShade: [78, 70, 92], ironHi: [170, 160, 186],
  gMetal: [64, 50, 78], gMetalShade: [40, 30, 52], gMetalHi: [104, 84, 128],
  gCore: [255, 240, 248], gMid: [255, 150, 206], gEdge: [238, 76, 152], gHalo: [255, 128, 190], gDim: [114, 44, 86],
  dust: [98, 90, 100], dustShade: [60, 54, 66], dustHi: [144, 134, 146],
  item: [240, 206, 120], itemHi: [255, 240, 190],
};

function paletteFor(variant: SpriteVariant): Pal {
  if (variant === 'rin_flow') return FLOW;
  if (variant === 'rin_ink') return INK_PAL;
  return STREET;
}

// ---------------------------------------------------------------------------
// low-level pixel drawing helpers (hard pixels, pixel-centre sampled)
// ---------------------------------------------------------------------------
/** Rotated (or axis-aligned) filled ellipse. */
function ell(b: PixBuf, cx: number, cy: number, rx: number, ry: number, angDeg: number, color: RGB): void {
  const a = angDeg * RAD; const ca = Math.cos(a); const sa = Math.sin(a);
  const R = Math.max(rx, ry) + 1.2;
  for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) {
    for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
      const dx = x + 0.5 - cx; const dy = y + 0.5 - cy;
      const u = dx * ca + dy * sa; const v = -dx * sa + dy * ca;
      if ((u * u) / (rx * rx) + (v * v) / (ry * ry) <= 1.01) b.set(x, y, color);
    }
  }
}

/** Rotated rounded rectangle: hw along angle direction, hh across it. */
function rrect(b: PixBuf, cx: number, cy: number, hw: number, hh: number, radius: number, angDeg: number, color: RGB): void {
  const a = angDeg * RAD; const ca = Math.cos(a); const sa = Math.sin(a);
  const rr = Math.max(0, Math.min(radius, hw, hh));
  const R = Math.hypot(hw, hh) + 1.2;
  for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) {
    for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
      const dx = x + 0.5 - cx; const dy = y + 0.5 - cy;
      const u = Math.abs(dx * ca + dy * sa); const v = Math.abs(-dx * sa + dy * ca);
      if (u > hw || v > hh) continue;
      const du = Math.max(u - (hw - rr), 0); const dv = Math.max(v - (hh - rr), 0);
      if (du * du + dv * dv <= rr * rr + 0.01) b.set(x, y, color);
    }
  }
}

function stroke(b: PixBuf, pts: Array<[number, number]>, width: number, color: RGB): void {
  for (let i = 1; i < pts.length; i++) b.line(pts[i - 1]![0], pts[i - 1]![1], pts[i]![0], pts[i]![1], width, color);
}

/** Line parallel to a→c, pushed off by `off` px toward screen-down, for baked shade / highlight strips. */
function offsetLine(b: PixBuf, a: Pt, c: Pt, off: number, w: number, color: RGB): void {
  const dx = c.x - a.x; const dy = c.y - a.y; const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len; let ny = dx / len;
  if (ny < 0) { nx = -nx; ny = -ny; }
  b.line(a.x + nx * off, a.y + ny * off, c.x + nx * off, c.y + ny * off, w, color);
}

/** Tapered arc (thick middle, thinner ends), angles in degrees. */
function taperedArc(b: PixBuf, cx: number, cy: number, r: number, a0: number, span: number, wMax: number, color: RGB, n = 16): void {
  let prev: Pt | null = null; let prevW = 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = (a0 + span * t) * RAD;
    const p = P(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    const w = Math.max(0.9, wMax * Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.55));
    if (prev) b.line(prev.x, prev.y, p.x, p.y, (w + prevW) / 2, color);
    prev = p; prevW = w;
  }
}

/** Constant-width arc. */
function arc(b: PixBuf, cx: number, cy: number, r: number, a0: number, span: number, w: number, color: RGB, n = 14): void {
  let prev: Pt | null = null;
  for (let i = 0; i <= n; i++) {
    const a = (a0 + span * (i / n)) * RAD;
    const p = P(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    if (prev) b.line(prev.x, prev.y, p.x, p.y, w, color);
    prev = p;
  }
}

function taperLine(b: PixBuf, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, color: RGB, n = 5): void {
  let px = x0, py = y0;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const nx = lerp(x0, x1, t); const ny = lerp(y0, y1, t);
    b.line(px, py, nx, ny, lerp(w0, w1, (i - 0.5) / n), color);
    px = nx; py = ny;
  }
}

// ---------------------------------------------------------------------------
// pose model
// ---------------------------------------------------------------------------
type Foot = [x: number, y: number, ang?: number, bend?: 1 | -1];
type Hand = [x: number, y: number, bend?: 1 | -1];
/** [angDeg, len, sway, flare, phase, lift]; ang 90 = straight down, 180 = straight back; lift<0 kicks hem up. */
type CloakTuple = [ang?: number, len?: number, sway?: number, flare?: number, phase?: number, lift?: number];
/** [angDeg, len, amp, waves, phase, droop]. */
type SashTuple = [ang?: number, len?: number, amp?: number, waves?: number, phase?: number, droop?: number];
type Face = 'focused' | 'shout' | 'strain' | 'hurt' | 'shock' | 'ko';

type FxKind = 'impact' | 'slash' | 'trail' | 'burst' | 'shock' | 'wave' | 'parry' | 'spark' | 'ward' | 'block' | 'hit' | 'dust' | 'skid' | 'throw' | 'pick' | 'ember';
interface Fx { k: FxKind; x: number; y: number; r?: number; a?: number; s?: number }
function fx(k: FxKind, x: number, y: number, r?: number, a?: number, s?: number): Fx {
  return { k, x, y, r, a, s };
}
const EM = (x: number, y: number, r = 1.05): Fx => fx('ember', x, y, r);

interface Pose {
  hip: [number, number];
  lean: number;            // torso pitch: 0 = upright, + = leaning forward/right, - = leaning back/left
  spine?: number;          // hip → neck length
  headPull?: number;       // neck → head-centre distance
  tilt?: number;           // absolute head-feature rotation
  head?: [number, number]; // explicit head-centre override
  footF: Foot;             // near leg (ankle target, boot angle, knee bend)
  footB: Foot;             // far leg
  handF: Hand;             // near arm — the CURSED GAUNTLET
  handB: Hand;             // far arm — the wrapped off-hand
  nearBack?: boolean;      // draw gauntlet arm behind torso
  farFront?: boolean;      // draw off-hand arm in front of torso
  sashFront?: boolean;     // draw sash tail in front of tunic
  face?: Face;
  cloak?: CloakTuple;
  sash?: SashTuple;
  glow?: number;           // 0 = dead embers, <0.62 dim ward, <0.9 lit, >=0.9 blazing
  fx?: Fx[];
}

function mk(
  hip: [number, number], lean: number,
  footF: Foot, footB: Foot,
  handF: Hand, handB: Hand,
  extra: Partial<Pose> = {},
): Pose {
  return { hip, lean, footF, footB, handF, handB, ...extra };
}

// ---------------------------------------------------------------------------
// pose library — every frame is authored deliberately (90 poses)
// ---------------------------------------------------------------------------
const POSES: Partial<Record<PixelAnim, Pose[]>> = {};

// ---- idle (4): weight settled, gauntlet low at the ready, slow ink pulse ---
POSES.idle = [
  mk([40, 46.4], 0, [47.4, 70.9, 0], [33.4, 70.9, 0], [48.2, 42.6], [33.6, 42.4], {
    glow: 0.66, cloak: [101, 27, 1.4, 1, 0.0], sash: [104, 15, 1.3, 1.1, 0.0, 1.5], face: 'focused',
  }),
  mk([40, 46.0], -0.8, [47.4, 70.9, 0], [33.4, 70.9, 0], [48.5, 42.2], [33.4, 42.1], {
    tilt: -1.5, glow: 0.8, cloak: [102, 27.4, 1.6, 1, 0.9], sash: [105, 15.4, 1.4, 1.1, 0.95, 1.2], face: 'focused',
  }),
  mk([40, 46.3], 0.3, [47.4, 70.9, 0], [33.4, 70.9, 0], [48.1, 42.7], [33.7, 42.5], {
    tilt: 0.5, glow: 0.72, cloak: [100.5, 26.8, 1.3, 1, 1.8], sash: [103, 15.2, 1.2, 1.1, 1.9, 1.6], face: 'focused',
  }),
  mk([40, 46.7], 1, [47.4, 70.9, 0], [33.4, 70.9, 0], [47.9, 43.0], [33.9, 42.8], {
    tilt: 1.5, glow: 0.62, cloak: [101, 26.4, 1.3, 1, 2.7], sash: [104, 14.8, 1.2, 1.1, 2.85, 1.7], face: 'focused',
  }),
];

// ---- walk (6): unhurried, heavy gauntlet swings less than the free arm -----
POSES.walk = [
  mk([40, 46.9], 6, [50.6, 69.4, -12], [30.8, 68.6, 18], [42.2, 44.6], [43.6, 42.6], {
    farFront: true, tilt: 3, glow: 0.62, cloak: [110, 27, 2.0, 1.2, 0.0], sash: [118, 15, 1.8, 1.2, 0.0, 1.0], face: 'focused',
  }),
  mk([40.4, 47.6], 7, [48.6, 70.9, 0], [32.6, 67.8, 24], [43.6, 44.9], [41.2, 42.9], {
    farFront: true, tilt: 3.5, glow: 0.64, cloak: [112, 27.2, 2.2, 1.2, 1.05], sash: [120, 15.2, 1.7, 1.2, 1.05, 0.8], face: 'focused',
  }),
  mk([40.1, 45.7], 6, [42.4, 70.9, 0], [38.0, 65.6, 12], [45.4, 45.2], [37.8, 43.6], {
    tilt: 3, glow: 0.66, cloak: [108, 26.6, 1.8, 1.2, 2.1], sash: [114, 14.8, 1.5, 1.2, 2.1, 1.4], face: 'focused',
  }),
  mk([40, 46.9], 6, [31.2, 68.6, 18], [50.2, 69.4, -12], [48.4, 43.4], [33.0, 44.2], {
    tilt: 3, glow: 0.7, cloak: [109, 27, 2.0, 1.2, 3.14], sash: [116, 15, 1.8, 1.2, 3.14, 1.0], face: 'focused',
  }),
  mk([40.4, 47.6], 7, [34.2, 67.8, 22], [48.2, 70.9, 0], [46.8, 43.9], [34.6, 44.0], {
    tilt: 3.5, glow: 0.68, cloak: [111, 27.2, 2.2, 1.2, 4.19], sash: [118, 15.2, 1.7, 1.2, 4.19, 0.8], face: 'focused',
  }),
  mk([40.1, 45.7], 6, [37.6, 65.6, 12], [41.6, 70.9, 0], [47.6, 43.4], [35.8, 43.8], {
    tilt: 3, glow: 0.66, cloak: [108, 26.6, 1.8, 1.2, 5.24], sash: [114, 14.8, 1.5, 1.2, 5.24, 1.4], face: 'focused',
  }),
];

// ---- run (6): forward lean, long strides, flight frames, cloak + sash whip --
POSES.run = [
  mk([39.0, 47.0], 22, [50.6, 69.8, -10], [26.8, 62.6, 54, 1], [39.6, 41.6], [48.2, 37.0], {
    farFront: true, tilt: 10, glow: 0.66, cloak: [138, 29, 2.2, 1.3, 0.0], sash: [146, 16, 2.0, 1.3, 0.0, 0.5], face: 'focused',
  }),
  mk([39.6, 48.0], 23, [46.6, 70.9, 0], [32.8, 61.6, 38], [41.8, 42.6], [47.0, 38.6], {
    farFront: true, tilt: 10.5, glow: 0.68, cloak: [142, 29, 2.0, 1.3, 1.05], sash: [150, 16.2, 1.9, 1.3, 1.05, 0.5], face: 'focused',
  }),
  mk([39.0, 45.0], 21, [31.0, 61.0, 46], [46.0, 61.2, 10, 1], [46.0, 42.4], [39.8, 39.0], {
    tilt: 9.5, glow: 0.72, cloak: [140, 28.4, 2.4, 1.3, 2.1], sash: [148, 15.6, 2.1, 1.3, 2.1, 0.5], face: 'focused',
  }),
  mk([40.2, 47.0], 22, [28.6, 62.6, 54, 1], [51.6, 69.8, -10], [54.6, 40.4], [31.6, 42.6], {
    tilt: 10, glow: 0.8, cloak: [140, 29.4, 2.2, 1.3, 3.14], sash: [150, 16, 2.0, 1.3, 3.14, 0.5], face: 'focused',
    fx: [fx('trail', 45.6, 42.6, 7.0, 194)],
  }),
  mk([40.4, 48.0], 23, [33.4, 61.6, 38], [47.0, 70.9, 0], [52.4, 41.8], [34.6, 42.8], {
    tilt: 10.5, glow: 0.76, cloak: [143, 29, 2.0, 1.3, 4.19], sash: [152, 16.2, 1.9, 1.3, 4.19, 0.5], face: 'focused',
  }),
  mk([39.4, 45.0], 21, [46.4, 61.4, 10, 1], [31.4, 61.4, 48], [48.0, 43.0], [40.6, 39.4], {
    tilt: 9.5, glow: 0.72, cloak: [141, 28.4, 2.4, 1.3, 5.24], sash: [149, 15.6, 2.1, 1.3, 5.24, 0.5], face: 'focused',
  }),
];

// ---- jump / fall / land -----------------------------------------------------
POSES.jump = [
  mk([40, 41.2], 8, [48.6, 55.8, 30], [36.2, 57.6, 46, 1], [53.2, 24.8], [29.8, 32.0], {
    tilt: 4, glow: 0.78, cloak: [120, 26, 2.2, 1.3, 0.5], sash: [135, 14, 2.0, 1.3, 0.5, 0.5], face: 'focused',
  }),
];
POSES.fall = [
  mk([40, 42.2], -4, [48.4, 61.0, -18], [32.4, 62.2, 14], [51.0, 24.6], [27.0, 28.6], {
    tilt: -3, glow: 0.74, cloak: [126, 26, 2.6, 1.4, 0.8, -3.5], sash: [128, 15, 2.2, 1.3, 0.8, -3.0], face: 'focused',
  }),
];
POSES.land = [
  mk([40.2, 54.8], 16, [49.8, 70.9, 0], [31.0, 70.9, 0], [55.6, 60.2], [33.0, 51.8], {
    tilt: 10, glow: 0.75, cloak: [104, 26, 2.6, 1.3, 0.2], sash: [112, 14.5, 2.2, 1.3, 0.2, 1.0], face: 'strain',
    fx: [fx('dust', 28.2, 73.6, 4.4), fx('dust', 56.6, 73.8, 4.6)],
  }),
];

// ---- hurt / launched --------------------------------------------------------
POSES.hurt = [
  mk([38.6, 47.6], -18, [46.8, 70.9, 0], [29.6, 69.0, 6], [48.0, 36.2], [24.2, 41.6], {
    tilt: -14, glow: 0.45, cloak: [80, 25, 2.6, 1.4, 0.3], sash: [76, 14.5, 2.2, 1.3, 0.3, 0.5], face: 'hurt',
    fx: [fx('hit', 53.0, 31.4, 4.8, 14)],
  }),
];
POSES.launched = [
  mk([46.0, 44.0], -60, [62.4, 51.6, -24], [56.6, 58.6, 26, 1], [43.6, 24.2], [21.4, 45.2], {
    tilt: -34, glow: 0.4, cloak: [60, 24, 2.6, 1.4, 0.6], sash: [55, 14, 2.2, 1.3, 0.6], face: 'hurt',
    fx: [fx('trail', 27.6, 54.0, 10, 172)],
  }),
];

// ---- down (2): on his back, head left, off-hand splayed, gauntlet on chest --
POSES.down = [
  mk([50.0, 67.6], -88, [65.0, 68.4, -46], [67.6, 69.5, -26], [43.6, 61.6], [17.3, 72.2], {
    tilt: -90, glow: 0.24, cloak: [184, 17, 1.3, 1.2, 0.0], sash: [186, 13, 1.4, 1.2, 0.0, 0.4], face: 'strain',
  }),
  mk([50.0, 67.2], -87, [64.8, 68.0, -44], [67.4, 69.3, -26], [43.9, 61.0], [17.5, 71.8], {
    tilt: -88, glow: 0.32, cloak: [183, 17.6, 1.5, 1.2, 1.5], sash: [185, 13.4, 1.5, 1.2, 1.5, 0.4], face: 'strain',
  }),
];

// ---- getup (2): push off the knee → rise into guard -------------------------
POSES.getup = [
  mk([38.6, 56.4], 24, [49.2, 70.9, 0], [30.2, 68.8, 8, 1], [54.6, 58.2], [45.6, 55.4], {
    farFront: true, spine: 18.2, tilt: 14, glow: 0.42, cloak: [96, 25, 1.8, 1.2, 0.6, 4.0], sash: [100, 14.5, 1.5, 1.2, 0.6, 1.5], face: 'strain',
  }),
  mk([40.0, 49.2], 6, [48.0, 70.9, 0], [32.2, 70.9, 0], [51.0, 38.4], [43.2, 41.8], {
    farFront: true, tilt: 3, glow: 0.62, cloak: [100, 26.6, 1.8, 1.2, 1.8], sash: [104, 15, 1.5, 1.2, 1.8, 1.2], face: 'focused',
  }),
];

// ---- death (6): snap → airborne → inverted tumble → ground hit → bounce → heap
POSES.death = [
  mk([38.0, 47.8], -26, [46.6, 70.9, 0], [29.2, 68.6, 10], [47.6, 32.8], [22.4, 40.8], {
    tilt: -18, glow: 0.36, cloak: [70, 25, 2.8, 1.4, 0.2], sash: [72, 14, 2.4, 1.3, 0.2, 0.2], face: 'hurt',
    fx: [fx('hit', 51.6, 29.4, 5.0, 20)],
  }),
  mk([46.4, 40.6], -72, [61.6, 47.0, -30], [56.4, 54.0, 24, 1], [42.6, 21.0], [20.6, 43.6], {
    tilt: -48, glow: 0.26, cloak: [55, 23, 2.6, 1.4, 0.5], sash: [52, 14, 2.2, 1.3, 0.5], face: 'hurt',
    fx: [fx('trail', 33.0, 55.0, 10, 174)],
  }),
  mk([44.0, 36.2], -158, [35.0, 27.6, -128], [41.2, 23.4, -146, 1], [50.6, 54.6], [24.6, 51.2], {
    spine: 18.0, tilt: -152, glow: 0.2, cloak: [228, 21, 2.2, 1.3, 0.8], sash: [212, 13, 1.9, 1.3, 0.8], face: 'hurt',
  }),
  mk([48.4, 62.6], -98, [60.8, 51.6, -52], [63.4, 57.6, -38], [34.6, 46.4], [16.8, 70.4], {
    tilt: -92, glow: 0.3, cloak: [176, 18, 1.8, 1.3, 0.2], sash: [168, 13, 1.8, 1.2, 0.2, 0.5], face: 'hurt',
    fx: [fx('dust', 24.0, 74.0, 4.4), fx('dust', 55.6, 72.6, 3.6), EM(50.4, 56.0, 1.0)],
  }),
  mk([49.6, 67.0], -89, [62.2, 66.0, -44], [65.4, 69.6, -32], [42.8, 58.6], [17.4, 71.6], {
    tilt: -86, glow: 0.14, cloak: [182, 17.6, 1.6, 1.3, 1.0], sash: [182, 13.4, 1.6, 1.2, 1.0, 0.4], face: 'ko',
  }),
  mk([50.4, 68.0], -86, [63.0, 69.0, -36], [65.6, 69.0, -24], [44.6, 70.0], [17.2, 72.4], {
    tilt: -82, glow: 0.02, cloak: [184, 18.4, 1.3, 1.2, 2.2], sash: [184, 13, 1.4, 1.2, 2.2, 0.3], face: 'ko',
  }),
];

// ---- flip (4): forward tuck somersault with a gauntlet streak --------------
POSES.flip = [
  mk([36.0, 44.0], 60, [48.6, 52.6, 20], [43.2, 55.6, 30], [58.6, 50.2], [56.4, 43.6], {
    spine: 16, headPull: 6.2, tilt: 44, glow: 0.78, cloak: [225, 19, 1.6, 1.2, 0.4], sash: [206, 13, 1.6, 1.3, 0.4], face: 'strain',
    fx: [fx('slash', 42.0, 41.0, 24.0, 168, 122)],
  }),
  mk([38.2, 36.4], 160, [45.6, 28.6, -60], [34.0, 25.8, -40], [48.6, 52.2], [37.6, 54.6], {
    spine: 16, headPull: 6.2, tilt: 140, glow: 0.72, cloak: [200, 17, 1.6, 1.2, 1.2], sash: [176, 12, 1.5, 1.3, 1.2], face: 'strain',
    fx: [fx('slash', 42.0, 42.0, 25.0, 268, 112)],
  }),
  mk([47.0, 39.2], 262, [44.0, 52.6, 30], [39.2, 49.8, 45], [42.6, 31.6], [28.6, 53.4], {
    spine: 16, headPull: 6.2, tilt: 250, glow: 0.78, cloak: [245, 17, 1.6, 1.2, 1.8], sash: [284, 12, 1.5, 1.3, 1.8], face: 'strain',
    fx: [fx('slash', 41.0, 43.0, 26.0, 8, 122)],
  }),
  mk([41.0, 48.4], -30, [49.4, 69.8, -6], [34.6, 66.6, 16], [52.2, 29.2], [19.6, 40.6], {
    spine: 17.2, headPull: 8.0, tilt: -18, glow: 0.7, cloak: [150, 21, 1.8, 1.2, 2.4], sash: [150, 13, 1.6, 1.2, 2.4, 0.6], face: 'focused',
    fx: [fx('slash', 42.0, 42.0, 25.0, 96, 84)],
  }),
];

// ---- jab (3): coiled lead-gauntlet straight --------------------------------
POSES.jab = [
  mk([39.0, 47.2], -4, [47.0, 70.9, 0], [32.8, 70.9, 0], [40.4, 39.8], [45.6, 38.8], {
    farFront: true, tilt: -2, glow: 0.74, cloak: [98, 26, 1.5, 1.2, 0.0], sash: [102, 15, 1.3, 1.2, 0.0, 1.2], face: 'focused',
  }),
  mk([43.4, 47.4], 16, [52.2, 70.9, 0], [34.4, 69.0, 16], [64.2, 36.6], [37.6, 44.2], {
    tilt: 10, glow: 1.0, cloak: [128, 29, 2.2, 1.3, 0.7], sash: [134, 15.5, 2.0, 1.3, 0.7, 0.6], face: 'shout',
    fx: [fx('impact', 70.2, 35.8, 4.0, 12), fx('trail', 55.4, 40.2, 10, 196), EM(64.2, 45.6, 1.15), EM(57.4, 28.8, 1.0)],
  }),
  mk([41.4, 47.2], 8, [49.8, 70.9, 0], [33.8, 70.6, 4], [55.4, 40.4], [40.8, 42.8], {
    farFront: true, tilt: 5, glow: 0.72, cloak: [112, 27.2, 1.8, 1.2, 1.6], sash: [114, 15, 1.6, 1.2, 1.6, 1.0], face: 'focused',
    fx: [EM(60.6, 37.4, 1.0)],
  }),
];

// ---- cross (3): torso-wound off-hand thrust, gauntlet chambered at the ribs -
POSES.cross = [
  mk([39.2, 47.4], -4, [47.2, 70.9, 0], [33.0, 70.9, 0], [49.6, 40.4], [30.4, 41.0], {
    tilt: -2, glow: 0.72, cloak: [96, 26, 1.4, 1.2, 0.0], sash: [100, 15, 1.3, 1.2, 0.0, 1.2], face: 'focused',
  }),
  mk([43.6, 47.6], 20, [53.0, 70.9, 0], [35.2, 68.6, 18], [39.6, 44.8], [62.4, 36.6], {
    farFront: true, tilt: 12, glow: 0.95, cloak: [130, 29, 2.2, 1.3, 0.7], sash: [136, 15.5, 2.0, 1.3, 0.7, 0.6], face: 'shout',
    fx: [fx('spark', 68.4, 35.6, 4.0), fx('trail', 52.6, 41.8, 9, 200), EM(38.2, 38.4, 1.05), EM(34.6, 51.0, 1.0)],
  }),
  mk([41.6, 47.4], 8, [49.8, 70.9, 0], [34.2, 70.9, 0], [47.4, 42.4], [49.6, 40.4], {
    farFront: true, tilt: 5, glow: 0.72, cloak: [112, 27.2, 1.8, 1.2, 1.6], sash: [114, 15, 1.6, 1.2, 1.6, 1.0], face: 'focused',
  }),
];

// ---- finisher (4): deep lunging gauntlet lance + crescent bloom ------------
POSES.finisher = [
  mk([37.8, 48.8], -7, [45.2, 70.6, -4], [31.4, 70.9, 0], [33.6, 42.8], [48.6, 38.4], {
    farFront: true, tilt: -5, glow: 0.72, cloak: [86, 26, 1.6, 1.2, 0.0], sash: [90, 15, 1.4, 1.2, 0.0, 1.4], face: 'focused',
  }),
  mk([42.0, 50.2], 22, [54.2, 70.9, 0], [27.4, 67.0, 34, 1], [63.8, 41.0], [33.0, 44.0], {
    tilt: 12, glow: 1.0, cloak: [140, 30, 2.4, 1.3, 0.7], sash: [150, 16.5, 2.2, 1.3, 0.7, 0.2], face: 'shout',
    fx: [fx('slash', 56.4, 40.6, 15.6, -80, 160), fx('impact', 69.8, 40.8, 3.4, 10), fx('trail', 55.0, 42.6, 11, 196), EM(62.6, 28.6, 1.1), EM(63.8, 51.8, 1.0)],
  }),
  mk([42.4, 50.6], 23, [54.2, 70.9, 0], [27.6, 66.6, 36, 1], [64.2, 41.8], [32.4, 45.2], {
    tilt: 13, glow: 0.9, cloak: [136, 30, 2.6, 1.3, 1.6], sash: [146, 16.5, 2.4, 1.3, 1.6, 0.2], face: 'strain',
    fx: [fx('slash', 56.4, 41.0, 17.0, -78, 156), EM(67.8, 30.2, 1.2), EM(69.2, 47.0, 1.0), EM(61.4, 53.6, 1.0)],
  }),
  mk([41.0, 48.0], 10, [50.6, 70.9, 0], [32.8, 70.4, 4], [56.4, 42.0], [37.6, 45.4], {
    tilt: 5, glow: 0.74, cloak: [116, 27.4, 2.0, 1.2, 2.6], sash: [116, 15.2, 1.7, 1.2, 2.6, 1.0], face: 'focused',
    fx: [EM(62.4, 38.0, 1.0)],
  }),
];

// ---- streak (4): low gauntlet-first dashing ram -----------------------------
POSES.streak = [
  mk([37.6, 48.2], 30, [47.6, 69.2, -6], [24.6, 61.6, 52, 1], [62.0, 38.6], [33.4, 42.4], {
    tilt: 14, glow: 0.9, cloak: [146, 29, 2.0, 1.3, 0.3], sash: [152, 16, 2.0, 1.3, 0.3, 0.4], face: 'shout',
    fx: [fx('trail', 34.6, 44.0, 13, 186), fx('trail', 31.0, 54.0, 10, 188), fx('trail', 36.6, 35.0, 9, 180)],
  }),
  mk([41.0, 48.0], 34, [51.6, 70.9, 0], [25.0, 64.0, 46, 1], [64.2, 37.6], [34.4, 40.6], {
    tilt: 16, glow: 1.0, cloak: [150, 30, 2.4, 1.3, 1.2], sash: [156, 16.5, 2.2, 1.3, 1.2, 0.2], face: 'shout',
    fx: [fx('impact', 71.0, 37.2, 3.8, 12), fx('trail', 32.0, 41.0, 14, 184), fx('trail', 30.0, 52.0, 12, 186), fx('trail', 34.6, 61.0, 9, 188), EM(65.0, 29.6, 1.1), EM(61.0, 46.4, 1.0)],
  }),
  mk([43.2, 47.8], 26, [50.4, 70.9, 0], [28.6, 63.4, 40, 1], [63.6, 42.4], [35.4, 44.6], {
    tilt: 13, glow: 0.86, cloak: [146, 29.4, 2.2, 1.3, 2.1], sash: [150, 16.2, 2.0, 1.3, 2.1, 0.3], face: 'shout',
    fx: [fx('trail', 35.6, 43.0, 12, 184), fx('trail', 33.6, 53.0, 10, 186), EM(66.4, 37.0, 1.1)],
  }),
  mk([41.2, 49.4], 14, [51.0, 70.9, 0], [31.6, 70.9, 0], [55.2, 46.4], [36.6, 47.6], {
    tilt: 7, glow: 0.74, cloak: [118, 27.4, 2.0, 1.2, 3.0], sash: [120, 15.2, 1.8, 1.2, 3.0, 0.9], face: 'focused',
    fx: [fx('skid', 31.4, 74.2, 5.5, 0), fx('trail', 37.0, 55.0, 9, 178)],
  }),
];

// ---- dive (2): airborne downward gauntlet hammer strike ---------------------
POSES.dive = [
  mk([38.6, 35.4], 60, [26.8, 41.4, 58, 1], [31.6, 47.6, 68, 1], [62.4, 44.4], [35.0, 22.6], {
    tilt: 30, glow: 0.9, cloak: [220, 21, 1.8, 0.7, 0.2], sash: [215, 15, 2.0, 1.3, 0.2], face: 'shout',
    fx: [fx('trail', 34.4, 28.4, 11, 228), fx('trail', 43.0, 15.8, 9, 230), EM(56.0, 52.4, 1.1)],
  }),
  mk([39.4, 37.2], 62, [27.6, 43.6, 56, 1], [33.0, 49.8, 66, 1], [63.0, 47.0], [36.4, 24.6], {
    tilt: 32, glow: 1.0, cloak: [222, 22, 2.0, 0.8, 1.4], sash: [218, 15, 2.2, 1.3, 1.4], face: 'shout',
    fx: [fx('impact', 67.0, 51.4, 4.2, 15), fx('trail', 42.4, 21.0, 11, 228), fx('trail', 36.6, 29.8, 10, 226), EM(68.0, 42.4, 1.1), EM(52.6, 49.6, 1.0)],
  }),
];

// ---- guardRaise (2): gauntlet snaps up, off-hand braces, weight drops back -
POSES.guardRaise = [
  mk([39.4, 48.2], 5, [48.4, 70.9, 0], [32.4, 70.9, 0], [49.2, 41.6], [42.6, 44.2], {
    farFront: true, spine: 18.4, tilt: 3, glow: 0.56, cloak: [98, 26.8, 1.8, 1.2, 0.2], sash: [100, 15, 1.4, 1.2, 0.2, 1.4], face: 'focused',
    fx: [fx('ward', 54.0, 39.4, 9.6, 0)],
  }),
  mk([38.6, 48.8], -2, [48.2, 70.9, 0], [31.8, 70.9, 0], [50.4, 34.4], [43.2, 42.2], {
    farFront: true, spine: 18.4, tilt: 3, glow: 0.72, cloak: [105, 28, 2.4, 1.3, 0.9], sash: [98, 15.4, 1.8, 1.3, 0.9, 0.6], face: 'focused',
    fx: [fx('ward', 54.8, 32.6, 11.0, 0, 1), EM(57.8, 28.6, 1.0)],
  }),
];

// ---- guard (2): held braced guard loop — gauntlet up before chest/face ------
POSES.guard = [
  mk([38.8, 48.6], -2, [48.4, 70.9, 0], [31.6, 70.9, 0], [50.6, 34.6], [42.4, 43.2], {
    farFront: true, spine: 18.4, tilt: 4, glow: 0.44, cloak: [102, 27.4, 1.8, 1.2, 0.0], sash: [102, 15, 1.4, 1.2, 0.0, 1.2], face: 'focused',
    fx: [fx('ward', 54.8, 32.2, 11.2, 0, 0)],
  }),
  mk([38.7, 49.1], -0.8, [48.4, 70.9, 0], [31.6, 70.9, 0], [50.9, 34.1], [42.7, 42.7], {
    farFront: true, spine: 18.4, tilt: 4.6, glow: 0.56, cloak: [103, 27.8, 2.1, 1.2, 1.5], sash: [100, 15.2, 1.6, 1.2, 1.5, 1.0], face: 'focused',
    fx: [fx('ward', 55.2, 31.8, 11.8, 0, 1), EM(59.4, 27.6, 1.0)],
  }),
];

// ---- guardHit (2): blocked hit shoves the gauntlet back, cloth whips forward -
POSES.guardHit = [
  mk([36.8, 49.0], -14, [47.2, 70.9, 0], [31.0, 70.9, 0], [44.2, 37.4], [39.6, 43.2], {
    farFront: true, spine: 18.4, tilt: -8, glow: 0.64, cloak: [74, 26, 2.6, 1.4, 0.3], sash: [66, 14.6, 2.2, 1.3, 0.3, 0.2], face: 'strain',
    fx: [fx('block', 53.8, 33.2, 8.4, -20), fx('skid', 45.6, 74.0, 4.5, 0), EM(48.6, 28.0, 1.1), EM(58.4, 40.4, 1.0)],
  }),
  mk([38.2, 48.5], -4, [48.0, 70.9, 0], [31.6, 70.9, 0], [48.6, 35.4], [41.6, 42.8], {
    farFront: true, spine: 18.4, tilt: 0, glow: 0.46, cloak: [94, 27.4, 2.0, 1.2, 1.5], sash: [96, 15.2, 1.6, 1.2, 1.5, 1.0], face: 'focused',
    fx: [fx('skid', 47.4, 74.0, 3.6, 0), EM(56.6, 30.2, 0.9)],
  }),
];

// ---- parry (2): crisp rising gauntlet deflect with a bright flare -----------
POSES.parry = [
  mk([39.2, 47.0], 4, [48.6, 70.9, 0], [32.2, 70.9, 0], [53.8, 30.0], [43.4, 40.4], {
    farFront: true, tilt: 2, glow: 1.0, cloak: [114, 28, 2.2, 1.3, 0.3], sash: [104, 15.4, 1.8, 1.3, 0.3, 0.8], face: 'focused',
    fx: [fx('parry', 60.8, 24.4, 6.0, 10), fx('slash', 49.0, 32.0, 15.0, -86, 80), EM(61.6, 37.0, 1.1), EM(47.6, 22.6, 1.0)],
  }),
  mk([39.4, 46.8], 2, [48.6, 70.9, 0], [32.2, 70.9, 0], [55.6, 28.2], [42.8, 40.8], {
    farFront: true, tilt: 1, glow: 0.86, cloak: [108, 27.6, 2.0, 1.3, 1.5], sash: [102, 15.2, 1.6, 1.3, 1.5, 0.9], face: 'focused',
    fx: [fx('spark', 62.4, 21.6, 3.4), EM(67.8, 28.0, 1.1), EM(56.6, 15.8, 0.9), fx('slash', 50.0, 31.0, 15.6, -80, 46)],
  }),
];

// ---- roll (4): tight dark tucked ball rolling forward, gauntlet streak ------
POSES.roll = [
  mk([35.6, 60.0], 62, [47.2, 68.0, 14], [43.4, 67.0, 24], [54.0, 64.2], [37.8, 62.6], {
    spine: 14, headPull: 5.0, tilt: 48, glow: 0.76, cloak: [192, 16, 1.6, 1.2, 0.3], sash: [196, 12, 1.6, 1.3, 0.3, 0.4], face: 'strain',
    fx: [fx('slash', 44.0, 55.0, 16.5, 196, 132), fx('dust', 32.0, 73.8, 3.6)],
  }),
  mk([41.4, 44.0], 165, [35.8, 52.4, 150], [45.4, 52.0, 160], [51.6, 58.4], [38.6, 61.4], {
    spine: 14, headPull: 5.0, tilt: 150, glow: 0.72, cloak: [250, 15, 1.6, 1.2, 1.2], sash: [232, 12, 1.5, 1.3, 1.2], face: 'strain',
    fx: [fx('slash', 43.0, 54.5, 18.0, 288, 112), fx('dust', 29.4, 73.4, 3.6)],
  }),
  mk([46.6, 46.6], 265, [42.6, 59.4, 18], [37.6, 61.6, 26], [41.2, 59.2], [31.0, 61.8], {
    spine: 14, headPull: 5.0, tilt: 252, glow: 0.78, cloak: [200, 15, 1.6, 1.2, 1.8], sash: [290, 12, 1.5, 1.3, 1.8], face: 'strain',
    fx: [fx('slash', 40.0, 55.0, 18.5, 398, 118), fx('dust', 34.0, 73.6, 3.8)],
  }),
  mk([41.6, 51.6], -8, [49.2, 70.9, 0], [34.0, 70.9, 0], [52.8, 45.4], [35.2, 46.6], {
    spine: 17.6, headPull: 7.6, tilt: -4, glow: 0.66, cloak: [116, 26, 1.8, 1.2, 3.2], sash: [110, 14.6, 1.5, 1.2, 3.2, 1.0], face: 'focused',
    fx: [fx('slash', 42.0, 52.0, 19.0, 108, 70), fx('dust', 28.4, 73.8, 3.4), fx('dust', 57.2, 73.8, 3.2)],
  }),
];

// ---- guardBroken (3): guard smashed open → stagger → wobble catch -----------
POSES.guardBroken = [
  mk([38.0, 48.4], -18, [46.4, 69.4, -8], [30.8, 69.8, 6], [51.8, 27.4], [22.8, 38.6], {
    farFront: false, tilt: -16, glow: 0.3, cloak: [68, 26, 2.8, 1.4, 0.2], sash: [62, 14.6, 2.4, 1.3, 0.2], face: 'shock',
    fx: [fx('block', 50.0, 33.0, 10.0, 16), fx('hit', 41.0, 36.0, 4.2, 34), EM(56.6, 21.6, 1.0)],
  }),
  mk([36.2, 49.4], -24, [45.4, 68.6, -14], [28.2, 70.9, 0], [47.8, 38.6], [20.6, 45.4], {
    tilt: -18, glow: 0.16, cloak: [82, 25.4, 2.6, 1.4, 1.0], sash: [76, 14.2, 2.2, 1.3, 1.0, 0.2], face: 'shock',
    fx: [fx('skid', 45.0, 73.0, 4.0, 0), EM(52.6, 34.0, 0.95)],
  }),
  mk([38.6, 49.2], 9, [47.6, 70.9, 0], [31.8, 70.9, 0], [50.8, 45.6], [28.6, 43.6], {
    farFront: true, tilt: 6, glow: 0.34, cloak: [102, 26.8, 2.0, 1.2, 1.9], sash: [104, 14.8, 1.6, 1.2, 1.9, 1.0], face: 'strain',
    fx: [EM(55.8, 42.0, 0.95)],
  }),
];

// ---- pickup (4): stoop → deep sweeping grab → lift → stand holding ----------
POSES.pickup = [
  mk([40.0, 48.2], 14, [48.6, 70.9, 0], [33.0, 70.9, 0], [38.4, 44.8], [51.4, 44.6], {
    farFront: true, tilt: 8, glow: 0.55, cloak: [106, 26.6, 1.6, 1.2, 0.2], sash: [106, 14.8, 1.4, 1.2, 0.2, 1.4], face: 'focused',
  }),
  mk([39.0, 58.2], 66, [48.6, 70.9, 0], [31.8, 70.9, 0], [41.6, 53.4], [53.6, 64.4], {
    farFront: true, tilt: 22, glow: 0.5, cloak: [214, 22, 2.0, 1.2, 0.8], sash: [206, 15, 1.8, 1.3, 0.8], face: 'strain',
    fx: [fx('pick', 58.2, 69.6, 3.4)],
  }),
  mk([39.8, 52.0], 24, [48.4, 70.9, 0], [32.8, 70.9, 0], [36.6, 48.0], [55.4, 47.6], {
    farFront: true, tilt: 12, glow: 0.58, cloak: [126, 27.4, 2.0, 1.2, 1.7], sash: [122, 15, 1.6, 1.2, 1.7, 0.8], face: 'focused',
    fx: [fx('pick', 57.8, 43.6, 3.0)],
  }),
  mk([40.0, 47.2], 4, [47.8, 70.9, 0], [33.0, 70.9, 0], [48.2, 44.0], [50.6, 42.4], {
    farFront: true, tilt: 2, glow: 0.68, cloak: [102, 27, 1.5, 1.2, 2.7], sash: [104, 15, 1.3, 1.2, 2.7, 1.3], face: 'focused',
    fx: [fx('pick', 54.0, 38.6, 3.0)],
  }),
];

// ---- burst (4): coil → radial ink burst → pulse hold → settle ---------------
POSES.burst = [
  mk([40.0, 51.2], 12, [48.6, 70.9, 0], [32.2, 70.9, 0], [46.6, 41.2], [42.6, 42.8], {
    farFront: true, tilt: 8, glow: 0.8, cloak: [96, 26, 1.6, 1.2, 0.0], sash: [98, 14.6, 1.4, 1.2, 0.0, 1.6], face: 'strain',
    fx: [EM(52.6, 37.4, 1.0)],
  }),
  mk([40.0, 45.8], -4, [48.8, 70.9, 0], [31.4, 70.9, 0], [53.6, 39.6], [24.0, 39.4], {
    tilt: -4, glow: 1.0, cloak: [128, 29, 2.8, 1.4, 0.4], sash: [134, 16, 2.4, 1.3, 0.4, 0.2], face: 'shout',
    fx: [fx('burst', 40.0, 41.0, 27.0, 0), EM(60.4, 35.4, 1.2), EM(21.6, 34.6, 1.0), EM(50.4, 23.6, 1.0), EM(29.4, 59.6, 1.0)],
  }),
  mk([40.0, 46.4], -1, [48.8, 70.9, 0], [31.4, 70.9, 0], [54.0, 40.8], [24.8, 40.6], {
    tilt: -2, glow: 0.95, cloak: [124, 29.4, 2.6, 1.4, 1.6], sash: [128, 16.2, 2.3, 1.3, 1.6, 0.3], face: 'shout',
    fx: [fx('burst', 40.0, 40.6, 30.5, 15), EM(58.6, 32.4, 1.1), EM(20.4, 38.0, 1.0), EM(40.4, 11.4, 1.0)],
  }),
  mk([40.2, 48.2], 6, [48.2, 70.9, 0], [32.6, 70.9, 0], [52.2, 42.6], [35.6, 44.4], {
    farFront: true, tilt: 4, glow: 0.74, cloak: [108, 27.4, 2.0, 1.2, 2.8], sash: [110, 15.2, 1.6, 1.2, 2.8, 1.0], face: 'focused',
    fx: [EM(58.8, 38.6, 0.9), EM(26.4, 44.4, 0.9)],
  }),
];

// ---- wave (3): gauntlet sweep releasing a crescent of ink -------------------
POSES.wave = [
  mk([39.0, 47.4], -7, [47.2, 70.9, 0], [32.6, 70.9, 0], [32.6, 38.8], [47.6, 41.4], {
    farFront: true, tilt: -4, glow: 0.72, cloak: [88, 26, 1.6, 1.2, 0.0], sash: [92, 14.6, 1.4, 1.2, 0.0, 1.4], face: 'focused',
  }),
  mk([42.0, 47.6], 13, [51.6, 70.9, 0], [34.0, 69.2, 14], [63.4, 39.6], [33.4, 44.8], {
    tilt: 9, glow: 1.0, cloak: [136, 29.4, 2.4, 1.3, 0.7], sash: [142, 16, 2.2, 1.3, 0.7, 0.4], face: 'shout',
    fx: [fx('wave', 55.0, 39.4, 15.2, -76, 152), fx('trail', 51.0, 41.2, 11, 196), EM(68.0, 30.6, 1.1), EM(68.8, 48.8, 1.0)],
  }),
  mk([41.0, 47.4], 8, [50.2, 70.9, 0], [33.6, 70.9, 0], [58.6, 27.0], [30.6, 44.0], {
    tilt: 5, glow: 0.88, cloak: [120, 27.6, 2.2, 1.3, 1.9], sash: [118, 15.4, 1.8, 1.3, 1.9, 0.8], face: 'focused',
    fx: [fx('wave', 53.4, 35.0, 16.4, -62, 96), EM(70.4, 23.6, 1.0), EM(68.6, 44.8, 1.0)],
  }),
];

// ---- rising (2): low coil → rising gauntlet uppercut ------------------------
POSES.rising = [
  mk([40.0, 54.6], 16, [49.2, 70.9, 0], [31.8, 70.9, 0], [37.6, 53.4], [49.6, 44.8], {
    farFront: true, tilt: 12, glow: 0.78, cloak: [94, 26, 1.6, 1.2, 0.0], sash: [96, 14.6, 1.4, 1.2, 0.0, 1.6], face: 'strain',
  }),
  mk([39.4, 41.2], -8, [49.2, 56.6, 34], [36.6, 59.6, 46, 1], [53.8, 19.6], [29.6, 38.6], {
    tilt: -4, glow: 1.0, cloak: [104, 25, 2.2, 1.3, 0.4, 6.0], sash: [108, 14, 1.8, 1.3, 0.4, 3.0], face: 'shout',
    fx: [fx('slash', 44.0, 34.0, 16.2, 56, -138), fx('trail', 50.6, 26.0, 11, 98), EM(59.6, 24.6, 1.1), EM(60.2, 39.4, 1.0), EM(43.4, 16.0, 1.0)],
  }),
];

// ---- slam (4): overhead gauntlet windup → ground slam → hold → recover -----
POSES.slam = [
  mk([39.6, 46.4], -10, [47.6, 70.9, 0], [32.4, 70.9, 0], [31.0, 15.8], [41.2, 16.2], {
    farFront: false, tilt: -8, glow: 0.96, cloak: [86, 26, 1.6, 1.2, 0.0], sash: [90, 14.6, 1.4, 1.2, 0.0, 1.4], face: 'strain',
    fx: [EM(25.6, 12.6, 1.0), EM(50.4, 15.4, 0.95)],
  }),
  mk([41.0, 59.6], 48, [52.0, 70.9, 0], [30.4, 70.9, 0], [54.6, 67.0], [48.4, 61.0], {
    farFront: true, tilt: 22, glow: 1.0, cloak: [168, 26, 2.0, 1.3, 0.6], sash: [160, 15, 1.8, 1.3, 0.6, -1.5], face: 'shout',
    fx: [fx('shock', 60.6, 73.4, 8.2), fx('dust', 69.0, 73.4, 3.2), fx('dust', 25.6, 73.6, 4.0), fx('trail', 46.6, 52.8, 10, 78), EM(62.4, 60.4, 1.1), EM(45.4, 57.4, 1.0)],
  }),
  mk([41.2, 60.2], 49, [52.0, 70.9, 0], [30.4, 70.9, 0], [54.9, 67.4], [48.6, 61.6], {
    farFront: true, tilt: 23, glow: 0.9, cloak: [164, 25.4, 2.2, 1.3, 1.7], sash: [158, 14.6, 1.6, 1.3, 1.7, -1.0], face: 'strain',
    fx: [fx('shock', 60.8, 73.6, 5.4), fx('dust', 69.4, 73.4, 2.8), fx('dust', 25.8, 73.7, 3.2), EM(62.6, 60.6, 1.0)],
  }),
  mk([40.2, 49.4], 16, [49.4, 70.9, 0], [32.6, 70.9, 0], [53.6, 52.6], [43.6, 51.6], {
    farFront: true, tilt: 9, glow: 0.74, cloak: [120, 27, 2.0, 1.2, 2.8], sash: [118, 15, 1.6, 1.2, 2.8, 0.8], face: 'focused',
  }),
];

// ---- itemThrow (2): off-hand cocked windup → forward hurl, gauntlet guards --
POSES.itemThrow = [
  mk([39.2, 47.6], -7, [47.6, 70.9, 0], [32.8, 70.9, 0], [50.6, 40.0], [26.8, 35.4], {
    tilt: -4, glow: 0.66, cloak: [92, 26, 1.6, 1.2, 0.0], sash: [96, 14.8, 1.4, 1.2, 0.0, 1.4], face: 'focused',
    fx: [fx('pick', 25.2, 32.4, 2.6)],
  }),
  mk([41.8, 47.6], 17, [51.6, 70.9, 0], [34.6, 68.8, 16], [45.6, 41.2], [59.6, 33.6], {
    farFront: true, tilt: 11, glow: 0.78, cloak: [130, 28.4, 2.2, 1.3, 0.8], sash: [136, 15.6, 2.0, 1.3, 0.8, 0.5], face: 'shout',
    fx: [fx('throw', 55.0, 30.2, 9.0, 0)],
  }),
];

// ---- crit (5): coil → windup → airborne spin → landing sweep → settle ------
POSES.crit = [
  mk([39.4, 49.6], 12, [48.2, 70.9, 0], [32.0, 70.9, 0], [34.6, 46.8], [46.4, 41.8], {
    farFront: true, tilt: 9, glow: 0.78, cloak: [92, 26, 1.6, 1.2, 0.0], sash: [94, 14.6, 1.4, 1.2, 0.0, 1.6], face: 'strain',
    fx: [EM(38.6, 52.0, 0.95)],
  }),
  mk([39.0, 46.8], -8, [47.4, 70.9, 0], [32.0, 69.6, 8], [30.6, 30.6], [48.4, 38.6], {
    farFront: true, tilt: -6, glow: 0.9, cloak: [84, 26, 1.8, 1.2, 0.5], sash: [88, 14.8, 1.6, 1.2, 0.5, 1.4], face: 'strain',
    fx: [EM(25.4, 27.4, 1.1), EM(24.6, 36.4, 1.0)],
  }),
  mk([39.2, 38.4], 152, [45.2, 30.4, -50], [33.4, 28.0, -30, 1], [53.4, 54.4], [40.6, 58.6], {
    spine: 16.5, headPull: 7.4, tilt: 128, glow: 0.92, cloak: [230, 19, 1.6, 1.2, 0.3], sash: [226, 13, 1.6, 1.3, 0.3], face: 'shout',
    fx: [fx('slash', 41.6, 43.6, 25.5, 150, 150), EM(64.6, 27.6, 1.1), EM(60.4, 62.0, 1.0)],
  }),
  mk([42.2, 48.4], 18, [53.0, 70.9, 0], [32.6, 68.4, 20], [62.6, 45.4], [32.8, 43.6], {
    tilt: 11, glow: 1.0, cloak: [142, 29.4, 2.4, 1.3, 0.7], sash: [148, 16, 2.2, 1.3, 0.7, 0.2], face: 'shout',
    fx: [fx('slash', 45.0, 43.6, 23.6, -96, 150), fx('impact', 68.0, 45.6, 3.6, 15), EM(66.0, 29.4, 1.1), EM(58.4, 62.0, 1.0), EM(70.4, 37.6, 1.0)],
  }),
  mk([40.6, 47.2], 6, [48.8, 70.9, 0], [33.2, 70.9, 0], [54.2, 42.6], [37.4, 45.4], {
    farFront: true, tilt: 4, glow: 0.74, cloak: [110, 27.2, 2.0, 1.2, 2.8], sash: [110, 15.2, 1.6, 1.2, 2.8, 1.0], face: 'focused',
    fx: [EM(60.4, 38.4, 0.9), EM(47.4, 49.4, 0.9)],
  }),
];

// ---------------------------------------------------------------------------
// rig drawing — torso frame
// ---------------------------------------------------------------------------
interface Torso { hip: Pt; fw: Pt; up: Pt; spine: number }
function tp(t: Torso, u: number, v: number): Pt {
  return { x: t.hip.x + t.fw.x * u + t.up.x * v, y: t.hip.y + t.fw.y * u + t.up.y * v };
}
function torsoAng(t: Torso): number { return Math.atan2(t.fw.y, t.fw.x) / RAD; }

/** Sample a curved, tapered strip and return its centreline points + widths. */
function stripSamples(
  root: Pt, angDeg: number, len: number, w0: number, w1: number,
  sway: number, waves: number, phase: number, lift = 0, n = 14,
): Array<{ p: Pt; w: number }> {
  const a = angDeg * RAD; const dx = Math.cos(a); const dy = Math.sin(a); const px = -dy; const py = dx;
  const out: Array<{ p: Pt; w: number }> = [];
  for (let i = 0; i <= n; i++) {
    const tt = i / n;
    const env = Math.min(1, tt * 2.3);
    const wav = Math.sin(tt * waves * TAU + phase) * sway * env * (0.35 + 0.65 * tt);
    const p = P(root.x + dx * len * tt + px * wav, root.y + dy * len * tt + py * wav + lift * tt * tt);
    const w = lerp(w0, w1, Math.pow(tt, 0.82));
    out.push({ p, w });
  }
  return out;
}
function drawStripSamples(b: PixBuf, sm: Array<{ p: Pt; w: number }>, col: RGB): void {
  let prev: Pt | null = null;
  for (const s of sm) {
    if (prev) b.line(prev.x, prev.y, s.p.x, s.p.y, Math.max(0.85, s.w), col);
    else b.disc(s.p.x, s.p.y, Math.max(0.6, s.w * 0.5), col);
    prev = s.p;
  }
}

interface CloakSpec { ang: number; len: number; sway: number; flare: number; phase: number; lift: number }
function resolveCloak(c?: CloakTuple): CloakSpec {
  return { ang: c?.[0] ?? 101, len: c?.[1] ?? 27, sway: c?.[2] ?? 1.5, flare: c?.[3] ?? 1, phase: c?.[4] ?? 0, lift: c?.[5] ?? 0 };
}

/**
 * Tattered long cloak: four broad overlapping curved strips that read as ONE ragged cloth mass
 * (shade back edge, lit main body with a highlight ridge, front fold, short tuck) with forked
 * tatter prongs at the tips.
 */
function drawCloak(b: PixBuf, pal: Pal, t: Torso, sp: CloakSpec): void {
  const S = t.spine;
  const wob = (k: number): number => sp.phase + k;
  // A — outer back strip (shade)
  {
    const smA = stripSamples(tp(t, -5.2, S - 1.6), sp.ang + 10 * sp.flare, sp.len * 0.88, 6.4, 1.5, sp.sway * 1.0, 1.1, wob(1.1), sp.lift);
    drawStripSamples(b, smA, pal.cloakShade);
    drawStripSamples(b, stripSamples(smA[10]!.p, sp.ang + 10 * sp.flare + 13, sp.len * 0.24, 2.5, 0.6, sp.sway * 0.4, 1.0, wob(0.3), 0, 6), pal.cloakShade);
  }
  // B — main strip + two forked tatter prongs + highlight ridge on the upper edge
  const angB = sp.ang + 2 * sp.flare;
  const smB = stripSamples(tp(t, -4.2, S - 2.2), angB, sp.len, 7.0, 1.8, sp.sway, 1.0, sp.phase, sp.lift);
  drawStripSamples(b, smB, pal.cloak);
  drawStripSamples(b, stripSamples(smB[10]!.p, angB + 12, sp.len * 0.25, 2.6, 0.6, sp.sway * 0.45, 1.0, wob(0.6), 0, 6), pal.cloak);
  drawStripSamples(b, stripSamples(smB[9]!.p, angB - 10, sp.len * 0.22, 2.2, 0.55, sp.sway * 0.45, 1.0, wob(1.4), 0, 6), pal.cloak);
  {
    const a = angB * RAD; const dx = Math.cos(a), dy = Math.sin(a);
    let nx = -dy, ny = dx; if (ny > 0) { nx = -nx; ny = -ny; } // screen-up edge
    let prev: Pt | null = null;
    for (let i = 1; i <= 10; i++) {
      const s = smB[i]!;
      const h = P(s.p.x + nx * s.w * 0.34, s.p.y + ny * s.w * 0.34);
      if (prev) b.line(prev.x, prev.y, h.x, h.y, 1.1, pal.cloakHi);
      prev = h;
    }
  }
  // C — front fold strip, slightly shorter, with a small end prong
  {
    const angC = sp.ang - 7 * sp.flare;
    const smC = stripSamples(tp(t, -2.6, S - 2.6), angC, sp.len * 0.76, 5.8, 1.4, sp.sway * 0.85, 1.05, wob(0.7), sp.lift);
    drawStripSamples(b, smC, pal.cloak);
    drawStripSamples(b, stripSamples(smC[10]!.p, angC - 9, sp.len * 0.2, 2.2, 0.55, sp.sway * 0.4, 1.0, wob(1.2), 0, 6), pal.cloak);
  }
  // D — short inner tuck (shade, mostly hidden behind the torso)
  drawStripSamples(b, stripSamples(tp(t, -0.8, S - 3.0), sp.ang - 15 * sp.flare, sp.len * 0.5, 4.6, 1.1, sp.sway * 0.7, 1.1, wob(1.5), sp.lift), pal.cloakShade);
}

interface SashSpec { ang: number; len: number; amp: number; waves: number; phase: number; droop: number }
function resolveSash(s?: SashTuple): SashSpec {
  return {
    ang: s?.[0] ?? 104, len: s?.[1] ?? 15, amp: s?.[2] ?? 1.3,
    waves: s?.[3] ?? 1.1, phase: s?.[4] ?? 0, droop: s?.[5] ?? 1.4,
  };
}

/** Oxblood sash: knot at the back-left hip + one ragged trailing ribbon with highlight. */
function drawSashTail(b: PixBuf, pal: Pal, t: Torso, sp: SashSpec): void {
  const root = tp(t, -5.0, 2.4);
  const a = sp.ang * RAD; const dx = Math.cos(a); const dy = Math.sin(a); const px = -dy; const py = dx;
  const N = 14;
  const wAt = (tt: number): number => lerp(3.0, 1.15, Math.pow(tt, 0.8));
  const at = (tt: number): Pt => {
    const env = Math.min(1, tt * 2.4);
    const wav = sp.amp * Math.sin(tt * sp.waves * TAU + sp.phase) * env;
    return P(root.x + dx * sp.len * tt + px * wav, root.y + dy * sp.len * tt + py * wav + sp.droop * tt * tt);
  };
  // main ribbon
  let prev: Pt | null = null;
  for (let i = 0; i <= N; i++) {
    const tt = i / N; const p = at(tt);
    if (prev) b.line(prev.x, prev.y, p.x, p.y, wAt(tt), pal.sash);
    prev = p;
  }
  // shaded lower edge
  prev = null;
  for (let i = 1; i <= N; i++) {
    const tt = i / N; const p = at(tt); const q = at(Math.min(1, tt + 0.05));
    let nx = -(q.y - p.y), ny = q.x - p.x; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    if (ny < 0) { nx = -nx; ny = -ny; }
    const off = wAt(tt) * 0.3;
    const s = P(p.x + nx * off, p.y + ny * off);
    if (prev) b.line(prev.x, prev.y, s.x, s.y, 1.0, pal.sashShade);
    prev = s;
  }
  // highlight along the upper edge
  prev = null;
  for (let i = 0; i <= 9; i++) {
    const tt = lerp(0.1, 0.8, i / 9);
    const p = at(tt); const q = at(Math.min(1, tt + 0.05));
    let nx = -(q.y - p.y), ny = q.x - p.x; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    if (ny > 0) { nx = -nx; ny = -ny; }
    const off = wAt(tt) * 0.3;
    const h = P(p.x + nx * off, p.y + ny * off);
    if (prev) b.line(prev.x, prev.y, h.x, h.y, 0.95, pal.sashHi);
    prev = h;
  }
  // knot
  ell(b, root.x, root.y, 2.35, 2.45, 0, pal.sash);
  ell(b, root.x + 0.5, root.y + 0.7, 1.6, 1.5, 0, pal.sashShade);
  ell(b, root.x - 0.4, root.y - 0.5, 1.15, 1.1, 0, pal.sashHi);
}

// ---------------------------------------------------------------------------
// rig drawing — legs / boots
// ---------------------------------------------------------------------------
function drawBoot(b: PixBuf, pal: Pal, ax: number, ay: number, angDeg: number, far: boolean): void {
  const a = angDeg * RAD; const ca = Math.cos(a); const sa = Math.sin(a);
  const bp = (p: number, q: number): Pt => ({ x: ax + p * ca - q * sa, y: ay + p * sa + q * ca });
  const rr = (p: number, q: number, hw: number, hh: number, rad: number, col: RGB): void => {
    const c = bp(p, q); rrect(b, c.x, c.y, hw, hh, rad, angDeg, col);
  };
  const ln = (p0: number, q0: number, p1: number, q1: number, w: number, col: RGB): void => {
    const c0 = bp(p0, q0); const c1 = bp(p1, q1); b.line(c0.x, c0.y, c1.x, c1.y, w, col);
  };
  const upper = far ? pal.leatherShade : pal.leather;
  const upperDk = far ? shadeRgb(pal.leatherShade, 0.3) : pal.leatherShade;
  const upperHi = far ? pal.leather : pal.leatherHi;
  const iron = far ? pal.ironShade : pal.iron;
  const ironHi = far ? pal.iron : pal.ironHi;
  const sole = far ? shadeRgb(pal.sole, 0.25) : pal.sole;

  // sole slab (flat bottom lands on y = ay + 6.12)
  rr(1.8, 5.3, 6.0, 0.82, 0.55, sole);
  // toe box + instep + ankle shaft + heel counter
  const toe = bp(4.9, 2.75); ell(b, toe.x, toe.y, 3.25, 2.55, angDeg, upper);
  const inst = bp(1.7, 2.2); ell(b, inst.x, inst.y, 3.0, 2.85, angDeg, upper);
  rr(-0.8, 0.9, 2.85, 2.85, 1.65, upper);
  const heel = bp(-2.5, 3.1); ell(b, heel.x, heel.y, 2.1, 2.2, angDeg, upperDk);
  // dark tattered cloth wrap over the boot top
  rr(-1.0, -1.5, 3.25, 1.15, 0.8, pal.cloakShade);
  // instep shade + highlight
  rr(1.2, 3.75, 2.5, 0.75, 0.5, upperDk);
  ln(1.0, 0.3, 3.3, 0.8, 1.15, upperHi);
  // iron toe cap
  rr(5.75, 2.9, 2.25, 2.45, 1.4, iron);
  const capHi = bp(5.9, 1.7); b.disc(capHi.x, capHi.y, 0.8, ironHi);
  // brass ankle buckle + welt above the sole
  rr(-0.2, 1.6, 0.9, 0.75, 0.3, far ? pal.brassShade : pal.brass);
  ln(-3.3, 4.3, 6.5, 4.3, 0.85, upperDk);
}

function drawLeg(b: PixBuf, pal: Pal, t: Torso, foot: Foot, far: boolean): void {
  const [fx0, fy0, ang = 0, bend = -1] = foot;
  const hipJ = tp(t, far ? -1.9 : 1.9, far ? -0.3 : -0.5);
  const ik = twoBoneIK(hipJ, { x: fx0, y: fy0 }, THIGH, SHIN, bend);
  const knee = ik.joint; const ankle = ik.end;
  const main = far ? pal.pantsShade : pal.pants;
  const dk = far ? shadeRgb(pal.pantsShade, 0.28) : pal.pantsShade;
  const hi = far ? pal.pants : pal.pantsHi;
  // thigh + shin mass
  b.line(hipJ.x, hipJ.y, knee.x, knee.y, 5.9, main);
  b.disc(knee.x, knee.y, 3.0, main);
  b.line(knee.x, knee.y, ankle.x, ankle.y, 4.8, main);
  // baked shade (lower side) + highlight ridge (upper side)
  offsetLine(b, hipJ, knee, 1.7, 1.5, dk);
  offsetLine(b, knee, ankle, 1.45, 1.3, dk);
  offsetLine(b, hipJ, knee, -1.45, 1.1, hi);
  // bandage wraps on the shin
  const dx = ankle.x - knee.x; const dy = ankle.y - knee.y; const dl = Math.hypot(dx, dy) || 1;
  const px = -dy / dl; const py = dx / dl;
  const sgn = py < 0 ? -1 : 1;
  for (const [tt, wd] of [[0.46, 1.7], [0.76, 1.55]] as Array<[number, number]>) {
    const mx = knee.x + dx * tt; const my = knee.y + dy * tt;
    b.line(mx - px * 2.45, my - py * 2.45, mx + px * 2.45, my + py * 2.45, wd, far ? pal.wrapShade : pal.wrap);
    const ex = px * sgn * 1.05; const ey = py * sgn * 1.05;
    b.line(mx - px * 2.3 + ex, my - py * 2.3 + ey, mx + px * 2.2 + ex, my + py * 2.2 + ey, 0.85, far ? shadeRgb(pal.wrapShade, 0.3) : pal.wrapShade);
  }
  drawBoot(b, pal, ankle.x, ankle.y, ang, far);
}

// ---------------------------------------------------------------------------
// rig drawing — tunic / belt / sash / mantle
// ---------------------------------------------------------------------------
function drawTorso(b: PixBuf, pal: Pal, t: Torso): void {
  const S = t.spine; const ang = torsoAng(t);
  const poly = (pts: Array<[number, number]>, c: RGB): void => {
    b.poly(pts.map(([u, v]) => { const p = tp(t, u, v); return [p.x, p.y] as [number, number]; }), c);
  };
  // tunic body with ragged hem
  poly([
    [-5.5, -3.0], [-4.3, -1.7], [-5.9, 1.2], [-6.2, 6.2], [-6.4, 11.2], [-5.7, S - 1.6], [-3.4, S + 0.4],
    [-0.2, S + 0.9], [3.4, S + 0.4], [5.6, S - 1.7], [6.7, 11.2], [6.4, 6.0], [6.1, 2.0], [5.8, -1.2],
    [6.3, -3.2], [3.9, -2.2], [2.0, -3.1], [-0.4, -2.1], [-2.6, -3.4],
  ], pal.tunic);
  // back-half baked shade
  poly([
    [-5.5, -3.0], [-4.3, -1.7], [-5.9, 1.2], [-6.2, 6.2], [-6.4, 11.2], [-5.7, S - 1.6], [-3.4, S + 0.4],
    [-2.4, S - 2.4], [-2.8, 10.6], [-2.2, 6.2], [-2.5, 2.2], [-2.1, -0.8], [-2.7, -2.6],
  ], pal.tunicShade);
  // front chest highlight + fold
  const hl0 = tp(t, 5.3, 5.6), hl1 = tp(t, 5.9, 10.4);
  b.line(hl0.x, hl0.y, hl1.x, hl1.y, 1.5, pal.tunicHi);
  const f0 = tp(t, 0.2, 6.4), f1 = tp(t, 0.9, 10.2);
  b.line(f0.x, f0.y, f1.x, f1.y, 1.1, pal.tunicShade);
  // diagonal leather chest strap (front shoulder → back hip) + brass ring
  const st0 = tp(t, 5.0, S - 4.8), st1 = tp(t, -3.8, 4.0);
  b.line(st0.x, st0.y, st1.x, st1.y, 2.4, pal.leatherShade);
  b.line(st0.x, st0.y, st1.x, st1.y, 1.25, pal.leather);
  const ring = tp(t, 0.75, 9.9);
  b.disc(ring.x, ring.y, 1.5, pal.brass);
  b.disc(ring.x, ring.y, 0.65, pal.leatherShade);
  b.set(ring.x - 0.8, ring.y - 0.8, pal.brassHi);
  // leather belt + brass buckle
  const belt = tp(t, 0, 0.3);
  rrect(b, belt.x, belt.y, 6.2, 1.0, 0.5, ang, pal.leatherShade);
  const bh0 = tp(t, -4.8, 0.62), bh1 = tp(t, -1.2, 0.62);
  b.line(bh0.x, bh0.y, bh1.x, bh1.y, 0.8, pal.leather);
  const bk = tp(t, 3.9, 0.3);
  rrect(b, bk.x, bk.y, 1.55, 1.3, 0.45, ang, pal.brass);
  const bkh = tp(t, 4.2, 0.75);
  rrect(b, bkh.x, bkh.y, 0.55, 0.5, 0.2, ang, pal.brassHi);
  // oxblood sash band
  const sc = tp(t, 0.1, 2.6);
  rrect(b, sc.x, sc.y, 6.55, 1.8, 0.75, ang - 5, pal.sash);
  const ss0 = tp(t, -5.4, 1.5), ss1 = tp(t, -0.8, 1.75);
  b.line(ss0.x, ss0.y, ss1.x, ss1.y, 1.15, pal.sashShade);
  const sh0 = tp(t, 0.8, 3.55), sh1 = tp(t, 5.2, 3.0);
  b.line(sh0.x, sh0.y, sh1.x, sh1.y, 1.05, pal.sashHi);
}

/** Ragged shoulder mantle/cowl with brass clasp. */
function drawMantle(b: PixBuf, pal: Pal, t: Torso): void {
  const S = t.spine; const ang = torsoAng(t);
  const poly = (pts: Array<[number, number]>, c: RGB): void => {
    b.poly(pts.map(([u, v]) => { const p = tp(t, u, v); return [p.x, p.y] as [number, number]; }), c);
  };
  poly([
    [-4.4, S + 1.0], [-7.2, S - 0.4], [-8.9, S - 3.0], [-8.2, S - 6.6], [-6.6, S - 5.0], [-5.2, S - 7.6],
    [-3.4, S - 5.4], [-1.2, S - 6.8], [0.8, S - 5.0], [3.2, S - 6.4], [4.8, S - 4.4], [7.4, S - 4.9],
    [8.4, S - 2.2], [7.4, S - 0.2], [5.2, S + 0.9], [2.0, S + 1.3], [-1.6, S + 1.4],
  ], pal.cloak);
  // back-side shade
  poly([
    [-4.4, S + 1.0], [-7.2, S - 0.4], [-8.9, S - 3.0], [-8.2, S - 6.6], [-6.6, S - 5.0], [-5.2, S - 7.6],
    [-3.4, S - 5.4], [-3.9, S - 3.0], [-3.2, S - 0.4],
  ], pal.cloakShade);
  // shoulder-ridge highlight
  stroke(b, [[-8.0, S - 1.8], [-6.2, S - 0.2], [-3.0, S + 0.75], [0.6, S + 0.85], [4.2, S + 0.1], [6.9, S - 1.8]]
    .map(([u, v]) => { const p = tp(t, u, v); return [p.x, p.y] as [number, number]; }), 1.35, pal.cloakHi);
  // fold lines
  const la = tp(t, 1.3, S - 0.9), lb = tp(t, 2.8, S - 4.6); b.line(la.x, la.y, lb.x, lb.y, 1.15, pal.cloakShade);
  const ma = tp(t, -3.0, S - 1.7), mb = tp(t, -4.6, S - 5.3); b.line(ma.x, ma.y, mb.x, mb.y, 1.15, pal.cloakShade);
  const na = tp(t, 5.2, S - 1.4), nb = tp(t, 6.3, S - 4.0); b.line(na.x, na.y, nb.x, nb.y, 1.0, pal.cloakShade);
  // brass clasp + short strap
  const cl = tp(t, 4.9, S - 2.3);
  const cl2 = tp(t, 3.0, S - 3.7);
  b.line(cl.x, cl.y, cl2.x, cl2.y, 1.3, pal.leatherShade);
  b.disc(cl.x, cl.y, 1.8, pal.brassShade);
  b.disc(cl.x, cl.y, 1.3, pal.brass);
  b.set(cl.x - 0.7, cl.y - 0.7, pal.brassHi);
  void ang;
}

// ---------------------------------------------------------------------------
// rig drawing — arms
// ---------------------------------------------------------------------------
/** Bare / bandage-wrapped off-hand arm (far arm, smaller fist). */
function drawOffArm(b: PixBuf, pal: Pal, t: Torso, hand: Hand): void {
  const [hx, hy, bend = 1] = hand;
  const sh = tp(t, -2.7, t.spine - 2.6);
  const ik = twoBoneIK(sh, { x: hx, y: hy }, O_UP, O_FORE, bend);
  const elbow = ik.joint; const end = ik.end;
  let dx = end.x - elbow.x, dy = end.y - elbow.y; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
  const dirAng = Math.atan2(dy, dx) / RAD;
  let nx = -dy, ny = dx; if (ny < 0) { nx = -nx; ny = -ny; }
  // ragged bandage ends trailing from the wrist
  const wr = { x: end.x - dx * 2.2, y: end.y - dy * 2.2 };
  const pa = (dirAng + 150) * RAD, pb = (dirAng - 154) * RAD;
  b.line(wr.x + nx * 1.5, wr.y + ny * 1.5, wr.x + nx * 1.5 + Math.cos(pa) * 4.0, wr.y + ny * 1.5 + Math.sin(pa) * 4.0, 1.5, pal.wrapShade);
  b.line(wr.x - nx * 1.4, wr.y - ny * 1.4, wr.x - nx * 1.4 + Math.cos(pb) * 3.5, wr.y - ny * 1.4 + Math.sin(pb) * 3.5, 1.3, pal.wrapShade);
  // upper arm: torn sleeve at shoulder, wrapped toward the elbow
  b.line(sh.x, sh.y, elbow.x, elbow.y, 4.6, pal.tunicShade);
  const mu = { x: lerp(sh.x, elbow.x, 0.5), y: lerp(sh.y, elbow.y, 0.5) };
  b.line(mu.x, mu.y, elbow.x, elbow.y, 4.35, pal.wrapShade);
  offsetLine(b, mu, elbow, -1.3, 1.15, pal.wrap);
  // wrapped forearm
  b.line(elbow.x, elbow.y, wr.x, wr.y, 4.25, pal.wrapShade);
  b.disc(elbow.x, elbow.y, 2.2, pal.wrapShade);
  offsetLine(b, elbow, wr, -1.3, 1.4, pal.wrap);
  for (const tt of [0.34, 0.66, 0.94]) {
    const p = { x: lerp(elbow.x, wr.x, tt), y: lerp(elbow.y, wr.y, tt) };
    b.line(p.x - nx * 1.95, p.y - ny * 1.95, p.x + nx * 1.95, p.y + ny * 1.95, 1.05, pal.wrapShade);
  }
  // fist (smaller than the gauntlet)
  ell(b, end.x + nx * 0.55, end.y + ny * 0.55, 3.25, 3.1, 0, pal.wrapShade);
  ell(b, end.x - dx * 0.25 - nx * 0.3, end.y - dy * 0.25 - ny * 0.3, 2.95, 2.85, 0, pal.wrap);
  const kx = end.x + dx * 1.6, ky = end.y + dy * 1.6;
  b.line(end.x + nx * 2.3 - dx * 0.4, end.y + ny * 2.3 - dy * 0.4, kx + nx * 1.2, ky + ny * 1.2, 1.05, pal.wrapShade);
  b.line(end.x - nx * 1.9 + dx * 1.2, end.y - ny * 1.9 + dy * 1.2, kx - nx * 1.6, ky - ny * 1.6, 1.05, pal.wrapShade);
  b.disc(end.x - dx * 0.9 - nx * 0.9, end.y - dy * 0.9 - ny * 0.9, 1.0, pal.wrapHi);
}

/**
 * Oversized cursed ink-gauntlet arm (near arm). The forearm barrel + fist are ~1.8× the off-hand;
 * glow level 0 = dead dark iron, 1 = soft dim ward, 2 = lit, 3 = blazing with front rim halo.
 */
function drawGauntletArm(b: PixBuf, pal: Pal, t: Torso, hand: Hand, glow: number): void {
  const lv = glow < 0.1 ? 0 : glow < 0.62 ? 1 : glow < 0.9 ? 2 : 3;
  const [hx, hy, bend = 1] = hand;
  const sh = tp(t, 3.0, t.spine - 2.7);
  const ik = twoBoneIK(sh, { x: hx, y: hy }, G_UP, G_FORE, bend);
  const elbow = ik.joint; const end = ik.end;
  let dx = end.x - elbow.x, dy = end.y - elbow.y; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
  const dirAng = Math.atan2(dy, dx) / RAD;
  let nx = -dy, ny = dx; if (ny < 0) { nx = -nx; ny = -ny; }

  // ---- upper arm: torn tunic sleeve + wraps near elbow
  b.line(sh.x, sh.y, elbow.x, elbow.y, 5.4, pal.tunic);
  b.disc(elbow.x, elbow.y, 2.9, pal.tunic);
  offsetLine(b, sh, elbow, 1.6, 1.4, pal.tunicShade);
  offsetLine(b, sh, elbow, -1.5, 1.05, pal.tunicHi);
  {
    const ux = elbow.x - sh.x, uy = elbow.y - sh.y; const ul = Math.hypot(ux, uy) || 1;
    const qx = -uy / ul, qy = ux / ul;
    for (const tt of [0.62, 0.86]) {
      const mx = sh.x + ux * tt, my = sh.y + uy * tt;
      b.line(mx - qx * 2.45, my - qy * 2.45, mx + qx * 2.45, my + qy * 2.45, 1.45, pal.wrapShade);
    }
  }

  // ---- gauntlet forearm: flared cuff → heavy barrel
  const at = (tt: number): Pt => P(elbow.x + (end.x - elbow.x) * tt, elbow.y + (end.y - elbow.y) * tt);
  const g0 = at(0.16), g1 = at(0.86);
  // cuff ring (brass trim behind, iron plate in front)
  const cuffC = at(0.16);
  rrect(b, cuffC.x, cuffC.y, 1.55, 4.5, 1.2, dirAng, pal.brassShade);
  rrect(b, cuffC.x + dx * 0.55, cuffC.y + dy * 0.55, 1.45, 4.15, 1.15, dirAng, pal.gMetal);
  const riv = { x: cuffC.x + nx * 2.6 + dx * 0.2, y: cuffC.y + ny * 2.6 + dy * 0.2 };
  b.disc(riv.x, riv.y, 0.85, pal.brass);
  // barrel
  b.line(g0.x, g0.y, g1.x, g1.y, 7.5, pal.gMetal);
  b.disc(g0.x, g0.y, 3.85, pal.gMetal);
  b.disc(g1.x, g1.y, 3.55, pal.gMetal);
  offsetLine(b, g0, g1, 2.0, 2.0, pal.gMetalShade);
  offsetLine(b, g0, g1, -2.1, 1.25, pal.gMetalHi);
  // cross plate seam near the wrist
  const seamA = at(0.7);
  b.line(seamA.x - nx * 3.2, seamA.y - ny * 3.2, seamA.x + nx * 3.0, seamA.y + ny * 3.0, 1.1, pal.gMetalShade);
  // forearm glow slot
  {
    const a0 = at(0.30), a1 = at(0.74);
    if (lv === 1) {
      b.line(a0.x, a0.y, a1.x, a1.y, 1.05, pal.gEdge);
      const m = at(0.5); b.disc(m.x, m.y, 0.85, pal.gDim);
    } else if (lv === 2) {
      b.line(a0.x, a0.y, a1.x, a1.y, 2.1, pal.gEdge);
      b.line(a0.x, a0.y, a1.x, a1.y, 1.05, pal.gMid);
      const m = at(0.52); b.disc(m.x, m.y, 0.7, pal.gCore);
    } else if (lv === 3) {
      b.line(a0.x, a0.y, a1.x, a1.y, 2.5, pal.gHalo);
      b.line(a0.x, a0.y, a1.x, a1.y, 1.55, pal.gEdge);
      b.line(a0.x, a0.y, a1.x, a1.y, 0.95, pal.gCore);
    }
  }

  // ---- the huge fist
  const fc = end;
  rrect(b, fc.x + dx * 0.25, fc.y + dy * 0.25, 5.15, 4.95, 3.5, dirAng, pal.gMetal);
  // underside shade + upper plane
  rrect(b, fc.x - dx * 0.1 + nx * 1.15, fc.y - dy * 0.1 + ny * 1.15, 4.05, 1.85, 1.5, dirAng, pal.gMetalShade);
  rrect(b, fc.x - dx * 0.45 - nx * 0.95, fc.y - dy * 0.45 - ny * 0.95, 3.85, 2.3, 1.8, dirAng, pal.gMetal);
  // top ridge highlight
  rrect(b, fc.x - nx * 3.55 - dx * 0.25, fc.y - ny * 3.55 - dy * 0.25, 2.4, 0.62, 0.5, dirAng, pal.gMetalHi);
  // knuckle guard band (brass trim + iron plate)
  rrect(b, fc.x + dx * 3.35, fc.y + dy * 3.35, 1.5, 4.4, 0.95, dirAng, pal.brassShade);
  rrect(b, fc.x + dx * 3.55, fc.y + dy * 3.55, 1.2, 4.05, 0.75, dirAng, pal.gMetalHi);
  // rear plate rivets
  b.disc(fc.x - dx * 2.9 - nx * 1.8, fc.y - dy * 2.9 - ny * 1.8, 0.75, pal.brassShade);
  b.disc(fc.x - dx * 2.9 + nx * 1.9, fc.y - dy * 2.9 + ny * 1.9, 0.75, pal.brassShade);
  // glowing knuckle studs
  for (const off of [-2.45, 0, 2.45] as const) {
    const sx = fc.x + dx * 3.6 + nx * off; const sy = fc.y + dy * 3.6 + ny * off;
    if (lv === 0) { b.disc(sx, sy, 0.95, pal.gMetalShade); }
    else if (lv === 1) { b.disc(sx, sy, 0.95, pal.gEdge); if (off === 0) b.disc(sx, sy, 0.45, pal.gMid); }
    else if (lv === 2) { b.disc(sx, sy, 1.1, pal.gEdge); b.disc(sx, sy, 0.62, pal.gMid); if (off === 0) b.disc(sx, sy, 0.3, pal.gCore); }
    else { b.disc(sx, sy, 1.35, pal.gHalo); b.disc(sx, sy, 0.98, pal.gEdge); b.disc(sx, sy, 0.55, pal.gCore); }
  }
  // palm ink-brand sigil
  {
    const bx = fc.x - dx * 1.2 + nx * 0.2; const by = fc.y - dy * 1.2 + ny * 0.2;
    if (lv === 1) { b.disc(bx, by, 1.1, pal.gDim); b.disc(bx, by, 0.5, pal.gEdge); }
    else if (lv === 2) { b.disc(bx, by, 1.3, pal.gEdge); b.disc(bx, by, 0.78, pal.gMid); b.set(bx - 0.5, by - 0.5, pal.gCore); }
    else if (lv === 3) { b.disc(bx, by, 1.55, pal.gEdge); b.disc(bx, by, 0.95, pal.gMid); b.disc(bx, by, 0.5, pal.gCore); }
  }
  // blazing front rim arc (cyan halo edge along the striking face)
  if (lv === 3) {
    const a0 = dirAng - 66, span = 132;
    let prev: Pt | null = null;
    for (let i = 0; i <= 14; i++) {
      const a = (a0 + span * (i / 14)) * RAD;
      const p = P(fc.x + Math.cos(a) * 4.95 + dx * 0.15, fc.y + Math.sin(a) * 4.95 + dy * 0.15);
      if (prev) b.line(prev.x, prev.y, p.x, p.y, 1.25, pal.gEdge);
      prev = p;
    }
    const fa = (a0 + span / 2) * RAD;
    const fpx = fc.x + Math.cos(fa) * 4.95 + dx * 0.15, fpy = fc.y + Math.sin(fa) * 4.95 + dy * 0.15;
    b.disc(fpx, fpy, 1.15, pal.gCore);
  } else if (lv === 2) {
    const fa = dirAng * RAD;
    b.disc(fc.x + Math.cos(fa) * 4.8 + dx * 0.15, fc.y + Math.sin(fa) * 4.8 + dy * 0.15, 0.95, pal.gMid);
  }
}

// ---------------------------------------------------------------------------
// rig drawing — hooded head
// ---------------------------------------------------------------------------
function drawHead(b: PixBuf, pal: Pal, hc: Pt, tiltDeg: number, face: Face): void {
  const L = (x: number, y: number): Pt => { const r = rot(x, y, tiltDeg); return { x: hc.x + r.x, y: hc.y + r.y }; };
  const ln = (x0: number, y0: number, x1: number, y1: number, w: number, col: RGB): void => {
    const a = L(x0, y0); const c = L(x1, y1); b.line(a.x, a.y, c.x, c.y, w, col);
  };
  const el = (x: number, y: number, rx: number, ry: number, col: RGB, angOff = 0): void => {
    const c = L(x, y); ell(b, c.x, c.y, rx, ry, tiltDeg + angOff, col);
  };
  const pg = (pts: Array<[number, number]>, col: RGB): void => {
    b.poly(pts.map(([x, y]) => { const p = L(x, y); return [p.x, p.y] as [number, number]; }), col);
  };
  const arcL = (cx: number, cy: number, rx: number, ry: number, a0: number, span: number, w: number, col: RGB, n = 14): void => {
    let prev: Pt | null = null;
    for (let i = 0; i <= n; i++) {
      const ang = (a0 + span * (i / n)) * RAD;
      const p = L(cx + Math.cos(ang) * rx, cy + Math.sin(ang) * ry);
      if (prev) b.line(prev.x, prev.y, p.x, p.y, w, col);
      prev = p;
    }
  };

  // ---- pointed cowl peak + nape tatters (behind the dome)
  pg([[-6.2, -5.2], [-8.3, -8.0], [-7.5, -10.7], [-5.2, -9.2], [-2.4, -8.6]], pal.cloak);
  pg([[-7.4, 2.2], [-9.3, 5.7], [-7.0, 4.6], [-6.2, 7.3], [-4.5, 5.8], [-4.9, 2.4]], pal.cloakShade);
  ln(-6.6, -7.4, -6.0, -9.6, 0.95, pal.cloakHi);

  // ---- dome (shade silhouette + offset main fill leaves a shade crescent)
  el(-0.6, -0.2, 8.25, 8.7, pal.cloakShade);
  el(0.35, -0.55, 7.75, 8.15, pal.cloak);
  arcL(-0.6, -0.2, 7.2, 7.65, 200, 96, 1.25, pal.cloakHi);
  ln(-6.4, -2.2, -5.0, -5.8, 1.15, pal.cloakShade);
  ln(-7.0, 0.6, -6.0, 3.4, 1.1, pal.cloakShade);

  // ---- hood opening: deep shadow
  el(2.35, 0.55, 5.25, 6.55, pal.faceInk);
  // forehead sliver + nose-side skin (dim, in shadow)
  const dimSkin = shadeRgb(pal.skinShade, 0.26);
  el(3.0, -1.9, 3.45, 1.2, dimSkin, -6);
  el(6.0, 1.55, 0.95, 1.3, dimSkin);

  // ---- bandaged lower face (shadowed wraps with pale ridges)
  el(3.7, 4.05, 4.0, 2.45, shadeRgb(pal.wrapShade, 0.2), 6);
  ln(0.9, 3.25, 6.6, 3.9, 1.1, pal.wrap);
  ln(1.6, 5.0, 6.1, 5.55, 1.0, pal.wrap);
  ln(2.7, 2.4, 4.2, 5.6, 0.9, shadeRgb(pal.wrapShade, 0.5));

  // ---- hood rim framing the face
  arcL(2.35, 0.55, 5.95, 7.05, -68, 128, 1.45, pal.cloak);
  arcL(2.35, 0.55, 5.72, 6.82, -56, 52, 0.95, pal.cloakHi);

  // ---- eyes + brows
  const eyeP = pal.eyePale, iris = pal.iris, glint = pal.glint, brow = pal.brow, dark = pal.faceInk;
  const openEye = (nrx: number, nry: number, frx: number, fry: number, irisR: number): void => {
    el(4.05, 0.42, nrx + 0.34, nry + 0.3, dark);
    el(4.05, 0.42, nrx, nry, eyeP);
    el(4.38, 0.46, irisR, irisR * 1.06, iris);
    el(4.14, 0.14, 0.42, 0.42, glint);
    el(6.7, 0.34, frx + 0.3, fry + 0.28, dark);
    el(6.7, 0.34, frx, fry, eyeP);
    el(6.86, 0.38, irisR * 0.6, irisR * 0.7, iris);
  };
  switch (face) {
    case 'shout':
      openEye(1.85, 1.35, 0.92, 1.2, 0.9);
      ln(1.3, -2.35, 5.75, -1.3, 1.35, brow);
      ln(6.15, -1.6, 8.0, -1.15, 1.05, brow);
      break;
    case 'strain':
      openEye(1.85, 0.6, 0.78, 0.58, 0.52);
      ln(1.2, -2.1, 5.85, -1.3, 1.4, brow);
      ln(6.2, -1.55, 8.1, -1.1, 1.05, brow);
      break;
    case 'hurt':
      // squeezed-shut eyes "<" + raised brows
      ln(1.9, -0.15, 5.5, 0.62, 1.05, eyeP); ln(5.5, 0.62, 1.9, 1.4, 1.05, eyeP);
      ln(7.7, 0.0, 6.0, 0.5, 0.85, eyeP); ln(6.0, 0.5, 7.7, 1.15, 0.85, eyeP);
      ln(1.4, -2.95, 5.5, -2.5, 1.15, brow);
      ln(6.3, -2.6, 8.0, -2.4, 0.95, brow);
      break;
    case 'shock':
      openEye(1.62, 1.62, 0.85, 1.45, 0.6);
      ln(1.4, -3.2, 5.3, -2.9, 1.15, brow);
      ln(6.2, -2.85, 7.95, -2.65, 0.95, brow);
      break;
    case 'ko':
      // X eyes
      ln(2.5, -0.2, 5.4, 1.65, 1.05, eyeP); ln(5.4, -0.2, 2.5, 1.65, 1.05, eyeP);
      ln(6.2, -0.1, 7.8, 1.15, 0.85, eyeP); ln(7.8, -0.1, 6.2, 1.15, 0.85, eyeP);
      ln(1.6, -2.6, 5.4, -2.85, 1.05, brow);
      break;
    default: // focused — level, grim
      openEye(1.68, 0.96, 0.82, 0.9, 0.82);
      ln(1.4, -2.55, 5.75, -1.6, 1.3, brow);
      ln(6.3, -1.85, 8.0, -1.55, 1.0, brow);
      break;
  }
  // subtle brow shadow line under the hood rim
  arcL(2.35, 0.55, 5.5, 6.6, -58, 40, 0.85, dark, 8);
}

// ---------------------------------------------------------------------------
// effects — gauntlet glow / ink arcs / embers / muted dust
// ---------------------------------------------------------------------------
function drawFx(b: PixBuf, pal: Pal, f: Fx): void {
  const { x, y, k } = f; const r = f.r ?? 6; const a = f.a ?? 0; const s = f.s ?? 0;
  switch (k) {
    case 'impact': {
      // contact flare in gauntlet colours: 8 halo rays, 4 hot inner rays, core
      for (let i = 0; i < 8; i++) {
        const ang = (a + i * 45) * RAD;
        const long = i % 2 === 0;
        const r1 = r * (long ? 1.0 : 0.68);
        b.line(x + Math.cos(ang) * r * 0.28, y + Math.sin(ang) * r * 0.28, x + Math.cos(ang) * r1, y + Math.sin(ang) * r1, long ? 1.7 : 1.25, long ? pal.gHalo : pal.gEdge);
      }
      for (let i = 0; i < 4; i++) {
        const ang = (a + 45 + i * 90) * RAD;
        b.line(x + Math.cos(ang) * r * 0.16, y + Math.sin(ang) * r * 0.16, x + Math.cos(ang) * r * 0.72, y + Math.sin(ang) * r * 0.72, 1.8, pal.gMid);
      }
      b.disc(x, y, Math.max(1.6, r * 0.34), pal.gEdge);
      b.disc(x, y, Math.max(1.05, r * 0.21), pal.gCore);
      break;
    }
    case 'slash': {
      // big crescent: halo edge, bright mid, white-hot core, leading flare
      const span = s || 100;
      const dir = span > 0 ? 1 : -1;
      taperedArc(b, x, y, r, a, span, 3.4, pal.gEdge, Math.max(14, Math.round(Math.abs(span) / 6)));
      taperedArc(b, x, y, r - 1.9, a + dir * 4, span * 0.86, 2.0, pal.gMid, 16);
      taperedArc(b, x, y, r - 3.7, a + dir * 9, span * 0.68, 1.05, pal.gCore, 12);
      const ae = (a + span) * RAD;
      const tx = x + Math.cos(ae) * r, ty = y + Math.sin(ae) * r;
      b.disc(tx, ty, 1.9, pal.gEdge);
      b.disc(tx, ty, 1.05, pal.gCore);
      break;
    }
    case 'trail': {
      // speed streak trailing from (x,y) along angle a for r px
      const aR = a * RAD; const dx = Math.cos(aR), dy = Math.sin(aR); const px = -dy, py = dx;
      const lanes: Array<[number, number, number, RGB]> = [[0, 1.0, 2.1, pal.gEdge], [-2.0, 0.74, 1.5, pal.gMid], [2.0, 0.62, 1.35, pal.gHalo]];
      for (const [off, lenK, w, col] of lanes) {
        const ox = x + px * off, oy = y + py * off;
        taperLine(b, ox, oy, ox + dx * r * lenK, oy + dy * r * lenK, w, 0.9, col);
      }
      taperLine(b, x + dx * 0.8, y + dy * 0.8, x + dx * r * 0.5, y + dy * r * 0.5, 1.15, 0.9, pal.gCore, 3);
      break;
    }
    case 'burst': {
      const n = 16;
      for (let i = 0; i < n; i++) {
        const ang = (a + i * (360 / n)) * RAD;
        const long = i % 2 === 0;
        const r0 = r - 5.6;
        const r1 = r - (long ? 0.0 : 2.2);
        const col = long ? (i % 4 === 0 ? pal.gCore : pal.gMid) : pal.gEdge;
        b.line(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0, x + Math.cos(ang) * r1, y + Math.sin(ang) * r1, long ? 2.2 : 1.6, col);
      }
      for (let i = 0; i < 8; i++) {
        const ang = (a + 22.5 + i * 45) * RAD;
        b.disc(x + Math.cos(ang) * (r - 8.8), y + Math.sin(ang) * (r - 8.8), 1.15, i % 2 ? pal.gHalo : pal.gEdge);
      }
      for (let i = 0; i < 8; i++) {
        const ang = (a + i * 45) * RAD;
        b.line(x + Math.cos(ang) * (r - 14.2), y + Math.sin(ang) * (r - 14.2), x + Math.cos(ang) * (r - 11.4), y + Math.sin(ang) * (r - 11.4), 1.5, pal.gEdge);
      }
      break;
    }
    case 'shock': {
      // ground slam burst: jagged rays fanning up/out from the impact point on the floor
      const rays: Array<[number, number, number, RGB]> = [
        [-1.15, -0.55, 1.7, pal.gEdge], [-0.62, -1.0, 2.1, pal.gMid], [0.0, -1.25, 2.3, pal.gCore],
        [0.58, -1.0, 2.1, pal.gMid], [1.12, -0.52, 1.7, pal.gEdge], [-0.9, -0.18, 1.4, pal.gHalo], [0.95, -0.14, 1.4, pal.gHalo],
      ];
      for (const [dxn, dyn, w, col] of rays) {
        b.line(x + dxn * r * 0.22, y + dyn * r * 0.22, x + dxn * r * 0.82, y + dyn * r * 0.82, w, col);
      }
      // floor line dashes
      b.line(x - r * 0.95, y + 1.2, x - r * 0.42, y + 1.2, 1.4, pal.gEdge);
      b.line(x + r * 0.42, y + 1.2, x + r * 0.95, y + 1.2, 1.4, pal.gEdge);
      b.disc(x, y, 1.9, pal.gEdge);
      b.disc(x, y, 1.05, pal.gCore);
      break;
    }
    case 'wave': {
      const span = s || 140;
      taperedArc(b, x, y, r, a, span, 3.0, pal.gHalo, 18);
      taperedArc(b, x, y, r - 1.7, a + span * 0.08, span * 0.84, 2.0, pal.gEdge, 16);
      taperedArc(b, x, y, r - 3.4, a + span * 0.16, span * 0.62, 1.0, pal.gCore, 12);
      const am = (a + span / 2) * RAD;
      b.disc(x + Math.cos(am) * (r + 1.9), y + Math.sin(am) * (r + 1.9), 1.25, pal.gCore);
      break;
    }
    case 'parry': {
      // crisp 4-point star flare
      const aR = a * RAD;
      for (let i = 0; i < 4; i++) {
        const ang = aR + i * (Math.PI / 2);
        const len = i % 2 === 0 ? r : r * 0.72;
        b.line(x, y, x + Math.cos(ang) * len, y + Math.sin(ang) * len, 2.4, pal.gEdge);
        b.line(x, y, x + Math.cos(ang) * len * 0.86, y + Math.sin(ang) * len * 0.86, 1.2, pal.gCore);
      }
      for (let i = 0; i < 4; i++) {
        const ang = aR + Math.PI / 4 + i * (Math.PI / 2);
        b.line(x, y, x + Math.cos(ang) * r * 0.5, y + Math.sin(ang) * r * 0.5, 1.5, pal.gMid);
      }
      b.disc(x, y, r * 0.24, pal.gEdge);
      b.disc(x, y, r * 0.13, pal.gCore);
      b.rect(Math.round(x + r * 0.92), Math.round(y - r * 0.78), 2, 2, pal.gHalo);
      b.rect(Math.round(x - r * 0.98), Math.round(y + r * 0.62), 2, 2, pal.gHalo);
      break;
    }
    case 'spark': {
      b.line(x - r, y, x + r, y, 2.0, pal.gEdge);
      b.line(x, y - r, x, y + r, 2.0, pal.gEdge);
      b.line(x - r * 0.7, y, x + r * 0.7, y, 1.05, pal.gCore);
      b.line(x, y - r * 0.7, x, y + r * 0.7, 1.05, pal.gCore);
      b.disc(x, y, 1.35, pal.gMid);
      b.disc(x, y, 0.68, pal.gCore);
      break;
    }
    case 'ward': {
      // soft dim ward shimmer arcing in front of the raised gauntlet (two tension frames)
      const ph = s ? 1 : 0;
      const arcs: Array<[number, number, number, RGB]> = ph === 0
        ? [[-70, 54, 1.2, pal.gDim], [-8, 46, 1.05, pal.gEdge], [48, 34, 0.95, pal.gDim]]
        : [[-62, 60, 1.2, pal.gEdge], [-2, 50, 1.05, pal.gDim], [54, 36, 0.95, pal.gEdge]];
      for (const [a0, span, w, col] of arcs) arc(b, x, y, r, a0 + a, span, w, col, 12);
      arc(b, x, y, r - 3.8, -34 + ph * 8, 50, 0.95, pal.gDim, 10);
      const motes: Array<[number, number, number, RGB]> = ph === 0
        ? [[0.62, -0.78, 2, pal.gMid], [-0.3, 0.96, 2, pal.gEdge]]
        : [[0.8, -0.6, 2, pal.gMid], [-0.52, 0.86, 2, pal.gEdge], [0.95, 0.3, 2, pal.gHalo]];
      for (const [mx, my, sz, col] of motes) b.rect(Math.round(x + mx * r), Math.round(y + my * r), sz, sz, col);
      break;
    }
    case 'block': {
      // blocked-hit ring fragments + sparks at the point of impact
      for (let i = 0; i < 3; i++) {
        taperedArc(b, x, y, r, a - 78 + i * 60, 42, 2.8, i === 1 ? pal.gMid : pal.gHalo, 10);
      }
      for (let i = 0; i < 4; i++) {
        const ang = (a + 20 + i * 90) * RAD;
        const l1 = r * (i % 2 ? 0.98 : 1.14);
        b.line(x + Math.cos(ang) * r * 0.34, y + Math.sin(ang) * r * 0.34, x + Math.cos(ang) * l1, y + Math.sin(ang) * l1, i % 2 ? 1.5 : 1.95, i % 2 ? pal.gHalo : pal.gMid);
      }
      b.disc(x, y, r * 0.3, pal.gEdge);
      b.disc(x, y, r * 0.16, pal.gCore);
      break;
    }
    case 'hit': {
      // incoming-hit spark: pale bone-white + halo
      for (let i = 0; i < 8; i++) {
        const ang = (a + i * 45) * RAD;
        const long = i % 2 === 0;
        const r1 = r * (long ? 1.0 : 0.66);
        b.line(x + Math.cos(ang) * r * 0.26, y + Math.sin(ang) * r * 0.26, x + Math.cos(ang) * r1, y + Math.sin(ang) * r1, long ? 1.9 : 1.3, long ? pal.wrapHi : pal.gHalo);
      }
      b.disc(x, y, r * 0.32, pal.gHalo);
      b.disc(x, y, r * 0.18, pal.wrapHi);
      break;
    }
    case 'dust': {
      const puffs: Array<[number, number, number]> = [[-r * 0.75, 0.5, r * 0.45], [r * 0.65, 0.7, r * 0.38], [0, 0, r * 0.62]];
      for (const [dx, dy, rr] of puffs) b.disc(x + dx, y + dy + 0.6, rr, pal.dustShade);
      for (const [dx, dy, rr] of puffs) b.disc(x + dx, y + dy, rr - 0.25, pal.dust);
      b.disc(x - r * 0.25, y - r * 0.3, Math.max(0.8, r * 0.2), pal.dustHi);
      break;
    }
    case 'skid': {
      for (let i = 0; i < 3; i++) {
        const yy = y + (i - 1) * 1.9;
        const l = r * (i === 1 ? 1.0 : 0.68);
        b.line(x, yy, x - l, yy + (i - 1) * 0.4, i === 1 ? 1.5 : 1.15, i === 1 ? pal.dust : pal.dustShade);
      }
      break;
    }
    case 'throw': {
      const pts: Array<[number, number]> = [[0, 0], [r * 0.5, -r * 0.3], [r * 0.95, -r * 0.52]];
      for (let i = 0; i < pts.length - 1; i++) {
        b.line(x + pts[i]![0], y + pts[i]![1], x + pts[i + 1]![0], y + pts[i + 1]![1], 1.65 - i * 0.35, i === 0 ? pal.gEdge : pal.gMid);
      }
      const ex = x + r * 1.38, ey = y - r * 0.76;
      b.disc(ex, ey, 2.1, pal.item);
      b.rect(Math.round(ex - 1), Math.round(ey - 2.2), 2, 2, pal.itemHi);
      b.line(ex - 3.0, ey, ex + 3.0, ey, 1.05, pal.itemHi);
      b.line(ex, ey - 3.0, ex, ey + 3.0, 1.05, pal.itemHi);
      break;
    }
    case 'pick': {
      b.line(x - r, y, x + r, y, 1.45, pal.item);
      b.line(x, y - r, x, y + r, 1.45, pal.item);
      b.line(x - r * 0.55, y - r * 0.55, x + r * 0.55, y + r * 0.55, 1.0, pal.itemHi);
      b.line(x + r * 0.55, y - r * 0.55, x - r * 0.55, y + r * 0.55, 1.0, pal.itemHi);
      b.disc(x, y, 1.1, pal.itemHi);
      break;
    }
    case 'ember': {
      b.disc(x, y, r + 0.25, pal.gEdge);
      b.disc(x, y, Math.max(0.6, r * 0.55), pal.gCore);
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// rim-light contour pass (paler cloth on top + back edges so dark-on-dark reads)
// ---------------------------------------------------------------------------
function rimMapEntries(pal: Pal): Array<[RGB, RGB]> {
  return [
    [pal.cloak, pal.cloakHi], [pal.cloakShade, pal.cloak],
    [pal.tunic, pal.tunicHi], [pal.tunicShade, pal.tunic],
    [pal.pants, pal.pantsHi], [pal.pantsShade, pal.pants],
    [pal.leather, pal.leatherHi], [pal.leatherShade, pal.leather],
    [pal.wrapShade, pal.wrap],
  ];
}
function rimContour(b: PixBuf, pal: Pal): void {
  const map = new Map<number, RGB>();
  for (const [from, to] of rimMapEntries(pal)) map.set((from[0] << 16) | (from[1] << 8) | from[2], to);
  const w = b.w, h = b.h;
  const solid = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) solid[i] = b.d[i * 4 + 3]! > 0 ? 1 : 0;
  const edits: Array<[number, number, RGB]> = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x; if (!solid[i]) continue;
      const topOpen = !solid[i - w]; const leftOpen = !solid[i - 1];
      if (!topOpen && !leftOpen) continue;
      const k = i * 4;
      const key = (b.d[k]! << 16) | (b.d[k + 1]! << 8) | b.d[k + 2]!;
      const to = map.get(key); if (to) edits.push([x, y, to]);
    }
  }
  for (const [x, y, c] of edits) b.set(x, y, c);
}

// ---------------------------------------------------------------------------
// frame assembly
// ---------------------------------------------------------------------------
function drawPose(b: PixBuf, pal: Pal, pose: Pose, outline: RGB): void {
  const leanR = pose.lean * RAD;
  const fw = { x: Math.cos(leanR), y: Math.sin(leanR) };
  const up = { x: Math.sin(leanR), y: -Math.cos(leanR) };
  const spine = pose.spine ?? SPINE;
  const t: Torso = { hip: P(pose.hip[0], pose.hip[1]), fw, up, spine };
  const headPull = pose.headPull ?? HEAD_PULL;
  const neck = tp(t, 0, spine);
  const hc = pose.head ? P(pose.head[0], pose.head[1]) : P(neck.x + up.x * headPull, neck.y + up.y * headPull);
  const tilt = pose.tilt ?? pose.lean * 0.45;
  const face: Face = pose.face ?? 'focused';
  const glow = pose.glow ?? 0.72;
  const cloak = resolveCloak(pose.cloak);
  const sash = resolveSash(pose.sash);

  // behind the body
  drawCloak(b, pal, t, cloak);
  if (!pose.sashFront) drawSashTail(b, pal, t, sash);
  if (pose.nearBack) drawGauntletArm(b, pal, t, pose.handF, glow);
  if (!pose.farFront) drawOffArm(b, pal, t, pose.handB);
  // legs: far then near
  drawLeg(b, pal, t, pose.footB, true);
  drawLeg(b, pal, t, pose.footF, false);
  // torso + mantle
  drawTorso(b, pal, t);
  if (pose.sashFront) drawSashTail(b, pal, t, sash);
  drawMantle(b, pal, t);
  // head
  drawHead(b, pal, hc, tilt, face);
  // arms in front: off-hand first, then the gauntlet
  if (pose.farFront) drawOffArm(b, pal, t, pose.handB);
  if (!pose.nearBack) drawGauntletArm(b, pal, t, pose.handF, glow);
  // baked top/back rim light on cloth & leather
  rimContour(b, pal);
  // fx
  if (pose.fx) for (const f of pose.fx) drawFx(b, pal, f);
  // single ink outline pass
  b.outline(outline);
}

const RIN_ANIMS: PixelAnim[] = [
  'idle', 'walk', 'run', 'jump', 'fall', 'land', 'hurt', 'launched', 'down', 'getup', 'death',
  'flip', 'jab', 'cross', 'finisher', 'streak', 'dive', 'guardRaise', 'guard', 'guardHit', 'parry',
  'roll', 'guardBroken', 'pickup', 'burst', 'wave', 'rising', 'slam', 'itemThrow', 'crit',
];

const VARIANTS: SpriteVariant[] = ['rin', 'rin_flow', 'rin_ink'];

export const rinArt: CharacterArtModule = {
  variants: VARIANTS,
  anims: RIN_ANIMS,
  heights: { rin: 88, rin_flow: 88, rin_ink: 88 },
  draw(variant, anim, frame, rim) {
    const buf = new PixBuf(80, 80);
    const pal = paletteFor(variant);
    const poses = POSES[anim] ?? POSES.idle!;
    const pose = poses[Math.max(0, Math.min(poses.length - 1, frame))] ?? poses[0]!;
    drawPose(buf, pal, pose, rim ? pal.rim : pal.ink);
    return buf;
  },
};
