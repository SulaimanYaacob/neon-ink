/**
 * Minimal neo-noir district backdrops for NEON INK.
 * Large calm shapes, sparse detail, soft gradients and restrained accent light.
 * Each district has a "drained" and a "lit" version that cross-fade as rooms are cleared.
 */
import type Phaser from 'phaser';
import { VIEW_W, VIEW_H } from './data';
import { Rng } from './rng';

export type District = 1 | 2 | 3;

interface BgPalette {
  skyTop: string; skyMid: string; skyHorizon: string;
  moon: string; moonShade: string; moonGlow: string; star: string; cloud: string;
  far: string; farWindow: string;
  midA: string; midB: string; midC: string; edge: string;
  windowDark: string; windowWarm: string; windowCool: string; windowRose: string;
  accentA: string; accentB: string; accentC: string; accentDim: string;
  floorTop: string; floorBottom: string; floorLine: string; horizonLine: string;
  puddle: string; puddleGlowA: string; puddleGlowB: string;
  text: string; textDim: string; sign: string; signDim: string;
}

const BASE_DRAINED = {
  skyTop: '#090d18', skyMid: '#0f1525', skyHorizon: '#1b2338',
  moon: '#b8c2d8', moonShade: '#95a0ba', moonGlow: 'rgba(150,170,210,0.07)', star: 'rgba(185,200,230,0.45)', cloud: 'rgba(24,32,52,0.55)',
  far: '#10172a', farWindow: '#2a3550',
  midA: '#141c31', midB: '#1a233c', midC: '#1f2a46', edge: 'rgba(6,9,17,0.65)',
  windowDark: '#1d2945',
  floorTop: '#172035', floorBottom: '#080c17', floorLine: 'rgba(190,205,235,0.055)', horizonLine: 'rgba(195,210,235,0.11)',
  puddle: '#1b2842',
  text: '#b4bdd2', textDim: '#77819b', signDim: '#6f7a93',
};

const BASE_LIT = {
  skyTop: '#0a1020', skyMid: '#15203c', skyHorizon: '#2f2b4c',
  moon: '#fff2d6', moonShade: '#ecd9b6', moonGlow: 'rgba(255,205,150,0.14)', star: 'rgba(255,236,208,0.65)', cloud: 'rgba(40,52,88,0.45)',
  far: '#16203a', farWindow: '#4c5f88',
  midA: '#1b2744', midB: '#222f52', midC: '#293861', edge: 'rgba(5,8,17,0.6)',
  windowDark: '#223055',
  floorTop: '#1a2747', floorBottom: '#080c19', floorLine: 'rgba(255,255,255,0.07)', horizonLine: 'rgba(255,235,210,0.18)',
  puddle: '#1f3054',
  text: '#f8f1e5', textDim: '#b9c1d9', signDim: '#7d89a6',
};

