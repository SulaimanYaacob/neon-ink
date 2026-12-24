/**
 * Minimal neo-noir district backdrops for NEON INK.
 *
 * Composition rules: a quiet gradient sky, two or three large building masses,
 * one landmark, a flat low-contrast floor and a handful of lit accents.
 * Nothing competes with the fighters or the HUD.
 *
 * Each district bakes a drained and a lit canvas; the lit canvas only switches
 * on the landmark's neon accents and a slightly warmer sky.
 */
import type Phaser from 'phaser';
import { VIEW_W, VIEW_H } from './data';

export type District = 1 | 2 | 3;

interface BgPalette {
  skyTop: string;
  skyMid: string;
  skyLow: string;
  far: string;
  massA: string;
  massB: string;
  massC: string;
  line: string;
  floorTop: string;
  floorBottom: string;
  horizon: string;
  text: string;
  textDim: string;
  dark: string;
  accentA: string;
  accentB: string;
  accentC: string;
  moon?: string;
}

const PALETTES: Record<District, { drained: BgPalette; lit: BgPalette }> = {
  1: {
    drained: {
      skyTop: '#070b15', skyMid: '#0d1425', skyLow: '#161d30',
      far: '#0c1323', massA: '#121a2d', massB: '#182138', massC: '#101829',
      line: '#2a3552', floorTop: '#111a2d', floorBottom: '#070b15', horizon: '#1b2740',
      text: '#56617b', textDim: '#46506a', dark: '#0c1324',
      accentA: '#3d4b60', accentB: '#364a58', accentC: '#4c4658',
    },
    lit: {
      skyTop: '#080d1a', skyMid: '#111a30', skyLow: '#20233c',
      far: '#101a30', massA: '#16213a', massB: '#1d2a46', massC: '#131d33',
      line: '#3a4868', floorTop: '#141f37', floorBottom: '#070b16', horizon: '#263553',
      text: '#f2d79a', textDim: '#c7b48f', dark: '#0d1528',
      accentA: '#f0b784', accentB: '#9ce6ff', accentC: '#eb9cb5',
    },
  },
  2: {
    drained: {
      skyTop: '#060a13', skyMid: '#0b1220', skyLow: '#121a2c',
      far: '#0b1221', massA: '#10182b', massB: '#141d33', massC: '#151d31',
      line: '#293553', floorTop: '#10172a', floorBottom: '#060a14', horizon: '#1a2640',
      text: '#58637e', textDim: '#48536c', dark: '#0a1120',
      accentA: '#3c4e62', accentB: '#4c4058', accentC: '#3a465f',
    },
    lit: {
      skyTop: '#060a14', skyMid: '#0c1527', skyLow: '#16213b',
      far: '#0e1730', massA: '#131e38', massB: '#182541', massC: '#141d33',
      line: '#37486c', floorTop: '#121d36', floorBottom: '#060a15', horizon: '#223556',
      text: '#f1ece2', textDim: '#a7b6d4', dark: '#081120',
      accentA: '#9ce6ff', accentB: '#eb9cb5', accentC: '#b3bfe6',
    },
  },
  3: {
    drained: {
      skyTop: '#070b16', skyMid: '#0f1527', skyLow: '#1a1d33',
      far: '#0d1425', massA: '#121a2f', massB: '#172139', massC: '#18223b',
      line: '#2c3857', floorTop: '#131b31', floorBottom: '#070b16', horizon: '#1e2a46',
      text: '#59637d', textDim: '#47516a', dark: '#0b1222',
      accentA: '#4a5369', accentB: '#54506a', accentC: '#4e5870',
      moon: '#8d97ae',
    },
    lit: {
      skyTop: '#080d1b', skyMid: '#121c34', skyLow: '#232542',
      far: '#101a32', massA: '#16223e', massB: '#1c2a49', massC: '#1c2a49',
      line: '#3d4c70', floorTop: '#16223f', floorBottom: '#070b17', horizon: '#2a3a5d',
      text: '#f1ece2', textDim: '#c5b8c7', dark: '#0d162b',
      accentA: '#f2d79a', accentB: '#eb9cb5', accentC: '#b3bfe6',
      moon: '#f3e8d2',
    },
  },
};

