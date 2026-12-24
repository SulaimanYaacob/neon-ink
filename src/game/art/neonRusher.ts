/**
 * Neon Rusher / Warden of Sparks — "blade-saint duelist" (elite).
 *
 * Dark-fantasy rework: a tall, slim, upright duelist in a long tattered deep-indigo coat with pale
 * mint piping and flared coat-tails, tall collar, a tilted wide-brim duelist hat with pale band and
 * plume, a pale shadowed face with glowing visor and smirk, a very long forked ribbon scarf
 * streaming behind, and a long ghostly energy blade (pale cyan-mint core, white edge, dark hilt,
 * crossguard). Muted gothic body colours, warm-dark 1 px ink outline and a baked 1 px lighter rim on
 * the upper/back contour so the figure separates cleanly from near-black stages. Class tells stay
 * vivid: PURPLE violet for Neon Cross, RED ember-red + white for Spark Flurry, amber/paper for
 * normal tells (streak coil, Crescent Cast wind-up).
 *
 * Variants (same rig + poses):
 *  - `neon_rusher`: deep indigo/violet coat, pale mint/cyan piping, dusty-teal ribbon scarf, pale
 *    shadowed face, pale-mint visor, ghostly cyan/mint blade.
 *  - `warden_sparks`: charcoal-ash coat with ember-orange/gold trim, scorched crimson scarf, scorched
 *    hat with ash-gold band, ember-gold visor, ember-cyan/white blade, hot orange-red sparks, glowing
 *    ember crack/aura accents (champion).
 *
 * All frames code-rasterised through PixBuf (hard pixels, flat colours, 1 px ink outline).
 * Facing right; 80×80 cell; art kept inside x≈2..77 / y≈2..77.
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

// ── shared palette bits ──────────────────────────────────────────────────────
const INK: RGB = [20, 13, 24]; // warm-dark ink outline
const RED: RGB = [255, 80, 58]; const HOT: RGB = [255, 150, 84]; const RED_HI: RGB = [255, 234, 212]; const RED_DK: RGB = [172, 44, 44];
const VIO: RGB = [178, 104, 255]; const VIO_HI: RGB = [236, 212, 255]; const VIO_DK: RGB = [102, 60, 188];
const PAPER: RGB = [242, 228, 198]; const AMBER: RGB = [232, 168, 86];

// ── per-variant palettes ─────────────────────────────────────────────────────
interface NPal {
  coat: RGB; coatHi: RGB; coatDk: RGB;
  trim: RGB; trimHi: RGB; trimDk: RGB;       // piping + scarf edge + plume (mint / ember-orange)
  band: RGB; bandHi: RGB; bandDk: RGB;       // hat band + buckle (pale mint / ash-gold)
  face: RGB; faceHi: RGB; faceSh: RGB;       // pale shadowed face
  visor: RGB; visorHi: RGB; visorDim: RGB;   // glowing visor slit
  scarf: RGB; scarfHi: RGB; scarfDk: RGB;    // forked ribbon scarf
  bladeEdge: RGB; blade: RGB; bladeCore: RGB; // ghostly energy blade
  hilt: RGB; guard: RGB;
  arcOuter: RGB; arcInner: RGB; arcCore: RGB; // normal slash arcs
  rimLight: RGB; flash: RGB;
  dust: RGB; dustDk: RGB;
  champion: boolean;
}

const NEON: NPal = {
  coat: [52, 44, 106], coatHi: [82, 72, 150], coatDk: [26, 21, 58],
  trim: [150, 226, 204], trimHi: [226, 250, 240], trimDk: [80, 150, 162],
  band: [150, 226, 204], bandHi: [226, 250, 242], bandDk: [80, 150, 162],
  face: [192, 184, 206], faceHi: [230, 224, 238], faceSh: [124, 112, 150],
  visor: [178, 248, 232], visorHi: [240, 255, 250], visorDim: [84, 100, 124],
  scarf: [84, 148, 144], scarfHi: [140, 214, 200], scarfDk: [42, 84, 98],
  bladeEdge: [62, 164, 188], blade: [148, 238, 220], bladeCore: [238, 255, 250],
  hilt: [34, 26, 58], guard: [150, 158, 180],
  arcOuter: [62, 176, 198], arcInner: [144, 236, 218], arcCore: [236, 255, 250],
  rimLight: [184, 224, 230], flash: [230, 244, 250],
  dust: [126, 124, 140], dustDk: [84, 82, 102],
  champion: false,
};

const WARDEN_SPARKS: NPal = {
  coat: [58, 52, 62], coatHi: [92, 84, 96], coatDk: [28, 24, 34],
  trim: [228, 128, 60], trimHi: [255, 200, 124], trimDk: [150, 68, 40],
  band: [212, 182, 124], bandHi: [250, 230, 178], bandDk: [120, 96, 62],
  face: [188, 180, 192], faceHi: [226, 220, 228], faceSh: [118, 106, 130],
  visor: [255, 172, 84], visorHi: [255, 238, 192], visorDim: [124, 70, 56],
  scarf: [116, 50, 44], scarfHi: [176, 84, 58], scarfDk: [56, 26, 30],
  bladeEdge: [68, 176, 190], blade: [162, 242, 232], bladeCore: [242, 255, 252],
  hilt: [30, 24, 34], guard: [190, 160, 112],
  arcOuter: [64, 180, 198], arcInner: [160, 244, 232], arcCore: [242, 255, 252],
  rimLight: [240, 188, 142], flash: [255, 240, 222],
  dust: [126, 120, 122], dustDk: [82, 78, 82],
  champion: true,
};

const PALS: Record<string, NPal> = { neon_rusher: NEON, warden_sparks: WARDEN_SPARKS };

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

function arcPts(cx: number, cy: number, r: number, a0: number, a1: number, steps: number): V[] {
  const out: V[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push(v(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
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

/** Baked 1 px lighter rim along the upper/back contour (skips existing ink pixels). */
function rimPass(b: PixBuf, rim: RGB, strength = 0.48): void {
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
  b.line(x - r, y, x + r, y, 2.6, INK);
  b.line(x, y - r, x, y + r, 2.6, INK);
  b.line(x - r * 0.58, y - r * 0.58, x + r * 0.58, y + r * 0.58, 2.4, INK);
  b.line(x + r * 0.58, y - r * 0.58, x - r * 0.58, y + r * 0.58, 2.4, INK);
  b.line(x - r + 0.7, y, x + r - 0.7, y, 1.4, col);
  b.line(x, y - r + 0.7, x, y + r - 0.7, 1.4, col);
  b.line(x - r * 0.45, y - r * 0.45, x + r * 0.45, y + r * 0.45, 1.1, col2);
  b.line(x + r * 0.45, y - r * 0.45, x - r * 0.45, y + r * 0.45, 1.1, col2);
}

function puff(b: PixBuf, x: number, y: number, r: number, col: RGB): void {
  inkDisc(b, v(x, y), r, col);
  inkDisc(b, v(x - r * 0.95, y + r * 0.2), r * 0.62, col);
  inkDisc(b, v(x + r * 0.9, y + r * 0.22), r * 0.55, col);
}

function tick(b: PixBuf, x0: number, y0: number, x1: number, y1: number, col: RGB, w = 1.5): void {
  b.line(x0, y0, x1, y1, w + 2.0, INK);
  b.line(x0, y0, x1, y1, w, col);
}

/** Thick hot slash arc: ink shell, outer colour, inner colour, bright core on the leading part. */
function hotSlash(b: PixBuf, pts: V[], w: number, outer: RGB, inner: RGB, core: RGB, corePart = 0.68): void {
  stroke(b, pts, w + 2.2, INK);
  stroke(b, pts, w, outer);
  if (w >= 3.6) stroke(b, pts, w - 2.0, inner);
  const n = Math.max(2, Math.ceil((pts.length - 1) * corePart));
  stroke(b, pts.slice(0, n + 1), Math.min(1.6, w * 0.3), core);
}

