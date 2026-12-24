/**
 * Pixel-art arenas for NEON INK.
 * Each district lives on the 640×360 logical grid (2× to 1280×720) with a tight palette:
 * 3 sky bands, one far skyline, 2–3 near masses, one landmark, a flat floor and lit accents.
 * A drained and a lit variant are baked per district; clearing a room restores the colour.
 */
import type Phaser from 'phaser';
import { PX, PixBuf, hex, registerCanvasTexture, type RGB } from './pixelCore';

export type District = 1 | 2 | 3;

const W = 640;
const H = 360;
const HORIZON = 228;

interface Palette {
  sky: [string, string, string];
  far: string;
  mid: string;
  near: string;
  dark: string;
  floor: string;
  floorDark: string;
  line: string;
  accentA: string;
  accentB: string;
  accentC: string;
  paper: string;
}

const PALS: Record<District, { drained: Palette; lit: Palette }> = {
  1: {
    drained: {
      sky: ['#0a0e20', '#10172e', '#1a2138'], far: '#131b31', mid: '#1a243e', near: '#141c31', dark: '#0b1122',
      floor: '#162039', floorDark: '#0e1629', line: '#243150', accentA: '#566078', accentB: '#4c5e72', accentC: '#5e546c', paper: '#7d879d',
    },
    lit: {
      sky: ['#0a0e24', '#151d40', '#2a284c'], far: '#182447', mid: '#223057', near: '#19243f', dark: '#0d142a',
      floor: '#1a2947', floorDark: '#101a31', line: '#33466d', accentA: '#f0b784', accentB: '#79d8f0', accentC: '#ea8fae', paper: '#f4e9d6',
    },
  },
  2: {
    drained: {
      sky: ['#070a18', '#0d1228', '#161a36'], far: '#10152e', mid: '#181e3c', near: '#11172d', dark: '#090d1d',
      floor: '#131b33', floorDark: '#0b1124', line: '#252f52', accentA: '#56627c', accentB: '#5c526e', accentC: '#4a6076', paper: '#7a849d',
    },
    lit: {
      sky: ['#070a1c', '#10152f', '#1c1c42'], far: '#151a3a', mid: '#1d2449', near: '#141a34', dark: '#0a0e22',
      floor: '#161f3c', floorDark: '#0c1228', line: '#31406e', accentA: '#79d8f0', accentB: '#ea8fae', accentC: '#b3bfe6', paper: '#f4e9d6',
    },
  },
  3: {
    drained: {
      sky: ['#090c1e', '#12162e', '#1c1c3a'], far: '#131932', mid: '#1b2240', near: '#13182e', dark: '#090d1d',
      floor: '#161d38', floorDark: '#0d1226', line: '#283355', accentA: '#65708c', accentB: '#68607f', accentC: '#56657f', paper: '#8a94aa',
    },
    lit: {
      sky: ['#090d22', '#131a3c', '#26234f'], far: '#182144', mid: '#232b56', near: '#171e3a', dark: '#0b1024',
      floor: '#1a2345', floorDark: '#10162d', line: '#384774', accentA: '#f2d79a', accentB: '#ea8fae', accentC: '#b3bfe6', paper: '#f4ead6',
    },
  },
};