const PALETTES: Record<District, { drained: BgPalette; lit: BgPalette }> = {
  1: {
    drained: {
      ...BASE_DRAINED,
      windowWarm: '#4f4637', windowCool: '#365058', windowRose: '#4a3a40',
      accentA: '#6b5a42', accentB: '#3f5a5e', accentC: '#8b8b91', accentDim: '#3a4258',
      puddleGlowA: 'rgba(160,130,90,0.20)', puddleGlowB: 'rgba(90,140,140,0.14)', sign: '#8b8b91',
    },
    lit: {
      ...BASE_LIT,
      windowWarm: '#ffd093', windowCool: '#8fd6d2', windowRose: '#e8a38d',
      accentA: '#ffbe7d', accentB: '#89dccf', accentC: '#f5e2b8', accentDim: '#5e6a8a',
      puddleGlowA: 'rgba(255,180,110,0.34)', puddleGlowB: 'rgba(120,220,210,0.24)', sign: '#ffd9a8',
    },
  },
  2: {
    drained: {
      ...BASE_DRAINED,
      windowWarm: '#49484d', windowCool: '#355366', windowRose: '#493a4c',
      accentA: '#3e5d70', accentB: '#5a3d51', accentC: '#4a5372', accentDim: '#343f5a',
      puddleGlowA: 'rgba(90,140,170,0.18)', puddleGlowB: 'rgba(140,90,120,0.14)', sign: '#8b94ad',
    },
    lit: {
      ...BASE_LIT,
      windowWarm: '#d7c9b8', windowCool: '#9ce6ff', windowRose: '#ff9dc0',
      accentA: '#9ce6ff', accentB: '#ff9dc0', accentC: '#c9d4ff', accentDim: '#4b5e86',
      puddleGlowA: 'rgba(130,215,255,0.30)', puddleGlowB: 'rgba(255,140,185,0.24)', sign: '#d4f2ff',
    },
  },
  3: {
    drained: {
      ...BASE_DRAINED,
      windowWarm: '#4b463c', windowCool: '#3c4c5c', windowRose: '#4d3c46',
      accentA: '#6b5a46', accentB: '#5c4350', accentC: '#8c8d96', accentDim: '#3b435b',
      puddleGlowA: 'rgba(160,135,95,0.18)', puddleGlowB: 'rgba(130,95,115,0.14)', sign: '#8a8f9e',
    },
    lit: {
      ...BASE_LIT,
      windowWarm: '#ffd39a', windowCool: '#bfe4ff', windowRose: '#ffabc4',
      accentA: '#ffc27d', accentB: '#ff9db6', accentC: '#f5ead7', accentDim: '#5f6382',
      puddleGlowA: 'rgba(255,190,125,0.30)', puddleGlowB: 'rgba(255,150,180,0.22)', sign: '#f7e6ce',
    },
  },
};

const FONT = '"Sora", "Helvetica Neue", Arial, sans-serif';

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

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.lineTo(x + w - k, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + k);
  ctx.lineTo(x + w, y + h - k);
  ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
  ctx.lineTo(x + k, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - k);
  ctx.lineTo(x, y + k);
  ctx.quadraticCurveTo(x, y, x + k, y);
  ctx.closePath();
}

function fillRR(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, style: string | CanvasGradient): void {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = style;
  ctx.fill();
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, lw = 1.5): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function text(ctx: Ctx, str: string, x: number, y: number, size: number, color: string, opts: { weight?: number; spacing?: number; align?: CanvasTextAlign; glow?: number; alpha?: number } = {}): void {
  ctx.save();
  const anyCtx = ctx as unknown as { letterSpacing?: string };
  if ('letterSpacing' in ctx) anyCtx.letterSpacing = `${opts.spacing ?? 0}px`;
  ctx.font = `${opts.weight ?? 600} ${size}px ${FONT}`;
  ctx.textAlign = opts.align ?? 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = opts.alpha ?? 1;
  if (opts.glow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = opts.glow;
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.shadowBlur = 0;
    ctx.fillText(str, x, y);
  } else {
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }
  if ('letterSpacing' in ctx) anyCtx.letterSpacing = '0px';
  ctx.restore();
}

// -- atmosphere ---------------------------------------------------------------

