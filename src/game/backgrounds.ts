/**
 * Code-drawn district backdrops for NEON INK.
 * Each district gets two full 1280×720 scenes — "drained" (muted, Syndicate grey) and "lit"
 * (full neon color) — which are cross-faded in-engine when a room is cleared.
 */
import type Phaser from 'phaser';
import { VIEW_W, VIEW_H } from './data';
import { Rng } from './rng';

export type District = 1 | 2 | 3;

interface BgPalette {
  skyTop: string; skyMid: string; skyHorizon: string;
  moon: string; moonShade: string; moonGlow: string; star: string; cloud: string;
  far: string; far2: string; mid: string; mid2: string; mid3: string; edge: string;
  winDark: string; winDim: string; winWarm: string; winCyan: string;
  magenta: string; cyan: string; yellow: string; orange: string; green: string; red: string; paper: string; violet: string;
  floorTop: string; floorMid: string; floorBottom: string; curb: string; floorLine: string; floorSeam: string;
  puddle: string; puddleHi: string; reflectionA: string; reflectionB: string; reflectionC: string;
  fg: string; fg2: string; awningA: string; awningB: string; brick: string;
}

const DRAINED: BgPalette = {
  skyTop: '#040713', skyMid: '#0c122c', skyHorizon: '#242146',
  moon: '#aeb6dd', moonShade: '#8a93c0', moonGlow: 'rgba(120,118,200,0.16)', star: '#7f8dc4', cloud: 'rgba(38,45,88,0.55)',
  far: '#11162f', far2: '#161c3a', mid: '#1b2142', mid2: '#222950', mid3: '#2a2f5c', edge: '#060915',
  winDark: '#171f3e', winDim: '#2c3d70', winWarm: '#544a73', winCyan: '#245a72',
  magenta: '#7e2b5f', cyan: '#2b6985', yellow: '#837237', orange: '#804f33', green: '#2f6a58', red: '#7a3448', paper: '#858bb0', violet: '#463b84',
  floorTop: '#1a2042', floorMid: '#101632', floorBottom: '#070a19', curb: '#2b3361', floorLine: '#2a3463', floorSeam: '#1d264c',
  puddle: '#1e2b57', puddleHi: '#3b5495', reflectionA: '#573568', reflectionB: '#28516b', reflectionC: '#5c5130',
  fg: '#04060f', fg2: '#0c1024', awningA: '#2d3159', awningB: '#3b2f5c', brick: '#20264a',
};

const LIT: BgPalette = {
  skyTop: '#070a24', skyMid: '#1c1950', skyHorizon: '#6a2b6e',
  moon: '#fff2c2', moonShade: '#f4d58c', moonGlow: 'rgba(255,184,120,0.32)', star: '#ffe9c9', cloud: 'rgba(118,74,160,0.42)',
  far: '#1c1b56', far2: '#252163', mid: '#272465', mid2: '#322c78', mid3: '#3f3488', edge: '#080812',
  winDark: '#1b1b4c', winDim: '#3c69b0', winWarm: '#ffd36b', winCyan: '#6ce9ff',
  magenta: '#ff2e88', cyan: '#22e6ff', yellow: '#ffe14a', orange: '#ff8a3d', green: '#63ffb0', red: '#ff4d5e', paper: '#fff4e0', violet: '#8f6bff',
  floorTop: '#2d2a6c', floorMid: '#1b1b4c', floorBottom: '#0b0c29', curb: '#5651b2', floorLine: '#4a469a', floorSeam: '#343178',
  puddle: '#22377e', puddleHi: '#7beeff', reflectionA: '#ff4fa2', reflectionB: '#31dcff', reflectionC: '#ffe14a',
  fg: '#070716', fg2: '#11102c', awningA: '#7a2a5e', awningB: '#2a4c8e', brick: '#342f76',
};

const FONT = '"Bungee", "Arial Black", sans-serif';
const FONT_BODY = '"Rajdhani", "Arial Narrow", sans-serif';

function lin(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [t, c] of stops) g.addColorStop(t, c);
  return g;
}

function rad(ctx: CanvasRenderingContext2D, x: number, y: number, r0: number, r1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [t, c] of stops) g.addColorStop(t, c);
  return g;
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.min(r, w / 2, h / 2);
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

function fill(ctx: CanvasRenderingContext2D, style: string | CanvasGradient): void {
  ctx.fillStyle = style;
  ctx.fill();
}

function stroke(ctx: CanvasRenderingContext2D, color: string, lw: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, edge?: string, lw = 2): void {
  fill(ctx, color);
  ctx.fillRect(x, y, w, h);
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = lw;
    ctx.strokeRect(x + lw / 2, y + lw / 2, w - lw, h - lw);
  }
}

function glowText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, lit: boolean, opts: { rot?: number; align?: CanvasTextAlign; font?: string; glow?: number; plate?: string; platePad?: number; edge?: string } = {}): void {
  ctx.save();
  ctx.translate(x, y);
  if (opts.rot) ctx.rotate(opts.rot);
  ctx.font = `${size}px ${opts.font ?? FONT}`;
  ctx.textAlign = opts.align ?? 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width;
  if (opts.plate) {
    const pad = opts.platePad ?? size * 0.35;
    const px = ctx.textAlign === 'center' ? -w / 2 - pad : ctx.textAlign === 'right' ? -w - pad : -pad;
    rr(ctx, px, -size * 0.68 - pad * 0.35, w + pad * 2, size * 1.36 + pad * 0.7, size * 0.22);
    fill(ctx, opts.plate);
    if (opts.edge) stroke(ctx, opts.edge, 3);
  }
  if (lit) {
    ctx.shadowColor = color;
    ctx.shadowBlur = opts.glow ?? size * 0.9;
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.shadowBlur = size * 0.25;
    ctx.fillText(text, 0, 0);
  } else {
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 2);
  }
  ctx.restore();
}

