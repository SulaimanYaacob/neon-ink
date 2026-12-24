/**
 * Code-drawn character rig textures for NEON INK.
 *
 * Readability first: every fighter is designed as a flat, iconic silhouette
 * (head, torso, two separated arms, two directional legs) with ONE signature
 * prop, one accent colour and one clean ink outline. Back limbs are baked in a
 * darker shade so arms/legs never merge with the torso in either renderer.
 */
import type Phaser from 'phaser';
import type { EntityKind } from './combat';

export type RigPartName = 'armUpper' | 'armLower' | 'legUpper' | 'legLower' | 'torso' | 'head' | 'accessory' | 'back' | 'weapon';

export interface RigMeta {
  armUpper: number;
  armLower: number;
  legUpper: number;
  legLower: number;
  torsoH: number;
  armW: number;
  legW: number;
  shoulderDrop: number;
  /** Horizontal offset of each shoulder from the spine, roughly the torso edge. */
  shoulderX: number;
  headSize: number;
}

/** Distinct proportion families: medium hero, squat brute, tall runner, hunched thrower, boss. */
export const RIG_META: Record<EntityKind, RigMeta> = {
  rin: { armUpper: 22, armLower: 23, legUpper: 24, legLower: 26, torsoH: 42, armW: 14, legW: 16, shoulderDrop: 7, shoulderX: 15, headSize: 32 },
  dull: { armUpper: 24, armLower: 22, legUpper: 19, legLower: 20, torsoH: 40, armW: 21, legW: 22, shoulderDrop: 9, shoulderX: 25, headSize: 37 },
  rusher: { armUpper: 24, armLower: 25, legUpper: 27, legLower: 30, torsoH: 42, armW: 13, legW: 15, shoulderDrop: 5, shoulderX: 13, headSize: 30 },
  spitter: { armUpper: 25, armLower: 26, legUpper: 22, legLower: 24, torsoH: 41, armW: 14, legW: 16, shoulderDrop: 8, shoulderX: 19, headSize: 33 },
  gilded: { armUpper: 26, armLower: 24, legUpper: 22, legLower: 23, torsoH: 45, armW: 24, legW: 24, shoulderDrop: 10, shoulderX: 26, headSize: 39 },
  neon_rusher: { armUpper: 25, armLower: 26, legUpper: 28, legLower: 31, torsoH: 42, armW: 13, legW: 15, shoulderDrop: 6, shoulderX: 13, headSize: 31 },
  curator: { armUpper: 35, armLower: 37, legUpper: 34, legLower: 34, torsoH: 62, armW: 24, legW: 28, shoulderDrop: 12, shoulderX: 23, headSize: 46 },
};

export const RIG_PARTS: Record<EntityKind, RigPartName[]> = {
  rin: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head', 'accessory'],
  dull: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head'],
  rusher: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head'],
  spitter: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head', 'back'],
  gilded: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head'],
  neon_rusher: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head', 'accessory'],
  curator: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head', 'back', 'weapon'],
};

/** Exact texture sizes for parts whose pivot is not centred (top-anchored scarves, coat, roller). */
export const PART_ANCHORS = {
  rinAccessory: [40, 62] as const,
  neonRusherAccessory: [46, 74] as const,
  curatorBack: [106, 94] as const,
  curatorWeapon: [64, 132] as const,
} as const;

// ── colors ─────────────────────────────────────────────────────────────────

const OUT = '#080c17';
const PAPER = '#f1ece2';
const INK = '#101528';

interface RigStyle {
  skin: string;
  faceDark: string;
  hair: string;        // hair, hood or helmet
  jacket: string;
  jacketShade: string;
  sleeve: string;
  forearm: string;
  hand: string;
  cuff?: string;
  pants: string;
  pantsDark: string;
  boots: string;
  sole: string;
  accent: string;      // the character's single neon identity colour
  visor: string;
  collar?: string;
  metal?: string;      // gold armor / trim
  chevron?: string;
}

