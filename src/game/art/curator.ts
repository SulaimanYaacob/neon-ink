/**
 * Curator / Curator Ascendant — colossal gothic "anti-saint" boss.
 *
 * Dark-fantasy rework: a wide golden halo ring (rays + rose/ember gem) behind a tall ivory mask with
 * crown points, rose eye slit and dark chin grooves; a rose ruff collar; a huge hunched royal-violet
 * coat mass with fur-like hem lobes, rose lining and gold piping; big ivory hands; chunky gold-toed
 * boots; and a massive brass roller staff (24×12 roller head with rose band, gold ferrule, dark
 * wrapped handle). Muted gothic body colours, warm-dark 1 px ink outline and a baked 1 px lighter rim
 * on the upper/back contour so the mass separates from near-black stages. Class tells stay vivid:
 * RED for Verdict, YELLOW gold for Gallery Sweep, PURPLE violet for Color Rain, amber/paper for
 * normal tells (swing, bossCharge, backhand).
 *
 * Variants (same rig + poses):
 *  - `curator`: aged ivory mask/hands, deep royal-violet coat, rose lining + ruff, tarnished gold
 *    halo/trim, brass roller with rose band, rose eye slit.
 *  - `curator_ascendant`: ashen-bone/ember — bone-white/ash-grey mask + hands, scorched black-violet
 *    coat with crimson lining, ember-gold trim, pale gold/ember halo with extra crown ticks, dotted
 *    glow ring and stronger glow, blackened-gold roller with ember band, ember eye slit, ember aura
 *    ticks on specials.
 *
 * Uses nearly the whole 80×80 cell (halo crown near y≈3, boots at y≈76). All frames code-rasterised
 * through PixBuf (hard pixels, flat colours, 1 px ink outline). Facing right; art kept inside
 * x≈2..77 / y≈2..77.
 */
import { PixBuf, clamp, twoBoneIK, type RGB } from './kit';
import type { CharacterArtModule, PixelAnim, SpriteVariant } from './types';

type V = { x: number; y: number };
const v = (x: number, y: number): V => ({ x, y });
const add = (a: V, b: V, k = 1): V => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const sub = (a: V, b: V): V => ({ x: a.x - b.x, y: a.y - b.y });
const mul = (a: V, k: number): V => ({ x: a.x * k, y: a.y * k });
const mix = (a: V, b: V, t: number): V => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const norm = (a: V): V => {
  const l = Math.hypot(a.x, a.y) || 1;
  return { x: a.x / l, y: a.y / l };
};
const perp = (a: V): V => ({ x: -a.y, y: a.x });
const dist = (a: V, b: V): number => Math.hypot(a.x - b.x, a.y - b.y);

// ── shared palette bits (warm ink + vivid class tells) ───────────────────────
const INK: RGB = [22, 13, 18]; // warm-dark ink outline
const RED: RGB = [255, 84, 62]; const RED_HI: RGB = [255, 206, 178]; const RED_DK: RGB = [176, 46, 44];
const YEL: RGB = [255, 208, 88]; const YEL_HI: RGB = [255, 242, 184]; const YEL_DK: RGB = [202, 138, 54];
const EMBER: RGB = [255, 138, 60];
const VIO: RGB = [178, 108, 255]; const VIO_HI: RGB = [234, 214, 255]; const VIO_DK: RGB = [104, 62, 190];
const PAPER: RGB = [242, 228, 198]; const AMBER: RGB = [232, 168, 86]; const AMBER_DK: RGB = [150, 104, 62];
const FALL: V = { x: 0, y: 1 };

// ── per-variant palettes ─────────────────────────────────────────────────────
interface CPal {
  rimLight: RGB; flash: RGB;
  mask: RGB; maskHi: RGB; maskDk: RGB;          // ivory / bone mask + hands
  coat: RGB; coatHi: RGB; coatDk: RGB;         // royal violet / scorched black-violet
  lining: RGB; liningHi: RGB; liningDk: RGB;   // rose / crimson lining + ruff
  gold: RGB; goldHi: RGB; goldDk: RGB;         // tarnished gold / ember-gold halo, trim, piping
  roller: RGB; rollerHi: RGB; rollerDk: RGB;   // brass / blackened-gold roller head
  bandRose: RGB; bandRoseHi: RGB; bandRoseDk: RGB; // roller band, gems, eye slit (rose / ember)
  handle: RGB; handleWrap: RGB;                // dark wrapped handle
  dust: RGB; dustDk: RGB;
  ascendant: boolean;
}

const CURATOR: CPal = {
  rimLight: [228, 204, 168], flash: [244, 234, 214],
  mask: [214, 204, 182], maskHi: [242, 234, 214], maskDk: [142, 128, 110],
  coat: [60, 42, 96], coatHi: [88, 64, 132], coatDk: [30, 20, 50],
  lining: [188, 62, 92], liningHi: [238, 156, 172], liningDk: [102, 32, 56],
  gold: [174, 130, 62], goldHi: [222, 182, 104], goldDk: [102, 72, 38],
  roller: [162, 118, 56], rollerHi: [208, 166, 94], rollerDk: [94, 64, 34],
  bandRose: [202, 70, 96], bandRoseHi: [244, 166, 180], bandRoseDk: [112, 36, 60],
  handle: [46, 32, 42], handleWrap: [164, 60, 82],
  dust: [152, 142, 140], dustDk: [92, 84, 92],
  ascendant: false,
};

const CURATOR_ASCENDANT: CPal = {
  rimLight: [248, 178, 126], flash: [255, 238, 216],
  mask: [204, 198, 188], maskHi: [238, 234, 226], maskDk: [134, 128, 122],
  coat: [48, 38, 62], coatHi: [76, 62, 92], coatDk: [24, 18, 34],
  lining: [164, 42, 46], liningHi: [226, 110, 84], liningDk: [86, 22, 28],
  gold: [204, 136, 62], goldHi: [255, 198, 112], goldDk: [116, 70, 38],
  roller: [122, 94, 52], rollerHi: [186, 148, 82], rollerDk: [62, 46, 30],
  bandRose: [242, 106, 48], bandRoseHi: [255, 192, 120], bandRoseDk: [140, 52, 32],
  handle: [36, 26, 30], handleWrap: [200, 92, 48],
  dust: [128, 120, 118], dustDk: [80, 74, 78],
  ascendant: true,
};

const PALS: Record<string, CPal> = { curator: CURATOR, curator_ascendant: CURATOR_ASCENDANT };

// ── pixel helpers ────────────────────────────────────────────────────────────
function inkPoly(b: PixBuf, pts: V[], fill: RGB, w = 2.6): void {
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!; const q = pts[(i + 1) % pts.length]!;
    b.line(p.x, p.y, q.x, q.y, w, INK);
  }
  b.poly(pts.map((p) => [p.x, p.y] as [number, number]), fill);
}

function inkDisc(b: PixBuf, c: V, r: number, fill: RGB): void {
  b.disc(c.x, c.y, r + 1.0, INK);
  b.disc(c.x, c.y, r, fill);
}

function inkLimb(b: PixBuf, a: V, c: V, w: number, col: RGB): void {
  b.line(a.x, a.y, c.x, c.y, w + 2.0, INK);
  b.line(a.x, a.y, c.x, c.y, w, col);
}

function stroke(b: PixBuf, pts: V[], w: number, col: RGB): void {
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i]!; const q = pts[i + 1]!;
    b.line(p.x, p.y, q.x, q.y, w, col);
  }
}

/** Sample a circular arc into polyline points. */
function arcPts(c: V, r: number, a0: number, a1: number, steps = 5, ry = r): V[] {
  const out: V[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push(v(c.x + Math.cos(a) * r, c.y + Math.sin(a) * ry));
  }
  return out;
}

/** Sample an elliptical arc (for wide, low ground sweeps). */
function earcPts(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, steps: number): V[] {
  const out: V[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push(v(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry));
  }
  return out;
}

function ikAuto(o: V, t: V, l1: number, l2: number, pref: V): { joint: V; end: V } {
  const a = twoBoneIK(o, t, l1, l2, 1);
  const c = twoBoneIK(o, t, l1, l2, -1);
  const da = (a.joint.x - o.x) * pref.x + (a.joint.y - o.y) * pref.y;
  const dc = (c.joint.x - o.x) * pref.x + (c.joint.y - o.y) * pref.y;
  return da >= dc ? { joint: a.joint, end: a.end } : { joint: c.joint, end: c.end };
}

function ikLeg(o: V, t: V, l1: number, l2: number, pref: V): { joint: V; end: V } {
  const a = twoBoneIK(o, t, l1, l2, 1);
  const c = twoBoneIK(o, t, l1, l2, -1);
  const lim = Math.min(o.y, t.y) - 0.5;
  const aOk = a.joint.y <= lim; const cOk = c.joint.y <= lim;
  if (aOk !== cOk) return aOk ? { joint: a.joint, end: a.end } : { joint: c.joint, end: c.end };
  const da = (a.joint.x - o.x) * pref.x + (a.joint.y - o.y) * pref.y;
  const dc = (c.joint.x - o.x) * pref.x + (c.joint.y - o.y) * pref.y;
  return da >= dc ? { joint: a.joint, end: a.end } : { joint: c.joint, end: c.end };
}

/** Baked 1 px lighter rim along the upper/back contour (skips existing ink pixels). */
function rimPass(b: PixBuf, rim: RGB, strength = 0.46): void {
  const w = b.w; const h = b.h;
  const opaque = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) opaque[i] = b.d[i * 4 + 3]! > 0 ? 1 : 0;
  for (let y = 2; y < 78; y++) {
    for (let x = 2; x < 78; x++) {
      const i = y * w + x;
      if (!opaque[i]) continue;
      const r = b.d[i * 4]!; const g = b.d[i * 4 + 1]!; const bl = b.d[i * 4 + 2]!;
      if (r === INK[0] && g === INK[1] && bl === INK[2]) continue;
      const upOpen = !opaque[i - w];
      const leftOpen = !opaque[i - 1];
      if (!upOpen && !leftOpen) continue;
      const lum = 0.3 * r + 0.59 * g + 0.11 * bl;
      const k = clamp(strength * (1.18 - lum / 255), 0.12, 0.58);
      b.d[i * 4] = Math.round(r + (rim[0] - r) * k);
      b.d[i * 4 + 1] = Math.round(g + (rim[1] - g) * k);
      b.d[i * 4 + 2] = Math.round(bl + (rim[2] - bl) * k);
    }
  }
}

// ── FX helpers ───────────────────────────────────────────────────────────────
function star(b: PixBuf, x: number, y: number, r: number, col: RGB, col2: RGB): void {
  b.line(x - r, y, x + r, y, 2.8, INK);
  b.line(x, y - r, x, y + r, 2.8, INK);
  b.line(x - r * 0.6, y - r * 0.6, x + r * 0.6, y + r * 0.6, 2.6, INK);
  b.line(x + r * 0.6, y - r * 0.6, x - r * 0.6, y + r * 0.6, 2.6, INK);
  b.line(x - r + 0.7, y, x + r - 0.7, y, 1.5, col);
  b.line(x, y - r + 0.7, x, y + r - 0.7, 1.5, col);
  b.line(x - r * 0.48, y - r * 0.48, x + r * 0.48, y + r * 0.48, 1.2, col2);
  b.line(x + r * 0.48, y - r * 0.48, x - r * 0.48, y + r * 0.48, 1.2, col2);
}

function puff(b: PixBuf, x: number, y: number, r: number, col: RGB): void {
  inkDisc(b, v(x, y), r, col);
  inkDisc(b, v(x - r * 0.95, y + r * 0.2), r * 0.62, col);
  inkDisc(b, v(x + r * 0.9, y + r * 0.22), r * 0.55, col);
}

function tick(b: PixBuf, x0: number, y0: number, x1: number, y1: number, col: RGB, w = 1.7): void {
  b.line(x0, y0, x1, y1, w + 2.2, INK);
  b.line(x0, y0, x1, y1, w, col);
}

function crack(b: PixBuf, pts: V[], col: RGB): void {
  stroke(b, pts, 2.9, INK);
  stroke(b, pts, 1.4, col);
}

/** Ground crack: ink shell, outer colour, optional bright core. */
function hotCrack(b: PixBuf, pts: V[], col: RGB, core?: RGB): void {
  stroke(b, pts, 2.9, INK);
  stroke(b, pts, 1.7, col);
  if (core) stroke(b, pts, 0.8, core);
}

/** Sweeping motion trail (ink, outer, hot core along the leading part). */
function hotTrail(b: PixBuf, pts: V[], w: number, outer: RGB, core: RGB): void {
  stroke(b, pts, w + 2.2, INK);
  stroke(b, pts, w, outer);
  const n = Math.max(2, Math.ceil((pts.length - 1) * 0.7));
  stroke(b, pts.slice(0, n + 1), Math.min(1.6, w * 0.34), core);
}
function fadeTrail(b: PixBuf, pts: V[], w: number, outer: RGB, core: RGB): void {
  stroke(b, pts, w + 2.0, INK);
  stroke(b, pts, w, outer);
  stroke(b, pts, Math.max(0.8, w * 0.4), core);
}

