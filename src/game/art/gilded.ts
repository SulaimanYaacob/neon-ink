/**
 * Gilded — "armoured wall" (elite).
 *
 * Top-heavy chibi brawler with no visible neck: a tiny gold helm with a glowing rose visor slit is
 * buried between massive asymmetric pauldrons, a broad plated chest, oversized piston gauntlets and
 * short thick legs under a heavy dark-violet, gold-trimmed cape. Slow, planted, immovable.
 *
 * Every frame is rasterised by hand-tuned anchors + IK through PixBuf (hard pixels, flat colours,
 * 1 px ink outline). Facing right; 80×80 cell, outer ring kept clear for the registry border pass.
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
/** Point on a local frame: `along` toward facing, `up` opposite gravity. */
const loc = (o: V, f: V, u: V, a: number, h: number): V => ({
  x: o.x + f.x * a + u.x * h, y: o.y + f.y * a + u.y * h,
});

// ── palette (flat) ───────────────────────────────────────────────────────────
const INK = INK_RGB;
const RIM: RGB = [156, 230, 255];
const GOLD_HI: RGB = [255, 214, 108];
const GOLD: RGB = [236, 168, 62];
const GOLD_DK: RGB = [156, 96, 40];
const VIO: RGB = [82, 52, 124];
const VIO_HI: RGB = [104, 70, 152];
const VIO_DK: RGB = [42, 28, 74];
const ROSE: RGB = [255, 104, 156];
const ROSE_HI: RGB = [255, 208, 224];
const ROSE_DIM: RGB = [122, 54, 92];
const DUST: RGB = [206, 196, 190];
const FALL: V = { x: 0, y: 1 };

// ── low-level pixel helpers ──────────────────────────────────────────────────
function inkPoly(b: PixBuf, pts: V[], fill: RGB, w = 2.6): void {
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!; const q = pts[(i + 1) % pts.length]!;
    b.line(p.x, p.y, q.x, q.y, w, INK);
  }
  b.poly(pts.map((p) => [p.x, p.y] as [number, number]), fill);
}

function inkDisc(b: PixBuf, c: V, r: number, fill: RGB): void {
  b.disc(c.x, c.y, r + 1.05, INK);
  b.disc(c.x, c.y, r, fill);
}

function inkLimb(b: PixBuf, a: V, c: V, w: number, col: RGB): void {
  b.line(a.x, a.y, c.x, c.y, w + 2.2, INK);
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

/** Leg IK: forward-bending knee, but never one that folds below the hip/ankle line (through the floor). */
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
  b.line(x - r, y, x + r, y, 2.8, INK);
  b.line(x, y - r, x, y + r, 2.8, INK);
  b.line(x - r * 0.6, y - r * 0.6, x + r * 0.6, y + r * 0.6, 2.6, INK);
  b.line(x + r * 0.6, y - r * 0.6, x - r * 0.6, y + r * 0.6, 2.6, INK);
  b.line(x - r + 0.7, y, x + r - 0.7, y, 1.5, col);
  b.line(x, y - r + 0.7, x, y + r - 0.7, 1.5, col);
  b.line(x - r * 0.48, y - r * 0.48, x + r * 0.48, y + r * 0.48, 1.2, col2);
  b.line(x + r * 0.48, y - r * 0.48, x - r * 0.48, y + r * 0.48, 1.2, col2);
}

function puff(b: PixBuf, x: number, y: number, r: number, col: RGB = DUST): void {
  inkDisc(b, v(x, y), r, col);
  inkDisc(b, v(x - r * 0.95, y + r * 0.2), r * 0.62, col);
  inkDisc(b, v(x + r * 0.9, y + r * 0.22), r * 0.55, col);
}

function speedTick(b: PixBuf, x0: number, y0: number, x1: number, y1: number, col: RGB = GOLD_HI, w = 1.6): void {
  b.line(x0, y0, x1, y1, w + 2.2, INK);
  b.line(x0, y0, x1, y1, w, col);
}

function crack(b: PixBuf, pts: V[], col: RGB = GOLD_HI): void {
  stroke(b, pts, 2.8, INK);
  stroke(b, pts, 1.4, col);
}

function sparks(b: PixBuf, pts: Array<[number, number, number]>, col: RGB = ROSE_HI): void {
  for (const [x, y, r] of pts) star(b, x, y, r, col, GOLD_HI);
}

// ── character renderer ───────────────────────────────────────────────────────
interface GPose {
  hip: V; chest: V; head: V;
  /** Bottom-centre of each boot (before ink stroke). */
  footF: V; footB: V;
  /** Target centre of each gauntlet. */
  handF: V; handB: V;
  rF: number; rB: number;
  bootF: V; bootB: V;
  /** Far tail tip of the cape. */
  cape: V;
  /** 0 dim, 1 normal, 2 hot flare. */
  visor: number;
  /** Pauldron sag in px (rolls forward + drops when poise-broken). */
  slump: number;
  wScale: number;
  pScale: number;
  /** Draw both arms in front of torso/helm/pauldrons (double-fist raises and slams). */
  armsOnTop?: boolean;
  /** Lying flat on the back: the underside pauldron is hidden against the floor. */
  flat?: boolean;
  armPrefF?: V; armPrefB?: V;
  fxBefore?: (b: PixBuf) => void;
  fxAfter?: (b: PixBuf) => void;
}