function drawSky(ctx: Ctx, pal: BgPalette, lit: boolean, rng: Rng, moon: { x: number; y: number; r: number }, stars: number, clouds: Array<[number, number, number, number]>): void {
  ctx.fillStyle = lin(ctx, 0, 0, 0, VIEW_H, [[0, pal.skyTop], [0.52, pal.skyMid], [0.68, pal.skyHorizon], [1, pal.skyTop]]);
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  for (let i = 0; i < stars; i++) {
    const x = rng.next() * VIEW_W;
    const y = 20 + rng.next() * 330;
    const r = 0.5 + rng.next() * 0.9;
    ctx.fillStyle = pal.star;
    ctx.globalAlpha = (0.35 + rng.next() * 0.65) * (1 - y / 520) * (lit ? 1 : 0.55);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // thin horizontal clouds
  for (const [cx, cy, cw, ch] of clouds) {
    ctx.fillStyle = pal.cloud;
    fillRR(ctx, cx, cy, cw, ch, ch / 2, pal.cloud);
  }

  // moon halo + disc
  ctx.fillStyle = rad(ctx, moon.x, moon.y, moon.r * 0.4, moon.r * 3.6, [[0, lit ? pal.moonGlow : 'rgba(150,170,210,0.06)'], [0.6, lit ? 'rgba(255,180,150,0.04)' : 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0)']]);
  ctx.fillRect(moon.x - moon.r * 4, moon.y - moon.r * 4, moon.r * 8, moon.r * 8);
  ctx.beginPath();
  ctx.arc(moon.x, moon.y, moon.r, 0, Math.PI * 2);
  ctx.fillStyle = rad(ctx, moon.x - moon.r * 0.3, moon.y - moon.r * 0.3, moon.r * 0.1, moon.r * 1.35, [[0, pal.moon], [0.78, pal.moon], [1, pal.moonShade]]);
  ctx.fill();
  // one faint, soft-edged maria band keeps the disc from looking flat
  ctx.save();
  ctx.beginPath();
  ctx.arc(moon.x, moon.y, moon.r, 0, Math.PI * 2);
  ctx.clip();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = pal.moonShade;
  ctx.beginPath();
  ctx.ellipse(moon.x + moon.r * 0.3, moon.y + moon.r * 0.18, moon.r * 0.55, moon.r * 0.4, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function farSkyline(ctx: Ctx, pal: BgPalette, lit: boolean, rng: Rng, blocks: Array<[number, number, number]>, baseY = 454): void {
  for (const [x, w, h] of blocks) {
    ctx.fillStyle = pal.far;
    ctx.fillRect(x, baseY - h, w, h + 40);
    // sparse vertical window slits
    const cols = Math.max(1, Math.floor((w - 16) / 22));
    const rows = Math.floor((h - 16) / 34);
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        if (!rng.chance(0.16)) continue;
        ctx.fillStyle = lit ? pal.farWindow : pal.farWindow;
        ctx.globalAlpha = lit ? 0.55 : 0.42;
        ctx.fillRect(x + 10 + c * 22, baseY - h + 14 + r * 34, 4, 10);
      }
    }
    ctx.globalAlpha = 1;
  }
}

function sparseWindows(ctx: Ctx, pal: BgPalette, lit: boolean, rng: Rng, x: number, y: number, w: number, h: number, cols: number, rows: number, chance: number, colors: string[], opts: { w?: number; h?: number; padX?: number; padY?: number; glow?: boolean } = {}): void {
  const padX = opts.padX ?? 14;
  const padY = opts.padY ?? 14;
  const cw = (w - padX * 2) / cols;
  const ch = (h - padY * 2) / rows;
  const ww = opts.w ?? Math.min(16, cw * 0.42);
  const wh = opts.h ?? Math.min(26, ch * 0.55);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const on = rng.chance(lit ? chance * 1.9 : chance * 0.75);
      const col = on ? colors[rng.int(0, colors.length - 1)]! : pal.windowDark;
      const wx = x + padX + c * cw + (cw - ww) / 2;
      const wy = y + padY + r * ch + (ch - wh) / 2;
      ctx.save();
      if (on && lit && opts.glow !== false) { ctx.shadowColor = col; ctx.shadowBlur = 10; }
      ctx.globalAlpha = on ? 0.95 : 0.75;
      fillRR(ctx, wx, wy, ww, wh, Math.min(4, ww / 2), col);
      ctx.restore();
      if (on) {
        ctx.fillStyle = pal.edge;
        ctx.globalAlpha = 0.35;
        ctx.fillRect(wx + ww / 2 - 0.5, wy, 1, wh);
        ctx.globalAlpha = 1;
      }
    }
  }
}

/** A few tall, calm, softly lit window slabs (used on small facade sections). */
function windowSlab(ctx: Ctx, pal: BgPalette, lit: boolean, x: number, y: number, w: number, h: number, color: string | null, glow = true): void {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const wy = y + i * (h / 3) + 4;
    const wh = h / 3 - 10;
    if (color) {
      if (lit && glow) { ctx.shadowColor = color; ctx.shadowBlur = 10; }
      ctx.globalAlpha = 0.92;
    } else {
      ctx.globalAlpha = 0.8;
    }
    fillRR(ctx, x, wy, w, wh, 2, color ?? pal.windowDark);
  }
  ctx.restore();
}

