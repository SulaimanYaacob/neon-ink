/**
 * Pixel-art arenas for NEON INK — dark-fantasy gothic pass.
 *
 * Each district lives on the 640×360 logical grid (×2 nearest-neighbour to 1280×720) and is built
 * with hard pixels only (PixBuf flat fills, no gradients or anti-aliasing). Value ladder:
 * far 3–8%, mid 8–16%, floor 10–20%, foreground 2–6%, with small bright focal accents.
 * The combat band (logical y 230–320) stays quiet; landmarks sit above it or at the edges.
 * A drained and a lit variant are baked per district; clearing a room restores the colour.
 */
import type Phaser from 'phaser';
import { PX, PixBuf, hex, registerCanvasTexture, type RGB } from './pixelCore';

export type District = 1 | 2 | 3 | 4;

const W = 640;
const H = 360;
const HORIZON = 228;

interface Palette {
  sky: [string, string, string, string];
  star: string;
  far: string; farHi: string;
  mid: string; midHi: string; midLo: string;
  near: string; nearHi: string; nearLo: string;
  deep: string; ink: string;
  floor: string; floorHi: string; floorLo: string; floorLine: string;
  stone: string; stoneHi: string; stoneLo: string;
  metal: string; metalHi: string; metalLo: string;
  wood: string; woodHi: string; woodLo: string;
  bone: string; boneHi: string; boneLo: string;
  gold: string; goldHi: string; goldLo: string;
  flame: string; flameHi: string; flameLo: string;
  accent: string; accentHi: string; accentLo: string;
  accent2: string; accent2Hi: string; accent2Lo: string;
  glow: string; glowDim: string;
  warm: string;
  paper: string; paperDim: string;
  slate: string; slateHi: string; slateLo: string;
  violet: string; violetHi: string; violetLo: string;
}

const PALS: Record<District, { drained: Palette; lit: Palette }> = {
  // ── 1 · Lantern Market — umber / ochre / forged brass / cool slate ──────────────────────
  1: {
    drained: {
      sky: ['#08080f', '#0d0c17', '#14111d', '#1b1622'], star: '#8b8272',
      far: '#14131c', farHi: '#1d1a24',
      mid: '#241f2b', midHi: '#302834', midLo: '#1a1620',
      near: '#1c1823', nearHi: '#29212d', nearLo: '#120f17',
      deep: '#09070d', ink: '#060509',
      floor: '#1f1b24', floorHi: '#29232d', floorLo: '#15121a', floorLine: '#110e15',
      stone: '#332b36', stoneHi: '#493b45', stoneLo: '#1f1a25',
      metal: '#1a1720', metalHi: '#332d39', metalLo: '#0c0a10',
      wood: '#33251e', woodHi: '#4b3829', woodLo: '#1d1410',
      bone: '#a08e6e', boneHi: '#c4b08a', boneLo: '#6b5c48',
      gold: '#8a6a3c', goldHi: '#b08a52', goldLo: '#57401f',
      flame: '#7a5a34', flameHi: '#a07a48', flameLo: '#4c341c',
      accent: '#5e3a42', accentHi: '#7e505a', accentLo: '#3a232c',
      accent2: '#35455a', accent2Hi: '#4c6078', accent2Lo: '#212c3c',
      glow: '#2a211c', glowDim: '#1e1816', warm: '#3a2a20',
      paper: '#b9aa8e', paperDim: '#7e7362',
      slate: '#252331', slateHi: '#343244', slateLo: '#15141e',
      violet: '#141420', violetHi: '#20202e', violetLo: '#0c0c14',
    },
    lit: {
      sky: ['#0b0b15', '#14111e', '#1e1826', '#281f2a'], star: '#d8c39a',
      far: '#1d1b27', farHi: '#2b2634',
      mid: '#332b39', midHi: '#47394a', midLo: '#241d2b',
      near: '#29212f', nearHi: '#3d3040', nearLo: '#19131f',
      deep: '#0d0a11', ink: '#08070c',
      floor: '#2c2430', floorHi: '#3b303c', floorLo: '#1c1620', floorLine: '#17111a',
      stone: '#4b3b47', stoneHi: '#6d5460', stoneLo: '#2d2331',
      metal: '#26212c', metalHi: '#544755', metalLo: '#120e16',
      wood: '#493428', woodHi: '#70503a', woodLo: '#281a13',
      bone: '#d9c49a', boneHi: '#f4e2ba', boneLo: '#9c8562',
      gold: '#c9924a', goldHi: '#efc57a', goldLo: '#7e5626',
      flame: '#f0a848', flameHi: '#ffe29a', flameLo: '#c06a2a',
      accent: '#c96662', accentHi: '#f2a68a', accentLo: '#8a4444',
      accent2: '#5a86a0', accent2Hi: '#9cc8d4', accent2Lo: '#35566c',
      glow: '#8a5c30', glowDim: '#5a3e26', warm: '#d08a44',
      paper: '#f6e2b4', paperDim: '#c4aa7e',
      slate: '#3a3142', slateHi: '#544658', slateLo: '#221c2b',
      violet: '#1c1a2a', violetHi: '#2c283c', violetLo: '#100e18',
    },
  },
  // ── 2 · Arcade Alley — blue-grey stone / bone ivory / verdigris ─────────────────────────
  2: {
    drained: {
      sky: ['#05070e', '#090c16', '#0e121e', '#131826'], star: '#8b95a8',
      far: '#0e131e', farHi: '#181f2e',
      mid: '#1b2130', midHi: '#2a3345', midLo: '#121722',
      near: '#151a26', nearHi: '#273042', nearLo: '#0c1018',
      deep: '#07090f', ink: '#05070b',
      floor: '#171c28', floorHi: '#222a3a', floorLo: '#0f131c', floorLine: '#0b0e15',
      stone: '#2b3445', stoneHi: '#45526a', stoneLo: '#1a212e',
      metal: '#141923', metalHi: '#37445a', metalLo: '#090c12',
      wood: '#251f1b', woodHi: '#3c3128', woodLo: '#120f0c',
      bone: '#877f6e', boneHi: '#b0a68f', boneLo: '#544f45',
      gold: '#7d6742', goldHi: '#a58a58', goldLo: '#4c3e27',
      flame: '#6fa898', flameHi: '#a8d8c4', flameLo: '#3f6e62',
      accent: '#4f8a80', accentHi: '#7cb8aa', accentLo: '#2e5750',
      accent2: '#5c6484', accent2Hi: '#8a94b4', accent2Lo: '#363d56',
      glow: '#222e3e', glowDim: '#182230', warm: '#33291f',
      paper: '#aaa392', paperDim: '#767164',
      slate: '#1b202e', slateHi: '#2a3245', slateLo: '#10141e',
      violet: '#111420', violetHi: '#1c2030', violetLo: '#090b12',
    },
    lit: {
      sky: ['#070a14', '#0c111f', '#131a2c', '#192238'], star: '#d0d8e8',
      far: '#151c2c', farHi: '#232d42',
      mid: '#273143', midHi: '#3a475e', midLo: '#1a2231',
      near: '#1e2738', nearHi: '#35435c', nearLo: '#101724',
      deep: '#090c14', ink: '#06080d',
      floor: '#222b3c', floorHi: '#303c52', floorLo: '#141b29', floorLine: '#0f141f',
      stone: '#3b4860', stoneHi: '#5f6f8a', stoneLo: '#232c3d',
      metal: '#1b2231', metalHi: '#475670', metalLo: '#0c1019',
      wood: '#352c24', woodHi: '#564536', woodLo: '#1a1410',
      bone: '#b8ac94', boneHi: '#e8dcc0', boneLo: '#7a705e',
      gold: '#b38f52', goldHi: '#e0bc78', goldLo: '#6e5630',
      flame: '#82d6c0', flameHi: '#d8fff2', flameLo: '#468a7a',
      accent: '#62b8a4', accentHi: '#a2e8d2', accentLo: '#3a7a6e',
      accent2: '#7c96bc', accent2Hi: '#bcd0ea', accent2Lo: '#4a5e80',
      glow: '#36495e', glowDim: '#243244', warm: '#b0703e',
      paper: '#ece2c8', paperDim: '#b6ab93',
      slate: '#283347', slateHi: '#3d4c66', slateLo: '#18202f',
      violet: '#171c2c', violetHi: '#252d44', violetLo: '#0c101b',
    },
  },
  // ── 3 · Rooftop Marquee — oxblood blood-moon / indigo night / slate roof ────────────────
  3: {
    drained: {
      sky: ['#05060f', '#090a19', '#0e0f22', '#14132c'], star: '#9c98b0',
      far: '#0d0f1f', farHi: '#171a30',
      mid: '#151a2e', midHi: '#252b47', midLo: '#0d1120',
      near: '#11152a', nearHi: '#20263f', nearLo: '#0a0c19',
      deep: '#070810', ink: '#05060b',
      floor: '#181c2f', floorHi: '#242a42', floorLo: '#0e1120', floorLine: '#0a0c17',
      stone: '#292e48', stoneHi: '#454b6c', stoneLo: '#181c31',
      metal: '#161a2d', metalHi: '#343b57', metalLo: '#0a0c17',
      wood: '#2e221e', woodHi: '#4a372d', woodLo: '#170f0e',
      bone: '#8f8ea0', boneHi: '#b8b6c6', boneLo: '#5e5e72',
      gold: '#8a6c42', goldHi: '#b5925c', goldLo: '#584126',
      flame: '#8a6640', flameHi: '#b89058', flameLo: '#5a3f26',
      accent: '#5c2029', accentHi: '#81323a', accentLo: '#3a1520',
      accent2: '#4a5678', accent2Hi: '#7e8cb0', accent2Lo: '#2b3350',
      glow: '#2c1c2c', glowDim: '#1f1524', warm: '#3c2428',
      paper: '#b4adbc', paperDim: '#7c778a',
      slate: '#202746', slateHi: '#35406a', slateLo: '#12172e',
      violet: '#1b1730', violetHi: '#2b2546', violetLo: '#0e0c1c',
    },
    lit: {
      sky: ['#070915', '#0d0f24', '#141531', '#1c1a3d'], star: '#e0d8ec',
      far: '#14172c', farHi: '#222642',
      mid: '#20263f', midHi: '#363d5f', midLo: '#14192c',
      near: '#181d35', nearHi: '#2c3352', nearLo: '#0d1021',
      deep: '#090a15', ink: '#06070d',
      floor: '#242840', floorHi: '#353c5a', floorLo: '#14172a', floorLine: '#0f1120',
      stone: '#3d4363', stoneHi: '#6a6f95', stoneLo: '#252a46',
      metal: '#1e2338', metalHi: '#4f587a', metalLo: '#0d101e',
      wood: '#42312a', woodHi: '#6a4e3c', woodLo: '#201512',
      bone: '#c8bcc0', boneHi: '#f0e4e0', boneLo: '#8a7f8c',
      gold: '#d8a04c', goldHi: '#ffd88a', goldLo: '#8a5c2c',
      flame: '#f0a248', flameHi: '#ffe0a0', flameLo: '#c06a30',
      accent: '#8f2f38', accentHi: '#e07e62', accentLo: '#5a1c28',
      accent2: '#8a94c0', accent2Hi: '#d0d8f4', accent2Lo: '#4e587e',
      glow: '#4a2436', glowDim: '#301a2a', warm: '#d07a58',
      paper: '#f2e2c8', paperDim: '#c4b0b4',
      slate: '#33406b', slateHi: '#546490', slateLo: '#1d2542',
      violet: '#2a2248', violetHi: '#40346a', violetLo: '#160f2a',
    },
  },
  // ── 4 · The Reliquary — bone / umber / aged gold + deep violet shadow ───────────────────
  4: {
    drained: {
      sky: ['#08060d', '#0c0915', '#110d1c', '#171223'], star: '#7f7494',
      far: '#110d1a', farHi: '#1b1528',
      mid: '#1e182b', midHi: '#2d2440', midLo: '#130f1e',
      near: '#171220', nearHi: '#272036', nearLo: '#0d0a14',
      deep: '#07050b', ink: '#050409',
      floor: '#1a1526', floorHi: '#272033', floorLo: '#100c19', floorLine: '#0c0913',
      stone: '#2a2235', stoneHi: '#443a52', stoneLo: '#191423',
      metal: '#15111d', metalHi: '#332b42', metalLo: '#09070f',
      wood: '#261c18', woodHi: '#3e2e24', woodLo: '#130d0c',
      bone: '#897e6a', boneHi: '#b2a58c', boneLo: '#584f42',
      gold: '#8d6a34', goldHi: '#b8914e', goldLo: '#574020',
      flame: '#7c5c34', flameHi: '#a8804a', flameLo: '#4c351c',
      accent: '#6a3038', accentHi: '#8f4650', accentLo: '#3e1c24',
      accent2: '#3a3654', accent2Hi: '#5a5478', accent2Lo: '#252239',
      glow: '#2a2030', glowDim: '#1c1522', warm: '#33201c',
      paper: '#aea288', paperDim: '#79705f',
      slate: '#1a1828', slateHi: '#282640', slateLo: '#0e0d18',
      violet: '#171226', violetHi: '#251d38', violetLo: '#0c0916',
    },
    lit: {
      sky: ['#0b0812', '#100c1b', '#161024', '#1d152e'], star: '#c8b8d8',
      far: '#181322', farHi: '#272038',
      mid: '#2b2239', midHi: '#403350', midLo: '#1c1628',
      near: '#231b2e', nearHi: '#3a2f48', nearLo: '#120e1a',
      deep: '#0a0710', ink: '#07050b',
      floor: '#292036', floorHi: '#3b2f46', floorLo: '#191323', floorLine: '#130e1b',
      stone: '#40344c', stoneHi: '#66566e', stoneLo: '#282034',
      metal: '#211a2b', metalHi: '#4c4060', metalLo: '#0e0a16',
      wood: '#3a2a22', woodHi: '#5e4634', woodLo: '#1d1310',
      bone: '#c9b996', boneHi: '#f5e8c6', boneLo: '#8f8068',
      gold: '#d8a648', goldHi: '#ffe8a4', goldLo: '#8c5f28',
      flame: '#f2a84a', flameHi: '#ffe6a8', flameLo: '#c2722e',
      accent: '#c05852', accentHi: '#ff9a80', accentLo: '#7c3038',
      accent2: '#b08e52', accent2Hi: '#f0d28e', accent2Lo: '#6e5a38',
      glow: '#5a3f22', glowDim: '#38281c', warm: '#d99a4a',
      paper: '#f5e4bc', paperDim: '#c4af88',
      slate: '#2a2638', slateHi: '#423c54', slateLo: '#181524',
      violet: '#231a34', violetHi: '#3a2c52', violetLo: '#100c1c',
    },
  },
};

// 5×7 pixel glyphs for landmark signs (full A–Z; I is 3 px wide).
const GLYPHS: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10011', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['111', '010', '010', '010', '010', '010', '111'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
};

const cache = new Set<string>();
let dataUrlCache: Record<string, string> = {};

type Pt = [number, number];

// ── flat-pixel primitives ─────────────────────────────────────────────────

function fill(buf: PixBuf, x: number, y: number, w: number, h: number, c: RGB | null): void {
  buf.rect(x, y, w, h, c);
}

function px(buf: PixBuf, x: number, y: number, c: RGB | null): void {
  buf.set(x, y, c);
}

/** Flat slab: base fill with optional 1 px top/left highlight and bottom/right shade. */
function slab(buf: PixBuf, x: number, y: number, w: number, h: number, base: string, hi?: string, lo?: string): void {
  fill(buf, x, y, w, h, hex(base));
  if (hi) {
    fill(buf, x, y, w, 1, hex(hi));
    fill(buf, x, y, 1, h, hex(hi));
  }
  if (lo) {
    fill(buf, x, y + h - 1, w, 1, hex(lo));
    fill(buf, x + w - 1, y, 1, h, hex(lo));
  }
}

function stamp(buf: PixBuf, x: number, y: number, rows: string[], map: Record<string, RGB>): void {
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const ch = row[rx]!;
      if (ch === '.') continue;
      const c = map[ch];
      if (c) buf.set(x + rx, y + ry, c);
    }
  });
}

function text(buf: PixBuf, str: string, x: number, y: number, scale: number, color: RGB): void {
  let cx = x;
  for (const ch of str) {
    const glyph = GLYPHS[ch];
    if (glyph) {
      glyph.forEach((row, ry) => {
        for (let rx = 0; rx < row.length; rx++) {
          if (row[rx] === '1') fill(buf, cx + rx * scale, y + ry * scale, scale, scale, color);
        }
      });
      cx += (glyph[0]!.length + 1) * scale;
    } else {
      cx += 4 * scale;
    }
  }
}

function textWidth(str: string, scale: number): number {
  let w = 0;
  for (const ch of str) {
    const g = GLYPHS[ch];
    w += ((g ? g[0]!.length : 3) + 1) * scale;
  }
  return w - scale;
}