function drawCape(b: PixBuf, p: GPose, f: V, u: V): void {
  // Keep the pooled cloth on the floor when the body is lying down.
  const cap = (q: V): V => v(q.x, Math.min(q.y, 73.3));
  const At = cap(add(add(p.chest, mul(u, 3.0)), mul(f, -10.5)));
  const Ab = cap(add(add(p.hip, mul(u, 2.5)), mul(f, -9.0)));
  const tip = cap(p.cape);
  // The cape flares backward (to the left) when the body is upright, but pools flat along the floor
  // when the body is lying down (torso axis horizontal).
  const vert = clamp((-u.y + 0.15) / 1.15, 0.12, 1);
  const outerMid = cap(add(mix(At, tip, 0.5), mul(f, -5.2 * vert)));
  const nearBase = cap(add(mix(tip, Ab, 0.78), mul(FALL, 3.4)));
  const h1 = cap(add(mix(tip, nearBase, 0.26), mul(FALL, -3.4)));
  const h2 = cap(add(mix(tip, nearBase, 0.5), mul(FALL, 2.4)));
  const h3 = cap(add(mix(tip, nearBase, 0.74), mul(FALL, -3.2)));
  const poly = [At, outerMid, tip, h1, h2, h3, nearBase, Ab];
  inkPoly(b, poly, VIO, 2.8);
  // inner shadow panel hugging the body
  const s1 = mix(At, outerMid, 0.5);
  const s2 = mix(outerMid, h2, 0.42);
  const s3 = mix(Ab, nearBase, 0.15);
  b.poly([[At.x, At.y], [s1.x, s1.y], [s2.x, s2.y], [s3.x, s3.y], [Ab.x, Ab.y]], VIO_DK);
  // gold trim along outer edge and scalloped hem
  const trim: V[] = [mix(At, outerMid, 0.25), outerMid, tip, h1, h2, h3, nearBase];
  stroke(b, trim, 1.9, GOLD_DK);
  stroke(b, [mix(At, outerMid, 0.45), outerMid, mix(outerMid, tip, 0.72)], 1.2, GOLD);
  // folds
  const f0 = mix(At, h2, 0.35);
  b.line(f0.x, f0.y, h2.x, h2.y, 1.4, VIO_DK);
  const f1 = mix(Ab, h3, 0.25);
  b.line(f1.x, f1.y, h3.x, h3.y, 1.4, VIO_DK);
  const f2 = mix(f0, outerMid, 0.5);
  b.line(f2.x, f2.y, mix(h1, h2, 0.5).x, mix(h1, h2, 0.5).y, 1.2, VIO_HI);
}

function drawBoot(b: PixBuf, foot: V, dir: V, dull: boolean): void {
  const bf = norm(dir);
  const bu = { x: bf.y, y: -bf.x };
  const P = (a: number, h: number): V => ({ x: foot.x + bf.x * a + bu.x * h, y: foot.y + bf.y * a + bu.y * h });
  const pts = [P(-6.4, 0), P(-7.2, 4.4), P(-4.4, 7.8), P(2.4, 7.8), P(6.4, 6.4), P(8.8, 3.4), P(8.8, 0)];
  inkPoly(b, pts, dull ? GOLD_DK : GOLD, 2.6);
  // dark sole
  const s0 = P(-5.4, 1.4); const s1 = P(7.6, 1.4);
  b.line(s0.x, s0.y, s1.x, s1.y, 1.9, dull ? VIO_DK : GOLD_DK);
  // bright toe cap + top rim
  if (!dull) {
    const cap = [P(3.6, 7.2), P(6.2, 6.0), P(8.3, 3.3), P(8.3, 2.3), P(3.8, 2.3)];
    b.poly(cap.map((q) => [q.x, q.y] as [number, number]), GOLD_HI);
    const r0 = P(-3.4, 7.0); const r1 = P(2.0, 7.0);
    b.line(r0.x, r0.y, r1.x, r1.y, 1.3, GOLD_HI);
  } else {
    const r0 = P(-3.2, 6.8); const r1 = P(1.6, 6.8);
    b.line(r0.x, r0.y, r1.x, r1.y, 1.2, GOLD);
  }
  // ankle guard
  const an = P(-0.6, 7.4);
  inkDisc(b, an, 3.0, dull ? GOLD_DK : GOLD);
  if (!dull) {
    const ah = P(-1.3, 7.6);
    b.disc(ah.x, ah.y, 1.2, GOLD_HI);
  }
}

function drawLeg(b: PixBuf, hipJ: V, foot: V, bootDir: V, f: V, dull: boolean): void {
  const bf = norm(bootDir);
  const bu = { x: bf.y, y: -bf.x };
  const ankle = add(foot, mul(bu, 5.2));
  const ik = ikLeg(hipJ, ankle, 11, 12, f);
  const knee = ik.joint; const end = ik.end;
  const col = dull ? VIO_DK : VIO;
  inkLimb(b, hipJ, knee, 9.6, col);
  inkLimb(b, knee, end, 9.0, col);
  // pants facet highlight on the near thigh
  if (!dull) {
    const hA = mix(hipJ, knee, 0.3); const hB = mix(hipJ, knee, 0.82);
    b.line(hA.x - f.x * 2.2, hA.y - f.y * 2.2, hB.x - f.x * 2.2, hB.y - f.y * 2.2, 1.6, VIO_HI);
    const sA = mix(knee, end, 0.25); const sB = mix(knee, end, 0.6);
    b.line(sA.x - f.x * 1.8, sA.y - f.y * 1.8, sB.x - f.x * 1.8, sB.y - f.y * 1.8, 1.4, VIO_HI);
  }
  // gold knee couter
  inkDisc(b, knee, 3.5, dull ? GOLD_DK : GOLD);
  if (!dull) {
    const k0 = v(knee.x - 1.9, knee.y - 1.1); const k1 = v(knee.x + 0.7, knee.y - 1.9);
    b.line(k0.x, k0.y, k1.x, k1.y, 1.3, GOLD_HI);
  }
  drawBoot(b, foot, bootDir, dull);
}