function drawFloor(ctx: Ctx, pal: BgPalette, lit: boolean, horizon: number, puddles: Array<{ x: number; y: number; rx: number; ry: number; glow: string; glow2?: string }>, pool: string): void {
  ctx.fillStyle = lin(ctx, 0, horizon, 0, VIEW_H, [[0, pal.floorTop], [0.45, pal.floorTop], [1, pal.floorBottom]]);
  ctx.fillRect(0, horizon, VIEW_W, VIEW_H - horizon);

  // soft light pool on the fighting plane
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, horizon + 2, VIEW_W, VIEW_H - horizon);
  ctx.clip();
  const poolGrad = ctx.createRadialGradient(640, horizon + 112, 20, 640, horizon + 112, 520);
  poolGrad.addColorStop(0, pool);
  poolGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = poolGrad;
  ctx.fillRect(0, horizon, VIEW_W, VIEW_H - horizon);
  ctx.restore();

  // horizon glow + hairline
  ctx.fillStyle = lin(ctx, 0, horizon, 0, horizon + 90, [[0, lit ? 'rgba(255,220,190,0.10)' : 'rgba(170,190,225,0.05)'], [1, 'rgba(0,0,0,0)']]);
  ctx.fillRect(0, horizon, VIEW_W, 90);
  line(ctx, 0, horizon, VIEW_W, horizon, pal.horizonLine, 1.5);
  line(ctx, 0, horizon + 26, VIEW_W, horizon + 26, pal.horizonLine, 1);

  // very subtle perspective lines
  ctx.save();
  ctx.strokeStyle = pal.floorLine;
  ctx.lineWidth = 1;
  const vx = 640, vy = horizon - 60;
  const seamTop = horizon + 28;
  for (const bx of [-320, 120, 430, 850, 1160, 1600]) {
    const tx = vx + (bx - vx) * ((seamTop - vy) / (VIEW_H - horizon + 60));
    ctx.beginPath();
    ctx.moveTo(tx, seamTop);
    ctx.lineTo(bx, VIEW_H + 4);
    ctx.stroke();
  }
  for (const y of [horizon + 112, horizon + 208]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW_W, y);
    ctx.stroke();
  }
  ctx.restore();

  // puddles with soft glow
  for (const p of puddles) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = pal.puddle;
    ctx.globalAlpha = 0.46;
    ctx.fill();
    ctx.save();
    ctx.clip();
    const g1 = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.rx);
    g1.addColorStop(0, p.glow);
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.globalAlpha = 1;
    ctx.fillRect(p.x - p.rx, p.y - p.ry, p.rx * 2, p.ry * 2);
    if (p.glow2) {
      const g2 = ctx.createLinearGradient(p.x - p.rx * 0.5, 0, p.x + p.rx * 0.5, 0);
      g2.addColorStop(0, 'rgba(0,0,0,0)');
      g2.addColorStop(0.5, p.glow2);
      g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(p.x - p.rx, p.y - p.ry * 0.35, p.rx * 2, p.ry * 0.7);
    }
    ctx.restore();
    ctx.restore();
  }
}

// -- district 1: Lantern Market ------------------------------------------------