// 5×7 pixel glyphs for landmark signs (only the letters the districts need).
const GLYPHS: Record<string, string[]> = {
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  I: ['111', '010', '010', '010', '010', '010', '111'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
};

const cache = new Set<string>();
let dataUrlCache: Record<string, string> = {};

function px(buf: PixBuf, x: number, y: number, c: RGB | null): void {
  buf.set(x, y, c);
}

function fill(buf: PixBuf, x: number, y: number, w: number, h: number, c: RGB | null): void {
  buf.rect(x, y, w, h, c);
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

function sky(buf: PixBuf, p: Palette, stars = 18): void {
  const [a, b, c] = p.sky.map((s) => hex(s)) as [RGB, RGB, RGB];
  fill(buf, 0, 0, W, 74, a);
  fill(buf, 0, 74, W, 82, b);
  fill(buf, 0, 156, W, HORIZON - 156, c);
  for (let i = 0; i < stars; i++) {
    const sx = (i * 97 + 31) % W;
    const sy = (i * 43 + 11) % 120;
    px(buf, sx, sy, hex(p.paper));
    if (i % 4 === 0) px(buf, sx + 1, sy, hex(p.paper));
  }
}

function floor(buf: PixBuf, p: Palette, pattern: 'lines' | 'tile' | 'planks'): void {
  const f = hex(p.floor); const fd = hex(p.floorDark); const ln = hex(p.line);
  fill(buf, 0, HORIZON, W, H - HORIZON, f);
  fill(buf, 0, HORIZON, W, 4, ln);
  fill(buf, 0, HORIZON + 4, W, 10, fd);
  fill(buf, 0, H - 22, W, 22, fd);
  if (pattern === 'lines') {
    fill(buf, 0, 274, W, 2, ln);
    for (let x = 22; x < W; x += 64) fill(buf, x, HORIZON + 14, 2, H - HORIZON - 36, ln);
  } else if (pattern === 'tile') {
    for (let y = HORIZON + 14; y < H - 22; y += 20) fill(buf, 0, y, W, 1, ln);
    for (let row = 0; row * 20 + HORIZON + 14 < H - 22; row++) {
      for (let x = (row % 2) * 22; x < W; x += 44) fill(buf, x, HORIZON + 14 + row * 20, 1, 20, ln);
    }
  } else {
    for (let y = HORIZON + 28; y < H - 22; y += 22) fill(buf, 0, y, W, 2, ln);
    for (let x = 48; x < W; x += 96) fill(buf, x, HORIZON + 14, 2, H - HORIZON - 36, ln);
  }
}

function windows(buf: PixBuf, x: number, y: number, cols: number, rows: number, stepX: number, stepY: number, lit: boolean, p: Palette, every = 2): void {
  let i = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const on = lit ? (i % every !== 1) : false;
      fill(buf, x + c * stepX, y + r * stepY, 6, 8, on ? hex(p.accentA) : hex(p.dark));
      if (on) fill(buf, x + c * stepX, y + r * stepY, 6, 2, hex(p.paper));
      i++;
    }
  }
}

function block(buf: PixBuf, x: number, y: number, w: number, h: number, color: string): void {
  fill(buf, x, y, w, h, hex(color));
}

// ── District 1 · Lantern Market ────────────────────────────────────────────