/** Thin fading slash arc. */
function fadeSlash(b: PixBuf, pts: V[], w: number, outer: RGB, inner: RGB): void {
  stroke(b, pts, w + 2.0, INK);
  stroke(b, pts, w, outer);
  if (w >= 3.0) stroke(b, pts, w - 1.4, inner);
}

/** Curved energy slash arc (normal-class cyan/mint). */
function slashArc(b: PixBuf, cx: number, cy: number, r: number, a0: number, a1: number, steps: number, fade: boolean, pal: NPal): void {
  const pts = arcPts(cx, cy, r, a0, a1, steps);
  if (fade) {
    fadeSlash(b, pts.slice(0, 3), 3.2, pal.arcOuter, pal.arcInner);
    fadeSlash(b, pts.slice(3), 3.2, pal.arcOuter, pal.arcInner);
    return;
  }
  hotSlash(b, pts, 5.6, pal.arcOuter, pal.arcInner, pal.arcCore, 0.72);
}

/** Crossed-X violet slash for Neon Cross (PURPLE class tell). */
function crossArc(b: PixBuf, cx: number, cy: number, s = 1, fade = false): void {
  const a1: V[] = [v(cx + 8 * s, cy - 20 * s), v(cx + 2.5 * s, cy - 10 * s), v(cx - 5 * s, cy + 2 * s), v(cx - 12 * s, cy + 11 * s), v(cx - 18 * s, cy + 18 * s)];
  const a2: V[] = [v(cx - 16 * s, cy - 19 * s), v(cx - 7.5 * s, cy - 10 * s), v(cx + 1 * s, cy + 0.5 * s), v(cx + 8 * s, cy + 9.5 * s), v(cx + 13.5 * s, cy + 15.5 * s)];
  if (fade) {
    for (const pts of [a1, a2]) {
      fadeSlash(b, [pts[0]!, mix(pts[0]!, pts[1]!, 0.5)], 4.2, VIO_DK, VIO);
      fadeSlash(b, [mix(pts[3]!, pts[4]!, 0.5), pts[4]!], 4.2, VIO_DK, VIO);
    }
    return;
  }
  for (const pts of [a1, a2]) hotSlash(b, pts, 6.2, VIO_DK, VIO, VIO_HI, 0.66);
}

/** Champion-only ember aura tick (warden_sparks). */
function auraTick(b: PixBuf, pal: NPal, x0: number, y0: number, x1: number, y1: number): void {
  if (!pal.champion) return;
  b.line(x0, y0, x1, y1, 3.4, INK);
  b.line(x0, y0, x1, y1, 1.9, pal.trim);
  b.line(x0, y0, x1, y1, 0.85, pal.trimHi);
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
  fxBefore?: (b: PixBuf, pal: NPal) => void;
  fxAfter?: (b: PixBuf, pal: NPal) => void;
}

interface NFr {
  u: V; f: V; k: number;
}

function drawScarf(b: PixBuf, p: NPose, fr: NFr, pal: NPal): void {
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
  // worn ribbon cloth
  for (let i = 0; i < N; i++) {
    const w = 3.7 - i * 0.18;
    b.line(pts[i]!.x, pts[i]!.y, pts[i + 1]!.x, pts[i + 1]!.y, w, pal.scarf);
  }
  for (const e of [f1, f2]) {
    b.line(end.x, end.y, e.x, e.y, 3.2, pal.scarf);
    // piped fork tip
    const tipE = mix(end, e, 0.62);
    b.line(tipE.x, tipE.y, e.x, e.y, 1.2, pal.trim);
    b.set(e.x, e.y, pal.trimHi);
  }
  // dark underside stripe + top light + ember/mint piped edge
  stroke(b, pts.slice(0, N - 1).map((q) => add(q, v(0, 1.15))), 1.4, pal.scarfDk);
  stroke(b, pts.slice(0, 5).map((q) => add(q, v(0, -1.0))), 1.0, pal.trim);
  stroke(b, pts.slice(0, 3).map((q) => add(q, v(0, -1.15))), 0.8, pal.trimHi);
  stroke(b, pts.slice(2, 6).map((q) => add(q, v(0, -0.5))), 0.8, pal.scarfHi);
  const m1 = mix(end, f1, 0.55);
  b.line(m1.x, m1.y, f1.x, f1.y, 1.0, pal.scarfHi);
  const m2 = mix(end, f2, 0.5);
  b.line(m2.x, m2.y, f2.x, f2.y, 1.0, pal.scarfDk);
}

const capT = (q: V): V => v(q.x, Math.min(q.y, 73.2));

function drawTailBack(b: PixBuf, p: NPose, fr: NFr, pal: NPal): void {
  const { f, u, k } = fr;
  const A = capT(add(add(p.hip, mul(u, 5.2 * k)), mul(f, -5.8 * k)));
  const B = capT(add(add(p.hip, mul(u, -2.6 * k)), mul(f, -4.6 * k)));
  const tip = capT(p.tailBack);
  const outer = capT(add(mix(A, tip, 0.55), mul(f, -4.2 * k)));
  const notch = capT(add(mix(tip, B, 0.42), mul(f, 2.2 * k)));
  inkPoly(b, [A, outer, tip, notch, B], pal.coat, 2.8);
  // inner shade
  b.poly([A, mix(A, outer, 0.55), mix(outer, tip, 0.25), mix(A, B, 0.5)].map((q) => [q.x, q.y] as [number, number]), pal.coatDk);
  // upper light facet
  b.line(mix(A, outer, 0.6).x, mix(A, outer, 0.6).y, mix(outer, tip, 0.55).x, mix(outer, tip, 0.55).y, 1.1, pal.coatHi);
  // piped hem trim
  stroke(b, [mix(A, outer, 0.3), outer, tip, notch], 2.0, pal.trim);
  stroke(b, [outer, tip], 1.1, pal.trimHi);
  // fold + tatter slit
  const f0 = mix(A, notch, 0.3); const f1 = mix(mix(tip, notch, 0.5), A, 0.1);
  b.line(f0.x, f0.y, f1.x, f1.y, 1.2, pal.coatDk);
  const f2 = mix(mix(A, tip, 0.55), B, 0.35);
  b.line(f2.x, f2.y, mix(tip, notch, 0.35).x, mix(tip, notch, 0.35).y, 1.0, pal.coatDk);
}

function drawTailFront(b: PixBuf, p: NPose, fr: NFr, pal: NPal): void {
  const { f, u, k } = fr;
  const C = capT(add(add(p.hip, mul(u, 3.2 * k)), mul(f, 4.6 * k)));
  const D = capT(add(add(p.hip, mul(u, -2.4 * k)), mul(f, 0.6 * k)));
  const tip = capT(p.tailFront);
  const outer = capT(add(mix(C, tip, 0.5), mul(f, 2.6 * k)));
  const notch = capT(add(mix(tip, D, 0.55), mul(f, -2.0)));
  inkPoly(b, [C, outer, tip, notch, D], pal.coat, 2.8);
  b.poly([D, notch, mix(tip, D, 0.45), mix(C, D, 0.5)].map((q) => [q.x, q.y] as [number, number]), pal.coatDk);
  stroke(b, [C, outer, tip], 2.0, pal.trim);
  stroke(b, [mix(C, outer, 0.45), outer], 1.1, pal.trimHi);
  const f0 = mix(C, D, 0.5); const f1 = mix(tip, notch, 0.45);
  b.line(f0.x, f0.y, f1.x, f1.y, 1.2, pal.coatDk);
  const selv = mix(C, tip, 0.55);
  b.line(selv.x, selv.y, mix(outer, notch, 0.4).x, mix(outer, notch, 0.4).y, 1.0, pal.coatHi);
}