function drawSky(ctx: CanvasRenderingContext2D, pal: BgPalette, lit: boolean, rng: Rng, opts: { moonX: number; moonY: number; moonR: number; stars?: number } ): void {
  ctx.fillStyle = lin(ctx, 0, 0, 0, VIEW_H, [[0, pal.skyTop], [0.48, pal.skyMid], [0.68, pal.skyHorizon], [1, pal.skyTop]]);
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // stars
  const n = opts.stars ?? 110;
  for (let i = 0; i < n; i++) {
    const x = rng.next() * VIEW_W;
    const y = rng.next() * 400;
    const r = rng.next() * 1.8 + 0.5;
    const alpha = (1 - y / 480) * (lit ? 0.9 : 0.45) * (0.3 + rng.next() * 0.7);
    ctx.fillStyle = pal.star;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // moon glow + moon
  const { moonX: mx, moonY: my, moonR: mr } = opts;
  if (lit) {
    ctx.fillStyle = rad(ctx, mx, my, mr * 0.5, mr * 3.8, [[0, pal.moonGlow], [0.5, 'rgba(255,130,170,0.10)'], [1, 'rgba(0,0,0,0)']]);
    ctx.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
  }
  ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.fillStyle = rad(ctx, mx - mr * 0.35, my - mr * 0.35, mr * 0.1, mr * 1.35, [[0, pal.moon], [0.72, pal.moon], [1, pal.moonShade]]);
  ctx.fill();
  // moon craters / bands
  ctx.save();
  ctx.beginPath(); ctx.arc(mx, my, mr - 1, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = pal.moonShade; ctx.globalAlpha = lit ? 0.35 : 0.28;
  ctx.beginPath(); ctx.ellipse(mx - mr * 0.2, my + mr * 0.25, mr * 0.9, mr * 0.2, -0.25, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(mx + mr * 0.45, my - mr * 0.3, mr * 0.45, mr * 0.13, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(mx - mr * 0.35, my - mr * 0.28, mr * 0.16, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;

  // stylised clouds (long rounded bands)
  for (let i = 0; i < 6; i++) {
    const cy = 120 + i * 42 + rng.next() * 22;
    const cx = rng.next() * VIEW_W;
    const cw = 190 + rng.next() * 260;
    const ch = 10 + rng.next() * 12;
    ctx.fillStyle = pal.cloud;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + cw * 0.35, cy - ch * 0.5, cw * 0.45, ch * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSkyline(ctx: CanvasRenderingContext2D, pal: BgPalette, lit: boolean, rng: Rng, baseY: number, minH: number, maxH: number, color: string, windowChance: number, windowColors: string[]): void {
  let x = -20;
  while (x < VIEW_W + 30) {
    const w = 48 + rng.int(0, 75);
    const h = minH + rng.int(0, maxH - minH);
    const y = baseY - h;
    box(ctx, x, y, w, h + 80, color);
    if (rng.chance(0.4)) box(ctx, x + w * 0.25, y - 12, w * 0.5, 14, color);
    if (rng.chance(0.35)) {
      box(ctx, x + w * 0.42, y - 34, 3, 34, color);
      if (lit) { ctx.fillStyle = '#ff4d5e'; ctx.beginPath(); ctx.arc(x + w * 0.42 + 1.5, y - 36, 2.6, 0, Math.PI * 2); ctx.fill(); }
    }
    // windows
    const cols = Math.max(1, Math.floor((w - 14) / 13));
    const rows = Math.floor((h - 12) / 16);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!rng.chance(windowChance)) continue;
        const col = windowColors[rng.int(0, windowColors.length - 1)]!;
        ctx.fillStyle = col;
        ctx.globalAlpha = lit ? 0.85 : 0.55;
        ctx.fillRect(x + 8 + c * 13, y + 9 + r * 16, 6, 8);
      }
    }
    ctx.globalAlpha = 1;
    x += w - 4;
  }
}

function drawWindows(ctx: CanvasRenderingContext2D, pal: BgPalette, lit: boolean, rng: Rng, x: number, y: number, w: number, h: number, cols: number, rows: number, options: { padX?: number; padY?: number; warm?: number; litChance?: number } = {}): void {
  const padX = options.padX ?? 12;
  const padY = options.padY ?? 12;
  const cw = (w - padX * 2) / cols;
  const ch = (h - padY * 2) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = x + padX + c * cw;
      const wy = y + padY + r * ch;
      const ww = cw - 8;
      const wh = ch - 9;
      if (ww < 4 || wh < 4) continue;
      const roll = rng.next();
      let col: string = pal.winDark;
      if (roll < (lit ? (options.litChance ?? 0.45) : 0.16)) {
        const warmRoll = rng.next();
        if (warmRoll < (options.warm ?? 0.45)) col = pal.winWarm;
        else if (warmRoll < 0.8) col = pal.winCyan;
        else col = pal.winDim;
      }
      box(ctx, wx, wy, ww, wh, col, pal.edge, 2);
      if (lit && col !== pal.winDark) {
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(wx + 2, wy + 2, ww * 0.4, 2);
      }
      // mullions
      ctx.fillStyle = pal.edge;
      ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      ctx.fillRect(wx, wy + wh / 2 - 1, ww, 2);
    }
  }
}

function neonLine(ctx: CanvasRenderingContext2D, lit: boolean, x1: number, y1: number, x2: number, y2: number, color: string, lw: number, glow = 14): void {
  ctx.save();
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.lineCap = 'round';
  if (lit) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
  stroke(ctx, color, lw);
  if (lit) { ctx.shadowBlur = 0; stroke(ctx, '#ffffff', Math.max(1, lw * 0.32)); }
  ctx.restore();
}

function drawFloorBase(ctx: CanvasRenderingContext2D, pal: BgPalette, lit: boolean, opts: { horizon?: number; topSeam?: boolean } = {}): void {
  const hz = opts.horizon ?? 454;
  ctx.fillStyle = lin(ctx, 0, hz, 0, VIEW_H, [[0, pal.floorTop], [0.42, pal.floorMid], [1, pal.floorBottom]]);
  ctx.fillRect(0, hz, VIEW_W, VIEW_H - hz);
  // horizon glow band
  ctx.fillStyle = lin(ctx, 0, hz, 0, hz + 46, [[0, lit ? 'rgba(255,110,170,0.22)' : 'rgba(110,90,160,0.12)'], [1, 'rgba(0,0,0,0)']]);
  ctx.fillRect(0, hz, VIEW_W, 46);
  // curb / sidewalk edge
  box(ctx, 0, hz, VIEW_W, 9, pal.curb, pal.edge, 3);
  ctx.fillStyle = lit ? 'rgba(255,255,255,0.22)' : 'rgba(180,190,230,0.10)';
  ctx.fillRect(0, hz + 2, VIEW_W, 2);
  box(ctx, 0, hz + 9, VIEW_W, 24, lit ? '#221f57' : '#141b39');
  // sidewalk vertical joints
  ctx.strokeStyle = pal.floorLine; ctx.lineWidth = 2;
  for (let x = 34; x < VIEW_W; x += 112) {
    ctx.beginPath(); ctx.moveTo(x, hz + 10); ctx.lineTo(x - (x - 640) * 0.08, hz + 33); ctx.stroke();
  }
  // street side curb step
  box(ctx, 0, hz + 33, VIEW_W, 7, pal.curb, pal.edge, 3);
  ctx.fillStyle = lit ? 'rgba(255,225,74,0.28)' : 'rgba(120,130,180,0.16)';
  ctx.fillRect(0, hz + 35, VIEW_W, 2);

  // perspective pavement seams radiating from a vanishing area
  ctx.save();
  ctx.strokeStyle = pal.floorSeam;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.75;
  const vx = 640, vy = hz - 30;
  for (const bx of [-260, 70, 360, 640, 920, 1210, 1540]) {
    const t = (VIEW_H + 10 - vy) / (VIEW_H - hz);
    ctx.beginPath(); ctx.moveTo(vx + (bx - vx) * ((hz + 45 - vy) / (VIEW_H - hz)), hz + 45); ctx.lineTo(bx, VIEW_H + 10); ctx.stroke();
  }
  for (const y of [hz + 86, hz + 142, hz + 214]) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VIEW_W, y); ctx.stroke();
  }
  ctx.restore();

  // subtle highlight stripe across the combat band
  ctx.fillStyle = lin(ctx, 0, 520, 0, 650, [[0, 'rgba(255,255,255,0)'], [0.4, lit ? 'rgba(160,170,255,0.07)' : 'rgba(140,160,230,0.05)'], [1, 'rgba(255,255,255,0)']]);
  ctx.fillRect(0, 500, VIEW_W, 170);
}