const FONT = '"Sora", "Helvetica Neue", Arial, sans-serif';
const HORIZON = 456;
type Ctx = CanvasRenderingContext2D;

function lin(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [t, c] of stops) g.addColorStop(t, c);
  return g;
}

function rad(ctx: Ctx, x: number, y: number, r0: number, r1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [t, c] of stops) g.addColorStop(t, c);
  return g;
}

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number | [number, number, number, number]): void {
  const k = r;
  const rads = Array.isArray(k) ? k : [k, k, k, k];
  const lim = Math.min(Math.abs(w) / 2, Math.abs(h) / 2);
  const [tl, tr, br, bl] = rads.map((v) => Math.min(v, lim)) as [number, number, number, number];
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

function fillRR(ctx: Ctx, x: number, y: number, w: number, h: number, r: number | [number, number, number, number], fill: string): void {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, lw = 1): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function ring(ctx: Ctx, x: number, y: number, r: number, color: string, lw: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.stroke();
}

function text(ctx: Ctx, str: string, x: number, y: number, size: number, color: string, opts: { weight?: number; spacing?: number; align?: CanvasTextAlign } = {}): void {
  ctx.save();
  const anyCtx = ctx as unknown as { letterSpacing?: string };
  if ('letterSpacing' in ctx) anyCtx.letterSpacing = `${opts.spacing ?? 0}px`;
  ctx.font = `${opts.weight ?? 600} ${size}px ${FONT}`;
  ctx.textAlign = opts.align ?? 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  if ('letterSpacing' in ctx) anyCtx.letterSpacing = '0px';
  ctx.restore();
}

// ── shared stage pieces ────────────────────────────────────────────────────

function drawSkyAndFloor(ctx: Ctx, p: BgPalette, lit: boolean, accentGlow?: { x: number; color: string }): void {
  // sky
  ctx.fillStyle = lin(ctx, 0, 0, 0, HORIZON + 10, [[0, p.skyTop], [0.55, p.skyMid], [1, p.skyLow]]);
  ctx.fillRect(0, 0, VIEW_W, HORIZON + 2);

  // floor: one quiet vertical gradient
  ctx.fillStyle = lin(ctx, 0, HORIZON, 0, VIEW_H, [[0, p.horizon], [0.24, p.floorTop], [1, p.floorBottom]]);
  ctx.fillRect(0, HORIZON, VIEW_W, VIEW_H - HORIZON);

  // optional single soft landmark reflection on the floor
  if (lit && accentGlow) {
    ctx.save();
    ctx.fillStyle = rad(ctx, accentGlow.x, HORIZON + 36, 8, 360, [[0, accentGlow.color], [1, 'rgba(0,0,0,0)']]);
    ctx.globalAlpha = 0.075;
    ctx.fillRect(accentGlow.x - 380, HORIZON, 760, 250);
    ctx.restore();
  }

  // horizon hairline
  line(ctx, 0, HORIZON, VIEW_W, HORIZON, p.line, lit ? 1.4 : 1);
}

function farBlocks(ctx: Ctx, p: BgPalette, blocks: Array<[number, number, number]>): void {
  for (const [x, top, w] of blocks) rect(ctx, x, top, w, HORIZON - top + 2, p.far);
}

// ── district 1: Lantern Market ─────────────────────────────────────────────

function drawD1(ctx: Ctx, p: BgPalette, lit: boolean): void {
  drawSkyAndFloor(ctx, p, lit, { x: 930, color: p.accentA });

  // distant low silhouettes
  farBlocks(ctx, p, [[-20, 392, 170], [120, 368, 120], [720, 382, 150], [1080, 364, 140], [1190, 392, 110]]);

  // left mass
  rect(ctx, -20, 296, 286, HORIZON - 296, p.massA);
  fillRR(ctx, -20, 288, 298, 9, 3, p.massB);
  fillRR(ctx, 54, 330, 26, 74, 3, p.dark);

  // centre hall — the landmark facade
  rect(ctx, 364, 258, 510, HORIZON - 258, p.massB);
  fillRR(ctx, 350, 250, 538, 10, 3, p.massA);
  fillRR(ctx, 396, 374, 42, 72, 3, p.dark);
  fillRR(ctx, 800, 374, 42, 72, 3, p.dark);
  text(ctx, 'LANTERN', 618, 324, 30, p.text, { weight: 600, spacing: 9 });
  rect(ctx, 588, 352, 60, 2, p.accentA);
  rect(ctx, 364, 356, 510, 2, p.dark);

  // right mass
  rect(ctx, 946, 326, 360, HORIZON - 326, p.massA);
  fillRR(ctx, 934, 318, 372, 9, 3, p.massB);
  fillRR(ctx, 1002, 354, 26, 62, 3, p.dark);

  // single lantern line, five flat bulbs — the only neon in the district
  const lanterns: Array<[number, number, string]> = [
    [812, 150, p.accentB], [902, 160, p.accentC], [992, 166, p.accentA], [1082, 162, p.accentC], [1172, 152, p.accentB],
  ];
  ctx.beginPath();
  ctx.moveTo(760, 140);
  ctx.quadraticCurveTo(985, 194, 1226, 144);
  ctx.strokeStyle = p.line;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (const [x, y, col] of lanterns) {
    line(ctx, x, y - 8, x, y + 2, p.line, 1.5);
    ctx.beginPath();
    ctx.arc(x, y + 10, 9, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  }

  // thin warm edge under the hall roof when lit
  if (lit) rect(ctx, 370, 262, 498, 2, 'rgba(240,183,132,0.35)');
}

// ── district 2: Arcade Alley ────────────────────────────────────────────────

function drawD2(ctx: Ctx, p: BgPalette, lit: boolean): void {
  drawSkyAndFloor(ctx, p, lit, { x: 664, color: p.accentA });

  farBlocks(ctx, p, [[-20, 330, 130], [800, 366, 160], [1060, 340, 130]]);

  // alley walls
  rect(ctx, -30, 128, 274, HORIZON - 128, p.massA);
  fillRR(ctx, -30, 120, 286, 10, 3, p.massB);
  rect(ctx, 1036, 104, 280, HORIZON - 104, p.massA);
  fillRR(ctx, 1024, 96, 292, 10, 3, p.massB);

  // low back wall
  rect(ctx, 286, 408, 704, HORIZON - 408, p.massB);
  fillRR(ctx, 566, 424, 144, 32, 4, p.dark);

  // side neon strips (two quiet vertical lines)
  rect(ctx, 214, 188, 5, 156, p.accentA);
  rect(ctx, 1062, 178, 5, 166, p.accentB);

  // arcade sign + big screen: one clear landmark
  text(ctx, 'ARCADE', 664, 140, 27, p.text, { weight: 600, spacing: 11 });
  fillRR(ctx, 452, 164, 424, 232, 10, p.massC);
  rr(ctx, 452, 164, 424, 232, 10);
  ctx.strokeStyle = p.line;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  fillRR(ctx, 466, 178, 396, 204, 5, p.dark);
  // concentric ring emblem
  ring(ctx, 664, 280, 66, p.accentA, 5);
  ring(ctx, 664, 280, 28, p.accentB, 5);
  ctx.beginPath();
  ctx.arc(664, 280, 8, 0, Math.PI * 2);
  ctx.fillStyle = p.accentB;
  ctx.fill();
  // small stand-by tick marks, bottom corners of the screen
  rect(ctx, 482, 362, 18, 3, p.accentC);
  rect(ctx, 828, 362, 18, 3, p.accentC);

  if (lit) rect(ctx, 458, 170, 412, 2, 'rgba(156,230,255,0.28)');
}

// ── district 3: Rooftop Marquee ─────────────────────────────────────────────

function drawD3(ctx: Ctx, p: BgPalette, lit: boolean): void {
  drawSkyAndFloor(ctx, p, lit, { x: 660, color: p.accentA });

  // single moon disc, no halo
  if (p.moon) {
    ctx.beginPath();
    ctx.arc(1080, 132, 58, 0, Math.PI * 2);
    ctx.fillStyle = p.moon;
    ctx.fill();
  }

  // far skyline
  farBlocks(ctx, p, [[-20, 392, 150], [90, 356, 120], [840, 388, 140], [1130, 368, 170]]);

  // left rooftop water tower silhouette (one simple shape)
  rect(ctx, -20, 372, 306, HORIZON - 372, p.massA);
  line(ctx, 136, 378, 126, 448, p.massC, 6);
  line(ctx, 232, 378, 244, 448, p.massC, 6);
  fillRR(ctx, 128, 300, 112, 84, 8, p.massC);
  ctx.beginPath();
  ctx.moveTo(116, 302);
  ctx.lineTo(184, 268);
  ctx.lineTo(252, 302);
  ctx.closePath();
  ctx.fillStyle = p.massC;
  ctx.fill();
  rect(ctx, 128, 326, 112, 3, p.line);

  // billboard: posts, frame, panel
  rect(ctx, 472, 386, 9, 70, p.massA);
  rect(ctx, 838, 386, 9, 70, p.massA);
  fillRR(ctx, 396, 156, 528, 234, 10, p.massB);
  fillRR(ctx, 408, 168, 504, 210, 5, p.dark);

  // billboard emblem: one ring + one dot
  ring(ctx, 494, 274, 36, p.accentA, 5);
  ctx.beginPath();
  ctx.arc(494, 274, 9, 0, Math.PI * 2);
  ctx.fillStyle = p.accentB;
  ctx.fill();

  text(ctx, 'THE CURATOR', 728, 250, 28, p.text, { weight: 700, spacing: 4 });
  // Same wording in both canvases so the drained→lit cross-fade never ghosts.
  text(ctx, 'NEON NEVER DIES', 728, 286, 11, lit ? p.accentB : p.textDim, { weight: 600, spacing: 3.4 });
  rect(ctx, 660, 310, 136, 2, lit ? p.accentA : p.line);

  if (lit) rect(ctx, 402, 162, 516, 2, 'rgba(242,215,154,0.30)');
}

// ── public API ─────────────────────────────────────────────────────────────

function renderDistrict(district: District, lit: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const ctx = canvas.getContext('2d')!;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const pal = PALETTES[district][lit ? 'lit' : 'drained'];
  if (district === 1) drawD1(ctx, pal, lit);
  else if (district === 2) drawD2(ctx, pal, lit);
  else drawD3(ctx, pal, lit);
  return canvas;
}

const generated = new Set<string>();

export function bgKey(district: District, lit: boolean): string {
  return `bg_d${district}_${lit ? 'lit' : 'drained'}`;
}

export function ensureBackground(scene: Phaser.Scene, district: District): void {
  for (const lit of [false, true]) {
    const key = bgKey(district, lit);
    if (generated.has(key) || scene.textures.exists(key)) continue;
    const canvas = renderDistrict(district, lit);
    scene.textures.addCanvas(key, canvas);
    generated.add(key);
  }
}

export function resetBackgroundCache(): void {
  generated.clear();
}

/** Utility for debug/tests: data URL preview of a district background. */
export function backgroundDataUrl(district: District, lit: boolean): string {
  return renderDistrict(district, lit).toDataURL('image/png');
}
