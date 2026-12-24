/**
 * Gilded / Warden of Iron — "cathedral-plate executioner" (elite).
 *
 * Dark-fantasy rework: a top-heavy, no-neck armoured brute. A tiny crested great-helm (glowing rose
 * ember visor, rivets) is wedged between massive asymmetric layered pauldrons, over a broad barrel
 * cuirass with belly lames, an oxblood sash and tattered tabard, oversized piston gauntlets
 * (2–3× the helm), short thick greaves/boots and a heavy ragged deep-violet cape with a tattered
 * gold-trimmed hem. Muted gothic body colours (aged brass, dark steel, deep violet, oxblood) with a
 * warm-dark 1 px ink outline and a baked 1 px lighter rim on the upper/back contour so the silhouette
 * separates cleanly from near-black stages. Class tells stay vivid: RED for Fault Line, YELLOW gold +
 * ember for Iron Toll (wardenToll), amber/paper for normal tells (swing / stomp).
 *
 * Variants (same rig + poses):
 *  - `gilded`: tarnished aged brass + dark steel + deep violet cape + rose ember visor + oxblood cloth.
 *  - `warden_iron`: scorched ashen-crimson iron, blood-red ember glow seams, crown-spiked great-helm
 *    with ash-gold crest, charcoal-crimson cape, ember cracks/aura ticks on specials.
 *
 * Every frame is rasterised by hand-tuned anchors + IK through PixBuf (hard pixels, flat colours).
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
const dist = (a: V, b: V): number => Math.hypot(a.x - b.x, a.y - b.y);

// ── shared palette bits (warm ink, class tells, neutral accents) ─────────────
const INK: RGB = [22, 13, 16]; // warm-dark ink outline
const RED: RGB = [255, 86, 62]; const RED_HI: RGB = [255, 206, 176]; const RED_DK: RGB = [168, 44, 44];
const YEL: RGB = [255, 204, 84]; const YEL_HI: RGB = [255, 242, 182]; const YEL_DK: RGB = [198, 134, 50];
const EMBER: RGB = [255, 134, 58]; const EMBER_HI: RGB = [255, 214, 150]; const EMBER_DK: RGB = [172, 72, 40];
const PAPER: RGB = [242, 228, 198]; const AMBER: RGB = [232, 168, 86]; const AMBER_DK: RGB = [150, 104, 62];
const FALL: V = { x: 0, y: 1 };

// ── per-variant palettes ─────────────────────────────────────────────────────
interface GPal {
  armor: RGB; armorHi: RGB; armorDk: RGB;   // dark steel / scorched iron plates
  trim: RGB; trimHi: RGB; trimDk: RGB;      // tarnished brass (gilded) / ash-gold (warden_iron)
  cape: RGB; capeHi: RGB; capeDk: RGB;      // deep violet / charcoal-crimson cape
  cloth: RGB; clothHi: RGB; clothDk: RGB;   // oxblood sash + tabard / blood-red accents
  visor: RGB; visorHi: RGB; visorDim: RGB;  // rose ember / crimson visor slit
  glow: RGB; glowHi: RGB; glowDk: RGB;      // ember seam/crack glow (champion)
  rimLight: RGB; flash: RGB;
  dust: RGB; dustDk: RGB;
  champion: boolean;
}

const GILDED: GPal = {
  armor: [80, 84, 104], armorHi: [126, 132, 156], armorDk: [42, 44, 62],
  trim: [172, 126, 62], trimHi: [220, 180, 102], trimDk: [98, 68, 36],
  cape: [58, 40, 88], capeHi: [90, 64, 126], capeDk: [28, 18, 46],
  cloth: [116, 36, 42], clothHi: [160, 60, 56], clothDk: [62, 20, 28],
  visor: [240, 98, 112], visorHi: [255, 198, 200], visorDim: [118, 48, 66],
  glow: [255, 122, 62], glowHi: [255, 204, 130], glowDk: [150, 54, 40],
  rimLight: [236, 210, 170], flash: [238, 230, 208],
  dust: [152, 142, 140], dustDk: [92, 84, 90],
  champion: false,
};

const WARDEN_IRON: GPal = {
  armor: [68, 58, 63], armorHi: [122, 100, 96], armorDk: [33, 27, 32],
  trim: [160, 130, 92], trimHi: [230, 202, 144], trimDk: [86, 66, 46],
  cape: [76, 32, 38], capeHi: [112, 48, 50], capeDk: [36, 16, 22],
  cloth: [158, 38, 36], clothHi: [212, 72, 52], clothDk: [86, 20, 24],
  visor: [255, 78, 58], visorHi: [255, 190, 140], visorDim: [128, 38, 42],
  glow: [255, 112, 52], glowHi: [255, 198, 108], glowDk: [152, 48, 36],
  rimLight: [246, 168, 124], flash: [255, 236, 214],
  dust: [130, 122, 120], dustDk: [80, 72, 76],
  champion: true,
};

const PALS: Record<string, GPal> = { gilded: GILDED, warden_iron: WARDEN_IRON };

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

function arcPts(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, steps: number): V[] {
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

/**
 * Baked 1 px lighter rim light along the upper/back contour (pixels whose neighbour above or to the
 * left is transparent). Existing ink lines are skipped so the ink silhouette stays intact.
 */