/** Four flat sky bands + sparse 1 px stars. */
function sky(buf: PixBuf, p: Palette, stars = 18, starTop = 8, starBottom = 150): void {
  const s = p.sky.map((c) => hex(c)) as [RGB, RGB, RGB, RGB];
  fill(buf, 0, 0, W, 46, s[0]);
  fill(buf, 0, 46, W, 46, s[1]);
  fill(buf, 0, 92, W, 48, s[2]);
  fill(buf, 0, 140, W, HORIZON - 140, s[3]);
  const sc = hex(p.star);
  const dim = hex(p.sky[3]);
  for (let i = 0; i < stars; i++) {
    const sx = (i * 97 + 31) % W;
    const sy = starTop + ((i * 43 + 11) % Math.max(1, starBottom - starTop));
    if (i % 5 === 3) {
      px(buf, sx, sy, sc);
      px(buf, sx - 1, sy, dim);
      px(buf, sx + 1, sy, dim);
      px(buf, sx, sy - 1, dim);
      px(buf, sx, sy + 1, dim);
    } else {
      px(buf, sx, sy, i % 3 === 0 ? sc : dim);
      if (i % 7 === 0) px(buf, sx + 1, sy, dim);
    }
  }
}

/** Filled pointed (lancet) arch: rows from apex (springY - rise) down to springY, sides down to downTo. */
function arch(buf: PixBuf, cx: number, springY: number, halfW: number, rise: number, color: RGB | null, downTo?: number): void {
  const riseC = Math.max(rise, halfW);
  const k = Math.max(0.001, (riseC * riseC - halfW * halfW) / (2 * halfW));
  const R = halfW + k;
  let lastX0 = Math.round(cx - halfW);
  let lastX1 = Math.round(cx + halfW);
  for (let dy = 0; dy <= riseC; dy++) {
    const y = springY - dy;
    if (y < 0) break;
    const hw = Math.sqrt(Math.max(0, R * R - dy * dy)) - k;
    const x0 = Math.round(cx - hw);
    const x1 = Math.round(cx + hw);
    buf.rect(x0, y, Math.max(1, x1 - x0 + 1), 1, color);
    if (dy === 0) { lastX0 = x0; lastX1 = x1; }
  }
  if (downTo !== undefined && downTo > springY) buf.rect(lastX0, springY + 1, lastX1 - lastX0 + 1, downTo - springY, color);
}

/** 1–2 px arc of pixels (angles in radians, 0 = right, positive = down). */
function arcPx(buf: PixBuf, cx: number, cy: number, r: number, a0: number, a1: number, color: RGB, thick = 1): void {
  const steps = Math.max(6, Math.ceil(Math.abs(a1 - a0) * r * 1.6));
  const rad = thick <= 1 ? 0.42 : 0.92;
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    buf.disc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, rad, color);
  }
}

/** Filled ring (donut) painted per pixel; leaves everything outside untouched. */
function donut(buf: PixBuf, cx: number, cy: number, rOut: number, rIn: number, color: RGB): void {
  for (let y = Math.floor(cy - rOut); y <= Math.ceil(cy + rOut); y++) {
    for (let x = Math.floor(cx - rOut); x <= Math.ceil(cx + rOut); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d <= rOut && d >= rIn) buf.set(x, y, color);
    }
  }
}

/** Ring segment between angles a0..a1 (radians, positive = down). */
function donutArc(buf: PixBuf, cx: number, cy: number, rOut: number, rIn: number, a0: number, a1: number, color: RGB): void {
  for (let y = Math.floor(cy - rOut); y <= Math.ceil(cy + rOut); y++) {
    for (let x = Math.floor(cx - rOut); x <= Math.ceil(cx + rOut); x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d = Math.hypot(dx, dy);
      if (d > rOut || d < rIn) continue;
      let a = Math.atan2(dy, dx);
      if (a < a0 - 0.0001 || a > a1 + 0.0001) {
        // allow wrap-around segments
        if (a + Math.PI * 2 >= a0 && a + Math.PI * 2 <= a1) a += Math.PI * 2;
        else continue;
      }
      buf.set(x, y, color);
    }
  }
}

function spire(buf: PixBuf, cx: number, apexY: number, baseY: number, halfW: number, color: RGB): void {
  const rows = baseY - apexY;
  for (let i = 0; i < rows; i++) {
    const w = Math.max(1, Math.round(((i + 1) / rows) * halfW * 2));
    buf.rect(cx - Math.floor(w / 2), apexY + i, w, 1, color);
  }
}

function cross(buf: PixBuf, cx: number, top: number, h: number, c: RGB): void {
  fill(buf, cx, top, 1, h, c);
  fill(buf, cx - Math.floor(h * 0.3), top + Math.floor(h * 0.3), Math.floor(h * 0.3) * 2 + 1, 1, c);
}

// ── candle / flame / chain / lantern ──────────────────────────────────────

/** Small flat flame. size 1 = 3×4, size 2 = 5×7. (cx, topY) is the top-centre pixel of the flame. */
function flame(buf: PixBuf, cx: number, topY: number, size: 1 | 2, f: RGB, fh: RGB, fl: RGB): void {
  const rows = size === 1
    ? ['.M.', 'MHM', 'MHM', '.L.']
    : ['..L..', '..M..', '.MMM.', '.MHM.', 'MMHMM', 'MMHMM', '.MLM.'];
  const half = Math.floor(rows[0]!.length / 2);
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const ch = row[rx]!;
      if (ch === '.') continue;
      buf.set(cx - half + rx, topY + ry, ch === 'M' ? f : ch === 'H' ? fh : fl);
    }
  });
}

interface CandleTone { body: RGB; hi: RGB; lo: RGB }

/** Pillar candle with melted lip; draws a flame when lit. (x, baseY) is bottom-left, w is width. */
function candle(buf: PixBuf, x: number, baseY: number, h: number, w: number, tone: CandleTone, lit: boolean, fl?: [RGB, RGB, RGB], big = false): void {
  fill(buf, x, baseY - h, w, h, tone.body);
  fill(buf, x, baseY - h, 1, h, tone.hi);
  fill(buf, x + w - 1, baseY - h, 1, h, tone.lo);
  // melted lip + drip
  fill(buf, x - 1, baseY - h, w + 2, 1, tone.hi);
  px(buf, x + w, baseY - h + 1, tone.lo);
  if (w >= 3) px(buf, x + 1, baseY - h - 1, tone.body);
  // wick
  const wx = x + Math.floor((w - 1) / 2);
  px(buf, wx, baseY - h - 1, hex('#120d0c'));
  if (lit && fl) {
    if (big) flame(buf, wx, baseY - h - 8, 2, fl[0], fl[1], fl[2]);
    else flame(buf, wx, baseY - h - 5, 1, fl[0], fl[1], fl[2]);
  }
}

function flameColors(p: Palette): [RGB, RGB, RGB] {
  return [hex(p.flame), hex(p.flameHi), hex(p.flameLo)];
}

/** 2 px wide hanging chain made of alternating links. */
function chain(buf: PixBuf, x: number, y0: number, y1: number, c: RGB, hi: RGB): void {
  for (let y = y0; y < y1; y += 4) {
    fill(buf, x, y, 2, 2, c);
    fill(buf, x, y, 2, 1, hi);
    fill(buf, x + 1, y + 2, 1, Math.min(2, y1 - y - 2), c);
    fill(buf, x, y + 3, 1, Math.min(1, y1 - y - 3), hi);
  }
}

/** Forged-iron hanging lantern: chain, tiered cap, 4-pane glass cage, finial. (cx, topY) is the chain hook. */
function lantern(buf: PixBuf, cx: number, topY: number, chainLen: number, p: Palette, lit: boolean): void {
  const iron = hex(p.metal), hi = hex(p.metalHi), lo = hex(p.metalLo);
  if (chainLen > 0) chain(buf, cx - 1, topY, topY + chainLen, iron, hi);
  const y = topY + chainLen;
  fill(buf, cx - 1, y, 2, 2, hi);
  fill(buf, cx - 3, y + 2, 6, 2, iron); fill(buf, cx - 3, y + 2, 6, 1, hi);
  fill(buf, cx - 6, y + 4, 12, 2, iron); fill(buf, cx - 6, y + 4, 12, 1, hi);
  fill(buf, cx - 7, y + 6, 14, 2, lo);
  const by = y + 8, bh = 15;
  fill(buf, cx - 7, by, 14, bh, iron);
  fill(buf, cx - 7, by, 14, 1, hi);
  fill(buf, cx - 7, by, 1, bh, hi);
  fill(buf, cx - 7, by + bh - 1, 14, 1, lo);
  fill(buf, cx + 6, by, 1, bh, lo);
  fill(buf, cx - 2, by + 2, 1, bh - 4, lo);
  fill(buf, cx + 1, by + 2, 1, bh - 4, lo);
  for (let gy = 0; gy < 2; gy++) for (let gx = 0; gx < 2; gx++) {
    const px0 = cx - 5 + gx * 6, py0 = by + 2 + gy * 6;
    if (lit) {
      fill(buf, px0, py0, 3, 5, hex(p.flame));
      fill(buf, px0, py0, 3, 2, hex(p.flameHi));
      fill(buf, px0, py0 + 4, 3, 1, hex(p.flameLo));
    } else {
      fill(buf, px0, py0, 3, 5, hex(p.accent2Lo));
      fill(buf, px0, py0, 1, 2, hex(p.accent2));
      fill(buf, px0, py0 + 4, 3, 1, hex(p.violetLo));
    }
  }
  fill(buf, cx - 4, by + bh, 8, 2, iron);
  fill(buf, cx - 4, by + bh, 8, 1, hi);
  fill(buf, cx - 2, by + bh + 2, 4, 2, lo);
  fill(buf, cx - 1, by + bh + 4, 2, 2, iron);
  // curled side hooks
  fill(buf, cx - 9, by + 1, 2, 3, iron); fill(buf, cx + 7, by + 1, 2, 3, iron);
  fill(buf, cx - 9, by + 1, 2, 1, hi); fill(buf, cx + 7, by + 1, 2, 1, hi);
}

/** Framed leaded pane window; lit state fills it with warm candle light. */
function paneWindow(buf: PixBuf, x: number, y: number, w: number, h: number, p: Palette, lit: boolean, pointed = false): void {
  const frame = hex(p.metal), frameHi = hex(p.metalHi);
  const gx = x + 2, gy = y + 2, gw = w - 4, gh = h - 4;
  if (pointed) {
    fill(buf, x - 1, y + 4, w + 2, h - 4, frame);
    arch(buf, x + w / 2, y + Math.ceil(w / 2) + 2, Math.floor(w / 2) + 1, Math.ceil(w / 2) + 2, frame, y + h);
    fill(buf, gx, y + 5, gw, gh - 3, lit ? hex(p.gold) : hex(p.violet));
    arch(buf, x + w / 2, y + Math.ceil(w / 2) + 2, Math.floor((w - 4) / 2), Math.ceil((w - 4) / 2) + 1, lit ? hex(p.flame) : hex(p.accent2Lo), y + h - 2);
  } else {
    fill(buf, x, y, w, h, frame);
    fill(buf, x, y, w, 1, frameHi); fill(buf, x, y, 1, h, frameHi);
    fill(buf, x + w - 1, y + 1, 1, h - 1, hex(p.metalLo));
    fill(buf, gx, gy, gw, gh, lit ? hex(p.gold) : hex(p.violet));
  }
  if (lit) {
    fill(buf, gx + 1, gy + 1, Math.max(1, gw - 2), Math.max(1, Math.floor(gh / 3)), hex(p.goldHi));
    fill(buf, gx, gy + gh - 2, Math.max(2, Math.floor(gw / 2)), 2, hex(p.flameLo));
  } else {
    fill(buf, gx, gy, Math.max(1, Math.floor(gw / 2)), Math.max(1, Math.floor(gh / 3)), hex(p.accent2Lo));
    fill(buf, gx + Math.floor(gw / 2), gy, 1, gh, hex(p.metalLo));
  }
  // cross mullions
  fill(buf, x + Math.floor(w / 2), gy, 1, gh, frame);
  fill(buf, gx, gy + Math.floor(gh / 2), gw, 1, frame);
}

/** Small iron candle sconce fixed to a wall. (cx, y) = shelf centre. */
function sconce(buf: PixBuf, cx: number, y: number, p: Palette, lit: boolean, count = 2, tone?: CandleTone): void {
  const fl = flameColors(p);
  const t = tone ?? { body: hex(p.bone), hi: hex(p.boneHi), lo: hex(p.boneLo) };
  fill(buf, cx - 9, y, 18, 2, hex(p.metal));
  fill(buf, cx - 9, y, 18, 1, hex(p.metalHi));
  fill(buf, cx - 1, y + 2, 2, 4, hex(p.metal));
  fill(buf, cx - 4, y + 5, 8, 1, hex(p.metal));
  for (let i = 0; i < count; i++) {
    const ox = count === 1 ? 0 : Math.round((i - (count - 1) / 2) * 7);
    const h = 5 + ((i * 3 + count) % 4);
    candle(buf, cx + ox - 1, y, h, 2, t, lit, fl);
  }
}

// ── shared dark-fantasy set pieces ────────────────────────────────────────

/** 8×8 ivory skull for ossuary niches and bone stacks. */
function drawSkull(buf: PixBuf, x: number, y: number, p: Palette, lit: boolean): void {
  stamp(buf, x, y, [
    '..HHBB..',
    '.HBBBBL.',
    'HBBBBBLL',
    'BBKKBKKL',
    'BBKKBKKL',
    '.LBKKBL.',
    '.LKBBKL.',
    '..LBBL..',
  ], {
    H: hex(lit ? p.boneHi : p.boneHi),
    B: hex(p.bone),
    L: hex(p.boneLo),
    K: hex(p.deep),
  });
  if (lit) px(buf, x + 2, y + 1, hex(p.boneHi));
}

/** Candle rack: stepped iron shelves with clustered bone candles. */
function candleRack(buf: PixBuf, x: number, baseY: number, p: Palette, lit: boolean, shelves = 3, width = 54): void {
  const metal = hex(p.metal), hi = hex(p.metalHi), lo = hex(p.metalLo);
  const tone: CandleTone = { body: hex(p.bone), hi: hex(p.boneHi), lo: hex(p.boneLo) };
  const fl = flameColors(p);
  const step = 10;
  // rack uprights
  fill(buf, x, baseY - shelves * step - 4, 2, shelves * step + 4, metal);
  fill(buf, x, baseY - shelves * step - 4, 1, shelves * step + 4, hi);
  fill(buf, x + width - 2, baseY - shelves * step - 4, 2, shelves * step + 4, metal);
  fill(buf, x + width - 2, baseY - shelves * step - 4, 1, shelves * step + 4, lo);
  for (let s = 0; s < shelves; s++) {
    const sy = baseY - s * step;
    // shelf bar
    fill(buf, x - 1, sy, width + 2, 2, metal);
    fill(buf, x - 1, sy, width + 2, 1, hi);
    // candles standing on this shelf (behind bar highlight)
    const seed = s * 3;
    for (let i = 0; i < 6; i++) {
      const cx = x + 6 + i * Math.floor((width - 12) / 5) + ((seed + i) % 2);
      if (cx > x + width - 5) continue;
      const h = 5 + ((i * 5 + s * 3) % 6);
      candle(buf, cx, sy, h, 2, tone, lit, fl);
    }
  }
}

/** Flat wax puddle with a few drips; brightens in the lit state. */
function waxPool(buf: PixBuf, cx: number, cy: number, w: number, p: Palette, lit: boolean): void {
  const base = lit ? hex(p.gold) : hex(p.boneLo);
  const hi = lit ? hex(p.goldHi) : hex(p.bone);
  const lo = lit ? hex(p.goldLo) : hex(p.wood);
  fill(buf, cx - Math.floor(w * 0.35), cy, Math.floor(w * 0.7), 2, base);
  fill(buf, cx - Math.floor(w * 0.5), cy + 2, w, 2, base);
  fill(buf, cx - Math.floor(w * 0.42), cy + 4, Math.floor(w * 0.84), 1, lo);
  fill(buf, cx - Math.floor(w * 0.38), cy, Math.floor(w * 0.3), 1, hi);
  fill(buf, cx - Math.floor(w * 0.1), cy + 2, Math.floor(w * 0.22), 1, hi);
  // drips above
  fill(buf, cx - Math.floor(w * 0.28), cy - 3, 2, 3, base);
  fill(buf, cx + Math.floor(w * 0.22), cy - 2, 2, 2, base);
  px(buf, cx + Math.floor(w * 0.34), cy - 4, base);
}

/** Flat horizontal reflection strip (broken into 2–3 segments). */
function reflect(buf: PixBuf, x: number, y: number, w: number, c: RGB, c2?: RGB): void {
  fill(buf, x, y, Math.floor(w * 0.55), 2, c);
  fill(buf, x + Math.floor(w * 0.62), y + 1, Math.floor(w * 0.38), 2, c2 ?? c);
  fill(buf, x + Math.floor(w * 0.2), y + 4, Math.floor(w * 0.3), 1, c2 ?? c);
}

// ── floors (quiet combat band) ────────────────────────────────────────────