function drawDistrict1(buf: PixBuf, lit: boolean, p: Palette): void {
  sky(buf, p, 16);
  // far skyline
  block(buf, 0, 172, 70, 56, p.far); block(buf, 70, 188, 50, 40, p.far); block(buf, 500, 174, 70, 54, p.far);
  block(buf, 570, 158, 70, 70, p.far); block(buf, 450, 192, 54, 36, p.far);
  // left market block
  block(buf, 0, 118, 148, HORIZON - 118, p.near);
  block(buf, 0, 110, 156, 8, p.mid);
  block(buf, 140, 126, 8, HORIZON - 126, p.dark);
  windows(buf, 18, 138, 4, 5, 24, 16, lit, p, 3);
  fill(buf, 22, 204, 34, 24, hex(p.dark));
  // right block
  block(buf, 486, 138, 154, HORIZON - 138, p.near);
  block(buf, 478, 130, 162, 8, p.mid);
  windows(buf, 504, 150, 4, 4, 26, 16, lit, p, 2);
  // centre landmark: lantern gate with tiled roof
  block(buf, 198, 86, 244, HORIZON - 86, p.mid);
  block(buf, 208, 78, 224, 8, p.near);
  // pagoda eaves
  fill(buf, 186, 72, 268, 6, hex(p.mid));
  fill(buf, 176, 66, 288, 6, hex(p.near));
  fill(buf, 202, 60, 236, 6, hex(p.mid));
  fill(buf, 186, 60, 10, 6, hex(lit ? p.accentC : p.near));
  fill(buf, 444, 60, 10, 6, hex(lit ? p.accentC : p.near));
  // roof ridge highlights
  fill(buf, 230, 56, 180, 4, hex(p.mid));
  // sign board + pixel LANTERN lettering
  const ink = hex(p.dark);
  fill(buf, 222, 98, 196, 40, ink);
  const signCol = hex(lit ? p.paper : p.line);
  const tw = textWidth('LANTERN', 2);
  text(buf, 'LANTERN', 320 - Math.floor(tw / 2), 108, 2, signCol);
  // underline accent
  fill(buf, 264, 130, 112, 2, hex(lit ? p.accentA : p.line));
  // pillars + dark doorway
  fill(buf, 214, 138, 12, HORIZON - 138, hex(p.dark));
  fill(buf, 414, 138, 12, HORIZON - 138, hex(p.dark));
  fill(buf, 288, 158, 64, HORIZON - 158, hex(p.dark));
  fill(buf, 296, 166, 48, HORIZON - 166, hex(p.near));
  // lantern string across the gate
  fill(buf, 240, 146, 160, 2, hex(p.line));
  const lanternCols: RGB[] = [hex(p.accentA), hex(p.accentB), hex(p.accentC), hex(p.accentB), hex(p.accentA)];
  for (let i = 0; i < 5; i++) {
    const lx = 254 + i * 32; const ly = 152 + (i % 2) * 4;
    fill(buf, lx, 146, 2, 6, hex(p.line));
    fill(buf, lx - 4, ly, 10, 12, hex(p.dark));
    fill(buf, lx - 3, ly + 1, 8, 10, lit ? lanternCols[i]! : hex(p.accentA));
    fill(buf, lx - 2, ly + 2, 2, 3, hex(lit ? p.paper : p.line));
    fill(buf, lx - 1, ly + 12, 4, 3, hex(lit ? p.accentA : p.line));
  }
  // floor
  floor(buf, p, 'lines');
  // lit reflections under the lanterns
  if (lit) {
    fill(buf, 246, 242, 12, 3, hex(p.accentA));
    fill(buf, 278, 246, 12, 3, hex(p.accentB));
    fill(buf, 310, 242, 18, 3, hex(p.accentC));
    fill(buf, 344, 246, 12, 3, hex(p.accentB));
    fill(buf, 374, 242, 12, 3, hex(p.accentA));
    // market crates on the floor edges
    fill(buf, 60, 212, 26, 16, hex(p.dark));
    fill(buf, 56, 208, 34, 5, hex(p.line));
    fill(buf, 546, 214, 30, 14, hex(p.dark));
    fill(buf, 550, 210, 22, 4, hex(p.line));
  }
}

// ── District 2 · Arcade Alley ──────────────────────────────────────────────