function drawPuddle(ctx: CanvasRenderingContext2D, pal: BgPalette, lit: boolean, x: number, y: number, rx: number, ry: number, rng: Rng, reflections: string[] = [pal.reflectionA, pal.reflectionB, pal.reflectionC]): void {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  fill(ctx, pal.puddle);
  ctx.save();
  ctx.clip();
  // curved shine
  ctx.strokeStyle = pal.puddleHi; ctx.globalAlpha = lit ? 0.42 : 0.2; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(x - rx * 0.15, y - ry * 0.18, rx * 0.72, ry * 0.42, 0, Math.PI * 0.08, Math.PI * 0.95); ctx.stroke();
  ctx.globalAlpha = 1;
  // reflected neon streaks
  for (let i = 0; i < 4; i++) {
    const col = reflections[rng.int(0, reflections.length - 1)]!;
    const sx = x - rx * 0.55 + (i + 0.5) * (rx * 1.1 / 4) + rng.next() * 12;
    const sw = 6 + rng.next() * 10;
    ctx.fillStyle = col;
    ctx.globalAlpha = lit ? 0.46 : 0.22;
    ctx.fillRect(sx, y - ry * 0.65, sw, ry * 1.25);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  stroke(ctx, lit ? 'rgba(150,220,255,0.28)' : 'rgba(120,140,200,0.22)', 2.5);
  ctx.restore();
}

function scatterPaper(ctx: CanvasRenderingContext2D, pal: BgPalette, lit: boolean, rng: Rng, yMin = 520, yMax = 700, count = 14): void {
  for (let i = 0; i < count; i++) {
    const x = 40 + rng.next() * (VIEW_W - 80);
    const y = yMin + rng.next() * (yMax - yMin);
    const w = 8 + rng.next() * 9;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rng.next() * Math.PI);
    ctx.fillStyle = pal.paper;
    ctx.globalAlpha = lit ? 0.5 : 0.28;
    ctx.fillRect(-w / 2, -w / 4, w, w / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function wiring(ctx: CanvasRenderingContext2D, pal: BgPalette, x1: number, y1: number, x2: number, y2: number, sag: number, color = pal.edge, lw = 2.5): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + sag, x2, y2);
  stroke(ctx, color, lw);
}

function lantern(ctx: CanvasRenderingContext2D, pal: BgPalette, lit: boolean, x: number, y: number, rx: number, ry: number, color: string): void {
  // string cap + body
  ctx.fillStyle = pal.edge;
  ctx.fillRect(x - 3, y - ry - 6, 6, 7);
  ctx.fillRect(x - 2, y + ry - 1, 4, 7);
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (lit) {
    ctx.save();
    ctx.shadowColor = color; ctx.shadowBlur = 22;
    ctx.fillStyle = color; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.ellipse(x - rx * 0.25, y - ry * 0.28, rx * 0.3, ry * 0.36, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = pal.mid3; ctx.fill();
    stroke(ctx, color, 3);
  }
  ctx.strokeStyle = pal.edge; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(x - rx * 0.8, y); ctx.quadraticCurveTo(x, y - ry * 0.25, x + rx * 0.8, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - rx * 0.8, y + ry * 0.1); ctx.quadraticCurveTo(x, y + ry * 0.5, x + rx * 0.8, y + ry * 0.1); ctx.stroke();
}

// ═══════════════════════════════════════════════════════════════════════════
// DISTRICT 1 — LANTERN MARKET
// ═══════════════════════════════════════════════════════════════════════════

function drawD1(ctx: CanvasRenderingContext2D, pal: BgPalette, lit: boolean): void {
  const rng = new Rng('district-1-lantern-market');
  drawSky(ctx, pal, lit, rng, { moonX: 1060, moonY: 112, moonR: 58, stars: 120 });

  drawSkyline(ctx, pal, lit, rng, 452, 50, 175, pal.far, 0.28, [pal.winDim, pal.winWarm, pal.winCyan]);
  // distant pagoda silhouettes
  for (const [px, s] of [[355, 0.9], [610, 0.7], [800, 0.85]] as const) {
    const base = 452;
    for (let i = 0; i < 4; i++) {
      const w = (72 - i * 15) * s;
      const y = base - 90 * s - i * 30 * s;
      ctx.fillStyle = pal.far2;
      ctx.beginPath();
      ctx.moveTo(px - w, y);
      ctx.quadraticCurveTo(px, y - 14, px + w, y);
      ctx.lineTo(px + w * 0.72, y + 10);
      ctx.lineTo(px - w * 0.72, y + 10);
      ctx.closePath(); ctx.fill();
      box(ctx, px - w * 0.48, y + 10, w * 0.96, 25 * s, pal.far2);
      if (lit) { ctx.fillStyle = pal.winWarm; ctx.fillRect(px - 3, y + 16, 6, 9); }
    }
  }
  drawSkyline(ctx, pal, lit, rng, 456, 36, 95, pal.far2, 0.35, [pal.winDim, pal.winWarm]);

  // ── mid buildings ────────────────────────────────────────────────────────
  // far-left tea house
  box(ctx, -10, 238, 250, 250, pal.mid, pal.edge, 4);
  box(ctx, -10, 226, 266, 18, pal.mid2, pal.edge, 4);
  drawWindows(ctx, pal, lit, rng, 10, 262, 210, 112, 3, 2, { warm: 0.7, litChance: 0.6 });
  // sloped tea-house roof
  polyFill(ctx, [[-12, 226], [256, 226], [218, 196], [16, 196]], pal.mid2, pal.edge, 4);
  polyFill(ctx, [[12, 200], [222, 200], [210, 190], [26, 190]], lit ? '#53307e' : '#242a52', null, 0);
  // tea shop ground floor
  box(ctx, 6, 382, 212, 82, pal.mid2, pal.edge, 4);
  // awning
  for (let i = 0; i < 9; i++) {
    polyFill(ctx, [[10 + i * 23.5, 372], [33.5 + i * 23.5, 372], [30 + i * 23.5, 398], [8 + i * 23.5, 398]], i % 2 === 0 ? pal.awningA : pal.paper, pal.edge, 2.5);
  }
  // door + warm interior
  box(ctx, 40, 406, 62, 58, lit ? '#ffd36b' : pal.winWarm, pal.edge, 3);
  box(ctx, 123, 408, 72, 30, lit ? '#2c2f66' : pal.winDark, pal.edge, 2.5);
  // vertical TEA sign
  box(ctx, 222, 248, 26, 96, lit ? '#15163a' : '#12172f', pal.edge, 3);
  glowText(ctx, 'T', 235, 274, 25, lit ? pal.yellow : pal.yellow, lit, { glow: 16 });
  glowText(ctx, 'E', 235, 304, 25, lit ? pal.yellow : pal.yellow, lit, { glow: 16 });
  glowText(ctx, 'A', 235, 334, 25, lit ? pal.yellow : pal.yellow, lit, { glow: 16 });
  neonLine(ctx, lit, 223, 250, 223, 342, lit ? pal.cyan : pal.cyan, 3, 12);

  // noodle house (center-left)
  box(ctx, 258, 286, 278, 200, pal.mid3, pal.edge, 4);
  box(ctx, 250, 276, 294, 16, pal.mid2, pal.edge, 4);
  drawWindows(ctx, pal, lit, rng, 274, 304, 242, 72, 4, 1, { warm: 0.8, litChance: 0.55 });
  // big sign
  box(ctx, 292, 378, 214, 42, lit ? '#1a1842' : '#10152e', pal.edge, 3.5);
  glowText(ctx, 'NOODLES', 399, 399, 30, lit ? pal.orange : pal.orange, lit, { glow: 20 });
  // noodle bowl icon
  ctx.save();
  ctx.strokeStyle = lit ? pal.yellow : pal.yellow; ctx.lineWidth = 4; ctx.shadowColor = pal.yellow; ctx.shadowBlur = lit ? 12 : 0;
  ctx.beginPath(); ctx.arc(290, 392, 15, 0.15, Math.PI - 0.15); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(306, 386); ctx.lineTo(324, 372); ctx.moveTo(300, 382); ctx.lineTo(320, 364); ctx.stroke();
  ctx.restore();
  // noren curtains
  for (let i = 0; i < 4; i++) box(ctx, 286 + i * 54, 424, 46, 40, i % 2 === 0 ? (lit ? '#7b2a60' : pal.awningA) : (lit ? '#283d80' : pal.awningB), pal.edge, 2.5);
  // counter glow
  box(ctx, 280, 464, 230, 8, lit ? '#ffcf6a' : pal.winWarm, pal.edge, 2.5);

  // center narrow tower with vertical 24H sign
  box(ctx, 548, 214, 122, 250, pal.mid, pal.edge, 4);
  box(ctx, 540, 204, 138, 15, pal.mid2, pal.edge, 4);
  drawWindows(ctx, pal, lit, rng, 560, 234, 98, 122, 3, 3, { warm: 0.4, litChance: 0.5 });
  box(ctx, 572, 366, 74, 98, pal.mid2, pal.edge, 3.5);
  box(ctx, 590, 392, 38, 72, lit ? '#22a6c8' : pal.winCyan, pal.edge, 3);
  box(ctx, 550, 236, 26, 104, lit ? '#141539' : '#0e1229', pal.edge, 3);
  glowText(ctx, '24H', 563, 288, 18, lit ? pal.cyan : pal.cyan, lit, { rot: Math.PI / 2, glow: 14 });

  // arcade-ish right block: "LANTERN" hotel
  box(ctx, 686, 262, 282, 205, pal.mid2, pal.edge, 4);
  box(ctx, 678, 250, 298, 17, pal.mid3, pal.edge, 4);
  drawWindows(ctx, pal, lit, rng, 704, 280, 246, 96, 4, 2, { warm: 0.55, litChance: 0.5 });
  // balconies
  for (let i = 0; i < 4; i++) {
    box(ctx, 700 + i * 62, 330, 50, 7, pal.mid3, pal.edge, 2.5);
    for (let j = 0; j < 4; j++) box(ctx, 704 + i * 62 + j * 14, 314, 3, 18, pal.edge);
    line(ctx, 700 + i * 62, 315, 750 + i * 62, 315, pal.edge, 3);
  }
  box(ctx, 700, 382, 250, 72, pal.mid, pal.edge, 4);
  // hotel entrance
  box(ctx, 796, 402, 58, 58, lit ? '#ff5f9e' : pal.winWarm, pal.edge, 3);
  glowText(ctx, 'LANTERN', 824, 366, 27, lit ? pal.magenta : pal.magenta, lit, { plate: lit ? '#17163e' : '#10142b', platePad: 12, edge: pal.edge, glow: 18 });
  neonLine(ctx, lit, 706, 386, 944, 386, lit ? pal.cyan : pal.cyan, 2.5, 10);

  // far-right tall block
  box(ctx, 982, 196, 310, 272, pal.mid, pal.edge, 4);
  box(ctx, 974, 184, 326, 17, pal.mid2, pal.edge, 4);
  drawWindows(ctx, pal, lit, rng, 1000, 214, 276, 152, 5, 3, { warm: 0.5, litChance: 0.55, litChance2: undefined } as never);
  // corner shop
  box(ctx, 990, 382, 290, 74, pal.mid2, pal.edge, 4);
  for (let i = 0; i < 7; i++) {
    polyFill(ctx, [[996 + i * 41, 372], [1033 + i * 41, 372], [1028 + i * 41, 394], [994 + i * 41, 394]], i % 2 === 0 ? pal.awningB : pal.paper, pal.edge, 2.5);
  }
  box(ctx, 1004, 404, 96, 46, lit ? '#1fc6e6' : pal.winCyan, pal.edge, 3);
  glowText(ctx, 'OPEN', 1184, 420, 24, lit ? pal.green : pal.green, lit, { plate: lit ? '#13221f' : '#12182a', platePad: 10, edge: pal.edge, glow: 14 });
  glowText(ctx, 'MARKET', 1184, 446, 15, lit ? pal.paper : pal.paper, lit, { font: FONT_BODY, glow: 0 });

  // roofs details: AC boxes, antennas, billboards
  box(ctx, 300, 304, 34, 22, pal.mid2, pal.edge, 2.5); box(ctx, 306, 309, 10, 10, pal.winDark);
  box(ctx, 848, 210, 42, 26, pal.mid3, pal.edge, 2.5);
  wiring(ctx, pal, 316, 264, 514, 246, 24);
  wiring(ctx, pal, 900, 232, 1120, 214, 30);

  // lantern strings across the top
  const lanternData: Array<[number, number, number, string]> = [
    [120, 132, 21, pal.orange], [182, 152, 17, pal.magenta], [246, 141, 20, pal.yellow],
    [438, 164, 22, pal.orange], [506, 176, 17, pal.cyan], [630, 122, 20, pal.magenta], [694, 136, 18, pal.yellow],
    [874, 152, 22, pal.orange], [932, 166, 17, pal.magenta], [1120, 128, 23, pal.orange], [1192, 146, 18, pal.cyan], [1246, 130, 16, pal.yellow],
  ];
  wiring(ctx, pal, -20, 84, 420, 128, 42);
  wiring(ctx, pal, 420, 128, 860, 112, 36);
  wiring(ctx, pal, 860, 112, 1300, 86, 40);
  for (const [x, y, r, c] of lanternData) {
    wiring(ctx, pal, x - 34, y - 38, x + 34, y - 34, 16, pal.edge, 2);
    lantern(ctx, pal, lit, x, y, r, r * 1.12, c);
  }
  // big hero centerpiece lantern cluster
  lantern(ctx, pal, lit, 392, 92, 32, 36, pal.red);
  lantern(ctx, pal, lit, 458, 104, 22, 26, pal.yellow);

  // ── ground ───────────────────────────────────────────────────────────────
  drawFloorBase(ctx, pal, lit, { horizon: 454 });
  // market sidewalk props: crates & baskets away from the combat center
  const crate = (x: number, y: number, w: number, h: number, col: string, accent: string): void => {
    box(ctx, x, y, w, h, col, pal.edge, 3);
    ctx.strokeStyle = pal.edge; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x + 4, y + 7); ctx.lineTo(x + w - 4, y + h - 7); ctx.moveTo(x + w - 4, y + 7); ctx.lineTo(x + 4, y + h - 7); ctx.stroke();
    ctx.fillStyle = accent; ctx.fillRect(x + w * 0.32, y, w * 0.36, 5);
  };
  crate(70, 548, 50, 44, pal.mid3, lit ? pal.yellow : pal.winWarm);
  crate(118, 568, 38, 32, pal.mid2, lit ? pal.orange : pal.winDim);
  crate(1158, 560, 48, 40, pal.mid3, lit ? pal.cyan : pal.winDim);
  // puddles
  drawPuddle(ctx, pal, lit, 260, 608, 120, 26, rng, [pal.reflectionA, pal.reflectionC, pal.reflectionA]);
  drawPuddle(ctx, pal, lit, 700, 648, 165, 32, rng, [pal.reflectionB, pal.reflectionA, pal.reflectionC]);
  drawPuddle(ctx, pal, lit, 1050, 582, 95, 20, rng, [pal.reflectionC, pal.reflectionB, pal.reflectionA]);
  scatterPaper(ctx, pal, lit, rng, 500, 706, 16);

  // foreground silhouettes: big market stall / lantern stand in corners
  ctx.fillStyle = pal.fg;
  ctx.beginPath(); ctx.moveTo(0, 720); ctx.lineTo(0, 590); ctx.lineTo(58, 606); ctx.lineTo(74, 720); ctx.closePath(); ctx.fill();
  box(ctx, 22, 566, 34, 44, pal.fg, pal.fg, 0);
  lantern(ctx, pal, lit, 40, 552, 24, 27, lit ? pal.orange : pal.orange);
  ctx.fillStyle = pal.fg;
  ctx.beginPath(); ctx.moveTo(1280, 720); ctx.lineTo(1280, 612); ctx.lineTo(1234, 622); ctx.lineTo(1216, 720); ctx.closePath(); ctx.fill();
  lantern(ctx, pal, lit, 1252, 594, 19, 22, lit ? pal.magenta : pal.magenta);
  wiring(ctx, pal, 40, 512, 1252, 556, 66, pal.fg, 4);
}

function polyFill(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, color: string, edge?: string | null, lw = 2): void {
  ctx.beginPath();
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0], pts[i]![1]);
  ctx.closePath();
  fill(ctx, color);
  if (edge) stroke(ctx, edge, lw);
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, lw = 2): void {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); stroke(ctx, color, lw);
}