function drawTorso(b: PixBuf, p: NPose, fr: NFr, pal: NPal): void {
  const { f, u, k } = fr;
  const kw = k * (0.75 + 0.25 * p.wScale);
  const T = (a: number, h: number): V => ({ x: p.hip.x + f.x * a * kw + u.x * h * k, y: p.hip.y + f.y * a * kw + u.y * h * k });
  // coat body (slim waist, tailored chest)
  inkPoly(b, [
    T(-5.8, -1.5), T(-7.6, 4), T(-8.2, 12), T(-7.8, 18), T(-5, 22.4), T(-1, 23.6),
    T(4.8, 23.2), T(8.0, 20.4), T(8.8, 14), T(7.6, 5), T(5.6, -1.5),
  ], pal.coat, 2.8);
  // back shade facet
  b.poly([T(-6.6, 4), T(-7.2, 12), T(-6.8, 18), T(-4.4, 21.4), T(-3.4, 14), T(-4.2, 5)].map((q) => [q.x, q.y] as [number, number]), pal.coatDk);
  // subtle top light facet on the chest
  b.poly([T(1.0, 15), T(6.8, 14.6), T(7.6, 19.4), T(4.6, 22.2), T(1.0, 22.6)].map((q) => [q.x, q.y] as [number, number]), pal.coatHi);
  // dark shirt V at the neck
  inkPoly(b, [T(-2.6, 22.8), T(4.2, 23.0), T(1.4, 15.4)], pal.coatDk, 2.0);
  // pale piping along lapels, closure and side seams
  b.line(T(-3.4, 22.2).x, T(-3.4, 22.2).y, T(0.8, 14.8).x, T(0.8, 14.8).y, 1.6, pal.trim);
  b.line(T(0.8, 14.8).x, T(0.8, 14.8).y, T(4.6, 22.2).x, T(4.6, 22.2).y, 1.6, pal.trim);
  b.line(T(5.2, 21.4).x, T(5.2, 21.4).y, T(6.0, 4.6).x, T(6.0, 4.6).y, 1.5, pal.trim);
  b.line(T(-4.6, 19.6).x, T(-4.6, 19.6).y, T(-3.6, 5.0).x, T(-3.6, 5.0).y, 1.3, pal.trimDk);
  b.line(T(-2.8, 21.8).x, T(-2.8, 21.8).y, T(0.2, 16.6).x, T(0.2, 16.6).y, 0.8, pal.trimHi);
  // buttons
  for (const h of [17.4, 12.2]) {
    const q = T(3.6, h);
    inkDisc(b, q, 1.3, pal.band);
    b.set(q.x - 0.4, q.y - 0.5, pal.bandHi);
  }
  // waist sash (pale piping / ember trim over a dark band)
  const s0 = T(-5.6, 5.2); const s1 = T(7.4, 5.2);
  b.line(s0.x, s0.y, s1.x, s1.y, 3.8, INK);
  const s2 = T(-5.2, 5.2); const s3 = T(7.0, 5.2);
  b.line(s2.x, s2.y, s3.x, s3.y, 2.0, pal.trimDk);
  const s4 = T(-4.8, 5.6); const s5 = T(5.2, 5.6);
  b.line(s4.x, s4.y, s5.x, s5.y, 0.8, pal.trim);
  // champion: glowing ember crack seams on the scorched coat
  if (pal.champion) {
    const c1 = [T(-5.8, 10.2), T(-3.8, 8.6), T(-4.6, 6.6), T(-2.6, 4.6)];
    stroke(b, c1, 2.0, pal.trimDk); stroke(b, c1, 0.95, pal.trim);
    const c2 = [T(6.6, 13.0), T(5.0, 11.2), T(5.8, 9.2)];
    stroke(b, c2, 1.8, pal.trimDk); stroke(b, c2, 0.9, pal.trim);
    const c3 = [T(1.6, 14.6), T(2.8, 13.0), T(1.8, 11.6)];
    stroke(b, c3, 1.6, pal.trimDk); stroke(b, c3, 0.8, pal.trimHi);
    b.set(T(-3.9, 8.7).x, T(-3.9, 8.7).y, pal.trimHi);
  }
}

function drawCollarHead(b: PixBuf, p: NPose, fr: NFr, pal: NPal): void {
  const { f, u, k } = fr;
  const N = add(p.chest, mul(u, 3.5 * k));
  const P = (a: number, h: number): V => ({ x: N.x + f.x * a * k + u.x * h * k, y: N.y + f.y * a * k + u.y * h * k });
  // high collar: tall back wing + swept front wing (drawn before the head)
  const bw = [P(-3.2, 0.5), P(-5.8, 6.8), P(-3.0, 5.4), P(-1.4, 1.2)];
  inkPoly(b, bw, pal.coat, 2.6);
  b.line(P(-4.4, 5.4).x, P(-4.4, 5.4).y, P(-2.8, 4.2).x, P(-2.8, 4.2).y, 1.4, pal.trim);
  b.line(P(-3.4, 5.8).x, P(-3.4, 5.8).y, P(-2.2, 3.4).x, P(-2.2, 3.4).y, 1.0, pal.coatHi);
  const fw = [P(2.2, 1.0), P(5.8, 6.4), P(6.4, 3.4), P(4.6, 0.2)];
  inkPoly(b, fw, pal.coat, 2.6);
  b.line(P(4.6, 5.2).x, P(4.6, 5.2).y, P(5.6, 3.2).x, P(5.6, 3.2).y, 1.4, pal.trim);
  b.line(P(2.8, 1.6).x, P(2.8, 1.6).y, P(5.2, 5.6).x, P(5.2, 5.6).y, 1.1, pal.coatHi);

  // head frame (tilts with the body; slight extra hat tilt)
  const c = p.head;
  const hu = norm(sub(p.head, p.chest));
  const hf = { x: -hu.y, y: hu.x };
  const H = (a: number, h: number): V => ({ x: c.x + hf.x * a + hu.x * h, y: c.y + hf.y * a + hu.y * h });
  // face (pale shadowed porcelain with a pointed chin)
  inkPoly(b, [
    H(-4.4, 3.0), H(-5.6, 0.4), H(-5.0, -2.6), H(-2.6, -5.4), H(1.2, -6.0),
    H(4.8, -4.2), H(6.2, -1.0), H(5.6, 2.0), H(3.2, 4.4), H(-0.6, 4.8),
  ], pal.face, 2.8);
  // shadowed back plane of the face + dark sideburn mass at the jaw
  b.poly([H(-4.4, 2.8), H(-5.3, 0.2), H(-4.7, -2.4), H(-2.9, -4.4), H(-1.9, -2.6), H(-2.8, 0.6), H(-2.2, 3.0)].map((q) => [q.x, q.y] as [number, number]), pal.faceSh);
  b.poly([H(-4.4, 2.2), H(-5.2, 0.0), H(-4.5, -2.2), H(-3.1, -3.8), H(-2.5, -2.2), H(-3.3, 0.4), H(-2.9, 2.4)].map((q) => [q.x, q.y] as [number, number]), pal.coatDk);
  // under-brim brow shadow
  b.poly([H(-2.4, 3.7), H(5.5, 3.2), H(5.2, 2.1), H(-2.0, 2.5)].map((q) => [q.x, q.y] as [number, number]), pal.faceSh);
  // cheek facet + jaw shadow
  b.poly([H(0.8, -5.0), H(0.8, -2.0), H(3.0, -1.4), H(4.2, -3.8)].map((q) => [q.x, q.y] as [number, number]), pal.faceHi);
  b.poly([H(-1.2, -4.4), H(3.4, -4.6), H(3.0, -5.5), H(0.8, -5.9)].map((q) => [q.x, q.y] as [number, number]), pal.faceSh);
  // visor slit
  const vA = H(-1.6, 0.8); const vB = H(5.9, 0.6);
  b.line(vA.x, vA.y, vB.x, vB.y, 3.8, INK);
  const col = p.visor === 0 ? pal.visorDim : pal.visor;
  const wA = H(-1.0, 0.8); const wB = H(5.3, 0.65);
  b.line(wA.x, wA.y, wB.x, wB.y, 2.2, col);
  if (p.visor > 0) {
    const cA = H(2.6, 0.72); const cB = H(5.2, 0.65);
    b.line(cA.x, cA.y, cB.x, cB.y, 1.5, pal.visorHi);
  }
  if (p.visor === 2) {
    const g = H(7.0, 2.2); b.rect(Math.round(g.x), Math.round(g.y), 1, 1, pal.visorHi);
  }
  // smug mouth line + lower lip glint
  const m0 = H(1.8, -3.1); const m1 = H(4.4, -3.8);
  b.line(m0.x, m0.y, m1.x, m1.y, 1.4, pal.coatDk);
  const lp = H(4.0, -4.5); b.set(lp.x, lp.y, pal.faceHi);

  // tilted wide-brim duelist hat
  const tilt = p.hatTilt;
  const HB = (a: number, h: number): V => H(a, h + a * tilt);
  // brim (swept up at the front, long at the back)
  inkPoly(b, [
    HB(-9.6, 4.6), HB(-3.0, 5.6), HB(5.4, 6.2), HB(10.8, 5.0), HB(6.4, 3.4), HB(-2.0, 2.8), HB(-8.4, 3.0),
  ], pal.coat, 2.8);
  // brim highlight + piped underside
  const bh0 = HB(-7.8, 4.5); const bh1 = HB(-2.4, 5.3);
  b.line(bh0.x, bh0.y, bh1.x, bh1.y, 1.3, pal.coatHi);
  const bm0 = HB(-6.8, 3.3); const bm1 = HB(4.0, 3.5);
  b.line(bm0.x, bm0.y, bm1.x, bm1.y, 1.4, pal.trim);
  const bm2 = HB(0.6, 3.38); const bm3 = HB(3.4, 3.46);
  b.line(bm2.x, bm2.y, bm3.x, bm3.y, 0.8, pal.trimHi);
  // crown (wide flat-topped showman hat)
  inkPoly(b, [
    HB(-5.2, 4.8), HB(-5.0, 9.2), HB(-1.4, 11.4), HB(3.4, 10.6), HB(5.8, 8.4), HB(5.6, 4.8),
  ], pal.coat, 2.8);
  // crown light facet
  b.poly([HB(-4.2, 5.4), HB(-4.0, 8.8), HB(-1.2, 10.4), HB(-0.4, 5.6)].map((q) => [q.x, q.y] as [number, number]), pal.coatHi);
  // hat band (pale mint / ash-gold) + buckle
  const hb0 = HB(-5.0, 6.4); const hb1 = HB(5.2, 6.2);
  b.line(hb0.x, hb0.y, hb1.x, hb1.y, 2.0, pal.band);
  const hb2 = HB(-4.2, 6.9); const hb3 = HB(0.8, 6.86);
  b.line(hb2.x, hb2.y, hb3.x, hb3.y, 0.8, pal.bandHi);
  const bk = HB(2.4, 6.3);
  inkDisc(b, bk, 1.5, pal.bandHi);
  b.set(bk.x, bk.y, pal.bandDk);
  // crown top crease
  const cr0 = HB(-1.6, 10.4); const cr1 = HB(2.8, 9.6);
  b.line(cr0.x, cr0.y, cr1.x, cr1.y, 1.3, INK);
  // feather plume sweeping off the back of the hat (pale mint / ember)
  inkPoly(b, [HB(-4.6, 6.6), HB(-9.8, 10.2), HB(-7.2, 5.8), HB(-5.0, 4.8)], pal.trim, 2.4);
  const pl0 = HB(-5.6, 6.6); const pl1 = HB(-8.4, 8.6);
  b.line(pl0.x, pl0.y, pl1.x, pl1.y, 1.2, pal.trimHi);
  // champion: scorched ember crack glowing across the hat crown
  if (pal.champion) {
    const e0 = HB(0.4, 10.2); const e1 = HB(1.8, 8.8); const e2 = HB(0.8, 7.4);
    stroke(b, [e0, e1, e2], 1.8, pal.trimDk); stroke(b, [e0, e1, e2], 0.9, pal.trim);
    b.set(e1.x, e1.y, pal.trimHi);
  }

  // scarf knot tucked at the throat
  const R = add(add(p.chest, mul(u, 7.8 * k)), mul(f, -3.6 * k));
  inkDisc(b, R, 2.5, pal.scarf);
  b.disc(R.x - 0.6, R.y - 0.6, 1.0, pal.scarfHi);
  b.line(R.x - 1.9, R.y + 1.1, R.x + 1.8, R.y + 0.8, 0.9, pal.trim);
}

