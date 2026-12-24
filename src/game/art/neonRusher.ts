/**
 * Neon Rusher — "sleek showman duelist" (elite).
 *
 * Tall, slim chibi-headed duelist: long indigo coat with mint trim and flared coat-tails, high
 * collar, glowing mint visor under a tilted wide-brim duelist hat, a very long forked ribbon scarf
 * streaming behind, and a long cyan/mint energy blade with a bright core and dark hilt. Upright,
 * elegant, theatrical — the polar opposite of Rusher's low crest-and-forearm-blade brawler.
 *
 * All frames code-rasterised through PixBuf (hard pixels, flat colours, 1 px ink outline).
 */
import { PixBuf, INK_RGB, clamp, twoBoneIK, type RGB } from './kit';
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

// ── palette (flat) ───────────────────────────────────────────────────────────
const INK = INK_RGB;
const RIM: RGB = [156, 230, 255];
const COAT: RGB = [64, 56, 150];
const COAT_HI: RGB = [96, 86, 194];
const COAT_DK: RGB = [34, 28, 86];
const MINT: RGB = [92, 244, 200];
const MINT_HI: RGB = [220, 255, 246];
const CYAN: RGB = [56, 178, 238];
const PALE: RGB = [240, 232, 242];
const DIM: RGB = [92, 78, 134];
const DUST: RGB = [206, 196, 190];
const FALL: V = { x: 0, y: 1 };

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

function ikAuto(o: V, t: V, l1: number, l2: number, pref: V): { joint: V; end: V } {
  const a = twoBoneIK(o, t, l1, l2, 1);
  const c = twoBoneIK(o, t, l1, l2, -1);
  const da = (a.joint.x - o.x) * pref.x + (a.joint.y - o.y) * pref.y;
  const dc = (c.joint.x - o.x) * pref.x + (c.joint.y - o.y) * pref.y;
  return da >= dc ? { joint: a.joint, end: a.end } : { joint: c.joint, end: c.end };
}

/** Leg IK: forward knee unless that knee folds through the floor. */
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

// ── FX helpers ───────────────────────────────────────────────────────────────
function star(b: PixBuf, x: number, y: number, r: number, col: RGB, col2: RGB): void {
  b.line(x - r, y, x + r, y, 2.6, INK);
  b.line(x, y - r, x, y + r, 2.6, INK);
  b.line(x - r * 0.58, y - r * 0.58, x + r * 0.58, y + r * 0.58, 2.4, INK);
  b.line(x + r * 0.58, y - r * 0.58, x - r * 0.58, y + r * 0.58, 2.4, INK);
  b.line(x - r + 0.7, y, x + r - 0.7, y, 1.4, col);
  b.line(x, y - r + 0.7, x, y + r - 0.7, 1.4, col);
  b.line(x - r * 0.45, y - r * 0.45, x + r * 0.45, y + r * 0.45, 1.1, col2);
  b.line(x + r * 0.45, y - r * 0.45, x - r * 0.45, y + r * 0.45, 1.1, col2);
}

function puff(b: PixBuf, x: number, y: number, r: number, col: RGB = DUST): void {
  inkDisc(b, v(x, y), r, col);
  inkDisc(b, v(x - r * 0.95, y + r * 0.2), r * 0.62, col);
  inkDisc(b, v(x + r * 0.9, y + r * 0.22), r * 0.55, col);
}

function tick(b: PixBuf, x0: number, y0: number, x1: number, y1: number, col: RGB = MINT_HI, w = 1.5): void {
  b.line(x0, y0, x1, y1, w + 2.0, INK);
  b.line(x0, y0, x1, y1, w, col);
}