// ═══════════════════════════════════════════════════════════════════════════
// DISTRICT 2 — ARCADE ALLEY
// ═══════════════════════════════════════════════════════════════════════════

function drawD2(ctx: CanvasRenderingContext2D, pal: BgPalette, lit: boolean): void {
  const rng = new Rng('district-2-arcade-alley');
  drawSky(ctx, pal, lit, rng, { moonX: 980, moonY: 96, moonR: 44, stars: 70 });
  // distant skyline with glowing horizon
  drawSkyline(ctx, pal, lit, rng, 452, 90, 250, pal.far, 0.34, [pal.winDim, pal.winWarm, pal.winCyan, pal.magenta]);
  drawSkyline(ctx, pal, lit, rng, 458, 50, 130, pal.far2, 0.4, [pal.winDim, pal.winCyan]);

  // elevated rail bridge silhouette
  box(ctx, 0, 366, VIEW_W, 16, pal.mid, pal.edge, 4);
  for (let x = 60; x < VIEW_W; x += 190) {
    box(ctx, x, 382, 22, 78, pal.mid, pal.edge, 3);
    polyFill(ctx, [[x - 10, 382], [x + 11, 382], [x + 32, 398], [x + 32, 410], [x + 11, 402]], pal.mid, pal.edge, 3);
  }
  // bridge cross-braces
  for (let x = 0; x < VIEW_W; x += 42) {
    polyFill(ctx, [[x, 368], [x + 24, 368], [x + 38, 382], [x + 14, 382]], pal.mid2, pal.edge, 2);
    polyFill(ctx, [[x, 368], [x + 24, 368], [x + 10, 382], [x - 14, 382]], pal.mid2, pal.edge, 2);
  }

  // ── left: ARCADE building ────────────────────────────────────────────────
  box(ctx, -10, 168, 304, 320, pal.mid, pal.edge, 4);
  box(ctx, -10, 154, 316, 18, pal.mid2, pal.edge, 4);
  // brick texture hints
  ctx.save(); ctx.globalAlpha = 0.45; ctx.strokeStyle = pal.brick; ctx.lineWidth = 2;
  for (let y = 190; y < 450; y += 24) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(280, y); ctx.stroke(); }
  ctx.restore();
  drawWindows(ctx, pal, lit, rng, 6, 336, 80, 80, 1, 2, { warm: 0.3, litChance: 0.5 });
  drawWindows(ctx, pal, lit, rng, 190, 336, 78, 80, 1, 2, { warm: 0.3, litChance: 0.5 });
  // fire escape
  for (const fy of [346, 398]) {
    box(ctx, 198, fy, 74, 6, pal.mid3, pal.edge, 2.5);
    for (let i = 0; i < 5; i++) box(ctx, 202 + i * 16, fy - 20, 3, 20, pal.edge);
    line(ctx, 198, fy - 20, 272, fy - 20, pal.edge, 3);
  }
  line(ctx, 208, 402, 234, 448, pal.edge, 5); line(ctx, 214, 402, 240, 448, pal.edge, 5);
  // giant ARCADE sign
  glowText(ctx, 'ARCADE', 138, 236, 58, lit ? pal.cyan : pal.cyan, lit, { plate: lit ? '#121233' : '#0e132a', platePad: 22, edge: pal.edge, glow: 28 });
  neonLine(ctx, lit, 22, 274, 254, 274, lit ? pal.magenta : pal.magenta, 5, 16);
  // marquee bulbs
  for (let i = 0; i < 12; i++) {
    ctx.beginPath(); ctx.arc(28 + i * 20, 286, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = lit ? (i % 2 === 0 ? pal.yellow : pal.magenta) : pal.winDim; ctx.fill();
  }
  // arcade entrance
  box(ctx, 118, 350, 118, 108, pal.mid2, pal.edge, 4);
  ctx.beginPath(); ctx.moveTo(126, 456); ctx.lineTo(126, 392); ctx.quadraticCurveTo(177, 334, 228, 392); ctx.lineTo(228, 456); ctx.closePath();
  fill(ctx, lit ? '#1c2a62' : pal.winDark); stroke(ctx, pal.edge, 5);
  // doorway glow + checker floor hint
  ctx.beginPath(); ctx.moveTo(134, 456); ctx.lineTo(134, 398); ctx.quadraticCurveTo(177, 350, 220, 398); ctx.lineTo(220, 456); ctx.closePath();
  fill(ctx, lin(ctx, 0, 356, 0, 456, [[0, lit ? 'rgba(255,46,136,0.85)' : 'rgba(80,50,100,0.45)'], [0.5, lit ? 'rgba(34,230,255,0.75)' : 'rgba(45,70,110,0.35)'], [1, lit ? 'rgba(255,225,74,0.65)' : 'rgba(25,35,70,0.25)']]));
  glowText(ctx, 'INSERT COIN', 177, 436, 13, lit ? pal.yellow : pal.yellow, lit, { font: FONT_BODY, glow: 8 });
  // pixel invader above door? small
  pixelInvader(ctx, 160, 318, 4, lit ? pal.magenta : pal.magenta, lit);

  // ── center: giant CRT screen building ────────────────────────────────────
  box(ctx, 300, 248, 302, 240, pal.mid3, pal.edge, 4);
  box(ctx, 292, 236, 318, 16, pal.mid2, pal.edge, 4);
  // CRT housing
  box(ctx, 322, 262, 258, 170, pal.edge, pal.edge, 6);
  rr(ctx, 332, 272, 238, 150, 16);
  fill(ctx, lit ? '#101438' : '#0b1026'); stroke(ctx, pal.edge, 4);
  // screen content: pixel mask / space shooter
  ctx.save();
  rr(ctx, 332, 272, 238, 150, 16); ctx.clip();
  ctx.fillStyle = lit ? '#161b52' : '#0d1330'; ctx.fillRect(332, 272, 238, 150);
  // scanlines
  ctx.globalAlpha = 0.2; ctx.fillStyle = '#000'; for (let y = 274; y < 422; y += 6) ctx.fillRect(332, y, 238, 2); ctx.globalAlpha = 1;
  // pixel-art face / retro invader big
  pixelInvader(ctx, 451, 338, 10, lit ? pal.cyan : pal.cyan, lit, 1.15);
  pixelInvader(ctx, 380, 316, 5, lit ? pal.magenta : pal.magenta, lit, 1.0);
  pixelInvader(ctx, 524, 326, 5, lit ? pal.yellow : pal.yellow, lit, 1.0);
  glowText(ctx, 'HIGH SCORE', 451, 290, 15, lit ? pal.yellow : pal.winWarm, lit, { font: FONT_BODY, glow: 8 });
  glowText(ctx, '999900', 451, 404, 20, lit ? pal.paper : pal.paper, lit, { font: FONT_BODY, glow: 6 });
  ctx.restore();
  // TV legs / controls under screen
  box(ctx, 356, 432, 190, 26, pal.mid2, pal.edge, 3.5);
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(374 + i * 22, 445, 6, 0, Math.PI * 2); fill(ctx, lit ? (i === 0 ? pal.red : i === 1 ? pal.yellow : pal.cyan) : pal.winDim); stroke(ctx, pal.edge, 2); }
  box(ctx, 438, 439, 88, 12, lit ? '#22e6a0' : pal.winDim, pal.edge, 2);
  glowText(ctx, 'PLAY', 451, 470, 17, lit ? pal.magenta : pal.magenta, lit, { font: FONT_BODY, glow: 10 });

  // ── right-center: VS tower ───────────────────────────────────────────────
  box(ctx, 618, 188, 276, 300, pal.mid, pal.edge, 4);
  box(ctx, 610, 176, 292, 17, pal.mid2, pal.edge, 4);
  drawWindows(ctx, pal, lit, rng, 636, 208, 240, 120, 4, 2, { warm: 0.35, litChance: 0.5 });
  // vertical neon signs
  box(ctx, 626, 206, 46, 140, lit ? '#15143b' : '#0f122b', pal.edge, 3.5);
  glowText(ctx, 'VS', 649, 246, 30, lit ? pal.magenta : pal.magenta, lit, { glow: 18 });
  glowText(ctx, 'NEON', 649, 296, 19, lit ? pal.cyan : pal.cyan, lit, { rot: Math.PI / 2, glow: 14 });
  // big arcade joystick icon sign
  box(ctx, 700, 344, 176, 62, lit ? '#191640' : '#10142c', pal.edge, 4);
  glowText(ctx, 'VS FIGHTER', 788, 366, 19, lit ? pal.yellow : pal.yellow, lit, { glow: 12 });
  glowText(ctx, 'CHALLENGER READY', 788, 390, 13, lit ? pal.paper : pal.paper, lit, { font: FONT_BODY, glow: 0 });
  // neon arrows and pipe
  neonLine(ctx, lit, 716, 328, 858, 328, lit ? pal.magenta : pal.magenta, 4, 14);
  polyFill(ctx, [[858, 320], [876, 328], [858, 336]], lit ? pal.magenta : pal.magenta, null);
  // rooftop giant gamepad silhouette sign
  box(ctx, 748, 128, 130, 48, pal.mid2, pal.edge, 4);
  rr(ctx, 760, 142, 106, 24, 12); fill(ctx, lit ? '#2d2d70' : pal.mid3); stroke(ctx, pal.edge, 3);
  ctx.fillStyle = lit ? pal.cyan : pal.winDim; ctx.fillRect(776, 150, 16, 5); ctx.fillRect(781, 145, 6, 15);
  for (const cx of [836, 848]) { ctx.beginPath(); ctx.arc(cx, 153, 4, 0, Math.PI * 2); fill(ctx, lit ? pal.magenta : pal.winDim); }
  glowText(ctx, 'GAME', 860, 210, 28, lit ? pal.cyan : pal.cyan, lit, { plate: lit ? '#13143a' : '#0f132b', platePad: 10, edge: pal.edge, glow: 16 });

  // ── right: tall neon building + vending machines ─────────────────────────
  box(ctx, 926, 152, 380, 330, pal.mid2, pal.edge, 4);
  box(ctx, 916, 138, 394, 18, pal.mid3, pal.edge, 4);
  drawWindows(ctx, pal, lit, rng, 950, 176, 328, 128, 5, 2, { warm: 0.4, litChance: 0.5 });
  // rooftop antenna
  line(ctx, 1130, 138, 1130, 84, pal.edge, 5); line(ctx, 1110, 100, 1150, 100, pal.edge, 4); line(ctx, 1118, 114, 1142, 114, pal.edge, 4);
  ctx.beginPath(); ctx.arc(1130, 80, 6, 0, Math.PI * 2); fill(ctx, lit ? pal.red : pal.winDim);
  // huge vertical neon sign OPEN
  box(ctx, 1186, 194, 62, 184, lit ? '#16133d' : '#10122b', pal.edge, 4);
  glowText(ctx, 'OPEN', 1217, 250, 25, lit ? pal.cyan : pal.cyan, lit, { rot: Math.PI / 2, glow: 18 });
  // ground floor
  box(ctx, 936, 364, 360, 90, pal.mid, pal.edge, 4);
  // vending machines
  for (let i = 0; i < 2; i++) {
    const vx = 984 + i * 92;
    box(ctx, vx, 354, 74, 100, lit ? (i === 0 ? '#20308a' : '#7b2360') : pal.mid3, pal.edge, 4);
    box(ctx, vx + 8, 364, 46, 62, lit ? (i === 0 ? '#7df3ff' : '#ff8bc4') : pal.winCyan, pal.edge, 3);
    // bottles/cans
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      ctx.fillStyle = lit ? (c % 2 === 0 ? pal.paper : i === 0 ? pal.yellow : pal.cyan) : pal.winDark;
      rr(ctx, vx + 12 + c * 10, 370 + r * 18, 6, 12, 2); ctx.fill();
    }
    box(ctx, vx + 58, 374, 9, 22, pal.edge);
    for (let k = 0; k < 3; k++) box(ctx, vx + 58, 402 + k * 10, 9, 5, lit ? pal.yellow : pal.winDim);
    box(ctx, vx + 8, 434, 50, 10, pal.edge);
    glowText(ctx, i === 0 ? 'COLA' : 'INK', vx + 37, 346, 13, lit ? pal.yellow : pal.winWarm, lit, { font: FONT_BODY, glow: 8 });
  }
  // glowing doorway far right
  box(ctx, 1196, 384, 66, 70, lit ? '#21c8e6' : pal.winCyan, pal.edge, 3.5);
  box(ctx, 1222, 384, 5, 70, pal.edge);
  // signs above
  glowText(ctx, 'GAME CENTER', 1098, 342, 20, lit ? pal.magenta : pal.magenta, lit, { glow: 14 });

  // cables
  wiring(ctx, pal, 140, 174, 450, 196, 30);
  wiring(ctx, pal, 450, 196, 760, 160, 26);
  wiring(ctx, pal, 890, 150, 1180, 180, 34);
  wiring(ctx, pal, 170, 258, 900, 244, 48, pal.edge, 2);

  // ── ground ───────────────────────────────────────────────────────────────
  drawFloorBase(ctx, pal, lit, { horizon: 454 });
  // arcade carpet-style arrows / chevrons near edges
  ctx.save(); ctx.globalAlpha = lit ? 0.4 : 0.2;
  for (let i = 0; i < 5; i++) {
    const ax = 100 + i * 34, ay = 500;
    polyFill(ctx, [[ax, ay], [ax + 14, ay], [ax + 24, ay + 12], [ax + 14, ay + 24], [ax, ay + 24], [ax + 10, ay + 12]], lit ? pal.cyan : pal.winDim, null);
  }
  for (let i = 0; i < 4; i++) {
    const ax = 1090 + i * 34, ay = 682;
    polyFill(ctx, [[ax + 24, ay], [ax + 10, ay], [ax, ay + 12], [ax + 10, ay + 24], [ax + 24, ay + 24], [ax + 14, ay + 12]], lit ? pal.magenta : pal.winDim, null);
  }
  ctx.restore();
  drawPuddle(ctx, pal, lit, 250, 592, 130, 27, rng, [pal.reflectionB, pal.reflectionA, pal.reflectionB]);
  drawPuddle(ctx, pal, lit, 660, 634, 190, 36, rng, [pal.reflectionA, pal.reflectionB, pal.reflectionC, pal.reflectionA]);
  drawPuddle(ctx, pal, lit, 1080, 590, 120, 24, rng, [pal.reflectionC, pal.reflectionA, pal.reflectionB]);
  scatterPaper(ctx, pal, lit, rng, 500, 706, 12);

  // foreground: arcade cabinet silhouette bottom-left + cable spool bottom-right
  ctx.fillStyle = pal.fg;
  rr(ctx, -10, 604, 96, 130, 10); ctx.fill();
  rr(ctx, 8, 622, 62, 42, 6); fill(ctx, pal.fg); stroke(ctx, lit ? pal.cyan : pal.fg2, 3);
  if (lit) { ctx.save(); ctx.shadowColor = pal.cyan; ctx.shadowBlur = 16; stroke(ctx, pal.cyan, 3); ctx.restore(); }
  ctx.fillStyle = pal.fg;
  ctx.beginPath(); ctx.arc(1260, 668, 52, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(1260, 668, 34, 0, Math.PI * 2); fill(ctx, pal.fg2);
  if (lit) { ctx.save(); ctx.shadowColor = pal.magenta; ctx.shadowBlur = 12; stroke(ctx, pal.magenta, 3); ctx.restore(); }
}