/** Short falling mote streak (ink, colour, bright core). */
function mote(b: PixBuf, x: number, y0: number, y1: number, col: RGB, hi: RGB): void {
  b.line(x, y0, x, y1, 3.2, INK);
  b.line(x, y0, x, y1, 1.8, col);
  b.line(x, y0 + 0.8, x, y1 - 0.8, 0.8, hi);
}
/** Small diamond mote for colour-rain accents. */
function gemMote(b: PixBuf, x: number, y: number, col: RGB, hi: RGB): void {
  inkPoly(b, [v(x, y - 2.7), v(x + 1.8, y), v(x, y + 2.7), v(x - 1.8, y)], col, 1.8);
  b.set(x - 0.4, y - 0.8, hi);
}

/** Ascendant-only ember aura tick. */
function auraTick(b: PixBuf, pal: CPal, x0: number, y0: number, x1: number, y1: number): void {
  if (!pal.ascendant) return;
  b.line(x0, y0, x1, y1, 3.6, INK);
  b.line(x0, y0, x1, y1, 2.0, pal.bandRose);
  b.line(x0, y0, x1, y1, 0.9, pal.goldHi);
}

// ── pose model ───────────────────────────────────────────────────────────────
interface CPose {
  hip: V; chest: V; head: V;
  /** Mask tilt in radians (0 = upright, + leans forward / clockwise). */
  maskAng: number;
  halo: V; haloR: number; haloRay: number; haloDim: boolean;
  footF: V; footB: V; bootF: V; bootB: V;
  handF: V; handB: V; rF: number; rB: number;
  handDirB?: V;
  /** Roller head centre + long-axis angle (screen radians). */
  roller: V; rollerAng: number;
  visor: number;
  /** Coat mass: 1 = normal, >1 flare wider, squash compresses height, tight narrows width. */
  flare: number; squash: number; tight: number; sway: V;
  /** Airborne pose: coat hangs from the body instead of snapping its hem to the ground. */
  air: boolean;
  backArmFront: boolean;
  /** When set, the boss is a collapsed heap on the floor (down / death settle). */
  heap?: { cx: number; top: number };
  armPrefF?: V; armPrefB?: V;
  fxBefore?: (b: PixBuf, pal: CPal) => void;
  fxAfter?: (b: PixBuf, pal: CPal) => void;
}

interface CFr { u: V; f: V; }

// ── halo ─────────────────────────────────────────────────────────────────────
function drawHalo(b: PixBuf, c: V, R: number, ray: number, dim: boolean, pal: CPal): void {
  const N = 10;
  const outer = R + 2.7 + ray * 1.3;
  // ascendant: dotted ember-gold glow ring just outside the rays
  if (pal.ascendant && !dim) {
    for (let i = 0; i < 12; i++) {
      const ang = -Math.PI / 2 + (i / 12) * Math.PI * 2 + 0.26;
      const rr = outer + 1.8;
      const q = v(c.x + Math.cos(ang) * rr, c.y + Math.sin(ang) * rr);
      b.rect(Math.round(q.x), Math.round(q.y), 1, 1, i % 3 === 0 ? pal.goldHi : pal.gold);
    }
  }
  for (let i = 0; i < N; i++) {
    const ang = -Math.PI / 2 + (i / N) * Math.PI * 2;
    const ux = Math.cos(ang); const uy = Math.sin(ang);
    const px = -uy; const py = ux;
    const tip = v(c.x + ux * outer + 0.8, c.y + uy * outer + 0.5); // slight regal skew
    const l = v(c.x + ux * (R + 0.4) + px * 2.1, c.y + uy * (R + 0.4) + py * 2.1);
    const r = v(c.x + ux * (R + 0.4) - px * 2.1, c.y + uy * (R + 0.4) - py * 2.1);
    inkPoly(b, [l, tip, r], dim ? pal.goldDk : pal.gold, 2.0);
    if (!dim) {
      const m = mix(l, tip, 0.7);
      b.line(m.x, m.y, tip.x, tip.y, 1.05, pal.goldHi);
    }
  }
  // ascendant: extra crown ticks between the upper rays, longer than the regular ones
  if (pal.ascendant && !dim) {
    for (const k of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]) {
      const ang = -Math.PI / 2 + (k / N) * Math.PI * 2;
      const ux = Math.cos(ang); const uy = Math.sin(ang);
      const px = -uy; const py = ux;
      const top = Math.abs(k) < 1;
      const len = top ? 2.0 : 1.4;
      const tip = v(c.x + ux * (outer + len) + 0.8, c.y + uy * (outer + len) + 0.5);
      const base = R + 1.2;
      const l = v(c.x + ux * base + px * 1.5, c.y + uy * base + py * 1.5);
      const r = v(c.x + ux * base - px * 1.5, c.y + uy * base - py * 1.5);
      inkPoly(b, [l, tip, r], top ? pal.goldHi : pal.gold, 2.0);
      b.set(tip.x, tip.y, pal.goldHi);
    }
  }
  // ring
  b.disc(c.x, c.y, R + 1.8, INK);
  b.disc(c.x, c.y, R + 0.9, dim ? pal.goldDk : pal.goldHi);
  b.disc(c.x, c.y, R - 0.1, dim ? pal.goldDk : pal.gold);
  if (!dim) {
    // bright outer rim glint arcs
    stroke(b, arcPts(c, R - 0.2, -2.6, -1.9, 3), 1.5, pal.goldHi);
    stroke(b, arcPts(c, R - 0.2, 0.4, 1.0, 3), 1.4, pal.goldHi);
    stroke(b, arcPts(c, R - 0.1, 1.7, 2.3, 3), 1.5, pal.goldHi);
    // dark gothic engraving notches around the inner rim
    for (const a of [-2.25, -1.35, -0.55, 0.15, 0.75, 1.35, 1.95, 2.65]) {
      const p0 = v(c.x + Math.cos(a) * (R - 3.3), c.y + Math.sin(a) * (R - 3.3));
      const p1 = v(c.x + Math.cos(a) * (R - 1.9), c.y + Math.sin(a) * (R - 1.9));
      b.line(p0.x, p0.y, p1.x, p1.y, 0.95, pal.goldDk);
    }
    if (pal.ascendant) {
      // stronger inner glow arcs
      stroke(b, arcPts(c, R - 3.2, -2.9, -2.3, 3), 1.1, pal.goldHi);
      stroke(b, arcPts(c, R - 3.2, 0.25, 0.85, 3), 1.1, pal.goldHi);
      stroke(b, arcPts(c, R - 3.2, 1.55, 2.1, 3), 1.1, pal.goldHi);
    }
  }
  // erase the centre -> luminous ring with transparent opening (outline pass inks the inner rim)
  b.disc(c.x, c.y, R - 3.7, null);
  if (!dim) {
    // gem at the crown of the ring (rose / ember diamond)
    const t = v(c.x + 0.6, c.y - R + 1.6);
    const gs = pal.ascendant ? 1.15 : 1.0;
    inkPoly(b, [add(t, v(0, -2.6 * gs)), add(t, v(2.0 * gs, 0)), add(t, v(0, 2.6 * gs)), add(t, v(-2.0 * gs, 0))], pal.bandRose, 2.0);
    b.disc(t.x - 0.5 * gs, t.y - 0.6 * gs, 0.85 * gs, pal.bandRoseHi);
    b.set(t.x + 0.7, t.y + 0.6, pal.bandRoseDk);
  }
}

// ── legs & boots ─────────────────────────────────────────────────────────────
function drawBootBig(b: PixBuf, foot: V, dir: V, dull: boolean, pal: CPal): void {
  const bf = norm(dir);
  const bu = { x: bf.y, y: -bf.x };
  const P = (a: number, h: number): V => ({ x: foot.x + bf.x * a + bu.x * h, y: foot.y + bf.y * a + bu.y * h });
  const pts = [P(-5.6, 0), P(-6.2, 3.6), P(-4.2, 6.2), P(1.8, 6.2), P(5.0, 5.0), P(7.8, 2.8), P(8.0, 0)];
  inkPoly(b, pts, pal.coatDk, 2.6);
  // chunky gold toe cap
  b.poly([P(3.4, 4.2), P(6.4, 2.8), P(7.4, 1.3), P(7.4, 0.8), P(3.4, 0.8)].map((q) => [q.x, q.y] as [number, number]), dull ? pal.gold : pal.goldHi);
  if (!dull) {
    const c0 = P(4.6, 3.5); const c1 = P(6.8, 2.2);
    b.line(c0.x, c0.y, c1.x, c1.y, 0.9, pal.goldHi);
  }
  // gold boot cuff
  const k0 = P(-2.6, 5.6); const k1 = P(1.6, 5.6);
  b.line(k0.x, k0.y, k1.x, k1.y, 1.7, pal.gold);
  // sole
  const s0 = P(-4.0, 1.2); const s1 = P(7.2, 1.2);
  b.line(s0.x, s0.y, s1.x, s1.y, 1.2, INK);
  // steel/leather toe seam
  const t0 = P(2.4, 4.4); const t1 = P(2.8, 1.0);
  b.line(t0.x, t0.y, t1.x, t1.y, 1.0, pal.coatDk);
}

function drawLeg(b: PixBuf, hipJ: V, foot: V, bootDir: V, f: V, dull: boolean, pal: CPal): void {
  const bf = norm(bootDir);
  const bu = { x: bf.y, y: -bf.x };
  const ankle = add(foot, mul(bu, 4.4));
  const ik = ikLeg(hipJ, ankle, 8.5, 8.5, f);
  inkLimb(b, hipJ, ik.joint, 8.4, pal.coatDk);
  inkLimb(b, ik.joint, ik.end, 7.8, pal.coatDk);
  if (!dull) {
    const a = mix(hipJ, ik.joint, 0.3); const c = mix(hipJ, ik.joint, 0.85);
    b.line(a.x - 2.2, a.y, c.x - 2.2, c.y, 1.3, pal.coat);
  }
  drawBootBig(b, foot, bootDir, dull, pal);
}

// ── coat mass ────────────────────────────────────────────────────────────────
function drawCoat(b: PixBuf, p: CPose, f: V, u: V, pal: CPal): void {
  const C = (a: number, h: number): V => {
    const he = p.air ? (h + 9) * p.squash - 9 : (p.hip.y - 71) + (h + 9) * p.squash;
    const fl = (a < 0 ? p.flare : 1 + (p.flare - 1) * 0.5) * p.tight;
    const sw = a < 0 ? -a / 24 : 0;
    const swh = h < 0 ? -h / 9 : 0;
    const wk = sw + swh * 0.55;
    return {
      x: clamp(p.hip.x + f.x * a * fl + u.x * he + p.sway.x * wk, 10.4, 70.8),
      y: Math.min(p.hip.y + f.y * a * fl + u.y * he + p.sway.y * (sw + swh * 0.75), 72.4),
    };
  };
  const core = (c: V, xLo: number, xHi: number, yHi: number): V => v(clamp(c.x, xLo, xHi), Math.min(c.y, yHi));
  // 1) back rose/crimson-lining bulk (offset so it shows as a rim behind the dark lobes)
  const rl1 = core(add(C(-23.5, 1.5), v(-1.2, 1.2)), 10.4, 62, 69.2); inkDisc(b, rl1, 5.7, pal.liningDk);
  const rl2 = core(add(C(-24.5, 9.0), v(-1.0, 1.0)), 13.4, 62, 66); inkDisc(b, rl2, 4.4, pal.liningDk);
  stroke(b, arcPts(rl1, 5.7, 1.7, 2.9, 4), 1.5, pal.lining);
  // 2) back fur-like coat lobes
  const b1 = core(C(-22.6, 1.8), 10.6, 62, 69.4); inkDisc(b, b1, 5.5, pal.coat);
  const b2 = core(C(-24.0, 9.2), 14.2, 62, 66); inkDisc(b, b2, 4.1, pal.coat);
  stroke(b, arcPts(b1, 5.5, 3.6, 4.9, 3), 1.5, pal.coatHi);
  // 3) main coat mass (hunched back hump behind the mask)
  const bodyPts = [
    C(-19, -9), C(-25, -2), C(-25, 6), C(-21, 16), C(-17, 25), C(-9, 32), C(-1, 30.6),
    C(8, 26.6), C(15, 21), C(19, 12), C(22, 2), C(23, -6), C(19, -9),
  ];
  inkPoly(b, bodyPts, pal.coat, 2.8);
  // hump shadow + highlight
  b.poly([C(-21, 15), C(-17, 24), C(-9, 30.5), C(-5, 29.5), C(-10, 22), C(-15, 14)].map((q) => [q.x, q.y] as [number, number]), pal.coatDk);
  stroke(b, [C(-16.5, 24.5), C(-9, 31.2), C(-1.5, 29.8), C(5.5, 26.4)], 1.9, pal.coatHi);
  stroke(b, [C(-13.5, 20.5), C(-8.5, 25.4), C(-3.0, 25.6)], 1.2, pal.coatDk);
  // 4) fur-like hem rolls across the bottom
  const lobes: Array<[number, number, number]> = [
    [-16.0, -5.4, 5.0], [-6.2, -4.6, 5.6], [5.2, -4.6, 5.6], [16.0, -5.2, 5.0],
  ];
  const lobeC: V[] = [];
  for (const [a, h, r] of lobes) {
    const c = core(C(a, h), 10.6 + 0.3 * (r - 5.0), 69.2, 69.3); // keep lobes off the floor & border
    lobeC.push(c);
    inkDisc(b, c, r, pal.coat);
  }
  for (let i = 0; i < lobes.length; i++) {
    const c = lobeC[i]!; const r = lobes[i]![2];
    // underside shade + bright upper fold + gold hem trim
    stroke(b, arcPts(c, r - 1.2, 0.25, 0.95, 3), 1.8, pal.coatDk);
    stroke(b, arcPts(c, r - 1.4, 3.5, 4.3, 3), 1.5, pal.coatHi);
    stroke(b, arcPts(c, r - 0.9, 0.9, 2.0, 4), 1.8, pal.gold);
  }
  // 5) front rose/crimson-lined opening sweeping from collar to hem
  const lining = [C(1.5, 26), C(8.5, 23.5), C(11.5, 15), C(13.5, 4), C(14.5, -7.5), C(8.0, -7.5), C(7.3, 3), C(6.0, 13), C(3.2, 21)];
  inkPoly(b, lining, pal.lining, 2.6);
  b.poly([C(2.4, 24.5), C(5.2, 21.5), C(6.8, 13), C(8.0, 3), C(8.8, -6.6), C(11.0, -6.6), C(10.0, 3), C(8.8, 13), C(7.0, 20.6), C(4.2, 24.6)].map((q) => [q.x, q.y] as [number, number]), pal.liningDk);
  stroke(b, [C(1.0, 25.2), C(2.8, 20.4), C(5.3, 12.4), C(6.7, 2.4), C(7.5, -6.8)], 1.7, pal.gold);
  stroke(b, [C(9.0, 22.8), C(11.8, 14.4), C(13.8, 3.4), C(14.8, -6.6)], 1.5, pal.gold);
  stroke(b, [C(10.6, 20.6), C(12.1, 15.4)], 1.2, pal.liningHi);
  stroke(b, [C(11.6, 8.4), C(12.2, 3.6)], 1.2, pal.liningHi);
  // 6) gold piping along the hump collar edge
  stroke(b, [C(-4.5, 29.6), C(-0.6, 28.8), C(3.2, 25.4)], 1.6, pal.gold);
  stroke(b, [C(-13.8, 25.6), C(-11.0, 27.6)], 1.2, pal.goldDk);
}