/** Curved energy slash arc. */
function slashArc(b: PixBuf, cx: number, cy: number, r: number, a0: number, a1: number, steps = 5, fade = false): void {
  const pts: V[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push(v(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
  }
  const w = fade ? 5.0 : 6.6;
  stroke(b, pts, w, INK);
  stroke(b, pts, w - 2.2, CYAN);
  if (!fade) {
    const core = pts.slice(1, Math.max(2, Math.ceil(steps * 0.72)));
    stroke(b, core, 1.8, MINT_HI);
  } else {
    stroke(b, pts.slice(1, 4), 1.3, MINT);
  }
}

/** Crossed-X neon slash for Neon Cross. */
function crossArc(b: PixBuf, cx: number, cy: number, s = 1, fade = false): void {
  const a1: V[] = [v(cx + 8 * s, cy - 20 * s), v(cx + 2.5 * s, cy - 10 * s), v(cx - 5 * s, cy + 2 * s), v(cx - 12 * s, cy + 11 * s), v(cx - 18 * s, cy + 18 * s)];
  const a2: V[] = [v(cx - 16 * s, cy - 19 * s), v(cx - 7.5 * s, cy - 10 * s), v(cx + 1 * s, cy + 0.5 * s), v(cx + 8 * s, cy + 9.5 * s), v(cx + 13.5 * s, cy + 15.5 * s)];
  if (fade) {
    for (const pts of [a1, a2]) {
      const picks = [pts[0]!, mix(pts[0]!, pts[1]!, 0.5), mix(pts[3]!, pts[4]!, 0.5), pts[4]!];
      stroke(b, picks.slice(0, 2), 4.6, INK); stroke(b, picks.slice(0, 2), 2.4, CYAN);
      stroke(b, picks.slice(2), 4.6, INK); stroke(b, picks.slice(2), 2.4, CYAN);
    }
    return;
  }
  for (const pts of [a1, a2]) {
    stroke(b, pts, 7.2, INK);
    stroke(b, pts, 4.8, CYAN);
    stroke(b, pts.slice(1, 4), 2.2, MINT_HI);
  }
}

// ── pose model ───────────────────────────────────────────────────────────────
interface NPose {
  hip: V; chest: V; head: V;
  footF: V; footB: V;
  bootF: V; bootB: V;
  /** Sword hand (hilt) and off hand. */
  handF: V; handB: V;
  /** Blade angle in screen radians (0 = +x, -PI/2 = up). */
  bladeAng: number;
  bladeLen: number;
  bladeBehind: boolean;
  /** Scarf control points: mid + tail tip (root is derived from the collar). */
  scarfMid: V; scarfTip: V;
  /** Coat-tail tips. */
  tailBack: V; tailFront: V;
  visor: number;
  hatTilt: number;
  /** 1 upright, smaller when lying so the torso is slimmer. */
  wScale: number;
  armPrefF?: V; armPrefB?: V;
  fxBefore?: (b: PixBuf) => void;
  fxAfter?: (b: PixBuf) => void;
}

interface NFr {
  u: V; f: V; k: number;
}

function drawScarf(b: PixBuf, p: NPose, fr: NFr): void {
  const R = add(add(p.chest, mul(fr.u, 7.8 * fr.k)), mul(fr.f, -3.6 * fr.k));
  const mid = v(Math.max(12, p.scarfMid.x), Math.min(72.6, p.scarfMid.y));
  const tip = v(Math.max(11.5, p.scarfTip.x), Math.min(72.6, p.scarfTip.y));
  // Sample a quadratic ribbon R -> mid -> tip with a gentle S-wave and a taper.
  const N = 7;
  const pts: V[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const base = mix(mix(R, mid, t), mix(mid, tip, t), t);
    const tan = norm(sub(mix(mid, tip, t), mix(R, mid, t)));
    const wave = Math.sin(t * Math.PI * 1.55) * 2.3 * t;
    const q = add(base, mul(perp(tan), wave));
    q.x = Math.max(10.5, q.x);
    q.y = Math.min(q.y, 73.0);
    pts.push(q);
  }
  const end = pts[N]!;
  const dir = norm(sub(end, pts[N - 1]!));
  const n = perp(dir);
  const f1 = add(add(end, mul(dir, 4.4)), mul(n, 3.2));
  const f2 = add(add(end, mul(dir, 3.4)), mul(n, -3.4));
  for (const e of [f1, f2]) { e.x = Math.max(6.6, e.x); e.y = Math.min(73.0, e.y); }
  // ink underlay
  for (let i = 0; i < N; i++) {
    const w = 5.4 - i * 0.2;
    b.line(pts[i]!.x, pts[i]!.y, pts[i + 1]!.x, pts[i + 1]!.y, w + 2.0, INK);
  }
  for (const e of [f1, f2]) b.line(end.x, end.y, e.x, e.y, 5.2, INK);
  // mint ribbon
  for (let i = 0; i < N; i++) {
    const w = 3.7 - i * 0.18;
    b.line(pts[i]!.x, pts[i]!.y, pts[i + 1]!.x, pts[i + 1]!.y, w, MINT);
  }
  for (const e of [f1, f2]) b.line(end.x, end.y, e.x, e.y, 3.2, MINT);
  // cyan underside stripe + pale top glint
  stroke(b, pts.slice(0, N - 1).map((q) => add(q, v(0, 1.15))), 1.4, CYAN);
  stroke(b, pts.slice(0, 4).map((q) => add(q, v(0, -1.0))), 1.0, MINT_HI);
  const m1 = mix(end, f1, 0.55);
  b.line(m1.x, m1.y, f1.x, f1.y, 1.0, MINT_HI);
}

const capT = (q: V): V => v(q.x, Math.min(q.y, 73.2));

function drawTailBack(b: PixBuf, p: NPose, fr: NFr): void {
  const { f, u, k } = fr;
  const A = capT(add(add(p.hip, mul(u, 5.2 * k)), mul(f, -5.8 * k)));
  const B = capT(add(add(p.hip, mul(u, -2.6 * k)), mul(f, -4.6 * k)));
  const tip = capT(p.tailBack);
  const outer = capT(add(mix(A, tip, 0.55), mul(f, -4.2 * k)));
  const notch = capT(add(mix(tip, B, 0.42), mul(f, 2.2 * k)));
  inkPoly(b, [A, outer, tip, notch, B], COAT, 2.8);
  // inner shade
  b.poly([A, mix(A, outer, 0.55), mix(outer, tip, 0.25), mix(A, B, 0.5)].map((q) => [q.x, q.y] as [number, number]), COAT_DK);
  // mint hem trim
  stroke(b, [mix(A, outer, 0.3), outer, tip, notch], 2.0, MINT);
  stroke(b, [outer, tip], 1.1, MINT_HI);
  // fold
  const f0 = mix(A, notch, 0.3); const f1 = mix(mix(tip, notch, 0.5), A, 0.1);
  b.line(f0.x, f0.y, f1.x, f1.y, 1.2, COAT_DK);
}

function drawTailFront(b: PixBuf, p: NPose, fr: NFr): void {
  const { f, u, k } = fr;
  const C = capT(add(add(p.hip, mul(u, 3.2 * k)), mul(f, 4.6 * k)));
  const D = capT(add(add(p.hip, mul(u, -2.4 * k)), mul(f, 0.6 * k)));
  const tip = capT(p.tailFront);
  const outer = capT(add(mix(C, tip, 0.5), mul(f, 2.6 * k)));
  const notch = capT(add(mix(tip, D, 0.55), mul(f, -2.0)));
  inkPoly(b, [C, outer, tip, notch, D], COAT, 2.8);
  b.poly([D, notch, mix(tip, D, 0.45), mix(C, D, 0.5)].map((q) => [q.x, q.y] as [number, number]), COAT_DK);
  stroke(b, [C, outer, tip], 2.0, MINT);
  stroke(b, [mix(C, outer, 0.45), outer], 1.1, MINT_HI);
  const f0 = mix(C, D, 0.5); const f1 = mix(tip, notch, 0.45);
  b.line(f0.x, f0.y, f1.x, f1.y, 1.2, COAT_DK);
}

function drawTorso(b: PixBuf, p: NPose, fr: NFr): void {
  const { f, u, k } = fr;
  const kw = k * (0.75 + 0.25 * p.wScale);
  const T = (a: number, h: number): V => ({ x: p.hip.x + f.x * a * kw + u.x * h * k, y: p.hip.y + f.y * a * kw + u.y * h * k });
  // coat body (slim waist, tailored chest)
  inkPoly(b, [
    T(-5.8, -1.5), T(-7.6, 4), T(-8.2, 12), T(-7.8, 18), T(-5, 22.4), T(-1, 23.6),
    T(4.8, 23.2), T(8.0, 20.4), T(8.8, 14), T(7.6, 5), T(5.6, -1.5),
  ], COAT, 2.8);
  // back shade facet
  b.poly([T(-6.6, 4), T(-7.2, 12), T(-6.8, 18), T(-4.4, 21.4), T(-3.4, 14), T(-4.2, 5)].map((q) => [q.x, q.y] as [number, number]), COAT_DK);
  // subtle top light facet on the chest
  b.poly([T(1.0, 15), T(6.8, 14.6), T(7.6, 19.4), T(4.6, 22.2), T(1.0, 22.6)].map((q) => [q.x, q.y] as [number, number]), COAT_HI);
  // dark shirt V at the neck
  inkPoly(b, [T(-2.6, 22.8), T(4.2, 23.0), T(1.4, 15.4)], COAT_DK, 2.0);
  // mint lapel / closure piping
  b.line(T(-3.4, 22.2).x, T(-3.4, 22.2).y, T(0.8, 14.8).x, T(0.8, 14.8).y, 1.6, MINT);
  b.line(T(0.8, 14.8).x, T(0.8, 14.8).y, T(4.6, 22.2).x, T(4.6, 22.2).y, 1.6, MINT);
  b.line(T(5.2, 21.4).x, T(5.2, 21.4).y, T(6.0, 4.6).x, T(6.0, 4.6).y, 1.5, MINT);
  b.line(T(-4.6, 19.6).x, T(-4.6, 19.6).y, T(-3.6, 5.0).x, T(-3.6, 5.0).y, 1.3, MINT);
  // buttons
  for (const h of [17.4, 12.2]) {
    const q = T(3.6, h);
    inkDisc(b, q, 1.3, PALE);
  }
  // waist sash
  const s0 = T(-5.6, 5.2); const s1 = T(7.4, 5.2);
  b.line(s0.x, s0.y, s1.x, s1.y, 3.6, INK);
  const s2 = T(-5.2, 5.2); const s3 = T(7.0, 5.2);
  b.line(s2.x, s2.y, s3.x, s3.y, 1.8, MINT);
}

function drawCollarHead(b: PixBuf, p: NPose, fr: NFr): void {
  const { f, u, k } = fr;
  const N = add(p.chest, mul(u, 3.5 * k));
  const P = (a: number, h: number): V => ({ x: N.x + f.x * a * k + u.x * h * k, y: N.y + f.y * a * k + u.y * h * k });
  // high collar: tall back wing + swept front wing (drawn before the head)
  const bw = [P(-3.2, 0.5), P(-5.8, 6.6), P(-3.0, 5.2), P(-1.4, 1.2)];
  inkPoly(b, bw, COAT, 2.6);
  b.line(P(-4.4, 5.2).x, P(-4.4, 5.2).y, P(-2.8, 4.0).x, P(-2.8, 4.0).y, 1.4, MINT);
  const fw = [P(2.2, 1.0), P(5.8, 6.2), P(6.4, 3.2), P(4.6, 0.2)];
  inkPoly(b, fw, COAT, 2.6);
  b.line(P(4.6, 5.0).x, P(4.6, 4.4).y, P(5.6, 3.0).x, P(5.6, 2.6).y, 1.4, MINT);
  b.line(P(2.8, 1.6).x, P(2.8, 1.6).y, P(5.2, 5.4).x, P(5.2, 5.4).y, 1.1, COAT_HI);

  // head frame (tilts with the body; slight extra hat tilt)
  const c = p.head;
  const hu = norm(sub(p.head, p.chest));
  const hf = { x: -hu.y, y: hu.x };
  const H = (a: number, h: number): V => ({ x: c.x + hf.x * a + hu.x * h, y: c.y + hf.y * a + hu.y * h });
  // face (pale porcelain mask with a pointed chin)
  inkPoly(b, [
    H(-4.4, 3.0), H(-5.6, 0.4), H(-5.0, -2.6), H(-2.6, -5.4), H(1.2, -6.0),
    H(4.8, -4.2), H(6.2, -1.0), H(5.6, 2.0), H(3.2, 4.4), H(-0.6, 4.8),
  ], PALE, 2.8);
  // sideburn / hair mass at the back of the jaw
  b.poly([H(-4.6, 2.8), H(-5.4, 0.0), H(-4.6, -2.6), H(-2.8, -4.2), H(-1.8, -2.4), H(-2.8, 0.6), H(-2.2, 3.0)].map((q) => [q.x, q.y] as [number, number]), COAT_DK);
  // cheek facet + jaw shadow
  b.poly([H(0.6, -5.2), H(0.6, -2.0), H(3.0, -1.4), H(4.2, -3.8)].map((q) => [q.x, q.y] as [number, number]), [214, 204, 224]);
  // visor slit
  const vA = H(-1.6, 0.8); const vB = H(5.9, 0.6);
  b.line(vA.x, vA.y, vB.x, vB.y, 3.8, INK);
  const col = p.visor === 0 ? DIM : MINT;
  const wA = H(-1.0, 0.8); const wB = H(5.3, 0.65);
  b.line(wA.x, wA.y, wB.x, wB.y, 2.2, col);
  if (p.visor > 0) {
    const cA = H(2.6, 0.72); const cB = H(5.2, 0.65);
    b.line(cA.x, cA.y, cB.x, cB.y, 1.5, MINT_HI);
  }
  if (p.visor === 2) {
    const g = H(7.0, 2.2); b.rect(Math.round(g.x), Math.round(g.y), 1, 1, MINT_HI);
  }
  // smug mouth line
  const m0 = H(1.8, -3.1); const m1 = H(4.3, -3.7);
  b.line(m0.x, m0.y, m1.x, m1.y, 1.4, COAT_DK);

  // tilted wide-brim duelist hat
  const tilt = p.hatTilt;
  const HB = (a: number, h: number): V => H(a, h + a * tilt);
  // brim (swept up at the front, long at the back)
  inkPoly(b, [
    HB(-9.6, 4.6), HB(-3.0, 5.6), HB(5.4, 6.2), HB(10.8, 5.0), HB(6.4, 3.4), HB(-2.0, 2.8), HB(-8.4, 3.0),
  ], COAT, 2.8);
  // brim highlight + mint underside piping
  const bh0 = HB(-7.8, 4.5); const bh1 = HB(-2.4, 5.3);
  b.line(bh0.x, bh0.y, bh1.x, bh1.y, 1.3, COAT_HI);
  const bm0 = HB(-6.8, 3.3); const bm1 = HB(3.6, 3.5);
  b.line(bm0.x, bm0.y, bm1.x, bm1.y, 1.4, MINT);
  // crown (wide flat-topped showman hat)
  inkPoly(b, [
    HB(-5.2, 4.8), HB(-5.0, 9.2), HB(-1.4, 11.4), HB(3.4, 10.6), HB(5.8, 8.4), HB(5.6, 4.8),
  ], COAT, 2.8);
  // crown light facet
  b.poly([HB(-4.2, 5.4), HB(-4.0, 8.8), HB(-1.2, 10.4), HB(-0.4, 5.6)].map((q) => [q.x, q.y] as [number, number]), COAT_HI);
  // mint hat band + small buckle
  const hb0 = HB(-5.0, 6.4); const hb1 = HB(5.2, 6.2);
  b.line(hb0.x, hb0.y, hb1.x, hb1.y, 2.0, MINT);
  const bk = HB(2.4, 6.3);
  inkDisc(b, bk, 1.4, MINT_HI);
  // crown top crease
  const cr0 = HB(-1.6, 10.4); const cr1 = HB(2.8, 9.6);
  b.line(cr0.x, cr0.y, cr1.x, cr1.y, 1.3, INK);
  // mint plume feather sweeping off the back of the hat
  inkPoly(b, [HB(-4.6, 6.6), HB(-9.8, 10.2), HB(-7.2, 5.8), HB(-5.0, 4.8)], MINT, 2.4);
  const pl0 = HB(-5.6, 6.6); const pl1 = HB(-8.4, 8.6);
  b.line(pl0.x, pl0.y, pl1.x, pl1.y, 1.2, MINT_HI);

  // scarf knot tucked at the throat
  const R = add(add(p.chest, mul(u, 7.8 * k)), mul(f, -3.6 * k));
  inkDisc(b, R, 2.5, MINT);
  b.disc(R.x - 0.6, R.y - 0.6, 1.0, MINT_HI);
}

function drawBoot(b: PixBuf, foot: V, dir: V, dull: boolean): void {
  const bf = norm(dir);
  const bu = { x: bf.y, y: -bf.x };
  const P = (a: number, h: number): V => ({ x: foot.x + bf.x * a + bu.x * h, y: foot.y + bf.y * a + bu.y * h });
  const pts = [P(-4.6, 0), P(-5.2, 3.8), P(-2.6, 6.2), P(1.8, 6.2), P(4.8, 4.6), P(8.6, 2.2), P(9.2, 0)];
  inkPoly(b, pts, COAT_DK, 2.6);
  // mint toe cap
  b.poly([P(4.0, 3.6), P(7.6, 2.0), P(8.4, 0.8), P(4.0, 0.8)].map((q) => [q.x, q.y] as [number, number]), dull ? CYAN : MINT);
  if (!dull) {
    const c0 = P(4.8, 3.0); const c1 = P(7.0, 1.8);
    b.line(c0.x, c0.y, c1.x, c1.y, 1.1, MINT_HI);
  }
  // boot cuff
  const k0 = P(-2.2, 5.6); const k1 = P(1.4, 5.6);
  b.line(k0.x, k0.y, k1.x, k1.y, 1.6, dull ? COAT : MINT);
  // sole accent
  const s0 = P(-3.8, 1.1); const s1 = P(8.0, 1.0);
  b.line(s0.x, s0.y, s1.x, s1.y, 1.2, INK);
}

function drawLeg(b: PixBuf, hipJ: V, foot: V, bootDir: V, f: V, dull: boolean): void {
  const bf = norm(bootDir);
  const bu = { x: bf.y, y: -bf.x };
  const ankle = add(foot, mul(bu, 4.6));
  const ik = ikLeg(hipJ, ankle, 11.5, 12, f);
  const knee = ik.joint; const end = ik.end;
  const col = COAT_DK;
  inkLimb(b, hipJ, knee, 5.8, col);
  inkLimb(b, knee, end, 5.2, col);
  if (!dull) {
    const hA = mix(hipJ, knee, 0.3); const hB = mix(hipJ, knee, 0.85);
    b.line(hA.x + f.x * 1.4, hA.y + f.y * 1.4, hB.x + f.x * 1.4, hB.y + f.y * 1.4, 1.3, COAT);
    // slim knee diamond
    b.set(knee.x, knee.y, MINT);
  }
  drawBoot(b, foot, bootDir, dull);
}

function drawHand(b: PixBuf, c: V, r = 2.7): void {
  inkDisc(b, c, r, PALE);
  b.disc(c.x - r * 0.25, c.y - r * 0.3, r * 0.45, [255, 255, 255]);
}

function drawArm(b: PixBuf, sh: V, target: V, f: V, u: V, dull: boolean, pref?: V, handR = 2.7, noHand = false): V {
  const dirEst = norm(sub(target, sh));
  const wristT = add(target, mul(dirEst, -handR * 0.8));
  const ik = ikAuto(sh, wristT, 7.4, 7.6, pref ?? add(mul(f, -0.7), mul(u, -0.7)));
  const elbow = ik.joint; const end = ik.end;
  const dir = norm(sub(end, elbow));
  inkLimb(b, sh, elbow, 5.2, dull ? COAT_DK : COAT);
  // elbow facet
  if (!dull) b.set(elbow.x, elbow.y, COAT_HI);
  const gc = v(clamp(end.x + dir.x * handR * 0.8, handR + 3.2, 75.6 - handR), clamp(end.y + dir.y * handR * 0.8, handR + 3.2, 75.6 - handR));
  const cuffA = add(gc, mul(dir, -handR - 1.2));
  b.line(cuffA.x, cuffA.y, add(cuffA, mul(perp(dir), 2.4)).x, add(cuffA, mul(perp(dir), 2.4)).y, 2.4, INK);
  b.line(cuffA.x, cuffA.y, add(cuffA, mul(perp(dir), 2.4)).x, add(cuffA, mul(perp(dir), 2.4)).y, 1.2, dull ? CYAN : MINT);
  if (!noHand) drawHand(b, gc, handR);
  return gc;
}

function drawBlade(b: PixBuf, hand: V, ang: number, len: number): void {
  const dir = v(Math.cos(ang), Math.sin(ang));
  const n = perp(dir);
  const pommel = add(hand, mul(dir, -4.8));
  const guard = add(hand, mul(dir, 3.4));
  const tip = add(guard, mul(dir, len));
  // dark hilt
  b.line(pommel.x, pommel.y, guard.x, guard.y, 4.2, INK);
  b.line(pommel.x, pommel.y, guard.x, guard.y, 2.2, COAT_DK);
  inkDisc(b, pommel, 1.4, MINT);
  // mint crossguard
  const gA = add(guard, mul(n, -4.4)); const gB = add(guard, mul(n, 4.4));
  b.line(gA.x, gA.y, gB.x, gB.y, 4.6, INK);
  b.line(gA.x, gA.y, gB.x, gB.y, 2.4, MINT);
  // energy blade: ink shell, cyan edge, mint body, hot core
  b.line(guard.x, guard.y, tip.x, tip.y, 7.2, INK);
  b.line(guard.x, guard.y, tip.x, tip.y, 5.2, CYAN);
  const m0 = add(guard, mul(dir, 0.6));
  b.line(m0.x, m0.y, tip.x, tip.y, 3.3, MINT);
  const c0 = add(guard, mul(dir, 1.4)); const c1 = add(tip, mul(dir, -0.8));
  b.line(c0.x, c0.y, c1.x, c1.y, 1.4, MINT_HI);
  // crossguard centre gem
  b.set(guard.x, guard.y, MINT_HI);
}

function drawPose(p: NPose, rim: boolean): PixBuf {
  const b = new PixBuf(80, 80);
  if (p.fxBefore) p.fxBefore(b);
  const u = norm(sub(p.chest, p.hip));
  const f = { x: -u.y, y: u.x };
  const L = dist(p.hip, p.chest);
  const k = clamp(L / 21, 0.5, 1.15);
  const fr: NFr = { u, f, k };
  const shF = add(add(p.chest, mul(f, 8.5 * k)), mul(u, -1.6 * k));
  const shB = add(add(p.chest, mul(f, -8.5 * k)), mul(u, -1.6 * k));
  const hipJF = add(add(p.hip, mul(f, 2.8 * k)), mul(u, -2.0 * k));
  const hipJB = add(add(p.hip, mul(f, -2.8 * k)), mul(u, -2.0 * k));

  drawScarf(b, p, fr);
  drawTailBack(b, p, fr);

  let bladeHand: V | null = null;
  if (p.bladeBehind) {
    // sword + sword arm pass behind the body
    bladeHand = drawArm(b, shF, p.handF, f, u, true, p.armPrefF, 2.7, true);
    drawBlade(b, bladeHand, p.bladeAng, p.bladeLen);
    drawHand(b, bladeHand, 2.7);
  }
  // off arm (behind torso)
  drawArm(b, shB, p.handB, f, u, true, p.armPrefB);

  drawLeg(b, hipJB, p.footB, p.bootB, f, true);
  drawLeg(b, hipJF, p.footF, p.bootF, f, false);
  drawTailFront(b, p, fr);
  drawTorso(b, p, fr);
  drawCollarHead(b, p, fr);

  if (!p.bladeBehind) {
    bladeHand = drawArm(b, shF, p.handF, f, u, false, p.armPrefF, 2.7, true);
    drawBlade(b, bladeHand, p.bladeAng, p.bladeLen);
    drawHand(b, bladeHand, 2.7);
  }

  if (p.fxAfter) p.fxAfter(b);
  b.outline(rim ? RIM : INK);
  return b;
}

// ── pose construction ────────────────────────────────────────────────────────
const BASE: NPose = {
  hip: v(40, 56.5), chest: v(41, 35.5), head: v(45.5, 23.2),
  footF: v(47.5, 75), footB: v(34, 75),
  bootF: v(1, 0), bootB: v(1, 0),
  handF: v(54.5, 47), handB: v(36, 50),
  bladeAng: -1.08, bladeLen: 30, bladeBehind: false,
  scarfMid: v(24, 32), scarfTip: v(10, 38),
  tailBack: v(17, 68), tailFront: v(50, 67),
  visor: 2, hatTilt: 0, wScale: 1,
};

function mk(o: Partial<NPose>): NPose {
  return { ...BASE, ...o };
}

// —— FX snippets ——
const fxStreakSlash1 = (b: PixBuf): void => {
  slashArc(b, 54, 45, 18, -0.95, 0.62, 5);
  star(b, 67.5, 26.5, 2.2, MINT_HI, MINT);
  tick(b, 44, 60, 52, 63.5, MINT_HI, 1.4);
};
const fxStreakSlash2 = (b: PixBuf): void => {
  slashArc(b, 53, 43, 18, 0.05, 1.22, 5);
  star(b, 41.5, 61, 2.0, MINT_HI, MINT);
  tick(b, 58, 63, 66, 65.5, CYAN, 1.4);
};
const fxStreakFinish = (b: PixBuf): void => {
  slashArc(b, 60, 50, 11, 0.35, 1.05, 3, true);
  star(b, 72.5, 64.5, 1.9, MINT_HI, MINT);
};
const fxNeonChannel = (b: PixBuf): void => {
  // gathering charge: vertical motes + a forming X glint
  tick(b, 45, 34, 45, 26, MINT_HI, 1.3);
  tick(b, 60, 36, 60, 28, MINT_HI, 1.3);
  tick(b, 62, 22, 62, 15, CYAN, 1.3);
  star(b, 62, 31, 2.0, MINT_HI, MINT);
  star(b, 44.5, 43, 1.6, MINT, CYAN);
  // forming X
  b.line(56, 19, 61, 24, 1.6, CYAN); b.line(61, 19, 56, 24, 1.6, CYAN);
};
const fxNeonCross = (b: PixBuf): void => {
  crossArc(b, 61.5, 48, 0.86);
  star(b, 68.5, 29, 2.2, MINT_HI, MINT);
  star(b, 46.5, 30, 2.0, MINT_HI, MINT);
  star(b, 73, 62.5, 1.9, MINT_HI, CYAN);
  tick(b, 25, 58, 33, 62, CYAN, 1.4);
};
const fxNeonFade = (b: PixBuf): void => {
  crossArc(b, 61, 47, 0.86, true);
  star(b, 47.5, 31, 1.8, MINT_HI, MINT);
  star(b, 70.5, 58, 1.6, CYAN, MINT);
};

const POSES: Record<string, NPose[]> = {
  idle: [
    mk({ visor: 2 }),
    mk({ hip: v(40, 56.8), chest: v(41, 34.8), head: v(45.5, 22.4), handF: v(54.8, 46.3), handB: v(36, 49.5), bladeAng: -1.13, scarfMid: v(23, 30.5), scarfTip: v(9, 35.5), tailBack: v(15.5, 67.5), tailFront: v(50.5, 67.5), visor: 2 }),
    mk({ handF: v(54.5, 47.4), bladeAng: -1.04, scarfMid: v(25, 33), scarfTip: v(11, 39.5), tailBack: v(18, 68.5), tailFront: v(49.5, 67), visor: 1 }),
    mk({ hip: v(40, 57), chest: v(41, 36), head: v(45.5, 23.8), handF: v(54.3, 47.8), handB: v(36, 50.5), bladeAng: -1.0, scarfMid: v(24, 34), scarfTip: v(10, 40.5), tailBack: v(18.5, 69), tailFront: v(49.5, 67.5), visor: 1 }),
  ],
  walk: [
    // 0 contact: front boot glides forward
    mk({ hip: v(41, 56.5), chest: v(41.5, 35.5), head: v(46, 23.2), footF: v(56, 75), footB: v(28, 75), handF: v(54.2, 46.5), handB: v(34, 50.5), bladeAng: -1.1, scarfMid: v(21, 32), scarfTip: v(7, 36.5), tailBack: v(14, 67), tailFront: v(52, 66.5), visor: 2 }),
    // 1 down
    mk({ hip: v(41, 57.8), chest: v(41.5, 37), head: v(46, 24.7), footF: v(56, 75), footB: v(28, 75), handF: v(54.4, 47.3), handB: v(34, 51), bladeAng: -1.06, scarfMid: v(22, 33.5), scarfTip: v(8, 39), tailBack: v(15, 68.5), tailFront: v(52, 67.5), visor: 1 }),
    // 2 passing
    mk({ hip: v(41, 56.2), chest: v(41.5, 35.2), head: v(46, 22.9), footF: v(47, 75), footB: v(38, 72.5), handF: v(54.2, 46.2), handB: v(34.5, 50), bladeAng: -1.1, scarfMid: v(23, 32), scarfTip: v(9, 37), tailBack: v(17, 67.5), tailFront: v(50.5, 66.5), visor: 1 }),
    // 3 contact: back boot crosses forward
    mk({ hip: v(41, 56.5), chest: v(41.5, 35.5), head: v(46.2, 23.2), footF: v(33, 75), footB: v(55, 75), handF: v(54.5, 46.8), handB: v(34.8, 50.5), bladeAng: -1.08, scarfMid: v(21, 32.5), scarfTip: v(7.5, 37.5), tailBack: v(12, 67), tailFront: v(51, 66.5), visor: 2 }),
    // 4 down
    mk({ hip: v(41, 57.8), chest: v(41.8, 37), head: v(46.3, 24.7), footF: v(33, 75), footB: v(55, 75), handF: v(54.5, 47.5), handB: v(35, 51), bladeAng: -1.05, scarfMid: v(22, 34), scarfTip: v(8, 39.5), tailBack: v(13, 68.5), tailFront: v(51, 67.5), visor: 1 }),
    // 5 passing
    mk({ hip: v(40.8, 56.2), chest: v(41.2, 35.2), head: v(45.8, 22.9), footF: v(37.5, 72.5), footB: v(47, 75), handF: v(54.2, 46.2), handB: v(34.5, 50), bladeAng: -1.1, scarfMid: v(23, 32), scarfTip: v(9, 37), tailBack: v(15.5, 67.5), tailFront: v(50.5, 66.5), visor: 1 }),
  ],
  run: [
    mk({ hip: v(42, 55.5), chest: v(46, 34.5), head: v(50.5, 22.6), footF: v(57, 74.5), footB: v(26, 73.5), handF: v(46, 51), handB: v(23, 46.5), bladeAng: 2.86, bladeLen: 30, bladeBehind: true, scarfMid: v(24, 27), scarfTip: v(9, 29), tailBack: v(14, 56.5), tailFront: v(49, 63), visor: 2 }),
    mk({ hip: v(43, 57), chest: v(47, 36), head: v(51.5, 24.1), footF: v(56, 74.5), footB: v(24, 71), handF: v(46.5, 52.3), handB: v(22.5, 48), bladeAng: 2.9, bladeLen: 30, bladeBehind: true, scarfMid: v(23, 28.5), scarfTip: v(8, 31), tailBack: v(12, 57), tailFront: v(48, 64), visor: 2 }),
    mk({ hip: v(42, 55), chest: v(46, 34), head: v(50.5, 22.1), footF: v(42, 74.5), footB: v(31, 69), handF: v(47, 51.2), handB: v(23, 47.5), bladeAng: 2.8, bladeLen: 30, bladeBehind: true, scarfMid: v(25, 26.5), scarfTip: v(10, 27.5), tailBack: v(13, 55.5), tailFront: v(48, 62.5), visor: 1 }),
    mk({ hip: v(42, 55.5), chest: v(46, 34.5), head: v(50.5, 22.6), footF: v(30, 73.5), footB: v(55, 74.5), handF: v(46.5, 50.5), handB: v(24, 44.5), bladeAng: 2.88, bladeLen: 30, bladeBehind: true, scarfMid: v(24, 27.5), scarfTip: v(9, 29.5), tailBack: v(14, 56.5), tailFront: v(49.5, 63), visor: 2 }),
    mk({ hip: v(43, 57), chest: v(47, 36), head: v(51.5, 24.1), footF: v(31, 71), footB: v(54, 74.5), handF: v(47, 52), handB: v(23.5, 46), bladeAng: 2.92, bladeLen: 30, bladeBehind: true, scarfMid: v(23, 29), scarfTip: v(8, 31.5), tailBack: v(12, 57), tailFront: v(48.5, 64), visor: 2 }),
    mk({ hip: v(42, 55), chest: v(46, 34), head: v(50.5, 22.1), footF: v(37, 69), footB: v(46, 74.5), handF: v(46.5, 51), handB: v(23, 47), bladeAng: 2.82, bladeLen: 30, bladeBehind: true, scarfMid: v(25, 27), scarfTip: v(10, 28.5), tailBack: v(13, 55.5), tailFront: v(48, 62.5), visor: 1 }),
  ],
  jump: [
    mk({
      hip: v(41, 51.5), chest: v(42, 30.5), head: v(46.5, 18.3), footF: v(52, 65.5), footB: v(34, 67.5),
      handF: v(55, 40.5), handB: v(30, 43.5), bladeAng: -1.15, bladeLen: 29,
      scarfMid: v(24, 37), scarfTip: v(9, 49), tailBack: v(20, 66), tailFront: v(49, 69), visor: 2,
    }),
  ],
  fall: [
    mk({
      hip: v(40, 52), chest: v(41, 31.5), head: v(45.5, 19.5), footF: v(52, 71), footB: v(30, 69),
      handF: v(53, 45), handB: v(25, 38), bladeAng: -1.0, bladeLen: 29,
      scarfMid: v(22, 24), scarfTip: v(8, 19), tailBack: v(14, 55), tailFront: v(52, 62), visor: 2,
    }),
  ],
  land: [
    mk({
      hip: v(41, 61.5), chest: v(43.5, 42), head: v(48, 30), footF: v(55, 75), footB: v(27, 75),
      handF: v(57, 54), handB: v(28, 57), bladeAng: -1.2, bladeLen: 28,
      scarfMid: v(25, 40), scarfTip: v(10, 47.5), tailBack: v(16, 68), tailFront: v(52, 66.5), visor: 1,
      fxBefore: (b) => { puff(b, 16, 70.5, 2.6); puff(b, 67, 70.5, 2.2); },
    }),
  ],
  hurt: [
    mk({
      hip: v(38, 57), chest: v(35, 36), head: v(33.5, 24), footF: v(50, 73.5), footB: v(27, 75),
      handF: v(57, 42), handB: v(22, 44), bladeAng: -1.42, bladeLen: 28,
      scarfMid: v(20, 28), scarfTip: v(7, 25), tailBack: v(22, 67.5), tailFront: v(48, 66), visor: 2,
      fxAfter: (b) => { star(b, 51.5, 29.5, 2.8, MINT_HI, MINT); tick(b, 56, 36, 61, 33, CYAN, 1.4); },
    }),
  ],
  launched: [
    mk({
      hip: v(41, 49), chest: v(30, 40), head: v(21, 31.5), footF: v(56, 60), footB: v(54, 70),
      bootF: v(1, -0.3), bootB: v(1, 0.15), handF: v(46, 33), handB: v(15, 50),
      bladeAng: -0.3, bladeLen: 24, scarfMid: v(15, 51), scarfTip: v(6, 60),
      tailBack: v(10, 62), tailFront: v(44, 66), visor: 2, wScale: 0.9,
      armPrefF: v(0.2, 1), armPrefB: v(-0.2, 1),
    }),
  ],
  down: [
    mk({
      hip: v(48, 65.5), chest: v(35, 64.5), head: v(24.5, 63.8), footF: v(66, 71), footB: v(61, 63.5),
      bootF: v(0.9, -0.42), bootB: v(0.75, -0.66), handF: v(40, 69.4), handB: v(15, 61),
      bladeAng: -0.05, bladeLen: 25, scarfMid: v(14, 65), scarfTip: v(6, 68.5),
      tailBack: v(11, 69.5), tailFront: v(46, 71.5), visor: 1, wScale: 0.9,
      armPrefF: v(0, 1), armPrefB: v(-0.3, -1),
    }),
    mk({
      hip: v(48, 66), chest: v(35, 65), head: v(25, 64.3), footF: v(66, 72.5), footB: v(61, 65),
      bootF: v(0.95, -0.3), bootB: v(0.82, -0.57), handF: v(40, 69.2), handB: v(14, 66.5),
      bladeAng: -0.04, bladeLen: 25, scarfMid: v(13, 68), scarfTip: v(5, 71),
      tailBack: v(11, 70.5), tailFront: v(46, 71.8), visor: 0, wScale: 0.88,
      armPrefF: v(0, 1), armPrefB: v(-0.3, -1),
    }),
  ],
  getup: [
    mk({
      hip: v(42, 61.5), chest: v(45, 42.5), head: v(49, 31.2), footF: v(55, 75), footB: v(27, 75),
      handF: v(53, 55), handB: v(28, 61), bladeAng: -1.35, bladeLen: 29,
      scarfMid: v(25, 43), scarfTip: v(12, 52), tailBack: v(15, 68.5), tailFront: v(51, 66.5), visor: 1,
    }),
    mk({
      hip: v(41, 57), chest: v(42, 36), head: v(46, 24.2), footF: v(51, 75), footB: v(30, 75),
      handF: v(54.5, 47.5), handB: v(33, 50.5), bladeAng: -1.08, bladeLen: 30,
      scarfMid: v(22, 35), scarfTip: v(8, 42), tailBack: v(17, 68), tailFront: v(50, 67), visor: 1,
    }),
  ],
  death: [
    // 0 lethal snap: back arched, blade arm flung up, hat jolted
    mk({
      hip: v(40, 55.5), chest: v(35, 34.5), head: v(29, 23.5), footF: v(52, 75), footB: v(29, 75),
      handF: v(58, 38), handB: v(17, 42), bladeAng: -1.3, bladeLen: 26, hatTilt: 0.04,
      scarfMid: v(20, 24), scarfTip: v(7, 19), tailBack: v(23, 66), tailFront: v(49, 64.5), visor: 2,
      fxAfter: (b) => { star(b, 49, 24, 3.2, MINT_HI, CYAN); tick(b, 33, 13, 27, 8.5, MINT_HI, 1.4); },
    }),
    // 1 airborne tumble
    mk({
      hip: v(43, 47), chest: v(32, 41), head: v(21, 35), footF: v(59, 53), footB: v(57, 62),
      bootF: v(0.8, -0.6), bootB: v(0.6, -0.8), handF: v(46, 29), handB: v(13, 51),
      bladeAng: -0.32, bladeLen: 23, hatTilt: 0.05, scarfMid: v(13, 45), scarfTip: v(6, 38),
      tailBack: v(11, 58), tailFront: v(42, 64), visor: 0, wScale: 0.9,
      armPrefF: v(0.2, 1), armPrefB: v(-0.2, 1),
    }),
    // 2 peak of tumble (body horizontal, limbs wheeling)
    mk({
      hip: v(45, 40), chest: v(34, 37), head: v(23, 34), footF: v(62, 31), footB: v(60, 42),
      bootF: v(0.7, -0.7), bootB: v(0.85, -0.5), handF: v(42, 26), handB: v(13, 42),
      bladeAng: 0.22, bladeLen: 22, hatTilt: 0.05, scarfMid: v(11, 30), scarfTip: v(5, 24),
      tailBack: v(10, 40), tailFront: v(38, 48), visor: 0, wScale: 0.82,
      armPrefF: v(0, -1), armPrefB: v(-0.4, 0.6),
    }),
    // 3 ground bounce
    mk({
      hip: v(47, 65.8), chest: v(35, 62.5), head: v(24, 60.8), footF: v(64, 59), footB: v(58, 52),
      bootF: v(0.7, -0.7), bootB: v(0.55, -0.85), handF: v(44, 51), handB: v(13, 64),
      bladeAng: -0.72, bladeLen: 22, scarfMid: v(14, 63), scarfTip: v(6, 67),
      tailBack: v(11, 64), tailFront: v(42, 66), visor: 0, wScale: 0.88,
      armPrefF: v(0, -1), armPrefB: v(-0.4, 0.5),
      fxBefore: (b) => { puff(b, 25, 70.5, 2.6); puff(b, 63, 70, 2.2); },
    }),
    // 4 collapse / settle
    mk({
      hip: v(48, 66), chest: v(35, 65.5), head: v(25, 64.6), footF: v(66, 72.5), footB: v(61, 65.5),
      bootF: v(0.95, -0.3), bootB: v(0.82, -0.57), handF: v(40, 69.4), handB: v(13, 67.5),
      bladeAng: -0.04, bladeLen: 24, scarfMid: v(13, 68.5), scarfTip: v(5, 71),
      tailBack: v(11, 70.5), tailFront: v(45, 71.8), visor: 0, wScale: 0.88,
      armPrefF: v(0, 1), armPrefB: v(-0.3, -1),
    }),
    // 5 final settled pose
    mk({
      hip: v(48.5, 65.8), chest: v(35, 65.2), head: v(25.5, 64.2), footF: v(66.5, 72), footB: v(61.5, 65),
      bootF: v(0.95, -0.3), bootB: v(0.82, -0.56), handF: v(41, 69.6), handB: v(12.5, 66.5),
      bladeAng: -0.07, bladeLen: 24, scarfMid: v(12, 67), scarfTip: v(5, 63),
      tailBack: v(11, 70.5), tailFront: v(45, 71.8), visor: 0, wScale: 0.86,
      armPrefF: v(0, 1), armPrefB: v(-0.3, -1),
    }),
  ],
  streak: [
    // 0 coil: blade drawn back behind the shoulder
    mk({
      hip: v(38, 56.5), chest: v(37, 35.5), head: v(41.5, 23.2), footF: v(50, 75), footB: v(27, 75),
      handF: v(42, 34), handB: v(36, 44), bladeAng: -2.35, bladeLen: 28, bladeBehind: true,
      scarfMid: v(24, 36), scarfTip: v(10, 40), tailBack: v(20, 67.5), tailFront: v(49, 66), visor: 2,
      fxAfter: (b) => { star(b, 19, 12.5, 2.0, MINT_HI, MINT); },
    }),
    // 1 first slash: crisp horizontal cut
    mk({
      hip: v(41, 55.5), chest: v(44, 34.5), head: v(48.5, 22.8), footF: v(56, 75), footB: v(26, 75),
      handF: v(40, 44), handB: v(36, 40), bladeAng: -0.12, bladeLen: 28,
      scarfMid: v(22, 38), scarfTip: v(8, 43), tailBack: v(16, 66), tailFront: v(52, 65), visor: 2,
      fxAfter: fxStreakSlash1,
    }),
    // 2 second step + rising return cut
    mk({
      hip: v(43, 56.5), chest: v(45, 35), head: v(49.5, 23.3), footF: v(33, 75), footB: v(54, 75),
      handF: v(43, 42), handB: v(28, 48), bladeAng: 0.42, bladeLen: 28,
      scarfMid: v(21, 36), scarfTip: v(7, 40), tailBack: v(14, 66.5), tailFront: v(53, 66), visor: 2,
      fxAfter: fxStreakSlash2,
    }),
    // 3 follow-through flourish
    mk({
      hip: v(42, 56.5), chest: v(43, 35.5), head: v(47.5, 24), footF: v(54, 75), footB: v(30, 75),
      handF: v(46, 46), handB: v(24, 46), bladeAng: 0.6, bladeLen: 28,
      scarfMid: v(23, 38), scarfTip: v(9, 44), tailBack: v(16, 67), tailFront: v(52, 66), visor: 1,
      fxAfter: fxStreakFinish,
    }),
  ],
  neonCross: [
    // 0 sinking, blade starting to sweep back low
    mk({
      hip: v(39, 58), chest: v(38, 37), head: v(42, 25.2), footF: v(51, 75), footB: v(26, 75),
      handF: v(42, 46), handB: v(36, 44), bladeAng: 2.5, bladeLen: 28, bladeBehind: true,
      scarfMid: v(23, 39), scarfTip: v(9, 43), tailBack: v(18, 68), tailFront: v(49, 67), visor: 2,
    }),
    // 1 fully drawn back low (deep coil)
    mk({
      hip: v(38, 61), chest: v(37, 40), head: v(41.5, 28.6), footF: v(52, 75), footB: v(24, 75),
      handF: v(39, 52), handB: v(40, 48), bladeAng: 2.78, bladeLen: 29, bladeBehind: true,
      scarfMid: v(22, 44), scarfTip: v(8, 46), tailBack: v(15, 69), tailFront: v(49, 67.5), visor: 2,
      fxAfter: (b) => { star(b, 11, 60, 1.9, MINT_HI, MINT); tick(b, 16, 68, 22, 69.5, CYAN, 1.3); },
    }),
    // 2 channel / raise: blade lifted upright, energy gathering
    mk({
      hip: v(41, 57), chest: v(42, 36), head: v(46.5, 24.2), footF: v(52, 75), footB: v(29, 75),
      handF: v(50, 42), handB: v(45, 46), bladeAng: -1.42, bladeLen: 30,
      scarfMid: v(22, 34), scarfTip: v(8, 36), tailBack: v(17, 68), tailFront: v(50, 66.5), visor: 2,
      fxAfter: fxNeonChannel,
    }),
    // 3 cross-slash: lunging thrust with a wide glowing X
    mk({
      hip: v(41, 58), chest: v(45, 37), head: v(49.5, 25.4), footF: v(58, 75), footB: v(27, 75),
      handF: v(41, 42.5), handB: v(36, 47), bladeAng: -0.16, bladeLen: 28,
      scarfMid: v(22, 30), scarfTip: v(8, 27), tailBack: v(12, 65), tailFront: v(52, 64), visor: 2,
      armPrefF: v(-0.3, 1), fxAfter: fxNeonCross,
    }),
    // 4 follow-through: deep lunge, blade swept low, X dissipating
    mk({
      hip: v(42, 59), chest: v(45, 39), head: v(49.5, 27.4), footF: v(58, 75), footB: v(25, 75),
      handF: v(44, 47), handB: v(22, 44), bladeAng: 0.55, bladeLen: 29,
      scarfMid: v(21, 34), scarfTip: v(7, 32), tailBack: v(13, 66), tailFront: v(51, 65), visor: 1,
      fxAfter: fxNeonFade,
    }),
  ],
  broken: [
    // 0 dazed kneel, both hands on the planted blade, coat/scarf drooping
    mk({
      hip: v(41, 62), chest: v(43, 44), head: v(48, 35), footF: v(55, 75), footB: v(23, 72),
      bootB: v(0.92, 0.38), handF: v(52, 48), handB: v(55.5, 47.5), bladeAng: 1.12, bladeLen: 23.4,
      scarfMid: v(35, 50), scarfTip: v(34, 63), tailBack: v(16, 70), tailFront: v(50, 68), visor: 0,
      armPrefF: v(-1, 0.3), armPrefB: v(0.3, 1),
      fxAfter: (b) => { star(b, 53, 25.5, 1.9, MINT_HI, MINT); b.set(58, 23, INK); b.set(58, 24, MINT); },
    }),
    // 1 flicker: slight sway, visor stutters
    mk({
      hip: v(41, 62.5), chest: v(44, 45.5), head: v(49, 36.5), footF: v(55, 75), footB: v(23, 72),
      bootB: v(0.92, 0.38), handF: v(52.4, 48.4), handB: v(56, 48.2), bladeAng: 1.13, bladeLen: 23.4,
      scarfMid: v(36.5, 51), scarfTip: v(35.5, 64.5), tailBack: v(15, 70.5), tailFront: v(50.5, 68.5), visor: 1,
      armPrefF: v(-1, 0.3), armPrefB: v(0.3, 1),
      fxAfter: (b) => { star(b, 57, 27, 1.7, MINT, CYAN); tick(b, 50, 27, 55, 25, MINT_HI, 1.2); },
    }),
  ],
};

const ANIMS: PixelAnim[] = [
  'idle', 'walk', 'run', 'jump', 'fall', 'land', 'hurt', 'launched', 'down', 'getup',
  'death', 'streak', 'neonCross', 'broken',
];

export const neonRusherArt: CharacterArtModule = {
  variants: ['neon_rusher'] as SpriteVariant[],
  anims: ANIMS,
  heights: { neon_rusher: 116 },
  draw(_variant, anim, frame, rim) {
    const list = POSES[anim] ?? POSES.idle!;
    const p = list[clamp(Math.round(frame), 0, list.length - 1)]!;
    return drawPose(p, rim);
  },
};