function cobbleFloor(buf: PixBuf, p: Palette): void {
  fill(buf, 0, HORIZON, W, H - HORIZON, hex(p.floor));
  fill(buf, 0, HORIZON, W, 2, hex(p.floorHi));
  fill(buf, 0, HORIZON + 2, W, 3, hex(p.floorLo));
  const rows = [240, 250, 261, 273, 286, 300, 315, 331, 348];
  for (let r = 0; r < rows.length; r++) {
    const y = rows[r]!;
    const step = 36 + (r % 3) * 5;
    for (let x = (r % 2) * 17 - 12; x < W; x += step) {
      fill(buf, x, y, 3, 1, hex(p.floorLine));
      fill(buf, x + 3, y + 1, 3, 1, hex(p.floorLine));
      px(buf, x - 1, y, hex(p.floorLine));
    }
    for (let x = (r % 2) * 24 + 8; x < W; x += 61) {
      fill(buf, x, y + 2, 9, 1, hex(p.floorHi));
      if ((x + r * 7) % 3 === 0) fill(buf, x + 15, y + 3, 4, 1, hex(p.floorHi));
    }
    const hNext = rows[r + 1] ? rows[r + 1]! - y - 1 : 10;
    for (let x = (r % 2) * 21 + 5; x < W; x += 43 + (r % 2) * 7) {
      fill(buf, x, y + 1, 1, hNext, hex(p.floorLine));
    }
  }
  fill(buf, 0, 342, W, H - 342, hex(p.floorLo));
  for (let x = 6; x < W; x += 48) fill(buf, x, 342, 22, 1, hex(p.floor));
}

function flagFloor(buf: PixBuf, p: Palette): void {
  fill(buf, 0, HORIZON, W, H - HORIZON, hex(p.floor));
  fill(buf, 0, HORIZON, W, 2, hex(p.floorHi));
  fill(buf, 0, HORIZON + 2, W, 3, hex(p.floorLo));
  // large worn flagstones: deep courses, sparse staggered seams, quiet tone shifts
  const rows = [241, 265, 293, 324];
  for (let r = 0; r < rows.length; r++) {
    const y = rows[r]!;
    const y2 = rows[r + 1] ?? 344;
    fill(buf, 0, y, W, 1, hex(p.floorLine));
    fill(buf, 0, y + 1, W, 1, hex(p.floorLo));
    const seam = 96 + (r % 2) * 26;
    for (let x = (r % 2) * 48 + 14; x < W; x += seam) {
      fill(buf, x, y + 2, 1, y2 - y - 3, hex(p.floorLine));
      fill(buf, x + 1, y + 2, 1, y2 - y - 3, hex(p.floorHi));
    }
    // flat darker slab tone on every other slab (very low contrast)
    for (let x = (r % 2) * 48 + 14 + seam; x + seam < W; x += seam * 2) {
      fill(buf, x + 2, y + 2, seam - 4, y2 - y - 4, hex(p.floorLo));
    }
    for (let x = (r * 37 + 28) % 90; x < W; x += 148) {
      fill(buf, x, y + 2, 18, 1, hex(p.floorHi));
      fill(buf, x + 40, y2 - 2, 10, 1, hex(p.floorLine));
    }
  }
  fill(buf, 0, 344, W, H - 344, hex(p.floorLo));
  for (let x = 10; x < W; x += 58) fill(buf, x, 344, 26, 1, hex(p.floor));
}

function slateFloor(buf: PixBuf, p: Palette): void {
  fill(buf, 0, HORIZON, W, H - HORIZON, hex(p.floor));
  fill(buf, 0, HORIZON, W, 2, hex(p.floorHi));
  fill(buf, 0, HORIZON + 2, W, 3, hex(p.floorLo));
  // broad lead / slate terrace sheets: long courses, sparse staggered seams, low sheen bands
  const rows = [240, 264, 292, 324];
  for (let r = 0; r < rows.length; r++) {
    const y = rows[r]!;
    const y2 = rows[r + 1] ?? 344;
    fill(buf, 0, y, W, 1, hex(p.floorLine));
    fill(buf, 0, y + 1, W, 1, hex(p.floorLo));
    const seam = 128 + (r % 2) * 34;
    for (let x = (r % 2) * 64 + 22; x < W; x += seam) fill(buf, x, y + 2, 1, y2 - y - 3, hex(p.floorLine));
    for (let x = (r % 2) * 64 + 22 + seam; x + seam < W; x += seam * 2) {
      fill(buf, x + 6, y + 3, Math.min(seam - 14, 96), 1, hex(p.floorHi));
      fill(buf, x + 14, y2 - 4, 44, 1, hex(p.floorLo));
    }
    for (let x = (r * 53 + 30) % 120; x < W; x += 190) fill(buf, x, y + 2, 26, 1, hex(p.floorHi));
  }
  fill(buf, 0, 344, W, H - 344, hex(p.floorLo));
  for (let x = 8; x < W; x += 54) fill(buf, x, 344, 22, 1, hex(p.floor));
}

function marbleFloor(buf: PixBuf, p: Palette): void {
  fill(buf, 0, HORIZON, W, H - HORIZON, hex(p.floor));
  fill(buf, 0, HORIZON, W, 2, hex(p.floorHi));
  fill(buf, 0, HORIZON + 2, W, 3, hex(p.floorLo));
  const rows = [242, 266, 294, 326];
  for (let r = 0; r < rows.length; r++) {
    const y = rows[r]!;
    const y2 = rows[r + 1] ?? 342;
    fill(buf, 0, y, W, 1, hex(p.floorLine));
    for (let x = (r % 2) * 40; x < W; x += 80) fill(buf, x, y + 1, 1, y2 - y - 1, hex(p.floorLine));
    for (let x = (r % 2) * 40 + 10; x < W; x += 80) fill(buf, x, y + 1, 20, 1, hex(p.floorHi));
    // inlaid corner diamonds only on the outer flank slabs (keeps the centre band quiet)
    for (let x = (r % 2) * 40 + 40; x < W; x += 80) {
      if (x > 96 && x < 548) continue;
      fill(buf, x - 2, y + 10, 5, 1, hex(p.floorHi));
      fill(buf, x, y + 8, 1, 5, hex(p.floorHi));
      fill(buf, x - 1, y + 9, 3, 3, hex(p.floor));
      px(buf, x, y + 10, hex(p.floorLine));
    }
  }
  fill(buf, 0, 342, W, H - 342, hex(p.floorLo));
  for (let x = 12; x < W; x += 58) fill(buf, x, 342, 26, 1, hex(p.floor));
}

// ── District 1 · Lantern Market ───────────────────────────────────────────

function roseWindowMarket(buf: PixBuf, cx: number, cy: number, r: number, p: Palette, lit: boolean): void {
  if (lit) {
    donut(buf, cx, cy, r + 15, r + 8, hex(p.glowDim));
    donut(buf, cx, cy, r + 10, r + 3, hex(p.glow));
  }
  // stone ring
  buf.disc(cx, cy, r, hex(p.stone));
  donutArc(buf, cx, cy, r, r - 2, Math.PI * 0.82, Math.PI * 1.86, hex(p.stoneHi));
  donutArc(buf, cx, cy, r, r - 2, Math.PI * 0.02, Math.PI * 0.56, hex(p.stoneLo));
  // dark glass field
  buf.disc(cx, cy, r - 5, hex(lit ? p.violet : p.violetLo));
  // radial spokes (8)
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const x0 = cx + Math.cos(a) * 5, y0 = cy + Math.sin(a) * 5;
    const x1 = cx + Math.cos(a) * (r - 6), y1 = cy + Math.sin(a) * (r - 6);
    buf.line(x0, y0, x1, y1, 2.4, hex(p.stone));
    if (lit) buf.line(x0 + Math.cos(a) * 2, y0 + Math.sin(a) * 2, cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10), 1.0, hex(p.stoneHi));
  }
  // inner petals (between spokes) + outer roundels
  const petalCols: Array<[string, string, string]> = [
    [p.accent, p.accentHi, p.accentLo],
    [p.accent2, p.accent2Hi, p.accent2Lo],
    [p.gold, p.goldHi, p.goldLo],
  ];
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + Math.PI / 8;
    const c = petalCols[k % 3]!;
    // outer roundel pane
    const rx = cx + Math.cos(a) * (r - 8.2), ry = cy + Math.sin(a) * (r - 8.2);
    buf.disc(rx, ry, 3.0, hex(lit ? c[2] : p.violet));
    buf.disc(rx, ry, 2.2, hex(lit ? c[0] : c[2]));
    if (lit) px(buf, Math.round(rx - 1), Math.round(ry - 1), hex(p.flameHi));
    // inner petal pane
    const pxp = cx + Math.cos(a) * 19.5, pyp = cy + Math.sin(a) * 19.5;
    buf.disc(pxp, pyp, 5.4, hex(p.stone));
    buf.disc(pxp, pyp, 4.2, hex(lit ? c[0] : c[2]));
    fill(buf, Math.round(pxp - 2), Math.round(pyp - 2), 2, 2, hex(lit ? c[1] : c[0]));
    if (lit) px(buf, Math.round(pxp - 1), Math.round(pyp - 1), hex(p.flameHi));
  }
  // tracery rings over pane edges
  donut(buf, cx, cy, r - 11.5, r - 13.4, hex(p.stone));
  donutArc(buf, cx, cy, r - 11.5, r - 13.4, Math.PI * 0.85, Math.PI * 1.8, hex(p.stoneHi));
  donut(buf, cx, cy, 16.2, 14.2, hex(p.stone));
  donutArc(buf, cx, cy, 16.2, 14.2, Math.PI * 0.85, Math.PI * 1.8, hex(p.stoneHi));
  // hub boss
  buf.disc(cx, cy, 7.6, hex(p.stone));
  donutArc(buf, cx, cy, 7.6, 6.2, Math.PI * 0.85, Math.PI * 1.8, hex(p.stoneHi));
  buf.disc(cx, cy, 4.6, hex(lit ? p.gold : p.goldLo));
  buf.disc(cx - 1, cy - 1, 2.0, hex(lit ? p.goldHi : p.gold));
  // carved keystones on the outer ring
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + Math.PI / 8;
    fill(buf, Math.round(cx + Math.cos(a) * (r - 3) - 1), Math.round(cy + Math.sin(a) * (r - 3) - 1), 2, 2, hex(p.stoneHi));
  }
  if (lit) {
    // inner candle-lit halo right around the hub
    px(buf, cx, cy, hex(p.flameHi));
  }
}

function houseSideD1(buf: PixBuf, p: Palette, lit: boolean, left: boolean): void {
  const x0 = left ? 0 : 492;
  const w = 148;
  // slate roof strip
  fill(buf, x0, 86, w, 20, hex(p.slate));
  fill(buf, x0, 86, w, 2, hex(p.slateHi));
  for (let y = 92; y < 104; y += 6) {
    fill(buf, x0, y, w, 1, hex(p.slateLo));
    for (let x = x0 + ((y / 6) % 2) * 7 + 4; x < x0 + w; x += 14) fill(buf, x, y - 5, 1, 5, hex(p.slateLo));
  }
  fill(buf, x0, 104, w, 3, hex(p.nearLo));
  // dormer gable
  const dx = left ? 30 : 96;
  spire(buf, dx, 76, 92, 20, hex(p.near));
  fill(buf, dx - 22, 90, 44, 4, hex(p.nearHi));
  fill(buf, dx - 6, 80, 12, 10, hex(p.deep));
  fill(buf, dx - 1, 82, 2, 7, hex(p.metal));
  if (lit) fill(buf, dx - 4, 82, 7, 2, hex(p.gold));
  // chimney
  const chx = left ? 108 : 520;
  slab(buf, chx, 66, 14, 24, p.stone, p.stoneHi, p.stoneLo);
  fill(buf, chx - 3, 63, 20, 4, hex(p.stone)); fill(buf, chx - 3, 63, 20, 1, hex(p.stoneHi));
  fill(buf, chx - 3, 66, 20, 1, hex(p.stoneLo));
  // wall
  fill(buf, x0, 106, w, HORIZON - 106, hex(p.near));
  fill(buf, x0, 106, w, 2, hex(p.nearHi));
  // ashlar joints (sparse)
  for (let y = 120; y < 164; y += 14) {
    for (let x = x0 + ((y / 14) % 2) * 18 + 6; x < x0 + w - 8; x += 36) fill(buf, x, y, 16, 1, hex(p.nearLo));
  }
  // timber frame
  const bx = [left ? 4 : x0 + w - 9, left ? x0 + 44 : x0 + 96, left ? x0 + 90 : x0 + 52, left ? x0 + w - 9 : x0 + 4];
  for (const bxv of bx) {
    fill(buf, bxv, 108, 5, 116, hex(p.wood));
    fill(buf, bxv, 108, 1, 116, hex(p.woodHi));
    fill(buf, bxv + 4, 108, 1, 116, hex(p.woodLo));
  }
  fill(buf, x0, 128, w, 4, hex(p.wood)); fill(buf, x0, 128, w, 1, hex(p.woodHi));
  fill(buf, x0, 162, w, 4, hex(p.wood)); fill(buf, x0, 162, w, 1, hex(p.woodHi));
  // diagonal braces (flat wood)
  const br = left ? [16, 58, 102] : [x0 + w - 16, x0 + w - 58, x0 + w - 102];
  buf.line(br[0]!, 160, br[1]!, 132, 4, hex(p.wood));
  buf.line(br[1]!, 160, br[2]!, 132, 4, hex(p.wood));
  // upper leaded windows
  if (left) {
    paneWindow(buf, 17, 136, 21, 22, p, lit);
    paneWindow(buf, 61, 136, 21, 22, p, lit);
  } else {
    paneWindow(buf, 540, 136, 21, 22, p, lit);
    paneWindow(buf, 584, 136, 21, 22, p, lit);
  }
}

function stallD1(buf: PixBuf, p: Palette, lit: boolean, left: boolean): void {
  const sx = left ? 6 : 498; // stall left edge
  const sw = 136;
  const stripeW = 11;
  const colA = hex(lit ? p.accent : p.accent);
  const colB = hex(p.boneLo);
  // interior shadow under the awning
  fill(buf, sx + 4, 182, sw - 8, 30, hex(p.nearLo));
  // posts
  for (const pxv of [sx + 1, sx + sw - 7]) {
    fill(buf, pxv, 164, 6, HORIZON - 164, hex(p.wood));
    fill(buf, pxv, 164, 1, HORIZON - 164, hex(p.woodHi));
    fill(buf, pxv + 5, 164, 1, HORIZON - 164, hex(p.woodLo));
  }
  // counter
  fill(buf, sx + 2, 206, sw - 4, 4, hex(p.woodHi));
  fill(buf, sx + 2, 206, sw - 4, 1, hex(p.boneLo));
  fill(buf, sx + 2, 210, sw - 4, 18, hex(p.wood));
  fill(buf, sx + 2, 226, sw - 4, 2, hex(p.woodLo));
  for (let x = sx + 20; x < sx + sw - 8; x += 20) fill(buf, x, 211, 1, 15, hex(p.woodLo));
  // striped / tattered awning
  for (let i = 0; i * stripeW < sw - 4; i++) {
    const x = sx + 2 + i * stripeW;
    const w = Math.min(stripeW, sx + sw - 2 - x);
    if (w <= 0) continue;
    const c = i % 2 === 0 ? colA : colB;
    fill(buf, x, 164, w, 15, c);
    // scalloped hem (alternating drop)
    const drop = i % 2 === 0 ? 4 : 2;
    fill(buf, x + 1, 179, w - 2, drop, c);
    if (w >= 9) fill(buf, x + 3, 179 + drop, w - 6, 1, c);
    // cloth top highlight
    fill(buf, x, 164, w, 1, i % 2 === 0 ? hex(p.accentHi) : hex(p.bone));
    // shade fold
    fill(buf, x + w - 2, 166, 1, 12, i % 2 === 0 ? hex(p.accentLo) : hex(p.boneLo));
  }
  // tatter tears
  fill(buf, sx + 2 + 4 * stripeW + 5, 179, 4, 4, hex(p.nearLo));
  fill(buf, sx + 2 + 9 * stripeW + 2, 177, 3, 5, hex(p.nearLo));
  fill(buf, sx + 2 + 7 * stripeW + 3, 177, 2, 3, hex(p.nearLo));
  // valance rod
  fill(buf, sx, 162, sw, 3, hex(p.metal));
  fill(buf, sx, 162, sw, 1, hex(p.metalHi));
  // goods & candles differ per side
  if (left) {
    candleRack(buf, sx + 30, 206, p, lit, 3, 56);
    // loaves on the right end of the counter
    for (let i = 0; i < 3; i++) {
      const lx = sx + 98 + (i % 2) * 13;
      const ly = 202 - Math.floor(i / 2) * 5;
      buf.ellipse(lx, ly, 7, 4, hex(p.woodHi));
      fill(buf, Math.round(lx - 4), Math.round(ly - 2), 4, 1, hex(p.goldLo));
      fill(buf, Math.round(lx - 2), Math.round(ly + 3), 6, 1, hex(p.woodLo));
    }
  } else {
    // bottle cluster on the left of the right counter
    const bottles: Array<[number, number, string]> = [[sx + 20, 12, p.accent2Lo], [sx + 28, 16, p.accent2], [sx + 37, 10, p.accent2Lo], [sx + 44, 14, p.accent2]];
    for (const [bx, bh, col] of bottles) {
      fill(buf, bx, 206 - bh + 4, 5, bh - 4, hex(col));
      fill(buf, bx + 1, 206 - bh, 3, 4, hex(col));
      fill(buf, bx + 2, 206 - bh - 2, 1, 2, hex(lit ? p.gold : p.boneLo));
      fill(buf, bx, 206 - bh + 4, 1, bh - 8, hex(lit ? p.accent2Hi : p.accent2Lo));
      fill(buf, bx + 4, 206 - bh + 5, 1, bh - 6, hex(p.deep));
    }
    candleRack(buf, sx + 66, 206, p, lit, 3, 54);
  }
}