// ── mask + ruff ──────────────────────────────────────────────────────────────
function drawMask(b: PixBuf, p: CPose, pal: CPal): void {
  const c = p.head;
  const a0 = p.maskAng;
  const hu = v(Math.sin(a0), -Math.cos(a0)); // mask "up" (crown direction)
  const hf = v(Math.cos(a0), Math.sin(a0));  // mask "front" (facing direction)
  const H = (a: number, h: number): V => ({ x: c.x + hf.x * a + hu.x * h, y: c.y + hf.y * a + hu.y * h });
  const P2 = (q: V): [number, number] => [q.x, q.y];

  // rose / crimson collar ruff behind the mask base (shrinks when the head rests low on the floor)
  const Rf0 = add(add(c, mul(hu, -9.2)), mul(hf, 0.6));
  const rr = clamp(75.9 - Rf0.y - 1.0, 3.8, 7.6);
  const Rf = v(Rf0.x, Math.min(Rf0.y, 75.9 - rr - 1.0));
  inkDisc(b, Rf, rr, pal.lining);
  b.disc(Rf.x + hu.x * 1.4, Rf.y + hu.y * 1.4, Math.max(1.8, rr - 2.2), pal.liningDk);
  // fur trim ticks on the ruff
  if (rr > 5.2) {
    stroke(b, arcPts(Rf, rr - 1.1, 0.35, 1.15, 3), 1.1, pal.liningHi);
    stroke(b, arcPts(Rf, rr - 1.3, 3.5, 4.3, 3), 1.1, pal.liningHi);
  }
  // small fur tufts either side of the ruff (skipped when the ruff is squashed against the floor)
  if (rr > 5.2) {
    const tuft = Math.min(rr * 0.47, 3.6);
    const tA = add(add(Rf, mul(hf, -6.2)), mul(hu, 1.2));
    const tB = add(add(Rf, mul(hf, 6.0)), mul(hu, 0.8));
    inkDisc(b, v(tA.x, Math.min(tA.y, 72.2 - tuft)), tuft, pal.liningDk);
    inkDisc(b, v(tB.x, Math.min(tB.y, 72.2 - tuft)), tuft, pal.lining);
  }

  // tall ivory / bone mask with three crown points and a pointed chin
  const pts = [
    H(-4.2, 10.2), H(-3.4, 13.0), H(-1.8, 11.3), H(0.2, 13.9), H(2.0, 11.5), H(3.6, 13.0), H(4.9, 10.2),
    H(5.5, 6.2), H(5.2, 1.5), H(4.6, -3.5), H(2.8, -8.6), H(0.4, -12.9),
    H(-1.9, -9.6), H(-3.9, -5.0), H(-5.0, 0.0), H(-5.4, 5.4), H(-5.0, 8.6),
  ];
  inkPoly(b, pts, pal.mask, 2.8);
  // back shade column (left)
  b.poly([H(-3.6, 9.6), H(-4.4, 5.2), H(-4.2, 0), H(-3.2, -5), H(-1.4, -8.6), H(-0.4, -6.0), H(-1.6, -0.8), H(-2.2, 5.4), H(-2.2, 9.8)].map(P2), pal.maskDk);
  // crown point shading
  b.poly([H(-4.0, 9.6), H(-3.5, 12.2), H(-2.6, 10.2)].map(P2), pal.maskDk);
  b.poly([H(2.6, 10.2), H(3.6, 12.2), H(4.3, 9.8)].map(P2), pal.maskDk);
  // bright front cheek facet
  b.poly([H(1.6, 8.2), H(4.2, 7.8), H(4.6, 1.0), H(3.4, -4.6), H(2.0, -1.0), H(1.8, 4.0)].map(P2), pal.maskHi);
  // carved centre line + cheek grooves
  stroke(b, [H(0.4, 1.2), H(0.6, -2.0), H(0.4, -6.2)], 1.4, pal.maskDk);
  stroke(b, [H(-3.6, 0.6), H(-2.6, -1.6)], 1.2, pal.maskDk);
  stroke(b, [H(3.6, -5.4), H(2.8, -7.4), H(1.6, -9.2)], 1.3, pal.maskDk);
  // nostril slits
  b.set(H(1.2, -1.5).x, H(1.2, -1.5).y, pal.maskDk);
  b.set(H(1.2, -2.6).x, H(1.2, -2.6).y, pal.maskDk);
  // dark chin grooves (three carved slits gathered above the chin point)
  stroke(b, [H(-1.3, -6.0), H(-1.0, -9.0)], 1.3, pal.maskDk);
  stroke(b, [H(0.7, -6.6), H(0.5, -10.4)], 1.5, pal.maskDk);
  stroke(b, [H(2.4, -5.6), H(2.1, -8.2)], 1.2, pal.maskDk);
  b.poly([H(-0.1, -10.2), H(0.4, -12.6), H(1.3, -10.2), H(0.6, -9.5)].map(P2), pal.maskDk);
  // gold circlet band across the brow + rose/ember gem
  const g0 = H(-4.6, 9.0); const g1 = H(4.8, 8.6);
  b.line(g0.x, g0.y, g1.x, g1.y, 2.0, INK);
  const gg0 = H(-4.3, 9.0); const gg1 = H(4.5, 8.6);
  b.line(gg0.x, gg0.y, gg1.x, gg1.y, 1.25, pal.gold);
  const ggh = H(-3.4, 9.35); const ggh2 = H(1.2, 9.15);
  b.line(ggh.x, ggh.y, ggh2.x, ggh2.y, 0.8, pal.goldHi);
  const gem = H(0.6, 8.8);
  inkDisc(b, gem, 1.5, pal.bandRose);
  b.set(gem.x - 0.4, gem.y - 0.4, pal.bandRoseHi);
  b.set(gem.x + 0.5, gem.y + 0.5, pal.bandRoseDk);

  // glowing rose / ember eye slit
  const s0 = H(-2.8, 3.4); const s1 = H(4.9, 3.0);
  b.line(s0.x, s0.y, s1.x, s1.y, 4.2, INK);
  const eCol = p.visor === 0 ? pal.bandRoseDk : pal.bandRose;
  const e0 = H(-2.1, 3.35); const e1 = H(4.2, 3.0);
  b.line(e0.x, e0.y, e1.x, e1.y, 2.3, eCol);
  if (p.visor >= 1) {
    const c0 = H(1.2, 3.15); const c1 = H(4.0, 3.0);
    b.line(c0.x, c0.y, c1.x, c1.y, 1.6, pal.bandRoseHi);
  }
  if (p.visor === 2) {
    const m1 = H(6.8, 4.6); b.rect(Math.round(m1.x), Math.round(m1.y), 2, 1, pal.bandRoseHi);
    const m2 = H(-3.8, 5.0); b.set(m2.x, m2.y, pal.bandRoseHi);
    const m3 = H(5.6, 0.6); b.set(m3.x, m3.y, pal.bandRoseHi);
  }
  if (pal.ascendant && p.visor >= 1) {
    // faint ember motes leaking from the corners of the slit
    const e = H(-4.6, 4.2); b.set(e.x, e.y, pal.bandRoseHi);
  }
}

// ── hands & sleeves ──────────────────────────────────────────────────────────
function drawBigHand(b: PixBuf, c: V, dir: V, r: number, dull: boolean, pal: CPal): void {
  const d = norm(dir);
  const n = perp(d);
  inkDisc(b, c, r, dull ? pal.maskDk : pal.mask);
  if (!dull) {
    // top-left highlight knob
    b.disc(c.x - r * 0.28, c.y - r * 0.32, r * 0.48, pal.maskHi);
    // finger separations on the leading half
    for (const t of [-0.42, 0, 0.42]) {
      const q = add(add(c, mul(d, r * 0.18)), mul(n, r * t));
      const q1 = add(add(c, mul(d, r * 0.86)), mul(n, r * t));
      b.line(q.x, q.y, q1.x, q1.y, 1.7, pal.maskDk);
    }
    // knuckle bumps
    for (const t of [-0.5, 0, 0.5]) {
      const q = add(add(c, mul(d, r * 0.84)), mul(n, r * t));
      inkDisc(b, q, r * 0.25, pal.mask);
    }
    // thumb
    const th = add(add(c, mul(d, r * 0.1)), mul(n, -r * 0.95));
    inkDisc(b, th, r * 0.36, pal.mask);
    // joint crease shading on the back of the hand
    const q = add(c, mul(d, -r * 0.35));
    b.line(q.x - n.x * r * 0.36, q.y - n.y * r * 0.36, q.x + n.x * r * 0.36, q.y + n.y * r * 0.36, 1.1, pal.maskDk);
  } else {
    b.disc(c.x - r * 0.25, c.y - r * 0.3, r * 0.42, pal.mask);
    for (const t of [-0.24, 0.24]) {
      const q = add(add(c, mul(d, r * 0.3)), mul(n, r * t));
      const q1 = add(add(c, mul(d, r * 0.86)), mul(n, r * t));
      b.line(q.x, q.y, q1.x, q1.y, 1.5, pal.coatDk);
    }
  }
}

/** Baggy coat sleeve with rose/crimson cuff + large hand. Returns the hand centre. */
function drawSleeve(b: PixBuf, sh: V, target: V, r: number, f: V, u: V, dull: boolean, pal: CPal, pref?: V, handDir?: V, isFront = false): V {
  const dirEst = norm(sub(target, sh));
  let wristT = add(target, mul(dirEst, -r * 0.7));
  // keep the IK target away from the shoulder so the elbow can never fold to infinity
  const dw = dist(sh, wristT);
  if (dw < 5.5) wristT = add(sh, mul(dw < 0.01 ? v(0.85, 0.5) : norm(sub(wristT, sh)), 5.5));
  const pv = pref ?? add(mul(f, -0.55), mul(u, -0.8));
  const ikA = twoBoneIK(sh, wristT, 11.5, 12.0, 1);
  const ikB = twoBoneIK(sh, wristT, 11.5, 12.0, -1);
  // strongly penalise an elbow solution that would dip into the floor
  const scoreElbow = (j: V): number => (j.x - sh.x) * pv.x + (j.y - sh.y) * pv.y - 9 * Math.max(0, j.y - 67.2);
  const ik = scoreElbow(ikA.joint) >= scoreElbow(ikB.joint) ? ikA : ikB;
  const elbow = ik.joint; const end = ik.end;
  const dir = norm(sub(end, elbow));
  inkLimb(b, sh, elbow, 9.2, dull ? pal.coatDk : pal.coat);
  inkLimb(b, elbow, end, 8.2, dull ? pal.coatDk : pal.coat);
  if (!dull) {
    const a = mix(sh, elbow, 0.3); const c = mix(sh, elbow, 0.85);
    b.line(a.x - 2.2, a.y - 2.2, c.x - 2.2, c.y - 2.2, 1.7, pal.coatHi);
    const e = mix(elbow, end, 0.7);
    b.line(e.x + 2.0, e.y + 2.0, end.x + 1.2, end.y + 1.2, 1.6, pal.coatDk);
    // fold shadow
    const m = mix(sh, elbow, 0.55);
    b.line(m.x + 1.8, m.y + 1.8, mix(m, elbow, 0.5).x + 2.0, mix(m, elbow, 0.5).y + 2.0, 1.2, pal.coatDk);
  }
  const gcRaw = add(end, mul(dir, r * 0.7));
  const gc = v(clamp(gcRaw.x, r + 3.4, 75.8 - r), clamp(gcRaw.y, r + 3.4, 75.8 - r));
  // rose / crimson cuff band at the wrist
  const n = perp(dir);
  const cuff = add(gc, mul(dir, -r * 0.86));
  b.line(cuff.x - n.x * 4.4, cuff.y - n.y * 4.4, cuff.x + n.x * 4.4, cuff.y + n.y * 4.4, 4.6, INK);
  b.line(cuff.x - n.x * 4.0, cuff.y - n.y * 4.0, cuff.x + n.x * 4.0, cuff.y + n.y * 4.0, 2.6, dull ? pal.liningDk : pal.lining);
  if (isFront && !dull) b.line(cuff.x - n.x * 2.6 - dir.x * 0.3, cuff.y - n.y * 2.6 - dir.y * 0.3, cuff.x - dir.x * 0.3, cuff.y - dir.y * 0.3, 1.1, pal.liningHi);
  drawBigHand(b, gc, handDir ?? sub(gc, elbow), r, dull, pal);
  return gc;
}

