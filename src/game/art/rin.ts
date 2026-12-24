/**
 * Rin — "Neon Courier" chibi brawler (Street / Flow / Ink palette variants).
 *
 * Every frame is rasterised from a small parametric cut-out rig into an 80×80 cell:
 *   - right-facing, ground anchor x=40, planted sole bottoms land on y≈76 (outline 77)
 *   - oversized teal bomber + cream shearling collar + long cream ribbon scarf
 *   - high ponytail with a colour streak, oversized headphones, wrapped fists
 *   - chunky high-top boots, paint canister clipped to the back hip
 * Hard pixels only: PixBuf primitives + rotated pixel-sampled shapes, one 1 px outline pass.
 */
import { PixBuf, twoBoneIK, type RGB } from './kit';
import type { CharacterArtModule, PixelAnim, SpriteVariant } from './types';

// ---------------------------------------------------------------------------
// constants / math
// ---------------------------------------------------------------------------
const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const INK: RGB = [8, 12, 23];
const RIM: RGB = [156, 230, 255];

type RinVariant = 'rin' | 'rin_flow' | 'rin_ink';

interface Pt { x: number; y: number }
const P = (x: number, y: number): Pt => ({ x, y });
function rot(x: number, y: number, deg: number): Pt {
  const a = deg * RAD; const c = Math.cos(a); const s = Math.sin(a);
  return { x: x * c - y * s, y: x * s + y * c };
}
function add(a: Pt, b: Pt): Pt { return { x: a.x + b.x, y: a.y + b.y }; }
function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }
function cubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const m = 1 - t;
  const a = m * m * m; const b = 3 * m * m * t; const c = 3 * m * t * t; const d = t * t * t;
  return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y };
}

// ---------------------------------------------------------------------------
// palettes
// ---------------------------------------------------------------------------
interface Pal {
  ink: RGB; rim: RGB;
  jacket: RGB; jacketShade: RGB; jacketHi: RGB; rib: RGB; sleeveStripe: RGB;
  collar: RGB; collarShade: RGB; collarHi: RGB;
  scarf: RGB; scarfShade: RGB; scarfHi: RGB;
  pants: RGB; pantsShade: RGB; pantsHi: RGB; pantsStripe: RGB;
  boot: RGB; bootShade: RGB; bootHi: RGB; bootStripe: RGB; lace: RGB; sole: RGB;
  wrap: RGB; wrapShade: RGB; wrapHi: RGB; wrapLine: RGB; knuckle: RGB;
  skin: RGB; skinShade: RGB; skinHi: RGB; blush: RGB;
  hair: RGB; hairShade: RGB; hairHi: RGB; hairStreak: RGB; brow: RGB;
  eye: RGB; eyeHi: RGB;
  phoneCup: RGB; phoneShade: RGB; phoneAccent: RGB; phoneBand: RGB; phoneHi: RGB;
  canBody: RGB; canShade: RGB; canCap: RGB; canBand: RGB; canAccent: RGB;
  fx: RGB; fx2: RGB; hot: RGB; ribbonTie: RGB;
}

const STREET: Pal = {
  ink: INK, rim: RIM,
  jacket: [68, 200, 208], jacketShade: [30, 128, 154], jacketHi: [164, 242, 240], rib: [26, 98, 128], sleeveStripe: [247, 236, 206],
  collar: [248, 237, 212], collarShade: [202, 176, 140], collarHi: [255, 252, 240],
  scarf: [249, 239, 216], scarfShade: [201, 174, 136], scarfHi: [255, 252, 242],
  pants: [48, 60, 110], pantsShade: [28, 34, 74], pantsHi: [88, 108, 170], pantsStripe: [245, 108, 146],
  boot: [243, 106, 144], bootShade: [170, 52, 98], bootHi: [255, 168, 194], bootStripe: [255, 236, 226], lace: [255, 248, 236], sole: [252, 246, 236],
  wrap: [246, 240, 228], wrapShade: [196, 184, 172], wrapHi: [255, 253, 244], wrapLine: [152, 136, 144], knuckle: [244, 110, 146],
  skin: [247, 204, 172], skinShade: [210, 152, 126], skinHi: [255, 230, 204], blush: [243, 156, 148],
  hair: [42, 48, 100], hairShade: [23, 27, 62], hairHi: [98, 118, 204], hairStreak: [86, 220, 236], brow: [26, 30, 66],
  eye: [76, 220, 238], eyeHi: [198, 252, 255],
  phoneBand: [34, 40, 82], phoneCup: [251, 243, 228], phoneShade: [194, 176, 156], phoneAccent: [244, 110, 146], phoneHi: [160, 236, 242],
  canBody: [238, 232, 220], canShade: [166, 156, 160], canCap: [54, 62, 98], canBand: [244, 110, 146], canAccent: [68, 200, 208],
  fx: [255, 222, 128], fx2: [130, 236, 246], hot: [255, 252, 240], ribbonTie: [244, 110, 146],
};

const FLOW: Pal = {
  ink: INK, rim: RIM,
  jacket: [96, 222, 180], jacketShade: [38, 142, 130], jacketHi: [192, 252, 226], rib: [24, 102, 110], sleeveStripe: [228, 252, 240],
  collar: [226, 249, 236], collarShade: [158, 212, 190], collarHi: [251, 255, 252],
  scarf: [230, 251, 240], scarfShade: [160, 216, 194], scarfHi: [255, 255, 255],
  pants: [42, 64, 120], pantsShade: [24, 38, 86], pantsHi: [82, 122, 184], pantsStripe: [122, 226, 240],
  boot: [52, 146, 226], bootShade: [24, 86, 166], bootHi: [132, 208, 255], bootStripe: [206, 248, 246], lace: [236, 252, 254], sole: [238, 250, 252],
  wrap: [240, 246, 240], wrapShade: [184, 198, 194], wrapHi: [252, 255, 250], wrapLine: [132, 152, 154], knuckle: [86, 218, 238],
  skin: [247, 202, 170], skinShade: [208, 150, 124], skinHi: [255, 228, 202], blush: [242, 152, 150],
  hair: [38, 52, 106], hairShade: [20, 28, 66], hairHi: [92, 132, 212], hairStreak: [142, 250, 224], brow: [24, 32, 72],
  eye: [86, 238, 206], eyeHi: [208, 255, 242],
  phoneBand: [30, 50, 92], phoneCup: [247, 251, 245], phoneShade: [178, 194, 192], phoneAccent: [86, 218, 238], phoneHi: [148, 240, 228],
  canBody: [238, 247, 245], canShade: [158, 178, 184], canCap: [38, 74, 120], canBand: [86, 218, 238], canAccent: [96, 222, 180],
  fx: [178, 252, 240], fx2: [150, 226, 255], hot: [255, 255, 255], ribbonTie: [86, 218, 238],
};

const INK_PAL: Pal = {
  ink: INK, rim: RIM,
  jacket: [228, 98, 152], jacketShade: [150, 46, 106], jacketHi: [255, 170, 202], rib: [110, 32, 86], sleeveStripe: [247, 214, 140],
  collar: [247, 216, 142], collarShade: [196, 148, 72], collarHi: [255, 244, 200],
  scarf: [248, 220, 150], scarfShade: [196, 150, 76], scarfHi: [255, 246, 208],
  pants: [54, 48, 108], pantsShade: [30, 26, 72], pantsHi: [98, 86, 160], pantsStripe: [247, 214, 140],
  boot: [46, 40, 92], bootShade: [24, 20, 60], bootHi: [112, 98, 176], bootStripe: [247, 214, 140], lace: [247, 214, 140], sole: [248, 222, 152],
  wrap: [250, 236, 216], wrapShade: [198, 174, 158], wrapHi: [255, 250, 240], wrapLine: [150, 124, 130], knuckle: [247, 214, 140],
  skin: [246, 200, 170], skinShade: [208, 150, 124], skinHi: [255, 226, 200], blush: [238, 142, 152],
  hair: [48, 40, 98], hairShade: [26, 20, 62], hairHi: [122, 102, 206], hairStreak: [252, 216, 134], brow: [28, 22, 68],
  eye: [252, 204, 120], eyeHi: [255, 244, 190],
  phoneBand: [40, 34, 82], phoneCup: [250, 232, 210], phoneShade: [196, 170, 158], phoneAccent: [247, 214, 140], phoneHi: [156, 136, 216],
  canBody: [60, 52, 112], canShade: [34, 28, 74], canCap: [247, 214, 140], canBand: [247, 214, 140], canAccent: [238, 106, 162],
  fx: [255, 222, 150], fx2: [255, 162, 204], hot: [255, 248, 232], ribbonTie: [247, 214, 140],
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

/** Line parallel to a→c, pushed off by `off` px toward screen-down, for baked shade strips. */
function offsetLine(b: PixBuf, a: Pt, c: Pt, off: number, w: number, color: RGB): void {
  const dx = c.x - a.x; const dy = c.y - a.y; const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len; let ny = dx / len;
  if (ny < 0) { nx = -nx; ny = -ny; }
  b.line(a.x + nx * off, a.y + ny * off, c.x + nx * off, c.y + ny * off, w, color);
}

function taperedArc(b: PixBuf, cx: number, cy: number, r: number, a0: number, span: number, wMax: number, color: RGB, n = 16): void {
  let prev: Pt | null = null; let prevW = 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = (a0 + span * t) * RAD;
    const p = P(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    const w = Math.max(0.9, wMax * Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.62));
    if (prev) b.line(prev.x, prev.y, p.x, p.y, (w + prevW) / 2, color);
    prev = p; prevW = w;
  }
}

// ---------------------------------------------------------------------------
// pose model
// ---------------------------------------------------------------------------
type FootTuple = [x: number, y: number, ang?: number, bend?: 1 | -1];
type HandTuple = [x: number, y: number, bend?: 1 | -1];
type ScarfTuple = [ang?: number, len?: number, amp?: number, waves?: number, phase?: number, droop?: number];
type Face = 'normal' | 'shout' | 'strain' | 'hurt' | 'shock' | 'ko';

type FxKind = 'impact' | 'parry' | 'slash' | 'wave' | 'spinArc' | 'burst' | 'shock' | 'dust' | 'streak' | 'trail' | 'rising' | 'throw' | 'spark';
interface Fx { k: FxKind; x: number; y: number; r?: number; a?: number }
const fx = (k: FxKind, x: number, y: number, r?: number, a?: number): Fx => (r === undefined ? { k, x, y } : a === undefined ? { k, x, y, r } : { k, x, y, r, a });

interface Pose {
  hip: [number, number];
  lean: number;            // torso lean in degrees (+ = forward / right)
  spine?: number;          // hip → neck length (default 17.2)
  tilt?: number;           // absolute head-feature rotation (default lean * 0.38)
  headPull?: number;       // neck → head-centre distance (default 10.0)
  head?: [number, number]; // explicit head-centre override (unused when omitted)
  footF: FootTuple;        // near leg: ankle x, y, boot angle, knee bend
  footB: FootTuple;        // far leg
  handF: HandTuple;        // near arm: fist x, y, elbow bend
  handB: HandTuple;        // far arm
  nearBack?: boolean;
  farFront?: boolean;
  face?: Face;
  pony?: [dx: number, dy: number, lift?: number];
  scarf?: ScarfTuple;
  scarfFront?: boolean;
  noCan?: boolean;
  fx?: Fx[];
}

