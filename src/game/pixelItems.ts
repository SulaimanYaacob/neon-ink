/**
 * Utility item definitions + hand-drawn 16×16 pixel icons.
 * Icon rules (research-backed): silhouette first, one distinct outer shape per family,
 * one exaggerated feature, consistent 1 px ink outline, flat value contrast beyond hue.
 */
import type Phaser from 'phaser';
import { PX, PixBuf, hex, registerCanvasTexture, type RGB } from './pixelCore';

export type ItemKind = 'ink_soda' | 'paint_carton' | 'chroma_bomb' | 'guard_badge';

export interface ItemDef {
  id: ItemKind;
  name: string;
  short: string;
  description: string;
  color: string;
  /** Interaction reach: the pickup prompt appears inside this radius and Attack collects it. */
  pickupRadius: number;
}

export const ITEM_DEFS: Record<ItemKind, ItemDef> = {
  ink_soda: {
    id: 'ink_soda', name: 'Ink Soda', short: 'SODA',
    description: '+35 MP. Crack it open.', color: '#58d7ee', pickupRadius: 46,
  },
  paint_carton: {
    id: 'paint_carton', name: 'Paint Carton', short: 'CARTON',
    description: '+30 HP. A fresh carton of color.', color: '#e58fa8', pickupRadius: 46,
  },
  chroma_bomb: {
    id: 'chroma_bomb', name: 'Chroma Bomb', short: 'BOMB',
    description: 'Stored in your item slot. Your next Attack throws it: 20 damage + knockdown.',
    color: '#f2d79a', pickupRadius: 48,
  },
  guard_badge: {
    id: 'guard_badge', name: 'Guard Badge', short: 'BADGE',
    description: 'Absorbs the next hit and grants 0.5s of invulnerability.', color: '#a8dcc4', pickupRadius: 46,
  },
};

export const ITEM_KINDS: ItemKind[] = ['ink_soda', 'paint_carton', 'chroma_bomb', 'guard_badge'];

const C = {
  ink: hex('#080c17'), ink2: hex('#1a2238'), ink3: hex('#2b3554'), paper: hex('#f1ece2'), paperDim: hex('#b9b4ad'),
  cyan: hex('#58d7ee'), cyanHi: hex('#9ce6ff'), cyanDark: hex('#2b8ca3'),
  rose: hex('#e58fa8'), roseHi: hex('#f6b8cb'), roseDark: hex('#9d536c'),
  gold: hex('#f2d79a'), goldHi: hex('#fff0c2'), goldDark: hex('#b08b4c'),
  mint: hex('#63c5a6'), mintHi: hex('#a8dcc4'), mintDark: hex('#357c68'),
};

function heart(buf: PixBuf, x: number, y: number, c: RGB, hi?: RGB): void {
  // 5×5 pixel heart
  const rows5 = ['01110', '11111', '11111', '01110', '00100'];
  rows5.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) if (row[rx] === '1') buf.set(x + rx, y + ry, ry === 1 && rx === 1 && hi ? hi : c);
  });
}

function drop(buf: PixBuf, x: number, y: number, c: RGB, hi: RGB): void {
  buf.set(x + 1, y, c);
  buf.set(x, y + 1, c); buf.set(x + 1, y + 1, hi); buf.set(x + 2, y + 1, c);
  buf.set(x, y + 2, c); buf.set(x + 1, y + 2, c); buf.set(x + 2, y + 2, c);
  buf.set(x + 1, y + 3, c);
}

function star(buf: PixBuf, cx: number, cy: number, c: RGB, hi: RGB): void {
  buf.rect(cx - 1, cy - 1, 3, 3, c);
  buf.set(cx, cy - 2, c); buf.set(cx, cy + 2, c); buf.set(cx - 2, cy, c); buf.set(cx + 2, cy, c);
  buf.set(cx, cy, hi);
}