function drawDistrict2(buf: PixBuf, lit: boolean, p: Palette): void {
  sky(buf, p, 10);
  // distant blocks in the alley gap
  block(buf, 250, 154, 44, 74, p.far); block(buf, 300, 132, 36, 96, p.far); block(buf, 344, 166, 50, 62, p.far);
  windows(buf, 306, 142, 2, 4, 14, 14, lit, p, 2);
  // towering side walls
  block(buf, 0, 34, 132, HORIZON - 34, p.near);
  block(buf, 0, 26, 140, 9, p.mid);
  block(buf, 124, 42, 8, HORIZON - 42, p.dark);
  block(buf, 512, 24, 128, HORIZON - 24, p.near);
  block(buf, 500, 16, 140, 9, p.mid);
  block(buf, 508, 32, 8, HORIZON - 32, p.dark);
  // pipes and vents on the walls
  fill(buf, 26, 70, 8, HORIZON - 96, hex(p.dark));
  fill(buf, 26, 108, 30, 8, hex(p.dark));
  fill(buf, 584, 60, 8, HORIZON - 86, hex(p.dark));
  fill(buf, 562, 148, 30, 8, hex(p.dark));
  // neon strips on the alley walls
  const stripA = hex(lit ? p.accentA : p.line); const stripB = hex(lit ? p.accentB : p.line);
  fill(buf, 92, 62, 6, 74, stripA); fill(buf, 92, 62, 2, 74, hex(lit ? p.paper : p.line));
  fill(buf, 548, 54, 6, 86, stripB); fill(buf, 552, 54, 2, 86, hex(lit ? p.paper : p.line));
  fill(buf, 94, 150, 6, 40, stripB);
  fill(buf, 548, 160, 6, 34, stripA);
  // marquee sign: ARCADE
  fill(buf, 212, 118, 224, 36, hex(p.dark));
  fill(buf, 212, 118, 224, 2, hex(p.line));
  fill(buf, 212, 152, 224, 2, hex(p.line));
  const tw = textWidth('ARCADE', 2);
  text(buf, 'ARCADE', 324 - Math.floor(tw / 2), 127, 2, hex(lit ? p.accentB : p.line));
  // back wall under the sign
  block(buf, 132, 170, 380, HORIZON - 170, p.mid);
  fill(buf, 132, 170, 380, 4, hex(p.line));
  // two arcade cabinets facing the street (landmark silhouette + bright screens)
  const cab = (x: number, accent: string): void => {
    const a = hex(lit ? accent : p.line);
    fill(buf, x, 162, 54, 66, hex(p.dark));
    fill(buf, x + 4, 150, 46, 14, hex(p.near));
    fill(buf, x + 4, 150, 46, 3, a);
    fill(buf, x + 6, 168, 42, 28, hex(p.dark));
    fill(buf, x + 9, 171, 36, 22, lit ? a : hex(p.far));
    if (lit) {
      // pixel invader / joystick glyphs on screen
      fill(buf, x + 16, 176, 4, 4, hex(p.dark)); fill(buf, x + 18, 174, 4, 4, hex(p.dark));
      fill(buf, x + 28, 180, 8, 4, hex(p.dark)); fill(buf, x + 22, 184, 4, 4, hex(p.dark)); fill(buf, x + 36, 184, 4, 4, hex(p.dark));
    }
    fill(buf, x + 6, 200, 42, 20, hex(p.near));
    // controls
    fill(buf, x + 12, 206, 10, 4, hex(p.accentC === accent ? p.accentA : p.accentC));
    fill(buf, x + 32, 206, 4, 4, hex(p.paper));
    fill(buf, x + 38, 206, 4, 4, hex(p.paper));
    fill(buf, x + 30, 212, 14, 3, hex(p.dark));
  };
  cab(244, p.accentA);
  cab(340, p.accentB);
  // floor + tiles
  floor(buf, p, 'tile');
  // floor neon puddles (drawn as flat pixel strips)
  if (lit) {
    fill(buf, 252, 248, 18, 3, hex(p.accentA));
    fill(buf, 350, 264, 22, 3, hex(p.accentB));
    fill(buf, 98, 300, 26, 3, hex(p.accentB));
    fill(buf, 544, 286, 20, 3, hex(p.accentA));
  }
}

// ── District 3 · Rooftop Marquee ───────────────────────────────────────────