function mk(
  hip: [number, number], lean: number,
  footF: FootTuple, footB: FootTuple,
  handF: HandTuple, handB: HandTuple,
  extra: Partial<Pose> = {},
): Pose {
  return { hip, lean, footF, footB, handF, handB, ...extra };
}

// ---------------------------------------------------------------------------
// pose library — every frame is authored deliberately
// ---------------------------------------------------------------------------
const POSES: Partial<Record<PixelAnim, Pose[]>> = {};

// ---- idle (4): soft breathing loop, ribbon + ponytail drift -----------------
POSES.idle = [
  mk([40, 53.0], 0, [48.2, 69], [32.6, 69], [48.9, 53.0], [34.8, 52.6], { scarf: [197, 25, 3.0, 1.25, 0.0, 7.0], pony: [-15, 8.5, 0.2], tilt: 0 }),
  mk([40, 52.4], -1, [48.2, 69], [32.6, 69], [49.2, 52.4], [34.6, 51.9], { scarf: [198, 25.5, 3.1, 1.25, 0.95, 6.4], pony: [-15.8, 7.8, 0.9], tilt: -2 }),
  mk([40, 52.8], 0, [48.2, 69], [32.6, 69], [48.7, 52.9], [35.0, 52.4], { scarf: [196, 25, 3.0, 1.25, 1.9, 7.1], pony: [-14.3, 9.1, 0.5], tilt: 1 }),
  mk([40, 53.2], 0.8, [48.2, 69], [32.6, 69], [48.6, 53.6], [35.1, 53.0], { scarf: [195, 24.5, 2.9, 1.25, 2.85, 6.7], pony: [-15.2, 8.8, 0.6], tilt: 2 }),
];
// (foot targets at y=69 give sole bottom y≈76.7 → outline row 77)

// ---- walk (6): confident courier strut -------------------------------------
POSES.walk = [
  mk([40.0, 52.7], 7, [52.5, 68.0, -10], [30.5, 66.9, 12], [32.5, 50.4], [49.0, 47.0], { farFront: true, scarf: [185, 26.5, 3.1, 1.45, 0.0, 4.5], pony: [-15, 3.5, 1.5], tilt: 4 }),
  mk([40.7, 54.0], 8, [50.5, 69, 0], [32.2, 65.6, 22], [34.6, 52.4], [48.4, 48.3], { farFront: true, scarf: [188, 26, 3.0, 1.4, 1.05, 5.2], pony: [-14, 5.2, 0.6], tilt: 4 }),
  mk([40.2, 52.3], 7, [41.8, 69, 0], [38.6, 63.6, 18], [39.2, 52.4], [46.2, 50.2], { farFront: true, scarf: [186, 26, 3.0, 1.4, 2.1, 4.6], pony: [-14.6, 5.0, 0.9], tilt: 3 }),
  mk([40.0, 52.7], 7, [31.5, 66.9, 12], [50.5, 68.0, -10], [50.2, 47.2], [33.6, 50.6], { scarf: [185, 26.5, 3.1, 1.45, 3.14, 4.5], pony: [-15.2, 3.8, 1.3], tilt: 4 }),
  mk([40.7, 54.0], 8, [33.6, 65.6, 22], [51.0, 69, 0], [48.4, 48.8], [35.0, 52.2], { scarf: [188, 26, 3.0, 1.4, 4.19, 5.2], pony: [-14.2, 5.4, 0.5], tilt: 4 }),
  mk([40.2, 52.3], 7, [41.0, 63.6, 18], [41.8, 69, 0], [45.4, 51.7], [36.0, 51.0], { scarf: [186, 26, 3.0, 1.4, 5.24, 4.6], pony: [-14.6, 5.0, 0.9], tilt: 3 }),
];

// ---- run (6): forward lean, big strides, flight frames, scarf + pony whip ---
POSES.run = [
  mk([39.0, 53.0], 22, [51.5, 68.5, -8], [26.0, 61.0, 55], [35.5, 49.0], [52.5, 41.0], { farFront: true, scarf: [186, 30, 3.4, 1.7, 0.2, 1.5], pony: [-21, 1.5, 3], tilt: 9, face: 'normal' }),
  mk([39.5, 54.3], 24, [46.5, 68.8, 4], [45.5, 63.0, 25], [38.0, 51.5], [52.8, 43.0], { farFront: true, scarf: [184, 29, 3.0, 1.6, 1.25, 2.5], pony: [-21, 3.0, 2], tilt: 10, face: 'normal' }),
  mk([39.0, 51.2], 21, [51.0, 64.0, -14], [27.5, 61.5, 45], [40.5, 51.5], [50.0, 45.0], { farFront: true, scarf: [183, 30, 3.6, 1.8, 2.3, 0.0], pony: [-22, 0.5, 4], tilt: 9, face: 'normal' }),
  mk([39.0, 53.0], 22, [51.5, 68.5, -8], [25.0, 60.5, 52], [55.2, 42.8], [31.5, 48.8], { scarf: [185, 30, 3.4, 1.7, 3.35, 1.5], pony: [-21, 2.0, 3], tilt: 9, face: 'normal' }),
  mk([39.5, 54.3], 24, [46.5, 68.8, 4], [45.5, 63.0, 25], [51.5, 44.2], [35.5, 50.5], { scarf: [184, 29, 3.0, 1.6, 4.4, 2.5], pony: [-21, 3.0, 2], tilt: 10, face: 'normal' }),
  mk([39.0, 51.2], 21, [51.0, 64.0, -14], [27.5, 61.8, 48], [50.5, 45.5], [37.0, 51.0], { scarf: [183, 30, 3.6, 1.8, 5.45, 0.0], pony: [-22, 0.5, 4], tilt: 9, face: 'normal' }),
];

// ---- jump / fall / land -----------------------------------------------------
POSES.jump = [
  mk([40, 46.5], 10, [48, 53.5, 26], [35, 56.5, 45, 1], [53.5, 27.5], [30.0, 31.5], { scarf: [205, 23, 3.0, 1.4, 0.5, 9.5], pony: [-12, 11, -1], tilt: 2, face: 'shout' }),
];
POSES.fall = [
  mk([40, 47.5], -5, [50, 62.5, -15], [32.5, 63, 10], [54, 26], [22, 31], { scarf: [193, 21, 3.2, 1.5, 0.8, -6], pony: [-12, 0, 2.8], tilt: -3, face: 'shout' }),
];
POSES.land = [
  mk([40, 59.5], 14, [52, 69, 0], [31, 69, 0], [55.5, 55.5], [31.5, 54.5], {
    scarf: [200, 25, 3.2, 1.4, 0.2, 3], pony: [-14, 3, 2], tilt: 10, face: 'strain',
    fx: [fx('dust', 25.5, 74.2, 4.4), fx('dust', 59.0, 74.2, 4.6)],
  }),
];

// ---- hurt / launched --------------------------------------------------------
POSES.hurt = [
  mk([39, 53.5], -20, [47, 69, 0], [28, 67.9, 8], [49.5, 39.5], [43.5, 34.5], { farFront: true, scarf: [176, 19, 3.6, 1.5, 0.3, -2], pony: [-14, -3, 4], tilt: -18, face: 'hurt', fx: [fx('impact', 52, 30, 5, 15)] }),
];
POSES.launched = [
  mk([44, 49], -62, [60, 55, -25], [54, 63, 25], [40, 28.5], [20, 50], { scarf: [175, 16, 3.2, 1.5, 0.6, 0], pony: [5, -8, 3], tilt: -35, face: 'hurt', fx: [fx('trail', 65, 49, 7, 0)] }),
];

// ---- down (2): sprawled on her back, head to the left -----------------------
POSES.down = [
  mk([46.5, 65.4], -82, [62.5, 65.8, -30], [59.0, 66.2, -18], [41.2, 59.6], [34.5, 49.8], {
    scarf: [177, 19.5, 2.5, 1.2, 0.2, 0.0], scarfFront: true, pony: [-4, 7.0, 1], tilt: -82, face: 'ko', noCan: true,
  }),
  mk([46.5, 64.8], -82, [62.5, 67.2, -28], [59.0, 67.7, -18], [40.5, 62.2], [34.0, 52.5], {
    scarf: [179, 20.5, 2.3, 1.2, 1.6, 0.3], scarfFront: true, pony: [-4, 8.0, 1], tilt: -82, face: 'ko', noCan: true,
  }),
];

// ---- getup (2): kneel push-up → guard stance --------------------------------
POSES.getup = [
  mk([39, 63.0], 22, [48.5, 69, 0], [27.2, 67.4, 12], [47.5, 64.0], [40.0, 61.0], {
    scarf: [198, 24, 3.0, 1.3, 0.6, 5], pony: [-14, 7, 0], tilt: 12, face: 'strain',
  }),
  mk([40, 55.0], 8, [47.5, 69, 0], [34, 69, 0], [52.0, 45.5], [46.5, 48.5], {
    farFront: true, scarf: [192, 25, 3.0, 1.3, 1.8, 4], pony: [-13.5, 7.5, 0.5], tilt: 4, face: 'normal',
  }),
];

// ---- death (6): snap → tumble → tumble → bounce → collapse → laid out -------
POSES.death = [
  mk([38.5, 52.5], -26, [48, 69, 0], [27.5, 65.5, 26], [45.5, 28.5], [21.5, 33.5], {
    scarf: [158, 16, 2.8, 1.5, 0.2, -2], pony: [-8, -5, 3], tilt: -24, face: 'hurt', fx: [fx('impact', 50, 29, 5.5, 10)],
  }),
  mk([46.5, 46], -70, [61, 52, -35], [54, 59.5, 15], [38, 26.5], [19, 47.5], {
    scarf: [198, 17, 3.0, 1.5, 0.5, -2], pony: [7, -8, 3], tilt: -60, face: 'ko', fx: [fx('trail', 66, 46, 7, 0)],
  }),
  mk([45, 49.5], -118, [57, 37, -65], [59, 44, -40], [24, 45], [44, 62], {
    farFront: true, scarf: [200, 17, 3.0, 1.4, 1.0, -1], pony: [-4, -7, 2], tilt: -105, face: 'ko',
  }),
  mk([46.5, 64.2], -84, [62, 58.0, -50], [59, 55.0, -45], [39, 50.5], [31, 52.5], {
    scarf: [176, 19, 2.4, 1.2, 0.2, 0.8], scarfFront: true, pony: [-5, 8, 2], tilt: -84, face: 'ko', noCan: true,
    fx: [fx('dust', 27, 72.5, 4.0), fx('dust', 62.5, 72.8, 4.0)],
  }),
  mk([46.5, 64.8], -84, [63.5, 67.3, -26], [59.5, 67.8, -14], [41, 61.5], [33, 55.5], {
    scarf: [177, 19, 2.4, 1.2, 1.0, 0.8], scarfFront: true, pony: [-5, 8.2, 1.5], tilt: -84, face: 'ko', noCan: true,
  }),
  mk([46.5, 64.8], -84, [63.5, 67.3, -28], [59.5, 67.8, -14], [40.5, 63.2], [28.5, 50.5], {
    scarf: [178, 19, 2.4, 1.2, 1.8, 0.8], scarfFront: true, pony: [-5, 8.5, 1], tilt: -84, face: 'ko', noCan: true,
  }),
];