function drawMarket(buf: PixBuf, lit: boolean, p: Palette): void {
  sky(buf, p, 24, 6, 150);
  // ── far roofs / spires (3–8% value) ──
  const far = hex(p.far), farHi = hex(p.farHi);
  fill(buf, 0, 176, 58, 52, far); fill(buf, 58, 190, 42, 38, far); fill(buf, 100, 182, 52, 46, far);
  fill(buf, 0, 176, 58, 1, farHi); fill(buf, 58, 190, 42, 1, farHi);
  spire(buf, 30, 128, 178, 12, far);
  fill(buf, 24, 166, 12, 14, far); fill(buf, 36, 160, 1, 8, farHi);
  spire(buf, 120, 150, 186, 8, far);
  fill(buf, 116, 178, 8, 8, far);
  // right far cluster
  fill(buf, 470, 188, 52, 40, far); fill(buf, 522, 172, 60, 56, far); fill(buf, 582, 182, 58, 46, far);
  fill(buf, 522, 172, 60, 1, farHi); fill(buf, 582, 182, 58, 1, farHi);
  spire(buf, 608, 122, 184, 13, far);
  fill(buf, 600, 168, 16, 18, far);
  spire(buf, 540, 148, 176, 9, far);
  // tiny far lit recesses / windows
  if (lit) {
    for (const [wx, wy] of [[34, 118], [540, 160], [604, 152], [86, 196], [486, 198]] as Array<[number, number]>) {
      fill(buf, wx, wy, 3, 5, hex(p.goldLo));
      px(buf, wx + 1, wy + 1, hex(p.gold));
    }
  }

  // ── central cathedral nave wall ──
  // slate roofs flanking the gable
  for (const side of [0, 1]) {
    const rx = side === 0 ? 208 : 356;
    fill(buf, rx, 54, 76, 16, hex(p.slate));
    fill(buf, rx, 54, 76, 2, hex(p.slateHi));
    for (let y = 60; y < 70; y += 5) {
      fill(buf, rx, y, 76, 1, hex(p.slateLo));
      for (let x = rx + ((y / 5) % 2) * 6 + 3; x < rx + 76; x += 12) fill(buf, x, y - 4, 1, 4, hex(p.slateLo));
    }
    fill(buf, rx, 70, 76, 2, hex(p.midLo));
  }
  // gable + nave wall
  spire(buf, 320, 26, 62, 118, hex(p.midHi));
  fill(buf, 196, 58, 248, HORIZON - 58, hex(p.mid));
  fill(buf, 196, 58, 248, 2, hex(p.midHi));
  fill(buf, 196, 60, 248, 2, hex(p.midLo));
  // ashlar joints (very low contrast)
  for (let y = 74; y < HORIZON - 8; y += 16) {
    const off = ((y - 74) / 16) % 2 === 0 ? 0 : 26;
    for (let x = 214 + off; x < 426; x += 52) fill(buf, x, y, 24, 1, hex(p.midLo));
    for (let x = 214 + off + 24; x < 426; x += 52) fill(buf, x, y, 1, 16, hex(p.midLo));
  }
  // buttress piers
  for (const bx of [188, 428]) {
    slab(buf, bx, 78, 24, HORIZON - 78, p.stone, p.stoneHi, p.stoneLo);
    // set-back steps
    slab(buf, bx + 3, 132, 18, 4, p.stoneHi, p.stoneHi, p.stoneLo);
    slab(buf, bx, 176, 24, 5, p.stone, p.stoneHi, p.stoneLo);
    // pinnacles
    spire(buf, bx + 12, 46, 78, 11, hex(p.stone));
    fill(buf, bx + 8, 72, 8, 6, hex(p.stoneLo));
    fill(buf, bx + 11, 40, 2, 8, hex(p.stoneHi));
    fill(buf, bx + 7, 43, 10, 2, hex(p.stoneHi));
    // niche (dark lancet)
    arch(buf, bx + 12, 118, 6, 10, hex(p.deep), 122);
    fill(buf, bx + 11, 111, 2, 3, hex(p.stoneHi));
  }
  // bell-gable crown (stepped gable with bell arch + cross)
  const bg = [p.stone, p.stoneHi, p.stoneLo] as const;
  // tiers from wide to narrow
  slab(buf, 282, 44, 76, 16, bg[0], bg[1], bg[2]);
  slab(buf, 294, 32, 52, 12, bg[0], bg[1], bg[2]);
  slab(buf, 306, 20, 28, 12, bg[0], bg[1], bg[2]);
  slab(buf, 314, 12, 12, 8, bg[0], bg[1], bg[2]);
  // crockets / edge pinnacles
  for (const cx of [278, 358]) { fill(buf, cx, 42, 4, 6, hex(p.stoneHi)); fill(buf, cx, 40, 4, 2, hex(p.stone)); }
  for (const cx of [290, 346]) { fill(buf, cx, 30, 4, 6, hex(p.stoneHi)); fill(buf, cx, 28, 4, 2, hex(p.stone)); }
  // side shade on gable tiers
  fill(buf, 352, 46, 6, 14, hex(p.stoneLo));
  fill(buf, 340, 34, 6, 10, hex(p.stoneLo));
  fill(buf, 330, 22, 4, 10, hex(p.stoneLo));
  // cross finial
  cross(buf, 320, 2, 12, hex(lit ? p.gold : p.stoneHi));
  px(buf, 320, 2, hex(p.goldHi));
  // bell arch opening (drained: dark + bell; lit: warm glow + brass bell)
  arch(buf, 320, 46, 16, 20, hex(p.stoneLo), 58);
  arch(buf, 320, 45, 13, 16, hex(lit ? p.warm : p.deep), 57);
  if (lit) {
    arch(buf, 320, 44, 9, 11, hex(p.glow), 56);
  }
  // hanging bell
  {
    const bc = hex(lit ? p.gold : p.goldLo), bhi = hex(lit ? p.goldHi : p.gold), blo = hex(lit ? p.goldLo : p.woodLo);
    fill(buf, 319, 30, 2, 3, hex(p.metal));
    slab(buf, 310, 38, 20, 3, lit ? p.gold : p.goldLo, lit ? p.goldHi : p.gold, p.woodLo);
    fill(buf, 313, 34, 14, 4, bc);
    fill(buf, 314, 35, 4, 1, bhi); fill(buf, 318, 37, 8, 1, blo);
    fill(buf, 316, 41, 8, 2, hex(p.goldLo));
    fill(buf, 319, 43, 2, 2, hex(p.metal)); // clapper
  }
  // rose window halo + window
  roseWindowMarket(buf, 320, 102, 36, p, lit);
  // lancet windows flanking the rose
  for (const lx of [244, 396]) {
    paneWindow(buf, lx - 9, 88, 18, 58, p, lit, true);
    if (lit) {
      fill(buf, lx - 5, 110, 4, 5, hex(p.accent));
      fill(buf, lx + 1, 122, 4, 5, hex(p.accent2));
    } else {
      fill(buf, lx - 5, 112, 4, 5, hex(p.accentLo));
      fill(buf, lx + 1, 124, 4, 5, hex(p.accent2Lo));
    }
  }
  // sign brackets + hanging iron sign board "LANTERN"
  {
    const bx = 230, by = 150, bw = 180, bh = 24;
    // scroll brackets above
    for (const sx of [bx + 6, bx + bw - 6]) {
      fill(buf, sx - 2, by - 4, 5, 4, hex(p.metal));
      fill(buf, sx - 2, by - 4, 5, 1, hex(p.metalHi));
      px(buf, sx, by - 6, hex(p.metalHi));
      px(buf, sx + 1, by - 7, hex(p.metalHi));
    }
    fill(buf, bx, by, bw, bh, hex(p.metal));
    fill(buf, bx, by, bw, 2, hex(p.metalHi));
    fill(buf, bx, by + bh - 2, bw, 2, hex(p.metalLo));
    fill(buf, bx, by, 2, bh, hex(p.metalHi));
    fill(buf, bx + bw - 2, by, 2, bh, hex(p.metalLo));
    fill(buf, bx + 4, by + 4, bw - 8, bh - 8, hex(lit ? p.goldLo : p.deep));
    if (lit) {
      fill(buf, bx + 4, by + 4, bw - 8, 2, hex(p.warm));
      fill(buf, bx + 4, by + bh - 6, bw - 8, 2, hex(p.glowDim));
    }
    // corner studs
    for (const [sx, sy] of [[bx + 3, by + 3], [bx + bw - 5, by + 3], [bx + 3, by + bh - 5], [bx + bw - 5, by + bh - 5]] as Array<[number, number]>) {
      fill(buf, sx, sy, 2, 2, hex(lit ? p.goldHi : p.gold));
    }
    // LANTERN lettering
    const tw = textWidth('LANTERN', 2);
    const tx = 320 - Math.floor(tw / 2);
    text(buf, 'LANTERN', tx + 1, by + 6, 2, hex(p.ink));
    text(buf, 'LANTERN', tx, by + 5, 2, hex(lit ? p.paper : p.paperDim));
  }
  // portal (pointed door with steps)
  {
    arch(buf, 320, 204, 31, 32, hex(p.stone), HORIZON);
    arch(buf, 320, 204, 26, 28, hex(p.stoneLo), HORIZON);
    arch(buf, 320, 204, 21, 24, hex(p.deep), HORIZON);
    if (lit) {
      arch(buf, 320, 204, 18, 20, hex(p.warm), HORIZON - 2);
      arch(buf, 320, 204, 12, 15, hex(p.gold), HORIZON - 6);
      // door bars / portcullis hint
      for (let x = 304; x <= 336; x += 8) fill(buf, x, 190, 2, HORIZON - 190, hex(p.goldLo));
    } else {
      // iron door planks
      for (let x = 304; x <= 336; x += 8) fill(buf, x, 186, 2, HORIZON - 186, hex(p.metal));
      fill(buf, 310, 196, 20, 2, hex(p.metalHi));
    }
    // keystone + steps
    fill(buf, 317, 170, 6, 4, hex(p.stoneHi));
    slab(buf, 288, 228, 64, 4, p.stone, p.stoneHi, p.stoneLo);
    slab(buf, 280, 232, 80, 4, p.stoneLo, p.stone, p.deep);
    slab(buf, 272, 236, 96, 4, p.stoneLo, p.stone, p.deep);
  }
  // flanking houses & stalls
  houseSideD1(buf, p, lit, true);
  houseSideD1(buf, p, lit, false);
  // bracket lanterns on the piers
  for (const side of [0, 1]) {
    const pxv = side === 0 ? 188 : 452;
    const dir = side === 0 ? -1 : 1;
    fill(buf, side === 0 ? 160 : 448, 118, 30, 3, hex(p.metal));
    fill(buf, side === 0 ? 160 : 448, 118, 30, 1, hex(p.metalHi));
    fill(buf, side === 0 ? 162 : 472, 121, 3, 6, hex(p.metal));
    fill(buf, side === 0 ? 157 : 477, 126, 8, 2, hex(p.metal));
    lantern(buf, side === 0 ? 161 : 473, 124, 3, p, lit);
    void pxv; void dir;
  }
  // chains from the nave cornice holding two lanterns beside the rose
  for (const lx of [264, 376]) {
    fill(buf, lx - 3, 60, 6, 3, hex(p.metal));
    lantern(buf, lx, 63, 55, p, lit);
  }
  // stalls in front of houses
  stallD1(buf, p, lit, true);
  stallD1(buf, p, lit, false);

  // ── cobbled market floor ──
  cobbleFloor(buf, p);

  // wax pools (exist in both states; warm up when lit)
  waxPool(buf, 58, 332, 44, p, lit);
  waxPool(buf, 576, 292, 46, p, lit);
  waxPool(buf, 560, 344, 36, p, lit);
  waxPool(buf, 72, 300, 22, p, lit);

  if (lit) {
    const glow = hex(p.glow);
    // portal spill + reflections on the cobbles (above the action band + edges)
    fill(buf, 292, 236, 56, 5, hex(p.glow));
    fill(buf, 304, 236, 32, 3, hex(p.warm));
    reflect(buf, 302, 246, 36, hex(p.glow), hex(p.warm));
    reflect(buf, 312, 254, 18, hex(p.glowDim));
    // lantern reflections (quiet, off-centre)
    reflect(buf, 132, 298, 62, glow, hex(p.glowDim));
    reflect(buf, 452, 306, 66, glow, hex(p.glowDim));
    reflect(buf, 92, 322, 26, glow, hex(p.goldLo));
    reflect(buf, 520, 324, 30, glow, hex(p.goldLo));
    reflect(buf, 244, 258, 16, hex(p.glowDim));
    reflect(buf, 384, 260, 14, hex(p.glowDim));
    // window spill strips at stall edges
    fill(buf, 22, 310, 16, 2, hex(p.glowDim));
    fill(buf, 596, 312, 16, 2, hex(p.glowDim));
  }

  // ── foreground framing (2–6% value, corners only) ──
  const ink = hex(p.ink), nlo = hex(p.nearLo);
  // bottom-left: barrel + crate + three candle stubs
  buf.ellipse(26, 340, 22, 6, ink);
  fill(buf, 6, 340, 42, 20, ink);
  fill(buf, 12, 340, 2, 20, nlo); fill(buf, 26, 340, 2, 20, nlo); fill(buf, 40, 340, 2, 20, nlo);
  buf.ellipse(26, 340, 20, 4, nlo); buf.ellipse(26, 339, 18, 3, ink);
  fill(buf, 44, 344, 32, 16, ink); fill(buf, 44, 344, 32, 1, nlo);
  fill(buf, 60, 344, 1, 16, nlo);
  // candle cluster on the barrel (foreground accents)
  {
    const tone: CandleTone = { body: ink, hi: nlo, lo: ink };
    const fl = flameColors(p);
    candle(buf, 16, 336, 9, 3, { body: hex(p.boneLo), hi: hex(p.bone), lo: hex(p.woodLo) }, lit, fl);
    candle(buf, 23, 334, 13, 3, { body: hex(p.boneLo), hi: hex(p.bone), lo: hex(p.woodLo) }, lit, fl);
    candle(buf, 31, 336, 8, 3, { body: hex(p.boneLo), hi: hex(p.bone), lo: hex(p.woodLo) }, lit, fl);
    void tone;
  }
  // bottom-right: stacked crates + iron bollard
  fill(buf, 566, 340, 36, 20, ink); fill(buf, 566, 340, 36, 1, nlo); fill(buf, 584, 341, 1, 19, nlo);
  fill(buf, 600, 332, 34, 28, ink); fill(buf, 600, 332, 34, 1, nlo); fill(buf, 617, 333, 1, 27, nlo);
  fill(buf, 552, 334, 7, 26, ink); fill(buf, 549, 330, 13, 5, ink); fill(buf, 549, 330, 13, 1, nlo);
}

// ── District 2 · Arcade Alley ─────────────────────────────────────────────