function pixelInvader(ctx: CanvasRenderingContext2D, cx: number, cy: number, cell: number, color: string, lit: boolean, scale = 1): void {
  const pattern = [
    '00100000100',
    '00010001000',
    '00111111100',
    '01101110110',
    '11111111111',
    '10111111101',
    '10100000101',
    '00011011000',
  ];
  ctx.save();
  if (lit) { ctx.shadowColor = color; ctx.shadowBlur = cell * 2.4; }
  ctx.fillStyle = color;
  const w = pattern[0]!.length * cell * scale;
  const h = pattern.length * cell * scale;
  for (let r = 0; r < pattern.length; r++) {
    for (let c = 0; c < pattern[r]!.length; c++) {
      if (pattern[r]![c] === '1') {
        ctx.fillRect(Math.round(cx - w / 2 + c * cell * scale), Math.round(cy - h / 2 + r * cell * scale), Math.ceil(cell * scale), Math.ceil(cell * scale));
      }
    }
  }
  ctx.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
// DISTRICT 3 — ROOFTOP MARQUEE
// ═══════════════════════════════════════════════════════════════════════════

function drawD3(ctx: CanvasRenderingContext2D, pal: BgPalette, lit: boolean): void {
  const rng = new Rng('district-3-rooftop-marquee');
  drawSky(ctx, pal, lit, rng, { moonX: 932, moonY: 154, moonR: 92, stars: 190 });

  // far skyline (below rooftop horizon)
  drawSkyline(ctx, pal, lit, rng, 456, 40, 180, pal.far, 0.35, [pal.winDim, pal.winWarm, pal.winCyan, pal.magenta]);
  drawSkyline(ctx, pal, lit, rng, 464, 20, 95, pal.far2, 0.45, [pal.winDim, pal.winCyan, pal.winWarm]);
  // light beams in the sky
  if (lit) {
    for (const [bx, spread, alpha] of [[240, 120, 0.1], [1140, -100, 0.09], [760, 60, 0.06]] as const) {
      ctx.save();
      ctx.fillStyle = lin(ctx, bx, 430, bx + spread, 0, [[0, `rgba(255,225,140,${alpha * 2.6})`], [1, 'rgba(255,225,140,0)']]);
      ctx.beginPath(); ctx.moveTo(bx - 14, 430); ctx.lineTo(bx + 14, 430); ctx.lineTo(bx + spread + 110, 0); ctx.lineTo(bx + spread - 110, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  // ── water tower (left) ───────────────────────────────────────────────────
  ctx.save();
  const wtX = 148;
  // legs
  for (const off of [-46, -16, 16, 46]) {
    line(ctx, wtX + off, 322, wtX + off * 1.35, 462, pal.edge, 8);
    line(ctx, wtX + off, 322, wtX + off * 1.35, 462, pal.mid2, 4);
  }
  line(ctx, wtX - 58, 380, wtX + 58, 420, pal.edge, 5); line(ctx, wtX + 58, 380, wtX - 58, 420, pal.edge, 5);
  // tank
  rr(ctx, wtX - 66, 214, 132, 112, 18); fill(ctx, pal.mid); stroke(ctx, pal.edge, 5);
  // staves
  for (let i = 1; i < 5; i++) line(ctx, wtX - 64 + i * 26, 218, wtX - 64 + i * 26, 322, pal.edge, 2.5);
  box(ctx, wtX - 72, 300, 144, 10, pal.mid3, pal.edge, 4);
  // conical roof
  polyFill(ctx, [[wtX - 76, 216], [wtX, 158], [wtX + 76, 216]], pal.mid2, pal.edge, 5);
  polyFill(ctx, [[wtX - 54, 206], [wtX, 170], [wtX + 12, 206]], lit ? '#5b4a9e' : '#2e3260', null);
  line(ctx, wtX, 158, wtX, 134, pal.edge, 5);
  // graffiti eye on tank
  ctx.beginPath(); ctx.ellipse(wtX + 6, 262, 26, 15, 0, 0, Math.PI * 2); fill(ctx, lit ? '#1e1b4a' : '#161b37'); stroke(ctx, lit ? pal.magenta : pal.magenta, 3.5);
  ctx.beginPath(); ctx.arc(wtX + 6, 262, 6.5, 0, Math.PI * 2); fill(ctx, lit ? pal.magenta : pal.winDim);
  ctx.restore();

  // ── billboard / marquee (center) ─────────────────────────────────────────
  // support struts
  for (const sx of [628, 758, 888, 1018]) {
    line(ctx, sx, 392, sx - 22, 458, pal.edge, 7);
    line(ctx, sx, 392, sx + 22, 458, pal.edge, 7);
    line(ctx, sx, 392, sx - 22, 458, pal.mid3, 3);
    line(ctx, sx, 392, sx + 22, 458, pal.mid3, 3);
  }
  // frame
  box(ctx, 540, 126, 560, 286, pal.edge, pal.edge, 8);
  rr(ctx, 550, 136, 540, 266, 8); fill(ctx, lin(ctx, 550, 136, 1090, 402, lit ? [[0, '#2a145f'], [0.45, '#7c1c74'], [1, '#1c2c89']] : [[0, '#171b3a'], [0.5, '#23214a'], [1, '#141a38']])); stroke(ctx, pal.edge, 5);
  // frame bulbs
  for (let i = 0; i < 20; i++) {
    const bx = 562 + i * 27.4;
    for (const by of [131, 407]) {
      ctx.beginPath(); ctx.arc(bx, by, 4.4, 0, Math.PI * 2);
      ctx.save(); if (lit) { ctx.shadowColor = i % 2 === 0 ? pal.yellow : pal.magenta; ctx.shadowBlur = 10; }
      ctx.fillStyle = lit ? (i % 2 === 0 ? pal.yellow : pal.magenta) : pal.winDim; ctx.fill(); ctx.restore();
    }
  }
  // billboard art
  ctx.save();
  rr(ctx, 550, 136, 540, 266, 8); ctx.clip();
  // sunburst rays
  ctx.save();
  ctx.translate(820, 268);
  for (let i = 0; i < 16; i++) {
    ctx.rotate((Math.PI * 2) / 16);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(330, -34); ctx.lineTo(330, 34); ctx.closePath();
    ctx.fillStyle = lit ? (i % 2 === 0 ? 'rgba(255,225,74,0.12)' : 'rgba(255,46,136,0.10)') : 'rgba(150,150,210,0.05)';
    ctx.fill();
  }
  ctx.restore();
  // giant Syndicate eye / paint sun
  ctx.beginPath(); ctx.ellipse(820, 262, 142, 86, 0, 0, Math.PI * 2);
  fill(ctx, lit ? '#0e0d2c' : '#0f132a'); stroke(ctx, lit ? pal.yellow : pal.magenta, 7);
  ctx.beginPath(); ctx.arc(820, 262, 56, 0, Math.PI * 2);
  fill(ctx, lit ? rad(ctx, 800, 242, 6, 62, [[0, pal.yellow], [0.55, pal.orange], [1, pal.magenta]]) : pal.mid3); stroke(ctx, pal.edge, 5);
  ctx.beginPath(); ctx.arc(820, 262, 26, 0, Math.PI * 2); fill(ctx, lit ? '#14113a' : '#0e1226');
  ctx.beginPath(); ctx.arc(804, 246, 10, 0, Math.PI * 2); fill(ctx, lit ? '#fff4e0' : pal.winDim);
  // paint drips
  for (const [dx, dl, col] of [[682, 64, lit ? pal.magenta : pal.mid3], [724, 36, lit ? pal.cyan : pal.mid3], [940, 54, lit ? pal.yellow : pal.mid3], [978, 80, lit ? pal.magenta : pal.mid3]] as const) {
    rr(ctx, dx - 5, 320, 10, dl, 5); fill(ctx, col);
  }
  // main billboard type
  glowText(ctx, 'THE CURATOR', 820, 174, 56, lit ? pal.paper : '#c9cbe6', lit, { glow: 18, edge: pal.edge });
  glowText(ctx, lit ? 'NEON NEVER DIES' : 'COLOR IS A PRIVILEGE', 820, 376, 21, lit ? pal.yellow : pal.magenta, lit, { font: FONT_BODY, glow: 12 });
  ctx.restore();
  // top spotlights
  for (const lx of [570, 1070]) {
    box(ctx, lx - 16, 100, 32, 26, pal.mid3, pal.edge, 3.5);
    box(ctx, lx - 9, 92, 18, 12, pal.mid2, pal.edge, 3);
    if (lit) {
      ctx.save();
      ctx.fillStyle = lin(ctx, lx, 100, lx + (lx < 800 ? -80 : 80), 400, [[0, 'rgba(255,240,180,0.22)'], [1, 'rgba(255,240,180,0)']]);
      ctx.beginPath(); ctx.moveTo(lx - 8, 108); ctx.lineTo(lx + 8, 108); ctx.lineTo(lx + (lx < 800 ? 60 : 180), 420); ctx.lineTo(lx + (lx < 800 ? -160 : 60), 420); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  // ── side skyline buildings above roof? keep open sky; AC units & railings on roof edge ──
  // rooftop vent boxes right
  box(ctx, 1104, 400, 112, 54, pal.mid2, pal.edge, 4);
  drawGrid(ctx, 1112, 408, 96, 34, 12, 9, pal.winDark, pal.edge);
  box(ctx, 1144, 378, 34, 24, pal.mid3, pal.edge, 3.5);
  ctx.beginPath(); ctx.arc(1161, 378, 17, Math.PI, Math.PI * 2); fill(ctx, pal.mid3); stroke(ctx, pal.edge, 3.5);
  // pipes
  rr(ctx, 234, 432, 86, 12, 6); fill(ctx, pal.mid3); stroke(ctx, pal.edge, 3);
  rr(ctx, 300, 432, 12, 30, 4); fill(ctx, pal.mid3); stroke(ctx, pal.edge, 3);

  // low roof railing silhouette line (behind actors) — gap at center for view
  for (const [rx0, rx1] of [[0, 260], [1090, 1280]] as const) {
    line(ctx, rx0, 440, rx1, 440, pal.edge, 6);
    line(ctx, rx0, 456, rx1, 456, pal.edge, 4);
    for (let x = rx0 + 12; x <= rx1; x += 34) line(ctx, x, 438, x, 458, pal.edge, 4);
  }

  // ── rooftop floor ────────────────────────────────────────────────────────
  drawFloorBase(ctx, pal, lit, { horizon: 454 });
  // slab seams for rooftop feel
  ctx.save();
  ctx.strokeStyle = pal.floorSeam; ctx.lineWidth = 4;
  for (const y of [516, 594, 684]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VIEW_W, y); ctx.stroke(); }
  ctx.restore();
  // hazard stripe strip along roof edge
  for (let i = 0; i < 34; i++) {
    polyFill(ctx, [[i * 40, 464], [i * 40 + 18, 464], [i * 40 + 8, 476], [i * 40 - 10, 476]], i % 2 === 0 ? (lit ? pal.yellow : pal.winWarm) : pal.edge, null);
  }
  // puddles with moon reflection
  drawPuddle(ctx, pal, lit, 360, 606, 150, 30, rng, [pal.reflectionC, pal.reflectionA, pal.reflectionB]);
  drawPuddle(ctx, pal, lit, 900, 648, 190, 38, rng, [pal.reflectionA, pal.reflectionC, pal.reflectionB]);
  drawPuddle(ctx, pal, lit, 690, 562, 92, 17, rng, [pal.reflectionB, pal.reflectionC]);
  scatterPaper(ctx, pal, lit, rng, 500, 706, 10);

  // paint cans & props near edges
  const can = (x: number, y: number, col: string, label: string): void => {
    rr(ctx, x, y, 30, 34, 5); fill(ctx, pal.mid3); stroke(ctx, pal.edge, 3);
    ctx.beginPath(); ctx.ellipse(x + 15, y, 15, 6, 0, 0, Math.PI * 2); fill(ctx, col); stroke(ctx, pal.edge, 2.5);
    ctx.fillStyle = col; rr(ctx, x + 5, y + 8, 8, 16, 4); ctx.fill();
    ctx.fillStyle = pal.edge; ctx.fillRect(x + 18, y + 10, 7, 12);
    if (label) { ctx.fillStyle = pal.winDim; ctx.fillRect(x + 4, y + 24, 22, 3); }
  };
  can(224, 610, lit ? pal.magenta : pal.mid, 'x');
  can(258, 626, lit ? pal.cyan : pal.mid2, '');
  can(1044, 590, lit ? pal.yellow : pal.mid2, 'x');

  // foreground silhouettes: vent stack left + satellite dish right
  ctx.fillStyle = pal.fg;
  rr(ctx, -14, 616, 88, 120, 8); ctx.fill();
  box(ctx, 10, 586, 40, 36, pal.fg); box(ctx, 20, 568, 20, 22, pal.fg);
  if (lit) { ctx.save(); ctx.shadowColor = pal.magenta; ctx.shadowBlur = 12; line(ctx, 30, 606, 30, 640, pal.magenta, 3); ctx.restore(); }
  ctx.beginPath(); ctx.ellipse(1244, 644, 34, 46, 0.25, 0, Math.PI * 2); fill(ctx, pal.fg);
  line(ctx, 1264, 664, 1276, 716, pal.fg, 9);
  // moonlit rim
  ctx.save(); ctx.globalAlpha = lit ? 0.45 : 0.2; ctx.beginPath(); ctx.ellipse(1244, 644, 34, 46, 0.25, Math.PI * 0.9, Math.PI * 1.7); stroke(ctx, pal.moon, 3); ctx.restore();
}

function drawGrid(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cols: number, rows: number, fillCol: string, edge: string): void {
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    ctx.fillStyle = (r + c) % 2 === 0 ? fillCol : '#0e1229';
    ctx.fillRect(x + (c * w) / cols, y + (r * h) / rows, w / cols - 1.5, h / rows - 1.5);
  }
  ctx.strokeStyle = edge; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
}

// ═══════════════════════════════════════════════════════════════════════════
// public generation API
// ═══════════════════════════════════════════════════════════════════════════

function renderDistrict(district: District, lit: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const ctx = canvas.getContext('2d')!;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const pal = lit ? LIT : DRAINED;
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