// ---- flip (4): forward tuck somersault (double jump) ------------------------
POSES.flip = [
  mk([33.2, 47.2], 65, [40, 58.5, 40], [35, 59.5, 50], [50.5, 53.5], [48.5, 50.5], {
    spine: 15, headPull: 9, farFront: true, scarf: [195, 22, 3.2, 1.5, 0.4, 2], pony: [-14, -6, 2], tilt: 50, face: 'strain',
    fx: [fx('spinArc', 40, 44, 27, 170)],
  }),
  mk([36.25, 36.5], 150, [43, 45.5, 40], [37.5, 45.0, 50], [48.5, 45.5], [53.5, 48.5], {
    spine: 15, headPull: 9, farFront: true, scarf: [25, 21, 3.0, 1.5, 1.2, 3], pony: [8, -10, 3], tilt: 135, face: 'strain',
    fx: [fx('spinArc', 40, 43, 27, 260)],
  }),
  mk([46.5, 39.25], 240, [42, 50, 40], [46, 48.5, 35], [43, 45.5], [45.5, 48.5], {
    spine: 15, headPull: 9, farFront: true, scarf: [235, 22, 3.2, 1.5, 1.8, -3], pony: [-9, -5, 2], tilt: 225, face: 'strain',
    fx: [fx('spinArc', 40, 43, 27, 350)],
  }),
  mk([44.8, 49.75], 320, [48, 68, 0], [38, 65.5, 18], [52, 42.5], [22.5, 38.5], {
    spine: 16, headPull: 9.5, scarf: [200, 23, 3.2, 1.4, 2.4, 5], pony: [-12, 8, 1], tilt: 330, face: 'normal',
    fx: [fx('spinArc', 40, 46, 28, 80)],
  }),
];

// ---- jab (3): lead-hand straight --------------------------------------------
POSES.jab = [
  mk([40, 53.5], 6, [48, 69, 0], [34, 69, 0], [50.5, 41.5], [48.0, 45.5], { farFront: true, scarf: [196, 24, 3.0, 1.3, 0.0, 5.5], pony: [-13, 7.5, 0.5], tilt: 4, face: 'normal' }),
  mk([42.5, 52.8], 14, [49.5, 69, 0], [34.5, 67.6, 12], [63.0, 38.5], [36.5, 45.5], { scarf: [198, 22, 3.0, 1.4, 0.8, 4.0], pony: [-16, 7, 1.0], tilt: 10, face: 'shout', fx: [fx('impact', 70.5, 38.2, 4.5, 10)] }),
  mk([41, 53.2], 8, [48.5, 69, 0], [34.5, 68.5, 6], [55.0, 41.5], [46.5, 45.5], { farFront: true, scarf: [196, 24, 3.0, 1.3, 1.8, 5.0], pony: [-13.5, 7.5, 0.5], tilt: 6, face: 'normal' }),
];

// ---- cross (3): far-hand power straight with torso rotation ------------------
POSES.cross = [
  mk([39.5, 53.8], 4, [47.5, 69, 0], [34, 69, 4], [50.5, 42.5], [30.0, 45.5], { scarf: [198, 24, 3.0, 1.3, 0.0, 6], pony: [-12.5, 8, 0.2], tilt: 2, face: 'normal' }),
  mk([43, 52.5], 18, [50, 69, 0], [35.5, 66.9, 18], [41.5, 46.5], [59.0, 38.0], { scarf: [200, 22, 3.2, 1.4, 0.8, 3.5], pony: [-16, 6, 1.2], tilt: 14, face: 'shout', fx: [fx('impact', 67.5, 37.5, 5.0, 15)] }),
  mk([41.5, 53.0], 10, [49, 69, 0], [34.5, 68.4, 8], [48.5, 45.5], [51.5, 42.5], { farFront: true, scarf: [197, 24, 3.0, 1.3, 1.8, 5.0], pony: [-13.5, 7.5, 0.5], tilt: 7, face: 'normal' }),
];

// ---- finisher (4): coil → launching chest-high side kick → follow-through → recover
POSES.finisher = [
  mk([37.5, 55.0], -6, [45, 56.5, -15], [33.5, 69, 0], [31.0, 46.5], [45.0, 38.5], { nearBack: true, farFront: true, scarf: [196, 24, 3.0, 1.3, 0.0, 5], pony: [-13, 8, 0], tilt: -4, face: 'strain' }),
  mk([36.5, 53.0], -16, [55.2, 46.8, -30], [35.5, 69, 0], [23.0, 42.0], [43.5, 38.5], { farFront: true, scarf: [190, 19, 3.0, 1.5, 0.8, 3], pony: [-15, 4, 2], tilt: -14, face: 'shout', fx: [fx('impact', 71.0, 45.0, 4.8, 20), fx('streak', 63, 56, 12)] }),
  mk([37, 52.8], -18, [55.4, 45.8, -34], [36, 69, 0], [23.5, 36.5], [42.0, 36.0], { farFront: true, scarf: [188, 20, 3.2, 1.5, 1.9, 3], pony: [-16, 2, 2.6], tilt: -16, face: 'shout', fx: [fx('impact', 72.0, 41.5, 4.2, 35), fx('streak', 60, 55, 10)] }),
  mk([40, 53.2], 4, [50, 66, -10], [36, 69, 0], [51.0, 43.5], [45.0, 46.0], { farFront: true, scarf: [196, 24, 3.0, 1.3, 3.0, 5.0], pony: [-13, 8, 0.5], tilt: 4, face: 'normal' }),
];

// ---- streak (4): shoulder-first dashing ram --------------------------------
POSES.streak = [
  mk([39, 53.5], 32, [52, 68.5, -8], [25.5, 60, 45], [55.5, 37.5], [32.5, 44.5], { scarf: [184, 30, 3.4, 1.7, 0.3, 1.5], pony: [-22, 1, 3], tilt: 16, face: 'strain', fx: [fx('streak', 24, 44, 16), fx('streak', 20, 58, 11)] }),
  mk([42, 53.0], 30, [54, 69, 0], [27.5, 61, 42], [64.0, 39.5], [33.5, 45.5], { scarf: [183, 30, 3.6, 1.7, 1.2, 0.5], pony: [-22, -1, 3.5], tilt: 15, face: 'shout', fx: [fx('impact', 70.5, 39.2, 4.2, 10), fx('streak', 26, 40, 16), fx('streak', 22, 56, 12)] }),
  mk([43, 52.5], 26, [50.5, 69, 4], [29.5, 62.5, 40], [63.0, 46.5], [37.0, 48.5], { scarf: [185, 29, 3.4, 1.7, 2.1, 1.5], pony: [-21, 2.5, 3], tilt: 14, face: 'shout', fx: [fx('streak', 30, 42, 15), fx('streak', 26, 57, 10)] }),
  mk([40, 55.0], 12, [52.5, 69, 0], [33, 69, 0], [56.0, 48.0], [31.0, 49.0], { scarf: [192, 26, 3.2, 1.5, 3.0, 3.5], pony: [-15, 5, 1.5], tilt: 8, face: 'normal', fx: [fx('dust', 57, 74.2, 3.8), fx('dust', 27, 74.2, 3.6), fx('streak', 30, 66, 12)] }),
];

// ---- dive (2): airborne downward kick --------------------------------------
POSES.dive = [
  mk([41, 44], -26, [57, 55, 60], [33.5, 55.5, 62, 1], [47.5, 25.5], [18.5, 32.0], { scarf: [195, 19, 3.2, 1.5, 0.4, -3], pony: [-9, -3, 1], tilt: -20, face: 'shout', fx: [fx('rising', 17, 50, 8)] }),
  mk([41.5, 46.5], -22, [58.2, 57.4, 56], [35.0, 57.0, 68, 1], [48.5, 27.5], [20.0, 34.0], { scarf: [194, 20, 3.2, 1.5, 1.6, -2], pony: [-8, -2, 1], tilt: -16, face: 'shout', fx: [fx('rising', 18, 53, 8)] }),
];

// ---- guard (2): high crossed-forearm guard ---------------------------------
POSES.guard = [
  mk([39.5, 54.8], 8, [47.5, 69, 0], [33.5, 69, 0], [47.8, 41.0], [51.2, 41.6], { farFront: true, scarf: [198, 24, 3.0, 1.3, 0.0, 5], pony: [-13, 8, 0.3], tilt: 6, face: 'normal' }),
  mk([39.3, 55.3], 9.5, [47.5, 69, 0], [33.5, 69, 0], [48.2, 42.0], [51.5, 42.3], { farFront: true, scarf: [199, 24, 3.0, 1.3, 1.6, 5.5], pony: [-13.6, 8.4, 0.2], tilt: 8, face: 'normal' }),
];

// ---- parry (2): snapped rising forearm deflect + bright spark --------------
POSES.parry = [
  mk([40, 54.0], 6, [48, 69, 0], [34, 69, 0], [55.5, 34.5], [46.0, 43.0], { farFront: true, scarf: [197, 24, 3.0, 1.3, 0.2, 5.5], pony: [-13, 8, 0.5], tilt: 2, face: 'normal', fx: [fx('parry', 62.5, 29.5, 6.0)] }),
  mk([40.2, 53.6], 4, [48, 69, 0], [34, 69, 0], [56.0, 42.5], [45.0, 45.0], { farFront: true, scarf: [197, 24.5, 3.0, 1.3, 1.5, 5.5], pony: [-13.5, 7.5, 0.5], tilt: 3, face: 'normal', fx: [fx('spark', 61.5, 36.5, 2.6)] }),
];

// ---- roll (4): tight curled dodge roll --------------------------------------
POSES.roll = [
  mk([38.0, 57.0], 80, [37.0, 65.0, 25], [34.0, 62.5, 35], [50.5, 64.5], [50.0, 59.5], { spine: 11, headPull: 6.2, farFront: true, tilt: 70, face: 'strain', scarf: [195, 22, 3.0, 1.5, 0.4, 1], pony: [-12, -6, 2], noCan: true, fx: [fx('dust', 25, 73.0, 4.0)] }),
  mk([40.5, 43.6], 170, [37.0, 50.6, 30], [44.5, 50.0, 15], [44.0, 54.0], [48.5, 54.0], { spine: 11, headPull: 6.2, farFront: true, tilt: 160, face: 'strain', scarf: [335, 21, 3.0, 1.5, 1.2, 0], pony: [5, -12, 2], noCan: true, fx: [fx('spinArc', 41, 50, 24.5, 190)] }),
  mk([44.0, 51.24], 265, [46.5, 42.0, -20], [50.0, 47.5, -10], [43.5, 47.5], [43.0, 53.0], { spine: 11, headPull: 6.2, farFront: true, tilt: 250, face: 'strain', scarf: [292, 22, 3.0, 1.5, 2.6, 0], pony: [-4, -11, 2], noCan: true, fx: [fx('spinArc', 40, 51, 26, 120)] }),
  mk([41, 57.0], -15, [49.5, 69, 0], [34, 69, 0], [51.0, 49.5], [25.5, 50.0], { spine: 15, headPull: 9, tilt: -6, face: 'normal', scarf: [195, 23, 3.0, 1.4, 3.2, 4], pony: [-14, 7, 0.5], fx: [fx('dust', 28, 74.0, 4.0), fx('dust', 58.5, 74.0, 4.2)] }),
];