function drawArcade(buf: PixBuf, lit: boolean, p: Palette): void {
  sky(buf, p, 18, 6, 110);
  const metal = hex(p.metal), metalHi = hex(p.metalHi), metalLo = hex(p.metalLo);
  const deep = hex(p.deep);

  // ── outer wall mass (near stone) ──
  fill(buf, 0, 0, W, HORIZON, hex(p.near));
  // ashlar courses on outer piers
  for (let y = 12; y < HORIZON; y += 18) {
    fill(buf, 0, y, W, 1, hex(p.nearLo));
    for (let x = ((y / 18) % 2) * 30 + 8; x < W; x += 60) fill(buf, x, y - 17, 1, 17, hex(p.nearLo));
  }
  // subtle lit faces on outer wall
  fill(buf, 0, 0, W, 3, hex(p.nearHi));

  // ── big framed arch opening ──
  // archivolt: outer carved band
  arch(buf, 320, 128, 231, 120, hex(p.stone), HORIZON);
  arch(buf, 320, 128, 228, 117, hex(p.stoneHi), HORIZON);
  arch(buf, 320, 128, 226, 115, hex(p.stone), HORIZON);
  // voussoir joints across the archivolt
  for (let k = 0; k < 19; k++) {
    const a = Math.PI * (1.03 + k * 0.052);
    const cx = 320 + Math.cos(a) * 224, cy = 128 + Math.sin(a) * 86 + 26;
    const x0 = Math.round(cx + Math.cos(a) * 3), y0 = Math.round(cy + Math.sin(a) * 9);
    const x1 = Math.round(cx + Math.cos(a) * 12), y1 = Math.round(cy + Math.sin(a) * 26);
    buf.line(x0, y0, x1, y1, 1.2, hex(p.stoneLo));
  }
  // keystone at the apex
  slab(buf, 310, 4, 20, 18, p.stone, p.stoneHi, p.stoneLo);
  fill(buf, 318, 8, 4, 10, hex(p.stoneLo));

  // opening interior: night vault at the top, middle ossuary arcade wall below
  arch(buf, 320, 128, 216, 106, hex(p.sky[1]), HORIZON);
  // stars in the open vault top
  for (let i = 0; i < 12; i++) {
    const sx = 190 + ((i * 53) % 262), sy = 26 + ((i * 29) % 38);
    px(buf, sx, sy, i % 3 === 0 ? hex(p.star) : hex(p.farHi));
  }
  // vault ribs fanning from the springing
  const rib = hex(p.farHi);
  buf.line(118, 128, 300, 22, 3, rib); buf.line(522, 128, 340, 22, 3, rib);
  buf.line(180, 128, 314, 34, 2, rib);
  buf.line(460, 128, 326, 34, 2, rib);
  fill(buf, 306, 18, 28, 6, hex(p.far));

  // middle arcade wall
  slab(buf, 100, 68, 440, HORIZON - 68, p.mid, p.midHi, p.midLo);
  fill(buf, 100, 68, 440, 2, hex(p.midHi));
  fill(buf, 100, 70, 440, 2, hex(p.midLo));
  // quiet ashlar joints on the wall top band
  for (let x = 130; x < 520; x += 42) fill(buf, x, 76, 1, 22, hex(p.midLo));

  // three pointed bays: side bays are skull ossuary niches, the centre bay is the iron gate
  // niche recesses (outer band then dark opening)
  for (const bx of [185, 455]) {
    arch(buf, bx, 146, 58, 56, hex(p.stone), HORIZON - 4);
    arch(buf, bx, 146, 52, 52, hex(p.deep), HORIZON - 4);
  }
  // centre bay
  arch(buf, 320, 146, 54, 56, hex(p.stone), HORIZON - 4);
  arch(buf, 320, 146, 48, 52, hex(p.deep), HORIZON - 4);

  // niche interior: stacked bone walls + shelf ledges + candle sconces
  for (const side of [0, 1]) {
    const bx = side === 0 ? 185 : 455;
    const x0 = bx - 46, x1 = bx + 46;
    // cool recess glow behind bones (lit) / flat far tone (drained)
    fill(buf, x0, 150, x1 - x0, 74, hex(lit ? p.far : p.deep));
    // skull rows (brick-staggered)
    for (let r = 0; r < 7; r++) {
      const y = 152 + r * 10;
      const inset = r === 0 ? 14 : r === 1 ? 6 : 2;
      for (let x = x0 + 4 + inset + (r % 2) * 4; x < x1 - 10 - inset; x += 11) {
        drawSkull(buf, x, y, p, lit);
      }
    }
    // shelf ledges break up the bone mass
    for (const ly of [176, 200]) {
      fill(buf, x0, ly, x1 - x0, 2, hex(p.stone));
      fill(buf, x0, ly, x1 - x0, 1, hex(p.stoneHi));
    }
    // niche arch shadow edge
    arch(buf, bx, 146, 52, 52, null);
    // candle group on the mid ledge
    const tone: CandleTone = { body: hex(p.bone), hi: hex(p.boneHi), lo: hex(p.boneLo) };
    const fl = flameColors(p);
    for (let i = 0; i < 3; i++) {
      const cx = bx - 14 + i * 12 + (side === 0 ? 1 : -2);
      candle(buf, cx, 176, 6 + i * 2, 2, tone, lit, fl);
    }
    // small bone/skull on the lower ledge centre
    drawSkull(buf, bx - 5, 208, p, lit);
  }
  // centre bay: iron gate lit by a low ember fire behind it
  {
    const gx0 = 272, gx1 = 368;
    // flat dark recess behind the bars (kept inside the pointed opening)
    fill(buf, gx0 + 2, 146, gx1 - gx0 - 4, 78, hex(lit ? p.violet : p.deep));
    if (lit) {
      // cool haze high up, then a stepped amber ember mound glowing from the threshold
      fill(buf, 284, 152, 72, 34, hex(p.glowDim));
      fill(buf, 290, 190, 60, 34, hex(p.glowDim));
      fill(buf, 294, 198, 52, 26, hex(p.warm));
      fill(buf, 302, 206, 36, 18, hex(p.gold));
      fill(buf, 310, 214, 20, 10, hex(p.goldHi));
      fill(buf, 314, 220, 12, 4, hex(p.paper));
      // rising ember flecks
      for (const [ex, ey] of [[298, 186], [338, 181], [318, 172], [346, 194], [288, 200], [326, 164], [306, 158]] as Array<[number, number]>) {
        px(buf, ex, ey, hex(p.goldHi)); px(buf, ex + 1, ey + 1, hex(p.goldLo));
      }
    }
    // iron wheel ornament hanging in the lunette above the bars
    donut(buf, 320, 120, 12, 9.5, metal);
    donutArc(buf, 320, 120, 12, 10.5, Math.PI * 0.85, Math.PI * 1.9, metalHi);
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      buf.line(320 + Math.cos(a) * 3, 120 + Math.sin(a) * 3, 320 + Math.cos(a) * 10, 120 + Math.sin(a) * 10, 2.2, metal);
    }
    buf.disc(320, 120, 3.2, metalHi);
    fill(buf, 318, 131, 4, 10, metal); fill(buf, 318, 131, 1, 10, metalHi);
    // vertical bars (upper bars catch a cool moon glint)
    for (let x = 283; x <= 357; x += 9) {
      fill(buf, x, 140, 3, 88, metal);
      fill(buf, x, 140, 1, 88, metalHi);
      fill(buf, x + 2, 146, 1, 78, metalLo);
      if (lit) fill(buf, x, 142, 1, 22, hex(p.accent2Hi));
    }
    // horizontal rails
    for (const ry of [152, 186, 218]) {
      fill(buf, gx0 + 2, ry, gx1 - gx0 - 4, 4, metal);
      fill(buf, gx0 + 2, ry, gx1 - gx0 - 4, 1, metalHi);
      fill(buf, gx0 + 2, ry + 3, gx1 - gx0 - 4, 1, metalLo);
      for (let x = gx0 + 8; x < gx1 - 4; x += 18) px(buf, x, ry + 1, hex(p.gold));
    }
    // lock plate
    slab(buf, 312, 184, 16, 18, p.metal, p.gold, p.metalLo);
    fill(buf, 318, 190, 4, 6, hex(p.deep)); fill(buf, 319, 194, 2, 4, hex(p.deep));
    px(buf, 319, 189, hex(lit ? p.goldHi : p.gold));
  }
  // grouped columns between the bays
  const columnAt = (cx: number, dark: boolean): void => {
    const body = dark ? p.midHi : p.stone, hi = dark ? p.stoneHi : p.stoneHi, lo = p.midLo;
    // capital
    slab(buf, cx - 11, 132, 22, 5, body, hi, lo);
    slab(buf, cx - 9, 137, 18, 3, body, hi, lo);
    // shaft
    slab(buf, cx - 6, 140, 13, 76, body, hi, lo);
    fill(buf, cx - 3, 140, 1, 76, hex(lo));
    fill(buf, cx + 1, 140, 1, 76, hex(lo));
    // base
    slab(buf, cx - 8, 216, 17, 5, body, hi, lo);
    slab(buf, cx - 10, 221, 21, 7, p.midHi, hi, lo);
  };
  columnAt(117, false); columnAt(254, false); columnAt(386, false); columnAt(523, false);
  // spandrel chain drops between capitals
  chain(buf, 163, 84, 132, metal, metalHi);
  chain(buf, 475, 84, 132, metal, metalHi);
  fill(buf, 159, 130, 10, 3, metal); fill(buf, 471, 130, 10, 3, metal);
  fill(buf, 159, 130, 10, 1, metalHi); fill(buf, 471, 130, 10, 1, metalHi);

  // ── hanging plaque "ARCADE" ──
  {
    const bx = 240, by = 54, bw = 160, bh = 28;
    // chains from the vault
    chain(buf, bx + 16, 22, by, metal, metalHi);
    chain(buf, bx + bw - 18, 22, by, metal, metalHi);
    fill(buf, bx + 14, 20, 6, 4, metalHi);
    fill(buf, bx + bw - 20, 20, 6, 4, metalHi);
    // board
    fill(buf, bx, by, bw, bh, metal);
    fill(buf, bx, by, bw, 2, metalHi);
    fill(buf, bx, by + bh - 2, bw, 2, metalLo);
    fill(buf, bx, by, 2, bh, metalHi);
    fill(buf, bx + bw - 2, by, 2, bh, metalLo);
    fill(buf, bx + 4, by + 4, bw - 8, bh - 8, hex(lit ? p.violet : p.deep));
    if (lit) {
      fill(buf, bx + 4, by + 4, bw - 8, 2, hex(p.accentLo));
      fill(buf, bx + 4, by + bh - 6, bw - 8, 2, hex(p.accent));
    } else {
      fill(buf, bx + 4, by + 4, bw - 8, 1, hex(p.midLo));
    }
    // bone corner studs
    for (const [sx, sy] of [[bx + 3, by + 3], [bx + bw - 5, by + 3], [bx + 3, by + bh - 5], [bx + bw - 5, by + bh - 5]] as Array<[number, number]>) {
      fill(buf, sx, sy, 2, 2, hex(lit ? p.accentHi : p.boneLo));
    }
    const tw = textWidth('ARCADE', 2);
    const tx = 320 - Math.floor(tw / 2);
    text(buf, 'ARCADE', tx + 1, by + 8, 2, hex(p.ink));
    text(buf, 'ARCADE', tx, by + 7, 2, hex(lit ? p.paper : p.paperDim));
    // verdigris patina flecks on the letters when lit
    if (lit) {
      fill(buf, tx, by + 7, 4, 1, hex(p.accent));
      fill(buf, tx + tw - 14, by + 19, 6, 1, hex(p.accent));
    }
  }

  // ── outer piers: carved niche + bone stacks (tone masses) ──
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : 556;
    const x1 = side === 0 ? 84 : 640;
    // blind pointed niche above the bone stacks
    arch(buf, side === 0 ? 42 : 598, 84, 24, 30, hex(p.nearLo), 128);
    arch(buf, side === 0 ? 42 : 598, 84, 21, 26, hex(p.deep), 128);
    // ledge / cornice above the ossuary stack
    fill(buf, x0, 128, x1 - x0, 5, hex(p.stone));
    fill(buf, x0, 128, x1 - x0, 1, hex(p.stoneHi));
    fill(buf, x0, 133, x1 - x0, 3, hex(p.nearLo));
    // small iron sconce inside each niche
    sconce(buf, side === 0 ? 42 : 598, 108, p, lit, 2);
    // stacked skulls below the ledge (8 columns × 9 rows, brick-staggered)
    fill(buf, x0, 136, x1 - x0, HORIZON - 136, hex(p.deep));
    for (let r = 0; r < 9; r++) {
      const y = 138 + r * 10;
      for (let c = 0; c < 9; c++) {
        const x = x0 + 5 + c * 9 + (r % 2) * 4 - 2;
        if (x < x0 + 2 || x > x1 - 10) continue;
        drawSkull(buf, x, y, p, lit);
      }
    }
    // outer stone pilaster frame
    fill(buf, side === 0 ? 0 : 632, 0, 8, HORIZON, hex(p.nearHi));
    fill(buf, side === 0 ? 82 : 552, 0, 6, HORIZON, hex(p.nearLo));
  }

  // top hanging chains from the vault
  chain(buf, 150, 0, 60, metal, metalHi);
  fill(buf, 146, 58, 10, 4, metal); fill(buf, 146, 58, 10, 1, metalHi);
  fill(buf, 143, 62, 4, 6, metal); fill(buf, 155, 62, 4, 6, metal);
  chain(buf, 486, 0, 70, metal, metalHi);
  fill(buf, 482, 68, 10, 4, metal); fill(buf, 482, 68, 10, 1, metalHi);
  fill(buf, 479, 72, 4, 6, metal); fill(buf, 491, 72, 4, 6, metal);
  chain(buf, 566, 96, 128, metal, metalHi);
  chain(buf, 72, 150, 194, metal, metalHi);

  // ── flagstone floor ──
  flagFloor(buf, p);

  // ── lit state: cool moonlight shafts, embers, candle pools ──
  if (lit) {
    const shaft = hex(p.glow), shaftDim = hex(p.glowDim);
    // moon shafts falling from the left bays across the upper floor (kept above the action band)
    for (const [sx, sw] of [[146, 58], [422, 52]] as Array<[number, number]>) {
      for (let i = 0; i < 20; i++) {
        const y = HORIZON + 6 + i;
        const off = Math.round(i * 1.9);
        if (i < 12) fill(buf, sx + off, y, sw - Math.round(i * 1.2), 1, i < 4 ? shaft : shaftDim);
        else fill(buf, sx + off, y, Math.max(8, sw - Math.round(i * 1.4)), 1, shaftDim);
      }
    }
    // soft patches + gate ember spill at centre front
    fill(buf, 280, HORIZON + 4, 80, 6, hex(p.glowDim));
    fill(buf, 296, HORIZON + 4, 48, 4, hex(p.warm));
    reflect(buf, 302, HORIZON + 12, 38, hex(p.warm), hex(p.gold));
    reflect(buf, 310, HORIZON + 20, 20, hex(p.glowDim));
    // edge candle pools (flanking the quiet centre band)
    reflect(buf, 128, 300, 64, hex(p.glow), shaftDim);
    reflect(buf, 452, 304, 62, hex(p.glow), shaftDim);
    reflect(buf, 36, 318, 28, hex(p.accent), hex(p.accentLo));
    reflect(buf, 580, 320, 28, hex(p.accent), hex(p.accentLo));
    // pale moon strips near the bone stacks
    fill(buf, 16, 286, 44, 2, shaftDim);
    fill(buf, 584, 290, 42, 2, shaftDim);
  }

  // ── foreground framing (corners only, 2–6% value) ──
  const ink = hex(p.ink), nlo = hex(p.nearLo);
  // bottom-left: collapsed skull pile + broken column drum
  buf.ellipse(22, 350, 26, 10, ink);
  fill(buf, 0, 344, 56, 16, ink);
  drawSkull(buf, 8, 342, { ...p, bone: p.ink, boneHi: p.nearLo, boneLo: p.ink, deep: p.ink } as Palette, false);
  drawSkull(buf, 22, 338, { ...p, bone: p.nearLo, boneHi: p.stoneLo, boneLo: p.ink, deep: p.ink } as Palette, false);
  drawSkull(buf, 38, 344, { ...p, bone: p.ink, boneHi: p.nearLo, boneLo: p.ink, deep: p.ink } as Palette, false);
  drawSkull(buf, 28, 350, { ...p, bone: p.ink, boneHi: p.nearLo, boneLo: p.ink, deep: p.ink } as Palette, false);
  fill(buf, 48, 346, 34, 14, ink); fill(buf, 48, 346, 34, 1, nlo);
  // bottom-right: broken tomb lid slab + leaning iron gate post
  fill(buf, 566, 344, 74, 16, ink); fill(buf, 566, 344, 50, 2, nlo);
  fill(buf, 590, 338, 44, 8, ink); fill(buf, 590, 338, 30, 1, nlo);
  fill(buf, 556, 330, 8, 30, ink); fill(buf, 553, 326, 14, 5, ink); fill(buf, 553, 326, 14, 1, nlo);
}

// ── District 3 · Rooftop Marquee ──────────────────────────────────────────