// ── roller staff ─────────────────────────────────────────────────────────────
const ROLLER_HALF_L = 12;
const ROLLER_HALF_T = 6.2;

function drawRoller(b: PixBuf, hand: V, center: V, ang: number, pal: CPal): void {
  const axis = v(Math.cos(ang), Math.sin(ang));
  const across = perp(axis);
  const raw = sub(center, hand);
  const dLen = Math.hypot(raw.x, raw.y) || 1;
  const d = mul(raw, 1 / dLen);
  const P = (a: number, t: number): V => ({ x: center.x + axis.x * a + across.x * t, y: center.y + axis.y * a + across.y * t });
  const P2 = (a: number, t: number): [number, number] => { const q = P(a, t); return [q.x, q.y]; };

  // dark wrapped handle from pommel through the grip hand up to the ferrule
  const ferruleA = add(center, mul(d, -(ROLLER_HALF_T + 7.0))); // protruding collar end
  const ferruleB = add(center, mul(d, -(ROLLER_HALF_T - 1.0))); // seated into the roller head
  const pommel = add(hand, mul(d, -9.5));
  b.line(pommel.x, pommel.y, ferruleA.x, ferruleA.y, 7.0, INK);
  b.line(pommel.x, pommel.y, ferruleA.x, ferruleA.y, 4.6, pal.handle);
  // pale/ember grip wraps + highlight
  const n0 = perp(d);
  for (const t of [0.24, 0.46, 0.68]) {
    const q = mix(pommel, ferruleA, t);
    b.line(q.x - n0.x * 2.4, q.y - n0.y * 2.4, q.x + n0.x * 2.4, q.y + n0.y * 2.4, 1.4, pal.handleWrap);
  }
  b.line(pommel.x - d.y * 1.5, pommel.y + d.x * 1.5, ferruleA.x - d.y * 1.5, ferruleA.y + d.x * 1.5, 1.0, pal.handleWrap);
  inkDisc(b, pommel, 2.5, pal.gold);
  b.set(pommel.x - 0.6, pommel.y - 0.6, pal.goldHi);

  // rectangular roller head (rounded corners)
  const L = ROLLER_HALF_L; const T = ROLLER_HALF_T; const rr = 3.2;
  const pts = [P(-L + rr, -T), P(L - rr, -T), P(L, -T + rr), P(L, T - rr), P(L - rr, T), P(-L + rr, T), P(-L, T - rr), P(-L, -T + rr)];
  inkPoly(b, pts, pal.roller, 2.8);
  // end caps (slightly brighter rims)
  b.poly([P2(L - 4.6, -T + 1.2), P2(L - 1.8, -T + 1.2), P2(L - 1.8, T - 1.2), P2(L - 4.6, T - 1.2)], pal.rollerHi);
  b.poly([P2(-L + 1.8, -T + 1.2), P2(-L + 4.6, -T + 1.2), P2(-L + 4.6, T - 1.2), P2(-L + 1.8, T - 1.2)], pal.rollerHi);
  // rose / ember painted band around the middle
  b.poly([P2(-3.4, -T + 1.1), P2(3.4, -T + 1.1), P2(3.4, T - 1.1), P2(-3.4, T - 1.1)], pal.bandRose);
  b.poly([P2(-2.4, -T + 2.0), P2(-0.9, -T + 2.0), P2(-0.9, T - 2.3), P2(-2.4, T - 2.3)], pal.bandRoseHi);
  b.poly([P2(1.2, -T + 2.0), P2(2.6, -T + 2.0), P2(2.6, T - 2.3), P2(1.2, T - 2.3)], pal.bandRoseDk);
  // ink separators around the band
  for (const a of [-3.5, 3.5]) {
    const q0 = P(a, -T + 0.4); const q1 = P(a, T - 0.4);
    b.line(q0.x, q0.y, q1.x, q1.y, 1.5, INK);
  }
  // cylinder highlight + underside shade
  const h0 = P(-L + 5.4, -T + 2.5); const h1 = P(L - 5.2, -T + 2.5);
  b.line(h0.x, h0.y, h1.x, h1.y, 1.9, pal.rollerHi);
  const s0 = P(-L + 5.2, T - 1.9); const s1 = P(L - 5.2, T - 1.9);
  b.line(s0.x, s0.y, s1.x, s1.y, 1.8, pal.rollerDk);
  // rivets on the roller flanks
  for (const a of [-8.2, 8.2]) {
    const q = P(a, -1.0);
    b.set(q.x, q.y, pal.rollerDk);
    const q2 = P(a + 0.9, 1.2);
    b.set(q2.x, q2.y, pal.rollerDk);
  }

  // gold ferrule collar over the handle/roller junction (drawn last so it reads on the near side)
  b.line(ferruleA.x, ferruleA.y, ferruleB.x, ferruleB.y, 9.8, INK);
  b.line(ferruleA.x, ferruleA.y, ferruleB.x, ferruleB.y, 7.2, pal.gold);
  const fd = v(-d.y, d.x); // across the handle
  b.line(ferruleA.x + fd.x * 2.2 - d.x * 1.0, ferruleA.y + fd.y * 2.2 - d.y * 1.0, ferruleB.x + fd.x * 2.2, ferruleB.y + fd.y * 2.2, 2.0, pal.goldHi);
  b.line(ferruleA.x - fd.x * 2.3 - d.x * 1.0, ferruleA.y - fd.y * 2.3 - d.y * 1.0, ferruleB.x - fd.x * 2.3, ferruleB.y - fd.y * 2.3, 1.9, pal.goldDk);
  const fMid = mix(ferruleA, ferruleB, 0.34);
  inkDisc(b, fMid, 1.5, pal.bandRose);
  b.set(fMid.x - 0.4, fMid.y - 0.4, pal.bandRoseHi);
}

// ── standard pose renderer ───────────────────────────────────────────────────
function drawPose(p: CPose, pal: CPal, rim: boolean): PixBuf {
  const b = new PixBuf(80, 80);
  if (p.fxBefore) p.fxBefore(b, pal);
  const u = norm(sub(p.chest, p.hip));
  const f = { x: -u.y, y: u.x };
  const fr: CFr = { u, f };

  drawHalo(b, p.halo, p.haloR, p.haloRay, p.haloDim, pal);

  // legs & boots peeking below the coat hem (hips capped so thick thighs never dip through the floor)
  const capHip = (q: V): V => v(q.x, Math.min(q.y, 67.0));
  const hipJF = capHip(add(add(p.hip, mul(f, 6.0)), mul(u, -3.0)));
  const hipJB = capHip(add(add(p.hip, mul(f, -6.0)), mul(u, -3.0)));
  drawLeg(b, hipJB, p.footB, p.bootB, f, true, pal);
  drawLeg(b, hipJF, p.footF, p.bootF, f, false, pal);

  drawCoat(b, p, f, u, pal);

  const shF = add(add(p.chest, mul(f, 13.0)), mul(u, -1.6));
  const shB = add(add(p.chest, mul(f, -13.0)), mul(u, -1.6));

  if (!p.backArmFront) {
    drawSleeve(b, shB, p.handB, p.rB, f, u, true, pal, p.armPrefB, p.handDirB, false);
  }
  drawMask(b, p, pal);
  if (p.backArmFront) {
    drawSleeve(b, shB, p.handB, p.rB, f, u, true, pal, p.armPrefB, p.handDirB, false);
  }
  drawRoller(b, p.handF, p.roller, p.rollerAng, pal);
  drawSleeve(b, shF, p.handF, p.rF, f, u, false, pal, p.armPrefF, undefined, true);

  // baked 1 px lighter rim on the upper/back contour (before FX so glows stay crisp)
  rimPass(b, pal.rimLight, 0.46);
  if (p.fxAfter) p.fxAfter(b, pal);
  b.outline(rim ? pal.flash : INK);
  return b;
}

// ── collapsed heap renderer (down / death settle) ────────────────────────────
function drawHeapPose(p: CPose, pal: CPal, rim: boolean): PixBuf {
  const b = new PixBuf(80, 80);
  if (p.fxBefore) p.fxBefore(b, pal);
  const H = p.heap ?? { cx: 41, top: 57 };
  const X = H.cx; const T = H.top; const B = 71.2;

  drawHalo(b, p.halo, p.haloR, p.haloRay, p.haloDim, pal);

  // boots poke out of the mound on the right
  drawBootBig(b, p.footB, p.bootB, true, pal);
  drawBootBig(b, p.footF, p.bootF, false, pal);

  // pooled coat mound
  const mound = [
    v(X - 25, B - 2.4), v(X - 27.5, (T + B) / 2 + 2.5), v(X - 22, T + 3.2), v(X - 13, T + 0.2),
    v(X - 2, T + 1.7), v(X + 8, T + 0.2), v(X + 18, T + 3.2), v(X + 24.6, T + 9), v(X + 25.4, B - 2.4),
  ];
  // lining rim behind the mound (left tail)
  inkDisc(b, v(X - 22.5, B - 8.5), 6.2, pal.liningDk);
  inkDisc(b, v(X - 23.5, B - 15), 4.8, pal.liningDk);
  stroke(b, arcPts(v(X - 22.5, B - 8.5), 6.2, 1.8, 2.8, 3), 1.4, pal.lining);
  inkPoly(b, mound, pal.coat, 2.8);
  // hump shade + top highlight
  b.poly([
    [X - 21, T + 8], [X - 13, T + 1.4], [X - 2, T + 3], [X - 4, T + 12], [X - 14, T + 4.6], [X - 22.5, T + 13],
  ], pal.coatDk);
  stroke(b, [v(X - 13, T + 1.6), v(X - 2, T + 3), v(X + 8, T + 1.6), v(X + 17, T + 4.4)], 1.9, pal.coatHi);
  // fur-like hem rolls
  const lobes: Array<[number, number, number]> = [
    [X - 19, B - 4.4, 5.0], [X - 7, B - 3.3, 5.6], [X + 6, B - 3.3, 5.6], [X + 18, B - 4.2, 5.0],
  ];
  for (const [lx, ly, r] of lobes) inkDisc(b, v(lx, ly), r, pal.coat);
  for (const [lx, ly, r] of lobes) {
    stroke(b, arcPts(v(lx, ly), r - 1.2, 0.25, 0.95, 3), 1.8, pal.coatDk);
    stroke(b, arcPts(v(lx, ly), r - 1.4, 3.5, 4.3, 3), 1.5, pal.coatHi);
    stroke(b, arcPts(v(lx, ly), r - 0.9, 0.9, 2.0, 4), 1.8, pal.gold);
  }
  // draped rose/crimson lining band across the mound (kept above the floor)
  const Y = (dy: number): number => Math.min(T + dy, 72.2);
  const band = [v(X - 14, Y(6.5)), v(X - 9, Y(4.6)), v(X - 4, Y(8)), v(X + 1, Y(13.5)), v(X + 2, Y(19.2)), v(X - 3, Y(18)), v(X - 5.5, Y(12.5)), v(X - 9.5, Y(9.6)), v(X - 14, Y(10.5))];
  inkPoly(b, band, pal.lining, 2.4);
  b.poly([v(X - 12.6, Y(8)), v(X - 9, Y(6.6)), v(X - 5.4, Y(10)), v(X - 1.6, Y(14.6)), v(X - 3, Y(15)), v(X - 7.4, Y(11.4)), v(X - 10.6, Y(10.4))].map((q) => [q.x, q.y] as [number, number]), pal.liningDk);
  stroke(b, [v(X - 13.6, Y(6.2)), v(X - 9, Y(4.4)), v(X - 4.4, Y(7.6))], 1.5, pal.gold);
  stroke(b, [v(X + 0.8, Y(14)), v(X + 1.8, Y(18.8))], 1.4, pal.gold);

  // back hand splayed on the ground behind the head
  drawBigHand(b, p.handB, v(-1, 0.2), p.rB, true, pal);
  // ruff + fallen mask
  drawMask(b, p, pal);
  // roller lying across the heap
  drawRoller(b, p.handF, p.roller, p.rollerAng, pal);
  drawBigHand(b, p.handF, norm(sub(p.roller, p.handF)), p.rF, false, pal);

  rimPass(b, pal.rimLight, 0.46);
  if (p.fxAfter) p.fxAfter(b, pal);
  b.outline(rim ? pal.flash : INK);
  return b;
}