// ---- guardBroken (3): guard blown open → wide stagger → wobble catch --------
POSES.guardBroken = [
  mk([39.5, 54.2], -10, [47.5, 69, 0], [33, 69, 0], [52.5, 35.0], [20.5, 42.0], { scarf: [180, 23, 3.6, 1.5, 0.2, 0], pony: [-15, -2, 3], tilt: -10, face: 'shock', fx: [fx('impact', 56.5, 36.5, 5.2, 20)] }),
  mk([37.5, 54.5], -18, [48.5, 65.5, -14], [32.5, 69, 4], [45.5, 28.5], [17.5, 37.0], { scarf: [176, 19, 3.8, 1.5, 1.0, -1], pony: [-15, -4, 4], tilt: -18, face: 'shock' }),
  mk([39.5, 54.8], 6, [49, 69, 0], [33.5, 69, 0], [55.0, 49.5], [26.0, 48.5], { scarf: [194, 24, 3.0, 1.3, 1.9, 5], pony: [-13, 8, 0.5], tilt: 8, face: 'strain' }),
];

// ---- pickup (4): bend → grab at ground → lift → stand holding ----------------
POSES.pickup = [
  mk([40, 56.5], 16, [48, 69, 0], [34, 69, 0], [53.0, 56.5], [35.0, 54.0], { scarf: [197, 24, 3.0, 1.3, 0.0, 5.5], pony: [-14, 6.5, 0.5], tilt: 11, face: 'normal' }),
  mk([39.5, 62.5], 28, [48.5, 69, 0], [32.5, 69, 0], [54.0, 65.0], [44.0, 60.5], { scarf: [200, 23, 3.0, 1.3, 0.8, 3], pony: [-14, 6, 1], tilt: 25, face: 'normal', fx: [fx('spark', 59.5, 66.0, 3.2)] }),
  mk([39.5, 59.0], 20, [48, 69, 0], [33.5, 69, 0], [56.5, 50.5], [46.5, 55.5], { scarf: [198, 24, 3.0, 1.3, 1.6, 5], pony: [-13.5, 7.5, 0.5], tilt: 14, face: 'normal' }),
  mk([40, 54.0], 6, [47.5, 69, 0], [34.5, 69, 0], [51.5, 46.5], [37.5, 51.5], { scarf: [196, 24, 3.0, 1.3, 2.6, 5.5], pony: [-13, 8, 0.5], tilt: 4, face: 'normal' }),
];

// ---- burst (4): coil → radial blast → pulse hold → settle --------------------
POSES.burst = [
  mk([40, 58.5], 16, [48, 69, 0], [33, 69, 0], [49.5, 49.5], [48.5, 48.5], { farFront: true, scarf: [200, 22, 2.8, 1.3, 0.0, 5], pony: [-13, 8, 0.2], tilt: 19, face: 'strain' }),
  mk([40, 51.0], -4, [48, 69, 0], [32, 69, 0], [52.5, 27.5], [24.0, 29.0], { spine: 17.5, scarf: [172, 23, 3.8, 1.5, 0.4, -5], pony: [-12, -7, 3], tilt: -8, face: 'shout', fx: [fx('burst', 40, 43, 28, 0)] }),
  mk([40, 50.8], -2, [46.5, 69, 0], [33.5, 69, 0], [52.5, 25.8], [25.5, 27.5], { spine: 17.5, scarf: [170, 23, 4.0, 1.6, 1.8, -6], pony: [-13, -8, 3.5], tilt: -10, face: 'shout', fx: [fx('burst', 40, 42, 32, 15)] }),
  mk([40, 53.8], 4, [47.5, 69, 0], [34, 69, 0], [52.0, 45.0], [31.0, 45.0], { scarf: [194, 24, 3.0, 1.3, 2.8, 5.5], pony: [-13, 8, 0.5], tilt: 2, face: 'normal' }),
];

// ---- wave (3): brush-back windup → forward sweep → high follow-through ------
POSES.wave = [
  mk([38.8, 54.0], -8, [47.5, 69, 0], [33.5, 69, 0], [29.5, 48.5], [46.0, 42.0], { farFront: true, scarf: [192, 25, 3.2, 1.4, 0.0, 4.5], pony: [-14, 5, 1.5], tilt: -6, face: 'normal' }),
  mk([41.5, 53.0], 15, [49.5, 69, 0], [34.5, 68.6, 6], [61.5, 44.0], [33.0, 45.5], { scarf: [200, 23, 3.4, 1.5, 1.0, 3.5], pony: [-15, 6, 1.5], tilt: 12, face: 'shout', fx: [fx('wave', 44, 42, 24, -50)] }),
  mk([41, 53.4], 10, [49, 69, 0], [34.5, 69, 4], [56.5, 31.5], [36.0, 49.0], { scarf: [197, 24, 3.2, 1.4, 2.0, 4.5], pony: [-14, 7, 0.8], tilt: 4, face: 'shout', fx: [fx('wave', 48, 34, 20, -100)] }),
];

// ---- rising (2): low coil → rising uppercut leap ----------------------------
POSES.rising = [
  mk([40, 59.5], 14, [49.5, 69, 0], [33, 69, 0], [37.5, 56.5], [50.5, 47.5], { farFront: true, scarf: [200, 23, 3.0, 1.3, 0.0, 4], pony: [-14, 6, 1], tilt: 14, face: 'strain' }),
  mk([39, 47.0], 6, [48, 58.5, 32], [34.5, 61.0, 45], [54.5, 24.8], [29.0, 42.0], { scarf: [205, 25, 3.0, 1.4, 0.5, 9], pony: [-11, 11, -2], tilt: 8, face: 'shout', fx: [fx('rising', 32, 67, 10), fx('spark', 61.0, 20.5, 3.0)] }),
];

// ---- slam (4): overhead hammer windup → ground slam → low hold → recovery ---
POSES.slam = [
  mk([39.5, 53.5], -8, [47, 69, 0], [33.5, 69, 0], [34.5, 26.0], [27.0, 28.5], { farFront: true, scarf: [194, 24, 3.2, 1.4, 0.2, 3], pony: [-13, -3, 3], tilt: -6, face: 'strain' }),
  mk([40, 64.2], 40, [50, 69, 0], [31.5, 69, 0], [56.5, 68.9], [48.8, 65.8], {
    farFront: true, scarf: [198, 21, 3.0, 1.5, 0.6, -2], pony: [-13, -7, 2], tilt: 32, face: 'shout',
    fx: [fx('shock', 63.5, 74.0, 8.0), fx('dust', 70.6, 73.2, 3.0), fx('dust', 42.8, 73.8, 3.0)],
  }),
  mk([40, 64.4], 41, [50, 69, 0], [31.5, 69, 0], [56.4, 69.2], [48.5, 66.0], {
    farFront: true, scarf: [200, 20, 3.0, 1.5, 1.6, -1], pony: [-13.5, -5, 2.5], tilt: 34, face: 'strain',
    fx: [fx('shock', 64.0, 74.0, 5.0), fx('dust', 70.6, 73.3, 2.8), fx('dust', 42.6, 73.8, 2.8)],
  }),
  mk([40.5, 57.5], 22, [48, 69, 0], [33.5, 69, 0], [54.5, 56.5], [47.0, 54.5], { scarf: [197, 24, 3.0, 1.3, 2.6, 4.5], pony: [-13.5, 7.5, 0.5], tilt: 14, face: 'normal' }),
];

// ---- itemThrow (2): cocked windup → forward hurl ----------------------------
POSES.itemThrow = [
  mk([38.5, 54.0], -12, [46.5, 69, 0], [32.5, 69, 0], [26.5, 38.0], [44.5, 42.5], { farFront: true, scarf: [190, 25, 3.4, 1.5, 0.0, 4], pony: [-14, 4, 2], tilt: -10, face: 'normal' }),
  mk([42, 53.0], 18, [51, 69, 0], [35.5, 67.4, 14], [63.0, 44.5], [32.0, 46.5], { scarf: [200, 22, 3.2, 1.5, 0.8, 3], pony: [-16, 5.5, 1.2], tilt: 14, face: 'shout', fx: [fx('throw', 65.5, 35.5, 5, 0)] }),
];

// ---- crit (5): coil → windup → airborne mid-spin → sweeping strike → settle -
POSES.crit = [
  mk([39.5, 56.5], 14, [48, 69, 0], [33.5, 69, 0], [49.0, 49.0], [47.0, 50.5], { farFront: true, scarf: [200, 22, 2.8, 1.3, 0.0, 5], pony: [-13, 8, 0.3], tilt: 15, face: 'strain' }),
  mk([39, 53.5], -6, [47.5, 69, 0], [33, 69, 4], [29.0, 35.5], [46.0, 42.5], { farFront: true, scarf: [192, 25, 3.4, 1.5, 0.5, 4], pony: [-14, 4, 2], tilt: -8, face: 'strain' }),
  mk([38.11, 43.55], 140, [52.0, 39.5, -25], [41.0, 55.5, 35], [55.0, 58.5], [37.0, 52.0], {
    spine: 15, headPull: 8, tilt: 130, face: 'shout', scarf: [342, 18, 3.2, 1.6, 1.0, -1], pony: [6, -12, 2],
    fx: [fx('spinArc', 42, 48, 29, 185)],
  }),
  mk([40.5, 53.0], 16, [50.5, 69, 0], [33, 67.6, 6], [61.5, 42.5], [29.5, 43.5], {
    scarf: [198, 21, 3.4, 1.5, 2.2, 2.5], pony: [-17, 4.5, 1.5], tilt: 12, face: 'shout',
    fx: [fx('slash', 44, 42, 26, -55), fx('spark', 68.0, 24.5, 2.8)],
  }),
  mk([40, 53.4], 6, [48.5, 69, 0], [34, 69, 0], [53.0, 45.5], [45.5, 47.5], { farFront: true, scarf: [196, 24, 3.0, 1.3, 3.2, 5], pony: [-13.5, 7.5, 0.5], tilt: 4, face: 'normal' }),
];

// ---------------------------------------------------------------------------
// rig drawing
// ---------------------------------------------------------------------------
interface Torso { hip: Pt; fw: Pt; up: Pt; spine: number }
function tp(t: Torso, u: number, v: number): Pt {
  return { x: t.hip.x + t.fw.x * u + t.up.x * v, y: t.hip.y + t.fw.y * u + t.up.y * v };
}
function torsoAng(t: Torso): number { return Math.atan2(t.fw.y, t.fw.x) / RAD; }