const STYLES: Record<EntityKind, RigStyle> = {
  rin: {
    skin: '#efc6a6', faceDark: '#161a2b', hair: '#171b2a', jacket: '#58c3ce', jacketShade: '#2f7e8b',
    sleeve: '#58c3ce', forearm: '#efc6a6', hand: '#f1e4c8', pants: '#1a2236', pantsDark: '#111728',
    boots: '#e28aa5', sole: PAPER, accent: '#eb9cb5', visor: '#eb9cb5', collar: '#f1e4c8',
  },
  dull: {
    skin: '#b8c1d6', faceDark: '#0d1324', hair: '#5b6988', jacket: '#43506c', jacketShade: '#2a344e',
    sleeve: '#43506c', forearm: '#3a4560', hand: '#1b2238', pants: '#2b344c', pantsDark: '#1b2238',
    boots: '#212940', sole: '#e58fa8', accent: '#e58fa8', visor: '#e58fa8',
  },
  rusher: {
    skin: '#efc3a1', faceDark: '#14192b', hair: '#e697ad', jacket: '#c97892', jacketShade: '#8b4a62',
    sleeve: '#c97892', forearm: '#c97892', hand: '#f1e4c8', cuff: '#9ce6ff', pants: '#1a2137', pantsDark: '#101528',
    boots: '#222a43', sole: '#9ce6ff', accent: '#9ce6ff', visor: '#9ce6ff', chevron: '#9ce6ff',
  },
  spitter: {
    skin: '#d7dccd', faceDark: '#0f1f24', hair: '#438c87', jacket: '#33716d', jacketShade: '#214c4b',
    sleeve: '#33716d', forearm: '#33716d', hand: '#a8dcc4', pants: '#263146', pantsDark: '#192134',
    boots: '#2c3850', sole: '#a8dcc4', accent: '#a8dcc4', visor: '#a8dcc4',
  },
  gilded: {
    skin: '#d9d3c4', faceDark: '#17142a', hair: '#d8b36d', jacket: '#b58f4f', jacketShade: '#7d6032',
    sleeve: '#b58f4f', forearm: '#b58f4f', hand: '#20243a', pants: '#3a2f4d', pantsDark: '#251f36',
    boots: '#272038', sole: '#f2d79a', accent: '#f2d79a', visor: '#eb9cb5', metal: '#e8cd8f', chevron: '#eb9cb5',
  },
  neon_rusher: {
    skin: '#efc3a1', faceDark: '#10162a', hair: '#9ce6ff', jacket: '#283352', jacketShade: '#141b30',
    sleeve: '#283352', forearm: '#283352', hand: '#9ce6ff', pants: '#171f35', pantsDark: '#0d1324',
    boots: '#9ce6ff', sole: PAPER, accent: '#9ce6ff', visor: '#9ce6ff', chevron: '#9ce6ff',
  },
  curator: {
    skin: PAPER, faceDark: '#181128', hair: '#4b3a6c', jacket: '#4b3a6c', jacketShade: '#2d2248',
    sleeve: '#4b3a6c', forearm: '#4b3a6c', hand: PAPER, cuff: '#f2d79a', pants: '#221b37', pantsDark: '#151024',
    boots: '#1a142c', sole: '#f2d79a', accent: '#eb9cb5', visor: '#eb9cb5', metal: '#f2d79a', chevron: '#eb9cb5',
  },
};

// ── canvas helpers ─────────────────────────────────────────────────────────

const RES = 2;
const PAD_Y = 6;
const LIMB_EXTRA = 20;
const LINE = 3.2;

type Ctx = CanvasRenderingContext2D;

function makePart(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx, w: number, h: number) => void): void {
  if (scene.textures.exists(key)) return;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * RES);
  canvas.height = Math.ceil(h * RES);
  const c = canvas.getContext('2d')!;
  c.scale(RES, RES);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  draw(c, w, h);
  scene.textures.addCanvas(key, canvas);
}

export function rigTex(kind: EntityKind, part: RigPartName): string {
  return `rig_${kind}_${part}`;
}

/** Darker baked variant for the far arm/leg so silhouettes separate even in Canvas fallback. */
export function rigTexBack(kind: EntityKind, part: 'armUpper' | 'armLower' | 'legUpper' | 'legLower'): string {
  return `rig_${kind}_${part}_back`;
}

function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number | [number, number, number, number]): void {
  const rad = Array.isArray(r) ? r : [r, r, r, r];
  let [tl, tr, br, bl] = rad as [number, number, number, number];
  const k = Math.min(Math.abs(w) / 2, Math.abs(h) / 2);
  tl = Math.min(tl, k); tr = Math.min(tr, k); br = Math.min(br, k); bl = Math.min(bl, k);
  c.beginPath();
  c.moveTo(x + tl, y);
  c.lineTo(x + w - tr, y);
  c.quadraticCurveTo(x + w, y, x + w, y + tr);
  c.lineTo(x + w, y + h - br);
  c.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  c.lineTo(x + bl, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - bl);
  c.lineTo(x, y + tl);
  c.quadraticCurveTo(x, y, x + tl, y);
  c.closePath();
}

function stroke(c: Ctx): void {
  c.strokeStyle = OUT;
  c.lineWidth = LINE;
  c.stroke();
}

function paint(c: Ctx, fill: string): void {
  c.fillStyle = fill;
  c.fill();
  stroke(c);
}

function circle(c: Ctx, x: number, y: number, r: number, fill: string): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  paint(c, fill);
}