function drawTorso(b: PixBuf, p: GPose, f: V, u: V, k: number, kw: number): void {
  const T = (a: number, h: number): V => ({
    x: p.hip.x + f.x * a * kw + u.x * h * k, y: p.hip.y + f.y * a * kw + u.y * h * k,
  });
  // pelvis / under-suit block peeking below the cuirass
  inkPoly(b, [T(-11, -4.5), T(-12.5, 3), T(-8, 6), T(9, 6), T(12.8, 3), T(11.2, -4.5)], VIO_DK, 2.4);
  // main gold shell
  inkPoly(b, [
    T(-11.5, -2.5), T(-14.6, 3), T(-15.8, 11), T(-14.4, 20.5), T(-10, 25.6),
    T(-2, 27.8), T(10, 26.8), T(15, 22.4), T(16.2, 12), T(15, 3), T(11.5, -2.5),
  ], GOLD, 2.8);
  // back-side shade facet (left)
  b.poly([
    [T(-13.4, 4).x, T(-13.4, 4).y], [T(-14.5, 11).x, T(-14.5, 11).y], [T(-13.2, 20).x, T(-13.2, 20).y],
    [T(-9, 24.4).x, T(-9, 24.4).y], [T(-8, 16).x, T(-8, 16).y], [T(-9.5, 6).x, T(-9.5, 6).y],
  ], GOLD_DK);
  // bright chest facet (upper front)
  b.poly([
    [T(1.5, 17.2).x, T(1.5, 17.2).y], [T(11.4, 16.8).x, T(11.4, 16.8).y], [T(14.4, 21.8).x, T(14.4, 21.8).y],
    [T(10.6, 25.6).x, T(10.6, 25.6).y], [T(1.8, 26.8).x, T(1.8, 26.8).y], [T(0.2, 22).x, T(0.2, 22).y],
  ], GOLD_HI);
  // belly lames: dark bands with ink seams
  for (const up of [14.2, 8.4]) {
    const a = T(-12.4, up + 0.4); const c = T(14.4, up + 0.4);
    b.line(a.x, a.y, c.x, c.y, 1.25, INK);
    const a2 = T(-12.2, up - 1.2); const c2 = T(14.3, up - 1.2);
    b.line(a2.x, a2.y, c2.x, c2.y, 2.3, GOLD_DK);
  }
  // centre plate seam + ridge highlight
  const s0 = T(2.6, 5); const s1 = T(3.4, 27);
  b.line(s0.x, s0.y, s1.x, s1.y, 1.4, INK);
  const r0 = T(4.6, 18.2); const r1 = T(4.9, 26.6);
  b.line(r0.x, r0.y, r1.x, r1.y, 1.5, GOLD_HI);
  const r2 = T(-9.4, 22.5); const r3 = T(-3.4, 26.2);
  b.line(r2.x, r2.y, r3.x, r3.y, 1.5, GOLD_HI);
  // collar rim (top plate lip, sits right under the helm)
  const c0 = T(-8, 27); const c1 = T(9.4, 26.6);
  b.line(c0.x, c0.y, c1.x, c1.y, 2.8, GOLD_DK);
  // belt
  const b0 = T(-12.2, 1.3); const b1 = T(13.4, 1.3);
  b.line(b0.x, b0.y, b1.x, b1.y, 4.8, INK);
  const b2 = T(-11.6, 1.3); const b3 = T(12.8, 1.3);
  b.line(b2.x, b2.y, b3.x, b3.y, 2.6, GOLD_DK);
  const bk = T(6.4, 1.3);
  inkDisc(b, bk, 2.5, GOLD_HI);
  b.set(bk.x, bk.y, GOLD);
  // gilded rose emblem on the breastplate
  const E = T(6.2, 20.6);
  inkPoly(b, [add(E, v(0, -3.2)), add(E, v(3.2, 0)), add(E, v(0, 3.2)), add(E, v(-3.2, 0))], ROSE, 2.2);
  b.disc(E.x - 0.7, E.y - 0.8, 0.9, ROSE_HI);
}

function drawPauldron(b: PixBuf, c: V, f: V, u: V, r: number, big: boolean, dull: boolean): void {
  const sc = r / 8;
  const off = (a: number, h: number): V => ({ x: (f.x * a + u.x * h) * sc, y: (f.y * a + u.y * h) * sc });
  const P = (a: number, h: number): V => add(c, off(a, h));
  // back-swept crest fins
  if (big) {
    inkPoly(b, [P(-6.4, 3.8), P(-5.8, 9.4), P(-1.6, 5.4), P(-3.4, 3.2)], dull ? GOLD_DK : GOLD, 2.4);
  }
  inkPoly(b, [P(-2.2, 5.2), P(2.0, 11.6), P(6.4, 4.0), P(3.4, 1.8)], dull ? GOLD_DK : GOLD_HI, 2.4);
  // layered lower lames first (crescents peeking out below the dome)
  const c3 = P(4.2, -8.2);
  inkDisc(b, c3, r * 0.42, dull ? GOLD_DK : GOLD_DK);
  const c2 = P(2.0, -5.2);
  inkDisc(b, c2, r * 0.68, GOLD_DK);
  // main dome overlaps the lames
  inkDisc(b, c, r, dull ? GOLD_DK : GOLD);
  const ring: V[] = [P(-5.3, 1.6), P(-3.9, 4.6), P(-0.6, 6.0), P(3.0, 5.2)];
  stroke(b, ring, Math.max(1.3, 1.8 * sc), dull ? GOLD : GOLD_HI);
  // bright lip on the middle lame
  const ring2: V[] = [add(c2, off(-3.4, -3.6)), add(c2, off(-0.2, -4.6)), add(c2, off(3.0, -3.8))];
  stroke(b, ring2, Math.max(1.2, 1.3 * sc), dull ? GOLD_DK : GOLD);
  if (!dull) b.disc(c3.x - 0.6 * sc, c3.y - 0.8 * sc, 1.4 * sc, GOLD_HI);
  // rivets on dome
  b.set(P(1.4, 2.2).x, P(1.4, 2.2).y, INK);
  b.set(P(-2.6, 0.2).x, P(-2.6, 0.2).y, INK);
}