function drawCanister(b: PixBuf, pal: Pal, t: Torso): void {
  const ang = torsoAng(t);
  const body = tp(t, -10.6, 4.0);
  rrect(b, body.x, body.y, 3.25, 4.1, 1.2, ang, pal.canBody);
  const shadeP = tp(t, -12.5, 4.0);
  rrect(b, shadeP.x, shadeP.y, 1.4, 3.9, 0.9, ang, pal.canShade);
  const hl0 = tp(t, -8.4, 6.2), hl1 = tp(t, -8.4, 7.9);
  b.line(hl0.x, hl0.y, hl1.x, hl1.y, 1.1, pal.collarHi);
  const band = tp(t, -10.6, 4.2);
  rrect(b, band.x, band.y, 3.35, 1.35, 0.5, ang, pal.canBand);
  const acc = tp(t, -9.6, 4.2);
  rrect(b, acc.x, acc.y, 0.7, 1.15, 0.3, ang, pal.canAccent);
  const cap = tp(t, -10.6, 8.95);
  rrect(b, cap.x, cap.y, 2.5, 0.95, 0.6, ang, pal.canCap);
  const noz = tp(t, -10.6, 10.2);
  rrect(b, noz.x, noz.y, 1.25, 0.65, 0.4, ang, pal.canCap);
  // clip strap looping toward the belt
  const s0 = tp(t, -8.1, 8.2), s1 = tp(t, -6.4, 7.4);
  b.line(s0.x, s0.y, s1.x, s1.y, 1.2, pal.canShade);
}

function drawTorso(b: PixBuf, pal: Pal, t: Torso, noCan?: boolean): void {
  const S = t.spine;
  const ang = torsoAng(t);
  if (!noCan) drawCanister(b, pal, t);

  const body: Array<[number, number]> = [
    [-7.9, -1.1], [-9.1, 0.08 * S], [-10.0, 0.30 * S], [-10.4, 0.55 * S], [-9.9, 0.76 * S], [-8.4, 0.91 * S], [-5.8, S - 0.3],
    [-2.6, S + 0.9], [2.4, S + 0.9], [5.5, S + 0.2], [7.9, S - 2.0], [9.5, 0.72 * S], [10.2, 0.57 * S],
    [10.4, 0.37 * S], [9.8, 0.16 * S], [9.0, 0.03 * S], [8.0, -1.1],
  ];
  b.poly(body.map(([u, v]) => { const p = tp(t, u, v); return [p.x, p.y] as [number, number]; }), pal.jacket);

  // baked back shade
  const back: Array<[number, number]> = [
    [-7.6, -0.9], [-9.1, 0.08 * S], [-10.0, 0.30 * S], [-10.4, 0.55 * S], [-9.9, 0.76 * S], [-8.4, 0.91 * S],
    [-5.8, S - 0.3], [-4.0, S - 1.8], [-5.2, 0.74 * S], [-6.3, 0.53 * S], [-6.8, 0.30 * S], [-6.3, 0.09 * S],
  ];
  b.poly(back.map(([u, v]) => { const p = tp(t, u, v); return [p.x, p.y] as [number, number]; }), pal.jacketShade);

  // front highlight facet
  const h0 = tp(t, 7.6, 0.74 * S), h1 = tp(t, 9.1, 0.52 * S);
  b.line(h0.x, h0.y, h1.x, h1.y, 1.8, pal.jacketHi);
  const h2 = tp(t, 5.6, 0.86 * S), h3 = tp(t, 7.0, 0.82 * S);
  b.line(h2.x, h2.y, h3.x, h3.y, 1.3, pal.jacketHi);

  // ribbed bomber hem
  const hem = tp(t, 0.0, -0.05);
  rrect(b, hem.x, hem.y, 8.35, 1.6, 1.1, ang, pal.rib);
  const ribDark = shadeRgb(pal.rib, 0.35);
  for (const u of [-5.6, -2.8, 0, 2.8, 5.6]) {
    const a = tp(t, u, -1.25), c = tp(t, u, 1.05);
    b.line(a.x, a.y, c.x, c.y, 0.95, ribDark);
  }

  // zipper + pull tab
  const z0 = tp(t, 4.9, 1.7), z1 = tp(t, 5.9, S - 1.7);
  b.line(z0.x, z0.y, z1.x, z1.y, 1.25, pal.sleeveStripe);
  const pull = tp(t, 5.78, 0.66 * S);
  rrect(b, pull.x, pull.y, 1.35, 1.75, 0.65, ang, pal.knuckle);
  const pullHi = tp(t, 5.95, 0.66 * S + 0.7);
  rrect(b, pullHi.x, pullHi.y, 0.55, 0.6, 0.25, ang, pal.hot);

  // slanted pocket welt
  const p0 = tp(t, 1.6, 0.25 * S), p1 = tp(t, 5.0, 0.34 * S);
  b.line(p0.x, p0.y, p1.x, p1.y, 1.35, pal.jacketShade);

  // courier badge patch on chest
  const badge = tp(t, 6.9, 0.74 * S);
  rrect(b, badge.x, badge.y, 1.65, 1.5, 0.6, ang, pal.collar);
  const badgeDot = tp(t, 7.1, 0.74 * S);
  rrect(b, badgeDot.x, badgeDot.y, 0.8, 0.8, 0.25, ang, pal.phoneAccent);
}

function shadeRgb(c: RGB, t: number, toward: RGB = INK): RGB {
  return [Math.round(c[0] + (toward[0] - c[0]) * t), Math.round(c[1] + (toward[1] - c[1]) * t), Math.round(c[2] + (toward[2] - c[2]) * t)];
}

function drawCollar(b: PixBuf, pal: Pal, t: Torso): void {
  const S = t.spine;
  const bumps: Array<[number, number, number]> = [
    [-7.8, S - 2.0, 2.7], [-7.4, S + 0.5, 2.75], [-4.4, S + 1.0, 2.9], [-0.8, S + 1.3, 3.1],
    [2.8, S + 1.2, 3.0], [6.0, S + 0.4, 2.9], [8.0, S - 1.8, 2.6],
    [-4.6, S - 1.7, 2.7], [3.8, S - 1.5, 2.7],
  ];
  // shearling shadow under-layer
  for (const [u, v, r] of bumps) {
    const c = tp(t, u, v - 0.85);
    ell(b, c.x, c.y, r + 0.35, r + 0.25, 0, pal.collarShade);
  }
  for (const [u, v, r] of bumps) {
    const c = tp(t, u, v);
    ell(b, c.x, c.y, r, r - 0.05, 0, pal.collar);
  }
  // fluffy curls: highlight kisses + a few shade commas
  for (let i = 0; i < bumps.length; i++) {
    const [u, v, r] = bumps[i]!;
    const c = tp(t, u - 0.55, v + 0.6);
    ell(b, c.x, c.y, r * 0.36, r * 0.3, 0, pal.collarHi);
    if (i % 2 === 0) {
      const c2 = tp(t, u + 0.8, v - 0.9);
      ell(b, c2.x, c2.y, r * 0.3, r * 0.26, 0, pal.collarShade);
    }
  }
  // scarf wrap around the neck + knot on the back shoulder
  const band = tp(t, 2.4, S + 0.35);
  ell(b, band.x, band.y, 6.0, 2.15, torsoAng(t), pal.scarf);
  const bHi0 = tp(t, -0.6, S + 1.15), bHi1 = tp(t, 5.4, S + 0.25);
  b.line(bHi0.x, bHi0.y, bHi1.x, bHi1.y, 1.0, pal.scarfHi);
  const bSh0 = tp(t, -1.0, S - 0.35), bSh1 = tp(t, 6.6, S - 0.85);
  b.line(bSh0.x, bSh0.y, bSh1.x, bSh1.y, 1.15, pal.scarfShade);
  const knot = tp(t, -6.9, S - 0.2);
  ell(b, knot.x, knot.y, 2.7, 2.5, 0, pal.scarfShade);
  const knot2 = tp(t, -7.3, S + 0.25);
  ell(b, knot2.x, knot2.y, 2.0, 1.85, 0, pal.scarf);
  const tieA = tp(t, -8.4, S + 1.3), tieB = tp(t, -6.4, S - 0.9);
  b.line(tieA.x, tieA.y, tieB.x, tieB.y, 1.15, pal.ribbonTie);
}

function drawLeg(b: PixBuf, pal: Pal, t: Torso, foot: FootTuple, far: boolean): void {
  const fx0 = foot[0], fy0 = foot[1]; const ang = foot[2] ?? 0; const bend = foot[3] ?? -1;
  const hipJ = tp(t, far ? -1.7 : 1.7, -0.4);
  const ik = twoBoneIK(hipJ, { x: fx0, y: fy0 }, 9.8, 9.2, bend);
  const knee = ik.joint; const ankle = ik.end;
  const main = far ? pal.pantsShade : pal.pants;
  const dark = far ? shadeRgb(pal.pantsShade, 0.3) : pal.pantsShade;
  const light = far ? pal.pants : pal.pantsHi;

  b.line(hipJ.x, hipJ.y, knee.x, knee.y, 6.7, main);
  b.disc(knee.x, knee.y, 3.45, main);
  b.line(knee.x, knee.y, ankle.x, ankle.y, 5.8, main);
  if (far) {
    offsetLine(b, hipJ, knee, -1.6, 1.2, light);
    offsetLine(b, knee, ankle, -1.4, 1.1, light);
  } else {
    offsetLine(b, hipJ, knee, 1.9, 1.7, dark);
    offsetLine(b, knee, ankle, 1.7, 1.5, dark);
  }
  // sporty knee pad on the near leg (darker on far leg)
  const padAng = Math.atan2(ankle.y - knee.y, ankle.x - knee.x) / RAD;
  const kp = { x: knee.x + (far ? -0.2 : 0.9), y: knee.y + 0.3 };
  ell(b, kp.x, kp.y, 2.05, 2.25, padAng, far ? shadeRgb(pal.pantsStripe, 0.3) : pal.pantsStripe);
  if (!far) ell(b, kp.x - 0.6, kp.y - 0.7, 0.85, 0.8, padAng, pal.pantsHi);

  drawBoot(b, pal, ankle.x, ankle.y, ang, far);
}