// ── pose construction ────────────────────────────────────────────────────────
const BASE: CPose = {
  hip: v(40, 62), chest: v(40, 45), head: v(49.5, 30),
  maskAng: 0.14,
  halo: v(43.5, 21.2), haloR: 11.2, haloRay: 1, haloDim: false,
  footF: v(54.5, 75.2), footB: v(30, 75.2), bootF: v(1, 0), bootB: v(1, 0),
  handF: v(59, 51.5), handB: v(15, 58.5), rF: 5.2, rB: 4.8,
  roller: v(66.2, 19.2), rollerAng: -Math.PI / 2,
  visor: 2, flare: 1, squash: 1, tight: 1, sway: v(0, 0), air: false, backArmFront: false,
};

function mk(o: Partial<CPose>): CPose {
  return { ...BASE, ...o };
}

// —— FX snippets (normal tells amber/paper, Verdict RED, Gallery Sweep YELLOW, Color Rain PURPLE) ——
const fxStompDust = (b: PixBuf, pal: CPal): void => {
  puff(b, 13, 71.5, 2.8, pal.dust);
  puff(b, 72, 71, 2.3, pal.dust);
};
const fxHardLand = (b: PixBuf, pal: CPal): void => {
  puff(b, 14.5, 71.2, 2.8, pal.dust);
  puff(b, 70, 71, 2.6, pal.dust);
};
const fxAuraIn = (b: PixBuf, pal: CPal): void => {
  for (const [x0, y0, x1, y1] of [[10, 46, 18, 48], [12, 30, 20, 35], [68, 36, 60, 39], [70, 52, 62, 52], [40, 18, 40, 26]]) {
    b.line(x0, y0, x1, y1, 2.6, INK);
    b.line(x0, y0, x1, y1, 1.2, pal.liningDk);
  }
};
const fxAuraBurst = (b: PixBuf, pal: CPal): void => {
  // jagged lining/gold aura spikes behind the body + floor ring
  const spikes: Array<[number, number, number, number, RGB]> = [
    [25, 42, 8, 30.5, pal.lining], [22, 53, 8.5, 46, pal.goldHi], [27, 33, 16, 18, pal.goldHi], [21, 62, 9.5, 58.5, pal.lining],
    [57, 38, 69.5, 27, pal.lining], [63, 48, 73.5, 43, pal.goldHi], [55, 28, 63.5, 14, pal.goldHi], [63, 60, 72, 61.5, pal.lining],
  ];
  for (const [x0, y0, x1, y1, col] of spikes) {
    b.line(x0, y0, x1, y1, 4.8, INK);
    b.line(x0, y0, x1, y1, 2.6, col);
  }
  if (pal.ascendant) {
    // extra ember-gold spikes flanking the crown + low flecks
    const extra: Array<[number, number, number, number]> = [[11, 39, 5.5, 31.5], [19, 24.5, 11, 14.5], [71, 34, 75, 27.5], [40, 22, 40, 8.5]];
    for (const [x0, y0, x1, y1] of extra) {
      b.line(x0, y0, x1, y1, 4.2, INK);
      b.line(x0, y0, x1, y1, 2.2, pal.gold);
      b.line(x0, y0, x1, y1, 0.9, pal.goldHi);
    }
  }
  b.line(16, 70.4, 66, 70.4, 3.4, INK);
  b.line(16, 70.4, 66, 70.4, 1.7, pal.liningHi);
};
const fxBurstSparks = (b: PixBuf, pal: CPal): void => {
  star(b, 12, 34, 2.4, pal.liningHi, pal.goldHi);
  star(b, 72, 30, 2.2, pal.goldHi, pal.lining);
  star(b, 70, 56, 2.0, pal.liningHi, pal.goldHi);
  if (pal.ascendant) {
    star(b, 9, 24, 1.8, pal.goldHi, pal.bandRose);
    star(b, 74, 45, 1.8, pal.goldHi, pal.bandRose);
    star(b, 35, 12.5, 1.8, pal.bandRoseHi, pal.gold);
  }
};
const fxBigPuffs = (b: PixBuf, pal: CPal): void => {
  puff(b, 12, 71.5, 3.2, pal.dust);
  puff(b, 72, 71, 2.6, pal.dust);
};
const fxSwingTrail = (b: PixBuf, pal: CPal): void => {
  stroke(b, [v(44, 35), v(56, 28.5), v(67, 33), v(72, 43)], 5.6, INK);
  stroke(b, [v(44, 35), v(56, 28.5), v(67, 33), v(72, 43)], 3.4, AMBER);
  stroke(b, [v(50, 32.4), v(58, 29.4), v(66, 33.4)], 1.6, PAPER);
  star(b, 70, 27.5, 2.0, PAPER, AMBER);
  star(b, 72.2, 47.5, 1.8, PAPER, AMBER);
};
const fxSwingFade = (b: PixBuf, pal: CPal): void => {
  tick(b, 58, 66, 66, 68, PAPER, 1.8);
  tick(b, 62, 71, 69, 72, AMBER, 1.6);
  puff(b, 14, 71, 2.0, pal.dust);
  star(b, 71.5, 58.5, 1.7, PAPER, AMBER);
};
const fxChargeDust = (b: PixBuf, pal: CPal): void => {
  puff(b, 14, 72, 3.0, pal.dust);
  puff(b, 47, 72.5, 2.1, pal.dust);
};
const fxChargeLines = (b: PixBuf, pal: CPal): void => {
  tick(b, 6.5, 37, 21, 40.5, PAPER, 1.9);
  tick(b, 6, 48, 19, 50, AMBER, 1.9);
  tick(b, 7, 59, 21, 59.5, PAPER, 1.9);
  tick(b, 13, 29.5, 24, 33, AMBER, 1.6);
  star(b, 21, 67.5, 2.2, PAPER, AMBER);
};
const fxVerdictWind = (b: PixBuf, pal: CPal): void => {
  star(b, 68.5, 9.5, 2.2, RED_HI, RED);
  star(b, 34.5, 10.5, 2.0, RED_HI, YEL);
  tick(b, 62, 26, 68, 30, RED_HI, 1.5);
  tick(b, 40, 27, 34, 31, RED, 1.5);
  if (pal.ascendant) { star(b, 52, 6.8, 1.8, RED_HI, YEL); tick(b, 22, 22, 16.5, 26, pal.goldHi, 1.5); }
};
const fxVerdictDrop = (b: PixBuf, pal: CPal): void => {
  tick(b, 48, 9, 46.5, 20, RED_HI, 1.9);
  tick(b, 58, 6.5, 59.5, 17, RED, 1.9);
  tick(b, 70, 11, 68.5, 21, RED_HI, 1.9);
  if (pal.ascendant) { tick(b, 38.5, 8.5, 40, 17.5, RED, 1.6); star(b, 64, 9.5, 1.7, RED_HI, RED); }
};
const fxVerdictImpact = (b: PixBuf, pal: CPal): void => {
  // cracks ripping out from under the buried roller (ember-red)
  hotCrack(b, [v(46, 72.4), v(38, 70.8), v(29, 72.4)], RED, RED_HI);
  hotCrack(b, [v(72.5, 70.8), v(75, 71.6)], RED, RED_HI);
  hotCrack(b, [v(55, 72.4), v(51, 74.2)], RED_HI, RED);
  hotCrack(b, [v(61, 73), v(66, 74.2)], RED_DK, RED);
  // shock spikes bursting up around the crater
  tick(b, 54.5, 62, 48.5, 46, RED_HI, 2.4);
  tick(b, 58, 61, 67, 45.5, RED, 2.4);
  tick(b, 50, 61.5, 37, 53, RED, 2.2);
  tick(b, 65, 61, 74, 54.5, RED_HI, 2.0);
  star(b, 45.5, 45, 3.0, RED_HI, RED);
  star(b, 69.5, 43.5, 2.4, RED_HI, YEL);
  star(b, 32, 63, 2.2, RED, YEL);
  if (pal.ascendant) {
    auraTick(b, pal, 25, 48, 19, 41.5);
    auraTick(b, pal, 20, 58, 13.5, 55);
    auraTick(b, pal, 69.5, 38.5, 73.5, 32.5);
    hotCrack(b, [v(11, 72.4), v(6.2, 73.2)], pal.bandRose, pal.goldHi);
  }
};
const fxVerdictRecover = (b: PixBuf, pal: CPal): void => {
  crack(b, [v(47, 73.2), v(40, 72.2), v(33, 73.3)], RED_DK);
  crack(b, [v(56, 73.6), v(62, 73.1)], RED_DK);
  puff(b, 14, 71.2, 2.2, pal.dust);
  puff(b, 71.5, 70.8, 1.9, pal.dust);
  star(b, 28, 66.5, 1.6, RED_HI, RED);
  auraTick(b, pal, 18, 61, 13, 56.5);
};
const fxGalleryDust = (b: PixBuf, pal: CPal): void => {
  puff(b, 22, 70.8, 2.2, pal.dust);
  puff(b, 39, 71.5, 1.6, pal.dust);
};
const fxGalleryWave = (b: PixBuf, pal: CPal): void => {
  stroke(b, [v(38, 71), v(48, 72), v(60, 72.4), v(70, 71.6)], 4.4, INK);
  stroke(b, [v(38, 71), v(48, 72), v(60, 72.4), v(70, 71.6)], 2.3, YEL);
  stroke(b, [v(40, 71.2), v(48, 71.9), v(58, 72.2)], 1.1, YEL_HI);
  tick(b, 44, 67.8, 54, 68.8, YEL_HI, 1.6);
  tick(b, 60, 62.8, 68, 63.8, EMBER, 1.6);
  star(b, 72.2, 63.5, 2.0, YEL_HI, EMBER);
  star(b, 72.2, 68.5, 1.7, YEL_HI, YEL);
};
const fxGalleryExtend = (b: PixBuf, pal: CPal): void => {
  stroke(b, [v(33, 70.4), v(45, 72), v(59, 72.5), v(72, 71)], 5.0, INK);
  stroke(b, [v(33, 70.4), v(45, 72), v(59, 72.5), v(72, 71)], 2.7, YEL);
  stroke(b, [v(36, 70.9), v(45, 71.8), v(57, 72.2), v(66, 71.8)], 1.2, YEL_HI);
  tick(b, 42, 66.8, 54, 67.7, YEL_HI, 1.7);
  tick(b, 58, 61.4, 69, 61.9, EMBER, 1.7);
  tick(b, 50, 55, 60, 54, YEL, 1.6);
  star(b, 72, 60.5, 2.1, YEL_HI, EMBER);
  star(b, 72.2, 66.5, 1.8, YEL_HI, YEL);
  if (pal.ascendant) { tick(b, 30, 64, 22, 62, pal.goldHi, 1.5); star(b, 72.6, 55, 1.6, PAPER, EMBER); }
};
const fxGalleryFade = (b: PixBuf, pal: CPal): void => {
  stroke(b, [v(46, 71.4), v(56, 72), v(66, 71.4)], 3.8, INK);
  stroke(b, [v(46, 71.4), v(56, 72), v(66, 71.4)], 1.9, YEL);
  tick(b, 60, 66, 68, 66.5, EMBER, 1.5);
  puff(b, 16, 71, 2.0, pal.dust);
  star(b, 71.5, 59.5, 1.6, YEL_HI, EMBER);
};
const fxRainRise = (b: PixBuf, pal: CPal): void => {
  star(b, 55, 11.5, 1.9, VIO_HI, VIO);
  star(b, 70, 25, 1.8, VIO_HI, VIO_DK);
  gemMote(b, 46.5, 19, pal.lining, pal.liningHi);
  mote(b, 73.5, 35, 42, VIO, VIO_HI);
  mote(b, 43, 34, 40, VIO_HI, pal.bandRoseHi);
  tick(b, 60, 8.5, 68, 7.5, VIO, 1.3);
  if (pal.ascendant) star(b, 36.5, 26.5, 1.5, VIO_HI, pal.goldHi);
};
const fxRainFall2 = (b: PixBuf, pal: CPal): void => {
  // falling violet colour-rain motes with a few rose / gold accents
  star(b, 45, 13.5, 1.9, VIO_HI, VIO);
  star(b, 70.5, 29, 1.8, VIO_HI, VIO_DK);
  mote(b, 38.5, 22, 30, VIO, VIO_HI);
  mote(b, 74, 42, 51, VIO_HI, pal.bandRoseHi);
  mote(b, 61, 55, 63, VIO, VIO_HI);
  star(b, 47, 53, 1.7, pal.liningHi, VIO);
  gemMote(b, 68.5, 45.5, pal.lining, pal.liningHi);
  gemMote(b, 53.5, 35.5, VIO, VIO_HI);
  if (pal.ascendant) { mote(b, 31, 40, 46, pal.gold, pal.goldHi); star(b, 26.5, 34.5, 1.5, VIO_HI, pal.goldHi); }
};
const fxRainFall3 = (b: PixBuf, pal: CPal): void => {
  star(b, 62, 54.5, 1.9, VIO_HI, VIO);
  star(b, 38.5, 38, 1.7, VIO_HI, VIO_DK);
  mote(b, 46.5, 12, 21, VIO, VIO_HI);
  mote(b, 73.5, 44, 53, VIO_HI, VIO_HI);
  mote(b, 55, 60, 68, VIO, VIO_HI);
  mote(b, 30, 46, 53, VIO, VIO_HI);
  star(b, 66.5, 36, 1.6, pal.liningHi, VIO);
  gemMote(b, 43, 55.5, VIO, VIO_HI);
  gemMote(b, 35, 64.5, pal.lining, pal.liningHi);
  if (pal.ascendant) { mote(b, 66, 22, 28, pal.gold, pal.goldHi); star(b, 51, 67.5, 1.5, VIO_HI, pal.goldHi); }
};
const fxRainSettle = (b: PixBuf, pal: CPal): void => {
  star(b, 67, 38, 1.7, VIO_HI, VIO);
  mote(b, 73, 46, 51, VIO, VIO_HI);
  gemMote(b, 36, 56, VIO, VIO_HI);
  mote(b, 46, 31, 36, VIO_HI, pal.bandRoseHi);
};
const fxBrokenDizzy0 = (b: PixBuf, pal: CPal): void => {
  star(b, 60, 25.5, 2.2, pal.bandRoseHi, pal.bandRose);
  star(b, 67.5, 29.5, 1.6, PAPER, AMBER);
  b.set(66, 21.5, PAPER); b.set(68.5, 22.5, AMBER); b.set(53.5, 22, PAPER);
};
const fxBrokenDizzy1 = (b: PixBuf, pal: CPal): void => {
  star(b, 63, 28, 1.9, PAPER, AMBER);
  tick(b, 51.5, 22, 57.5, 20.5, AMBER, 1.4);
  star(b, 69, 25.5, 1.6, pal.bandRoseHi, pal.bandRose);
};