function drawHelm(b: PixBuf, p: GPose, f: V, u: V): void {
  const c = p.head;
  const hu = norm(sub(p.head, p.chest));
  const hf = { x: -hu.y, y: hu.x };
  const H = (a: number, h: number): V => ({ x: c.x + hf.x * a + hu.x * h, y: c.y + hf.y * a + hu.y * h });
  // back-swept crest blade
  inkPoly(b, [H(-2.4, 5.6), H(-5.4, 9.8), H(-0.8, 8.8), H(2.6, 6.6), H(3.2, 5.2)], GOLD_HI, 2.4);
  const cg0 = H(-3.4, 8.0); const cg1 = H(-1.6, 7.2);
  b.line(cg0.x, cg0.y, cg1.x, cg1.y, 1.2, GOLD);
  // helm shell (rounded great-helm, tiny against the shoulders)
  inkPoly(b, [
    H(-6.2, -4.0), H(-6.9, 0.2), H(-6.1, 4.4), H(-3.6, 6.5), H(4.2, 6.5),
    H(6.8, 4.4), H(7.1, 0.2), H(6.5, -4.0), H(3.9, -6.5), H(-3.7, -6.5),
  ], GOLD, 2.8);
  // top rim highlight + cheek highlight
  const t0 = H(-3.6, 5.4); const t1 = H(3.4, 5.4);
  b.line(t0.x, t0.y, t1.x, t1.y, 1.7, GOLD_HI);
  const k0 = H(-5.1, 3.8); const k1 = H(-5.4, 0.8);
  b.line(k0.x, k0.y, k1.x, k1.y, 1.4, GOLD_HI);
  // jaw shade
  const j0 = H(-3.2, -5.5); const j1 = H(3.8, -5.5);
  b.line(j0.x, j0.y, j1.x, j1.y, 2.1, GOLD_DK);
  // nose / breathing slit
  const n0 = H(0.9, -0.9); const n1 = H(0.9, -4.0);
  b.line(n0.x, n0.y, n1.x, n1.y, 1.9, GOLD_DK);
  // brow ridge
  const br0 = H(-1.6, 3.3); const br1 = H(6.2, 2.8);
  b.line(br0.x, br0.y, br1.x, br1.y, 1.4, GOLD_DK);
  // glowing rose visor slit
  const a0 = H(-2.0, 1.0); const a1 = H(6.2, 1.0);
  b.line(a0.x, a0.y, a1.x, a1.y, 3.4, INK);
  const col = p.visor === 0 ? ROSE_DIM : ROSE;
  const b0 = H(-1.4, 1.0); const b1 = H(5.8, 1.0);
  b.line(b0.x, b0.y, b1.x, b1.y, 2.0, col);
  if (p.visor > 0) {
    const v0 = H(3.0, 1.0); const v1 = H(5.7, 1.0);
    b.line(v0.x, v0.y, v1.x, v1.y, 1.5, ROSE_HI);
  }
  if (p.visor === 2) {
    // hot flare: tiny mote escaping the slit
    const q2 = H(7.4, 3.6);
    b.rect(Math.round(q2.x), Math.round(q2.y), 1, 1, ROSE_HI);
  }
  // rivets
  const rv0 = H(-4.6, 2.4); b.set(rv0.x, rv0.y, GOLD_DK);
  const rv1 = H(-4.6, -1.8); b.set(rv1.x, rv1.y, GOLD_DK);
}

function drawGauntlet(b: PixBuf, c: V, dir: V, n: V, r: number, dull: boolean): void {
  // bright wrist collar (piston cuff) tucked behind the fist
  const cuffC = add(c, mul(dir, -r * 0.74));
  inkDisc(b, cuffC, r * 0.56, dull ? GOLD_DK : GOLD_HI);
  if (!dull) {
    const cn = perp(dir);
    b.line(cuffC.x - cn.x * r * 0.36, cuffC.y - cn.y * r * 0.36, cuffC.x + cn.x * r * 0.36, cuffC.y + cn.y * r * 0.36, 2.0, GOLD);
  }
  // fist block
  inkDisc(b, c, r, dull ? GOLD_DK : GOLD);
  // top-left dome highlight
  const hl = add(add(c, mul(dir, -r * 0.2)), v(-r * 0.16, -r * 0.28));
  b.disc(hl.x, hl.y, r * 0.42, dull ? GOLD : GOLD_HI);
  // knuckle guard band
  const kA = add(add(c, mul(dir, r * 0.36)), mul(n, -r * 0.86));
  const kB = add(add(c, mul(dir, r * 0.36)), mul(n, r * 0.86));
  b.line(kA.x, kA.y, kB.x, kB.y, 2.6, dull ? VIO_DK : GOLD_DK);
  // knuckle studs
  for (const s of [-0.4, 0.34]) {
    const q = add(add(c, mul(dir, r * 0.68)), mul(n, r * s));
    inkDisc(b, q, r * 0.19, dull ? GOLD : GOLD_HI);
  }
  // finger grooves
  for (const s of [-0.16, 0.18]) {
    const q0 = add(add(c, mul(dir, r * 0.45)), mul(n, r * s));
    const q1 = add(add(c, mul(dir, r * 0.86)), mul(n, r * s));
    b.line(q0.x, q0.y, q1.x, q1.y, 1.2, dull ? VIO_DK : GOLD_DK);
  }
}

function drawArm(b: PixBuf, sh: V, target: V, r: number, f: V, u: V, dull: boolean, pref?: V): void {
  const dirEst = norm(sub(target, sh));
  const wristT = add(target, mul(dirEst, -r * 0.42));
  const ik = ikAuto(sh, wristT, 9.0, 9.6, pref ?? add(mul(f, -0.55), mul(u, -0.85)));
  const elbow = ik.joint; const end = ik.end;
  const dir = norm(sub(end, elbow));
  // upper arm
  inkLimb(b, sh, elbow, dull ? 7.0 : 7.8, dull ? GOLD_DK : GOLD);
  // elbow couter
  inkDisc(b, elbow, 3.9, dull ? GOLD_DK : GOLD);
  if (!dull) {
    b.disc(elbow.x - 1.6, elbow.y - 1.6, 1.5, GOLD_HI);
  }
  // piston vambrace
  const cuff = add(end, mul(dir, -r * 0.55));
  inkLimb(b, elbow, cuff, 8.6, dull ? GOLD_DK : GOLD);
  const n = perp(dir);
  const bandCols: RGB[] = dull ? [VIO_DK, VIO_DK] : [GOLD_DK, GOLD_HI];
  for (let i = 0; i < 2; i++) {
    const q = mix(elbow, cuff, i === 0 ? 0.42 : 0.76);
    b.line(q.x - n.x * 3.5, q.y - n.y * 3.5, q.x + n.x * 3.5, q.y + n.y * 3.5, 1.9, bandCols[i]!);
  }
  // gauntlet centre (kept inside the safe drawing area)
  const raw = add(end, mul(dir, r * 0.42));
  const gc = v(clamp(raw.x, r + 3.3, 75.3 - r), clamp(raw.y, r + 3.3, 75.5 - r));
  drawGauntlet(b, gc, dir, n, r, dull);
}