/** Broken rose-window frame in front of the blood moon: stepped gaps, torn tracery, stone rim. */
function brokenRoseFrame(buf: PixBuf, cx: number, cy: number, r: number, p: Palette, lit: boolean): void {
  const stone = hex(p.stone), hi = hex(p.stoneHi), lo = hex(p.stoneLo);
  const rim = hex(lit ? p.accentHi : p.stoneHi);
  // outer band segments (wider gaps) + inner band segments (narrower gaps) create jagged breaks
  const outerSegs: Array<[number, number]> = [
    [-3.1, -1.16], [-0.92, 2.0], [2.55, 3.12],
  ];
  const innerSegs: Array<[number, number]> = [
    [-3.14, -1.3], [-0.8, 2.08], [2.46, 3.14],
  ];
  for (const [a0, a1] of outerSegs) donutArc(buf, cx, cy, r, r - 6.5, a0, a1, stone);
  for (const [a0, a1] of innerSegs) donutArc(buf, cx, cy, r - 5, r - 13, a0, a1, stone);
  // fill neck between bands so no 1px seams appear
  donutArc(buf, cx, cy, r - 4, r - 8, -3.14, -1.26, stone);
  donutArc(buf, cx, cy, r - 4, r - 8, -0.82, 2.04, stone);
  donutArc(buf, cx, cy, r - 4, r - 8, 2.5, 3.14, stone);
  // broken teeth jutting into the gaps
  donutArc(buf, cx, cy, r - 1, r - 7, -1.3, -1.16, hi);
  donutArc(buf, cx, cy, r - 2, r - 8, -0.92, -0.8, stone);
  donutArc(buf, cx, cy, r - 3, r - 9, 2.0, 2.14, stone);
  donutArc(buf, cx, cy, r - 1, r - 6, 2.4, 2.55, hi);
  donutArc(buf, cx, cy, r - 2, r - 8, 3.02, 3.14, stone);
  // outer rim highlight on the moon-facing upper arc + inner shadow
  donutArc(buf, cx, cy, r, r - 2, -3.1, -1.16, rim);
  donutArc(buf, cx, cy, r, r - 2, -0.92, -0.1, rim);
  donutArc(buf, cx, cy, r, r - 2, 0.3, 1.5, lo);
  donutArc(buf, cx, cy, r, r - 2, 2.55, 3.12, lo);
  donutArc(buf, cx, cy, r - 11.5, r - 13, -3.1, -1.3, lo);
  donutArc(buf, cx, cy, r - 11.5, r - 13, -0.8, 0.2, hi);
  donutArc(buf, cx, cy, r - 11.5, r - 13, 2.46, 3.1, hi);

  // inner tracery ring (partly smashed)
  const ringR = 39;
  donutArc(buf, cx, cy, ringR + 1.6, ringR - 1.2, -2.72, -0.42, stone);
  donutArc(buf, cx, cy, ringR + 1.6, ringR - 1.2, 0.34, 1.86, stone);
  donutArc(buf, cx, cy, ringR + 1.6, ringR - 1.2, 2.5, 2.92, stone);
  donutArc(buf, cx, cy, ringR, ringR - 1.6, -2.5, -0.9, hi);
  donutArc(buf, cx, cy, ringR, ringR - 1.6, 0.6, 1.8, lo);

  // spokes (some intact, some broken stubs)
  const spoke = (k: number, mode: 'full' | 'hub' | 'rim' | 'stub'): void => {
    const a = (k * Math.PI) / 4;
    const cs = Math.cos(a), sn = Math.sin(a);
    const from = mode === 'hub' ? 14 : mode === 'rim' ? 30 : mode === 'stub' ? 22 : 11;
    const to = mode === 'hub' ? 22 : mode === 'rim' ? r - 13 : mode === 'stub' ? 25 : r - 13;
    if (mode === 'rim' || mode === 'stub') {
      // stub starts at inner rim going inward
      const r0 = r - 13, r1 = mode === 'rim' ? 30 : 24;
      buf.line(cx + cs * r0, cy + sn * r0, cx + cs * r1, cy + sn * r1, 4.5, stone);
      buf.line(cx + cs * (r0 - 1), cy + sn * (r0 - 1), cx + cs * (r1 + 1), cy + sn * (r1 + 1), 1.4, hi);
      return;
    }
    buf.line(cx + cs * from, cy + sn * from, cx + cs * to, cy + sn * to, 4.5, stone);
    buf.line(cx + cs * (from + 1), cy + sn * (from + 1), cx + cs * (to - 1), cy + sn * (to - 1), 1.4, hi);
  };
  spoke(0, 'full'); spoke(1, 'full'); spoke(2, 'rim'); spoke(3, 'hub'); spoke(4, 'full');
  spoke(5, 'full'); spoke(6, 'stub'); spoke(7, 'full');

  // hub boss: rings + empty eye where the glass fell out
  buf.disc(cx, cy, 15, stone);
  donutArc(buf, cx, cy, 15, 13.5, -2.8, 0.2, hi);
  donutArc(buf, cx, cy, 15, 13.5, 0.4, 2.6, lo);
  buf.disc(cx, cy, 10.5, hex(p.deep));
  // broken trefoil chips around the hub
  for (const k of [1, 3, 4, 6, 7]) {
    const a = (k * Math.PI) / 4 + Math.PI / 8;
    const hx = cx + Math.cos(a) * 11.5, hy = cy + Math.sin(a) * 11.5;
    buf.disc(hx, hy, 2.6, stone);
    px(buf, Math.round(hx - 1), Math.round(hy - 1), hi);
  }
  // jagged crack running through the surviving lower-left ring
  const crack = (pts: Pt[]): void => { for (const [x, y] of pts) fill(buf, cx + x, cy + y, 2, 2, hex(p.deep)); };
  crack([[-58, 22], [-54, 26], [-55, 30], [-49, 34], [-50, 38], [-44, 42]]);
  crack([[40, -44], [38, -40], [34, -38], [33, -33]]);
  // a few fallen crumbs floating off the break
  fill(buf, cx + 44, cy - 52, 3, 3, stone);
  fill(buf, cx + 50, cy - 44, 2, 2, hi);
  fill(buf, cx - 58, cy + 52, 3, 2, stone);
  fill(buf, cx + 20, cy + 66, 2, 2, lo);
}

function gargoyle(buf: PixBuf, ox: number, oy: number, dir: 1 | -1, body: RGB, hi: RGB): void {
  const paint = (color: RGB, dy: number): void => {
    const X = (x: number): number => (dir > 0 ? ox + x : ox - x);
    const R = (x: number, y: number, w: number, h: number): void => {
      buf.rect(dir > 0 ? ox + x : ox - x - w + 1, oy + dy + y, w, h, color);
    };
    const poly = (pts: Pt[]): void => { buf.poly(pts.map(([x, y]) => [X(x), oy + dy + y] as Pt), color); };
    // wings swept up behind the shoulders
    poly([[17, 9], [11, 3], [4, 0], [7, 5], [2, 4], [8, 9], [13, 12]]);
    poly([[21, 8], [25, 1], [27.5, 6], [26, 10]]);
    // haunch + torso
    buf.ellipse(X(13), oy + dy + 11.5, 7, 5.2, color);
    poly([[10, 12], [12, 6], [19, 4.5], [24, 6], [28, 7.5], [30, 9], [25, 9.6], [22, 10.5], [20, 13], [18, 15], [11, 15]]);
    // twin horns
    poly([[17.5, 5], [16, 0], [21, 4]]);
    poly([[22, 4.5], [25, 0.5], [26, 5]]);
    // open lower jaw (gap under the snout reads as a fanged mouth)
    poly([[23, 12], [30.5, 11.5], [28.5, 13.5], [24, 13]]);
    // foreleg + clawed foot
    R(21, 12, 3, 3);
    R(19, 14, 7, 2);
    // rear foot
    R(8, 14, 5, 2);
    // tail curled around the rear
    poly([[8, 13], [4, 16], [1, 15], [4, 17.5], [9, 16], [13, 15]]);
  };
  paint(hi, -1);
  paint(body, 0);
}

function drawMarquee(buf: PixBuf, lit: boolean, p: Palette): void {
  sky(buf, p, 30, 4, 170);
  const deep = hex(p.deep), stone = hex(p.stone), stoneHi = hex(p.stoneHi), stoneLo = hex(p.stoneLo);
  const metal = hex(p.metal), metalHi = hex(p.metalHi), metalLo = hex(p.metalLo);

  // ── huge blood moon behind the broken rose frame ──
  const mx = 350, my = 96, mr = 84;
  buf.disc(mx, my, mr + 12, hex(p.glowDim));
  buf.disc(mx, my, mr + 7, hex(lit ? p.glow : p.violet));
  buf.disc(mx, my, mr, hex(p.accent));
  // maria (dark flat seas)
  buf.disc(mx - 22, my - 18, 15, hex(p.accentLo));
  buf.disc(mx + 26, my + 2, 19, hex(p.accentLo));
  buf.disc(mx - 4, my + 30, 12, hex(p.accentLo));
  buf.disc(mx + 38, my - 38, 8, hex(p.accentLo));
  buf.disc(mx - 40, my + 14, 7, hex(p.accentLo));
  // blood drips sliding off the lower-right limb
  fill(buf, mx + 62, my + 50, 4, 12, hex(p.accent)); fill(buf, mx + 63, my + 62, 3, 7, hex(p.accent)); fill(buf, mx + 64, my + 69, 2, 4, hex(p.accent));
  fill(buf, mx + 44, my + 66, 3, 8, hex(p.accent)); fill(buf, mx + 45, my + 74, 2, 4, hex(p.accent));
  if (lit) {
    fill(buf, mx + 62, my + 52, 1, 8, hex(p.accentHi)); px(buf, mx + 63, my + 66, hex(p.accentHi));
    px(buf, mx + 44, my + 69, hex(p.accentHi));
  }
  // rim light on the upper-right arc (lit state glows strongly)
  arcPx(buf, mx, my, mr - 3, -1.45, -0.15, hex(lit ? p.accentHi : p.accentHi), lit ? 4 : 2);
  arcPx(buf, mx, my, mr - 9, -1.2, -0.45, hex(lit ? p.warm : p.accent), 2);
  arcPx(buf, mx, my, mr - 2, 0.35, 1.1, hex(p.accentLo), 3);
  // crater rings catching light
  for (const [cx, cy, cr] of [[mx - 22, my - 18, 15], [mx + 26, my + 2, 19], [mx - 4, my + 30, 12]] as Array<[number, number, number]>) {
    arcPx(buf, cx, cy, cr - 4, 2.6, 4.4, hex(lit ? p.accentHi : p.accent), 2);
    arcPx(buf, cx, cy, cr - 5, 0.1, 1.0, hex(p.deep), 2);
  }
  // lit blood drips along the lower-left limb
  if (lit) {
    fill(buf, mx - 62, my + 50, 3, 14, hex(p.accent)); fill(buf, mx - 63, my + 62, 3, 4, hex(p.accentHi)); px(buf, mx - 62, my + 67, hex(p.accentHi));
    fill(buf, mx - 38, my + 70, 4, 12, hex(p.accent)); fill(buf, mx - 38, my + 80, 2, 4, hex(p.accentHi));
  }

  // ── far skyline + spires (3–8% value) ──
  const far = hex(p.far), farHi = hex(p.farHi);
  fill(buf, 0, 182, 118, 46, far); fill(buf, 30, 166, 60, 20, far);
  fill(buf, 0, 182, 118, 1, farHi); fill(buf, 30, 166, 60, 1, farHi);
  spire(buf, 58, 128, 172, 12, far);
  fill(buf, 52, 162, 12, 14, far); cross(buf, 58, 120, 10, far);
  spire(buf, 98, 156, 184, 7, far);
  fill(buf, 518, 172, 62, 56, far); fill(buf, 580, 158, 60, 70, far);
  fill(buf, 518, 172, 62, 1, farHi); fill(buf, 580, 158, 60, 1, farHi);
  spire(buf, 608, 102, 164, 13, far);
  fill(buf, 601, 148, 14, 18, far); cross(buf, 608, 94, 10, far);
  spire(buf, 540, 140, 176, 9, far);
  fill(buf, 536, 168, 8, 10, far);
  if (lit) {
    for (const [wx, wy] of [[66, 150], [548, 158], [590, 172], [26, 190], [624, 180]] as Array<[number, number]>) {
      fill(buf, wx, wy, 3, 4, hex(p.warm)); px(buf, wx + 1, wy + 1, hex(p.flameHi));
    }
  }

  // ── slate roof slopes: stepped courses descending from the central wall ──
  const slate = hex(p.slate), slateHi = hex(p.slateHi), slateLo = hex(p.slateLo);
  const roofSlope = (side: 0 | 1): void => {
    const bx = side === 0 ? 0 : 434; // 206-wide roof bay
    // shadowed under-eave wall between the eave and the terrace line
    fill(buf, bx, 204, 206, HORIZON - 204, hex(p.near));
    fill(buf, bx, 204, 206, 2, hex(p.stoneLo));
    fill(buf, bx, 206, 206, 1, hex(p.nearLo));
    for (const wx of side === 0 ? [26, 142] : [462, 578]) {
      fill(buf, wx, 208, 16, 16, hex(p.slateLo));
      arch(buf, wx + 8, 212, 8, 9, hex(p.deep), 223);
      fill(buf, wx - 2, 222, 20, 2, hex(p.stoneLo));
      if (lit) { fill(buf, wx + 4, 214, 8, 8, hex(p.violet)); px(buf, wx + 6, 215, hex(p.gold)); }
    }
    for (let i = 0; i < 6; i++) {
      const yTop = 156 + i * 8;
      const xNear = 206 - i * 6;
      const xFar = Math.max(0, 172 - i * 34);
      const w = xNear - xFar;
      if (w <= 0) continue;
      const x0 = bx + xFar;
      fill(buf, x0, yTop, w, 8, slate);
      fill(buf, x0, yTop, w, 1, slateHi);
      fill(buf, x0, yTop + 7, w, 1, slateLo);
      for (let tx = ((i % 2) * 7) + 5; tx < w; tx += 14) fill(buf, x0 + tx, yTop + 1, 1, 6, slateLo);
      // stepped verge highlight + dark outer edge
      fill(buf, side === 0 ? x0 : x0 + w - 2, yTop, 2, 8, slateHi);
      fill(buf, side === 0 ? x0 + w - 2 : x0, yTop, 2, 8, slateLo);
    }
    // small iron dormer vents on the slope
    const vx = side === 0 ? 112 : 516;
    fill(buf, vx - 2, 176, 16, 3, hex(p.stoneLo));
    fill(buf, vx, 178, 12, 13, hex(p.slateLo));
    fill(buf, vx + 2, 181, 8, 8, hex(p.deep));
    if (lit) { fill(buf, vx + 3, 183, 6, 5, hex(p.warm)); fill(buf, vx + 4, 184, 2, 2, hex(p.flameHi)); }
  };
  roofSlope(0);
  roofSlope(1);

  // ── central cathedral gable wall ──
  slab(buf, 190, 172, 260, HORIZON - 172, p.mid, p.midHi, p.midLo);
  // shoulder gables stepping up toward the rose frame
  spire(buf, 250, 156, 176, 62, hex(p.slate));
  spire(buf, 390, 156, 176, 62, hex(p.slate));
  fill(buf, 188, 170, 264, 6, hex(p.stone));
  fill(buf, 188, 170, 264, 2, stoneHi);
  fill(buf, 188, 175, 264, 2, stoneLo);
  // ashlar blocks + corner quoins on the wall
  for (let y = 192; y < HORIZON - 4; y += 12) {
    for (let x = 204 + ((y / 12) % 2) * 16; x < 436; x += 38) fill(buf, x, y, 18, 1, hex(p.midLo));
  }
  for (const qx of [192, 436]) {
    for (let y = 180; y < HORIZON - 8; y += 12) fill(buf, qx, y, 12, 6, hex(p.midHi));
  }
  // wall corner turrets with tiny pointed caps
  for (const tx of [182, 446]) {
    slab(buf, tx, 156, 12, 72, p.stone, p.stoneHi, p.stoneLo);
    spire(buf, tx + 6, 134, 158, 8, hex(p.slate));
    fill(buf, tx + 1, 146, 2, 10, hex(p.slateHi));
    fill(buf, tx + 8, 168, 2, 40, stoneLo);
  }

  // ── flying buttresses, broken pinnacle piers and gargoyles ──
  const abutment = (side: 0 | 1): void => {
    // inner abutment pillar where the flyer lands on the wall shoulder
    const ax = side === 0 ? 186 : 442;
    slab(buf, ax, 112, 12, 66, p.stone, p.stoneHi, p.stoneLo);
    spire(buf, ax + 6, 92, 114, 7, hex(p.stone));
    fill(buf, ax + 1, 124, 2, 42, stoneLo);
    fill(buf, ax + 1, 136, 10, 2, stone);
    fill(buf, ax + 5, 100, 2, 8, lit ? stoneHi : hex(p.stone));
    // outer pier with cap (stands in front of the roof slope)
    const pxr = side === 0 ? 52 : 552;
    // broken pinnacle spire behind the cap
    spire(buf, pxr + 12, 122, 164, 8, hex(p.stone));
    fill(buf, pxr + 7, 124, 5, 7, hex(p.sky[2]));
    fill(buf, pxr + 18, 122, 4, 6, hex(p.sky[2]));
    fill(buf, pxr + 1, 132, 4, 5, hex(p.stone));
    fill(buf, pxr + 9, 148, 2, 16, lit ? stoneHi : stoneLo);
    // pier shaft + cap
    slab(buf, pxr, 164, 34, HORIZON - 164, p.stone, p.stoneHi, p.stoneLo);
    fill(buf, pxr + 7, 172, 2, 48, stoneLo); fill(buf, pxr + 23, 172, 2, 48, stoneLo);
    slab(buf, pxr - 4, 156, 44, 8, p.stone, p.stoneHi, p.stoneLo);
    fill(buf, pxr - 4, 163, 44, 2, stoneLo);
    fill(buf, pxr, 166, 34, 3, hex(p.nearLo));
    // flyer arc from pier cap up to the abutment pillar
    const x0 = side === 0 ? pxr + 26 : pxr + 20;
    const x1 = side === 0 ? ax + 9 : ax + 3;
    for (let i = 0; i <= 72; i++) {
      const t = i / 72;
      const x = x0 + (x1 - x0) * t;
      const y = 154 - 36 * Math.pow(t, 1.45);
      fill(buf, Math.round(x) - 4, Math.round(y), 8, 5, hex(p.stone));
      fill(buf, Math.round(x) - 4, Math.round(y), 8, 1, stoneHi);
      fill(buf, Math.round(x) - 4, Math.round(y) + 4, 8, 1, stoneLo);
      if (i % 9 === 0) fill(buf, Math.round(x) - 1, Math.round(y) + 1, 2, 3, stoneLo);
    }
    // thin upper strut
    for (let i = 0; i <= 34; i++) {
      const t = i / 34;
      const x = x0 + (x1 - x0) * (0.08 + 0.84 * t);
      const y = 148 - 36 * Math.pow(t, 1.3);
      fill(buf, Math.round(x), Math.round(y), 3, 2, lit ? hex(p.stone) : stoneLo);
      fill(buf, Math.round(x), Math.round(y), 3, 1, lit ? stoneHi : hex(p.stone));
    }
    // gargoyle perched on the cap, facing the rose window
    if (side === 0) gargoyle(buf, pxr + 8, 138, 1, hex(p.ink), lit ? stoneHi : stoneLo);
    else gargoyle(buf, pxr + 28, 138, -1, hex(p.ink), lit ? stoneHi : stoneLo);
  };
  abutment(0);
  abutment(1);

  // ── broken bell frame on the left roof slope ──
  {
    const wood = hex(p.wood), woodHi = hex(p.woodHi), woodLo = hex(p.woodLo);
    // posts (right one snapped)
    fill(buf, 120, 172, 7, 44, wood); fill(buf, 120, 172, 2, 44, woodHi); fill(buf, 125, 172, 2, 44, woodLo);
    fill(buf, 163, 180, 7, 36, wood); fill(buf, 163, 180, 2, 36, woodLo); fill(buf, 168, 180, 2, 36, woodLo);
    // splintered top of the right post
    fill(buf, 165, 176, 2, 4, wood); fill(buf, 167, 178, 2, 2, wood);
    // cross-beam + brace
    fill(buf, 114, 174, 62, 6, wood); fill(buf, 114, 174, 62, 2, woodHi); fill(buf, 114, 178, 62, 2, woodLo);
    buf.line(124, 196, 158, 180, 3.5, wood); buf.line(125, 194, 157, 179, 1, woodLo);
    // roof ridge cap
    fill(buf, 112, 170, 52, 5, hex(slabColor(p, lit))); fill(buf, 112, 170, 52, 1, woodHi); fill(buf, 112, 174, 52, 1, woodLo);
    // hanging bell
    const bc = hex(lit ? p.gold : p.goldLo), bhi = hex(lit ? p.goldHi : p.gold), blo = hex(lit ? p.goldLo : p.woodLo);
    fill(buf, 143, 180, 3, 4, metal);
    // bell profile
    for (let i = 0; i < 15; i++) {
      const t = i / 14;
      const half = Math.round(4 + 6 * t + 1.5 * t * t * t);
      const y = 184 + i;
      fill(buf, 144 - half, y, half * 2 + 1, 1, bc);
      fill(buf, 143 - half, y, 1, 1, bhi);
      if (y > 188) fill(buf, 144 + half - 1, y, 1, 1, blo);
    }
    fill(buf, 132, 199, 25, 2, blo); fill(buf, 132, 199, 25, 1, bhi);
    fill(buf, 143, 201, 3, 2, metal); buf.disc(144, 204, 2.2, metal);
    // crack in the bell lip
    fill(buf, 149, 195, 1, 4, deep); fill(buf, 150, 193, 1, 2, deep); fill(buf, 151, 191, 1, 2, deep);
  }

  // ── broken rose window frame in front of the moon ──
  brokenRoseFrame(buf, 314, 100, 74, p, lit);

  // ── marquee sign "MARQUEE" ──
  {
    const bx = 224, by = 178, bw = 192, bh = 26;
    // ornate brackets
    for (const side of [0, 1]) {
      const sx = side === 0 ? bx - 14 : bx + bw - 2;
      fill(buf, sx, by + 8, 16, 4, metal); fill(buf, sx, by + 8, 16, 1, metalHi);
      fill(buf, sx + (side === 0 ? 0 : 10), by + 12, 6, 8, metal);
      fill(buf, sx + (side === 0 ? 4 : 2), by + 20, 8, 3, metal);
    }
    // board frame
    fill(buf, bx, by, bw, bh, metal);
    fill(buf, bx, by, bw, 2, metalHi);
    fill(buf, bx, by + bh - 2, bw, 2, metalLo);
    fill(buf, bx, by, 2, bh, metalHi);
    fill(buf, bx + bw - 2, by, 2, bh, metalLo);
    fill(buf, bx + 4, by + 4, bw - 8, bh - 8, lit ? hex(p.warm) : deep);
    if (lit) {
      fill(buf, bx + 4, by + 4, bw - 8, 2, hex(p.flame));
      fill(buf, bx + 4, by + bh - 6, bw - 8, 2, hex(p.glow));
    } else {
      fill(buf, bx + 4, by + 4, bw - 8, 1, hex(p.violetHi));
    }
    // marquee bulbs along top and bottom rails
    for (let x = bx + 8; x <= bx + bw - 12; x += 12) {
      for (const [yy, off] of [[by, 0], [by + bh - 3, 1]] as Array<[number, number]>) {
        if (lit) {
          const c = ((x / 12 + off) | 0) % 2 === 0 ? hex(p.flameHi) : hex(p.goldHi);
          fill(buf, x, yy, 3, 3, c);
          px(buf, x + 1, yy + 1, hex(p.paper));
        } else {
          fill(buf, x, yy, 3, 3, hex(p.goldLo));
          px(buf, x, yy, hex(p.gold));
        }
      }
    }
    const tw = textWidth('MARQUEE', 2);
    const tx = 320 - Math.floor(tw / 2);
    text(buf, 'MARQUEE', tx + 1, by + 8, 2, hex(p.ink));
    text(buf, 'MARQUEE', tx, by + 7, 2, hex(lit ? p.paper : p.paperDim));
  }
  // row of small lancet windows under the sign (window embers when lit)
  for (let i = 0; i < 5; i++) {
    const lx = 252 + i * 34;
    arch(buf, lx, 220, 7, 12, stoneLo, 226);
    arch(buf, lx, 219, 5, 9, hex(lit ? (i % 2 === 0 ? p.warm : p.accent) : p.violet), 226);
    fill(buf, lx, 213, 1, 13, stoneLo);
    if (lit) {
      px(buf, lx - 1, 220, hex(p.flameHi));
      fill(buf, lx - 3, 222, 2, 2, hex(p.accentHi));
    }
  }
  // iron cresting along the wall top corners
  for (const bx of [200, 404]) {
    for (let i = 0; i < 4; i++) {
      fill(buf, bx + i * 8, 166, 3, 6, metal);
      px(buf, bx + i * 8 + 1, 164, metalHi);
    }
    fill(buf, bx - 2, 170, 30, 2, metal);
  }

  // ── slate / lead terrace floor ──
  slateFloor(buf, p);

  // ── lit floor: roof sheen, moon glow, window embers ──
  if (lit) {
    // red glow wash directly under the gable wall
    fill(buf, 226, HORIZON + 4, 188, 4, hex(p.glowDim));
    fill(buf, 268, HORIZON + 4, 104, 2, hex(p.glow));
    // moon reflection broken strips (above the quiet band)
    reflect(buf, 330, HORIZON + 12, 54, hex(p.accent), hex(p.accentHi));
    reflect(buf, 344, HORIZON + 20, 28, hex(p.accentLo), hex(p.accent));
    reflect(buf, 318, HORIZON + 27, 16, hex(p.glowDim));
    // cool roof-sheen bands across the terrace (low contrast)
    fill(buf, 64, 262, 104, 3, hex(p.glowDim));
    fill(buf, 84, 267, 58, 2, hex(p.glow));
    fill(buf, 452, 270, 108, 3, hex(p.glowDim));
    fill(buf, 506, 275, 40, 2, hex(p.glow));
    fill(buf, 150, 306, 62, 2, hex(p.glowDim));
    fill(buf, 436, 312, 68, 2, hex(p.glowDim));
    // ember glints from the little lancets + marquee bulbs
    reflect(buf, 250, 240, 20, hex(p.warm), hex(p.flame));
    reflect(buf, 372, 242, 22, hex(p.warm), hex(p.flame));
    reflect(buf, 520, 296, 22, hex(p.goldLo), hex(p.gold));
    reflect(buf, 96, 298, 22, hex(p.goldLo), hex(p.gold));
    // extra marquee bulb reflections near edges
    reflect(buf, 158, 254, 14, hex(p.goldLo), hex(p.gold));
    reflect(buf, 468, 254, 14, hex(p.goldLo), hex(p.gold));
  }

  // ── foreground framing (corners only) ──
  const ink = hex(p.ink), nlo = hex(p.nearLo);
  // bottom-left: broken parapet merlon + leering gargoyle head silhouette
  fill(buf, 0, 338, 66, 22, ink);
  fill(buf, 0, 334, 18, 6, ink); fill(buf, 30, 330, 22, 10, ink); fill(buf, 58, 336, 12, 6, ink);
  fill(buf, 0, 334, 18, 1, nlo); fill(buf, 30, 330, 22, 1, nlo); fill(buf, 58, 336, 12, 1, nlo);
  // gargoyle profile in the corner
  fill(buf, 10, 322, 16, 8, ink); fill(buf, 24, 326, 10, 6, ink); fill(buf, 6, 326, 6, 12, ink);
  fill(buf, 12, 318, 4, 4, ink); fill(buf, 22, 320, 3, 3, ink); fill(buf, 10, 322, 14, 1, nlo);
  px(buf, 26, 328, nlo);
  // bottom-right: broken slate ridge + iron rail spike
  fill(buf, 574, 342, 66, 18, ink);
  fill(buf, 590, 336, 40, 8, ink); fill(buf, 614, 330, 24, 8, ink);
  fill(buf, 590, 336, 30, 1, nlo); fill(buf, 614, 330, 22, 1, nlo);
  fill(buf, 562, 328, 5, 32, ink); fill(buf, 564, 322, 2, 8, ink); fill(buf, 562, 328, 5, 1, nlo);
  fill(buf, 540, 346, 30, 14, ink); fill(buf, 540, 346, 26, 1, nlo);
}