function drawD1(ctx: Ctx, pal: BgPalette, lit: boolean): void {
  const rng = new Rng('d1-minimal');
  drawSky(ctx, pal, lit, rng, { x: 1040, y: 132, r: 54 }, 20, [[90, 176, 230, 12], [880, 214, 300, 14], [520, 116, 160, 8]]);
  farSkyline(ctx, pal, lit, rng, [[-10, 120, 104], [140, 84, 156], [264, 108, 92], [548, 126, 140], [794, 104, 118], [972, 98, 166], [1112, 120, 110], [1224, 80, 140]]);

  // left building
  ctx.fillStyle = pal.midA;
  ctx.fillRect(-20, 292, 322, 196);
  ctx.fillStyle = pal.midB;
  fillRR(ctx, -20, 284, 334, 12, 3, pal.midB);
  windowSlab(ctx, pal, lit, 46, 320, 42, 86, lit ? pal.windowWarm : null);
  sparseWindows(ctx, pal, lit, rng, 190, 316, 100, 96, 2, 2, 0.2, [pal.windowCool, pal.windowWarm], { w: 22, h: 26 });
  // warm awning strip
  fillRR(ctx, 28, 426, 252, 14, 7, lit ? 'rgba(255,190,125,0.22)' : 'rgba(90,98,124,0.22)');
  // door
  fillRR(ctx, 128, 452, 58, 36, 6, lit ? 'rgba(255,190,125,0.20)' : 'rgba(40,50,74,0.7)');

  // centre lantern-market hall
  ctx.fillStyle = pal.midB;
  ctx.fillRect(334, 260, 346, 212);
  fillRR(ctx, 326, 250, 362, 12, 3, pal.midC);
  windowSlab(ctx, pal, lit, 372, 292, 46, 104, lit ? pal.windowWarm : null);
  windowSlab(ctx, pal, lit, 596, 292, 46, 104, lit ? pal.windowCool : null);
  // sign
  text(ctx, 'LANTERN', 507, 300, 30, lit ? pal.sign : pal.signDim, { weight: 600, spacing: 5, glow: lit ? 16 : 0, alpha: lit ? 0.96 : 0.85 });
  line(ctx, 462, 326, 552, 326, lit ? pal.accentA : pal.accentDim, 2);
  // big quiet shop-light band
  fillRR(ctx, 360, 410, 294, 42, 8, lit ? 'rgba(255,190,125,0.16)' : 'rgba(40,50,74,0.55)');
  line(ctx, 372, 428, 642, 428, lit ? 'rgba(255,215,165,0.28)' : 'rgba(140,155,190,0.14)', 1);
  line(ctx, 507, 414, 507, 448, pal.edge, 1.4);

  // right building
  ctx.fillStyle = pal.midC;
  ctx.fillRect(716, 316, 304, 162);
  fillRR(ctx, 706, 306, 324, 12, 3, pal.midB);
  sparseWindows(ctx, pal, lit, rng, 734, 340, 268, 92, 6, 2, 0.22, [pal.windowWarm, pal.windowCool, pal.windowRose], { w: 12, h: 28 });
  line(ctx, 734, 438, 1006, 438, pal.edge, 1);
  // far right tower
  ctx.fillStyle = pal.midA;
  ctx.fillRect(1072, 256, 240, 220);
  fillRR(ctx, 1064, 246, 256, 12, 3, pal.midB);
  sparseWindows(ctx, pal, lit, rng, 1094, 282, 190, 146, 4, 3, 0.2, [pal.windowCool, pal.windowWarm], { w: 10, h: 22 });

  // single calm lantern string
  const curve = (t: number): { x: number; y: number } => {
    const x = 30 + t * 1230;
    const y = 88 + 34 * Math.sin(t * Math.PI) + t * 18;
    return { x, y };
  };
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const p = curve(i / 40);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = lit ? 'rgba(230,210,190,0.35)' : 'rgba(150,165,195,0.22)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Kept clear of the moon and sparse enough to read as quiet lights, not clutter.
  const lanterns: Array<[number, number, 'A' | 'B' | 'C']> = [
    [0.09, 17, 'A'], [0.19, 12, 'B'], [0.30, 19, 'A'], [0.43, 12, 'C'],
    [0.55, 15, 'A'], [0.66, 10, 'B'], [0.93, 12, 'C'],
  ];
  for (const [t, r, key] of lanterns) {
    const p = curve(t);
    const color = key === 'A' ? pal.accentA : key === 'B' ? pal.accentB : pal.accentC;
    const cy = p.y + 10 + r;
    line(ctx, p.x, p.y, p.x, cy - r - 3, lit ? 'rgba(230,210,190,0.32)' : 'rgba(150,165,195,0.18)', 1);
    ctx.save();
    if (lit) { ctx.shadowColor = color; ctx.shadowBlur = 20; }
    ctx.fillStyle = lit ? color : pal.windowDark;
    ctx.globalAlpha = lit ? 0.92 : 0.82;
    ctx.beginPath();
    ctx.arc(p.x, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (lit) {
      ctx.fillStyle = 'rgba(255,255,255,0.30)';
      ctx.beginPath();
      ctx.arc(p.x - r * 0.28, cy - r * 0.3, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(160,172,200,0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = lit ? pal.accentC : pal.windowDark;
    ctx.globalAlpha = lit ? 0.85 : 0.7;
    ctx.fillRect(p.x - 2.5, cy - r - 3, 5, 4);
    ctx.globalAlpha = 1;
  }

  drawFloor(ctx, pal, lit, 454, [
    { x: 812, y: 610, rx: 168, ry: 27, glow: pal.puddleGlowA, glow2: pal.puddleGlowA },
    { x: 288, y: 650, rx: 112, ry: 21, glow: pal.puddleGlowB },
    { x: 1086, y: 562, rx: 82, ry: 13, glow: pal.puddleGlowA },
  ], lit ? 'rgba(255,184,120,0.07)' : 'rgba(150,175,220,0.045)');
}

// -- district 2: Arcade Alley ---------------------------------------------------

function drawD2(ctx: Ctx, pal: BgPalette, lit: boolean): void {
  const rng = new Rng('d2-minimal');
  drawSky(ctx, pal, lit, rng, { x: 1068, y: 116, r: 38 }, 14, [[700, 150, 280, 10], [120, 130, 200, 8]]);
  farSkyline(ctx, pal, lit, rng, [[-10, 100, 206], [116, 86, 152], [232, 112, 238], [688, 96, 180], [820, 110, 244], [974, 88, 140], [1100, 100, 214], [1236, 60, 170]]);

  // one clean elevated line
  ctx.strokeStyle = pal.far;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 404);
  ctx.lineTo(VIEW_W, 404);
  ctx.stroke();
  for (const px of [176, 656, 1112]) {
    ctx.fillStyle = pal.far;
    ctx.fillRect(px - 3, 404, 6, 54);
  }

  // left tower
  ctx.fillStyle = pal.midA;
  ctx.fillRect(38, 190, 258, 296);
  fillRR(ctx, 30, 180, 274, 12, 3, pal.midB);
  fillRR(ctx, 66, 220, 10, 96, 4, lit ? pal.accentB : pal.windowDark);
  fillRR(ctx, 94, 220, 10, 96, 4, pal.windowDark);
  fillRR(ctx, 142, 220, 124, 76, 8, lit ? 'rgba(156,230,255,0.16)' : 'rgba(36,48,76,0.85)');
  // sign
  text(ctx, 'ARCADE', 164, 344, 35, lit ? pal.sign : pal.signDim, { weight: 600, spacing: 6, glow: lit ? 18 : 0, alpha: lit ? 0.96 : 0.85 });
  line(ctx, 76, 364, 252, 364, lit ? pal.accentA : pal.accentDim, 2);
  // entrance
  fillRR(ctx, 108, 398, 122, 62, 8, lit ? 'rgba(16,26,48,0.92)' : 'rgba(13,19,36,0.92)');
  ctx.strokeStyle = lit ? 'rgba(156,230,255,0.55)' : 'rgba(120,140,180,0.22)';
  ctx.lineWidth = 1.5;
  rr(ctx, 108, 398, 122, 62, 8);
  ctx.stroke();
  ctx.fillStyle = pal.edge;
  ctx.globalAlpha = 0.5;
  ctx.fillRect(168.5, 404, 1.5, 56);
  ctx.globalAlpha = 1;

  // centre screen building
  ctx.fillStyle = pal.midB;
  ctx.fillRect(340, 236, 312, 250);
  fillRR(ctx, 330, 226, 332, 12, 3, pal.midC);
  // screen
  fillRR(ctx, 370, 280, 250, 146, 12, lin(ctx, 370, 280, 620, 426, lit ? [[0, '#0d1730'], [1, '#162344']] : [[0, '#0e162a'], [1, '#151e34']]));
  ctx.strokeStyle = lit ? 'rgba(156,230,255,0.28)' : 'rgba(120,140,180,0.16)';
  ctx.lineWidth = 1.5;
  rr(ctx, 370, 280, 250, 146, 12);
  ctx.stroke();
  if (lit) {
    ctx.save();
    ctx.globalAlpha = 0.10;
    ctx.fillStyle = lin(ctx, 370, 280, 620, 426, [[0, pal.accentA], [1, pal.accentB]]);
    rr(ctx, 370, 280, 250, 146, 12);
    ctx.fill();
    ctx.restore();
  }
  // abstract calm emblem: concentric rings
  const cx = 495, cy = 340;
  ctx.save();
  for (const [r, key, lw, alpha] of [[44, 'A', 3.5, 0.85], [27, 'B', 2.5, 0.55], [68, 'C', 1.2, 0.22]] as const) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = key === 'A' ? pal.accentA : key === 'B' ? pal.accentB : pal.accentC;
    ctx.globalAlpha = lit ? alpha : alpha * 0.35;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = lit ? pal.accentA : pal.accentDim;
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  text(ctx, 'LIVE', 388, 296, 10, lit ? pal.accentB : pal.textDim, { weight: 600, spacing: 2.5, align: 'left', alpha: lit ? 0.85 : 0.6 });
  // little console dots
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(483 + i * 12, 446, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = lit ? (i === 0 ? pal.accentA : i === 1 ? pal.accentB : pal.accentC) : pal.windowDark;
    ctx.fill();
  }

  // right tower
  ctx.fillStyle = pal.midC;
  ctx.fillRect(696, 274, 286, 212);
  fillRR(ctx, 688, 264, 300, 12, 3, pal.midB);
  fillRR(ctx, 722, 300, 4, 104, 2, lit ? pal.accentA : pal.accentDim);
  sparseWindows(ctx, pal, lit, rng, 752, 300, 100, 120, 2, 2, 0.32, [pal.windowCool, pal.windowRose, pal.windowWarm], { w: 20, h: 26 });
  text(ctx, 'OPEN', 902, 320, 20, lit ? pal.accentB : pal.textDim, { weight: 600, spacing: 4, glow: lit ? 12 : 0, alpha: lit ? 0.9 : 0.7 });
  line(ctx, 876, 338, 928, 338, lit ? pal.accentB : pal.accentDim, 1.5);

  // vending machines (three simple lit slabs)
  const machines: Array<[number, string]> = [[1048, pal.accentA], [1112, pal.accentB], [1176, pal.accentC]];
  for (const [mx, mc] of machines) {
    fillRR(ctx, mx, 376, 50, 82, 7, pal.midA);
    ctx.save();
    if (lit) { ctx.shadowColor = mc; ctx.shadowBlur = 16; }
    ctx.fillStyle = lit ? mc : pal.windowDark;
    ctx.globalAlpha = lit ? 0.34 : 0.75;
    fillRR(ctx, mx + 8, 386, 34, 46, 4, lit ? mc : pal.windowDark);
    ctx.globalAlpha = 1;
    ctx.restore();
    line(ctx, mx + 10, 442, mx + 40, 442, pal.edge, 1.2);
  }
  // right edge block
  ctx.fillStyle = pal.midA;
  ctx.fillRect(1246, 236, 60, 248);

  // one quiet overhead wire
  ctx.beginPath();
  ctx.moveTo(180, 202);
  ctx.quadraticCurveTo(446, 246, 712, 220);
  ctx.quadraticCurveTo(980, 196, 1200, 208);
  ctx.strokeStyle = lit ? 'rgba(200,215,240,0.18)' : 'rgba(140,160,200,0.14)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  drawFloor(ctx, pal, lit, 454, [
    { x: 352, y: 604, rx: 136, ry: 24, glow: pal.puddleGlowA, glow2: pal.puddleGlowB },
    { x: 858, y: 644, rx: 172, ry: 30, glow: pal.puddleGlowB, glow2: pal.puddleGlowA },
    { x: 1122, y: 574, rx: 86, ry: 13, glow: pal.puddleGlowA },
  ], lit ? 'rgba(140,210,255,0.065)' : 'rgba(150,175,220,0.04)');

  // faint reflections under the lit machines
  if (lit) {
    for (const [mx, mc] of machines) {
      const g = ctx.createLinearGradient(0, 458, 0, 560);
      g.addColorStop(0, 'rgba(255,255,255,0.10)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(mx + 6, 458, 38, 96);
    }
  }
}

// -- district 3: Rooftop Marquee ------------------------------------------------

function drawD3(ctx: Ctx, pal: BgPalette, lit: boolean): void {
  const rng = new Rng('d3-minimal');
  drawSky(ctx, pal, lit, rng, { x: 930, y: 168, r: 86 }, 30, [[520, 112, 280, 10], [1040, 254, 230, 12], [120, 300, 190, 8]]);
  farSkyline(ctx, pal, lit, rng, [[-10, 110, 76], [130, 86, 108], [268, 116, 64], [478, 92, 92], [704, 110, 58], [884, 86, 100], [1038, 108, 72], [1188, 100, 96]]);

  // water tower (calm silhouette)
  for (const off of [-24, 24]) {
    line(ctx, 148 + off, 348, 148 + off * 1.35, 456, pal.midB, 5);
  }
  line(ctx, 110, 386, 186, 412, pal.midB, 3);
  ctx.fillStyle = pal.midA;
  fillRR(ctx, 104, 260, 116, 92, 10, pal.midA);
  ctx.fillStyle = pal.midB;
  ctx.beginPath();
  ctx.moveTo(94, 264); ctx.lineTo(162, 208); ctx.lineTo(230, 264); ctx.closePath();
  ctx.fill();
  fillRR(ctx, 104, 342, 116, 9, 3, pal.midC);
  if (lit) {
    ctx.strokeStyle = 'rgba(255,214,160,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(214, 270); ctx.lineTo(219, 342);
    ctx.stroke();
  }

  // billboard
  line(ctx, 664, 394, 648, 458, pal.midB, 5);
  line(ctx, 956, 394, 972, 458, pal.midB, 5);
  fillRR(ctx, 560, 164, 500, 236, 12, pal.midB);
  fillRR(ctx, 570, 174, 480, 216, 7, lin(ctx, 570, 174, 1050, 390, lit ? [[0, '#121d3b'], [1, '#1d2c52']] : [[0, '#111a2f'], [1, '#18223b']]));
  ctx.strokeStyle = lit ? 'rgba(255,220,180,0.16)' : 'rgba(160,175,210,0.10)';
  ctx.lineWidth = 1;
  rr(ctx, 570, 174, 480, 216, 7);
  ctx.stroke();
  // single ring + dot motif
  ctx.save();
  const cx = 810, cy = 258;
  if (lit) { ctx.shadowColor = pal.accentA; ctx.shadowBlur = 22; }
  ctx.strokeStyle = lit ? pal.accentA : pal.accentDim;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = lit ? 'rgba(255,220,180,0.22)' : 'rgba(150,170,210,0.12)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = lit ? pal.accentB : pal.accentDim;
  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // billboard typography
  text(ctx, 'THE CURATOR', 810, 338, 29, lit ? pal.text : pal.textDim, { weight: 700, spacing: 5, glow: lit ? 10 : 0, alpha: lit ? 0.96 : 0.85 });
  text(ctx, lit ? 'NEON NEVER DIES' : 'COLOR IS A PRIVILEGE', 810, 366, 10.5, lit ? pal.accentB : pal.textDim, { weight: 600, spacing: 3.2, alpha: lit ? 0.85 : 0.65 });

  // minimal vents at right
  fillRR(ctx, 1128, 420, 84, 38, 6, pal.midA);
  fillRR(ctx, 1152, 396, 34, 26, 4, pal.midB);
  line(ctx, 1138, 432, 1202, 432, pal.edge, 1);
  fillRR(ctx, 1046, 438, 52, 20, 4, pal.midB);

  drawFloor(ctx, pal, lit, 454, [
    { x: 352, y: 612, rx: 166, ry: 27, glow: pal.puddleGlowA, glow2: pal.puddleGlowA },
    { x: 892, y: 646, rx: 180, ry: 31, glow: pal.puddleGlowB, glow2: pal.puddleGlowA },
    { x: 700, y: 558, rx: 88, ry: 13, glow: pal.puddleGlowA },
  ], lit ? 'rgba(255,205,160,0.065)' : 'rgba(150,175,220,0.04)');

  // roof-edge hairline accent
  line(ctx, 0, 458, VIEW_W, 458, lit ? 'rgba(255,205,160,0.32)' : 'rgba(160,175,210,0.14)', 2);
  // moon reflection shimmer on the big puddle
  if (lit) {
    const g = ctx.createLinearGradient(0, 628, 0, 668);
    g.addColorStop(0, 'rgba(255,240,210,0)');
    g.addColorStop(0.5, 'rgba(255,240,210,0.16)');
    g.addColorStop(1, 'rgba(255,240,210,0)');
    ctx.fillStyle = g;
    ctx.fillRect(858, 628, 68, 40);
  }
}

// -- public API -----------------------------------------------------------------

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