function drawPose(p: GPose, rim: boolean): PixBuf {
  const b = new PixBuf(80, 80);
  if (p.fxBefore) p.fxBefore(b);
  const u = norm(sub(p.chest, p.hip));
  const f = { x: -u.y, y: u.x };
  const L = dist(p.hip, p.chest);
  const k = clamp(L / 24, 0.52, 1.15);
  const kw = k * p.wScale;

  drawCape(b, p, f, u);

  // shoulders
  const shF = add(add(p.chest, mul(f, 12.5 * k)), mul(u, -1.5 * k));
  const shB = add(add(p.chest, mul(f, -12.5 * k)), mul(u, -1.5 * k));

  // legs (far first)
  const hipJF = add(add(p.hip, mul(f, 5.2 * kw)), mul(u, -3.2 * k));
  const hipJB = add(add(p.hip, mul(f, -5.2 * kw)), mul(u, -3.2 * k));
  drawLeg(b, hipJB, p.footB, p.bootB, f, true);
  drawLeg(b, hipJF, p.footF, p.bootF, f, false);

  // far arm + gauntlet behind the torso (default)
  if (!p.armsOnTop) drawArm(b, shB, p.handB, p.rB, f, u, true, p.armPrefB);

  // torso
  drawTorso(b, p, f, u, k, kw);

  // pauldrons
  const slumpV = add(mul(u, -p.slump), mul(f, p.slump * 0.7));
  const pr = 7.8 * k * p.pScale;
  const sr = 6.6 * k * p.pScale;
  const pcF = add(add(add(p.chest, mul(f, 16.2 * k)), mul(u, 2.6 * k)), slumpV);
  const pcB = add(add(add(p.chest, mul(f, -14.8 * k)), mul(u, 2.2 * k)), slumpV);
  if (!p.flat) drawPauldron(b, pcB, f, u, sr, false, true);

  if (p.armsOnTop) {
    // double-arm poses: everything else first, both arms on top
    drawHelm(b, p, f, u);
    drawPauldron(b, pcF, f, u, pr, true, false);
    drawArm(b, shB, p.handB, p.rB, f, u, true, p.armPrefB);
    drawArm(b, shF, p.handF, p.rF, f, u, false, p.armPrefF);
  } else {
    // helm (tiny, buried between the shoulders, no neck)
    drawHelm(b, p, f, u);
    // near arm + gauntlet, then the huge front pauldron overlapping the shoulder joint
    drawArm(b, shF, p.handF, p.rF, f, u, false, p.armPrefF);
    drawPauldron(b, pcF, f, u, pr, true, false);
  }

  if (p.fxAfter) p.fxAfter(b);

  b.outline(rim ? RIM : INK);
  return b;
}

// ── pose construction ────────────────────────────────────────────────────────
const BASE: GPose = {
  hip: v(40, 55.5), chest: v(40, 31.5), head: v(44, 22.8),
  footF: v(49, 75), footB: v(32.5, 75),
  handF: v(59.5, 52.5), handB: v(20.5, 52.5),
  rF: 7.2, rB: 6.4,
  bootF: v(1, 0), bootB: v(1, 0),
  cape: v(12.5, 70.5),
  visor: 2, slump: 0, wScale: 1, pScale: 1,
};

function mk(o: Partial<GPose>): GPose {
  const p: GPose = { ...BASE, ...o };
  if (!o.cape) {
    const u = norm(sub(p.chest, p.hip));
    const f = { x: -u.y, y: u.x };
    p.cape = add(add(p.hip, mul(f, -21)), mul(FALL, 11));
  }
  return p;
}

// —— FX snippets ——
const fxSwingWind = (b: PixBuf): void => {
  puff(b, 27, 58.5, 2.0);
  speedTick(b, 38.5, 44.5, 44.5, 44.5, GOLD_HI, 1.4);
};
const fxPunch = (b: PixBuf): void => {
  speedTick(b, 61.5, 29, 70.5, 29, GOLD_HI, 1.8);
  speedTick(b, 62, 48.5, 69.5, 48.5, ROSE_HI, 1.8);
  speedTick(b, 60, 53.5, 67, 53.5, GOLD_HI, 1.4);
  star(b, 71.5, 34.5, 3.0, ROSE_HI, GOLD_HI);
  puff(b, 43, 63.5, 2.1, DUST);
  puff(b, 39, 67.5, 1.7, DUST);
};
const fxSlamDust = (b: PixBuf): void => {
  puff(b, 13.5, 70.5, 3.2);
  puff(b, 70.5, 70, 2.6);
  puff(b, 25, 61, 2.0);
};
const fxSlamImpact = (b: PixBuf): void => {
  // ground cracks bursting out left / right from between the buried fists
  crack(b, [v(37, 73), v(29, 71.5), v(21, 73)], GOLD_HI);
  crack(b, [v(72.5, 71.3), v(75, 72.2)], GOLD_HI);
  crack(b, [v(55, 72), v(57.5, 75)], ROSE_HI);
  crack(b, [v(44, 73), v(38, 75)], GOLD_HI);
  // upward shock spikes from the impact center
  speedTick(b, 54.5, 68.5, 53.5, 50, ROSE_HI, 2.4);
  speedTick(b, 52.2, 67.5, 41.5, 57.5, GOLD_HI, 2.2);
  speedTick(b, 58.2, 67.5, 69.5, 56.5, GOLD_HI, 2.2);
  speedTick(b, 56, 66.5, 60.5, 46.5, ROSE, 1.8);
  sparkStar(b, 47, 48.5, 2.8, ROSE_HI, GOLD_HI);
  sparkStar(b, 66, 49.5, 2.4, GOLD_HI, ROSE_HI);
  sparkStar(b, 28.5, 61.5, 2.0, ROSE, GOLD_HI);
};
function sparkStar(b: PixBuf, x: number, y: number, r: number, col: RGB, col2: RGB): void {
  star(b, x, y, r, col, col2);
}
const fxSlamRecover = (b: PixBuf): void => {
  crack(b, [v(49, 74), v(42, 72.8), v(35, 74)], GOLD_DK);
  crack(b, [v(59, 74), v(67, 73.4)], GOLD_DK);
  puff(b, 15, 71, 2.2);
  puff(b, 70.5, 70.5, 1.9);
};