function drawBoot(b: PixBuf, foot: V, dir: V, dull: boolean, pal: NPal): void {
  const bf = norm(dir);
  const bu = { x: bf.y, y: -bf.x };
  const P = (a: number, h: number): V => ({ x: foot.x + bf.x * a + bu.x * h, y: foot.y + bf.y * a + bu.y * h });
  const pts = [P(-4.6, 0), P(-5.2, 3.8), P(-2.6, 6.2), P(1.8, 6.2), P(4.8, 4.6), P(8.6, 2.2), P(9.2, 0)];
  inkPoly(b, pts, pal.coatDk, 2.6);
  // brass-piped steel toe cap (mint / ember)
  b.poly([P(4.0, 3.6), P(7.6, 2.0), P(8.4, 0.8), P(4.0, 0.8)].map((q) => [q.x, q.y] as [number, number]), dull ? pal.trimDk : pal.trim);
  if (!dull) {
    const c0 = P(4.8, 3.0); const c1 = P(7.0, 1.8);
    b.line(c0.x, c0.y, c1.x, c1.y, 1.1, pal.trimHi);
  }
  // boot cuff piping
  const k0 = P(-2.2, 5.6); const k1 = P(1.4, 5.6);
  b.line(k0.x, k0.y, k1.x, k1.y, 1.6, dull ? pal.trimDk : pal.trim);
  // sole accent
  const s0 = P(-3.8, 1.1); const s1 = P(8.0, 1.0);
  b.line(s0.x, s0.y, s1.x, s1.y, 1.2, INK);
  // champion: ember crack on the near boot
  if (!dull && pal.champion) {
    const e0 = P(-2.6, 4.6); const e1 = P(-1.0, 3.0); const e2 = P(-1.8, 1.8);
    stroke(b, [e0, e1, e2], 1.5, pal.trimDk); stroke(b, [e0, e1, e2], 0.8, pal.trim);
  }
}

function drawLeg(b: PixBuf, hipJ: V, foot: V, bootDir: V, f: V, dull: boolean, pal: NPal): void {
  const bf = norm(bootDir);
  const bu = { x: bf.y, y: -bf.x };
  const ankle = add(foot, mul(bu, 4.6));
  const ik = ikLeg(hipJ, ankle, 11.5, 12, f);
  const knee = ik.joint; const end = ik.end;
  const col = pal.coatDk;
  inkLimb(b, hipJ, knee, 5.8, col);
  inkLimb(b, knee, end, 5.2, col);
  if (!dull) {
    const hA = mix(hipJ, knee, 0.3); const hB = mix(hipJ, knee, 0.85);
    b.line(hA.x + f.x * 1.4, hA.y + f.y * 1.4, hB.x + f.x * 1.4, hB.y + f.y * 1.4, 1.3, pal.coat);
    // slim piped knee diamond
    b.set(knee.x, knee.y, pal.trim);
    b.set(knee.x - f.x * 0.8, knee.y - f.y * 0.8, pal.trimHi);
  }
  drawBoot(b, foot, bootDir, dull, pal);
}

function drawHand(b: PixBuf, c: V, pal: NPal, r = 2.7): void {
  inkDisc(b, c, r, pal.face);
  b.disc(c.x - r * 0.25, c.y - r * 0.3, r * 0.45, pal.faceHi);
  b.disc(c.x + r * 0.3, c.y + r * 0.28, r * 0.3, pal.faceSh);
}