function drawDistrict3(buf: PixBuf, lit: boolean, p: Palette): void {
  sky(buf, p, 26);
  // big pixel moon
  const moon = hex(lit ? p.paper : p.line);
  buf.disc(512, 66, 26, moon);
  buf.disc(500, 58, 22, hex(p.sky[1]));
  if (lit) {
    fill(buf, 522, 62, 6, 6, hex(p.accentA));
    fill(buf, 530, 78, 4, 4, hex(p.accentB));
    px(buf, 520, 50, hex(p.accentC));
  }
  // far skyline
  const far = hex(p.far);
  const blocks: Array<[number, number, number, number]> = [
    [0, 158, 60, 70], [64, 138, 44, 90], [112, 170, 58, 58], [440, 160, 50, 68], [492, 178, 52, 50], [548, 146, 56, 82], [606, 166, 34, 62],
  ];
  for (const [x, y, w, h] of blocks) fill(buf, x, y, w, h, far);
  // sparse lit windows
  for (let i = 0; i < 16; i++) {
    const wx = (i * 53 + 17) % 600; const wy = 176 + ((i * 29) % 44);
    if (lit && i % 3 !== 0) fill(buf, wx, wy, 4, 5, hex(p.accentA));
    else if (!lit) fill(buf, wx, wy, 4, 5, hex(p.mid));
  }
  // rooftop back parapet / railing
  fill(buf, 0, 214, W, 14, hex(p.near));
  fill(buf, 0, 210, W, 4, hex(p.mid));
  for (let x = 10; x < W; x += 28) {
    fill(buf, x, 198, 4, 30, hex(p.near));
    fill(buf, x, 196, 8, 4, hex(p.mid));
  }
  fill(buf, 0, 194, W, 4, hex(p.line));
  // main marquee landmark
  const frameD = hex(p.dark); const frameM = hex(p.near); const gold = hex(lit ? p.accentA : p.line);
  // support legs
  fill(buf, 228, 168, 10, HORIZON - 168 + 24, frameD);
  fill(buf, 402, 168, 10, HORIZON - 168 + 24, frameD);
  // sign cabinet
  fill(buf, 158, 92, 324, 78, frameD);
  fill(buf, 166, 100, 308, 62, frameM);
  fill(buf, 158, 92, 324, 4, gold);
  fill(buf, 158, 166, 324, 4, gold);
  // bulbs around the marquee frame
  const bulbsA = hex(lit ? p.accentB : p.line); const bulbsB = hex(lit ? p.paper : p.line);
  for (let x = 170; x <= 470; x += 20) {
    fill(buf, x, 94, 4, 4, (x / 20) % 2 === 0 ? bulbsA : bulbsB);
    fill(buf, x, 164, 4, 4, (x / 20) % 2 === 0 ? bulbsB : bulbsA);
  }
  for (let y = 106; y <= 154; y += 16) {
    fill(buf, 160, y, 4, 6, bulbsA);
    fill(buf, 476, y, 4, 6, bulbsB);
  }
  // crown / antenna
  fill(buf, 316, 80, 8, 12, frameD);
  fill(buf, 308, 76, 24, 6, frameM);
  fill(buf, 318, 68, 4, 8, gold);
  // hero lettering INK
  const tw = textWidth('INK', 6);
  text(buf, 'INK', 320 - Math.floor(tw / 2), 111, 6, hex(lit ? p.accentB : p.line));
  // lower strip with small stars
  for (let i = 0; i < 5; i++) {
    const sx = 268 + i * 24;
    fill(buf, sx, 152, 4, 4, hex(lit ? (i % 2 === 0 ? p.accentA : p.accentC) : p.line));
  }
  // floor
  floor(buf, p, 'planks');
  // marquee light pools on the floor
  if (lit) {
    fill(buf, 250, 254, 24, 3, hex(p.accentB));
    fill(buf, 300, 252, 36, 3, hex(p.accentA));
    fill(buf, 360, 256, 20, 3, hex(p.accentC));
    fill(buf, 286, 286, 16, 2, hex(p.accentB));
  }
  // vents / AC boxes at the sides
  fill(buf, 40, 204, 54, 28, hex(p.near));
  fill(buf, 46, 210, 42, 4, hex(p.line));
  fill(buf, 46, 218, 42, 4, hex(p.line));
  fill(buf, 540, 206, 58, 26, hex(p.near));
  fill(buf, 546, 212, 46, 4, hex(p.line));
  fill(buf, 546, 220, 46, 4, hex(p.line));
}

function renderBackdrop(district: District, lit: boolean): PixBuf {
  const p = lit ? PALS[district].lit : PALS[district].drained;
  const buf = new PixBuf(W, H);
  if (district === 1) drawDistrict1(buf, lit, p);
  else if (district === 2) drawDistrict2(buf, lit, p);
  else drawDistrict3(buf, lit, p);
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