function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, outline = false): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (outline) stroke(c);
}

function polyPath(c: Ctx, pts: Array<[number, number]>): void {
  c.beginPath();
  c.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i]![0], pts[i]![1]);
  c.closePath();
}

function poly(c: Ctx, pts: Array<[number, number]>, fill: string, outline = true): void {
  polyPath(c, pts);
  c.fillStyle = fill;
  c.fill();
  if (outline) stroke(c);
}

function bar(c: Ctx, x: number, y: number, w: number, h: number, fill: string, outline = false): void {
  rr(c, x, y, w, h, Math.min(w, h) / 2);
  c.fillStyle = fill;
  c.fill();
  if (outline) stroke(c);
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Mix a hex colour toward the ink outline (used only for baked back limbs / flat shade facets). */
function shade(hex: string, t: number): string {
  const [r, g, b] = hexToRgb(hex);
  const [ir, ig, ib] = hexToRgb(OUT);
  const m = (a: number, b2: number): number => Math.round(a + (b2 - a) * t);
  const to2 = (v: number): string => v.toString(16).padStart(2, '0');
  return `#${to2(m(r, ir))}${to2(m(g, ig))}${to2(m(b, ib))}`;
}

// ── limbs ──────────────────────────────────────────────────────────────────

function drawArmUpper(scene: Phaser.Scene, kind: EntityKind, s: RigStyle, w: number, len: number, back: boolean): void {
  const sleeve = back ? shade(s.sleeve, 0.3) : s.sleeve;
  makePart(scene, back ? rigTexBack(kind, 'armUpper') : rigTex(kind, 'armUpper'), w + 12, len + LIMB_EXTRA, (c, W) => {
    rr(c, W / 2 - w / 2, PAD_Y, w, len + 2, w * 0.46);
    paint(c, sleeve);
  });
}

interface ArmLowerOpts {
  fistScale?: number;
  gauntlet?: boolean;
}

function drawArmLower(scene: Phaser.Scene, kind: EntityKind, s: RigStyle, w: number, len: number, back: boolean, opts: ArmLowerOpts = {}): void {
  const H = len + LIMB_EXTRA + 4;
  const W = w + 30;
  const forearm = back ? shade(s.forearm, 0.28) : s.forearm;
  const hand = back ? shade(s.hand, 0.28) : s.hand;
  const cuff = s.cuff ? (back ? shade(s.cuff, 0.26) : s.cuff) : null;
  const fistScale = opts.fistScale ?? 1;
  makePart(scene, back ? rigTexBack(kind, 'armLower') : rigTex(kind, 'armLower'), W, H, (c) => {
    const cx = W / 2;
    if (opts.gauntlet) {
      // one oversized armored forearm block
      const gw = w + 9;
      const gt = PAD_Y + len * 0.1;
      const gh = len * 0.8;
      const armor = s.metal ?? s.jacket;
      rr(c, cx - gw / 2, gt, gw, gh, gw * 0.26);
      paint(c, back ? shade(armor, 0.28) : armor);
      c.save();
      rr(c, cx - gw / 2, gt, gw, gh, gw * 0.26);
      c.clip();
      c.fillStyle = shade(armor, back ? 0.42 : 0.24);
      c.fillRect(cx - gw / 2, gt, gw * 0.34, gh);
      c.restore();
      rr(c, cx - gw / 2, gt, gw, gh, gw * 0.26);
      stroke(c);
    } else {
      const fw = w - 4;
      rr(c, cx - fw / 2, PAD_Y, fw, len - 2, fw * 0.46);
      paint(c, forearm);
      if (cuff) {
        const bandY = PAD_Y + (len - 2) * 0.7;
        c.save();
        rr(c, cx - fw / 2, PAD_Y, fw, len - 2, fw * 0.46);
        c.clip();
        c.fillStyle = cuff;
        c.fillRect(cx - fw / 2, bandY, fw, 7);
        c.restore();
        rr(c, cx - fw / 2, PAD_Y, fw, len - 2, fw * 0.46);
        stroke(c);
      }
    }
    const fr = w * 0.54 * fistScale;
    circle(c, cx + 1.5, H - fr - 2, fr, hand);
  });
}

function drawLegUpper(scene: Phaser.Scene, kind: EntityKind, s: RigStyle, w: number, len: number, back: boolean): void {
  const fill = back ? shade(s.pants, 0.3) : s.pants;
  makePart(scene, back ? rigTexBack(kind, 'legUpper') : rigTex(kind, 'legUpper'), w + 12, len + LIMB_EXTRA, (c, W) => {
    rr(c, W / 2 - w / 2, PAD_Y, w, len + 4, w * 0.44);
    paint(c, fill);
  });
}

function bootPath(c: Ctx, cx: number, w: number, by: number, bottom: number, toe: number): void {
  const l = cx - w / 2 - 1;
  const r = cx + w / 2;
  const tip = r + toe;
  c.beginPath();
  c.moveTo(l, by);
  c.lineTo(r, by);
  c.lineTo(r + 1, by + 9);
  c.quadraticCurveTo(tip, by + 12, tip, bottom - 8);
  c.quadraticCurveTo(tip, bottom, tip - 5, bottom);
  c.lineTo(l + 2, bottom);
  c.quadraticCurveTo(l, bottom, l, bottom - 3);
  c.closePath();
}

function drawLegLower(scene: Phaser.Scene, kind: EntityKind, s: RigStyle, w: number, len: number, back: boolean): void {
  const H = len + LIMB_EXTRA + 2;
  const shin = back ? shade(s.pantsDark, 0.24) : s.pantsDark;
  const boots = back ? shade(s.boots, 0.3) : s.boots;
  const sole = back ? shade(s.sole, 0.2) : s.sole;
  makePart(scene, back ? rigTexBack(kind, 'legLower') : rigTex(kind, 'legLower'), w + 26, H, (c, W) => {
    const cx = W / 2;
    // shin
    const sw = w - 4;
    rr(c, cx - sw / 2, PAD_Y, sw, len * 0.48 + 6, sw * 0.44);
    paint(c, shin);
    // directional boot: shaft + foot extending toward +x (forward)
    const by = PAD_Y + len * 0.42;
    const bottom = H - 4;
    const toe = Math.min(9, Math.max(6, w * 0.38));
    bootPath(c, cx, w, by, bottom, toe);
    c.fillStyle = boots;
    c.fill();
    c.save();
    bootPath(c, cx, w, by, bottom, toe);
    c.clip();
    c.fillStyle = sole;
    c.fillRect(cx - w / 2 - 4, bottom - 6, w + toe + 10, 8);
    c.restore();
    bootPath(c, cx, w, by, bottom, toe);
    stroke(c);
  });
}

// ── torsos ─────────────────────────────────────────────────────────────────

interface TorsoGeom {
  cx: number;
  top: number;
  bottom: number;
  shW: number;
  waistW: number;
  W: number;
  H: number;
}

interface TorsoCfg {
  shW: number;
  waistW: number;
  deco?: (c: Ctx, g: TorsoGeom) => void;
  pauldrons?: boolean;
}

function torsoPath(c: Ctx, g: TorsoGeom): void {
  const { cx, top, bottom, shW, waistW } = g;
  const inset = Math.min(10, shW * 0.36);
  const hem = 5;
  c.beginPath();
  c.moveTo(cx - shW + inset, top);
  c.lineTo(cx + shW - inset, top);
  c.quadraticCurveTo(cx + shW, top, cx + shW, top + 9);
  c.lineTo(cx + waistW + 1, bottom - hem);
  c.quadraticCurveTo(cx + waistW + 1, bottom, cx + waistW - 7, bottom);
  c.lineTo(cx - waistW + 7, bottom);
  c.quadraticCurveTo(cx - waistW - 1, bottom, cx - waistW - 1, bottom - hem);
  c.lineTo(cx - shW, top + 9);
  c.quadraticCurveTo(cx - shW, top, cx - shW + inset, top);
  c.closePath();
}

function drawPlate(c: Ctx, pts: Array<[number, number]>, facet: Array<[number, number]>, fill: string, facetFill: string): void {
  poly(c, pts, fill, false);
  poly(c, facet, facetFill, false);
  polyPath(c, pts);
  stroke(c);
}

function drawPauldrons(c: Ctx, g: TorsoGeom, s: RigStyle): void {
  const { cx, top, shW } = g;
  const col = s.metal ?? '#e8cd8f';
  const facet = shade(col, 0.26);
  // angular, flared shoulder armor — the Gilded Dull silhouette hook
  drawPlate(
    c,
    [[cx - shW - 13, top + 10], [cx - shW - 1, top - 4], [cx - shW + 14, top + 1], [cx - shW + 17, top + 13], [cx - shW + 8, top + 22], [cx - shW - 8, top + 20]],
    [[cx - shW - 8, top + 11], [cx - shW + 1, top + 4], [cx - shW + 10, top + 7], [cx - shW + 1, top + 13]],
    col, facet,
  );
  drawPlate(
    c,
    [[cx + shW + 13, top + 10], [cx + shW + 1, top - 4], [cx + shW - 14, top + 1], [cx + shW - 17, top + 13], [cx + shW - 8, top + 22], [cx + shW + 8, top + 20]],
    [[cx + shW + 8, top + 11], [cx + shW - 1, top + 4], [cx + shW - 10, top + 7], [cx + shW - 1, top + 13]],
    col, facet,
  );
}

function drawTorso(scene: Phaser.Scene, kind: EntityKind, meta: RigMeta, s: RigStyle, cfg: TorsoCfg): void {
  const W = meta.legW * 2 + 62;
  const H = meta.torsoH + 26;
  const g: TorsoGeom = { cx: W / 2, top: 10, bottom: H - 8, shW: cfg.shW, waistW: cfg.waistW, W, H };
  makePart(scene, rigTex(kind, 'torso'), W, H, (c) => {
    // base fill
    torsoPath(c, g);
    c.fillStyle = s.jacket;
    c.fill();
    // flat shade on the back (left) side + decorations, all clipped to the jacket
    c.save();
    torsoPath(c, g);
    c.clip();
    c.fillStyle = s.jacketShade;
    c.beginPath();
    c.moveTo(g.cx - g.shW - 6, g.top - 4);
    c.lineTo(g.cx - g.shW * 0.3, g.top - 4);
    c.lineTo(g.cx - g.waistW * 0.1, g.bottom + 4);
    c.lineTo(g.cx - g.waistW - 6, g.bottom + 4);
    c.closePath();
    c.fill();
    cfg.deco?.(c, g);
    c.restore();
    // outline
    torsoPath(c, g);
    stroke(c);
    if (cfg.pauldrons) drawPauldrons(c, g, s);
  });
}

// ── heads ──────────────────────────────────────────────────────────────────

function drawHead(scene: Phaser.Scene, kind: EntityKind, meta: RigMeta, pad: number, draw: (c: Ctx, cx: number, cy: number, r: number) => void): void {
  const W = meta.headSize + pad * 2;
  const H = meta.headSize + pad * 2 + 2;
  makePart(scene, rigTex(kind, 'head'), W, H, (c) => {
    draw(c, W / 2, H / 2 + 1, meta.headSize / 2);
  });
}

function drawRinHead(scene: Phaser.Scene): void {
  const s = STYLES.rin;
  drawHead(scene, 'rin', RIG_META.rin, 17, (c, cx, cy, r) => {
    // short tied ponytail: a back tail plus a clear top knot (distinct from Rusher's sharp crest)
    poly(c, [
      [cx - r * 0.62, cy - r * 0.95], [cx - r * 1.42, cy - r * 0.78], [cx - r * 1.5, cy - r * 0.34],
      [cx - r * 0.92, cy - r * 0.42],
    ], s.hair);
    circle(c, cx - r * 0.46, cy - r * 1.18, r * 0.42, s.hair);
    // head mass
    circle(c, cx - 1, cy - 1, r * 1.0, s.hair);
    // face plane, slightly forward
    ellipse(c, cx + r * 0.24, cy + r * 0.18, r * 0.7, r * 0.78, s.skin, true);
    // swept fringe over the forehead
    poly(c, [
      [cx - r * 0.72, cy - r * 0.28], [cx - r * 0.5, cy - r * 0.86], [cx + r * 0.1, cy - r * 1.02],
      [cx + r * 0.84, cy - r * 0.54], [cx + r * 0.5, cy - r * 0.42], [cx + r * 0.02, cy - r * 0.52],
      [cx - r * 0.28, cy - r * 0.18],
    ], s.hair);
    // eye + brow: clear forward focus
    c.beginPath();
    c.ellipse(cx + r * 0.54, cy + r * 0.1, r * 0.14, r * 0.2, 0, 0, Math.PI * 2);
    c.fillStyle = INK;
    c.fill();
    poly(c, [[cx + r * 0.28, cy - r * 0.22], [cx + r * 0.8, cy - r * 0.16], [cx + r * 0.78, cy - r * 0.05], [cx + r * 0.3, cy - r * 0.1]], INK, false);
  });
}

function drawDullHead(scene: Phaser.Scene, kind: 'dull' | 'gilded'): void {
  const s = STYLES[kind];
  drawHead(scene, kind, RIG_META[kind], 17, (c, cx, cy, r) => {
    if (kind === 'gilded') {
      // raised gold helmet crest sits behind the hood — elite hook
      const crest = s.metal ?? s.hair;
      poly(c, [[cx - r * 0.78, cy - r * 0.8], [cx - r * 0.28, cy - r * 1.52], [cx + r * 0.34, cy - r * 0.86], [cx + r * 0.04, cy - r * 0.66], [cx - r * 0.44, cy - r * 1.1]], crest);
    }
    // square hood with a slight peak at the back
    poly(c, [[cx - r * 0.94, cy - r * 0.88], [cx - r * 0.52, cy - r * 1.28], [cx - r * 0.04, cy - r * 1.02]], s.hair);
    rr(c, cx - r * 1.1, cy - r * 1.1, r * 2.2, r * 2.2, r * 0.72);
    paint(c, s.hair);
    // dark face opening + single visor bar
    rr(c, cx - r * 0.28, cy - r * 0.6, r * 1.22, r * 1.24, r * 0.4);
    c.fillStyle = s.faceDark;
    c.fill();
    bar(c, cx + r * 0.08, cy - r * 0.2, r * 0.8, r * 0.32, s.visor);
  });
}

function drawRusherHead(scene: Phaser.Scene, kind: 'rusher' | 'neon_rusher'): void {
  const s = STYLES[kind];
  const neon = kind === 'neon_rusher';
  drawHead(scene, kind, RIG_META[kind], 17, (c, cx, cy, r) => {
    const tip = neon ? 1.82 : 1.64;
    const lift = neon ? 1.52 : 1.42;
    // swept-back crest: two long points = runner silhouette
    poly(c, [[cx - r * 0.6, cy - r * 0.38], [cx - r * tip, cy - r * 0.48], [cx - r * (tip - 0.38), cy - r * 0.02], [cx - r * 0.66, cy + r * 0.16]], s.hair);
    poly(c, [[cx - r * 0.2, cy - r * 0.8], [cx - r * tip, cy - r * lift], [cx - r * (tip - 0.38), cy - r * 0.66], [cx - r * 0.7, cy - r * 0.28]], s.hair);
    circle(c, cx - 1, cy - 1, r * 0.98, s.hair);
    // face plane
    ellipse(c, cx + r * 0.18, cy + r * 0.16, r * 0.68, r * 0.78, s.skin, true);
    // swept fringe
    poly(c, [
      [cx - r * 0.76, cy - r * 0.34], [cx - r * 0.4, cy - r * 0.94], [cx + r * 0.42, cy - r * 0.84],
      [cx + r * 0.8, cy - r * 0.42], [cx + r * 0.14, cy - r * 0.5], [cx - r * 0.2, cy - r * 0.14],
    ], s.hair);
    // framed visor
    bar(c, cx - r * 0.06, cy - r * 0.3, r * 0.96, r * 0.42, INK);
    bar(c, cx + r * 0.06, cy - r * 0.2, r * 0.68, r * 0.22, s.visor);
    // small determined mouth
    bar(c, cx + r * 0.3, cy + r * 0.44, r * 0.3, 2.2, INK);
  });
}

function drawSpitterHead(scene: Phaser.Scene): void {
  const s = STYLES.spitter;
  drawHead(scene, 'spitter', RIG_META.spitter, 17, (c, cx, cy, r) => {
    // pointed hood peak
    poly(c, [[cx - r * 0.72, cy - r * 0.8], [cx - r * 0.42, cy - r * 1.36], [cx - r * 0.02, cy - r * 0.98]], s.hair);
    circle(c, cx - 1, cy - 1, r * 1.04, s.hair);
    // big paper mask with two mint eye holes
    ellipse(c, cx + r * 0.22, cy + r * 0.12, r * 0.72, r * 0.86, PAPER, true);
    circle(c, cx + r * 0.02, cy + r * 0.02, r * 0.19, s.visor);
    circle(c, cx + r * 0.62, cy + r * 0.02, r * 0.19, s.visor);
    bar(c, cx + r * 0.2, cy + r * 0.48, r * 0.42, r * 0.16, s.faceDark);
  });
}

function drawCuratorHead(scene: Phaser.Scene): void {
  const s = STYLES.curator;
  drawHead(scene, 'curator', RIG_META.curator, 26, (c, cx, cy, r) => {
    // exclusive halo ring behind the hood
    c.beginPath();
    c.arc(cx, cy, r * 1.34, 0, Math.PI * 2);
    c.strokeStyle = s.metal ?? '#f2d79a';
    c.lineWidth = 5;
    c.stroke();
    // hood
    circle(c, cx, cy, r * 1.02, s.hair);
    // tall ivory mask + one rose eye slit
    ellipse(c, cx + r * 0.12, cy + r * 0.1, r * 0.64, r * 0.9, PAPER, true);
    bar(c, cx - r * 0.12, cy - r * 0.3, r * 0.76, r * 0.2, s.visor);
  });
}

// ── per-character generation ───────────────────────────────────────────────

function drawLimbs(scene: Phaser.Scene, kind: EntityKind, s: RigStyle, opts: { gauntlet?: boolean; fistScale?: number } = {}): void {
  const m = RIG_META[kind];
  for (const back of [false, true]) {
    drawArmUpper(scene, kind, s, m.armW, m.armUpper, back);
    drawArmLower(scene, kind, s, m.armW, m.armLower, back, opts);
    drawLegUpper(scene, kind, s, m.legW, m.legUpper, back);
    drawLegLower(scene, kind, s, m.legW, m.legLower, back);
  }
}

function genRin(scene: Phaser.Scene): void {
  const s = STYLES.rin; const m = RIG_META.rin;
  drawLimbs(scene, 'rin', s, { fistScale: 1.04 });
  drawTorso(scene, 'rin', m, s, {
    shW: 27, waistW: 18,
    deco: (c, g) => {
      // cream crew collar peeking forward + darker ribbed hem (no decorative stripe)
      poly(c, [[g.cx + 1, g.top - 2], [g.cx + 22, g.top], [g.cx + 18, g.top + 9], [g.cx + 6, g.top + 7]], s.collar ?? PAPER, false);
      c.fillStyle = s.jacketShade;
      c.fillRect(g.cx - g.shW - 4, g.bottom - 6, g.shW * 2 + 8, 7);
    },
  });
  drawRinHead(scene);
  // scarf: one sand ribbon + shorter tail hanging down her back
  const [W, H] = PART_ANCHORS.rinAccessory;
  const sand = '#ecd2a2';
  makePart(scene, rigTex('rin', 'accessory'), W, H, (c) => {
    const cx = W / 2;
    poly(c, [[cx - 5, 9], [cx + 5, 10], [cx - 2, 26], [cx - 8, 42], [cx - 17, 36], [cx - 10, 21]], shade(sand, 0.2));
    poly(c, [[cx - 1, 8], [cx + 9, 10], [cx + 3, 26], [cx - 3, 44], [cx - 11, 58], [cx - 17, 49], [cx - 10, 31], [cx - 9, 16]], sand);
    rr(c, cx - 8, 5, 17, 9, 4);
    paint(c, sand);
  });
}

function genDullShared(scene: Phaser.Scene, kind: 'dull' | 'gilded'): void {
  const s = STYLES[kind]; const m = RIG_META[kind];
  if (kind === 'dull') {
    drawLimbs(scene, 'dull', s, { fistScale: 1.06 });
    drawTorso(scene, 'dull', m, s, { shW: 37, waistW: 30 });
    drawDullHead(scene, 'dull');
  } else {
    drawLimbs(scene, 'gilded', s, { gauntlet: true, fistScale: 1.06 });
    drawTorso(scene, 'gilded', m, s, { shW: 37, waistW: 29, pauldrons: true });
    drawDullHead(scene, 'gilded');
  }
}

function genRusherShared(scene: Phaser.Scene, kind: 'rusher' | 'neon_rusher'): void {
  const s = STYLES[kind]; const m = RIG_META[kind];
  const neon = kind === 'neon_rusher';
  drawLimbs(scene, kind, s, { fistScale: neon ? 1.02 : 1.0 });
  drawTorso(scene, kind, m, s, {
    shW: neon ? 24.5 : 24, waistW: 15,
    deco: (c, g) => {
      if (neon) {
        // mint lightning chevron across the chest
        poly(c, [
          [g.cx - 10, g.top + 24], [g.cx + 2, g.top + 14], [g.cx + 24, g.top + 17], [g.cx + 12, g.top + 25],
          [g.cx + 24, g.top + 33], [g.cx + 2, g.top + 30], [g.cx + 8, g.top + 25],
        ], s.chevron ?? s.accent, false);
      } else {
        // thin cyan zipper line down the front
        c.fillStyle = s.chevron ?? s.accent;
        c.fillRect(g.cx + 9, g.top + 8, 2.6, g.bottom - g.top - 4);
      }
    },
  });
  drawRusherHead(scene, kind);
  if (neon) {
    // long mint scarf streaming behind — the Neon Rusher silhouette hook
    const [W, H] = PART_ANCHORS.neonRusherAccessory;
    const mint = s.accent;
    makePart(scene, rigTex('neon_rusher', 'accessory'), W, H, (c) => {
      const cx = W / 2;
      poly(c, [[cx - 3, 9], [cx + 9, 10], [cx + 1, 32], [cx - 7, 52], [cx - 17, 46], [cx - 9, 24]], shade(mint, 0.24));
      poly(c, [[cx - 1, 8], [cx + 12, 10], [cx + 7, 30], [cx + 3, 54], [cx - 7, 70], [cx - 15, 62], [cx - 7, 42], [cx - 7, 18]], mint);
      rr(c, cx - 9, 5, 19, 9, 4);
      paint(c, mint);
    });
  }
}

function genSpitter(scene: Phaser.Scene): void {
  const s = STYLES.spitter; const m = RIG_META.spitter;
  drawLimbs(scene, 'spitter', s, { fistScale: 1.02 });
  drawTorso(scene, 'spitter', m, s, {
    shW: 29, waistW: 22,
    deco: (c, g) => {
      // diagonal tank strap tying the backpack into the silhouette
      poly(c, [[g.cx + 13, g.top - 2], [g.cx + 20, g.top - 2], [g.cx - 5, g.bottom + 2], [g.cx - 12, g.bottom + 2]], s.accent, false);
    },
  });
  drawSpitterHead(scene);
  // the tank: big rounded mint canister bulging behind the torso
  makePart(scene, rigTex('spitter', 'back'), 56, 64, (c, W, H) => {
    const cx = W / 2;
    rr(c, cx - 17, 9, 34, 49, 15);
    paint(c, s.accent);
    c.save();
    rr(c, cx - 17, 9, 34, 49, 15);
    c.clip();
    c.fillStyle = shade(s.accent, 0.24);
    c.fillRect(cx - 17, 29, 34, 6);
    c.fillRect(cx + 4, 9, 13, 49);
    c.restore();
    rr(c, cx - 17, 9, 34, 49, 15);
    stroke(c);
    rr(c, cx - 8, 4, 16, 8, 3);
    paint(c, s.faceDark);
    bar(c, cx - 4, 2, 8, 5, s.accent);
  });
}

function genCurator(scene: Phaser.Scene): void {
  const s = STYLES.curator; const m = RIG_META.curator;
  drawLimbs(scene, 'curator', s, { fistScale: 0.92 });
  drawTorso(scene, 'curator', m, s, {
    shW: 39, waistW: 25,
    deco: (c, g) => {
      // dark coat opening, rose lapel line, gold hem
      poly(c, [[g.cx + 4, g.top - 2], [g.cx + 28, g.top + 2], [g.cx + 34, g.bottom + 2], [g.cx + 10, g.bottom + 2]], s.faceDark, false);
      poly(c, [[g.cx + 2, g.top + 4], [g.cx + 8, g.top + 4], [g.cx + 16, g.bottom - 2], [g.cx + 10, g.bottom - 2]], s.accent, false);
      c.fillStyle = s.metal ?? '#f2d79a';
      c.fillRect(g.cx - g.shW - 4, g.bottom - 5, g.shW * 2 + 8, 5);
    },
  });
  drawCuratorHead(scene);
  // long split coat tails flaring behind the legs
  const [bw, bh] = PART_ANCHORS.curatorBack;
  makePart(scene, rigTex('curator', 'back'), bw, bh, (c) => {
    const cx = bw / 2;
    const coat: Array<[number, number]> = [
      [cx - 16, 8], [cx + 18, 8], [cx + 38, 84], [cx + 20, 82], [cx + 8, 62], [cx - 6, 92], [cx - 34, 86], [cx - 26, 46],
    ];
    poly(c, coat, s.jacketShade, false);
    c.save();
    polyPath(c, coat);
    c.clip();
    // rose lining flash on the front tail
    poly(c, [[cx + 16, 42], [cx + 28, 82], [cx + 17, 80], [cx + 8, 48]], s.accent, false);
    c.restore();
    polyPath(c, coat);
    stroke(c);
  });
  // paint roller: dark handle, gold ferrule, big flat rose roller
  const [ww, wh] = PART_ANCHORS.curatorWeapon;
  makePart(scene, rigTex('curator', 'weapon'), ww, wh, (c) => {
    const cx = ww / 2;
    rr(c, cx - 3.5, 8, 7, 92, 3.5);
    paint(c, s.faceDark);
    bar(c, cx - 7, 28, 14, 7, s.metal ?? '#f2d79a', true);
    rr(c, 5, 98, ww - 10, 26, 10);
    paint(c, s.accent);
    c.save();
    rr(c, 5, 98, ww - 10, 26, 10);
    c.clip();
    c.fillStyle = shade(s.accent, 0.22);
    c.fillRect(5, 117, ww - 10, 8);
    c.restore();
    rr(c, 5, 98, ww - 10, 26, 10);
    stroke(c);
  });
}

// ── public API ─────────────────────────────────────────────────────────────

let generated = false;

export function ensureRigTextures(scene: Phaser.Scene): void {
  if (generated) return;
  generated = true;
  genRin(scene);
  genDullShared(scene, 'dull');
  genDullShared(scene, 'gilded');
  genRusherShared(scene, 'rusher');
  genRusherShared(scene, 'neon_rusher');
  genSpitter(scene);
  genCurator(scene);

  // shared soft shadow
  makePart(scene, 'fx_shadow', 96, 36, (c, W, H) => {
    const g = c.createRadialGradient(W / 2, H / 2, 2, W / 2, H / 2, W / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.55)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(W / 2, H / 2, W / 2, H / 2, 0, 0, Math.PI * 2); c.fill();
  });
}

export function resetRigTextureCache(): void {
  generated = false;
}