function drawArm(b: PixBuf, sh: V, target: V, f: V, u: V, dull: boolean, pal: NPal, pref?: V, handR = 2.7, noHand = false): V {
  const dirEst = norm(sub(target, sh));
  const wristT = add(target, mul(dirEst, -handR * 0.8));
  const ik = ikAuto(sh, wristT, 7.4, 7.6, pref ?? add(mul(f, -0.7), mul(u, -0.7)));
  const elbow = ik.joint; const end = ik.end;
  const dir = norm(sub(end, elbow));
  inkLimb(b, sh, elbow, 5.2, dull ? pal.coatDk : pal.coat);
  // elbow facet
  if (!dull) b.set(elbow.x, elbow.y, pal.coatHi);
  const gc = v(clamp(end.x + dir.x * handR * 0.8, handR + 3.2, 75.6 - handR), clamp(end.y + dir.y * handR * 0.8, handR + 3.2, 75.6 - handR));
  const cuffA = add(gc, mul(dir, -handR - 1.2));
  const cuffB = add(cuffA, mul(perp(dir), 2.4));
  b.line(cuffA.x, cuffA.y, cuffB.x, cuffB.y, 2.4, INK);
  b.line(cuffA.x, cuffA.y, cuffB.x, cuffB.y, 1.2, dull ? pal.trimDk : pal.trim);
  if (!noHand) drawHand(b, gc, pal, handR);
  return gc;
}

function drawBlade(b: PixBuf, hand: V, ang: number, len: number, pal: NPal): void {
  const dir = v(Math.cos(ang), Math.sin(ang));
  const n = perp(dir);
  const pommel = add(hand, mul(dir, -4.8));
  const guard = add(hand, mul(dir, 3.4));
  const tip = add(guard, mul(dir, len));
  // dark wrapped hilt
  b.line(pommel.x, pommel.y, guard.x, guard.y, 4.2, INK);
  b.line(pommel.x, pommel.y, guard.x, guard.y, 2.2, pal.hilt);
  // grip wrap ticks
  for (const t of [0.3, 0.58]) {
    const q = mix(pommel, guard, t);
    b.line(q.x - n.x * 1.2, q.y - n.y * 1.2, q.x + n.x * 1.2, q.y + n.y * 1.2, 0.9, pal.guard);
  }
  inkDisc(b, pommel, 1.5, pal.guard);
  b.set(pommel.x, pommel.y, pal.trimHi);
  // crossguard (steel / ash-gold) with quillon tips + gem
  const gA = add(guard, mul(n, -4.6)); const gB = add(guard, mul(n, 4.6));
  b.line(gA.x, gA.y, gB.x, gB.y, 4.8, INK);
  b.line(gA.x, gA.y, gB.x, gB.y, 2.5, pal.guard);
  b.line(mix(gA, guard, 0.55).x, mix(gA, guard, 0.55).y, mix(gB, guard, 0.55).x, mix(gB, guard, 0.55).y, 0.9, pal.trimHi);
  // ghostly energy blade: ink shell, tarnished-cyan edge, pale mint body, white-hot core
  b.line(guard.x, guard.y, tip.x, tip.y, 7.2, INK);
  b.line(guard.x, guard.y, tip.x, tip.y, 5.2, pal.bladeEdge);
  const m0 = add(guard, mul(dir, 0.6));
  b.line(m0.x, m0.y, tip.x, tip.y, 3.3, pal.blade);
  const c0 = add(guard, mul(dir, 1.4)); const c1 = add(tip, mul(dir, -1.2));
  b.line(c0.x, c0.y, c1.x, c1.y, 1.4, pal.bladeCore);
  // ghostly motes drifting off the edge
  const wisp = add(add(guard, mul(dir, len * 0.55)), mul(n, -3.6));
  b.set(wisp.x, wisp.y, pal.blade);
  const wisp2 = add(add(guard, mul(dir, len * 0.82)), mul(n, 3.4));
  b.set(wisp2.x, wisp2.y, pal.bladeEdge);
  // crossguard centre gem
  b.set(guard.x, guard.y, pal.trimHi);
}