/** Renders a single utility item at 16×16 logical pixels. */
export function drawItemIcon(kind: ItemKind): PixBuf {
  const b = new PixBuf(16, 16);
  if (kind === 'ink_soda') {
    // tapered can with a paper label band and a single cyan droplet
    b.rect(5, 2, 6, 1, C.paper);
    b.rect(4, 3, 8, 1, C.cyanHi);
    b.rect(4, 4, 8, 10, C.cyan);
    b.rect(9, 4, 2, 10, C.cyanDark);
    b.rect(5, 4, 1, 10, C.cyanHi);
    b.rect(4, 6, 8, 4, C.paper);
    b.rect(4, 6, 8, 1, C.paperDim);
    drop(b, 6, 6, C.cyan, C.cyanHi);
    b.rect(10, 6, 1, 4, C.rose); // tiny straw/stripe accent so the label reads as a soda brand
    b.rect(4, 12, 8, 2, C.cyanDark);
    b.rect(5, 14, 6, 1, C.paperDim);
    b.set(5, 2, C.ink2);
    b.outline(C.ink);
    return b;
  }
  if (kind === 'paint_carton') {
    // gable-top carton: rose body, paper roof, heart stamp
    b.poly([[2, 6], [8, 1], [13, 6]], C.paper);
    b.rect(3, 6, 10, 9, C.rose);
    b.rect(10, 6, 3, 9, C.roseDark);
    b.rect(3, 6, 1, 9, C.roseHi);
    // gable fold ridge
    b.rect(7, 1, 2, 5, C.paperDim);
    b.rect(8, 1, 1, 5, C.paper);
    // roof edge + heart label
    b.rect(3, 6, 10, 1, C.paperDim);
    heart(b, 5, 8, C.paper, C.paper);
    b.set(8, 9, C.rose); // cut-out notch so the heart reads even in grayscale
    b.rect(3, 14, 10, 1, C.roseDark);
    b.outline(C.ink);
    return b;
  }
  if (kind === 'chroma_bomb') {
    // round dark bomb, gold cap, curved fuse and spark
    b.disc(7.5, 9.6, 5.2, C.ink2);
    b.disc(5.6, 7.7, 1.6, C.rose);
    b.set(5, 7, C.roseHi);
    b.disc(9.7, 11.4, 1.2, C.ink3);
    b.rect(6, 3, 4, 2, C.gold);
    b.rect(7, 2, 2, 1, C.goldHi);
    b.rect(10, 2, 1, 2, C.goldDark);
    b.rect(11, 1, 1, 2, C.paperDim);
    star(b, 13, 1, C.gold, C.paper);
    b.set(12, 0, C.cyan);
    b.outline(C.ink);
    return b;
  }
  // guard_badge: mint shield with gold star
  b.poly([[3, 2], [12, 2], [12, 8], [7.5, 14], [3, 8]], C.mint);
  b.poly([[4, 3], [7.5, 3], [7.5, 12.4], [4, 7.8]], C.mintHi);
  b.poly([[10, 3], [11.4, 3], [11.4, 7.8], [10, 9.4]], C.mintDark);
  b.rect(3, 2, 9, 1, C.paper);
  b.rect(4, 11, 2, 1, C.mintDark);
  b.set(10, 10, C.mintDark);
  star(b, 7, 7, C.gold, C.goldHi);
  b.outline(C.ink);
  return b;
}

/** World pickup texture: 16 logical px = 32×32 screen px. */
export function itemTextureKey(kind: ItemKind): string {
  return `item_${kind}`;
}

export function ensureItemTextures(scene: Phaser.Scene): void {
  for (const kind of ITEM_KINDS) {
    registerCanvasTexture(scene, itemTextureKey(kind), drawItemIcon(kind).toCanvas(PX));
  }
}

const dataUrlCache = new Map<ItemKind, string>();

/** DOM icon (32×32 PNG data URL). Used in HUD item slot, supply rows, pause move list. */
export function itemIconDataUrl(kind: ItemKind): string {
  const hit = dataUrlCache.get(kind);
  if (hit) return hit;
  const url = drawItemIcon(kind).toCanvas(PX).toDataURL('image/png');
  dataUrlCache.set(kind, url);
  return url;
}

/** Plain-text label of the active effect for tests/UI. */
export function itemEffectLabel(kind: ItemKind): string {
  switch (kind) {
    case 'ink_soda': return '+35 MP';
    case 'paint_carton': return '+30 HP';
    case 'chroma_bomb': return 'NEXT ATTACK: THROW (20 DMG)';
    case 'guard_badge': return 'BLOCKS 1 HIT';
  }
}