function drawBoot(b: PixBuf, pal: Pal, ax: number, ay: number, angDeg: number, far: boolean): void {
  const a = angDeg * RAD; const ca = Math.cos(a); const sa = Math.sin(a);
  const bp = (p: number, q: number): Pt => ({ x: ax + p * ca - q * sa, y: ay + p * sa + q * ca });
  const upper = far ? pal.bootShade : pal.boot;
  const upperDk = far ? shadeRgb(pal.bootShade, 0.28) : pal.bootShade;
  const upperHi = far ? pal.boot : pal.bootHi;
  const stripe = far ? shadeRgb(pal.bootStripe, 0.25) : pal.bootStripe;
  const lace = far ? shadeRgb(pal.lace, 0.25) : pal.lace;
  const sole = far ? shadeRgb(pal.sole, 0.22) : pal.sole;
  const cuff = far ? pal.collarShade : pal.collar;

  const rr = (p: number, q: number, hw: number, hh: number, rad: number, col: RGB): void => {
    const c = bp(p, q); rrect(b, c.x, c.y, hw, hh, rad, angDeg, col);
  };
  const ln = (p0: number, q0: number, p1: number, q1: number, w: number, col: RGB): void => {
    const c0 = bp(p0, q0); const c1 = bp(p1, q1); b.line(c0.x, c0.y, c1.x, c1.y, w, col);
  };

  // chunky high-top silhouette
  rr(-1.5, -0.7, 3.5, 5.4, 1.9, upper);        // ankle shaft
  rr(1.9, 1.5, 4.3, 3.2, 2.1, upper);          // instep
  rr(5.0, 1.7, 5.1, 3.4, 2.7, upper);          // toe box
  // collar cuff (shearling padding) + accent line
  rr(-1.5, -5.4, 3.35, 1.25, 1.1, cuff);
  rr(-1.5, -5.4, 1.25, 0.55, 0.45, stripe);
  // heel counter shade
  rr(-3.3, 0.8, 1.65, 4.0, 1.0, upperDk);
  // upper highlight
  rr(5.2, 0.4, 2.5, 1.0, 0.9, upperHi);
  // sporty side stripe
  ln(-4.2, 1.2, 1.8, 2.3, 1.8, stripe);
  ln(1.8, 2.3, 4.0, 0.3, 1.8, stripe);
  // cream toe cap
  rr(7.7, 3.0, 2.6, 2.4, 1.9, sole);
  // laces
  ln(2.6, -2.5, 3.9, 0.1, 1.3, lace);
  ln(4.1, -2.0, 5.4, 0.6, 1.3, lace);
  // thick white sole
  rr(2.2, 6.15, 8.0, 1.55, 1.3, sole);
  // sole tread notches
  ln(-2.0, 6.5, 5.6, 6.5, 0.9, shadeRgb(sole, 0.16));
}

function drawFist(b: PixBuf, pal: Pal, cx: number, cy: number, armAng: number, far: boolean): void {
  const base = far ? pal.wrapShade : pal.wrap;
  const hi = far ? pal.wrap : pal.wrapHi;
  const lineC = far ? shadeRgb(pal.wrapLine, 0.25) : pal.wrapLine;
  const a = armAng * RAD; const ca = Math.cos(a); const sa = Math.sin(a);
  const lp = (p: number, q: number): Pt => ({ x: cx + p * ca - q * sa, y: cy + p * sa + q * ca });

  ell(b, cx, cy, 5.25, 5.25, 0, base);
  const h = lp(-1.1, -1.2);
  ell(b, h.x, h.y, 3.1, 3.0, 0, hi);
  // cross-wrap bandage creases
  const w1a = lp(-4.2, -0.7), w1b = lp(4.2, -1.7);
  b.line(w1a.x, w1a.y, w1b.x, w1b.y, 1.05, lineC);
  const w2a = lp(-3.9, 2.1), w2b = lp(3.9, 0.95);
  b.line(w2a.x, w2a.y, w2b.x, w2b.y, 1.05, lineC);
  const w3a = lp(-0.4, -3.9), w3b = lp(0.7, -1.75);
  b.line(w3a.x, w3a.y, w3b.x, w3b.y, 1.0, lineC);
  // knuckle guard accent
  const k = lp(2.6, -3.1);
  rrect(b, k.x, k.y, 1.65, 0.95, 0.45, armAng, far ? shadeRgb(pal.knuckle, 0.2) : pal.knuckle);
}

function drawArm(b: PixBuf, pal: Pal, t: Torso, hand: HandTuple, far: boolean): void {
  const hx = hand[0], hy = hand[1]; const bend = hand[2] ?? 1;
  const sh = tp(t, far ? -2.8 : 3.0, t.spine - (far ? 3.0 : 3.2));
  const ik = twoBoneIK(sh, { x: hx, y: hy }, 7.6, 7.2, bend);
  const elbow = ik.joint; const end = ik.end;
  let dx = end.x - elbow.x; let dy = end.y - elbow.y; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
  const wrist = { x: end.x - dx * 2.0, y: end.y - dy * 2.0 };
  const sleeve = far ? pal.jacketShade : pal.jacket;
  const hi = far ? pal.jacket : pal.jacketHi;
  const dk = far ? shadeRgb(pal.jacketShade, 0.3) : pal.jacketShade;
  const stripe = far ? shadeRgb(pal.sleeveStripe, 0.25) : pal.sleeveStripe;
  const cuff = far ? pal.collarShade : pal.collar;

  b.line(sh.x, sh.y, elbow.x, elbow.y, 6.8, sleeve);
  b.disc(sh.x, sh.y, 3.8, sleeve);
  b.disc(elbow.x, elbow.y, 3.55, sleeve);
  b.line(elbow.x, elbow.y, wrist.x, wrist.y, 6.5, sleeve);
  // baked shading + seam (separates the sleeve from the jacket) + highlight ridge
  offsetLine(b, sh, elbow, 1.95, 1.5, dk);
  offsetLine(b, elbow, wrist, 1.85, 1.4, dk);
  offsetLine(b, sh, elbow, -2.85, 1.05, dk);
  offsetLine(b, sh, elbow, -1.3, 1.25, hi);
  offsetLine(b, elbow, wrist, -2.75, 1.0, dk);
  offsetLine(b, elbow, wrist, -1.3, 1.2, hi);
  // varsity stripe band on upper sleeve
  const ul = Math.hypot(elbow.x - sh.x, elbow.y - sh.y) || 1;
  const nxp = -(elbow.y - sh.y) / ul; const nyp = (elbow.x - sh.x) / ul;
  const mx = lerp(sh.x, elbow.x, 0.55); const my = lerp(sh.y, elbow.y, 0.55);
  b.line(mx - nxp * 3.2, my - nyp * 3.2, mx + nxp * 3.2, my + nyp * 3.2, 1.9, stripe);
  // cream bomber cuff ring just before the fist
  const cf = { x: end.x - dx * 2.75, y: end.y - dy * 2.75 };
  ell(b, cf.x, cf.y, 3.65, 2.1, Math.atan2(dy, dx) / RAD, cuff);
  const cfS = { x: cf.x + dx * 0.7, y: cf.y + dy * 0.7 + 0.6 };
  ell(b, cfS.x, cfS.y, 3.0, 1.0, Math.atan2(dy, dx) / RAD, far ? pal.collarShade : pal.collarShade);

  drawFist(b, pal, end.x, end.y, Math.atan2(dy, dx) / RAD, far);
}

interface ScarfSpec { ang: number; len: number; amp: number; waves: number; phase: number; droop: number }
function resolveScarf(s?: ScarfTuple): ScarfSpec {
  return {
    ang: s?.[0] ?? 197, len: s?.[1] ?? 25, amp: s?.[2] ?? 3.0,
    waves: s?.[3] ?? 1.25, phase: s?.[4] ?? 0, droop: s?.[5] ?? 7,
  };
}

function drawScarf(b: PixBuf, pal: Pal, t: Torso, spec: ScarfSpec): void {
  const root = tp(t, -6.2, t.spine - 1.2);
  const ribbons: Array<{ ang: number; len: number; amp: number; waves: number; phase: number; droop: number; w0: number; w1: number; col: RGB; hi: RGB | null }> = [
    { ang: spec.ang + 25, len: spec.len * 0.78, amp: spec.amp * 0.9, waves: spec.waves * 1.08, phase: spec.phase + 1.55, droop: spec.droop * 0.85 + 1.2, w0: 3.05, w1: 1.7, col: pal.scarfShade, hi: null },
    { ang: spec.ang, len: spec.len, amp: spec.amp, waves: spec.waves, phase: spec.phase, droop: spec.droop, w0: 3.75, w1: 2.0, col: pal.scarf, hi: pal.scarfHi },
  ];
  for (const rb of ribbons) {
    const a = rb.ang * RAD; const dx = Math.cos(a); const dy = Math.sin(a);
    const px = -dy; const py = dx;
    const N = 16;
    let prev: Pt | null = null;
    for (let i = 0; i <= N; i++) {
      const tt = i / N;
      const env = Math.min(1, tt * 2.4);
      const wav = rb.amp * Math.sin(tt * rb.waves * TAU + rb.phase) * env;
      const p = P(
        root.x + dx * rb.len * tt + px * wav,
        root.y + dy * rb.len * tt + py * wav + rb.droop * tt * tt,
      );
      const w = lerp(rb.w0, rb.w1, Math.pow(tt, 0.8));
      if (prev) b.line(prev.x, prev.y, p.x, p.y, w, rb.col);
      else b.disc(p.x, p.y, w * 0.5, rb.col);
      prev = p;
    }
    // silky highlight along the upper edge of the main ribbon
    if (rb.hi) {
      let hp: Pt | null = null;
      for (let i = 0; i <= N; i++) {
        const tt = 0.1 + 0.62 * (i / N);
        const env = Math.min(1, tt * 2.4);
        const wav = rb.amp * Math.sin(tt * rb.waves * TAU + rb.phase) * env;
        const edge = lerp(rb.w0, rb.w1, Math.pow(tt, 0.8)) * 0.26;
        // pick the side closer to screen-up
        const sgn = py > 0 ? -1 : 1;
        const p = P(
          root.x + dx * rb.len * tt + px * (wav + sgn * edge),
          root.y + dy * rb.len * tt + py * (wav + sgn * edge) + rb.droop * tt * tt,
        );
        if (hp) b.line(hp.x, hp.y, p.x, p.y, 1.0, rb.hi);
        hp = p;
      }
    }
  }
  // knot tuck at the ribbon origin
  ell(b, root.x, root.y, 3.1, 2.8, 0, pal.scarfShade);
  ell(b, root.x - 0.4, root.y - 0.4, 2.1, 1.9, 0, pal.scarf);
}