// Backhand Roller (normal-class reverse sweep punishing hugging / behind)
const fxBackhandCoil = (b: PixBuf, pal: CPal): void => {
  // amber/paper tell: sweep arcs starting low behind the back + ground scuff
  tick(b, 11.5, 54, 6, 57, AMBER, 1.5);
  tick(b, 12, 68, 6.2, 65.5, PAPER, 1.5);
  star(b, 10, 50.5, 1.8, PAPER, AMBER);
  star(b, 57.5, 23.5, 1.6, PAPER, AMBER);
  tick(b, 52, 29, 56.5, 25.5, AMBER, 1.4);
  puff(b, 20.5, 71.5, 2.0, pal.dust);
};
const fxBackhandSweep = (b: PixBuf, pal: CPal): void => {
  // wide low sweep arc travelling around the back side + dust
  hotTrail(b, earcPts(41, 63, 26, 8.2, 0.14 * Math.PI, 0.88 * Math.PI, 8), 4.4, AMBER, PAPER);
  fadeTrail(b, earcPts(41, 63, 21, 6.2, 0.22 * Math.PI, 0.78 * Math.PI, 5), 2.2, AMBER, PAPER);
  puff(b, 64.5, 71.2, 2.2, pal.dust);
  puff(b, 70.5, 69.5, 1.8, pal.dust);
  puff(b, 8.5, 69.5, 2.0, pal.dust);
  star(b, 8.8, 53, 2.0, PAPER, AMBER);
  star(b, 12.5, 46.5, 1.6, PAPER, AMBER);
  if (pal.ascendant) { tick(b, 15.5, 44, 10, 41, pal.goldHi, 1.4); }
};
const fxBackhandFollow = (b: PixBuf, pal: CPal): void => {
  // follow-through: dust arc whipping across the front, roller wide on the right
  hotTrail(b, earcPts(40, 64, 27, 7.6, 0.1 * Math.PI, 0.74 * Math.PI, 7), 4.4, AMBER, PAPER);
  fadeTrail(b, earcPts(45, 62.5, 29, 5.0, 0.02 * Math.PI, 0.34 * Math.PI, 4), 2.4, AMBER, PAPER);
  puff(b, 14, 71.5, 2.3, pal.dust);
  puff(b, 21.5, 72.2, 1.8, pal.dust);
  puff(b, 60, 72.4, 2.2, pal.dust);
  puff(b, 67, 72.8, 1.7, pal.dust);
  star(b, 71, 53.5, 2.0, PAPER, AMBER);
  star(b, 72, 66.5, 1.8, PAPER, AMBER);
  star(b, 68.5, 71.5, 1.6, AMBER, PAPER);
  tick(b, 65.5, 46.5, 70, 43, AMBER, 1.5);
  if (pal.ascendant) { tick(b, 68.5, 48.5, 72.5, 43.5, pal.goldHi, 1.5); }
};
const fxBackhandRecover = (b: PixBuf, pal: CPal): void => {
  crack(b, [v(55, 74), v(48, 73.2), v(42, 74.2)], AMBER_DK);
  crack(b, [v(64, 73.6), v(70, 73.2)], AMBER_DK);
  puff(b, 11.5, 71.2, 2.0, pal.dust);
  puff(b, 71.5, 71, 1.8, pal.dust);
  star(b, 26.5, 67, 1.6, PAPER, AMBER);
  star(b, 66.5, 52.5, 1.5, AMBER, PAPER);
  if (pal.ascendant) { tick(b, 30, 56, 25, 52.5, pal.goldHi, 1.4); }
};