function drawPose(p: NPose, pal: NPal, rim: boolean): PixBuf {
  const b = new PixBuf(80, 80);
  if (p.fxBefore) p.fxBefore(b, pal);
  const u = norm(sub(p.chest, p.hip));
  const f = { x: -u.y, y: u.x };
  const L = Math.hypot(p.chest.x - p.hip.x, p.chest.y - p.hip.y);
  const k = clamp(L / 21, 0.5, 1.15);
  const fr: NFr = { u, f, k };
  const shF = add(add(p.chest, mul(f, 8.5 * k)), mul(u, -1.6 * k));
  const shB = add(add(p.chest, mul(f, -8.5 * k)), mul(u, -1.6 * k));
  const hipJF = add(add(p.hip, mul(f, 2.8 * k)), mul(u, -2.0 * k));
  const hipJB = add(add(p.hip, mul(f, -2.8 * k)), mul(u, -2.0 * k));

  drawScarf(b, p, fr, pal);
  drawTailBack(b, p, fr, pal);

  let bladeHand: V | null = null;
  if (p.bladeBehind) {
    // sword + sword arm pass behind the body
    bladeHand = drawArm(b, shF, p.handF, f, u, true, pal, p.armPrefF, 2.7, true);
    drawBlade(b, bladeHand, p.bladeAng, p.bladeLen, pal);
    drawHand(b, bladeHand, pal, 2.7);
  }
  // off arm (behind torso)
  drawArm(b, shB, p.handB, f, u, true, pal, p.armPrefB);

  drawLeg(b, hipJB, p.footB, p.bootB, f, true, pal);
  drawLeg(b, hipJF, p.footF, p.bootF, f, false, pal);
  drawTailFront(b, p, fr, pal);
  drawTorso(b, p, fr, pal);
  drawCollarHead(b, p, fr, pal);

  if (!p.bladeBehind) {
    bladeHand = drawArm(b, shF, p.handF, f, u, false, pal, p.armPrefF, 2.7, true);
    drawBlade(b, bladeHand, p.bladeAng, p.bladeLen, pal);
    drawHand(b, bladeHand, pal, 2.7);
  }

  // baked 1 px lighter rim along the upper/back contour, then crisp FX, then the ink outline
  rimPass(b, pal.rimLight, 0.46);
  if (p.fxAfter) p.fxAfter(b, pal);
  b.outline(rim ? pal.flash : INK);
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
const fxLandDust = (b: PixBuf, pal: NPal): void => {
  puff(b, 16, 70.5, 2.6, pal.dust);
  puff(b, 67, 70.5, 2.2, pal.dust);
};
const fxStreakSlash1 = (b: PixBuf, pal: NPal): void => {
  slashArc(b, 54, 45, 18, -0.95, 0.62, 5, false, pal);
  star(b, 67.5, 26.5, 2.2, pal.arcCore, pal.arcInner);
  tick(b, 44, 60, 52, 63.5, pal.arcCore, 1.3);
  auraTick(b, pal, 32, 28.5, 26.5, 23);
  auraTick(b, pal, 30, 58, 24.5, 62);
};
const fxStreakSlash2 = (b: PixBuf, pal: NPal): void => {
  slashArc(b, 53, 43, 18, 0.05, 1.22, 5, false, pal);
  star(b, 41.5, 61, 2.0, pal.arcCore, pal.arcInner);
  tick(b, 58, 63, 66, 65.5, pal.arcOuter, 1.4);
  auraTick(b, pal, 36, 26.5, 31, 21);
};
const fxStreakFinish = (b: PixBuf, pal: NPal): void => {
  slashArc(b, 60, 50, 11, 0.35, 1.05, 3, true, pal);
  star(b, 72.5, 64.5, 1.9, pal.arcCore, pal.arcInner);
  tick(b, 28, 46, 22, 49.5, PAPER, 1.3);
};
const fxNeonChannel = (b: PixBuf, pal: NPal): void => {
  // violet energy gathering: vertical motes + a forming purple X glint
  tick(b, 45, 34, 45, 26, VIO_HI, 1.3);
  tick(b, 60, 36, 60, 28, VIO_HI, 1.3);
  tick(b, 62, 22, 62, 15, VIO, 1.3);
  star(b, 62, 31, 2.0, VIO_HI, VIO);
  star(b, 44.5, 43, 1.6, VIO, VIO_DK);
  // forming violet X glint beside the raised blade
  b.line(57.5, 18.5, 65.5, 26.5, 4.0, INK); b.line(65.5, 18.5, 57.5, 26.5, 4.0, INK);
  b.line(57.5, 18.5, 65.5, 26.5, 2.2, VIO); b.line(65.5, 18.5, 57.5, 26.5, 2.2, VIO);
  b.line(58.5, 19.5, 62.5, 23.5, 1.0, VIO_HI); b.line(64.5, 19.5, 60.5, 23.5, 1.0, VIO_HI);
  star(b, 66.5, 15.5, 1.7, VIO_HI, VIO);
  auraTick(b, pal, 32, 41.5, 26.5, 37);
  auraTick(b, pal, 29.5, 50, 24, 53.5);
};
const fxNeonCross = (b: PixBuf, pal: NPal): void => {
  crossArc(b, 61.5, 48, 0.86);
  star(b, 68.5, 29, 2.2, VIO_HI, VIO);
  star(b, 46.5, 30, 2.0, VIO_HI, VIO);
  star(b, 72.5, 62.5, 1.9, VIO_HI, VIO_DK);
  tick(b, 25, 58, 33, 62, VIO, 1.4);
  auraTick(b, pal, 34, 26, 28.5, 20.5);
  auraTick(b, pal, 22, 48, 16, 51.5);
};
const fxNeonFade = (b: PixBuf, pal: NPal): void => {
  crossArc(b, 61, 47, 0.86, true);
  star(b, 47.5, 31, 1.8, VIO_HI, VIO);
  star(b, 70.5, 58, 1.6, VIO, VIO_DK);
  tick(b, 40, 64, 33, 66.5, VIO_DK, 1.3);
  auraTick(b, pal, 31, 45, 25.5, 41);
};

// Crescent Cast (normal-class slash-wave): wind-up → cast cyan crescent → fading trail → recover
const fxCrescentBuild = (b: PixBuf, pal: NPal): void => {
  // bright edge build along the drawn-back blade + normal-tell amber/paper glints
  star(b, 14.5, 24.5, 2.0, pal.arcCore, pal.arcInner);
  star(b, 27.5, 35, 1.7, pal.arcCore, pal.arcOuter);
  tick(b, 22, 28.5, 17.5, 22.5, AMBER, 1.4);
  tick(b, 39.5, 36.5, 44.5, 33, PAPER, 1.4);
  star(b, 47.5, 38.5, 1.6, PAPER, AMBER);
  auraTick(b, pal, 21, 57, 15.5, 61);
};
const fxCrescentCast = (b: PixBuf, pal: NPal): void => {
  // bright cyan crescent wave leaving the blade
  hotSlash(b, arcPts(58.5, 45, 12.4, -1.16, 0.92, 8), 6.0, pal.arcOuter, pal.arcInner, pal.arcCore, 0.74);
  hotSlash(b, arcPts(57.8, 45, 8.2, -0.72, 0.5, 5), 2.4, pal.arcOuter, pal.arcInner, pal.arcCore, 0.62);
  star(b, 71.2, 31.5, 1.9, pal.arcCore, pal.arcInner);
  star(b, 71, 58, 1.8, pal.arcCore, pal.arcOuter);
  tick(b, 28, 52.5, 21.5, 55.5, pal.arcOuter, 1.4);
  tick(b, 25.5, 44, 19.5, 46.5, pal.arcInner, 1.3);
  star(b, 25.5, 62.5, 1.6, PAPER, AMBER);
  auraTick(b, pal, 31, 35, 25.5, 29.5);
  auraTick(b, pal, 20, 65, 14.5, 68.5);
};
const fxCrescentFade = (b: PixBuf, pal: NPal): void => {
  // fading crescent trail ahead
  fadeSlash(b, arcPts(63.5, 39.5, 9.5, -1.05, -0.2, 4), 3.6, pal.arcOuter, pal.arcInner);
  fadeSlash(b, arcPts(63.5, 39.5, 9.5, 0.25, 0.85, 4), 3.2, pal.arcOuter, pal.arcInner);
  star(b, 72.3, 28.5, 1.8, pal.arcCore, pal.arcInner);
  star(b, 72.8, 48.5, 1.7, pal.arcCore, pal.arcOuter);
  tick(b, 60, 68.5, 67.5, 70.5, pal.arcOuter, 1.3);
  tick(b, 62.5, 73, 69.5, 73.6, pal.arcInner, 1.2);
  puff(b, 27.5, 71.6, 1.9, pal.dust);
  b.set(54.5, 33.5, pal.arcCore); b.set(58.5, 26, pal.arcInner);
};
const fxCrescentRecover = (b: PixBuf, pal: NPal): void => {
  tick(b, 61, 48, 66.5, 51, pal.arcOuter, 1.2);
  star(b, 71, 41.5, 1.6, pal.arcCore, pal.arcInner);
  star(b, 55.5, 41.5, 1.5, PAPER, AMBER);
  b.set(68.5, 56, pal.arcInner); b.set(38, 43.5, PAPER);
  auraTick(b, pal, 37, 52, 31.5, 56.5);
};

// Spark Flurry (Warden of Sparks signature, RED): coil → lunge slash → crossing diagonal → rising burst → brake
const fxFlurryCoil = (b: PixBuf, pal: NPal): void => {
  // ember-red charge kindling at the drawn-back blade tip
  star(b, 12, 58.5, 1.9, RED_HI, HOT);
  star(b, 25.5, 36.5, 1.7, RED_HI, HOT);
  star(b, 10.5, 51, 1.6, HOT, RED);
  tick(b, 49.5, 44, 54, 40.5, PAPER, 1.4);
  tick(b, 14, 62, 8.2, 64.5, HOT, 1.5);
  star(b, 52.5, 37.5, 1.5, PAPER, AMBER);
  auraTick(b, pal, 19, 34, 13.5, 28.5);
  auraTick(b, pal, 47.5, 54.5, 53, 58.5);
};
const fxFlurrySlash1 = (b: PixBuf, pal: NPal): void => {
  // first cut: wide horizontal ember-red crescent bursting ahead of the low lunge
  hotSlash(b, arcPts(51.5, 46.5, 18.5, -0.9, 0.45, 7), 5.8, RED, HOT, RED_HI, 0.7);
  fadeSlash(b, arcPts(51.5, 46.5, 14.2, -0.55, 0.2, 4), 2.6, RED, HOT);
  // lunge speed lines + kicked dust behind
  tick(b, 34, 67.5, 25.5, 69.5, RED_HI, 1.6);
  tick(b, 36, 62.5, 28.5, 64, HOT, 1.5);
  tick(b, 31, 55.5, 24.5, 56.5, RED, 1.4);
  puff(b, 18, 71.2, 2.2, pal.dust);
  puff(b, 23.5, 73.2, 1.6, pal.dust);
  // hot sparks
  star(b, 64.5, 31.5, 2.0, RED_HI, HOT);
  star(b, 69.5, 56, 1.8, HOT, RED);
  star(b, 57.5, 26.5, 1.6, RED_HI, RED);
  star(b, 36, 58, 1.7, RED_HI, HOT);
  auraTick(b, pal, 39, 27, 33.5, 21.5);
  auraTick(b, pal, 56, 34.5, 61.5, 30);
};
const fxFlurrySlash2 = (b: PixBuf, pal: NPal): void => {
  // second cut: rising diagonal "/" crossing the dimming "\\" remnant of the first arc
  hotSlash(b, [v(36.5, 63), v(46.5, 56), v(55.5, 46), v(63, 35.5), v(69.5, 26.5)], 5.6, RED, HOT, RED_HI, 0.66);
  fadeSlash(b, [v(50, 24), v(55.5, 32), v(60.5, 40.5), v(66, 50), v(70.5, 58.5)], 3.2, RED, HOT);
  star(b, 70.2, 25.5, 2.0, RED_HI, HOT);
  star(b, 36, 63.5, 1.8, HOT, RED);
  star(b, 67.5, 43, 1.8, RED_HI, RED);
  star(b, 54.5, 50.5, 1.6, HOT, RED_HI);
  tick(b, 30, 68.5, 22.5, 70.5, RED, 1.5);
  puff(b, 21, 71.4, 1.9, pal.dust);
  auraTick(b, pal, 31, 39, 25.5, 33.5);
  auraTick(b, pal, 57, 66, 62.5, 70);
};
const fxFlurrySlash3 = (b: PixBuf, pal: NPal): void => {
  // third cut: rising crescent + burst of hot orange-red sparks, coat-tails flared behind
  hotSlash(b, arcPts(46, 44, 23, -0.16 * Math.PI, 0.36 * Math.PI, 7), 5.8, RED, HOT, RED_HI, 0.7);
  fadeSlash(b, arcPts(46, 44, 18.6, -0.02 * Math.PI, 0.24 * Math.PI, 4), 2.6, HOT, RED_HI);
  star(b, 70.5, 27.5, 2.2, RED_HI, HOT);
  star(b, 72.2, 38, 1.8, HOT, RED);
  star(b, 66, 57.5, 1.8, RED_HI, RED);
  star(b, 51.5, 69, 2.0, RED_HI, HOT);
  star(b, 36.5, 49, 1.8, HOT, RED);
  star(b, 60.5, 21.5, 1.7, RED_HI, HOT);
  tick(b, 58.5, 31, 63.5, 23.5, RED, 1.5);
  tick(b, 70.5, 47, 73.8, 52.5, HOT, 1.5);
  tick(b, 44, 68.5, 37, 71, RED, 1.5);
  puff(b, 28, 72, 1.8, pal.dust);
  auraTick(b, pal, 22, 44, 16.5, 48.5);
  auraTick(b, pal, 30, 35.5, 24.5, 30);
  auraTick(b, pal, 61, 65.5, 65.5, 69.5);
};
const fxFlurryBrake = (b: PixBuf, pal: NPal): void => {
  // skidding stop: heels carve dust, embers drift off
  puff(b, 60.5, 72.2, 2.2, pal.dust);
  puff(b, 66, 73.2, 1.7, pal.dust);
  tick(b, 56.5, 68, 64, 69.6, PAPER, 1.4);
  tick(b, 40.5, 42.5, 34.5, 38.5, RED_HI, 1.4);
  star(b, 72, 57, 1.7, RED_HI, HOT);
  star(b, 67.5, 36.5, 1.6, HOT, RED);
  star(b, 36.5, 41, 1.5, PAPER, AMBER);
  star(b, 57.5, 47.5, 1.5, RED, HOT);
  auraTick(b, pal, 25, 51, 19.5, 55.5);
  auraTick(b, pal, 46, 32.5, 41, 27);
};

const fxHurtSparks = (b: PixBuf, pal: NPal): void => {
  star(b, 51.5, 29.5, 2.8, pal.visorHi, pal.visor);
  tick(b, 56, 36, 61, 33.5, PAPER, 1.3);
  star(b, 63.5, 38.5, 1.6, AMBER, PAPER);
};
const fxDeathSnap = (b: PixBuf, pal: NPal): void => {
  star(b, 49, 24, 3.2, pal.visorHi, pal.visor);
  tick(b, 33, 13, 27.5, 9, pal.visorHi, 1.4);
  star(b, 56.5, 33, 1.7, PAPER, AMBER);
};
const fxDeathBounce = (b: PixBuf, pal: NPal): void => {
  puff(b, 25, 70.5, 2.6, pal.dust);
  puff(b, 63, 70, 2.2, pal.dust);
};
const fxBroken0 = (b: PixBuf, pal: NPal): void => {
  star(b, 53.5, 25.5, 1.9, pal.visorHi, pal.visor);
  star(b, 61, 23.5, 1.5, PAPER, AMBER);
  b.set(65, 27, PAPER); b.set(64, 28, AMBER); b.set(57.5, 21.5, pal.visorHi);
};
const fxBroken1 = (b: PixBuf, pal: NPal): void => {
  star(b, 58.5, 26.5, 1.8, pal.visor, pal.visorDim);
  star(b, 65, 29, 1.5, PAPER, AMBER);
  tick(b, 49.5, 23.5, 54.5, 21.5, AMBER, 1.3);
  b.set(52.5, 28, PAPER);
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
      fxBefore: fxLandDust,
    }),
  ],
  hurt: [
    mk({
      hip: v(38, 57), chest: v(35, 36), head: v(33.5, 24), footF: v(50, 73.5), footB: v(27, 75),
      handF: v(57, 42), handB: v(22, 44), bladeAng: -1.42, bladeLen: 28,
      scarfMid: v(20, 28), scarfTip: v(7, 25), tailBack: v(22, 67.5), tailFront: v(48, 66), visor: 2,
      fxAfter: fxHurtSparks,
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
      fxAfter: fxDeathSnap,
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
      fxBefore: fxDeathBounce,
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
      fxAfter: (b, pal) => { star(b, 19, 12.5, 2.0, PAPER, AMBER); star(b, 27.5, 21.5, 1.6, PAPER, AMBER); },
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
  crescent: [
    // 0 wind-up: blade drawn back high behind the shoulder, edge building
    mk({
      hip: v(38.5, 58.5), chest: v(37.5, 37.5), head: v(42, 25.4), footF: v(51, 75), footB: v(25, 75),
      handF: v(40, 44.5), handB: v(34, 46), bladeAng: -2.55, bladeLen: 28, bladeBehind: true,
      scarfMid: v(23, 38), scarfTip: v(9, 42), tailBack: v(18, 68), tailFront: v(48.5, 67.5), visor: 2,
      armPrefF: v(-0.6, 0.8), armPrefB: v(-0.5, 0.8),
      fxAfter: fxCrescentBuild,
    }),
    // 1 cast: sweeps the blade forward, sending a bright cyan crescent wave ahead
    mk({
      hip: v(40.5, 57.5), chest: v(44, 36.5), head: v(48.5, 24.6), footF: v(56, 75), footB: v(27, 75),
      handF: v(47.5, 44.5), handB: v(30.5, 48.5), bladeAng: -0.62, bladeLen: 23, bladeBehind: false,
      scarfMid: v(22.5, 32), scarfTip: v(8, 30), tailBack: v(14, 66), tailFront: v(51, 65.5), visor: 2,
      fxAfter: fxCrescentCast,
    }),
    // 2 follow-through: blade carried down past the cast, fading crescent trail ahead
    mk({
      hip: v(40.5, 58), chest: v(44, 37.8), head: v(48.5, 26.2), footF: v(56.5, 75), footB: v(25, 75),
      handF: v(44.5, 49.5), handB: v(24.5, 45.5), bladeAng: 0.62, bladeLen: 22, bladeBehind: false,
      scarfMid: v(21, 36.5), scarfTip: v(7.5, 34.5), tailBack: v(13, 66.5), tailFront: v(51.5, 65.5), visor: 1,
      fxAfter: fxCrescentFade,
    }),
    // 3 recover: rises back toward the guard, motes dying out
    mk({
      hip: v(40.5, 57), chest: v(42, 36), head: v(46.5, 23.8), footF: v(51, 75), footB: v(31, 75),
      handF: v(44.5, 48.5), handB: v(34.5, 50.5), bladeAng: 0.72, bladeLen: 28, bladeBehind: false,
      scarfMid: v(23, 34), scarfTip: v(9.5, 40), tailBack: v(16.5, 67.5), tailFront: v(50, 66.5), visor: 1,
      fxAfter: fxCrescentRecover,
    }),
  ],
  neonCross: [
    // 0 sinking, blade starting to sweep back low
    mk({
      hip: v(39, 58), chest: v(38, 37), head: v(42, 25.2), footF: v(51, 75), footB: v(26, 75),
      handF: v(42, 46), handB: v(36, 44), bladeAng: 2.5, bladeLen: 28, bladeBehind: true,
      scarfMid: v(23, 39), scarfTip: v(9, 43), tailBack: v(18, 68), tailFront: v(49, 67), visor: 2,
      fxAfter: (b, pal) => { star(b, 12.5, 61, 1.7, VIO_HI, VIO); tick(b, 62, 24, 62, 18.5, VIO, 1.3); auraTick(b, pal, 23, 36, 17.5, 31); },
    }),
    // 1 fully drawn back low (deep coil)
    mk({
      hip: v(38, 61), chest: v(37, 40), head: v(41.5, 28.6), footF: v(52, 75), footB: v(24, 75),
      handF: v(39, 52), handB: v(40, 48), bladeAng: 2.78, bladeLen: 29, bladeBehind: true,
      scarfMid: v(22, 44), scarfTip: v(8, 46), tailBack: v(15, 69), tailFront: v(49, 67.5), visor: 2,
      fxAfter: (b, pal) => {
        star(b, 11.5, 60, 2.0, VIO_HI, VIO); tick(b, 16, 68, 22, 69.5, VIO, 1.3);
        star(b, 47.5, 34.5, 1.7, VIO, VIO_DK); b.set(52, 40.5, VIO_HI);
        auraTick(b, pal, 24, 38, 18.5, 33);
      },
    }),
    // 2 channel / raise: blade lifted upright, violet energy gathering
    mk({
      hip: v(41, 57), chest: v(42, 36), head: v(46.5, 24.2), footF: v(52, 75), footB: v(29, 75),
      handF: v(50, 42), handB: v(45, 46), bladeAng: -1.42, bladeLen: 30,
      scarfMid: v(22, 34), scarfTip: v(8, 36), tailBack: v(17, 68), tailFront: v(50, 66.5), visor: 2,
      fxAfter: fxNeonChannel,
    }),
    // 3 cross-slash: lunging thrust through a big violet crossed-X slash
    mk({
      hip: v(41, 58), chest: v(45, 37), head: v(49.5, 25.4), footF: v(58, 75), footB: v(27, 75),
      handF: v(41, 42.5), handB: v(36, 47), bladeAng: -0.16, bladeLen: 28,
      scarfMid: v(22, 30), scarfTip: v(8, 27), tailBack: v(12, 65), tailFront: v(52, 64), visor: 2,
      armPrefF: v(-0.3, 1), fxAfter: fxNeonCross,
    }),
    // 4 follow-through: deep lunge, blade swept low, violet X dissipating
    mk({
      hip: v(42, 59), chest: v(45, 39), head: v(49.5, 27.4), footF: v(58, 75), footB: v(25, 75),
      handF: v(44, 47), handB: v(22, 44), bladeAng: 0.55, bladeLen: 29,
      scarfMid: v(21, 34), scarfTip: v(7, 32), tailBack: v(13, 66), tailFront: v(51, 65), visor: 1,
      fxAfter: fxNeonFade,
    }),
  ],
  sparkFlurry: [
    // 0 crouched coil: sinks low, blade drawn back low behind, embers kindling
    mk({
      hip: v(38.5, 61.5), chest: v(37.5, 41), head: v(42, 29), footF: v(52, 75), footB: v(24, 75),
      handF: v(40, 51), handB: v(35, 48.5), bladeAng: 2.62, bladeLen: 27, bladeBehind: true,
      scarfMid: v(23, 44), scarfTip: v(9, 47), tailBack: v(16, 69), tailFront: v(48, 68), visor: 2,
      armPrefF: v(-0.6, 0.8), armPrefB: v(-0.5, 0.8),
      fxAfter: fxFlurryCoil,
    }),
    // 1 explosive low lunge forward with the first ember-red slash streak
    mk({
      hip: v(42.5, 60.5), chest: v(46.5, 40.5), head: v(51, 28.8), footF: v(61.5, 75), footB: v(22, 74),
      bootF: v(1, 0), bootB: v(1, 0.05),
      handF: v(41.5, 45.5), handB: v(30, 41), bladeAng: -0.16, bladeLen: 26,
      scarfMid: v(22.5, 32), scarfTip: v(8, 28.5), tailBack: v(11, 63.5), tailFront: v(53, 63.5), visor: 2,
      armPrefF: v(-0.4, 1),
      fxAfter: fxFlurrySlash1,
    }),
    // 2 second diagonal slash crossing the first arc
    mk({
      hip: v(41.5, 59), chest: v(44.5, 38.5), head: v(49, 26.9), footF: v(58, 75), footB: v(24, 74.5),
      handF: v(42.5, 46), handB: v(27, 44), bladeAng: -0.92, bladeLen: 25, bladeBehind: false,
      scarfMid: v(21.5, 36), scarfTip: v(7.5, 33), tailBack: v(12.5, 65), tailFront: v(52.5, 64.5), visor: 2,
      fxAfter: fxFlurrySlash2,
    }),
    // 3 third rising slash: sparks burst, coat-tails and scarf flare
    mk({
      hip: v(42, 58.5), chest: v(46, 38.5), head: v(50.5, 26.8), footF: v(59, 75), footB: v(24, 74.5),
      handF: v(52.5, 43.5), handB: v(29.5, 40.5), bladeAng: -1.12, bladeLen: 24, bladeBehind: false,
      scarfMid: v(21, 28), scarfTip: v(7.5, 21), tailBack: v(8.5, 61), tailFront: v(54.5, 61), visor: 2,
      armPrefF: v(-0.4, 1),
      fxAfter: fxFlurrySlash3,
    }),
    // 4 braking recover: skids to a stop, blade low, dust and embers settling
    mk({
      hip: v(41, 58), chest: v(40, 37.5), head: v(44.5, 25.6), footF: v(55, 75), footB: v(25, 75),
      handF: v(45.5, 48.5), handB: v(26, 46), bladeAng: 0.58, bladeLen: 25, bladeBehind: false,
      scarfMid: v(22.5, 35), scarfTip: v(8.5, 38), tailBack: v(14, 66.5), tailFront: v(50, 66), visor: 1,
      fxAfter: fxFlurryBrake,
    }),
  ],
  broken: [
    // 0 dazed kneel, both hands on the planted blade, coat/scarf drooping
    mk({
      hip: v(41, 62), chest: v(43, 44), head: v(48, 35), footF: v(55, 75), footB: v(23, 72),
      bootB: v(0.92, 0.38), handF: v(52, 48), handB: v(55.5, 47.5), bladeAng: 1.12, bladeLen: 23.4,
      scarfMid: v(35, 50), scarfTip: v(34, 63), tailBack: v(16, 70), tailFront: v(50, 68), visor: 0,
      armPrefF: v(-1, 0.3), armPrefB: v(0.3, 1),
      fxAfter: fxBroken0,
    }),
    // 1 flicker: slight sway, visor stutters
    mk({
      hip: v(41, 62.5), chest: v(44, 45.5), head: v(49, 36.5), footF: v(55, 75), footB: v(23, 72),
      bootB: v(0.92, 0.38), handF: v(52.4, 48.4), handB: v(56, 48.2), bladeAng: 1.13, bladeLen: 23.4,
      scarfMid: v(36.5, 51), scarfTip: v(35.5, 64.5), tailBack: v(15, 70.5), tailFront: v(50.5, 68.5), visor: 1,
      armPrefF: v(-1, 0.3), armPrefB: v(0.3, 1),
      fxAfter: fxBroken1,
    }),
  ],
};

const ANIMS: PixelAnim[] = [
  'idle', 'walk', 'run', 'jump', 'fall', 'land', 'hurt', 'launched', 'down', 'getup',
  'death', 'streak', 'crescent', 'neonCross', 'sparkFlurry', 'broken',
];

export const neonRusherArt: CharacterArtModule = {
  variants: ['neon_rusher', 'warden_sparks'] as SpriteVariant[],
  anims: ANIMS,
  heights: { neon_rusher: 112, warden_sparks: 114 },
  draw(variant, anim, frame, rim) {
    const list = POSES[anim] ?? POSES.idle!;
    const p = list[clamp(Math.round(frame), 0, list.length - 1)]!;
    const pal = PALS[variant] ?? NEON;
    return drawPose(p, pal, rim);
  },
};