/** Wood/stone colour used for the roof ridge cap in D3. */
function slabColor(p: Palette, lit: boolean): string {
  return lit ? p.slateHi : p.slate;
}

// ── District 4 · The Reliquary ────────────────────────────────────────────

function drawReliquary(buf: PixBuf, lit: boolean, p: Palette): void {
  const deep = hex(p.deep), ink = hex(p.ink);
  const stone = hex(p.stone), stoneHi = hex(p.stoneHi), stoneLo = hex(p.stoneLo);
  const gold = hex(p.gold), goldHi = hex(p.goldHi), goldLo = hex(p.goldLo);
  const metal = hex(p.metal), metalHi = hex(p.metalHi), metalLo = hex(p.metalLo);
  const fl = flameColors(p);

  // ── vaulted crypt wall + giant apse arch (springs on the inner columns) ──
  fill(buf, 0, 0, W, 48, hex(p.violetLo));
  fill(buf, 0, 48, W, HORIZON - 48, hex(p.mid));
  // sparse ashlar joints on the wall flanks
  for (let y = 58; y < 190; y += 16) {
    for (let x = 8 + ((y / 16) % 2) * 22; x < W; x += 44) {
      if (x > 140 && x < 500) continue;
      fill(buf, x, y, 22, 1, hex(p.midLo));
    }
  }
  // apse archivolts: semicircular pointed-vault ribs (outer stone -> inner dark apse)
  arch(buf, 320, 124, 166, 166, stone, HORIZON);
  arch(buf, 320, 124, 158, 158, stoneHi, HORIZON);
  arch(buf, 320, 124, 152, 152, stoneLo, HORIZON);
  arch(buf, 320, 124, 146, 146, stone, HORIZON);
  arch(buf, 320, 124, 140, 140, stoneLo, HORIZON);
  arch(buf, 320, 124, 136, 136, hex(p.deep), HORIZON);
  // carved chevrons along the inner archivolt
  for (let k = 0; k < 25; k++) {
    const a = -Math.PI * (0.97 - k * 0.04);
    const chx = 320 + Math.cos(a) * 143, chy = 124 + Math.sin(a) * 143;
    fill(buf, Math.round(chx) - 1, Math.round(chy) - 1, 2, 2, hex(lit ? p.goldLo : p.stoneHi));
  }
  // vault ribs fanning from the oculus inside the dark apse head
  const ribC = hex(p.violetHi);
  for (const [x1, y1] of [[232, 46], [270, 6], [370, 6], [408, 46]] as Array<[number, number]>) {
    buf.line(320, 18, x1, y1, 3, ribC);
    buf.line(320, 18, x1, y1, 1, hex(p.violet));
  }
  // oculus (light source) at the crown of the apse
  donut(buf, 320, 18, 19, 13, hex(p.stone));
  donutArc(buf, 320, 18, 19, 17.5, -3.0, 0.2, hex(p.stoneHi));
  donutArc(buf, 320, 18, 19, 17.5, 0.4, 2.8, hex(p.stoneLo));
  buf.disc(320, 18, 13, hex(p.accent2Lo));
  buf.disc(320, 18, 10, hex(p.accent2));
  if (lit) {
    buf.disc(320, 18, 7, hex(p.accent2Hi));
    fill(buf, 318, 9, 4, 18, hex(p.goldHi));
    fill(buf, 311, 16, 18, 4, hex(p.goldHi));
    px(buf, 319, 17, hex(p.paper));
  } else {
    fill(buf, 319, 10, 2, 16, hex(p.stoneLo));
    fill(buf, 312, 17, 16, 2, hex(p.stoneLo));
  }
  // apse interior glow behind the monstrance (lit) / flat violet gloom (drained)
  if (lit) {
    buf.disc(320, 138, 72, hex(p.glowDim));
    buf.disc(320, 138, 57, hex(p.glow));
    buf.disc(320, 138, 43, hex(p.warm));
  } else {
    buf.disc(320, 138, 64, hex(p.violet));
    buf.disc(320, 138, 46, hex(p.far));
  }
  // apse rear colonnettes (silhouette in the apse gloom)
  for (const ax of [232, 260, 380, 408]) {
    fill(buf, ax, 86 + Math.abs(320 - ax) * 0.22, 5, 228 - Math.round(86 + Math.abs(320 - ax) * 0.22), hex(p.violetLo));
    fill(buf, ax + 3, 86 + Math.abs(320 - ax) * 0.22, 1, 140, hex(p.violetHi));
  }

  // ── oculus shaft of light (flat trapezoid bands) ──
  {
    const outer = hex(p.accent2Lo), mid = hex(p.accent2), core = hex(p.accent2Hi);
    buf.poly([[305, 37], [335, 37], [388, 222], [252, 222]], outer);
    buf.poly([[312, 37], [328, 37], [364, 222], [276, 222]], mid);
    if (lit) {
      buf.poly([[316, 37], [324, 37], [344, 218], [296, 218]], hex(p.accent2Hi));
      // dust motes in the shaft
      for (const [dx, dy] of [[306, 78], [334, 104], [312, 132], [332, 162], [298, 184]] as Array<[number, number]>) {
        fill(buf, dx, dy, 2, 2, hex(p.flameHi));
      }
    }
  }

  // ── side aisle niches with bone relics + candles ──
  for (const side of [0, 1]) {
    const nx = side === 0 ? 112 : 498;
    arch(buf, nx + 13, 190, 17, 22, hex(p.midHi), 196);
    arch(buf, nx + 13, 190, 14, 18, hex(p.deep), 196);
    drawSkull(buf, nx + 9, 172, p, lit);
    drawSkull(buf, nx - 1, 178, p, lit);
    drawSkull(buf, nx + 20, 178, p, lit);
    const tone: CandleTone = { body: hex(p.bone), hi: hex(p.boneHi), lo: hex(p.boneLo) };
    candle(buf, nx + 3, 192, 7, 2, tone, lit, fl);
    candle(buf, nx + 26, 192, 9, 2, tone, lit, fl);
    // carved ledge
    fill(buf, nx - 4, 192, 34, 3, hex(p.stone));
    fill(buf, nx - 4, 192, 34, 1, stoneHi);
    fill(buf, nx - 2, 196, 30, 2, hex(p.midLo));
  }

  // ── hanging chain candelabra (ring lights) ──
  for (const side of [0, 1]) {
    const cx = side === 0 ? 196 : 444;
    // chain from the vault
    chain(buf, cx - 1, 0, 88, metal, metalHi);
    // cross bar
    fill(buf, cx - 26, 90, 52, 4, metal);
    fill(buf, cx - 26, 90, 52, 1, metalHi);
    fill(buf, cx - 26, 93, 52, 1, metalLo);
    fill(buf, cx - 16, 86, 4, 4, metal); fill(buf, cx + 12, 86, 4, 4, metal);
    // hanging ring + drop pendant
    donut(buf, cx, 100, 12, 9, metal);
    donutArc(buf, cx, 100, 12, 11, -2.8, 0.0, metalHi);
    chain(buf, cx - 1, 112, 126, metal, metalHi);
    // pendant diamond
    buf.poly([[cx - 4, 128], [cx, 123], [cx + 4, 128], [cx, 135]], hex(lit ? p.gold : p.goldLo));
    fill(buf, cx - 1, 126, 2, 4, hex(lit ? p.goldHi : p.gold));
    // candles standing on the bar
    const tone: CandleTone = { body: hex(p.bone), hi: hex(p.boneHi), lo: hex(p.boneLo) };
    for (const [ox, h] of [[-20, 8], [-8, 11], [6, 12], [18, 8]] as Array<[number, number]>) {
      candle(buf, cx + ox - 1, 90, h, 3, tone, lit, fl, h >= 11);
    }
  }

  // ── sign plaque "RELIQUARY" ──
  {
    const bx = 226, by = 40, bw = 188, bh = 24;
    // chains from the vault
    chain(buf, bx + 20, 0, by, metal, metalHi);
    chain(buf, bx + bw - 22, 0, by, metal, metalHi);
    // frame
    fill(buf, bx, by, bw, bh, goldLo);
    fill(buf, bx, by, bw, 2, gold); fill(buf, bx, by, 2, bh, gold);
    fill(buf, bx, by, bw, 1, goldHi); fill(buf, bx, by, 1, bh, goldHi);
    fill(buf, bx, by + bh - 2, bw, 2, goldLo); fill(buf, bx + bw - 2, by, 2, bh, goldLo);
    fill(buf, bx + 4, by + 4, bw - 8, bh - 8, lit ? hex(p.warm) : deep);
    if (lit) {
      fill(buf, bx + 4, by + 4, bw - 8, 2, hex(p.gold));
      fill(buf, bx + 4, by + bh - 6, bw - 8, 2, hex(p.goldLo));
    }
    // ruby studs at both ends
    for (const sx of [bx + 7, bx + bw - 11]) {
      fill(buf, sx + 1, by + 7, 2, 10, hex(p.accent));
      fill(buf, sx, by + 9, 4, 6, hex(p.accent));
      fill(buf, sx + 1, by + 8, 1, 3, hex(p.accentHi));
    }
    const tw = textWidth('RELIQUARY', 2);
    const tx = 320 - Math.floor(tw / 2);
    text(buf, 'RELIQUARY', tx + 1, by + 6, 2, hex(p.ink));
    text(buf, 'RELIQUARY', tx, by + 5, 2, hex(lit ? p.paper : p.paperDim));
  }

  // ── colonnade (inner apse columns + outer nave columns) ──
  const column = (cx: number, wD: number, topY: number, outer: boolean): void => {
    const body = outer ? p.stone : p.midHi;
    const hi = outer ? p.stoneHi : p.stone;
    const lo = outer ? p.stoneLo : p.midLo;
    // capital
    slab(buf, cx - wD - 5, topY, (wD + 5) * 2, 6, body, hi, lo);
    slab(buf, cx - wD - 2, topY + 6, (wD + 2) * 2, 6, body, hi, lo);
    fill(buf, cx - wD - 5, topY + 10, (wD + 5) * 2, 2, hex(p.goldLo));
    if (lit) fill(buf, cx - wD - 5, topY + 10, (wD + 5) * 2, 1, hex(p.gold));
    // fluted shaft
    slab(buf, cx - wD, topY + 12, wD * 2 + 1, 220 - topY - 12, body, hi, lo);
    fill(buf, cx - Math.floor(wD / 2), topY + 14, 1, 220 - topY - 16, hex(lo));
    fill(buf, cx + Math.floor(wD / 2), topY + 14, 1, 220 - topY - 16, hex(lo));
    fill(buf, cx - 1, topY + 14, 1, 220 - topY - 16, hex(hi));
    // base
    slab(buf, cx - wD - 3, 218, (wD + 3) * 2, 4, body, hi, lo);
    slab(buf, cx - wD - 6, 222, (wD + 6) * 2, 6, body, hi, lo);
  };
  column(162, 8, 108, false);
  column(478, 8, 108, false);
  column(80, 12, 88, true);
  column(560, 12, 88, true);

  // ── tomb chests / sarcophagi along the sides ──
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : 500;
    const tw = 140;
    // lid
    slab(buf, x0, 196, tw, 8, p.stone, p.stoneHi, p.stoneLo);
    fill(buf, x0, 196, tw, 2, hex(p.stoneHi));
    // recumbent effigy silhouette on the lid
    const ex = side === 0 ? 30 : x0 + 26;
    buf.ellipse(ex + 12, 195, 24, 3.4, hex(p.stoneHi));
    buf.disc(ex + 34, 193, 3.2, hex(p.stoneHi));
    fill(buf, ex + 8, 191, 20, 3, hex(p.stoneHi));
    fill(buf, ex + 14, 189, 8, 2, hex(p.stoneLo));
    fill(buf, ex + 26, 194, 14, 1, hex(p.stoneLo));
    // candle stubs at both ends of the lid
    const tone: CandleTone = { body: hex(p.bone), hi: hex(p.boneHi), lo: hex(p.boneLo) };
    candle(buf, x0 + 8, 196, 8, 3, tone, lit, fl);
    candle(buf, x0 + tw - 12, 196, 6, 3, tone, lit, fl);
    // chest front
    slab(buf, x0, 204, tw, 24, p.stone, p.stone, p.stoneLo);
    fill(buf, x0, 204, tw, 2, hex(p.stoneLo));
    // blind arcade carved on the front (3 arches)
    for (let i = 0; i < 3; i++) {
      const ax = x0 + 26 + i * 42;
      arch(buf, ax, 222, 13, 12, hex(p.midLo), 228);
      fill(buf, ax - 1, 216, 2, 10, hex(p.stoneLo));
      fill(buf, ax - 11, 212, 22, 1, hex(p.stoneHi));
    }
    // corner rosette
    buf.disc(x0 + tw - 10, 214, 4.5, hex(p.midLo));
    buf.disc(x0 + tw - 10, 214, 2.2, hex(lit ? p.gold : p.goldLo));
  }

  // ── giant golden monstrance / reliquary shrine (centre stage) ──
  {
    const cx = 320, cy = 132;
    // predella steps inside the apse
    slab(buf, 282, 214, 76, 5, p.stone, p.stoneHi, p.stoneLo);
    slab(buf, 268, 219, 104, 5, p.stone, p.stoneHi, p.stoneLo);
    slab(buf, 254, 224, 132, 4, p.midHi, p.stone, p.midLo);

    // sunburst rays: 16 alternating long/short hard-ray beams
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8 - Math.PI / 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const long = k % 2 === 0;
      const r0 = long ? 38 : 34, r1 = long ? 60 : 48, rMid = long ? 51 : 43;
      buf.line(cx + ca * r0, cy + sa * r0, cx + ca * rMid, cy + sa * rMid, long ? 5.2 : 4.2, gold);
      buf.line(cx + ca * rMid, cy + sa * rMid, cx + ca * r1, cy + sa * r1, 2.0, gold);
      // bright tip + lit side streak
      px(buf, Math.round(cx + ca * (r1 + 1)), Math.round(cy + sa * (r1 + 1)), lit ? goldHi : gold);
      if (lit || k % 4 === 0) px(buf, Math.round(cx + ca * (r0 + 2) - sa * 1.5), Math.round(cy + sa * (r0 + 2) + ca * 1.5), goldHi);
    }
    // outer ring
    buf.disc(cx, cy, 38, gold);
    donutArc(buf, cx, cy, 38, 35.5, Math.PI * 0.8, Math.PI * 1.9, goldHi);
    donutArc(buf, cx, cy, 38, 35.5, -0.15, 0.65, goldLo);
    donutArc(buf, cx, cy, 38, 35, Math.PI * 0.15, Math.PI * 0.75, goldLo);
    // ring studs (12)
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6;
      const sx = cx + Math.cos(a) * 33, sy = cy + Math.sin(a) * 33;
      fill(buf, Math.round(sx) - 1, Math.round(sy) - 1, 2, 2, lit ? goldHi : gold);
      px(buf, Math.round(sx) + 1, Math.round(sy) + 1, goldLo);
    }
    // luna window (dark recess, bone host, ruby jewel)
    buf.disc(cx, cy, 29, goldLo);
    buf.disc(cx, cy, 26.5, hex(p.deep));
    // gold cross rays inside the upper luna
    fill(buf, cx - 1, cy - 25, 2, 9, gold);
    fill(buf, cx - 4, cy - 21, 8, 2, gold);
    // host disc
    buf.disc(cx, cy + 2, 14, goldHi);
    buf.disc(cx, cy + 2, 12, hex(lit ? p.boneHi : p.bone));
    donutArc(buf, cx, cy + 2, 12, 10, Math.PI * 0.85, Math.PI * 1.65, hex(lit ? p.paper : p.boneLo));
    // ruby jewel
    buf.disc(cx, cy + 2, 5.6, hex(p.accent));
    buf.disc(cx - 1.5, cy + 0.5, 2.4, hex(p.accentHi));
    px(buf, cx - 2, cy, hex(p.paper));
    px(buf, cx + 2, cy + 4, hex(p.accentLo));
    // inner rim shadow under the luna
    donutArc(buf, cx, cy, 26.5, 24.5, 0.3, 1.6, goldLo);

    // finial: golden orb + cross rising above the ring and clear of the plaque
    slab(buf, cx - 4, 91, 9, 5, p.gold, p.goldHi, p.goldLo);
    buf.disc(cx, 87, 6.2, gold);
    buf.disc(cx - 2, 85, 2.2, goldHi);
    donutArc(buf, cx, 87, 6.2, 4.6, 0.2, 1.3, goldLo);
    fill(buf, cx - 1, 66, 3, 22, gold); // cross shaft 66..87
    fill(buf, cx - 1, 66, 1, 22, goldHi);
    fill(buf, cx + 1, 66, 1, 22, goldLo);
    fill(buf, cx - 11, 71, 23, 3, gold); // crossbar 71..73
    fill(buf, cx - 11, 71, 23, 1, goldHi);
    fill(buf, cx - 11, 73, 23, 1, goldLo);
    fill(buf, cx - 1, 70, 3, 4, hex(lit ? p.goldHi : p.gold));
    px(buf, cx, 72, hex(lit ? p.accentHi : p.accent));
    // side scrolls flanking the shaft
    for (const s of [-1, 1]) {
      fill(buf, cx + s * 8 - 1, 78, 3, 3, gold);
      fill(buf, cx + s * 11 - 1, 81, 3, 2, goldLo);
      px(buf, cx + s * 13, 80, gold);
      px(buf, cx + s * 8, 78, goldHi);
    }

    // base: stem, knop, flared foot
    slab(buf, cx - 6, 168, 13, 14, p.gold, p.goldHi, p.goldLo);
    fill(buf, cx - 9, 172, 4, 3, gold); fill(buf, cx + 6, 172, 4, 3, gold);
    buf.disc(cx + 0.5, 187, 13, gold);
    donutArc(buf, cx, cy + 55, 13, 10.5, Math.PI * 0.8, Math.PI * 1.75, goldHi);
    buf.disc(cx - 3, 184, 3.4, goldHi);
    donutArc(buf, cx, cy + 55, 13, 10.5, 0.1, 0.9, goldLo);
    slab(buf, cx - 8, 198, 17, 6, p.gold, p.goldHi, p.goldLo);
    // flared foot tiers
    const tier = (halfW: number, y: number, h: number): void => {
      slab(buf, cx - halfW, y, halfW * 2 + 1, h, p.gold, p.goldHi, p.goldLo);
      fill(buf, cx - halfW + 2, y, 3, h, goldHi);
      fill(buf, cx + halfW - 4, y + 1, 4, h - 1, goldLo);
      for (let sx = cx - halfW + 6; sx <= cx + halfW - 8; sx += 10) {
        fill(buf, sx, y + 1, 2, 2, hex(lit ? p.accent : p.accentLo));
      }
    };
    tier(26, 204, 6);
    tier(34, 210, 5);
    // world orb under the luna (small dark globe with gold band)
    buf.disc(cx, 172, 6.5, hex(p.deep));
    fill(buf, cx - 5, 171, 11, 2, gold);
    px(buf, cx - 3, 169, goldHi);
  }

  // ── hanging chains in the side aisles ──
  chain(buf, 30, 60, 132, metal, metalHi);
  fill(buf, 26, 130, 10, 3, metal); fill(buf, 26, 130, 10, 1, metalHi);
  fill(buf, 29, 133, 4, 7, metal); fill(buf, 28, 138, 6, 2, metalLo);
  chain(buf, 600, 60, 118, metal, metalHi);
  fill(buf, 596, 116, 10, 3, metal); fill(buf, 596, 116, 10, 1, metalHi);
  fill(buf, 599, 119, 4, 8, metal); fill(buf, 598, 125, 6, 2, metalLo);

  // ── crypt marble floor ──
  marbleFloor(buf, p);

  // ── lit floor: candle reflections, oculus spill, apse glow ──
  if (lit) {
    // apse threshold spill fanning onto the marble (kept above the quiet band)
    fill(buf, 238, HORIZON + 3, 164, 6, hex(p.glowDim));
    fill(buf, 268, HORIZON + 3, 104, 4, hex(p.glow));
    fill(buf, 300, HORIZON + 3, 40, 2, hex(p.warm));
    reflect(buf, 282, HORIZON + 12, 74, hex(p.glow), hex(p.warm));
    reflect(buf, 300, HORIZON + 20, 36, hex(p.glowDim));
    // candelabra pools near the edges, clear of centre action band
    reflect(buf, 150, 300, 78, hex(p.glow), hex(p.glowDim));
    reflect(buf, 452, 304, 68, hex(p.glow), hex(p.glowDim));
    reflect(buf, 30, 250, 26, hex(p.glowDim), hex(p.goldLo));
    reflect(buf, 592, 254, 24, hex(p.glowDim), hex(p.goldLo));
    // gem-red glints on the marble
    reflect(buf, 96, 318, 30, hex(p.accent), hex(p.accentLo));
    reflect(buf, 540, 322, 26, hex(p.accent), hex(p.accentLo));
    // faint gold sheen strips on outer slabs
    fill(buf, 8, 274, 60, 2, hex(p.glowDim));
    fill(buf, 578, 280, 52, 2, hex(p.glowDim));
  }

  // ── foreground framing (corners only) ──
  const nlo = hex(p.nearLo);
  // bottom-left: tall iron votive stand with three candles
  fill(buf, 14, 346, 42, 14, ink); fill(buf, 14, 346, 42, 1, nlo);
  fill(buf, 28, 330, 5, 20, ink); fill(buf, 24, 328, 13, 4, ink); fill(buf, 24, 328, 13, 1, nlo);
  fill(buf, 30, 326, 2, 24, nlo);
  buf.disc(31, 350, 16, ink);
  {
    const fgTone: CandleTone = { body: hex(p.boneLo), hi: hex(p.bone), lo: hex(p.woodLo) };
    candle(buf, 16, 344, 9, 3, fgTone, lit, fl);
    candle(buf, 25, 344, 6, 3, fgTone, lit, fl);
    candle(buf, 40, 344, 11, 3, fgTone, lit, fl);
  }
  // bottom-right: tomb corner + urn silhouette with skull
  fill(buf, 570, 340, 70, 20, ink); fill(buf, 570, 340, 56, 1, nlo);
  fill(buf, 596, 332, 44, 8, ink); fill(buf, 596, 332, 38, 1, nlo);
  buf.ellipse(612, 326, 13, 9, ink);
  fill(buf, 606, 312, 12, 8, ink); fill(buf, 604, 308, 16, 4, ink); fill(buf, 604, 308, 16, 1, nlo);
  fill(buf, 612, 320, 1, 14, nlo);
  drawSkull(buf, 604, 330, { ...p, bone: p.ink, boneHi: p.nearLo, boneLo: p.ink, deep: p.ink } as Palette, false);
}