const POSES: Record<string, CPose[]> = {
  idle: [
    // 0 regal stillness, staff planted upright like a sceptre
    mk({ visor: 2 }),
    // 1 inhale: coat rises, halo and roller lift a hair
    mk({
      hip: v(40, 61.2), chest: v(40, 44.2), head: v(49.5, 29.1), halo: v(43.5, 20.3), haloR: 11.4,
      handF: v(59, 50.5), handB: v(14.5, 57.6), roller: v(66.4, 18.3), visor: 2, flare: 1.03,
    }),
    // 2
    mk({ head: v(49.8, 30), halo: v(43.8, 21.2), haloR: 11.2, handF: v(59.2, 51.6), handB: v(15.5, 58.5), roller: v(66.2, 19.3), visor: 1, flare: 1.0 }),
    // 3 exhale: weight settles, hem rolls
    mk({
      hip: v(40, 62.5), chest: v(40, 45.5), head: v(50, 30.6), halo: v(43.8, 21.7), haloR: 11.0,
      handF: v(59, 52.2), handB: v(15.5, 59.2), roller: v(66, 20.1), visor: 1, flare: 1.04, sway: v(-0.6, 0.5),
    }),
  ],
  walk: [
    // 0 front boot steps forward, staff thumps the floor like a sceptre
    mk({
      hip: v(40.5, 61.5), chest: v(40.5, 44.5), head: v(50, 29.6), maskAng: 0.16, halo: v(44, 20.8),
      footF: v(57, 75.2), footB: v(27, 75.2), handF: v(60, 49.5), handB: v(14.5, 58), roller: v(67, 22),
      visor: 2, flare: 1.08, squash: 0.98, sway: v(0.8, 0.3), fxBefore: fxStompDust,
    }),
    mk({
      hip: v(40.5, 62.8), chest: v(40.5, 45.8), head: v(50, 30.6), maskAng: 0.16, halo: v(44, 21.8), haloR: 11.0,
      footF: v(57, 75.2), footB: v(27, 75.2), handF: v(60, 50.4), handB: v(15, 59.2), roller: v(67, 23),
      visor: 1, flare: 1.1, squash: 0.95, sway: v(1.2, 0.6),
    }),
    mk({
      hip: v(40, 61.5), chest: v(40, 44.5), head: v(49.8, 29.6), halo: v(43.8, 20.8),
      footF: v(48, 75.2), footB: v(36, 72.5), handF: v(59, 47.5), handB: v(15.5, 58), roller: v(65.5, 19.8),
      visor: 1, flare: 1.05, squash: 0.98, sway: v(-0.4, 0),
    }),
    mk({
      hip: v(40.5, 61.5), chest: v(40.5, 44.5), head: v(50, 29.6), maskAng: 0.16, halo: v(44, 20.8),
      footF: v(31, 75.2), footB: v(55, 75.2), handF: v(60, 49.5), handB: v(14.5, 58), roller: v(67, 22),
      visor: 2, flare: 1.08, squash: 0.98, sway: v(0.8, 0.3), fxBefore: fxStompDust,
    }),
    mk({
      hip: v(40.5, 62.8), chest: v(40.5, 45.8), head: v(50, 30.6), maskAng: 0.16, halo: v(44, 21.8), haloR: 11.0,
      footF: v(31, 75.2), footB: v(55, 75.2), handF: v(60, 50.4), handB: v(15, 59.2), roller: v(67, 23),
      visor: 1, flare: 1.1, squash: 0.95, sway: v(1.2, 0.6),
    }),
    mk({
      hip: v(40, 61.5), chest: v(40, 44.5), head: v(49.8, 29.6), halo: v(43.8, 20.8),
      footF: v(36, 72.5), footB: v(48, 75.2), handF: v(59, 47.5), handB: v(15.5, 58), roller: v(65.5, 19.8),
      visor: 1, flare: 1.05, squash: 0.98, sway: v(-0.4, 0),
    }),
  ],
  run: [
    mk({
      hip: v(40, 60.5), chest: v(46, 43.5), head: v(52.5, 27.6), maskAng: 0.3, halo: v(43.5, 20.4), haloR: 11.0,
      footF: v(58, 74.5), footB: v(24, 73.5), handF: v(56, 46.5), handB: v(26, 44), roller: v(63, 35.5), rollerAng: -1.1,
      visor: 2, flare: 1.12, squash: 0.98, sway: v(-4, -1.6),
    }),
    mk({
      hip: v(41, 62), chest: v(47, 45), head: v(53.5, 29), maskAng: 0.3, halo: v(44.5, 21.6), haloR: 11.0,
      footF: v(57, 74.5), footB: v(23, 71), handF: v(57, 48), handB: v(25, 45.5), roller: v(64.5, 37), rollerAng: -1.05,
      visor: 2, flare: 1.14, squash: 0.95, sway: v(-4.5, -1.2),
    }),
    mk({
      hip: v(40, 60), chest: v(46, 43), head: v(52.5, 27), maskAng: 0.28, halo: v(43.5, 20), haloR: 11.0,
      footF: v(42, 74.5), footB: v(31, 69), handF: v(57, 47), handB: v(24, 46), roller: v(64, 36.5), rollerAng: -1.12,
      visor: 1, flare: 1.1, squash: 0.98, sway: v(-4, -2.1),
    }),
    mk({
      hip: v(40, 60.5), chest: v(46, 43.5), head: v(52.5, 27.6), maskAng: 0.3, halo: v(43.5, 20.4), haloR: 11.0,
      footF: v(29, 73.5), footB: v(56, 74.5), handF: v(56.5, 46), handB: v(27, 42.5), roller: v(63.5, 35), rollerAng: -1.08,
      visor: 2, flare: 1.12, squash: 0.98, sway: v(-4, -1.6),
    }),
    mk({
      hip: v(41, 62), chest: v(47, 45), head: v(53.5, 29), maskAng: 0.3, halo: v(44.5, 21.6), haloR: 11.0,
      footF: v(30, 71), footB: v(55, 74.5), handF: v(57.5, 47.5), handB: v(26, 44), roller: v(65, 36.5), rollerAng: -1.03,
      visor: 2, flare: 1.14, squash: 0.95, sway: v(-4.5, -1.2),
    }),
    mk({
      hip: v(40, 60), chest: v(46, 43), head: v(52.5, 27), maskAng: 0.28, halo: v(43.5, 20), haloR: 11.0,
      footF: v(37, 69), footB: v(47, 74.5), handF: v(56.5, 47), handB: v(24, 45), roller: v(63.5, 36.5), rollerAng: -1.12,
      visor: 1, flare: 1.1, squash: 0.98, sway: v(-4, -2.1),
    }),
  ],
  jump: [
    mk({
      hip: v(40, 61), chest: v(40, 44.5), head: v(49.5, 29), halo: v(43.5, 20.8), haloR: 11.2,
      footF: v(53, 68.5), footB: v(33, 70), handF: v(58, 47), handB: v(17, 52), roller: v(64.5, 24), rollerAng: -1.15,
      visor: 2, flare: 1.12, squash: 0.94, tight: 0.96, sway: v(0.6, 1.2), air: true,
    }),
  ],
  fall: [
    mk({
      hip: v(40, 63), chest: v(40, 47), head: v(49.5, 31), maskAng: 0.16, halo: v(43.5, 22.4), haloR: 11.0,
      footF: v(56, 73.5), footB: v(29, 71.5), handF: v(58, 50), handB: v(14, 54), roller: v(64, 27), rollerAng: -0.95,
      visor: 2, flare: 1.16, squash: 0.95, tight: 0.96, sway: v(0.8, 1.6), air: true,
    }),
  ],
  land: [
    mk({
      hip: v(40, 66.5), chest: v(40, 51), head: v(50, 35), maskAng: 0.2, halo: v(44, 25.6), haloR: 11.0,
      footF: v(58, 75.2), footB: v(23, 75.2), handF: v(58, 53), handB: v(12, 62), roller: v(64.5, 27.5), rollerAng: -1.25,
      visor: 2, flare: 1.25, squash: 0.8, sway: v(-1.6, 2), fxBefore: fxHardLand,
    }),
  ],
  hurt: [
    mk({
      hip: v(38.5, 62), chest: v(38, 45), head: v(46.5, 29.8), maskAng: 0.02, halo: v(42, 21.8), haloR: 11.0,
      footF: v(53, 74), footB: v(27, 75.2), handF: v(60, 48), handB: v(13.5, 56), roller: v(66.5, 20.6), rollerAng: -1.45,
      visor: 2, flare: 1.06, squash: 0.98, sway: v(1.6, 0),
      fxAfter: (b, pal) => { star(b, 53, 31, 3.0, pal.bandRoseHi, pal.bandRose); tick(b, 59, 38, 65, 35.5, PAPER, 1.5); star(b, 69.5, 31.5, 1.6, PAPER, AMBER); },
    }),
  ],
  launched: [
    mk({
      hip: v(41, 53), chest: v(32, 42), head: v(27, 29.5), maskAng: -0.65, halo: v(21.5, 23), haloR: 10.8, haloRay: 1.05,
      footF: v(58, 64), footB: v(57, 71.5), bootF: v(0.9, -0.4), bootB: v(0.9, 0.2),
      handF: v(44, 40), handB: v(17, 44), roller: v(54, 29), rollerAng: -1.0,
      visor: 2, flare: 1.12, squash: 0.9, tight: 0.8, sway: v(-2, 2), air: true,
      armPrefF: v(0.3, 1), armPrefB: v(-0.3, 1),
    }),
  ],
  down: [
    // 0 impact bounce: heap hits, halo jolted, boots kicked up, roller still rocking
    mk({
      hip: v(41, 56), chest: v(36, 48), head: v(24, 63), maskAng: -1.32,
      halo: v(24, 47), haloR: 10.6, haloRay: 1.0,
      footF: v(66, 72.5), footB: v(61, 64.5), bootF: v(0.95, -0.3), bootB: v(0.8, -0.6),
      handF: v(48.5, 64.5), handB: v(11.5, 69.5), rF: 5.2, rB: 4.8,
      roller: v(59.5, 64.5), rollerAng: -0.18, visor: 1,
      heap: { cx: 41, top: 55 }, squash: 0.6, flare: 1.1, sway: v(0, 0), backArmFront: false,
    }),
    // 1 settled flat, visor dark, halo sunk behind the fallen mask
    mk({
      hip: v(41, 58), chest: v(36, 50), head: v(24.5, 65.5), maskAng: -1.25,
      halo: v(25.5, 50.5), haloR: 10.0, haloRay: 0.75, haloDim: true,
      footF: v(66.5, 73.5), footB: v(61.5, 66), bootF: v(0.95, -0.28), bootB: v(0.82, -0.56),
      handF: v(49.5, 65.5), handB: v(11, 70.5), rF: 5.2, rB: 4.8,
      roller: v(60, 66.2), rollerAng: -0.06, visor: 0,
      heap: { cx: 41, top: 57.5 }, squash: 0.56, flare: 1.1, sway: v(0, 0), backArmFront: false,
    }),
  ],
  getup: [
    // 0 pushing up off one knee, staff planted for support
    mk({
      hip: v(41.5, 66), chest: v(43, 50), head: v(50, 38.8), maskAng: 0.36, halo: v(44, 30.6), haloR: 10.8, haloRay: 0.9,
      footF: v(56, 75.2), footB: v(23, 73.5), bootB: v(0.92, 0.34),
      handF: v(50, 60.5), handB: v(22, 69.5), roller: v(61, 65.5), rollerAng: 0.12,
      visor: 1, flare: 1.12, squash: 0.8, sway: v(0.4, 1),
    }),
    // 1 heaving upright
    mk({
      hip: v(40.5, 63), chest: v(40.5, 46.5), head: v(49.5, 30.6), maskAng: 0.16, halo: v(43.8, 22.2), haloR: 11.0,
      footF: v(54, 75.2), footB: v(28, 75.2), handF: v(58, 50.5), handB: v(18, 57), roller: v(65, 26), rollerAng: -1.25,
      visor: 1, flare: 1.05, squash: 0.92, sway: v(0, 0.4),
    }),
  ],
  death: [
    // 0 lethal snap: violent backward arch, mask flung skyward, halo jolted, roller knocked back
    mk({
      hip: v(39, 61.5), chest: v(36, 45), head: v(44, 28.4), maskAng: -0.28, halo: v(39, 21.6), haloR: 11.4, haloRay: 1.3,
      footF: v(53, 75.2), footB: v(27, 75.2), handF: v(56, 40), handB: v(14, 46), roller: v(63, 21), rollerAng: -1.75,
      visor: 2, flare: 1.1, squash: 1, sway: v(2, -1),
      fxAfter: (b, pal) => {
        star(b, 52, 20, 3.2, pal.bandRoseHi, pal.bandRose); star(b, 59.5, 28.5, 2.3, PAPER, AMBER);
        tick(b, 33, 12.5, 27, 8.5, pal.bandRose, 1.6);
      },
    }),
    // 1 airborne tumble
    mk({
      hip: v(42, 52), chest: v(31, 42), head: v(25, 29), maskAng: -0.8, halo: v(20, 23), haloR: 10.5, haloRay: 1.0,
      footF: v(59, 55), footB: v(57, 64), bootF: v(0.8, -0.6), bootB: v(0.7, -0.7),
      handF: v(36, 34), handB: v(14, 48), roller: v(46, 22), rollerAng: -0.95,
      visor: 0, flare: 1.15, squash: 0.9, tight: 0.76, sway: v(-2, 2.5), air: true,
      armPrefF: v(0.3, 1), armPrefB: v(-0.3, 1),
    }),
    // 2 peak of tumble (horizontal in mid-air, limbs wheeling)
    mk({
      hip: v(45, 40), chest: v(33, 37), head: v(25, 38.5), maskAng: -1.2, halo: v(23, 27.5), haloR: 9.8, haloRay: 1.0,
      footF: v(63, 29), footB: v(61, 40), bootF: v(0.7, -0.7), bootB: v(0.85, -0.5),
      handF: v(41, 31), handB: v(15, 41), roller: v(51, 24), rollerAng: -0.6,
      visor: 0, flare: 1.14, squash: 0.85, tight: 0.64, sway: v(-2, 3), air: true,
      armPrefF: v(0, -1), armPrefB: v(-0.4, 0.6),
    }),
    // 3 ground slam bounce: the whole mass crashes in, halo jolted up, limbs and roller bounce
    mk({
      hip: v(41, 55), chest: v(36, 46), head: v(24, 61), maskAng: -1.38,
      halo: v(22, 45), haloR: 10.8, haloRay: 1.3,
      footF: v(65, 68.5), footB: v(60, 59.5), bootF: v(0.85, -0.5), bootB: v(0.62, -0.78),
      handF: v(47, 60), handB: v(11, 65), rF: 5.2, rB: 4.8,
      roller: v(58.5, 58), rollerAng: -0.45, visor: 2,
      heap: { cx: 41, top: 53.5 }, squash: 0.56, flare: 1.15, sway: v(0, 0), backArmFront: false,
      fxBefore: (b, pal) => { puff(b, 12, 71.5, 3.2, pal.dust); puff(b, 71, 71, 2.6, pal.dust); },
    }),
    // 4 collapse / settle
    mk({
      hip: v(41, 58.5), chest: v(36, 50), head: v(24.5, 65.5), maskAng: -1.28,
      halo: v(24, 51.5), haloR: 10.2, haloRay: 0.7, haloDim: true,
      footF: v(65.5, 72.5), footB: v(60.5, 65.5), bootF: v(0.95, -0.3), bootB: v(0.82, -0.56),
      handF: v(48, 66), handB: v(11.5, 69.5), rF: 5.2, rB: 4.8,
      roller: v(59, 66.6), rollerAng: -0.12, visor: 0,
      heap: { cx: 41, top: 58.5 }, squash: 0.56, flare: 1.12, sway: v(0, 0), backArmFront: false,
    }),
    // 5 final settled collapse (halo dim and sunk, visor dead, roller at rest)
    mk({
      hip: v(41, 60), chest: v(36, 52), head: v(24.5, 67), maskAng: -1.22,
      halo: v(25, 54.5), haloR: 9.8, haloRay: 0.5, haloDim: true,
      footF: v(65, 73.5), footB: v(60, 66.5), bootF: v(0.95, -0.28), bootB: v(0.82, -0.55),
      handF: v(48.5, 67.5), handB: v(10.5, 70.5), rF: 5.2, rB: 4.8,
      roller: v(59.5, 67.4), rollerAng: 0.02, visor: 0,
      heap: { cx: 41, top: 60 }, squash: 0.54, flare: 1.1, sway: v(0, 0), backArmFront: false,
    }),
  ],
  swing: [
    // 0 windup: roller hoisted back over the shoulder (amber/paper normal tell)
    mk({
      hip: v(39, 62), chest: v(38, 45), head: v(46, 29), maskAng: 0.1, halo: v(42, 21.4), haloR: 11.2,
      footF: v(50, 75.2), footB: v(25, 75.2), handF: v(40, 38), handB: v(24, 42),
      roller: v(30, 22), rollerAng: -0.45, visor: 2, flare: 1.05, squash: 1, sway: v(2, -0.8),
      fxAfter: (b, pal) => { tick(b, 24.5, 14.5, 19, 11, PAPER, 1.5); star(b, 15, 19, 1.8, PAPER, AMBER); },
    }),
    // 1 sweep: giant roller swung horizontally through the front
    mk({
      hip: v(41, 62), chest: v(44, 45.5), head: v(53, 29.8), maskAng: 0.24, halo: v(45, 21.6), haloR: 11.2,
      footF: v(55, 75.2), footB: v(25, 75.2), handF: v(50, 52), handB: v(21, 46),
      roller: v(62, 50), rollerAng: 0.08, visor: 2, flare: 1.12, squash: 1, sway: v(-3, 1.4),
      fxAfter: fxSwingTrail,
    }),
    // 2 follow-through: roller carried low past the sweep
    mk({
      hip: v(41, 62.5), chest: v(43, 46), head: v(52, 30.8), maskAng: 0.2, halo: v(44.5, 21.8), haloR: 11.2,
      footF: v(56, 75.2), footB: v(24, 75.2), handF: v(52, 56), handB: v(19, 50),
      roller: v(62, 61.5), rollerAng: 0.35, visor: 1, flare: 1.1, squash: 0.98, sway: v(-2, 1),
      fxAfter: fxSwingFade,
    }),
  ],
  bossCharge: [
    // 0 coil: drops low, levels the roller like a battering ram
    mk({
      hip: v(39, 64.5), chest: v(41, 49), head: v(48, 34), maskAng: 0.22, halo: v(42, 25.8), haloR: 11.2,
      footF: v(52, 75.2), footB: v(25, 75.2), handF: v(50, 57.5), handB: v(30, 54),
      roller: v(61.5, 55.5), rollerAng: 0.2, visor: 2, flare: 1.1, squash: 0.86, sway: v(-1, 1.5),
    }),
    // 1 full charge: low bull rush, coat streaming, roller thrust forward
    mk({
      hip: v(43, 62), chest: v(51, 48), head: v(58, 33), maskAng: 0.42, halo: v(50, 25.2), haloR: 11.2,
      footF: v(60, 74.5), footB: v(22, 72), handF: v(49.5, 55), handB: v(30, 47),
      roller: v(62, 52), rollerAng: 0.03, visor: 2, flare: 1.22, squash: 0.92, sway: v(-6, -2.8),
      fxBefore: fxChargeDust, fxAfter: fxChargeLines,
    }),
    // 2 ramming stride
    mk({
      hip: v(43, 62.5), chest: v(50.5, 48.5), head: v(57.5, 33.5), maskAng: 0.4, halo: v(49.5, 25.8), haloR: 11.2,
      footF: v(30, 72.5), footB: v(59, 74.5), handF: v(49.5, 55.5), handB: v(31, 46),
      roller: v(62, 51), rollerAng: -0.06, visor: 2, flare: 1.2, squash: 0.92, sway: v(-5.5, -2.4),
      fxAfter: fxChargeLines,
    }),
  ],
  backhand: [
    // 0 twist / coil: looks back over the shoulder, roller drawn low across the body to the back-left
    mk({
      hip: v(39.5, 63), chest: v(39, 46.5), head: v(45.2, 31.2), maskAng: -0.27, halo: v(40.2, 22.6), haloR: 11.0,
      footF: v(51.5, 75.2), footB: v(24.5, 75.2), handF: v(37.5, 54), handB: v(33.5, 53.5),
      roller: v(24, 61.5), rollerAng: 0.16, visor: 2, flare: 1.05, squash: 0.95, tight: 0.97, sway: v(2.2, -0.6),
      armPrefF: v(-0.8, 0.3), armPrefB: v(-0.6, 0.4),
      fxAfter: fxBackhandCoil,
    }),
    // 1 drives the roller horizontally around the back side: body spun, coat tails flared, wide low arc
    mk({
      hip: v(41, 63.5), chest: v(39.5, 47), head: v(36.5, 32), maskAng: -0.3, halo: v(36, 23.4), haloR: 10.9, haloRay: 1.1,
      footF: v(54, 75.2), footB: v(23, 75.2), handF: v(31, 54), handB: v(52, 43),
      roller: v(18.5, 61), rollerAng: -0.1, visor: 2, flare: 1.3, squash: 0.9, tight: 1, sway: v(4.5, 1.2),
      armPrefF: v(-0.7, 0.5), armPrefB: v(0.5, -0.5), backArmFront: true,
      fxAfter: fxBackhandSweep,
    }),
    // 2 full reverse sweep follow-through: roller whips wide out to the front-right, dust arc
    mk({
      hip: v(42, 63), chest: v(47, 46.5), head: v(55, 31.2), maskAng: 0.3, halo: v(48.5, 22), haloR: 11.0,
      footF: v(57, 75.2), footB: v(20, 75.2), handF: v(50, 56), handB: v(25, 48),
      roller: v(61.5, 62), rollerAng: 0.18, visor: 2, flare: 1.22, squash: 0.86, tight: 1, sway: v(-4.5, 1.8),
      armPrefF: v(0.3, 1), fxBefore: fxGalleryDust, fxAfter: fxBackhandFollow,
    }),
    // 3 heavy recover: hauls the roller back upright, dust and cracks settling
    mk({
      hip: v(40.5, 63.5), chest: v(41.5, 47), head: v(50.5, 32), maskAng: 0.2, halo: v(44.5, 23.4), haloR: 11.1,
      footF: v(56, 75.2), footB: v(25, 75.2), handF: v(55, 53), handB: v(19, 58),
      roller: v(61.5, 35), rollerAng: -0.95, visor: 1, flare: 1.08, squash: 0.9, tight: 1, sway: v(0.5, 0.6),
      fxAfter: fxBackhandRecover,
    }),
  ],
  verdict: [
    // 0 both hands haul the staff upward (RED tell)
    mk({
      hip: v(40, 62), chest: v(40, 45.5), head: v(48, 30), maskAng: 0.05, halo: v(43, 21.2), haloR: 11.2,
      footF: v(52, 75.2), footB: v(27, 75.2), handF: v(52, 42), handB: v(43.5, 44),
      roller: v(57, 29), rollerAng: -1.1, visor: 2, flare: 1.06, squash: 1, sway: v(0, 0.5),
      fxAfter: (b, pal) => { tick(b, 62.5, 36, 66.5, 31.5, RED, 1.5); star(b, 69.5, 39, 1.7, RED_HI, RED); },
    }),
    // 1 full overhead windup
    mk({
      hip: v(40, 61.5), chest: v(40, 44.5), head: v(47, 27.4), maskAng: -0.05, halo: v(37.5, 21.6), haloR: 11.0, haloRay: 1.15,
      footF: v(53, 75.2), footB: v(26, 75.2), handF: v(51, 26), handB: v(46, 37),
      roller: v(52, 15), rollerAng: 0.12, visor: 2, flare: 1.15, squash: 1, sway: v(0, 2.4),
      backArmFront: true, armPrefB: v(-1, 0.2), fxAfter: fxVerdictWind,
    }),
    // 2 crashing down
    mk({
      hip: v(41, 64), chest: v(42, 48.5), head: v(50, 34), maskAng: 0.18, halo: v(43.5, 25.6), haloR: 11.2,
      footF: v(57, 75.2), footB: v(23, 75.2), handF: v(55, 43), handB: v(44.5, 42),
      roller: v(62, 38), rollerAng: 0.35, visor: 2, flare: 1.1, squash: 0.88, sway: v(-1, 1.6),
      fxAfter: fxVerdictDrop,
    }),
    // 3 slam impact: whole body weight buries the roller in the floor, RED cracks / spikes / dust
    mk({
      hip: v(41, 66.5), chest: v(45, 52), head: v(53, 38.8), maskAng: 0.3, halo: v(45, 29), haloR: 11.0, haloRay: 1.2,
      footF: v(59, 75.2), footB: v(20, 75.2), handF: v(50, 62), handB: v(44, 57.5),
      roller: v(60.5, 67.6), rollerAng: 0.04, visor: 2, flare: 1.18, squash: 0.8, sway: v(-3, 3.4),
      fxBefore: fxBigPuffs, fxAfter: fxVerdictImpact,
    }),
    // 4 heavy recover
    mk({
      hip: v(40.5, 64), chest: v(42, 48), head: v(50, 34.4), maskAng: 0.2, halo: v(43.5, 24.4), haloR: 11.2,
      footF: v(56, 75.2), footB: v(24, 75.2), handF: v(51, 55), handB: v(34, 55),
      roller: v(60.5, 52), rollerAng: -0.25, visor: 1, flare: 1.1, squash: 0.86, sway: v(-1, 1.4),
      fxAfter: fxVerdictRecover,
    }),
  ],
  gallerySweep: [
    // 0 crouch & coil: roller drawn back low along the floor behind (YELLOW tell)
    mk({
      hip: v(40, 66), chest: v(41, 50), head: v(49, 35.5), maskAng: 0.22, halo: v(43, 27.8), haloR: 11.0,
      footF: v(54, 75.2), footB: v(23, 75.2), handF: v(40, 57), handB: v(34, 59),
      roller: v(21.5, 65), rollerAng: 0.1, visor: 2, flare: 1.12, squash: 0.82, sway: v(1, 1),
      fxAfter: (b, pal) => { tick(b, 17.5, 56.5, 11.5, 59.5, YEL, 1.5); tick(b, 18.5, 70.5, 11.5, 68.5, YEL_HI, 1.5); star(b, 26.5, 54, 1.8, YEL_HI, EMBER); },
    }),
    // 1 swooping low, roller flat on the floor in front
    mk({
      hip: v(41, 67.5), chest: v(45, 53), head: v(53, 39), maskAng: 0.35, halo: v(46, 30.4), haloR: 11.0,
      footF: v(57, 75.2), footB: v(21, 75.2), handF: v(47, 64.5), handB: v(41, 62),
      roller: v(61, 67.7), rollerAng: 0.04, visor: 2, flare: 1.16, squash: 0.78, sway: v(-2, 2),
      fxBefore: fxGalleryDust, fxAfter: fxGalleryWave,
    }),
    // 2 full extension: lowest, widest silhouette as the golden wave rolls out
    mk({
      hip: v(42, 68.5), chest: v(48, 55), head: v(56, 41.5), maskAng: 0.44, halo: v(48, 32), haloR: 11.0,
      footF: v(58, 75.2), footB: v(19, 74.2), handF: v(48.5, 65.5), handB: v(30, 56),
      roller: v(62.5, 67.9), rollerAng: 0.02, visor: 2, flare: 1.25, squash: 0.72, sway: v(-5, 2.4),
      fxBefore: fxGalleryDust, fxAfter: fxGalleryExtend,
    }),
    // 3 follow-through, still low
    mk({
      hip: v(41.5, 67), chest: v(45.5, 53), head: v(53, 38.8), maskAng: 0.34, halo: v(45, 29.8), haloR: 11.1,
      footF: v(57, 75.2), footB: v(22, 75.2), handF: v(50, 62.5), handB: v(38, 58),
      roller: v(61.5, 65.5), rollerAng: -0.12, visor: 1, flare: 1.14, squash: 0.78, sway: v(-2, 1.5),
      fxAfter: fxGalleryFade,
    }),
    // 4 recover upright
    mk({
      hip: v(40, 63.5), chest: v(40.5, 47), head: v(49, 31.6), maskAng: 0.16, halo: v(43.5, 23), haloR: 11.2,
      footF: v(53, 75.2), footB: v(28, 75.2), handF: v(54, 51), handB: v(17, 58),
      roller: v(64, 27), rollerAng: -1.2, visor: 1, flare: 1.05, squash: 0.9, sway: v(0, 0.4),
    }),
  ],
  colorRain: [
    // 0 weight shifts, staff starts to rise (PURPLE tell)
    mk({
      hip: v(40, 62), chest: v(40, 45), head: v(49.5, 29.5), maskAng: 0.06, halo: v(43.5, 21.2), haloR: 11.2,
      footF: v(52, 75.2), footB: v(28, 75.2), handF: v(55, 42), handB: v(40, 47),
      roller: v(62, 26), rollerAng: -1.25, visor: 2, flare: 1.04, squash: 1, sway: v(0, -0.5),
      fxAfter: (b, pal) => { star(b, 69.5, 16.5, 1.8, VIO_HI, VIO); tick(b, 57, 20, 57, 14.5, VIO, 1.3); },
    }),
    // 1 roller thrust skyward, off hand raised to summon violet colour-rain
    mk({
      hip: v(40, 61.5), chest: v(40, 44.5), head: v(48.5, 28), maskAng: -0.06, halo: v(42, 21.6), haloR: 11.2, haloRay: 1.15,
      footF: v(53, 75.2), footB: v(27, 75.2), handF: v(58, 32), handB: v(34, 25.5), handDirB: v(-0.35, -0.94),
      roller: v(65, 19.5), rollerAng: -1.35, visor: 2, flare: 1.1, squash: 1, sway: v(0, 1.5),
      fxAfter: fxRainRise,
    }),
    // 2 call-down: off hand sweeps forward and presses down
    mk({
      hip: v(40.5, 62), chest: v(42.5, 45.2), head: v(51.5, 29.8), maskAng: 0.16, halo: v(44.5, 21.4), haloR: 11.3, haloRay: 1.15,
      footF: v(54, 75.2), footB: v(27, 75.2), handF: v(58, 32), handB: v(51.5, 41.5), handDirB: v(0.45, 0.89),
      roller: v(64.5, 19.5), rollerAng: -1.4, visor: 2, flare: 1.1, squash: 0.98, sway: v(0, 1.2),
      backArmFront: true, armPrefB: v(0.2, 1), fxAfter: fxRainFall2,
    }),
    // 3 press down deeper, violet colour-rain motes pouring
    mk({
      hip: v(41, 62.5), chest: v(44, 46), head: v(52.5, 31), maskAng: 0.22, halo: v(45.5, 21.8), haloR: 11.3, haloRay: 1.2,
      footF: v(55, 75.2), footB: v(26, 75.2), handF: v(57.5, 33.5), handB: v(53, 46), handDirB: v(0.55, 0.84),
      roller: v(63.5, 20.5), rollerAng: -1.36, visor: 2, flare: 1.12, squash: 0.96, sway: v(0, 1.5),
      backArmFront: true, armPrefB: v(0.15, 1), fxAfter: fxRainFall3,
    }),
    // 4 settle back to the sceptre stance
    mk({
      hip: v(40, 62), chest: v(40, 45), head: v(49.5, 29.6), maskAng: 0.14, halo: v(43.5, 21.2), haloR: 11.2,
      footF: v(54, 75.2), footB: v(30, 75.2), handF: v(59, 47), handB: v(19, 55),
      roller: v(65.5, 23), rollerAng: -1.35, visor: 1, flare: 1.03, squash: 1, sway: v(0, 0.3),
      fxAfter: fxRainSettle,
    }),
  ],
  phase: [
    // 0 inhale: coils inward, halo dims and shrinks, coat tightens
    mk({
      hip: v(40, 63), chest: v(40, 46.5), head: v(49, 31), maskAng: 0.24, halo: v(43.5, 22.4), haloR: 10.2, haloRay: 0.55, haloDim: true,
      footF: v(52, 75.2), footB: v(29, 75.2), handF: v(58, 52), handB: v(29, 54), handDirB: v(0.2, 1),
      roller: v(63.5, 27), rollerAng: -1.3, visor: 0, flare: 0.94, squash: 0.96, sway: v(0, -0.9),
      fxBefore: fxAuraIn,
    }),
    // 1 burst: enraged roar, halo flaring, coat billowing, aura spikes
    mk({
      hip: v(40, 62), chest: v(40, 45), head: v(49, 27.6), maskAng: -0.12, halo: v(43, 22), haloR: 11.8, haloRay: 1.6,
      footF: v(55, 75.2), footB: v(25, 75.2), handF: v(55, 44), handB: v(11.5, 44), handDirB: v(-0.65, -0.76),
      roller: v(64, 25), rollerAng: -1.1, visor: 2, flare: 1.3, squash: 0.97, sway: v(3.4, 3.2),
      armPrefF: v(-1, 0.2), armPrefB: v(-1, -0.3), fxBefore: fxAuraBurst, fxAfter: fxBurstSparks,
    }),
  ],
  broken: [
    // 0 poise broken: deep dazed kneel slumped over the grounded roller, halo dim & low, visor dead
    mk({
      hip: v(41, 68), chest: v(44, 53), head: v(52, 45.6), maskAng: 0.6, halo: v(45, 38.4), haloR: 10.4, haloRay: 0.5, haloDim: true,
      footF: v(54, 75.2), footB: v(21, 72.5), bootB: v(0.92, 0.38),
      handF: v(48.5, 61.8), handB: v(43.5, 58.8), roller: v(61, 67.6), rollerAng: 0.05,
      visor: 0, flare: 1.14, squash: 0.7, sway: v(1.5, 1),
      fxAfter: fxBrokenDizzy0,
    }),
    // 1 flicker: slight sway, visor stutters back on
    mk({
      hip: v(41, 68), chest: v(44.5, 53.5), head: v(52.5, 46.1), maskAng: 0.62, halo: v(45.5, 39), haloR: 10.4, haloRay: 0.5, haloDim: true,
      footF: v(54, 75.2), footB: v(21, 72.5), bootB: v(0.92, 0.38),
      handF: v(48.7, 62), handB: v(44, 59), roller: v(61.3, 67.7), rollerAng: 0.06,
      visor: 1, flare: 1.15, squash: 0.7, sway: v(1, 1.2),
      fxAfter: fxBrokenDizzy1,
    }),
  ],
};

const ANIMS: PixelAnim[] = [
  'idle', 'walk', 'run', 'jump', 'fall', 'land', 'hurt', 'launched', 'down', 'getup',
  'death', 'swing', 'bossCharge', 'backhand', 'verdict', 'gallerySweep', 'colorRain', 'phase', 'broken',
];

export const curatorArt: CharacterArtModule = {
  variants: ['curator', 'curator_ascendant'] as SpriteVariant[],
  anims: ANIMS,
  heights: { curator: 140, curator_ascendant: 142 },
  draw(variant, anim, frame, rim) {
    const list = POSES[anim] ?? POSES.idle!;
    const p = list[clamp(Math.round(frame), 0, list.length - 1)]!;
    const pal = PALS[variant] ?? CURATOR;
    return p.heap ? drawHeapPose(p, pal, rim) : drawPose(p, pal, rim);
  },
};