// ---------------------------------------------------------------------------
// head
// ---------------------------------------------------------------------------
function drawHead(b: PixBuf, pal: Pal, hc: Pt, tiltDeg: number, pose: Pose, face: Face): void {
  const L = (x: number, y: number): Pt => { const r = rot(x, y, tiltDeg); return { x: hc.x + r.x, y: hc.y + r.y }; };
  const ln = (x0: number, y0: number, x1: number, y1: number, w: number, col: RGB): void => {
    const a = L(x0, y0); const c = L(x1, y1); b.line(a.x, a.y, c.x, c.y, w, col);
  };
  const el = (x: number, y: number, rx: number, ry: number, col: RGB): void => {
    const c = L(x, y); ell(b, c.x, c.y, rx, ry, tiltDeg, col);
  };
  const pg = (pts: Array<[number, number]>, col: RGB): void => {
    b.poly(pts.map(([x, y]) => { const p = L(x, y); return [p.x, p.y] as [number, number]; }), col);
  };

  const white: RGB = [252, 252, 248];
  const mouthDark: RGB = [118, 34, 52];
  const tongue: RGB = [232, 122, 130];

  // ---- high ponytail (behind head) ----
  const pony = pose.pony ?? [-13, 8, 0];
  const pdx = pony[0], pdy = pony[1], plift = pony[2] ?? 0;
  const root = L(-4.3, -8.7);
  const tip = { x: root.x + pdx, y: root.y + pdy };
  const c1 = { x: root.x + pdx * 0.16, y: root.y + pdy * 0.08 - 6.9 - plift };
  const c2 = { x: root.x + pdx * 0.78, y: root.y + pdy * 0.42 - 2.1 - plift * 0.65 };
  const ponyW = (tt: number): number => lerp(6.1, 1.5, Math.pow(tt, 0.84));
  {
    const N = 14;
    let prev = cubic(root, c1, c2, tip, 0);
    for (let i = 1; i <= N; i++) {
      const tt = i / N;
      const p = cubic(root, c1, c2, tip, tt);
      const w = ponyW(tt);
      b.line(prev.x, prev.y, p.x, p.y, w, pal.hair);
      prev = p;
    }
    // tip tuft
    ell(b, tip.x, tip.y, 1.6, 1.6, 0, pal.hair);
    // highlight + colour streak along the tail, offset to the upper side of the curve
    const hiPts: Pt[] = []; const stPts: Pt[] = [];
    for (let i = 0; i <= 12; i++) {
      const tt = lerp(0.16, 0.72, i / 12);
      const p = cubic(root, c1, c2, tip, tt);
      const q = cubic(root, c1, c2, tip, Math.min(1, tt + 0.03));
      let nx = -(q.y - p.y); let ny = q.x - p.x; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      if (ny > 0) { nx = -nx; ny = -ny; }
      const off = ponyW(tt) * 0.25;
      hiPts.push(P(p.x + nx * off, p.y + ny * off));
    }
    for (let i = 0; i <= 8; i++) {
      const tt = lerp(0.5, 0.9, i / 8);
      const p = cubic(root, c1, c2, tip, tt);
      const q = cubic(root, c1, c2, tip, Math.min(1, tt + 0.03));
      let nx = -(q.y - p.y); let ny = q.x - p.x; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      if (ny > 0) { nx = -nx; ny = -ny; }
      const off = ponyW(tt) * 0.22;
      stPts.push(P(p.x + nx * off, p.y + ny * off));
    }
    stroke(b, hiPts.map((p) => [p.x, p.y] as [number, number]), 1.7, pal.hairHi);
    stroke(b, stPts.map((p) => [p.x, p.y] as [number, number]), 1.6, pal.hairStreak);
    // hair tie
    const tie = cubic(root, c1, c2, tip, 0.23);
    const tie2 = cubic(root, c1, c2, tip, 0.29);
    let tx = -(tie2.y - tie.y); let ty = tie2.x - tie.x; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    b.line(tie.x - tx * 3.1, tie.y - ty * 3.1, tie.x + tx * 3.1, tie.y + ty * 3.1, 2.2, pal.ribbonTie);
    const tieH = { x: tie.x - 0.8, y: tie.y - 0.8 };
    b.disc(tieH.x - tx * 1.2, tieH.y - ty * 1.2, 0.7, pal.collarHi);
  }

  // ---- hair back mass ----
  el(-0.8, -1.0, 11.75, 11.4, pal.hair);
  // nape spikes
  pg([[-10.4, 4.4], [-12.1, 8.4], [-8.4, 9.0], [-6.4, 10.6], [-5.0, 8.2]], pal.hair);
  el(-9.1, 4.9, 2.2, 3.3, pal.hairShade);

  // ---- face ----
  el(1.0, 1.1, 9.4, 9.25, pal.skin);
  // soft jaw shade on the far-left chin edge
  el(-4.9, 6.6, 2.2, 2.4, pal.skinShade);
  el(1.0, 1.2, 9.15, 9.0, pal.skin);
  // blush
  el(1.4, 5.95, 2.15, 1.05, pal.blush);

  // ---- eyes ----
  const openEyes = (wide: boolean): void => {
    // near eye
    el(3.25, 2.05, 2.65, 3.25, pal.ink);
    ln(-0.3, -1.5, 1.3, -0.7, 1.3, pal.ink); // outer lash flick
    el(3.75, 2.35, 1.85, 2.5, white);
    el(4.35, 2.25 + (wide ? 0.1 : 0), wide ? 1.2 : 1.48, wide ? 1.8 : 2.12, pal.eye);
    el(4.45, 3.15, 0.95, 0.82, pal.eyeHi);
    el(4.5, 2.0, wide ? 0.65 : 0.78, wide ? 0.9 : 1.22, pal.ink);
    el(3.1, 0.85, 0.78, 0.9, white);
    el(5.15, 3.3, 0.5, 0.55, white);
    // far eye
    el(8.6, 2.3, 1.18, 2.6, pal.ink);
    el(8.85, 2.45, 0.6, 1.7, white);
    el(8.95, 2.9, 0.48, 1.15, pal.eye);
    el(8.75, 1.35, 0.42, 0.45, white);
  };
  const closedSqueeze = (): void => {
    // determined squeezed ">" near eye
    stroke(b, [L(0.9, 1.1), L(5.2, 2.3), L(0.9, 3.5)].map((p) => [p.x, p.y] as [number, number]), 1.65, pal.ink);
    ln(-0.5, 0.5, 0.4, 1.0, 1.2, pal.ink);
    stroke(b, [L(7.9, 1.7), L(9.55, 2.45), L(7.9, 3.3)].map((p) => [p.x, p.y] as [number, number]), 1.25, pal.ink);
  };
  const closedHurt = (): void => {
    // eyes pinched shut "<"
    stroke(b, [L(5.3, 1.3), L(1.2, 2.5), L(5.3, 3.6)].map((p) => [p.x, p.y] as [number, number]), 1.7, pal.ink);
    ln(5.0, 1.0, 6.2, 0.4, 1.1, pal.ink);
    stroke(b, [L(7.8, 1.8), L(9.5, 2.55), L(7.8, 3.5)].map((p) => [p.x, p.y] as [number, number]), 1.25, pal.ink);
  };
  const koEyes = (): void => {
    ln(1.2, 0.8, 5.4, 4.2, 1.65, pal.ink);
    ln(5.4, 0.8, 1.2, 4.2, 1.65, pal.ink);
    ln(7.8, 1.2, 9.65, 3.55, 1.25, pal.ink);
    ln(9.65, 1.2, 7.8, 3.55, 1.25, pal.ink);
  };

  // ---- mouth ----
  const mouthOpen = (rx: number, ry: number, ox: number, oy: number, teeth: boolean): void => {
    el(ox, oy, rx + 0.62, ry + 0.6, pal.ink);
    el(ox + 0.08, oy + 0.22, rx, ry, mouthDark);
    el(ox - 0.15, oy + ry * 0.55, rx * 0.55, ry * 0.42, tongue);
    if (teeth) ln(ox - rx * 0.8, oy - ry * 0.55, ox + rx * 0.8, oy - ry * 0.62, 0.9, [250, 246, 236]);
  };
  const smirk = (): void => {
    stroke(b, [L(4.6, 5.85), L(6.2, 6.45), L(7.95, 5.55)].map((p) => [p.x, p.y] as [number, number]), 1.25, pal.ink);
  };
  const grit = (): void => {
    const c = L(6.25, 6.15);
    rrect(b, c.x, c.y, 2.15, 1.05, 0.6, tiltDeg, pal.ink);
    rrect(b, c.x, c.y, 1.62, 0.56, 0.32, tiltDeg, [250, 246, 236]);
    ln(6.2, 5.65, 6.2, 6.7, 0.85, pal.ink);
  };

  if (face === 'normal') {
    openEyes(false); smirk();
  } else if (face === 'shout') {
    openEyes(false);
    mouthOpen(1.35, 1.5, 6.25, 6.2, true);
  } else if (face === 'strain') {
    closedSqueeze(); grit();
  } else if (face === 'hurt') {
    closedHurt();
    mouthOpen(1.4, 1.55, 6.3, 6.25, true);
  } else if (face === 'shock') {
    openEyes(true);
    mouthOpen(0.95, 1.15, 6.25, 6.3, false);
  } else if (face === 'ko') {
    koEyes();
    mouthOpen(0.85, 0.8, 6.2, 6.25, false);
  }

  // nose
  ln(6.65, 3.85, 7.1, 4.7, 1.05, pal.skinShade);
  ln(6.9, 3.45, 7.15, 3.95, 0.8, pal.skinHi);

  // ---- fringe / bangs ----
  const fringe: Array<[number, number]> = [
    [-11.4, -1.2], [-10.5, -6.4], [-7.2, -10.6], [-2.0, -12.4], [3.6, -12.2], [8.4, -10.0], [11.4, -6.2], [12.0, -2.0],
    [10.8, -2.4], [9.4, -4.6], [8.2, -2.3], [6.6, -5.0], [5.0, -2.8], [3.4, -5.4], [1.6, -3.0], [-0.2, -5.6], [-1.6, -2.0],
    [-2.6, 0.6], [-3.4, 3.6], [-4.4, 5.4], [-5.3, 3.2], [-5.6, 0.6], [-7.4, 0.2], [-9.8, 1.6], [-11.0, 1.2],
  ];
  pg(fringe, pal.hair);

  // hair shine band + colour streak
  stroke(b, [L(-8.4, -4.2), L(-5.6, -8.0), L(-0.8, -10.0), L(4.0, -9.3)].map((p) => [p.x, p.y] as [number, number]), 1.9, pal.hairHi);
  stroke(b, [L(-7.8, -4.8), L(-5.3, -7.7), L(-1.2, -9.3)].map((p) => [p.x, p.y] as [number, number]), 0.95, pal.collarHi);
  stroke(b, [L(-2.6, -10.3), L(0.4, -9.5), L(3.6, -7.7)].map((p) => [p.x, p.y] as [number, number]), 1.95, pal.hairStreak);
  ln(5.6, -9.3, 8.8, -6.5, 1.25, pal.hairShade);

  // ---- brows (over bangs so expressions stay legible) ----
  let b0 = -4.1, b1 = -3.5; // near brow y at outer / inner
  const fb0 = -3.75, fb1 = -3.15;
  if (face === 'shout' || face === 'strain') { b0 = -4.95; b1 = -2.95; }
  else if (face === 'shock') { b0 = -5.15; b1 = -5.0; }
  else if (face === 'hurt') { b0 = -3.25; b1 = -4.15; }
  else if (face === 'ko') { b0 = -3.2; b1 = -4.0; }
  ln(0.3, b0, 6.1, b1, 1.55, pal.brow);
  if (face === 'shout' || face === 'strain') ln(7.6, fb0 - 0.45, 9.95, fb1 - 0.45, 1.25, pal.brow);
  else if (face === 'hurt' || face === 'ko') ln(7.7, fb0 + 0.55, 9.95, fb1 + 0.35, 1.15, pal.brow);
  else ln(7.8, fb0, 9.95, fb1, 1.15, pal.brow);

  // ---- headphone band over the crown ----
  const bandPts: Array<[number, number]> = [];
  for (let i = 0; i <= 14; i++) {
    const a = lerp(192, 328, i / 14) * RAD;
    const p = L(-0.6 + Math.cos(a) * 12.1, -1.8 + Math.sin(a) * 11.9);
    bandPts.push([p.x, p.y]);
  }
  stroke(b, bandPts, 3.25, pal.phoneBand);
  const bandAcc: Array<[number, number]> = [];
  for (let i = 0; i <= 12; i++) {
    const a = lerp(200, 322, i / 12) * RAD;
    const p = L(-0.6 + Math.cos(a) * 12.1, -1.8 + Math.sin(a) * 11.9);
    bandAcc.push([p.x, p.y]);
  }
  stroke(b, bandAcc, 1.15, pal.phoneAccent);
  const bandHi: Array<[number, number]> = [];
  for (let i = 0; i <= 7; i++) {
    const a = lerp(252, 300, i / 7) * RAD;
    const p = L(-0.6 + Math.cos(a) * 11.3, -1.8 + Math.sin(a) * 11.1);
    bandHi.push([p.x, p.y]);
  }
  stroke(b, bandHi, 0.95, pal.phoneHi);

  // ---- oversized headphone cup ----
  el(-9.15, 1.65, 5.15, 5.85, pal.phoneShade);
  el(-8.7, 1.2, 4.85, 5.5, pal.phoneCup);
  el(-8.7, 1.2, 3.55, 4.2, pal.phoneBand);
  el(-8.7, 1.2, 2.75, 3.35, pal.phoneAccent);
  el(-9.45, 0.05, 0.95, 1.2, pal.phoneHi);
  el(-8.3, 1.75, 0.95, 1.1, pal.phoneBand);
  el(-8.45, 1.45, 0.42, 0.5, pal.phoneHi);
}