function rimPass(b: PixBuf, rim: RGB, strength = 0.5): void {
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
      const k = clamp(strength * (1.18 - lum / 255), 0.12, 0.6);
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

function speedTick(b: PixBuf, x0: number, y0: number, x1: number, y1: number, col: RGB, w = 1.6): void {
  b.line(x0, y0, x1, y1, w + 2.2, INK);
  b.line(x0, y0, x1, y1, w, col);
}

/** Ground crack: ink shell, outer colour, optional bright core. */
function crack(b: PixBuf, pts: V[], col: RGB, core?: RGB): void {
  stroke(b, pts, 2.9, INK);
  stroke(b, pts, 1.7, col);
  if (core) stroke(b, pts, 0.8, core);
}

/** Champion-only ember aura tick (glow seam flick). */
function auraTick(b: PixBuf, pal: GPal, x0: number, y0: number, x1: number, y1: number): void {
  if (!pal.champion) return;
  b.line(x0, y0, x1, y1, 3.6, INK);
  b.line(x0, y0, x1, y1, 2.0, pal.glow);
  b.line(x0, y0, x1, y1, 0.9, pal.glowHi);
}

/** Halo ring drawn behind a raised gauntlet (drawn in fxBefore so the disc erase is safe). */
function glowRing(b: PixBuf, c: V, rIn: number, rOut: number, outer: RGB, core: RGB): void {
  b.disc(c.x, c.y, rOut, INK);
  b.disc(c.x, c.y, rOut - 0.9, outer);
  b.disc(c.x, c.y, rOut - 2.0, core);
  b.disc(c.x, c.y, rIn, null);
}

const TOLL_CX = 40; const TOLL_CY = 68.7; const TOLL_RX = 33.6; const TOLL_RY = 5.5;
/** Concentric shockwave ring bands (ink → ember → yellow → hot core). */
function ringLayers(b: PixBuf, rx: number, ry: number, a0: number, a1: number, steps: number): void {
  stroke(b, arcPts(TOLL_CX, TOLL_CY, rx - 1.0, ry - 0.7, a0, a1, steps), 4.8, INK);
  stroke(b, arcPts(TOLL_CX, TOLL_CY, rx - 0.35, ry - 0.3, a0, a1, steps), 1.5, EMBER);
  stroke(b, arcPts(TOLL_CX, TOLL_CY, rx - 1.35, ry - 0.95, a0, a1, steps), 1.3, YEL);
  stroke(b, arcPts(TOLL_CX, TOLL_CY, rx - 2.3, ry - 1.6, a0, a1, steps), 1.25, YEL_HI);
}
/** Fading two-tone ring stub for the recover frame. */
function fadeArc(b: PixBuf, rx: number, ry: number, a0: number, a1: number, steps: number, col: RGB, core: RGB): void {
  stroke(b, arcPts(TOLL_CX, TOLL_CY, rx - 1.0, ry - 0.7, a0, a1, steps), 4.4, INK);
  stroke(b, arcPts(TOLL_CX, TOLL_CY, rx - 0.6, ry - 0.45, a0, a1, steps), 2.0, col);
  stroke(b, arcPts(TOLL_CX, TOLL_CY, rx - 1.6, ry - 1.2, a0, a1, steps), 1.1, core);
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
  /** Ember seam charge: 0 dormant, 1 glowing, 2 blazing (specials). */
  charge?: number;
  /** Draw both arms in front of torso/helm/pauldrons (double-fist raises and slams). */
  armsOnTop?: boolean;
  /** Lying flat on the back: the underside pauldron is hidden against the floor. */
  flat?: boolean;
  armPrefF?: V; armPrefB?: V;
  fxBefore?: (b: PixBuf, pal: GPal) => void;
  fxAfter?: (b: PixBuf, pal: GPal) => void;
}

function drawCape(b: PixBuf, p: GPose, f: V, u: V, pal: GPal): void {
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
  // ragged, tattered hem points
  const h1 = cap(add(mix(tip, nearBase, 0.16), mul(FALL, -4.0)));
  const h2 = cap(add(mix(tip, nearBase, 0.29), mul(FALL, 2.6)));
  const h3 = cap(add(mix(tip, nearBase, 0.44), mul(FALL, -3.6)));
  const h4 = cap(add(mix(tip, nearBase, 0.58), mul(FALL, 2.8)));
  const h5 = cap(add(mix(tip, nearBase, 0.73), mul(FALL, -3.4)));
  const h6 = cap(add(mix(tip, nearBase, 0.86), mul(FALL, 2.2)));
  const poly = [At, outerMid, tip, h1, h2, h3, h4, h5, h6, nearBase, Ab];
  inkPoly(b, poly, pal.cape, 2.8);
  // inner shadow panel hugging the body
  const s1 = mix(At, outerMid, 0.5);
  const s2 = mix(outerMid, h4, 0.42);
  const s3 = mix(Ab, nearBase, 0.15);
  b.poly([[At.x, At.y], [s1.x, s1.y], [s2.x, s2.y], [s3.x, s3.y], [Ab.x, Ab.y]], pal.capeDk);
  // oxblood lining peeking through the tattered hem
  stroke(b, [mix(Ab, nearBase, 0.45), nearBase, mix(nearBase, h6, 0.7)], 1.5, pal.clothDk);
  stroke(b, [mix(nearBase, h6, 0.2), h6], 0.9, pal.cloth);
  // tarnished gold trim along the ragged outer edge and scalloped hem
  const trim: V[] = [mix(At, outerMid, 0.25), outerMid, tip, h1, h2, h3, h4, h5, h6, nearBase];
  stroke(b, trim, 1.9, pal.trimDk);
  stroke(b, [mix(At, outerMid, 0.45), outerMid, mix(outerMid, tip, 0.72)], 1.15, pal.trim);
  stroke(b, [mix(outerMid, tip, 0.55), tip, mix(tip, h1, 0.7)], 1.0, pal.trimHi);
  stroke(b, [h2, mix(h2, h3, 0.5)], 1.0, pal.trimDk);
  // torn slits + folds
  const f0 = mix(At, h4, 0.35);
  b.line(f0.x, f0.y, h4.x, h4.y, 1.4, pal.capeDk);
  const f1 = mix(Ab, h5, 0.25);
  b.line(f1.x, f1.y, h5.x, h5.y, 1.4, pal.capeDk);
  const f2 = mix(f0, outerMid, 0.5);
  b.line(f2.x, f2.y, mix(h1, h2, 0.5).x, mix(h1, h2, 0.5).y, 1.2, pal.capeHi);
  const f3 = mix(mix(At, outerMid, 0.6), mix(tip, h2, 0.6), 0.55);
  b.line(f3.x, f3.y, mix(tip, h3, 0.5).x, mix(tip, h3, 0.5).y, 1.1, pal.capeHi);
  // small torn hole near the hem
  const hole = mix(mix(h3, h5, 0.5), outerMid, 0.42);
  b.rect(hole.x, hole.y, 2, 1, pal.capeDk);
}

function drawBoot(b: PixBuf, foot: V, dir: V, dull: boolean, pal: GPal): void {
  const bf = norm(dir);
  const bu = { x: bf.y, y: -bf.x };
  const P = (a: number, h: number): V => ({ x: foot.x + bf.x * a + bu.x * h, y: foot.y + bf.y * a + bu.y * h });
  const pts = [P(-6.4, 0), P(-7.2, 4.4), P(-4.4, 7.8), P(2.4, 7.8), P(6.4, 6.4), P(8.8, 3.4), P(8.8, 0)];
  inkPoly(b, pts, dull ? pal.armorDk : pal.armor, 2.6);
  // dark sole
  const s0 = P(-5.4, 1.4); const s1 = P(7.6, 1.4);
  b.line(s0.x, s0.y, s1.x, s1.y, 1.9, INK);
  // brass toe cap + top rim
  const cap = [P(3.6, 7.0), P(6.2, 5.8), P(8.3, 3.3), P(8.3, 2.2), P(3.8, 2.2)];
  b.poly(cap.map((q) => [q.x, q.y] as [number, number]), dull ? pal.trimDk : pal.trim);
  if (!dull) {
    const c0 = P(4.6, 6.2); const c1 = P(7.6, 3.2);
    b.line(c0.x, c0.y, c1.x, c1.y, 1.0, pal.trimHi);
  }
  const r0 = P(-3.4, 7.0); const r1 = P(2.0, 7.0);
  b.line(r0.x, r0.y, r1.x, r1.y, 1.3, dull ? pal.trimDk : pal.trim);
  // steel ankle plate above the brass cap
  const g0 = P(-4.6, 4.6); const g1 = P(0.6, 4.6);
  b.line(g0.x, g0.y, g1.x, g1.y, 1.1, dull ? pal.armorDk : pal.armorHi);
  // brass ankle guard disc
  const an = P(-0.6, 7.4);
  inkDisc(b, an, 3.0, dull ? pal.trimDk : pal.trim);
  if (!dull) {
    const ah = P(-1.3, 7.6);
    b.disc(ah.x, ah.y, 1.2, pal.trimHi);
  }
}

function drawLeg(b: PixBuf, hipJ: V, foot: V, bootDir: V, f: V, dull: boolean, pal: GPal): void {
  const bf = norm(bootDir);
  const bu = { x: bf.y, y: -bf.x };
  const ankle = add(foot, mul(bu, 5.2));
  const ik = ikLeg(hipJ, ankle, 11, 12, f);
  const knee = ik.joint; const end = ik.end;
  inkLimb(b, hipJ, knee, 9.6, dull ? pal.armorDk : pal.armor);
  inkLimb(b, knee, end, 9.0, dull ? pal.armorDk : pal.armor);
  // plated greave facets on the near leg
  if (!dull) {
    const hA = mix(hipJ, knee, 0.3); const hB = mix(hipJ, knee, 0.82);
    b.line(hA.x - f.x * 2.2, hA.y - f.y * 2.2, hB.x - f.x * 2.2, hB.y - f.y * 2.2, 1.6, pal.armorHi);
    const sA = mix(knee, end, 0.25); const sB = mix(knee, end, 0.6);
    b.line(sA.x - f.x * 1.8, sA.y - f.y * 1.8, sB.x - f.x * 1.8, sB.y - f.y * 1.8, 1.4, pal.armorHi);
    // dark seam between cuisse and greave
    const kA0 = add(mix(hipJ, knee, 0.55), mul(f, 1.0)); const kA1 = add(mix(hipJ, knee, 0.55), mul(f, -4.2));
    b.line(kA0.x, kA0.y, kA1.x, kA1.y, 1.2, pal.armorDk);
  }
  // tarnished brass knee couter
  inkDisc(b, knee, 3.5, dull ? pal.trimDk : pal.trim);
  if (!dull) {
    const k0 = v(knee.x - 1.9, knee.y - 1.1); const k1 = v(knee.x + 0.7, knee.y - 1.9);
    b.line(k0.x, k0.y, k1.x, k1.y, 1.3, pal.trimHi);
  }
  drawBoot(b, foot, bootDir, dull, pal);
}

function drawTorso(b: PixBuf, p: GPose, f: V, u: V, k: number, kw: number, pal: GPal): void {
  const T = (a: number, h: number): V => ({
    x: p.hip.x + f.x * a * kw + u.x * h * k, y: p.hip.y + f.y * a * kw + u.y * h * k,
  });
  const P2 = (a: number, h: number): [number, number] => [T(a, h).x, T(a, h).y];
  // pelvis / under-suit block peeking below the cuirass
  inkPoly(b, [T(-11, -4.5), T(-12.5, 3), T(-8, 6), T(9, 6), T(12.8, 3), T(11.2, -4.5)], pal.armorDk, 2.4);
  // tattered oxblood tabard with tarnished-gold tatters
  const tab = [T(-3.6, 2.4), T(8.8, 2.4), T(9.4, -5.4), T(7.0, -11.6), T(4.8, -8.0), T(2.2, -12.6), T(-0.2, -8.4), T(-3.2, -10.2), T(-4.6, -4.0)];
  inkPoly(b, tab, pal.cloth, 2.4);
  b.poly([P2(-3.2, 1.6), P2(0.4, 1.6), P2(-1.2, -8.8), P2(-3.4, -9.2), P2(-4.2, -4.0)], pal.clothDk);
  b.line(T(5.4, -4.2).x, T(5.4, -4.2).y, T(4.9, -10.6).x, T(4.9, -10.6).y, 1.3, pal.clothHi);
  b.line(T(2.2, -3.6).x, T(2.2, -3.6).y, T(2.2, -10.4).x, T(2.2, -10.4).y, 1.1, pal.clothDk);
  stroke(b, [T(-3.2, -10.2), T(-2.2, -8.8)], 1.1, pal.trimDk);
  stroke(b, [T(2.2, -12.6), T(1.4, -10.6)], 1.1, pal.trimDk);
  stroke(b, [T(7.0, -11.6), T(5.9, -9.8)], 1.1, pal.trimDk);
  stroke(b, [T(3.0, -11.4), T(3.8, -9.2)], 1.0, pal.trim);

  // main dark-steel barrel shell
  inkPoly(b, [
    T(-11.5, -2.5), T(-14.6, 3), T(-15.8, 11), T(-14.4, 20.5), T(-10, 25.6),
    T(-2, 27.8), T(10, 26.8), T(15, 22.4), T(16.2, 12), T(15, 3), T(11.5, -2.5),
  ], pal.armor, 2.8);
  // back-side shade facet (left)
  b.poly([
    P2(-13.4, 4), P2(-14.5, 11), P2(-13.2, 20), P2(-9, 24.4), P2(-8, 16), P2(-9.5, 6),
  ], pal.armorDk);
  // tarnished-brass breastplate facet (upper front)
  b.poly([
    P2(1.5, 17.2), P2(11.4, 16.8), P2(14.4, 21.8), P2(10.6, 25.6), P2(1.8, 26.8), P2(0.2, 22),
  ], pal.trim);
  // worn brass glint along the breastplate's top edge
  b.line(T(2.6, 25.8).x, T(2.6, 25.8).y, T(10.2, 24.8).x, T(10.2, 24.8).y, 1.4, pal.trimHi);
  b.line(T(9.6, 18.6).x, T(9.6, 18.6).y, T(12.4, 20.6).x, T(12.4, 20.6).y, 1.1, pal.trimHi);
  // steel facet edge separating steel flank from brass breastplate
  b.line(T(0.4, 16.6).x, T(0.4, 16.6).y, T(13.6, 16.2).x, T(13.6, 16.2).y, 1.2, pal.armorDk);
  // belly lames: ink seams, darkened bands, steel lip highlights
  for (const up of [14.2, 8.4]) {
    const a = T(-12.4, up + 0.4); const c = T(14.4, up + 0.4);
    b.line(a.x, a.y, c.x, c.y, 1.25, INK);
    const a2 = T(-12.2, up - 1.4); const c2 = T(14.3, up - 1.4);
    b.line(a2.x, a2.y, c2.x, c2.y, 2.5, pal.armorDk);
    const a3 = T(-11.2, up - 2.8); const c3 = T(12.4, up - 2.8);
    b.line(a3.x, a3.y, c3.x, c3.y, 0.9, pal.armorHi);
  }
  // centre plate seam + ridge highlight
  const s0 = T(2.6, 5); const s1 = T(3.4, 27);
  b.line(s0.x, s0.y, s1.x, s1.y, 1.4, INK);
  const r0 = T(4.6, 17.6); const r1 = T(4.9, 26.6);
  b.line(r0.x, r0.y, r1.x, r1.y, 1.4, pal.trimHi);
  const r2 = T(-9.4, 22.5); const r3 = T(-3.4, 26.2);
  b.line(r2.x, r2.y, r3.x, r3.y, 1.5, pal.armorHi);
  const r4 = T(4.8, 5.2); const r5 = T(4.9, 12.8);
  b.line(r4.x, r4.y, r5.x, r5.y, 1.1, pal.armorHi);
  // collar rim (top plate lip, sits right under the helm)
  const c0 = T(-8, 27.2); const c1 = T(9.4, 26.8);
  b.line(c0.x, c0.y, c1.x, c1.y, 3.0, pal.trimDk);
  const c0h = T(-7.4, 28.2); const c1h = T(8.4, 27.8);
  b.line(c0h.x, c0h.y, c1h.x, c1h.y, 1.1, pal.trim);
  // oxblood cloth sash + tarnished brass buckle
  const b0 = T(-12.2, 1.3); const b1 = T(13.4, 1.3);
  b.line(b0.x, b0.y, b1.x, b1.y, 5.0, INK);
  const b2 = T(-11.8, 1.3); const b3 = T(13.0, 1.3);
  b.line(b2.x, b2.y, b3.x, b3.y, 2.8, pal.cloth);
  const bh0 = T(-11.4, 2.2); const bh1 = T(12.6, 2.2);
  b.line(bh0.x, bh0.y, bh1.x, bh1.y, 0.9, pal.clothHi);
  const bk = T(6.4, 1.3);
  inkDisc(b, bk, 2.6, pal.trim);
  b.disc(bk.x - 0.5, bk.y - 0.6, 1.0, pal.trimHi);
  // rose ember emblem set in brass on the breastplate
  const E = T(6.2, 20.6);
  inkPoly(b, [add(E, v(0, -3.4)), add(E, v(3.4, 0)), add(E, v(0, 3.4)), add(E, v(-3.4, 0))], pal.visor, 2.2);
  b.disc(E.x - 0.7, E.y - 0.8, 0.9, pal.visorHi);
  b.set(E.x + 1.2, E.y + 1.0, pal.visorDim);
  // rivets on the plates
  b.set(T(8.8, 15.8).x, T(8.8, 15.8).y, INK);
  b.set(T(-6.8, 18.6).x, T(-6.8, 18.6).y, INK);
  b.set(T(-10.4, 14.4).x, T(-10.4, 14.4).y, INK);
  b.set(T(12.2, 14.6).x, T(12.2, 14.6).y, INK);

  // champion: blood-red ember seams glowing between the plates (brighter when charged)
  const hot = p.charge ?? 0;
  if (pal.champion) {
    const seam = hot > 0 ? pal.glowHi : pal.glow;
    const ck1 = [T(-10.8, 13.2), T(-7.8, 11.6), T(-5.8, 13.6), T(-2.4, 12.4)];
    stroke(b, ck1, 2.2, pal.glowDk); stroke(b, ck1, 1.05, seam);
    const ck2 = [T(9.8, 8.0), T(7.8, 10.2), T(9.4, 12.2), T(7.6, 14.4)];
    stroke(b, ck2, 2.2, pal.glowDk); stroke(b, ck2, 1.05, seam);
    const ck3 = [add(E, v(0.4, 3.3)), add(E, v(2.2, 4.9)), add(E, v(1.0, 6.4))];
    stroke(b, ck3, 2.0, pal.glowDk); stroke(b, ck3, 0.95, seam);
    if (hot > 0) {
      const ck4 = [T(-11.6, 5.2), T(-8.8, 4.0), T(-7.0, 5.8), T(-4.6, 4.8)];
      stroke(b, ck4, 2.2, pal.glowDk); stroke(b, ck4, 1.1, pal.glowHi);
      const ck5 = [T(13.6, 19.6), T(11.4, 18.6), T(12.2, 17.2)];
      stroke(b, ck5, 2.0, pal.glowDk); stroke(b, ck5, 0.95, pal.glowHi);
    }
  }
}

function drawPauldron(b: PixBuf, c: V, f: V, u: V, r: number, big: boolean, dull: boolean, pal: GPal, hot: boolean): void {
  const sc = r / 8;
  const off = (a: number, h: number): V => ({ x: (f.x * a + u.x * h) * sc, y: (f.y * a + u.y * h) * sc });
  const P = (a: number, h: number): V => add(c, off(a, h));
  // back-swept crest fins
  if (big) {
    inkPoly(b, [P(-6.4, 3.8), P(-5.8, 9.4), P(-1.6, 5.4), P(-3.4, 3.2)], dull ? pal.trimDk : pal.trim, 2.4);
  }
  inkPoly(b, [P(-2.2, 5.2), P(2.0, 11.6), P(6.4, 4.0), P(3.4, 1.8)], dull ? pal.trimDk : pal.trimHi, 2.4);
  // layered lower lames first (steel crescents peeking out below the brass dome)
  const c3 = P(4.2, -8.2);
  inkDisc(b, c3, r * 0.42, pal.armorDk);
  const c2 = P(2.0, -5.2);
  inkDisc(b, c2, r * 0.68, dull ? pal.armorDk : pal.armor);
  // main brass dome overlaps the lames
  inkDisc(b, c, r, dull ? pal.trimDk : pal.trim);
  const ring: V[] = [P(-5.3, 1.6), P(-3.9, 4.6), P(-0.6, 6.0), P(3.0, 5.2)];
  stroke(b, ring, Math.max(1.3, 1.8 * sc), dull ? pal.trim : pal.trimHi);
  // bright lip on the middle steel lame
  const ring2: V[] = [add(c2, off(-3.4, -3.6)), add(c2, off(-0.2, -4.6)), add(c2, off(3.0, -3.8))];
  stroke(b, ring2, Math.max(1.2, 1.3 * sc), dull ? pal.armor : pal.armorHi);
  if (!dull) b.disc(c3.x - 0.6 * sc, c3.y - 0.8 * sc, 1.4 * sc, pal.armorHi);
  // rivets on dome
  b.set(P(1.4, 2.2).x, P(1.4, 2.2).y, INK);
  b.set(P(-2.6, 0.2).x, P(-2.6, 0.2).y, INK);
  // engraved brass ridge
  const e0 = P(-5.4, 0.6); const e1 = P(-3.8, -0.4);
  b.line(e0.x, e0.y, e1.x, e1.y, 1.1, dull ? pal.trimDk : pal.trimDk);
  // champion ember crack glowing across the near dome
  if (!dull && pal.champion) {
    const ck = [P(0.2, 4.8), P(1.8, 2.8), P(0.6, 1.2), P(2.6, -0.4)];
    stroke(b, ck, 2.1, pal.glowDk);
    stroke(b, ck, 1.0, hot ? pal.glowHi : pal.glow);
  }
}

function drawHelm(b: PixBuf, p: GPose, f: V, u: V, pal: GPal): void {
  const c = p.head;
  const hu = norm(sub(p.head, p.chest));
  const hf = { x: -hu.y, y: hu.x };
  const H = (a: number, h: number): V => ({ x: c.x + hf.x * a + hu.x * h, y: c.y + hf.y * a + hu.y * h });
  const hot = (p.charge ?? 0) > 0;
  // crest: tarnished brass blade (gilded) or crown-like ashen-gold spikes (warden of iron)
  if (pal.champion) {
    inkPoly(b, [
      H(-5.6, 4.6), H(-6.6, 11.6), H(-3.9, 7.6), H(-2.4, 13.0), H(-0.9, 8.0),
      H(1.2, 11.2), H(2.9, 6.2), H(0.6, 5.2), H(-3.4, 5.0),
    ], pal.trim, 2.4);
    b.line(H(-6.2, 10.0).x, H(-6.2, 10.0).y, H(-5.0, 6.8).x, H(-5.0, 6.8).y, 1.1, pal.trimHi);
    b.line(H(-2.4, 12.0).x, H(-2.4, 12.0).y, H(-2.1, 8.8).x, H(-2.1, 8.8).y, 1.1, pal.trimHi);
    b.line(H(1.2, 10.2).x, H(1.2, 10.2).y, H(1.6, 7.0).x, H(1.6, 7.0).y, 1.1, pal.trimHi);
    if (hot) {
      const t0 = H(-6.4, 10.6); const t1 = H(-2.4, 11.9); const t2 = H(1.2, 10.0);
      b.set(t0.x, t0.y, pal.glowHi); b.set(t1.x, t1.y, pal.glowHi); b.set(t2.x, t2.y, pal.glowHi);
    }
  } else {
    inkPoly(b, [H(-2.4, 5.6), H(-5.8, 10.4), H(-0.8, 9.0), H(2.6, 6.8), H(3.2, 5.2)], pal.trim, 2.4);
    b.line(H(-4.8, 9.2).x, H(-4.8, 9.2).y, H(-2.6, 8.0).x, H(-2.6, 8.0).y, 1.0, pal.trimHi);
    b.line(H(-3.4, 8.2).x, H(-3.4, 8.2).y, H(-1.2, 7.2).x, H(-1.2, 7.2).y, 1.0, pal.trim);
  }
  // helm shell (rounded great-helm, tiny against the shoulders)
  inkPoly(b, [
    H(-6.2, -4.0), H(-6.9, 0.2), H(-6.1, 4.4), H(-3.6, 6.5), H(4.2, 6.5),
    H(6.8, 4.4), H(7.1, 0.2), H(6.5, -4.0), H(3.9, -6.5), H(-3.7, -6.5),
  ], pal.armor, 2.8);
  // steel top rim + cheek highlight
  const t0 = H(-3.6, 5.5); const t1 = H(3.4, 5.5);
  b.line(t0.x, t0.y, t1.x, t1.y, 1.7, pal.armorHi);
  const k0 = H(-5.1, 3.8); const k1 = H(-5.4, 0.8);
  b.line(k0.x, k0.y, k1.x, k1.y, 1.4, pal.armorHi);
  // jaw shade
  const j0 = H(-3.2, -5.6); const j1 = H(3.8, -5.6);
  b.line(j0.x, j0.y, j1.x, j1.y, 2.1, pal.armorDk);
  // nose / breathing slit
  const n0 = H(0.9, -0.4); const n1 = H(0.9, -4.2);
  b.line(n0.x, n0.y, n1.x, n1.y, 2.2, INK);
  b.line(n0.x, n0.y, n1.x, n1.y, 1.0, pal.armorDk);
  const n2 = H(-1.8, -3.4); const n3 = H(-1.8, -5.0);
  b.line(n2.x, n2.y, n3.x, n3.y, 1.2, pal.armorDk);
  // tarnished brass brow band
  const br0 = H(-6.0, 3.7); const br1 = H(6.4, 3.1);
  b.line(br0.x, br0.y, br1.x, br1.y, 2.3, INK);
  const bb0 = H(-5.7, 3.65); const bb1 = H(6.1, 3.05);
  b.line(bb0.x, bb0.y, bb1.x, bb1.y, 1.25, pal.trim);
  const bbh0 = H(-1.2, 3.55); const bbh1 = H(5.2, 3.15);
  b.line(bbh0.x, bbh0.y, bbh1.x, bbh1.y, 0.8, pal.trimHi);
  // brass visor frame around the slit
  const aF0 = H(-3.0, 0.9); const aF1 = H(6.6, 0.9);
  b.line(aF0.x, aF0.y, aF1.x, aF1.y, 4.5, INK);
  const aF0b = H(-2.6, 0.9); const aF1b = H(6.4, 0.9);
  b.line(aF0b.x, aF0b.y, aF1b.x, aF1b.y, 3.4, pal.trim);
  // glowing rose ember visor slit
  const a0 = H(-2.0, 1.0); const a1 = H(6.2, 1.0);
  b.line(a0.x, a0.y, a1.x, a1.y, 3.4, INK);
  const col = p.visor === 0 ? pal.visorDim : pal.visor;
  const b0 = H(-1.4, 1.0); const b1 = H(5.8, 1.0);
  b.line(b0.x, b0.y, b1.x, b1.y, 2.0, col);
  if (p.visor > 0) {
    const v0 = H(3.0, 1.0); const v1 = H(5.7, 1.0);
    b.line(v0.x, v0.y, v1.x, v1.y, 1.5, pal.visorHi);
  }
  if (p.visor === 2) {
    // hot flare: tiny mote escaping the slit
    const q2 = H(7.6, 3.6);
    b.rect(Math.round(q2.x), Math.round(q2.y), 1, 1, pal.visorHi);
  }
  // champion: ember crack spidering back from the visor while charged
  if (hot && pal.champion) {
    const e0 = H(-1.8, 0.2); const e1 = H(-3.2, -1.6); const e2 = H(-2.4, -3.6);
    stroke(b, [e0, e1, e2], 1.8, pal.glowDk); stroke(b, [e0, e1, e2], 0.9, pal.glowHi);
  }
  // rivets
  const rv0 = H(-4.6, 2.4); b.set(rv0.x, rv0.y, INK);
  const rv1 = H(-4.6, -1.8); b.set(rv1.x, rv1.y, INK);
  const rv2 = H(3.8, -4.6); b.set(rv2.x, rv2.y, INK);
  const rh = H(-3.9, 4.6); b.set(rh.x, rh.y, pal.trimHi);
}

function drawGauntlet(b: PixBuf, c: V, dir: V, n: V, r: number, dull: boolean, pal: GPal, hot: boolean): void {
  // bright brass wrist collar (piston cuff) tucked behind the fist
  const cuffC = add(c, mul(dir, -r * 0.74));
  inkDisc(b, cuffC, r * 0.56, dull ? pal.trimDk : pal.trimHi);
  if (!dull) {
    const cn = perp(dir);
    b.line(cuffC.x - cn.x * r * 0.36, cuffC.y - cn.y * r * 0.36, cuffC.x + cn.x * r * 0.36, cuffC.y + cn.y * r * 0.36, 2.0, pal.trim);
    b.set(cuffC.x - cn.x * r * 0.18, cuffC.y - cn.y * r * 0.18, pal.trimDk);
    b.set(cuffC.x + cn.x * r * 0.16, cuffC.y + cn.y * r * 0.16, pal.trimDk);
  }
  // fist block (tarnished brass)
  inkDisc(b, c, r, dull ? pal.trimDk : pal.trim);
  // top-left dome highlight
  const hl = add(add(c, mul(dir, -r * 0.2)), v(-r * 0.16, -r * 0.28));
  b.disc(hl.x, hl.y, r * 0.42, dull ? pal.trim : pal.trimHi);
  // dark steel knuckle guard band
  const kA = add(add(c, mul(dir, r * 0.36)), mul(n, -r * 0.86));
  const kB = add(add(c, mul(dir, r * 0.36)), mul(n, r * 0.86));
  b.line(kA.x, kA.y, kB.x, kB.y, 2.7, INK);
  const kA2 = add(add(c, mul(dir, r * 0.36)), mul(n, -r * 0.72));
  const kB2 = add(add(c, mul(dir, r * 0.36)), mul(n, r * 0.72));
  b.line(kA2.x, kA2.y, kB2.x, kB2.y, 1.8, pal.armorDk);
  if (!dull) {
    const kh = add(add(c, mul(dir, r * 0.36)), mul(n, -r * 0.52));
    b.set(kh.x, kh.y, pal.armor);
  }
  // knuckle studs (worn brass)
  for (const s of [-0.4, 0.34]) {
    const q = add(add(c, mul(dir, r * 0.68)), mul(n, r * s));
    inkDisc(b, q, r * 0.19, dull ? pal.trim : pal.trimHi);
  }
  // finger grooves
  for (const s of [-0.16, 0.18]) {
    const q0 = add(add(c, mul(dir, r * 0.45)), mul(n, r * s));
    const q1 = add(add(c, mul(dir, r * 0.86)), mul(n, r * s));
    b.line(q0.x, q0.y, q1.x, q1.y, 1.2, pal.armorDk);
  }
  // rivet on the back of the fist
  if (!dull) {
    const rv = add(add(c, mul(dir, -r * 0.42)), mul(n, -r * 0.28));
    b.set(rv.x, rv.y, pal.trimDk);
  }
  // champion: ember seam cracking across the gauntlet while charged
  if (hot && pal.champion) {
    const pts = [
      add(add(c, mul(dir, -r * 0.08)), mul(n, -r * 0.64)),
      add(add(c, mul(dir, r * 0.18)), mul(n, -r * 0.24)),
      add(add(c, mul(dir, -r * 0.02)), mul(n, r * 0.16)),
      add(add(c, mul(dir, r * 0.34)), mul(n, r * 0.58)),
    ];
    stroke(b, pts, 2.2, pal.glowDk); stroke(b, pts, 1.0, pal.glowHi);
  }
}

function drawArm(b: PixBuf, sh: V, target: V, r: number, f: V, u: V, dull: boolean, pal: GPal, pref?: V, hot = false): void {
  const dirEst = norm(sub(target, sh));
  const wristT = add(target, mul(dirEst, -r * 0.42));
  const ik = ikAuto(sh, wristT, 9.0, 9.6, pref ?? add(mul(f, -0.55), mul(u, -0.85)));
  const elbow = ik.joint; const end = ik.end;
  const dir = norm(sub(end, elbow));
  // upper arm (dark steel)
  inkLimb(b, sh, elbow, dull ? 7.0 : 7.8, dull ? pal.armorDk : pal.armor);
  if (!dull) {
    const hA = mix(sh, elbow, 0.25); const hB = mix(sh, elbow, 0.8);
    b.line(hA.x - 1.6, hA.y - 1.4, hB.x - 1.6, hB.y - 1.4, 1.2, pal.armorHi);
  }
  // tarnished brass elbow couter
  inkDisc(b, elbow, 3.9, dull ? pal.trimDk : pal.trim);
  if (!dull) b.disc(elbow.x - 1.5, elbow.y - 1.5, 1.4, pal.trimHi);
  // piston vambrace (steel with brass bands)
  const cuff = add(end, mul(dir, -r * 0.55));
  inkLimb(b, elbow, cuff, 8.6, dull ? pal.armorDk : pal.armor);
  const n = perp(dir);
  const bandCols: RGB[] = dull ? [pal.armorDk, pal.armor] : [pal.trimDk, pal.trimHi];
  for (let i = 0; i < 2; i++) {
    const q = mix(elbow, cuff, i === 0 ? 0.42 : 0.76);
    b.line(q.x - n.x * 3.5, q.y - n.y * 3.5, q.x + n.x * 3.5, q.y + n.y * 3.5, 1.9, bandCols[i]!);
  }
  // steel vambrace facet
  if (!dull) {
    const vA = mix(elbow, cuff, 0.5); const vB = mix(elbow, cuff, 0.9);
    b.line(vA.x - n.x * 1.6 - dir.x * 1.2, vA.y - n.y * 1.6 - dir.y * 1.2, vB.x - n.x * 1.6, vB.y - n.y * 1.6, 1.1, pal.armorHi);
  }
  // gauntlet centre (kept inside the safe drawing area)
  const raw = add(end, mul(dir, r * 0.42));
  const gc = v(clamp(raw.x, r + 3.3, 75.3 - r), clamp(raw.y, r + 3.3, 75.5 - r));
  drawGauntlet(b, gc, dir, n, r, dull, pal, hot);
}

function drawPose(p: GPose, pal: GPal, rim: boolean): PixBuf {
  const b = new PixBuf(80, 80);
  if (p.fxBefore) p.fxBefore(b, pal);
  const u = norm(sub(p.chest, p.hip));
  const f = { x: -u.y, y: u.x };
  const L = dist(p.hip, p.chest);
  const k = clamp(L / 24, 0.52, 1.15);
  const kw = k * p.wScale;
  const hot = (p.charge ?? 0) > 0;

  drawCape(b, p, f, u, pal);

  // shoulders
  const shF = add(add(p.chest, mul(f, 12.5 * k)), mul(u, -1.5 * k));
  const shB = add(add(p.chest, mul(f, -12.5 * k)), mul(u, -1.5 * k));

  // legs (far first)
  const hipJF = add(add(p.hip, mul(f, 5.2 * kw)), mul(u, -3.2 * k));
  const hipJB = add(add(p.hip, mul(f, -5.2 * kw)), mul(u, -3.2 * k));
  drawLeg(b, hipJB, p.footB, p.bootB, f, true, pal);
  drawLeg(b, hipJF, p.footF, p.bootF, f, false, pal);

  // far arm + gauntlet behind the torso (default)
  if (!p.armsOnTop) drawArm(b, shB, p.handB, p.rB, f, u, true, pal, p.armPrefB, hot);

  // torso
  drawTorso(b, p, f, u, k, kw, pal);

  // pauldrons
  const slumpV = add(mul(u, -p.slump), mul(f, p.slump * 0.7));
  const pr = 7.8 * k * p.pScale;
  const sr = 6.6 * k * p.pScale;
  const pcF = add(add(add(p.chest, mul(f, 16.2 * k)), mul(u, 2.6 * k)), slumpV);
  const pcB = add(add(add(p.chest, mul(f, -14.8 * k)), mul(u, 2.2 * k)), slumpV);
  if (!p.flat) drawPauldron(b, pcB, f, u, sr, false, true, pal, hot);

  if (p.armsOnTop) {
    // double-arm poses: everything else first, both arms on top
    drawHelm(b, p, f, u, pal);
    drawPauldron(b, pcF, f, u, pr, true, false, pal, hot);
    drawArm(b, shB, p.handB, p.rB, f, u, true, pal, p.armPrefB, hot);
    drawArm(b, shF, p.handF, p.rF, f, u, false, pal, p.armPrefF, hot);
  } else {
    // helm (tiny, buried between the shoulders, no neck)
    drawHelm(b, p, f, u, pal);
    // near arm + gauntlet, then the huge front pauldron overlapping the shoulder joint
    drawArm(b, shF, p.handF, p.rF, f, u, false, pal, p.armPrefF, hot);
    drawPauldron(b, pcF, f, u, pr, true, false, pal, hot);
  }

  // baked 1 px lighter rim on the upper/back contour of the body (before FX so glows stay crisp)
  rimPass(b, pal.rimLight, 0.5);
  if (p.fxAfter) p.fxAfter(b, pal);
  b.outline(rim ? pal.flash : INK);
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

// —— FX snippets (normal tells amber/paper, Fault Line RED, Iron Toll YELLOW + ember) ——
const fxLandDust = (b: PixBuf, pal: GPal): void => {
  puff(b, 14, 70.5, 3.0, pal.dust);
  puff(b, 70, 70.5, 2.6, pal.dust);
};

const fxSwingWind = (b: PixBuf, pal: GPal): void => {
  puff(b, 28, 61.5, 2.0, pal.dust);
  speedTick(b, 47.5, 46.5, 52.5, 42.5, AMBER, 1.5);
  speedTick(b, 16.5, 48, 12, 43.5, PAPER, 1.4);
  star(b, 55.5, 40.5, 1.7, PAPER, AMBER);
  star(b, 12.5, 40.5, 1.6, PAPER, AMBER);
};
const fxSwingHit = (b: PixBuf, pal: GPal): void => {
  // piston double-fist shock burst ahead of the stacked gauntlets
  speedTick(b, 57.5, 32.5, 66.5, 34.5, PAPER, 1.7);
  speedTick(b, 56.5, 63.5, 66.5, 63, PAPER, 1.6);
  speedTick(b, 49, 67, 57, 69.5, AMBER, 1.6);
  star(b, 71, 38, 2.4, PAPER, AMBER);
  star(b, 70.5, 60, 2.2, pal.visorHi, pal.visor);
  star(b, 60.5, 64.5, 1.8, PAPER, AMBER);
  puff(b, 29, 62.5, 2.2, pal.dust);
  puff(b, 23.5, 66, 1.8, pal.dust);
  puff(b, 33.5, 29.5, 1.6, pal.dust);
  auraTick(b, pal, 40.5, 23.5, 35, 17.5);
  auraTick(b, pal, 44, 62.5, 49, 67.5);
};
const fxSwingRecover = (b: PixBuf, pal: GPal): void => {
  puff(b, 56.5, 44.5, 1.9, pal.dust);
  puff(b, 50.5, 41, 1.5, pal.dust);
  speedTick(b, 64.5, 39.5, 69.5, 40.5, AMBER_DK, 1.3);
  star(b, 70.5, 46, 1.6, PAPER, AMBER);
};

const fxFaultHeave = (b: PixBuf, pal: GPal): void => {
  puff(b, 25.5, 67.5, 1.9, pal.dust);
  speedTick(b, 64.5, 35, 64.5, 27.5, RED, 1.7);
  speedTick(b, 25.5, 33.5, 25.5, 26, RED, 1.7);
  star(b, 67.5, 24.5, 1.8, RED_HI, RED);
  star(b, 22, 23.5, 1.7, RED_HI, RED);
  auraTick(b, pal, 71, 44, 74, 39);
};
const fxFaultCharge = (b: PixBuf, pal: GPal): void => {
  // ember-red charge gathering around the overhead gauntlets
  speedTick(b, 68.5, 21, 72, 14.5, RED_HI, 1.7);
  speedTick(b, 47.5, 19.5, 47.5, 12.5, RED, 1.6);
  speedTick(b, 18.5, 21.5, 15, 15.5, RED_HI, 1.7);
  star(b, 67.5, 10.5, 2.3, RED_HI, RED);
  star(b, 20.5, 11.5, 2.1, RED_HI, YEL);
  star(b, 46.5, 9, 1.9, RED_HI, RED);
  auraTick(b, pal, 12.5, 26, 8, 20.5);
  auraTick(b, pal, 73, 27.5, 74.5, 21.5);
};
const fxFaultDrop = (b: PixBuf, pal: GPal): void => {
  speedTick(b, 67.5, 22.5, 69.5, 15, RED_HI, 1.8);
  speedTick(b, 43.5, 17, 41, 10.5, RED, 1.8);
  speedTick(b, 57, 20, 58, 13.5, RED_HI, 1.5);
  star(b, 72.5, 12.5, 1.9, RED_HI, RED);
  star(b, 37.5, 9.5, 1.8, RED_HI, YEL);
  auraTick(b, pal, 26, 33, 22, 27.5);
};
const fxFaultImpact = (b: PixBuf, pal: GPal): void => {
  // ground cracks bursting out left / right from the buried gauntlets (ember-red)
  crack(b, [v(31, 72.6), v(23.5, 71.4), v(15.5, 72.8)], RED, RED_HI);
  crack(b, [v(23.5, 71.4), v(19.5, 73.6)], RED, RED_HI);
  crack(b, [v(47.5, 73.4), v(41, 74.4), v(35, 74.2)], RED_DK, RED);
  crack(b, [v(71.2, 70.2), v(74.4, 72), v(75, 73.6)], RED, RED_HI);
  crack(b, [v(69.8, 73.8), v(74.4, 74.2)], RED_DK, RED);
  // upward shock spikes from the impact centre
  speedTick(b, 54, 67.5, 53, 48.5, RED_HI, 2.4);
  speedTick(b, 50.5, 66.5, 40, 56.5, RED, 2.2);
  speedTick(b, 59, 67, 69.5, 55.5, RED, 2.2);
  speedTick(b, 57, 66.5, 61.5, 45.5, RED_HI, 1.9);
  speedTick(b, 43.5, 66.5, 33.5, 61, RED_HI, 1.7);
  star(b, 47, 46.5, 2.8, RED_HI, RED);
  star(b, 66.5, 48, 2.4, RED_HI, YEL);
  star(b, 29, 59.5, 2.0, RED, YEL);
  star(b, 58, 43.5, 1.9, RED_HI, RED);
  if (pal.champion) {
    auraTick(b, pal, 25.5, 46, 19.5, 40);
    auraTick(b, pal, 20.5, 55, 13.5, 52);
    auraTick(b, pal, 68.5, 40.5, 72, 34.5);
    crack(b, [v(12.5, 72.4), v(7.5, 73.2)], pal.glow, pal.glowHi);
  }
};
const fxFaultRecover = (b: PixBuf, pal: GPal): void => {
  crack(b, [v(45, 74.2), v(38, 73.2), v(31.5, 74.2)], RED_DK, RED);
  crack(b, [v(59, 74.4), v(64, 73.8)], RED_DK);
  puff(b, 11.5, 71.2, 2.1, pal.dust);
  puff(b, 72, 70.8, 1.9, pal.dust);
  star(b, 26.5, 66.5, 1.6, RED_HI, RED);
  auraTick(b, pal, 16, 60, 11.5, 55.5);
};

// Quake Stomp (normal-class radial stomp): amber/paper tell, radial dust + cracks on both sides
const fxStompCoil = (b: PixBuf, pal: GPal): void => {
  puff(b, 24, 71.5, 2.0, pal.dust);
  speedTick(b, 63.5, 37, 67.5, 32.5, AMBER, 1.4);
  speedTick(b, 20.5, 36.5, 16.5, 32, PAPER, 1.4);
  star(b, 68.5, 28.5, 1.7, PAPER, AMBER);
  star(b, 45.5, 14.5, 1.7, PAPER, AMBER);
};
const fxStompDrop = (b: PixBuf, pal: GPal): void => {
  puff(b, 12, 71.5, 2.4, pal.dust);
  puff(b, 71, 71.2, 2.2, pal.dust);
  speedTick(b, 58, 44, 55, 49.5, PAPER, 1.6);
  speedTick(b, 25, 43.5, 27.5, 49, AMBER, 1.6);
  speedTick(b, 60.5, 68.5, 64.5, 72.5, PAPER, 1.5);
  speedTick(b, 20.5, 65, 17, 69.5, AMBER, 1.4);
};
const fxStompHit = (b: PixBuf, pal: GPal): void => {
  // radial dust + ground cracks bursting around BOTH buried fists
  puff(b, 9.5, 70.2, 2.4, pal.dust);
  puff(b, 72.8, 70.2, 2.4, pal.dust);
  puff(b, 7.2, 74, 1.6, pal.dust);
  puff(b, 73.5, 74, 1.5, pal.dust);
  crack(b, [v(13.5, 72.6), v(9.2, 73.6), v(5.2, 72.6)], PAPER, AMBER);
  crack(b, [v(9.2, 73.6), v(6.8, 74.4)], AMBER, PAPER);
  crack(b, [v(13.2, 69.8), v(8.2, 68.2), v(4.8, 67.2)], AMBER, PAPER);
  crack(b, [v(70, 72.6), v(74, 73.4), v(75.2, 72.2)], PAPER, AMBER);
  crack(b, [v(70.2, 69.8), v(74, 68.4), v(75.2, 67.4)], AMBER, PAPER);
  // radial impact ticks
  speedTick(b, 13.5, 65.5, 8, 60.5, PAPER, 1.6);
  speedTick(b, 17, 62.5, 12.5, 55.5, AMBER, 1.5);
  speedTick(b, 69.5, 65, 73.8, 59.5, PAPER, 1.6);
  speedTick(b, 66, 62, 70.8, 55.5, AMBER, 1.5);
  star(b, 7.5, 64, 1.8, PAPER, AMBER);
  star(b, 73.5, 63.5, 1.8, PAPER, AMBER);
  if (pal.champion) {
    crack(b, [v(17, 69.5), v(11, 70.5), v(6.6, 69.4)], pal.glow, pal.glowHi);
    crack(b, [v(67, 69.5), v(71.5, 70.2), v(75, 69.2)], pal.glow, pal.glowHi);
    auraTick(b, pal, 30, 47, 25, 41.5);
    auraTick(b, pal, 54, 46.5, 59.5, 41);
  }
};
const fxStompRecover = (b: PixBuf, pal: GPal): void => {
  crack(b, [v(17, 74), v(10.5, 73.2), v(6, 74)], AMBER_DK);
  crack(b, [v(68, 74), v(74, 73.4)], AMBER_DK);
  puff(b, 7.2, 71, 2.0, pal.dust);
  puff(b, 73, 70.8, 1.9, pal.dust);
  star(b, 13, 64, 1.5, PAPER, AMBER);
  auraTick(b, pal, 11, 62, 7.5, 57);
};

// Iron Toll (Warden of Iron signature, YELLOW): gather → charge rings → drive in → ring shockwave
const fxTollGather = (b: PixBuf, pal: GPal): void => {
  puff(b, 12.5, 71.5, 2.2, pal.dust);
  puff(b, 69.5, 71.2, 2.0, pal.dust);
  speedTick(b, 66, 57.5, 61, 60.5, YEL, 1.4);
  speedTick(b, 14, 58, 19, 60.8, YEL, 1.4);
  star(b, 68.5, 54.5, 1.8, YEL_HI, EMBER);
  star(b, 11.8, 55, 1.7, YEL_HI, EMBER);
  auraTick(b, pal, 70.5, 46, 73.8, 41.5);
};
const fxTollChargeBefore = (b: PixBuf, _pal: GPal): void => {
  glowRing(b, v(58, 16.5), 9.8, 11.8, EMBER, YEL_HI);
  glowRing(b, v(27, 17.5), 9.1, 11.1, EMBER, YEL_HI);
  star(b, 13, 26, 1.7, YEL_HI, EMBER);
  star(b, 72.5, 24.5, 1.8, YEL_HI, EMBER);
};
const fxTollChargeAfter = (b: PixBuf, pal: GPal): void => {
  star(b, 69.5, 9.5, 2.2, YEL_HI, EMBER);
  star(b, 15, 11, 2.0, YEL_HI, EMBER);
  star(b, 46.5, 6.8, 1.8, PAPER, YEL);
  speedTick(b, 68, 28, 72.3, 23.5, YEL, 1.6);
  speedTick(b, 17.5, 28.5, 12.8, 24, YEL, 1.6);
  if (pal.champion) {
    auraTick(b, pal, 73, 34.5, 74.5, 28.5);
    auraTick(b, pal, 12.5, 34, 8.2, 29);
    auraTick(b, pal, 67, 44.5, 71, 39.5);
  }
};
const fxTollDrive = (b: PixBuf, pal: GPal): void => {
  puff(b, 11, 71.4, 2.5, pal.dust);
  puff(b, 72, 71, 2.3, pal.dust);
  crack(b, [v(33.5, 73.2), v(25, 72.2), v(17, 73.4)], EMBER, YEL_HI);
  crack(b, [v(64, 72.6), v(69.5, 73.4), v(74.4, 72.2)], EMBER, YEL_HI);
  speedTick(b, 64, 62.5, 71.5, 67, YEL, 1.8);
  speedTick(b, 32, 63, 22.5, 67.5, YEL_HI, 1.8);
  speedTick(b, 64.5, 67.5, 72.5, 68.5, EMBER, 1.6);
  speedTick(b, 31.5, 67.5, 23.5, 69, EMBER, 1.6);
  star(b, 72.2, 61.5, 2.1, YEL_HI, EMBER);
  star(b, 14, 62.5, 2.0, YEL_HI, EMBER);
  star(b, 70.5, 72.2, 1.7, PAPER, YEL);
  if (pal.champion) {
    auraTick(b, pal, 25, 45, 19, 39.5);
    auraTick(b, pal, 62, 45, 68.5, 39.5);
  }
};
const fxTollRingBack = (b: PixBuf, pal: GPal): void => {
  puff(b, 10, 71.5, 2.4, pal.dust);
  puff(b, 72.5, 71, 2.2, pal.dust);
  ringLayers(b, TOLL_RX, TOLL_RY, Math.PI, Math.PI * 2, 12);
};
const fxTollRingFront = (b: PixBuf, pal: GPal): void => {
  ringLayers(b, TOLL_RX, TOLL_RY, 0, Math.PI, 12);
  ringLayers(b, 26.0, 3.8, 0.08 * Math.PI, 0.92 * Math.PI, 8);
  // radial cracks + sparks kicked out past the ring
  crack(b, [v(12, 73.6), v(8, 72.4), v(5.6, 73.6)], EMBER, YEL_HI);
  crack(b, [v(69.5, 73.6), v(73, 72.4), v(75, 73.4)], EMBER, YEL_HI);
  star(b, 8.5, 62.5, 2.2, YEL_HI, EMBER);
  star(b, 71.2, 62, 2.2, YEL_HI, EMBER);
  star(b, 17, 56, 1.8, YEL, EMBER);
  star(b, 64, 55.5, 1.8, YEL, EMBER);
  speedTick(b, 24.5, 61, 20, 56, EMBER, 1.7);
  speedTick(b, 56.5, 60.5, 61.5, 55.5, EMBER, 1.7);
  speedTick(b, 10.5, 66, 5, 62.5, YEL, 1.6);
  speedTick(b, 69.5, 65.5, 74.2, 61.5, YEL, 1.6);
  if (pal.champion) {
    auraTick(b, pal, 24, 40.5, 18, 33.5);
    auraTick(b, pal, 59, 40, 65, 33);
    auraTick(b, pal, 15.5, 49.5, 9, 45.5);
    auraTick(b, pal, 67.5, 49, 73.5, 45);
  }
};
const fxTollSettle = (b: PixBuf, pal: GPal): void => {
  fadeArc(b, TOLL_RX, TOLL_RY, 0.86 * Math.PI, 1.0 * Math.PI, 4, EMBER_DK, YEL_DK);
  fadeArc(b, TOLL_RX, TOLL_RY, 0.0, 0.14 * Math.PI, 4, EMBER_DK, YEL_DK);
  crack(b, [v(38.5, 74), v(31, 73), v(25.5, 74)], EMBER_DK);
  crack(b, [v(60, 74), v(66, 73.4)], EMBER_DK);
  puff(b, 11, 71.5, 2.1, pal.dust);
  puff(b, 72.5, 71, 1.9, pal.dust);
  star(b, 68.5, 61.5, 1.7, YEL_HI, EMBER);
  star(b, 13, 61, 1.6, YEL, EMBER);
  star(b, 70, 43.5, 1.6, PAPER, YEL);
  auraTick(b, pal, 71.5, 34.5, 74, 30);
  auraTick(b, pal, 13, 33.5, 9.5, 29.5);
};

const fxDizzy = (b: PixBuf, pal: GPal, phase: number): void => {
  // orbiting stun motes (paper/amber + the helm's own ember colour)
  for (let i = 0; i < 3; i++) {
    const ang = phase + (i * Math.PI * 2) / 3;
    const x = 56.5 + Math.cos(ang) * 7.4; const y = 30.5 + Math.sin(ang) * 2.6;
    if (i === 1) star(b, x, y, 1.9, pal.visorHi, pal.visor);
    else if (i === 2) star(b, x, y, 1.6, PAPER, AMBER);
    else star(b, x, y, 1.5, AMBER, PAPER);
  }
  b.set(64.5, 24.5, PAPER); b.set(61.5, 22.8, AMBER);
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
    mk({ hip: v(41, 56.5), chest: v(44.5, 33.5), head: v(49, 25), footF: v(57, 74.5), footB: v(26, 74), handF: v(54, 48.5), handB: v(16, 46), cape: v(9.5, 65.5), visor: 2 }),
    mk({ hip: v(42, 58), chest: v(45.5, 35), head: v(50, 26.8), footF: v(56, 74.5), footB: v(24, 70.5), handF: v(56.5, 50.5), handB: v(17, 48), cape: v(8.5, 67), visor: 2 }),
    mk({ hip: v(41, 56), chest: v(44, 33), head: v(48.5, 24.6), footF: v(42, 74.5), footB: v(31, 68.5), handF: v(61, 50), handB: v(22, 50), cape: v(9.5, 64), visor: 1 }),
    mk({ hip: v(41, 56.5), chest: v(44.5, 33.5), head: v(49, 25), footF: v(30, 74), footB: v(54, 74.5), handF: v(63, 48), handB: v(19.5, 50), cape: v(9.5, 65.5), visor: 2 }),
    mk({ hip: v(42, 58), chest: v(45.5, 35), head: v(50, 26.8), footF: v(31, 70.5), footB: v(53, 74.5), handF: v(64, 49.5), handB: v(18.5, 48), cape: v(8, 67), visor: 2 }),
    mk({ hip: v(41, 56), chest: v(44, 33), head: v(48.5, 24.6), footF: v(37, 68.5), footB: v(46, 74.5), handF: v(57.5, 48.5), handB: v(23, 47), cape: v(9.5, 64), visor: 1 }),
  ],
  jump: [
    mk({
      hip: v(41, 51), chest: v(41, 27.6), head: v(45, 19), footF: v(52, 66), footB: v(33, 68.5),
      handF: v(61, 41.5), handB: v(20, 43.5), cape: v(14, 66), visor: 2,
      armPrefF: v(-1, 0.4), armPrefB: v(-1, 0.4),
    }),
  ],
  fall: [
    // descending: torso tipped back, arms flung wide, boots reaching down, cape flared up behind
    mk({
      hip: v(39, 52), chest: v(36.5, 30), head: v(39.5, 20.5), footF: v(55, 72), footB: v(26, 69.5),
      bootF: v(1, 0.22), bootB: v(1, 0.12),
      handF: v(63.5, 32), handB: v(15, 34), cape: v(10, 45), visor: 2,
      armPrefF: v(-0.8, -0.4), armPrefB: v(-0.8, -0.4),
    }),
  ],
  land: [
    mk({
      hip: v(41, 62.5), chest: v(43, 42.5), head: v(47.5, 33.8), footF: v(58, 75), footB: v(25, 75),
      handF: v(61.5, 62.5), handB: v(19.5, 63.5), rF: 7.4, rB: 6.6, cape: v(10.5, 66), visor: 2,
      fxBefore: fxLandDust,
    }),
  ],
  hurt: [
    mk({
      hip: v(38, 56.5), chest: v(35, 33.5), head: v(33, 24.5), footF: v(52, 73), footB: v(26, 75),
      handF: v(63.5, 43), handB: v(15.5, 48), cape: v(25, 67), visor: 2,
      fxAfter: (b, pal) => { star(b, 52, 31, 3.0, pal.visorHi, pal.visor); star(b, 57.5, 41, 2.0, PAPER, AMBER); },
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
      fxAfter: (b, pal) => {
        star(b, 47.5, 26, 3.4, pal.visorHi, pal.visor); star(b, 54, 35, 2.2, PAPER, AMBER);
        speedTick(b, 32, 14, 26.5, 10, pal.visor, 1.5);
      },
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
      fxBefore: (b, pal) => { puff(b, 26, 71, 3.0, pal.dust); puff(b, 65, 70.5, 2.6, pal.dust); },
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
    // 0 windup: weight rocks back, both piston gauntlets drawn low to the hips / flanks, elbows flared
    mk({
      hip: v(39, 57), chest: v(37, 34.2), head: v(40.5, 25.4), footF: v(51, 75), footB: v(26, 75),
      handF: v(46, 56.5), handB: v(18.5, 56), rF: 7.4, rB: 6.6, cape: v(20, 67.5), visor: 2,
      armPrefF: v(-0.9, -0.4), armPrefB: v(-0.9, -0.4),
      fxAfter: fxSwingWind,
    }),
    // 1 strike: double-fist piston slam fired forward, body driving in
    mk({
      hip: v(36.5, 56), chest: v(40, 35), head: v(46, 26.4), footF: v(59, 75), footB: v(20, 74.5),
      handF: v(67, 45.5), handB: v(59.5, 55.5), rF: 7.8, rB: 7.0, cape: v(8.5, 64.5), visor: 2, charge: 1,
      armsOnTop: true, armPrefF: v(-0.3, 1), armPrefB: v(-0.4, 1),
      fxAfter: fxSwingHit,
    }),
    // 2 recover: heavy retract, piston steam
    mk({
      hip: v(40, 56.5), chest: v(40.5, 33.8), head: v(45, 25), footF: v(54, 75), footB: v(28, 75),
      handF: v(61.5, 48.5), handB: v(24, 53), cape: v(14, 69), visor: 1,
      fxAfter: fxSwingRecover,
    }),
  ],
  faultLine: [
    // 0 both gauntlets heaving upward (RED tell)
    mk({
      hip: v(40, 57.5), chest: v(39, 34), head: v(42.5, 25.2), footF: v(53, 75), footB: v(26, 75),
      handF: v(57.5, 29.5), handB: v(32.5, 27.5), rF: 7.6, rB: 6.8, cape: v(14, 69), visor: 2, charge: 1,
      armPrefF: v(-1, 0.3), armPrefB: v(-1, 0.3),
      fxAfter: fxFaultHeave,
    }),
    // 1 both gauntlets raised high overhead (charged, red gathering glow)
    mk({
      hip: v(40, 55.5), chest: v(39, 31), head: v(42.5, 22.2), footF: v(54, 75), footB: v(25, 75),
      handF: v(58, 12.5), handB: v(30, 13.5), rF: 7.4, rB: 6.8, cape: v(12, 63), visor: 2, charge: 2,
      armsOnTop: true, armPrefF: v(-1, 0.3), armPrefB: v(-1, 0.3),
      fxAfter: fxFaultCharge,
    }),
    // 2 dropping: fists converging in front
    mk({
      hip: v(41, 60.5), chest: v(44, 42.5), head: v(47.5, 33.8), footF: v(58, 75), footB: v(23, 75),
      handF: v(64, 32), handB: v(48, 26.5), rF: 7.6, rB: 7.0, cape: v(11, 61), visor: 2, charge: 2,
      armsOnTop: true, armPrefF: v(-1, 0.2), armPrefB: v(-1, 0.2),
      fxAfter: fxFaultDrop,
    }),
    // 3 full slam: wide low stance, both gauntlets buried in the floor, RED cracks/spikes/dust
    mk({
      hip: v(42, 66.5), chest: v(45, 51), head: v(48, 42.2), footF: v(63, 75), footB: v(21, 75),
      handF: v(64.5, 68), handB: v(38, 68), rF: 7.6, rB: 7.2, cape: v(10, 56), visor: 2, charge: 2,
      wScale: 1.15, pScale: 0.94, armsOnTop: true, armPrefF: v(-1, 0.1), armPrefB: v(-1, 0.1),
      fxBefore: (b, pal) => { puff(b, 12.5, 70.8, 3.0, pal.dust); puff(b, 71, 70.5, 2.5, pal.dust); },
      fxAfter: fxFaultImpact,
    }),
    // 4 heavy recover
    mk({
      hip: v(41, 60), chest: v(42, 39), head: v(45.5, 29.7), footF: v(58, 75), footB: v(25, 75),
      handF: v(62, 59.5), handB: v(32, 57.5), rF: 7.4, rB: 6.6, cape: v(12, 68), visor: 1, charge: 1,
      fxAfter: fxFaultRecover,
    }),
  ],
  stomp: [
    // 0 brief raise / coil: body lifts, front boot peels off the floor, gauntlets drawn up
    mk({
      hip: v(40.5, 52.8), chest: v(39.5, 29.8), head: v(43.5, 21), footF: v(54.5, 68.5), footB: v(31, 75),
      bootF: v(1, -0.16), bootB: v(1, 0), handF: v(61, 43.5), handB: v(22, 42.5), rF: 7.4, rB: 6.6,
      cape: v(13.5, 63.5), visor: 2, armPrefF: v(-0.6, 0.8), armPrefB: v(-0.6, 0.8),
      fxAfter: fxStompCoil,
    }),
    // 1 gauntlets / body drop: both fists swing down wide as the boot stomps back to the floor
    mk({
      hip: v(41, 58.5), chest: v(42, 36.5), head: v(46, 27.8), footF: v(57, 75), footB: v(25, 75),
      handF: v(64, 53), handB: v(19, 53), rF: 7.6, rB: 6.8, cape: v(11, 61), visor: 2, charge: 1,
      armPrefF: v(-0.5, 0.9), armPrefB: v(-0.5, 0.9),
      fxAfter: fxStompDrop,
    }),
    // 2 both fists slam the ground at the sides — radial dust and cracks burst around both sides
    mk({
      hip: v(41, 66), chest: v(44, 50), head: v(48, 41.2), footF: v(63, 75), footB: v(19.5, 75),
      handF: v(64.5, 67.5), handB: v(17.5, 67.5), rF: 7.6, rB: 7.2, cape: v(9.5, 56), visor: 2, charge: 1,
      wScale: 1.14, pScale: 0.94, armsOnTop: true, armPrefF: v(-0.9, 0.2), armPrefB: v(-0.9, 0.2),
      fxAfter: fxStompHit,
    }),
    // 3 heavy recover: rising, fists dragging off the floor, dust settling
    mk({
      hip: v(41, 60), chest: v(42, 38.5), head: v(45.5, 29.2), footF: v(57, 75), footB: v(24.5, 75),
      handF: v(62, 59.5), handB: v(24.5, 59), rF: 7.4, rB: 6.6, cape: v(12, 68), visor: 1,
      fxAfter: fxStompRecover,
    }),
  ],
  wardenToll: [
    // 0 deep gather / crouch: sinks low, gauntlets drawn in by the knees, embers drifting in
    mk({
      hip: v(40.5, 60.5), chest: v(40, 39.5), head: v(44, 30.8), footF: v(55, 75), footB: v(23, 75),
      handF: v(56.5, 62.5), handB: v(24, 62), rF: 7.4, rB: 6.8, cape: v(13, 69.5), visor: 2, charge: 1,
      wScale: 1.07, pScale: 0.96, armPrefF: v(-1, 0.1), armPrefB: v(-1, 0.1),
      fxAfter: fxTollGather,
    }),
    // 1 winds up: both gauntlets hoisted high inside glowing ember/gold charge rings
    mk({
      hip: v(40, 55), chest: v(39.5, 31), head: v(43, 22.2), footF: v(53, 75), footB: v(26, 75),
      handF: v(58, 16.5), handB: v(27, 17.5), rF: 7.4, rB: 6.8, cape: v(11.5, 62), visor: 2, charge: 2,
      armsOnTop: true, armPrefF: v(-1, 0.3), armPrefB: v(-1, 0.3),
      fxBefore: fxTollChargeBefore, fxAfter: fxTollChargeAfter,
    }),
    // 2 drives both gauntlets into the floor at the centre front
    mk({
      hip: v(41.5, 64.5), chest: v(44.5, 49), head: v(48.5, 40.2), footF: v(61, 75), footB: v(22, 75),
      handF: v(56, 67.4), handB: v(38.5, 67.6), rF: 7.6, rB: 7.2, cape: v(10, 58), visor: 2, charge: 2,
      wScale: 1.12, pScale: 0.94, armsOnTop: true, armPrefF: v(-1, 0.15), armPrefB: v(-1, 0.15),
      fxAfter: fxTollDrive,
    }),
    // 3 huge golden-embers ring shockwave radiating from the ground (low, wide silhouette)
    mk({
      hip: v(41.5, 66.5), chest: v(43.5, 52.5), head: v(47, 44.2), footF: v(62, 75), footB: v(20, 75),
      handF: v(55.5, 68), handB: v(34, 68), rF: 7.4, rB: 7.0, cape: v(10, 58), visor: 2, charge: 2,
      wScale: 1.25, pScale: 0.96, armsOnTop: true, armPrefF: v(-1, 0.2), armPrefB: v(-1, 0.2),
      fxBefore: fxTollRingBack, fxAfter: fxTollRingFront,
    }),
    // 4 settle / recover: rising back up while the ring fades into embers and dust
    mk({
      hip: v(41, 60), chest: v(42, 39), head: v(45.5, 29.8), footF: v(57, 75), footB: v(25, 75),
      handF: v(61, 58.5), handB: v(27, 58), rF: 7.4, rB: 6.6, cape: v(12, 68), visor: 1, charge: 1,
      fxAfter: fxTollSettle,
    }),
  ],
  broken: [
    // 0 poise broken: kneeling heap, shoulders slumped, gauntlets planted, helm hung, cape pooled
    mk({
      hip: v(41, 64), chest: v(42, 48), head: v(49, 42.2), footF: v(57, 75), footB: v(23, 71.5),
      bootB: v(0.92, 0.38),
      handF: v(57.5, 68), handB: v(26.5, 67.5), rF: 7.4, rB: 6.6, cape: v(10.5, 72),
      visor: 0, slump: 3.2, armPrefF: v(-1, 0.2), armPrefB: v(-1, 0.2),
      fxAfter: (b, pal) => { fxDizzy(b, pal, -0.4); },
    }),
    // 1 flicker: slight sway, visor stutters, motes orbit on
    mk({
      hip: v(41, 64), chest: v(43, 49), head: v(50, 43.2), footF: v(57, 75), footB: v(23, 71.5),
      bootB: v(0.92, 0.38),
      handF: v(58, 68.5), handB: v(27, 68), rF: 7.2, rB: 6.4, cape: v(9.5, 72.5),
      visor: 1, slump: 2.6, armPrefF: v(-1, 0.2), armPrefB: v(-1, 0.2),
      fxAfter: (b, pal) => { fxDizzy(b, pal, 0.65); speedTick(b, 49, 28, 53.5, 26.2, AMBER, 1.3); },
    }),
  ],
};

const ANIMS: PixelAnim[] = [
  'idle', 'walk', 'run', 'jump', 'fall', 'land', 'hurt', 'launched', 'down', 'getup',
  'death', 'swing', 'faultLine', 'stomp', 'wardenToll', 'broken',
];

export const gildedArt: CharacterArtModule = {
  variants: ['gilded', 'warden_iron'] as SpriteVariant[],
  anims: ANIMS,
  heights: { gilded: 108, warden_iron: 110 },
  draw(variant, anim, frame, rim) {
    const list = POSES[anim] ?? POSES.idle!;
    const p = list[clamp(Math.round(frame), 0, list.length - 1)]!;
    const pal = PALS[variant] ?? GILDED;
    return drawPose(p, pal, rim);
  },
};