// ── render + export ───────────────────────────────────────────────────────

export function renderBackdrop(district: District, lit: boolean): PixBuf {
  const p = lit ? PALS[district].lit : PALS[district].drained;
  const buf = new PixBuf(W, H);
  if (district === 1) drawMarket(buf, lit, p);
  else if (district === 2) drawArcade(buf, lit, p);
  else if (district === 3) drawMarquee(buf, lit, p);
  else drawReliquary(buf, lit, p);
  return buf;
}

export function bgKey(district: District, lit: boolean): string {
  return `bg_px_${district}_${lit ? 'lit' : 'drained'}`;
}

export function ensureBackground(scene: Phaser.Scene, district: District): void {
  for (const lit of [false, true]) {
    const key = bgKey(district, lit);
    if (cache.has(key) && scene.textures.exists(key)) continue;
    const canvas = renderBackdrop(district, lit).toCanvas(PX);
    registerCanvasTexture(scene, key, canvas);
    cache.add(key);
  }
}

export function resetBackgroundCache(): void {
  cache.clear();
  dataUrlCache = {};
}

export function backgroundDataUrl(district: District, lit: boolean): string {
  const key = `${district}:${lit}`;
  if (!dataUrlCache[key]) dataUrlCache[key] = renderBackdrop(district, lit).toCanvas(PX).toDataURL('image/png');
  return dataUrlCache[key]!;
}