// ---------------------------------------------------------------------------
// effects
// ---------------------------------------------------------------------------
function drawFx(b: PixBuf, pal: Pal, f: Fx): void {
  const x = f.x, y = f.y; const r = f.r ?? 6; const a = f.a ?? 0;
  switch (f.k) {
    case 'impact': {
      const rays = 6;
      for (let i = 0; i < rays; i++) {
        const ang = (a + i * (360 / rays) + (i % 2 ? 15 : 0)) * RAD;
        const r0 = r * 0.38; const r1 = r * (i % 2 ? 0.82 : 1.0);
        b.line(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0, x + Math.cos(ang) * r1, y + Math.sin(ang) * r1, i % 2 ? 1.6 : 2.1, i % 2 ? pal.fx2 : pal.fx);
      }
      b.disc(x, y, Math.max(1.5, r * 0.3), pal.hot);
      b.rect(Math.round(x) - 1, Math.round(y) - 1, 2, 2, pal.fx);
      break;
    }
    case 'parry': {
      b.line(x - r, y, x + r, y, 2.2, pal.hot);
      b.line(x, y - r, x, y + r, 2.2, pal.hot);
      const d = r * 0.62;
      b.line(x - d, y - d, x + d, y + d, 1.6, pal.fx2);
      b.line(x - d, y + d, x + d, y - d, 1.6, pal.fx2);
      b.disc(x, y, r * 0.34, pal.fx);
      b.disc(x, y, r * 0.18, pal.hot);
      b.line(x + r * 0.72, y - r * 0.95, x + r * 1.05, y - r * 1.28, 1.4, pal.fx2);
      b.line(x - r * 0.75, y - r * 0.9, x - r * 1.0, y - r * 1.15, 1.4, pal.fx2);
      break;
    }
    case 'slash': {
      taperedArc(b, x, y, r, a, 100, 3.3, pal.fx, 18);
      taperedArc(b, x, y, r - 4.4, a + 8, 88, 2.0, pal.fx2, 16);
      taperedArc(b, x, y, r - 8.2, a + 18, 64, 1.15, pal.hot, 12);
      b.disc(x + Math.cos((a + 28) * RAD) * (r + 5.5), y + Math.sin((a + 28) * RAD) * (r + 5.5), 1.5, pal.hot);
      break;
    }
    case 'wave': {
      taperedArc(b, x, y, r, a, 78, 2.9, pal.fx2, 16);
      taperedArc(b, x, y, r + 4.6, a + 6, 68, 1.75, pal.fx, 14);
      const dx = x + Math.cos((a + 85) * RAD) * r; const dy = y + Math.sin((a + 85) * RAD) * r;
      b.rect(Math.round(dx), Math.round(dy), 2, 2, pal.fx2);
      break;
    }
    case 'spinArc': {
      taperedArc(b, x, y, r, a, 140, 3.0, pal.fx, 20);
      taperedArc(b, x, y, r - 4.6, a + 22, 112, 1.9, pal.fx2, 16);
      break;
    }
    case 'burst': {
      const n = 12;
      for (let i = 0; i < n; i++) {
        const ang = (a + i * (360 / n)) * RAD;
        const r0 = r - 6.0; const r1 = r - (i % 2 ? 0.4 : 1.8);
        const col = i % 3 === 0 ? pal.hot : i % 3 === 1 ? pal.fx : pal.fx2;
        b.line(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0, x + Math.cos(ang) * r1, y + Math.sin(ang) * r1, i % 2 ? 2.0 : 2.4, col);
      }
      if (r > 30) {
        for (let i = 0; i < 8; i++) {
          const ang = (a + 22.5 + i * 45) * RAD;
          b.disc(x + Math.cos(ang) * (r - 9.5), y + Math.sin(ang) * (r - 9.5), 1.15, i % 2 ? pal.fx2 : pal.fx);
        }
      }
      break;
    }
    case 'shock': {
      const k = r / 10;
      const rays: Array<[number, number, number, number]> = [
        [-0.35, -1.0, 2.2, 0], [0.15, -1.1, 2.4, 1], [0.65, -0.85, 2.0, 0], [1.05, -0.5, 2.2, 1], [1.3, -0.1, 2.0, 0],
      ];
      for (const [dx, dy, w, ci] of rays) {
        b.line(x + dx * 2.3 * k, y + dy * 2.3 * k, x + dx * r, y + dy * r, w, ci ? pal.fx : pal.fx2);
      }
      b.disc(x, y + 0.2, 1.9, pal.hot);
      break;
    }
    case 'dust': {
      const puffs: Array<[number, number, number]> = [[-r * 0.75, 0.6, r * 0.42], [r * 0.65, 0.8, r * 0.36], [0, 0, r * 0.58]];
      for (const [dx, dy, rr] of puffs) b.disc(x + dx, y + dy + 0.6, rr, pal.collarShade);
      for (const [dx, dy, rr] of puffs) b.disc(x + dx, y + dy, rr - 0.2, pal.collar);
      b.disc(x - r * 0.2, y - r * 0.25, Math.max(0.8, r * 0.18), pal.collarHi);
      break;
    }
    case 'streak': {
      const lines: Array<[number, number, number]> = [[-r, 0, 2.0], [-r * 0.75, -4.2, 1.6], [-r * 1.1, 4.2, 1.6]];
      lines.forEach(([dx, dy, w], i) => {
        b.line(x + dx, y + dy, x - 1.5, y + dy, w, i === 0 ? pal.fx2 : pal.fx);
      });
      break;
    }
    case 'trail': {
      for (let i = 0; i < 3; i++) {
        const yy = y + (i - 1) * (r * 0.45);
        b.line(x - r * (1.0 + i * 0.15), yy, x - r * 0.3, yy, 1.8, i % 2 ? pal.fx : pal.fx2);
      }
      break;
    }
    case 'rising': {
      for (let i = 0; i < 3; i++) {
        const xx = x + (i - 1) * (r * 0.55);
        b.line(xx, y, xx - r * 0.25, y - r * (i === 1 ? 1.25 : 0.95), 2.0, i === 1 ? pal.fx : pal.fx2);
      }
      break;
    }
    case 'throw': {
      for (let i = 0; i < 3; i++) {
        b.line(x + i * 2.2, y - i * 2.6, x + 5.5 + i * 2.2, y - 2.4 - i * 2.6, 1.7, i === 0 ? pal.hot : pal.fx2);
      }
      break;
    }
    case 'spark': {
      b.line(x - r * 0.5, y, x + r * 0.5, y, 1.6, pal.hot);
      b.line(x, y - r, x, y + r, 1.6, pal.hot);
      b.disc(x, y, 1.2, pal.fx);
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// frame assembly
// ---------------------------------------------------------------------------
function drawPose(b: PixBuf, pal: Pal, pose: Pose, outline: RGB): void {
  const leanR = pose.lean * RAD;
  const fw = { x: Math.cos(leanR), y: Math.sin(leanR) };
  const up = { x: Math.sin(leanR), y: -Math.cos(leanR) };
  const spine = pose.spine ?? 17.2;
  const t: Torso = { hip: P(pose.hip[0], pose.hip[1]), fw, up, spine };
  const headPull = pose.headPull ?? 10.0;
  const neck = tp(t, 0, spine);
  const hc = pose.head ? P(pose.head[0], pose.head[1]) : P(neck.x + up.x * headPull, neck.y + up.y * headPull);
  const tilt = pose.tilt ?? pose.lean * 0.38;
  const sc = resolveScarf(pose.scarf);
  const face = pose.face ?? 'normal';
  const scarfFront = !!pose.scarfFront;

  if (!scarfFront) drawScarf(b, pal, t, sc);
  if (pose.nearBack) drawArm(b, pal, t, pose.handF, false);
  if (!pose.farFront) drawArm(b, pal, t, pose.handB, true);
  drawLeg(b, pal, t, pose.footB, true);
  drawLeg(b, pal, t, pose.footF, false);
  drawTorso(b, pal, t, pose.noCan);
  drawCollar(b, pal, t);
  drawHead(b, pal, hc, tilt, pose, face);
  if (scarfFront) drawScarf(b, pal, t, sc);
  if (pose.farFront) drawArm(b, pal, t, pose.handB, true);
  if (!pose.nearBack) drawArm(b, pal, t, pose.handF, false);
  if (pose.fx) for (const f of pose.fx) drawFx(b, pal, f);
  b.outline(outline);
}

const RIN_ANIMS: PixelAnim[] = [
  'idle', 'walk', 'run', 'jump', 'fall', 'land', 'hurt', 'launched', 'down', 'getup', 'death',
  'flip', 'jab', 'cross', 'finisher', 'streak', 'dive', 'guard', 'parry', 'roll', 'guardBroken',
  'pickup', 'burst', 'wave', 'rising', 'slam', 'itemThrow', 'crit',
];

const VARIANTS: SpriteVariant[] = ['rin', 'rin_flow', 'rin_ink'];

export const rinArt: CharacterArtModule = {
  variants: VARIANTS,
  anims: RIN_ANIMS,
  heights: { rin: 100, rin_flow: 100, rin_ink: 100 },
  draw(variant, anim, frame, rim) {
    const buf = new PixBuf(80, 80);
    const pal = paletteFor(variant);
    const poses = POSES[anim] ?? POSES.idle!;
    const pose = poses[Math.max(0, Math.min(poses.length - 1, frame))] ?? poses[0]!;
    drawPose(buf, pal, pose, rim ? pal.rim : pal.ink);
    return buf;
  },
};