const POSES: Record<string, GPose[]> = {
  idle: [
    mk({ visor: 2 }),
    mk({ chest: v(40, 30.5), head: v(44, 21.8), handF: v(59.5, 51.5), handB: v(20.5, 51.5), rF: 7.5, rB: 6.6, cape: v(12, 70), visor: 2 }),
    mk({ handF: v(60, 52.5), cape: v(14, 70.5), visor: 0 }),
    mk({ hip: v(40, 56.3), chest: v(40, 32.3), head: v(44, 23.5), handF: v(59.5, 53.3), handB: v(20.5, 53.3), rF: 7.0, rB: 6.2, cape: v(11.5, 70.5), visor: 1 }),
  ],
  walk: [
    // 0 contact: front boot stomps forward
    mk({ hip: v(41, 56.5), chest: v(40, 32.5), head: v(44.5, 23.8), footF: v(57, 75), footB: v(27, 75), handF: v(57.5, 53.5), handB: v(24.5, 51.5), cape: v(11, 70), visor: 2 }),
    // 1 down: weight sinks onto the front boot
    mk({ hip: v(41, 58), chest: v(40.5, 34), head: v(45, 25.3), footF: v(57, 75), footB: v(27, 75), handF: v(58, 54.5), handB: v(25, 52), cape: v(10, 70.5), visor: 1 }),
    // 2 passing: back boot drags through
    mk({ hip: v(41, 56.5), chest: v(41, 32.5), head: v(45, 23.8), footF: v(47, 75), footB: v(37, 72.5), handF: v(59.5, 53.5), handB: v(21.5, 52.5), cape: v(12.5, 70), visor: 1 }),
    // 3 contact: back boot stomps forward
    mk({ hip: v(41, 56.5), chest: v(41, 32.5), head: v(45.2, 23.8), footF: v(33, 75), footB: v(53, 75), handF: v(61.5, 52), handB: v(19, 53.5), cape: v(13.5, 70), visor: 2 }),
    // 4 down
    mk({ hip: v(41, 58), chest: v(41.5, 34), head: v(45.6, 25.3), footF: v(33, 75), footB: v(53, 75), handF: v(62, 53), handB: v(19, 54.5), cape: v(13.5, 70.5), visor: 1 }),
    // 5 passing: front boot lifts and swings forward
    mk({ hip: v(40.5, 56.5), chest: v(40.5, 32.5), head: v(44.7, 23.8), footF: v(38, 72.5), footB: v(46, 75), handF: v(59.5, 53.5), handB: v(21, 52.5), cape: v(12.5, 70), visor: 1 }),
  ],
  run: [
    mk({ hip: v(41, 56.5), chest: v(44.5, 33.5), head: v(49, 25), footF: v(58, 74.5), footB: v(26, 74), handF: v(54, 48.5), handB: v(16, 46), cape: v(9.5, 65.5), visor: 2 }),
    mk({ hip: v(42, 58), chest: v(45.5, 35), head: v(50, 26.8), footF: v(57, 74.5), footB: v(24, 70.5), handF: v(56.5, 50.5), handB: v(17, 48), cape: v(8.5, 67), visor: 2 }),
    mk({ hip: v(41, 56), chest: v(44, 33), head: v(48.5, 24.6), footF: v(42, 74.5), footB: v(31, 68.5), handF: v(61, 50), handB: v(22, 50), cape: v(9.5, 64), visor: 1 }),
    mk({ hip: v(41, 56.5), chest: v(44.5, 33.5), head: v(49, 25), footF: v(30, 74), footB: v(55, 74.5), handF: v(63.5, 48), handB: v(19.5, 50), cape: v(9.5, 65.5), visor: 2 }),
    mk({ hip: v(42, 58), chest: v(45.5, 35), head: v(50, 26.8), footF: v(31, 70.5), footB: v(54, 74.5), handF: v(64.5, 49.5), handB: v(18.5, 48), cape: v(8, 67), visor: 2 }),
    mk({ hip: v(41, 56), chest: v(44, 33), head: v(48.5, 24.6), footF: v(37, 68.5), footB: v(46, 74.5), handF: v(57.5, 48.5), handB: v(23, 47), cape: v(9.5, 64), visor: 1 }),
  ],
  jump: [
    mk({
      hip: v(41, 49), chest: v(41, 25.5), head: v(45, 16.8), footF: v(52, 64), footB: v(33, 66.5),
      handF: v(61, 40), handB: v(20, 42), cape: v(14, 64), visor: 2,
      armPrefF: v(-1, 0.4), armPrefB: v(-1, 0.4),
    }),
  ],
  fall: [
    // descending: torso tipped back, arms flung wide, boots reaching down, cape flared up behind
    mk({
      hip: v(39, 52), chest: v(36.5, 30), head: v(39.5, 20.5), footF: v(55, 72), footB: v(26, 69.5),
      bootF: v(1, 0.22), bootB: v(1, 0.12),
      handF: v(64, 32), handB: v(15, 34), cape: v(10, 45), visor: 2,
      armPrefF: v(-0.8, -0.4), armPrefB: v(-0.8, -0.4),
    }),
  ],
  land: [
    mk({
      hip: v(41, 62.5), chest: v(43, 42.5), head: v(47.5, 33.8), footF: v(58, 75), footB: v(25, 75),
      handF: v(61.5, 62.5), handB: v(19.5, 63.5), rF: 7.4, rB: 6.6, cape: v(10.5, 66), visor: 2,
      fxBefore: (b) => { puff(b, 14, 70.5, 3.2); puff(b, 70.5, 70.5, 2.8); },
    }),
  ],
  hurt: [
    mk({
      hip: v(38, 56.5), chest: v(35, 33.5), head: v(33, 24.5), footF: v(52, 73), footB: v(26, 75),
      handF: v(63.5, 43), handB: v(15.5, 48), cape: v(25, 67), visor: 2,
      fxAfter: (b) => { sparks(b, [[52, 31, 3.0], [57.5, 41, 2.0]]); },
    }),
  ],
  launched: [
    mk({
      hip: v(41, 50), chest: v(30, 40), head: v(20, 31.5), footF: v(56, 62), footB: v(50, 70),
      handF: v(45, 30), handB: v(15, 50), bootF: v(1, -0.35), bootB: v(1, 0.1),
      cape: v(12, 63), visor: 2, wScale: 0.9, armPrefF: v(0.2, 1), armPrefB: v(-0.2, 1),
    }),
  ],
  down: [
    // impact bounce: body hits, front gauntlet flopping, helm visor still lit
    mk({
      hip: v(48.5, 65.3), chest: v(34.5, 63.5), head: v(26.3, 63.4), footF: v(67, 71), footB: v(62, 64),
      handF: v(60.5, 69), handB: v(11, 65.5), rF: 6.8, rB: 6.0, bootF: v(0.9, -0.42), bootB: v(0.75, -0.66),
      cape: v(8, 66), visor: 1, wScale: 0.9, pScale: 0.74, slump: 0.5, flat: true,
      armPrefF: v(0, -1), armPrefB: v(-0.3, -1),
    }),
    // settled flat on the back, visor dark
    mk({
      hip: v(48.5, 66.2), chest: v(34.5, 64.2), head: v(26.5, 64.6), footF: v(66.5, 73.5), footB: v(61.5, 66),
      handF: v(61.5, 69.5), handB: v(11, 64.5), rF: 6.6, rB: 5.8, bootF: v(0.95, -0.3), bootB: v(0.82, -0.57),
      cape: v(8, 70.5), visor: 0, wScale: 0.86, pScale: 0.74, slump: 0.5, flat: true,
      armPrefF: v(0, 1), armPrefB: v(-0.3, -1),
    }),
  ],
  getup: [
    mk({
      hip: v(42, 62), chest: v(45, 42), head: v(48.5, 33.2), footF: v(56, 75), footB: v(27, 75),
      handF: v(57, 67.5), handB: v(27, 66.5), cape: v(12, 69.5), visor: 1,
    }),
    mk({
      hip: v(41, 57.5), chest: v(42, 34.5), head: v(45.5, 25.7), footF: v(52, 75), footB: v(30, 75),
      handF: v(59.5, 53.5), handB: v(21.5, 54), cape: v(13.5, 70), visor: 1,
    }),
  ],
  death: [
    // 0 lethal snap: violent backward arch, helmed head whipped back, arms flung
    mk({
      hip: v(40, 56), chest: v(35, 34), head: v(29, 25), footF: v(53, 75), footB: v(29, 75),
      handF: v(59, 37), handB: v(13, 45), cape: v(28, 66), visor: 2,
      fxAfter: (b) => { sparks(b, [[47.5, 26, 3.4], [54, 35, 2.2]]); speedTick(b, 32, 14, 25, 9.5, ROSE_HI, 1.5); },
    }),
    // 1 airborne tumble
    mk({
      hip: v(43, 48), chest: v(31, 42), head: v(19, 36), footF: v(60, 55), footB: v(57, 64),
      handF: v(46, 31), handB: v(14, 52), bootF: v(0.8, -0.6), bootB: v(0.6, -0.8),
      cape: v(10, 58), visor: 0, wScale: 0.9, armPrefF: v(0.2, 1), armPrefB: v(-0.2, 1),
    }),
    // 2 peak of tumble (body horizontal, limbs wheeling)
    mk({
      hip: v(45, 40), chest: v(33, 37), head: v(21, 34), footF: v(63, 33), footB: v(60, 43),
      handF: v(42, 27), handB: v(13, 43), bootF: v(0.7, -0.7), bootB: v(0.85, -0.5),
      cape: v(9, 41), visor: 0, wScale: 0.78, pScale: 0.9, armPrefF: v(0, -1), armPrefB: v(-0.4, 0.6),
    }),
    // 3 ground bounce: mass hits, limbs kicked up
    mk({
      hip: v(48, 66.2), chest: v(34.5, 63), head: v(24.5, 62), footF: v(65, 60), footB: v(59, 53),
      handF: v(45, 51), handB: v(13, 67.5), rF: 6.8, rB: 6.0, bootF: v(0.7, -0.7), bootB: v(0.55, -0.85),
      cape: v(8, 63), visor: 0, wScale: 0.88, pScale: 0.74, flat: true, armPrefF: v(0, -1), armPrefB: v(-0.4, 0.5),
      fxBefore: (b) => { puff(b, 26, 71, 3.0); puff(b, 65, 70.5, 2.6); },
    }),
    // 4 collapse / settle
    mk({
      hip: v(48.5, 66.8), chest: v(34.5, 65), head: v(26.5, 65.4), footF: v(66.5, 73.5), footB: v(61.5, 66.5),
      handF: v(60.5, 69.5), handB: v(11, 65.5), rF: 6.6, rB: 5.8, bootF: v(0.95, -0.3), bootB: v(0.82, -0.57),
      cape: v(8, 71), visor: 0, wScale: 0.86, pScale: 0.74, flat: true, armPrefF: v(0, 1), armPrefB: v(-0.3, -1),
    }),
    // 5 final settled pose (limbs splayed wider, visor dead)
    mk({
      hip: v(48.5, 65.9), chest: v(34, 64.4), head: v(25.6, 64.9), footF: v(67, 73.5), footB: v(62, 67),
      handF: v(62, 69), handB: v(10.5, 65.5), rF: 6.4, rB: 5.8, bootF: v(0.95, -0.28), bootB: v(0.82, -0.55),
      cape: v(7.5, 70.5), visor: 0, wScale: 0.84, pScale: 0.74, flat: true, armPrefF: v(0, 1), armPrefB: v(-0.3, -1),
    }),
  ],
  swing: [
    // 0 windup: piston gauntlet cocked back, guard up
    mk({
      hip: v(37, 56.5), chest: v(35, 34), head: v(38.5, 25.2), footF: v(51, 75), footB: v(26, 75),
      handF: v(47, 42.5), handB: v(31, 40.5), rF: 7.4, rB: 6.6, cape: v(20, 67.5), visor: 2,
      fxAfter: fxSwingWind,
    }),
    // 1 strike: full piston punch, body driving forward
    mk({
      hip: v(35, 55.5), chest: v(36.5, 33.5), head: v(42, 24.7), footF: v(58, 75), footB: v(20, 74.5),
      handF: v(68, 40), handB: v(16, 48.5), rF: 7.6, rB: 6.4, cape: v(9, 64.5), visor: 2,
      armPrefF: v(-0.3, 1), fxAfter: fxPunch,
    }),
    // 2 recover: heavy retract, steam
    mk({
      hip: v(40, 56.5), chest: v(40.5, 33.8), head: v(45, 25), footF: v(54, 75), footB: v(28, 75),
      handF: v(61.5, 48.5), handB: v(21, 51.5), cape: v(14, 69), visor: 1,
      fxAfter: (b) => { puff(b, 53.5, 47.5, 2.0); },
    }),
  ],
  faultLine: [
    // 0 both gauntlets heaving upward
    mk({
      hip: v(40, 57.5), chest: v(39, 34), head: v(42.5, 25.2), footF: v(53, 75), footB: v(26, 75),
      handF: v(57.5, 29.5), handB: v(32.5, 27.5), rF: 7.6, rB: 6.8, cape: v(14, 69), visor: 2,
      armPrefF: v(-1, 0.3), armPrefB: v(-1, 0.3),
      fxAfter: (b) => { speedTick(b, 64, 34, 64, 26, GOLD_HI, 1.6); speedTick(b, 25.5, 32, 25.5, 24.5, GOLD_HI, 1.6); },
    }),
    // 1 both gauntlets raised high overhead (charged)
    mk({
      hip: v(40, 55.5), chest: v(39, 31), head: v(42.5, 22.2), footF: v(54, 75), footB: v(25, 75),
      handF: v(58, 12.5), handB: v(30, 13.5), rF: 7.4, rB: 6.8, cape: v(12, 63), visor: 2,
      armsOnTop: true, armPrefF: v(-1, 0.25), armPrefB: v(-1, 0.25),
      fxAfter: (b) => {
        speedTick(b, 68, 16, 68, 8.5, GOLD_HI, 1.6); speedTick(b, 20.5, 17, 20.5, 9.5, GOLD_HI, 1.6);
        star(b, 68.5, 10.5, 2.4, ROSE_HI, GOLD_HI); star(b, 20, 11.5, 2.2, ROSE_HI, GOLD_HI);
      },
    }),
    // 2 dropping: fists converging in front
    mk({
      hip: v(41, 60.5), chest: v(44, 42.5), head: v(47.5, 33.8), footF: v(58, 75), footB: v(23, 75),
      handF: v(64, 32), handB: v(48, 26.5), rF: 7.6, rB: 7.0, cape: v(11, 61), visor: 2,
      armsOnTop: true, armPrefF: v(-1, 0.2), armPrefB: v(-1, 0.2),
      fxAfter: (b) => {
        speedTick(b, 67, 22, 69.5, 14.5, ROSE_HI, 1.8); speedTick(b, 43.5, 17, 41, 10, GOLD_HI, 1.8);
        speedTick(b, 57, 20, 58, 13, GOLD_HI, 1.4);
      },
    }),
    // 3 full slam: wide low stance, both fists buried in the floor, shockwave
    mk({
      hip: v(42, 66.5), chest: v(45, 51), head: v(48, 42.2), footF: v(63, 75), footB: v(21, 75),
      handF: v(65, 68), handB: v(45.5, 68), rF: 7.6, rB: 7.2, cape: v(10, 56), visor: 2,
      wScale: 1.15, pScale: 0.94, armsOnTop: true, armPrefF: v(-1, 0.1), armPrefB: v(-1, 0.1),
      fxBefore: fxSlamDust, fxAfter: fxSlamImpact,
    }),
    // 4 heavy recover
    mk({
      hip: v(41, 60), chest: v(42, 39), head: v(45.5, 29.7), footF: v(58, 75), footB: v(25, 75),
      handF: v(62, 59.5), handB: v(32, 57.5), rF: 7.4, rB: 6.6, cape: v(12, 68), visor: 1,
      fxAfter: fxSlamRecover,
    }),
  ],
  broken: [
    // 0 poise broken: kneeling, shoulders slumped, gauntlets planted, helm hanging
    mk({
      hip: v(41, 64), chest: v(42, 48), head: v(49, 42.2), footF: v(57, 75), footB: v(23, 71.5),
      bootB: v(0.92, 0.38),
      handF: v(57.5, 68), handB: v(26.5, 67.5), rF: 7.4, rB: 6.6, cape: v(10.5, 72),
      visor: 0, slump: 3.2, armPrefF: v(-1, 0.2), armPrefB: v(-1, 0.2),
      fxAfter: (b) => { star(b, 59, 32, 2.2, ROSE_HI, GOLD_HI); b.set(64, 29, INK); b.set(64, 30, GOLD_HI); },
    }),
    // 1 flicker: slight sway, visor stutters
    mk({
      hip: v(41, 64), chest: v(43, 49), head: v(50, 43.2), footF: v(57, 75), footB: v(23, 71.5),
      bootB: v(0.92, 0.38),
      handF: v(58, 68.5), handB: v(27, 68), rF: 7.2, rB: 6.4, cape: v(9.5, 72.5),
      visor: 1, slump: 2.6, armPrefF: v(-1, 0.2), armPrefB: v(-1, 0.2),
      fxAfter: (b) => { star(b, 61, 34, 1.9, GOLD_HI, ROSE_HI); speedTick(b, 50, 28, 54.5, 26, GOLD_HI, 1.3); },
    }),
  ],
};

const ANIMS: PixelAnim[] = [
  'idle', 'walk', 'run', 'jump', 'fall', 'land', 'hurt', 'launched', 'down', 'getup',
  'death', 'swing', 'faultLine', 'broken',
];

export const gildedArt: CharacterArtModule = {
  variants: ['gilded'] as SpriteVariant[],
  anims: ANIMS,
  heights: { gilded: 112 },
  draw(_variant, anim, frame, rim) {
    const list = POSES[anim] ?? POSES.idle!;
    const p = list[clamp(Math.round(frame), 0, list.length - 1)]!;
    return drawPose(p, rim);
  },
};
