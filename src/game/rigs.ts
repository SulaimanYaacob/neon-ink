/**
 * Code-drawn character rig textures ("Neon Ink" style).
 * Every fighter is assembled from hand-drawn (in code) vector part textures,
 * rendered once at boot at 2x resolution and animated as a puppet rig.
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
  headSize: number;
}

export const RIG_META: Record<EntityKind, RigMeta> = {
  rin: { armUpper: 23, armLower: 24, legUpper: 24, legLower: 26, torsoH: 42, armW: 15, legW: 18, shoulderDrop: 7, headSize: 34 },
  dull: { armUpper: 24, armLower: 23, legUpper: 22, legLower: 24, torsoH: 44, armW: 19, legW: 21, shoulderDrop: 8, headSize: 36 },
  rusher: { armUpper: 22, armLower: 23, legUpper: 24, legLower: 27, torsoH: 39, armW: 14, legW: 16, shoulderDrop: 6, headSize: 31 },
  spitter: { armUpper: 26, armLower: 27, legUpper: 23, legLower: 25, torsoH: 42, armW: 14, legW: 16, shoulderDrop: 7, headSize: 33 },
  gilded: { armUpper: 25, armLower: 25, legUpper: 25, legLower: 26, torsoH: 47, armW: 22, legW: 23, shoulderDrop: 9, headSize: 38 },
  neon_rusher: { armUpper: 23, armLower: 24, legUpper: 25, legLower: 28, torsoH: 40, armW: 15, legW: 17, shoulderDrop: 6, headSize: 32 },
  curator: { armUpper: 35, armLower: 37, legUpper: 34, legLower: 34, torsoH: 62, armW: 25, legW: 28, shoulderDrop: 12, headSize: 46 },
};

export const RIG_PARTS: Record<EntityKind, RigPartName[]> = {
  rin: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head', 'accessory'],
  dull: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head'],
  rusher: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head'],
  spitter: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head', 'back'],
  gilded: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head', 'accessory'],
  neon_rusher: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head'],
  curator: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head', 'back', 'weapon'],
};

// ── colors ─────────────────────────────────────────────────────────────────

const OUT = '#080812';
const P = {
  ink: '#080812', midnight: '#0b1026', indigo: '#221a4d', magenta: '#ff2e88', cyan: '#22e6ff',
  yellow: '#ffe14a', paper: '#fff4e0', green: '#63ffb0', orange: '#ff8a3d', slate: '#3b3f5c',
  steel: '#8c93b8', red: '#ff4d5e', deepPurple: '#3a1c6e', violet: '#6c4cff', white: '#ffffff',
  skin: '#f2b184', skinShade: '#c97e58', skinDark: '#8f5a44', gold: '#ffcf4a', goldDark: '#c58722',
};

interface RigStyle {
  skin: string;
  skinShade: string;
  hair: string;
  primary: string;
  primaryDark: string;
  primaryLight: string;
  sleeve: string;
  hand: string;
  cuff: string;
  pants: string;
  pantsDark: string;
  boots: string;
  sole: string;
  accent: string;
  glow: string;
  eye: string;
}

const STYLES: Record<EntityKind, RigStyle> = {
  rin: {
    skin: '#f4b58a', skinShade: '#ca7e58', hair: '#12142b', primary: '#22d9f2', primaryDark: '#0e8fb3',
    primaryLight: '#8bf4ff', sleeve: '#22d9f2', hand: '#ffe14a', cuff: '#ff2e88', pants: '#1d2050',
    pantsDark: '#101233', boots: '#ff2e88', sole: '#fff4e0', accent: '#ffe14a', glow: '#22e6ff', eye: '#12142b',
  },
  dull: {
    skin: '#969fbe', skinShade: '#6e7696', hair: '#3a3f5c', primary: '#646c93', primaryDark: '#40466a',
    primaryLight: '#a7b0d4', sleeve: '#5f6790', hand: '#4a5074', cuff: '#ff2e88', pants: '#444a6c',
    pantsDark: '#2c304e', boots: '#2c304e', sole: '#ff2e88', accent: '#ff2e88', glow: '#ff2e88', eye: '#fff4e0',
  },
  rusher: {
    skin: '#e8a678', skinShade: '#b9754d', hair: '#ff2e88', primary: '#d92677', primaryDark: '#8e124d',
    primaryLight: '#ff75b5', sleeve: '#d92677', hand: '#20233f', cuff: '#22e6ff', pants: '#181b33',
    pantsDark: '#0d0f20', boots: '#ffe14a', sole: '#fff4e0', accent: '#22e6ff', glow: '#22e6ff', eye: '#22e6ff',
  },
  spitter: {
    skin: '#b9c5b5', skinShade: '#859282', hair: '#145b55', primary: '#1b7f78', primaryDark: '#0e4d4a',
    primaryLight: '#5cd6c8', sleeve: '#1b7f78', hand: '#8ee6a8', cuff: '#63ffb0', pants: '#2a3148',
    pantsDark: '#1a1f30', boots: '#39405c', sole: '#63ffb0', accent: '#63ffb0', glow: '#63ffb0', eye: '#0b1026',
  },
  gilded: {
    skin: '#8b8ea8', skinShade: '#5f6480', hair: '#ffcf4a', primary: '#f2c14e', primaryDark: '#b07a1c',
    primaryLight: '#fff0a8', sleeve: '#f2c14e', hand: '#fff1c2', cuff: '#ff2e88', pants: '#4c3550',
    pantsDark: '#2d1e31', boots: '#31243b', sole: '#ffcf4a', accent: '#ff2e88', glow: '#ffcf4a', eye: '#fff4e0',
  },
  neon_rusher: {
    skin: '#dba07a', skinShade: '#a66c4c', hair: '#22f0a0', primary: '#1b2342', primaryDark: '#0d1226',
    primaryLight: '#394a7e', sleeve: '#1b2342', hand: '#0c1022', cuff: '#63ffb0', pants: '#14172d',
    pantsDark: '#0a0c1b', boots: '#63ffb0', sole: '#fff4e0', accent: '#63ffb0', glow: '#63ffb0', eye: '#63ffb0',
  },
  curator: {
    skin: '#f6ecd2', skinShade: '#cdbf9e', hair: '#ffcf4a', primary: '#3a1c6e', primaryDark: '#21103f',
    primaryLight: '#6b42b8', sleeve: '#3a1c6e', hand: '#f6ecd2', cuff: '#ffcf4a', pants: '#1b1230',
    pantsDark: '#100a1e', boots: '#0f0b1c', sole: '#ffcf4a', accent: '#ff2e88', glow: '#ffcf4a', eye: '#ff2e88',
  },
};

// ── canvas helpers ─────────────────────────────────────────────────────────

const RES = 2;
const PAD_Y = 6;
const LIMB_EXTRA = 20;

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

function paint(c: Ctx, fill: string | CanvasGradient, outline = OUT, lw = 3): void {
  c.fillStyle = fill;
  c.fill();
  if (lw > 0 && outline) {
    c.strokeStyle = outline;
    c.lineWidth = lw;
    c.stroke();
  }
}

function poly(c: Ctx, pts: Array<[number, number]>, fill: string, outline: string | null = null, lw = 2): void {
  c.beginPath();
  c.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i]![0], pts[i]![1]);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (outline) {
    c.strokeStyle = outline;
    c.lineWidth = lw;
    c.stroke();
  }
}

function line(c: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, lw = 2): void {
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.strokeStyle = color;
  c.lineWidth = lw;
  c.stroke();
}

// ── limb textures ──────────────────────────────────────────────────────────

function drawArmUpper(scene: Phaser.Scene, kind: EntityKind, s: RigStyle, w: number, len: number, extra?: (c: Ctx, w: number, h: number) => void): void {
  const W = w + 12;
  const H = len + LIMB_EXTRA;
  makePart(scene, rigTex(kind, 'armUpper'), W, H, (c) => {
    const cx = W / 2;
    // upper sleeve
    rr(c, cx - w / 2, PAD_Y, w, len + 6, w * 0.42);
    paint(c, s.sleeve);
    // highlight stripe
    rr(c, cx - w / 2 + 3, PAD_Y + 4, w * 0.26, len * 0.62, 3);
    c.fillStyle = s.primaryLight;
    c.globalAlpha = 0.55;
    c.fill();
    c.globalAlpha = 1;
    // cuff
    rr(c, cx - w / 2 - 0.5, PAD_Y + len - 5, w + 1, 8, 4);
    paint(c, s.cuff, OUT, 2.4);
    extra?.(c, W, H);
  });
}

function drawArmLower(scene: Phaser.Scene, kind: EntityKind, s: RigStyle, w: number, len: number, fistScale = 1, extra?: (c: Ctx, w: number, h: number) => void): void {
  const W = w + 16;
  const H = len + LIMB_EXTRA + 4;
  makePart(scene, rigTex(kind, 'armLower'), W, H, (c) => {
    const cx = W / 2;
    // forearm sleeve / wrap
    const sleeveLen = len * 0.46;
    rr(c, cx - w / 2 + 0.5, PAD_Y, w - 1, sleeveLen + 4, w * 0.4);
    paint(c, s.sleeve);
    rr(c, cx - w / 2 + 1.5, PAD_Y + sleeveLen - 5, w - 3, 7, 3);
    paint(c, s.cuff, OUT, 2.2);
    // bare forearm / glove cuff
    rr(c, cx - w / 2 + 2, PAD_Y + sleeveLen + 2, w - 4, len - sleeveLen + 2, w * 0.38);
    paint(c, s.pantsDark === '#101233' ? s.hand : s.hand);
    // big fist
    const fr = w * 0.58 * fistScale;
    c.beginPath();
    c.ellipse(cx + 1.5, H - 12, fr, fr * 0.92, 0, 0, Math.PI * 2);
    paint(c, s.hand);
    // knuckle lines
    line(c, cx - fr * 0.3, H - 16, cx - fr * 0.3, H - 9, OUT, 1.6);
    line(c, cx + fr * 0.25, H - 17, cx + fr * 0.25, H - 9, OUT, 1.6);
    // highlight
    c.beginPath();
    c.ellipse(cx - fr * 0.25, H - 17, fr * 0.28, fr * 0.16, -0.5, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.fill();
    extra?.(c, W, H);
  });
}

function drawLegUpper(scene: Phaser.Scene, kind: EntityKind, s: RigStyle, w: number, len: number, extra?: (c: Ctx, w: number, h: number) => void): void {
  const W = w + 12;
  const H = len + LIMB_EXTRA;
  makePart(scene, rigTex(kind, 'legUpper'), W, H, (c) => {
    const cx = W / 2;
    rr(c, cx - w / 2, PAD_Y, w, len + 8, w * 0.42);
    paint(c, s.pants);
    rr(c, cx - w / 2 + 3, PAD_Y + 4, w * 0.24, len * 0.6, 3);
    c.fillStyle = s.primaryLight;
    c.globalAlpha = 0.22;
    c.fill();
    c.globalAlpha = 1;
    // knee pad hint
    rr(c, cx - w / 2 + 2, PAD_Y + len - 6, w - 4, 8, 4);
    c.fillStyle = s.primaryDark;
    c.globalAlpha = 0.65;
    c.fill();
    c.globalAlpha = 1;
    extra?.(c, W, H);
  });
}

function drawLegLower(scene: Phaser.Scene, kind: EntityKind, s: RigStyle, w: number, len: number, bootBoost = 1, extra?: (c: Ctx, w: number, h: number) => void): void {
  const W = w + 16;
  const H = len + LIMB_EXTRA + 2;
  makePart(scene, rigTex(kind, 'legLower'), W, H, (c) => {
    const cx = W / 2;
    // shin (pants or sock)
    rr(c, cx - w / 2 + 1.5, PAD_Y, w - 3, len * 0.62 + 4, w * 0.38);
    paint(c, s.pantsDark);
    // boot cuff
    rr(c, cx - w / 2, PAD_Y + len * 0.5, w, 9, 4);
    paint(c, s.boots, OUT, 2.4);
    // boot body
    rr(c, cx - w / 2 + 1, PAD_Y + len * 0.56, w * 0.9, H - PAD_Y - len * 0.56 - 1, [4, 8, 7, 7]);
    paint(c, s.boots);
    // toe extension forward (+x)
    c.beginPath();
    c.ellipse(cx + w * 0.28, H - 12, w * 0.42 * bootBoost, 9, -0.08, 0, Math.PI * 2);
    paint(c, s.boots);
    // sole
    rr(c, cx - w / 2 - 1, H - 8, w + 8, 5.5, 3);
    paint(c, s.sole, OUT, 2.2);
    // laces
    line(c, cx - 1, PAD_Y + len * 0.6, cx + w * 0.22, PAD_Y + len * 0.6, s.sole, 1.8);
    line(c, cx - 1, PAD_Y + len * 0.68, cx + w * 0.26, PAD_Y + len * 0.68, s.sole, 1.8);
    extra?.(c, W, H);
  });
}

// ── torso textures ─────────────────────────────────────────────────────────

function torsoBase(c: Ctx, W: number, H: number, torsoW: number, s: RigStyle, opts: { openJacket?: boolean; belly?: number } = {}): { x0: number; top: number; bottom: number; cx: number } {
  const cx = W / 2;
  const top = 10;
  const bottom = H - 8;
  const shW = torsoW * 0.58;
  const waistW = torsoW * 0.41;
  c.beginPath();
  c.moveTo(cx - shW, top + 9);
  c.quadraticCurveTo(cx - shW, top, cx - shW + 9, top);
  c.lineTo(cx + shW - 9, top);
  c.quadraticCurveTo(cx + shW, top, cx + shW, top + 9);
  c.lineTo(cx + waistW + 2, bottom - 4);
  c.quadraticCurveTo(cx, bottom + 4, cx - waistW - 2, bottom - 4);
  c.closePath();
  paint(c, s.primary);
  // side shadow
  c.save();
  c.beginPath();
  c.moveTo(cx + shW - 12, top + 4);
  c.quadraticCurveTo(cx + shW, top + 12, cx + shW - 2, top + 22);
  c.lineTo(cx + waistW + 3, bottom - 6);
  c.lineTo(cx + waistW * 0.1, bottom);
  c.closePath();
  c.fillStyle = s.primaryDark;
  c.globalAlpha = 0.72;
  c.fill();
  c.restore();
  // highlight
  c.save();
  rr(c, cx - shW + 7, top + 6, torsoW * 0.2, torsoHOf(top, bottom) * 0.46, 4);
  c.fillStyle = s.primaryLight;
  c.globalAlpha = 0.5;
  c.fill();
  c.restore();
  return { x0: cx - shW, top, bottom, cx };
}

function torsoHOf(top: number, bottom: number): number {
  return bottom - top;
}

function drawTorsoTex(scene: Phaser.Scene, kind: EntityKind, meta: RigMeta, draw: (c: Ctx, W: number, H: number, cx: number, torsoW: number, s: RigStyle) => void): void {
  const W = meta.legW * 2 + 62;
  const H = meta.torsoH + 26;
  makePart(scene, rigTex(kind, 'torso'), W, H, (c) => {
    draw(c, W, H, W / 2, meta.legW * 2 + 14, STYLES[kind]);
  });
}

// ── head textures ──────────────────────────────────────────────────────────

function drawHeadTex(scene: Phaser.Scene, kind: EntityKind, meta: RigMeta, draw: (c: Ctx, W: number, H: number, cx: number, cy: number, r: number, s: RigStyle) => void): void {
  const W = meta.headSize + 34;
  const H = meta.headSize + 36;
  makePart(scene, rigTex(kind, 'head'), W, H, (c) => {
    draw(c, W, H, W / 2, H / 2 + 2, meta.headSize / 2, STYLES[kind]);
  });
}

// ── per-character generation ───────────────────────────────────────────────

function spike(c: Ctx, x: number, y: number, len: number, angDeg: number, halfW: number, fill: string, outline = OUT): void {
  const a = (angDeg * Math.PI) / 180;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const px = -dy;
  const py = dx;
  poly(c, [
    [x + px * halfW, y + py * halfW],
    [x + dx * len, y + dy * len],
    [x - px * halfW, y - py * halfW],
  ], fill, outline, 2.6);
}

function genRin(scene: Phaser.Scene): void {
  const s = STYLES.rin;
  const m = RIG_META.rin;
  drawArmUpper(scene, 'rin', s, m.armW, m.armUpper, (c, W) => {
    rr(c, W / 2 - m.armW / 2 + 2, PAD_Y + m.armUpper - 15, m.armW - 4, 4, 2);
    c.fillStyle = s.accent; c.fill();
  });
  drawArmLower(scene, 'rin', s, m.armW, m.armLower, 1.08);
  drawLegUpper(scene, 'rin', s, m.legW, m.legUpper, (c, W) => {
    // yellow side stripe
    line(c, W / 2 + m.legW / 2 - 4, PAD_Y + 5, W / 2 + m.legW / 2 - 4, PAD_Y + m.legUpper - 2, s.accent, 2.2);
  });
  drawLegLower(scene, 'rin', s, m.legW, m.legLower, 1.08);

  drawTorsoTex(scene, 'rin', m, (c, W, H, cx, torsoW, st) => {
    const b = torsoBase(c, W, H, torsoW, st);
    // open jacket dark shirt
    poly(c, [[cx - 7, b.top + 3], [cx + 9, b.top + 3], [cx + 4, b.bottom - 8], [cx - 2, b.bottom - 8]], '#141733', OUT, 2.4);
    // zipper / yellow placket
    line(c, cx + 6, b.top + 8, cx + 2, b.bottom - 9, st.accent, 3.2);
    // collar
    poly(c, [[cx - 15, b.top + 2], [cx - 2, b.top + 12], [cx - 12, b.top + 19]], st.primaryLight, OUT, 2.4);
    poly(c, [[cx + 15, b.top + 2], [cx + 3, b.top + 12], [cx + 13, b.top + 19]], st.primary, OUT, 2.4);
    // hem
    rr(c, cx - torsoW * 0.41, b.bottom - 12, torsoW * 0.82, 9, 4);
    paint(c, st.accent, OUT, 2.4);
    // magenta paint slash
    poly(c, [[cx - 15, b.top + 24], [cx - 8, b.top + 22], [cx - 10, b.top + 36], [cx - 17, b.top + 33]], st.cuff, null);
    // pocket
    line(c, cx - 13, b.top + 31, cx - 3, b.top + 33, OUT, 2);
  });

  drawHeadTex(scene, 'rin', m, (c, W, H, cx, cy, r, st) => {
    // hair back spikes
    spike(c, cx - r * 0.2, cy - r * 0.45, r * 1.05, 205, r * 0.42, st.hair, OUT);
    spike(c, cx - r * 0.5, cy - r * 0.2, r * 0.95, 150, r * 0.38, st.hair, OUT);
    spike(c, cx + r * 0.25, cy - r * 0.55, r * 0.8, 285, r * 0.36, st.hair, OUT);
    spike(c, cx - r * 0.6, cy + r * 0.15, r * 0.82, 172, r * 0.34, st.hair, OUT);
    // face
    rr(c, cx - r * 0.82, cy - r * 0.72, r * 1.72, r * 1.78, [r * 0.6, r * 0.62, r * 0.62, r * 0.58]);
    paint(c, st.skin);
    // cheek shade
    c.beginPath();
    c.ellipse(cx - r * 0.45, cy + r * 0.4, r * 0.28, r * 0.4, 0.2, 0, Math.PI * 2);
    c.fillStyle = st.skinShade; c.globalAlpha = 0.6; c.fill(); c.globalAlpha = 1;
    // ear
    c.beginPath();
    c.ellipse(cx - r * 0.8, cy + r * 0.02, r * 0.16, r * 0.24, 0, 0, Math.PI * 2);
    paint(c, st.skin, OUT, 2.4);
    // eyes (shifted right)
    c.fillStyle = st.eye;
    c.beginPath(); c.ellipse(cx + r * 0.12, cy - r * 0.08, r * 0.12, r * 0.19, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(cx + r * 0.56, cy - r * 0.08, r * 0.11, r * 0.19, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = st.glow;
    c.beginPath(); c.ellipse(cx + r * 0.15, cy - r * 0.13, r * 0.045, r * 0.06, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(cx + r * 0.58, cy - r * 0.13, r * 0.04, r * 0.06, 0, 0, Math.PI * 2); c.fill();
    // brows
    line(c, cx - r * 0.02, cy - r * 0.33, cx + r * 0.27, cy - r * 0.39, OUT, 2.6);
    line(c, cx + r * 0.45, cy - r * 0.39, cx + r * 0.72, cy - r * 0.3, OUT, 2.6);
    // smirk
    c.beginPath();
    c.moveTo(cx + r * 0.18, cy + r * 0.4);
    c.quadraticCurveTo(cx + r * 0.42, cy + r * 0.53, cx + r * 0.64, cy + r * 0.35);
    c.strokeStyle = OUT; c.lineWidth = 2.4; c.stroke();
    // magenta cheek stripe
    line(c, cx + r * 0.04, cy + r * 0.24, cx + r * 0.22, cy + r * 0.3, st.cuff, 2.6);
    line(c, cx + r * 0.02, cy + r * 0.36, cx + r * 0.18, cy + r * 0.42, st.cuff, 2);
    // hair fringe
    spike(c, cx - r * 0.3, cy - r * 0.62, r * 0.62, 50, r * 0.28, st.hair, OUT);
    spike(c, cx + r * 0.08, cy - r * 0.72, r * 0.52, 72, r * 0.26, st.hair, OUT);
    spike(c, cx + r * 0.45, cy - r * 0.66, r * 0.5, 98, r * 0.24, st.hair, OUT);
    // magenta hair streaks
    line(c, cx - r * 0.42, cy - r * 0.72, cx - r * 0.88, cy - r * 1.02, st.cuff, 4);
    line(c, cx + r * 0.28, cy - r * 0.92, cx + r * 0.18, cy - r * 1.18, st.primaryLight, 3.4);
    // yellow headband
    c.beginPath();
    c.moveTo(cx - r * 0.86, cy - r * 0.42);
    c.quadraticCurveTo(cx, cy - r * 0.64, cx + r * 0.86, cy - r * 0.46);
    c.strokeStyle = OUT; c.lineWidth = 8; c.stroke();
    c.strokeStyle = st.accent; c.lineWidth = 4.6; c.stroke();
  });

  // scarf ribbon trailing left (origin right-center)
  makePart(scene, rigTex('rin', 'accessory'), 54, 26, (c, W, H) => {
    c.beginPath();
    c.moveTo(W - 4, 8);
    c.bezierCurveTo(W - 20, 2, 24, 2, 4, 12);
    c.bezierCurveTo(16, 15, 28, 14, 38, 19);
    c.bezierCurveTo(24, 24, 14, 21, 8, 21);
    c.bezierCurveTo(22, 27, W - 22, 22, W - 4, 17);
    c.closePath();
    paint(c, '#ffe14a', OUT, 2.6);
    line(c, W - 14, 10, W - 14, 15, '#ff2e88', 2.2);
  });
}

function genDullShared(scene: Phaser.Scene, kind: 'dull' | 'gilded', gilded: boolean): void {
  const s = STYLES[kind];
  const m = RIG_META[kind];
  drawArmUpper(scene, kind, s, m.armW, m.armUpper, (c, W) => {
    if (gilded) {
      // gold shoulder pad
      rr(c, W / 2 - m.armW / 2 - 3, PAD_Y - 2, m.armW + 6, 12, 6);
      paint(c, s.primaryLight, OUT, 2.6);
    } else {
      line(c, W / 2 - m.armW / 2 + 3, PAD_Y + 6, W / 2 + m.armW / 2 - 3, PAD_Y + m.armUpper - 8, s.primaryDark, 2.4);
    }
  });
  drawArmLower(scene, kind, s, m.armW, m.armLower, gilded ? 1.18 : 1.05, (c, W, H) => {
    if (gilded) {
      rr(c, W / 2 - 6, H - 22, 12, 5, 2.5);
      c.fillStyle = s.primaryLight; c.fill();
    }
  });
  drawLegUpper(scene, kind, s, m.legW, m.legUpper, (c, W) => {
    if (gilded) {
      rr(c, W / 2 - m.legW / 2 + 2, PAD_Y + 4, m.legW - 4, 8, 3);
      paint(c, s.primary, OUT, 2);
    }
  });
  drawLegLower(scene, kind, s, m.legW, m.legLower, gilded ? 1.15 : 1.05);

  drawTorsoTex(scene, kind, m, (c, W, H, cx, torsoW, st) => {
    const b = torsoBase(c, W, H, torsoW, st);
    // hood collar behind neck
    c.beginPath();
    c.ellipse(cx, b.top + 5, torsoW * 0.3, 11, 0, 0, Math.PI * 2);
    paint(c, st.primaryDark, OUT, 2.6);
    // chest emblem: Syndicate eye
    c.beginPath();
    c.ellipse(cx + 2, b.top + 24, 12, 7, 0, 0, Math.PI * 2);
    paint(c, gilded ? st.accent : '#2a2d45', OUT, 2.4);
    c.beginPath();
    c.arc(cx + 2, b.top + 24, 3.2, 0, Math.PI * 2);
    c.fillStyle = gilded ? st.primaryLight : st.glow; c.fill();
    // drawstrings / zipper
    line(c, cx - 6, b.top + 14, cx - 8, b.top + 31, st.primaryLight, 2.2);
    line(c, cx + 8, b.top + 14, cx + 9, b.top + 30, st.primaryLight, 2.2);
    // hem band
    rr(c, cx - torsoW * 0.43, b.bottom - 12, torsoW * 0.86, 8, 3);
    paint(c, st.primaryDark, OUT, 2.2);
    if (gilded) {
      // gold trim + chain
      c.beginPath();
      c.moveTo(cx - torsoW * 0.38, b.top + 12);
      c.quadraticCurveTo(cx, b.top + 42, cx + torsoW * 0.38, b.top + 12);
      c.strokeStyle = OUT; c.lineWidth = 6; c.stroke();
      c.strokeStyle = st.primaryLight; c.lineWidth = 3.2; c.stroke();
      for (let i = -2; i <= 2; i++) {
        c.beginPath(); c.arc(cx + i * 8, b.top + 22 + (4 - Math.abs(i)) * 2.2, 2.2, 0, Math.PI * 2);
        c.fillStyle = st.primaryLight; c.fill();
      }
      poly(c, [[cx - 20, b.top + 30], [cx - 12, b.top + 28], [cx - 16, b.top + 42], [cx - 23, b.top + 39]], st.accent, null);
    } else {
      // pocket
      rr(c, cx - 16, b.top + 32, 14, 9, 3);
      c.fillStyle = st.primaryDark; c.globalAlpha = 0.7; c.fill(); c.globalAlpha = 1;
    }
  });

  drawHeadTex(scene, kind, m, (c, W, H, cx, cy, r, st) => {
    // hood shape
    c.beginPath();
    c.ellipse(cx - 1, cy - r * 0.08, r * 1.2, r * 1.22, 0, 0, Math.PI * 2);
    paint(c, gilded ? st.primary : st.primaryDark, OUT, 3);
    // face shadow oval
    c.beginPath();
    c.ellipse(cx + r * 0.18, cy + r * 0.12, r * 0.78, r * 0.74, 0, 0, Math.PI * 2);
    paint(c, st.skin, OUT, 2.6);
    // visor
    rr(c, cx - r * 0.36, cy - r * 0.22, r * 1.45, r * 0.42, 6);
    paint(c, gilded ? '#3a0f2e' : '#1c1f36', OUT, 2.6);
    // glowing eye slits
    rr(c, cx + r * 0.05, cy - r * 0.12, r * 0.42, r * 0.16, 3);
    c.fillStyle = gilded ? st.primaryLight : st.glow; c.fill();
    rr(c, cx + r * 0.62, cy - r * 0.12, r * 0.34, r * 0.16, 3);
    c.fillStyle = gilded ? st.primaryLight : st.glow; c.fill();
    // mouth
    line(c, cx + r * 0.1, cy + r * 0.48, cx + r * 0.58, cy + r * 0.44, OUT, 2.8);
    // hood highlight
    c.beginPath();
    c.arc(cx - r * 0.25, cy - r * 0.55, r * 0.72, Math.PI * 1.08, Math.PI * 1.55);
    c.strokeStyle = st.primaryLight; c.lineWidth = 3.4; c.globalAlpha = 0.75; c.stroke(); c.globalAlpha = 1;
    if (gilded) {
      // gold crest / crown spikes
      spike(c, cx - r * 0.55, cy - r * 0.72, r * 0.78, 245, r * 0.26, st.primaryLight, OUT);
      spike(c, cx - r * 0.08, cy - r * 0.92, r * 0.9, 268, r * 0.28, st.primaryLight, OUT);
      spike(c, cx + r * 0.42, cy - r * 0.8, r * 0.72, 292, r * 0.24, st.primaryLight, OUT);
      c.beginPath(); c.arc(cx, cy - r * 1.16, r * 0.16, 0, Math.PI * 2); c.fillStyle = st.accent; c.fill();
    } else {
      // little hood tuft
      spike(c, cx, cy - r * 1.05, r * 0.45, 280, r * 0.26, st.primary, OUT);
    }
  });

  if (gilded) {
    // golden halo arc accessory, drawn behind head; origin center
    const W = m.headSize + 54;
    const H = m.headSize + 48;
    makePart(scene, rigTex('gilded', 'accessory'), W, H, (c) => {
      c.beginPath();
      c.arc(W / 2, H / 2 + 2, m.headSize * 0.82, Math.PI * 1.08, Math.PI * 1.92);
      c.strokeStyle = OUT; c.lineWidth = 9; c.stroke();
      c.strokeStyle = '#ffe14a'; c.lineWidth = 4.5; c.stroke();
      // rays
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * (1.2 + i * 0.2);
        const x1 = W / 2 + Math.cos(a) * (m.headSize * 0.9);
        const y1 = H / 2 + 2 + Math.sin(a) * (m.headSize * 0.9);
        const x2 = W / 2 + Math.cos(a) * (m.headSize * 1.1);
        const y2 = H / 2 + 2 + Math.sin(a) * (m.headSize * 1.1);
        line(c, x1, y1, x2, y2, '#ffe14a', 3.4);
      }
    });
  }
}

function genRusherShared(scene: Phaser.Scene, kind: 'rusher' | 'neon_rusher', neon: boolean): void {
  const s = STYLES[kind];
  const m = RIG_META[kind];
  drawArmUpper(scene, kind, s, m.armW, m.armUpper, (c, W) => {
    if (neon) {
      line(c, W / 2 - m.armW / 2 + 2, PAD_Y + 3, W / 2 - m.armW / 2 + 2, PAD_Y + m.armUpper, s.glow, 2.2);
    }
  });
  drawArmLower(scene, kind, s, m.armW, m.armLower, 1.02, (c, W, H) => {
    if (neon) {
      line(c, W / 2 - 5, H - 24, W / 2 + 5, H - 24, s.glow, 2.2);
    }
  });
  drawLegUpper(scene, kind, s, m.legW, m.legUpper, (c, W) => {
    line(c, W / 2 + m.legW / 2 - 3, PAD_Y + 4, W / 2 + m.legW / 2 - 3, PAD_Y + m.legUpper, s.glow, 2);
  });
  drawLegLower(scene, kind, s, m.legW, m.legLower, 1.04);

  drawTorsoTex(scene, kind, m, (c, W, H, cx, torsoW, st) => {
    const b = torsoBase(c, W, H, torsoW, st);
    // black V-neck shirt
    poly(c, [[cx - 12, b.top + 2], [cx + 12, b.top + 2], [cx + 2, b.top + 26]], '#12142b', OUT, 2.6);
    // cyan lightning bolt
    poly(c, [
      [cx - 3, b.top + 18], [cx + 7, b.top + 18], [cx + 2, b.top + 27], [cx + 9, b.top + 27],
      [cx - 5, b.top + 42], [cx - 1, b.top + 31], [cx - 8, b.top + 31],
    ], neon ? st.glow : st.accent, OUT, 2);
    // hem
    rr(c, cx - torsoW * 0.4, b.bottom - 10, torsoW * 0.8, 7, 3);
    paint(c, neon ? st.glow : '#141733', OUT, 2.2);
    if (neon) {
      line(c, cx - torsoW * 0.46, b.top + 14, cx - torsoW * 0.34, b.bottom - 12, st.glow, 2.2);
      line(c, cx + torsoW * 0.44, b.top + 14, cx + torsoW * 0.32, b.bottom - 12, st.glow, 2.2);
    } else {
      // white racing stripes on shoulders
      line(c, cx - 21, b.top + 7, cx - 15, b.top + 22, '#fff4e0', 2.6);
      line(c, cx + 21, b.top + 7, cx + 15, b.top + 22, '#fff4e0', 2.6);
    }
  });

  drawHeadTex(scene, kind, m, (c, W, H, cx, cy, r, st) => {
    // back hair spikes
    spike(c, cx - r * 0.2, cy - r * 0.3, r * 1.1, 205, r * 0.4, st.hair, OUT);
    spike(c, cx - r * 0.55, cy, r * 0.8, 160, r * 0.32, st.hair, OUT);
    // face, sharp jaw
    rr(c, cx - r * 0.78, cy - r * 0.7, r * 1.62, r * 1.74, [r * 0.56, r * 0.6, r * 0.45, r * 0.42]);
    paint(c, st.skin);
    // ear
    c.beginPath(); c.ellipse(cx - r * 0.78, cy + r * 0.02, r * 0.14, r * 0.22, 0, 0, Math.PI * 2); paint(c, st.skinShade, OUT, 2.2);
    // visor band
    rr(c, cx - r * 0.28, cy - r * 0.22, r * 1.42, r * 0.36, 5);
    paint(c, '#12142b', OUT, 2.4);
    rr(c, cx + r * 0.18, cy - r * 0.14, r * 0.3, r * 0.15, 2.5);
    c.fillStyle = st.eye; c.fill();
    rr(c, cx + r * 0.62, cy - r * 0.14, r * 0.34, r * 0.15, 2.5);
    c.fillStyle = st.eye; c.fill();
    // sharper glow line for neon
    if (neon) {
      c.beginPath(); c.moveTo(cx - r * 0.28, cy - r * 0.04); c.lineTo(cx - r * 0.52, cy - r * 0.2);
      c.strokeStyle = st.glow; c.lineWidth = 2.8; c.stroke();
    }
    // toothy grin
    poly(c, [[cx + r * 0.12, cy + r * 0.35], [cx + r * 0.65, cy + r * 0.3], [cx + r * 0.5, cy + r * 0.56], [cx + r * 0.2, cy + r * 0.54]], '#fff4e0', OUT, 2.2);
    line(c, cx + r * 0.32, cy + r * 0.33, cx + r * 0.32, cy + r * 0.53, OUT, 1.6);
    // swept hair crest
    spike(c, cx - r * 0.25, cy - r * 0.7, r * 0.92, 252, r * 0.34, st.hair, OUT);
    spike(c, cx + r * 0.2, cy - r * 0.68, r * 0.75, 295, r * 0.28, st.hair, OUT);
    // headband tails (small magenta/cyan ribbons)
    if (!neon) {
      line(c, cx - r * 0.7, cy - r * 0.32, cx - r * 1.15, cy - r * 0.08, st.glow, 4);
      line(c, cx - r * 0.7, cy - r * 0.32, cx - r * 1.08, cy - r * 0.5, st.glow, 3);
    } else {
      line(c, cx - r * 0.72, cy - r * 0.18, cx - r * 1.12, cy + r * 0.08, st.glow, 3.4);
    }
    // neon outline mark
    if (neon) {
      c.beginPath(); c.arc(cx, cy, r * 1.02, Math.PI * 0.9, Math.PI * 1.55);
      c.strokeStyle = st.glow; c.lineWidth = 2.6; c.globalAlpha = 0.9; c.stroke(); c.globalAlpha = 1;
    }
  });
}

function genSpitter(scene: Phaser.Scene): void {
  const s = STYLES.spitter;
  const m = RIG_META.spitter;
  drawArmUpper(scene, 'spitter', s, m.armW, m.armUpper, (c, W) => {
    // paint stain
    c.beginPath(); c.arc(W / 2 + 2, PAD_Y + m.armUpper * 0.5, 4.5, 0, Math.PI * 2);
    c.fillStyle = s.glow; c.globalAlpha = 0.75; c.fill(); c.globalAlpha = 1;
  });
  drawArmLower(scene, 'spitter', s, m.armW, m.armLower, 0.98, (c, W, H) => {
    // slimy fingers / drip
    c.beginPath(); c.moveTo(W / 2 + 5, H - 6); c.lineTo(W / 2 + 7, H + 1); c.strokeStyle = s.glow; c.lineWidth = 3; c.stroke();
  });
  drawLegUpper(scene, 'spitter', s, m.legW, m.legUpper);
  drawLegLower(scene, 'spitter', s, m.legW, m.legLower, 0.98);

  drawTorsoTex(scene, 'spitter', m, (c, W, H, cx, torsoW, st) => {
    const b = torsoBase(c, W, H, torsoW, st);
    // hood collar
    c.beginPath(); c.ellipse(cx, b.top + 5, torsoW * 0.34, 12, 0, 0, Math.PI * 2);
    paint(c, st.primaryDark, OUT, 2.6);
    // chest strap
    c.beginPath(); c.moveTo(cx - torsoW * 0.36, b.top + 9); c.lineTo(cx + torsoW * 0.34, b.bottom - 12);
    c.strokeStyle = OUT; c.lineWidth = 8; c.stroke(); c.strokeStyle = st.primaryLight; c.lineWidth = 4; c.stroke();
    // paint drips on chest
    for (let i = 0; i < 3; i++) {
      const x = cx - torsoW * 0.3 + i * 9;
      c.beginPath(); c.arc(x, b.top + 24 + i * 3, 4, 0, Math.PI * 2); c.fillStyle = st.glow; c.fill();
      rr(c, x - 1.8, b.top + 24 + i * 3, 3.6, 10 + i * 2, 2); c.fillStyle = st.glow; c.fill();
    }
    // hem
    rr(c, cx - torsoW * 0.42, b.bottom - 10, torsoW * 0.84, 7, 3); paint(c, st.primaryDark, OUT, 2.2);
  });

  drawHeadTex(scene, 'spitter', m, (c, W, H, cx, cy, r, st) => {
    // hood
    c.beginPath(); c.ellipse(cx - 1, cy - r * 0.05, r * 1.24, r * 1.26, 0, 0, Math.PI * 2);
    paint(c, st.primary, OUT, 3);
    // pale mask
    rr(c, cx - r * 0.56, cy - r * 0.66, r * 1.38, r * 1.5, [r * 0.6, r * 0.6, r * 0.5, r * 0.5]);
    paint(c, '#e8efdc');
    // eye holes
    c.fillStyle = '#0b1026';
    c.beginPath(); c.ellipse(cx + r * 0.12, cy - r * 0.06, r * 0.2, r * 0.27, 0.1, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(cx + r * 0.58, cy - r * 0.08, r * 0.18, r * 0.25, 0.1, 0, Math.PI * 2); c.fill();
    // glowing pupils
    c.fillStyle = st.glow;
    c.beginPath(); c.arc(cx + r * 0.17, cy - r * 0.02, r * 0.065, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(cx + r * 0.62, cy - r * 0.04, r * 0.06, 0, Math.PI * 2); c.fill();
    // green drip below eyes
    rr(c, cx + r * 0.13, cy + r * 0.2, r * 0.1, r * 0.3, 2); c.fillStyle = st.glow; c.fill();
    rr(c, cx + r * 0.58, cy + r * 0.18, r * 0.09, r * 0.4, 2); c.fill();
    // mask seams
    line(c, cx + r * 0.36, cy - r * 0.55, cx + r * 0.36, cy + r * 0.1, 'rgba(8,8,18,0.45)', 1.6);
    // hood highlight
    c.beginPath(); c.arc(cx - 1, cy - r * 0.05, r * 1.05, Math.PI * 1.08, Math.PI * 1.5);
    c.strokeStyle = st.primaryLight; c.lineWidth = 3; c.globalAlpha = 0.7; c.stroke(); c.globalAlpha = 1;
  });

  // paint tank backpack (behind torso), origin center
  makePart(scene, rigTex('spitter', 'back'), 38, 44, (c, W, H) => {
    rr(c, W / 2 - 11, 4, 22, 34, 8);
    paint(c, '#2b3554', OUT, 3);
    rr(c, W / 2 - 8, 8, 6, 22, 3);
    c.fillStyle = '#5b6b9c'; c.globalAlpha = 0.7; c.fill(); c.globalAlpha = 1;
    // glowing goo window
    rr(c, W / 2 - 4, 15, 15, 15, 5); paint(c, s.glow, OUT, 2.4);
    c.beginPath(); c.arc(W / 2 + 1, 20, 3, 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill();
    // cap / nozzle
    rr(c, W / 2 - 7, 1, 14, 7, 3); paint(c, '#8c93b8', OUT, 2.4);
    // drip
    c.beginPath(); c.moveTo(W / 2 + 4, 30); c.quadraticCurveTo(W / 2 + 8, 38, W / 2 + 5, 42);
    c.strokeStyle = s.glow; c.lineWidth = 3.4; c.stroke();
  });
}

function genCurator(scene: Phaser.Scene): void {
  const s = STYLES.curator;
  const m = RIG_META.curator;
  drawArmUpper(scene, 'curator', s, m.armW, m.armUpper, (c, W) => {
    // gold epaulette
    rr(c, W / 2 - m.armW / 2 - 4, PAD_Y - 3, m.armW + 8, 15, 7);
    paint(c, s.primaryLight, OUT, 2.8);
    // gold fringe
    for (let i = 0; i < 4; i++) line(c, W / 2 - m.armW / 2 + 1 + i * 6, PAD_Y + 11, W / 2 - m.armW / 2 + i * 6, PAD_Y + 19, '#ffcf4a', 2.6);
    // gold cuff
    rr(c, W / 2 - m.armW / 2 - 0.5, PAD_Y + 12, 4, m.armUpper - 8, 2); c.fillStyle = '#ffcf4a'; c.fill();
  });
  drawArmLower(scene, 'curator', s, m.armW, m.armLower, 1.22, (c, W) => {
    // gold cuff line
    rr(c, W / 2 - 10, PAD_Y + 8, 20, 7, 3); paint(c, s.primaryLight, OUT, 2.4);
  });
  drawLegUpper(scene, 'curator', s, m.legW, m.legUpper, (c, W) => {
    line(c, W / 2 - m.legW / 2 + 4, PAD_Y + 4, W / 2 - m.legW / 2 + 4, PAD_Y + m.legUpper, s.primaryLight, 2.4);
  });
  drawLegLower(scene, 'curator', s, m.legW, m.legLower, 1.15, (c, W, H) => {
    // gold spats/buckle
    rr(c, W / 2 - 6, H - 20, 12, 6, 2.5); c.fillStyle = '#ffcf4a'; c.fill();
  });

  drawTorsoTex(scene, 'curator', m, (c, W, H, cx, torsoW, st) => {
    const b = torsoBase(c, W, H, torsoW, st);
    // ivory bib/vest
    poly(c, [[cx - 11, b.top + 4], [cx + 11, b.top + 4], [cx + 7, b.top + 40], [cx, b.top + 50], [cx - 7, b.top + 40]], '#f6ecd2', OUT, 2.8);
    // magenta cravat
    poly(c, [[cx - 6, b.top + 5], [cx + 6, b.top + 5], [cx + 3, b.top + 22], [cx, b.top + 30], [cx - 3, b.top + 22]], st.accent, OUT, 2.4);
    c.beginPath(); c.arc(cx, b.top + 23, 3.4, 0, Math.PI * 2); c.fillStyle = '#ffcf4a'; c.fill();
    // gold buttons
    for (let i = 0; i < 3; i++) {
      c.beginPath(); c.arc(cx - 13, b.top + 32 + i * 9, 2.8, 0, Math.PI * 2); c.fillStyle = '#ffcf4a'; c.fill();
      c.beginPath(); c.arc(cx + 13, b.top + 32 + i * 9, 2.8, 0, Math.PI * 2); c.fillStyle = '#ffcf4a'; c.fill();
    }
    // high collar
    poly(c, [[cx - 18, b.top + 1], [cx - 6, b.top + 16], [cx - 12, b.top + 23], [cx - 26, b.top + 9]], st.primaryLight, OUT, 2.6);
    poly(c, [[cx + 18, b.top + 1], [cx + 6, b.top + 16], [cx + 12, b.top + 23], [cx + 26, b.top + 9]], st.primaryLight, OUT, 2.6);
    // gold trim lapels
    line(c, cx - 21, b.top + 10, cx - 9, b.bottom - 10, '#ffcf4a', 2.8);
    line(c, cx + 21, b.top + 10, cx + 9, b.bottom - 10, '#ffcf4a', 2.8);
    // belt
    rr(c, cx - torsoW * 0.43, b.bottom - 14, torsoW * 0.86, 9, 3); paint(c, '#ffcf4a', OUT, 2.4);
    rr(c, cx - 5, b.bottom - 15, 10, 11, 3); paint(c, st.accent, OUT, 2.2);
  });

  drawHeadTex(scene, 'curator', m, (c, W, H, cx, cy, r, st) => {
    // dark high collar behind
    c.beginPath(); c.ellipse(cx, cy + r * 0.86, r * 1.0, r * 0.72, 0, Math.PI, Math.PI * 2); paint(c, st.primaryDark, OUT, 3);
    // golden halo / crown behind head
    c.beginPath(); c.arc(cx, cy - r * 0.02, r * 1.08, Math.PI * 1.06, Math.PI * 1.94);
    c.strokeStyle = OUT; c.lineWidth = 10; c.stroke();
    c.strokeStyle = '#ffcf4a'; c.lineWidth = 5; c.stroke();
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (1.12 + i * 0.19);
      const x1 = cx + Math.cos(a) * r * 1.16, y1 = cy - r * 0.02 + Math.sin(a) * r * 1.16;
      const x2 = cx + Math.cos(a) * r * 1.42, y2 = cy - r * 0.02 + Math.sin(a) * r * 1.42;
      line(c, x1, y1, x2, y2, '#ffcf4a', 4);
      c.beginPath(); c.arc(x2, y2, 3.2, 0, Math.PI * 2); c.fillStyle = '#ffcf4a'; c.fill();
    }
    // mask face: tall oval
    c.beginPath(); c.ellipse(cx, cy, r * 0.76, r * 0.98, 0, 0, Math.PI * 2);
    paint(c, '#f6ecd2');
    // gold mask trim
    c.beginPath(); c.ellipse(cx, cy, r * 0.76, r * 0.98, 0, Math.PI * 0.62, Math.PI * 1.42);
    c.strokeStyle = '#ffcf4a'; c.lineWidth = 3.4; c.stroke();
    // eye slits
    poly(c, [[cx - r * 0.44, cy - r * 0.18], [cx - r * 0.1, cy - r * 0.08], [cx - r * 0.42, cy + r * 0.06]], '#0b1026', null);
    poly(c, [[cx + r * 0.44, cy - r * 0.18], [cx + r * 0.1, cy - r * 0.08], [cx + r * 0.42, cy + r * 0.06]], '#0b1026', null);
    c.beginPath(); c.arc(cx - r * 0.26, cy - r * 0.06, r * 0.07, 0, Math.PI * 2); c.fillStyle = st.accent; c.fill();
    c.beginPath(); c.arc(cx + r * 0.26, cy - r * 0.06, r * 0.07, 0, Math.PI * 2); c.fillStyle = st.accent; c.fill();
    // magenta paint streak down mask
    c.beginPath(); c.moveTo(cx + r * 0.02, cy - r * 0.7); c.quadraticCurveTo(cx + r * 0.14, cy - r * 0.2, cx + r * 0.04, cy + r * 0.3);
    c.strokeStyle = st.accent; c.lineWidth = 4.2; c.stroke();
    // mouth line
    line(c, cx - r * 0.2, cy + r * 0.48, cx + r * 0.22, cy + r * 0.44, '#0b1026', 3);
    // paint drip below eye
    rr(c, cx - r * 0.29, cy + r * 0.05, r * 0.08, r * 0.28, 2); c.fillStyle = st.accent; c.fill();
    // forehead gem
    c.beginPath(); c.arc(cx, cy - r * 0.56, r * 0.09, 0, Math.PI * 2); c.fillStyle = '#ffcf4a'; c.fill();
  });

  // long coat tails behind legs (origin top-center)
  makePart(scene, rigTex('curator', 'back'), 82, 82, (c, W, H) => {
    const cx = W / 2;
    c.beginPath();
    c.moveTo(cx - 28, 4);
    c.lineTo(cx + 28, 4);
    c.quadraticCurveTo(cx + 36, 45, cx + 30, H - 4);
    c.lineTo(cx + 12, H - 14);
    c.lineTo(cx, H - 4);
    c.lineTo(cx - 12, H - 14);
    c.lineTo(cx - 30, H - 4);
    c.quadraticCurveTo(cx - 36, 45, cx - 28, 4);
    c.closePath();
    paint(c, s.primaryDark, OUT, 3);
    // magenta lining edges
    line(c, cx - 22, 12, cx - 26, H - 14, s.accent, 3.2);
    line(c, cx + 22, 12, cx + 26, H - 14, s.accent, 3.2);
    line(c, cx, 16, cx, H - 14, s.primaryLight, 2.4);
    // gold hem dots
    for (let i = -1; i <= 1; i++) { c.beginPath(); c.arc(cx + i * 11, H - 22, 2.4, 0, Math.PI * 2); c.fillStyle = '#ffcf4a'; c.fill(); }
  });

  // giant paint roller/brush (origin near top center: handle top)
  makePart(scene, rigTex('curator', 'weapon'), 56, 118, (c, W, H) => {
    const cx = W / 2;
    // handle
    rr(c, cx - 4, 4, 8, 78, 4);
    paint(c, '#d8b26a', OUT, 3);
    rr(c, cx - 6, 2, 12, 12, 4); paint(c, '#ffcf4a', OUT, 2.6);
    // collar
    rr(c, cx - 10, 76, 20, 9, 3); paint(c, '#ffcf4a', OUT, 2.6);
    // roller head (wide, magenta paint)
    rr(c, cx - 22, 82, 44, 28, 12);
    paint(c, '#ff2e88', OUT, 3);
    rr(c, cx - 22, 88, 44, 6, 3); c.fillStyle = '#ff88bb'; c.globalAlpha = 0.7; c.fill(); c.globalAlpha = 1;
    // paint drips
    for (let i = 0; i < 3; i++) {
      const x = cx - 12 + i * 12;
      c.beginPath(); c.moveTo(x, 108); c.quadraticCurveTo(x + 4, 114, x, 117);
      c.strokeStyle = '#ff2e88'; c.lineWidth = 4; c.stroke();
    }
  });
}

// ── public API ─────────────────────────────────────────────────────────────

let generated = false;

export function ensureRigTextures(scene: Phaser.Scene): void {
  if (generated) return;
  generated = true;
  genRin(scene);
  genDullShared(scene, 'dull', false);
  genDullShared(scene, 'gilded', true);
  genRusherShared(scene, 'rusher', false);
  genRusherShared(scene, 'neon_rusher', true);
  genSpitter(scene);
  genCurator(scene);

  // Shared shadow + opponent ground marker textures
  makePart(scene, 'fx_shadow', 96, 36, (c, W, H) => {
    const g = c.createRadialGradient(W / 2, H / 2, 2, W / 2, H / 2, W / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.62)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.34)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(W / 2, H / 2, W / 2, H / 2, 0, 0, Math.PI * 2); c.fill();
  });
}

export function resetRigTextureCache(): void {
  generated = false;
}
