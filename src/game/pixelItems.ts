/**
 * Utility item definitions + hand-drawn 16×16 pixel icons, restyled as dark-fantasy reliquary
 * objects: alchemical ink flask, bone reliquary carton, blackened-iron soul-orb bomb and an
 * iron ward shield. Icon rules: silhouette first, one distinct outer shape per family, one bright
 * accent each, a consistent 1 px ink outline, flat colours with value contrast beyond hue.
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

// Dark-fantasy reliquary palette: blackened iron, aged bone, dried blood, tarnished teal, ember gold.
const C = {
  ink: hex('#06060b'),
  // forged iron / blue steel
  iron: hex('#12141c'), ironMid: hex('#2a2d3a'), ironHi: hex('#4d5468'), steel: hex('#8b93a8'),
  // alchemical glass + tarnished teal liquid
  glass: hex('#13232b'), glassMid: hex('#2e4a52'), glassHi: hex('#6f969c'),
  tealDark: hex('#1b4650'), teal: hex('#2f828c'), tealHi: hex('#69c8cc'), tealCore: hex('#c2f4ee'),
  // ochre wax seal
  wax: hex('#c1934c'), waxHi: hex('#e5bf76'), waxLo: hex('#7c5a2c'),
  // aged bone reliquary carton
  bone: hex('#d6c9af'), boneHi: hex('#f2ead6'), boneLo: hex('#9a8c75'), boneDark: hex('#63584a'),
  // dried blood heart
  blood: hex('#a63a40'), bloodHi: hex('#dc6a66'), bloodLo: hex('#6b2229'),
  // ember fuse
  ember: hex('#e08a34'), emberHi: hex('#ffd27a'), emberLo: hex('#8a4a22'),
  cord: hex('#5c4630'), cordHi: hex('#8a6c45'), rust: hex('#3c2723'),
  // arcane verdigris rune
  runeLo: hex('#4c948a'), rune: hex('#8fe0cc'), runeHi: hex('#dcfff4'),
};

interface IconArt {
  cmap: Record<string, RGB>;
  rows: string[];
}

// 14×14 art grids, stamped at (1, 1); PixBuf.outline() adds the 1 px ink border around them.
const ICONS: Record<ItemKind, IconArt> = {
  // ── Ink Soda: round alchemical flask, corked with ochre wax, glowing teal ink inside ──────
  ink_soda: {
    cmap: {
      W: C.waxHi, w: C.waxLo, G: C.glass, g: C.glassMid, h: C.glassHi,
      T: C.tealDark, t: C.teal, C: C.tealHi, c: C.tealCore,
    },
    rows: [
      '....WWWWWW....',
      '....WwWWwW....',
      '.....wWWw.....',
      '.....Gggw.....',
      '.....GggG.....',
      '....GhggGG....',
      '...GgtCttTG...',
      '..GgCttttTTG..',
      '..GhtCttttTG..',
      '..GgttctttTG..',
      '..GgttttctTG..',
      '...GgttTTTG...',
      '....GGTTGG....',
      '.....GGGG.....',
    ],
  },
  // ── Paint Carton: bone-white gable-top reliquary carton stamped with a blood-red heart ────
  paint_carton: {
    cmap: {
      B: C.bone, h: C.boneHi, b: C.boneLo, d: C.boneDark,
      R: C.blood, r: C.bloodHi, D: C.bloodLo,
    },
    rows: [
      '......hd......',
      '.....hBdb.....',
      '....hBBdbb....',
      '...hBBBdbbb...',
      '..hBBBBdbbbb..',
      '..dddddddddd..',
      '..hBBBBBBbbd..',
      '..hBrRBBRRbd..',
      '..hBRrRRRDbd..',
      '..hBRRrRDDbd..',
      '..hBBRrRDBbd..',
      '..hBBBRDBBbd..',
      '..hBBBBBBbbd..',
      '..dddddddddd..',
    ],
  },
  // ── Chroma Bomb: banded blackened-iron soul-orb, short fuse, bright ember spark ──────────
  chroma_bomb: {
    cmap: {
      K: C.iron, I: C.ironMid, H: C.ironHi, S: C.steel, R: C.rust,
      W: C.cord, w: C.cordHi, e: C.ember, Y: C.emberHi, o: C.emberLo,
    },
    rows: [
      '...........e..',
      '.........WeYe.',
      '.....IHHIw.e..',
      '....HIIIIK....',
      '.....HIIK.....',
      '...HSHIIIKK...',
      '..HSHIIIIIIK..',
      '..HHRHRRHRKK..',
      '..HIIIIIIKKK..',
      '..HIIIIIIKKK..',
      '..IIIIIIIKKK..',
      '..IIIIIIKKKK..',
      '...IIIIKKKK...',
      '.....IKKK.....',
    ],
  },
  // ── Guard Badge: blue-steel ward shield, riveted rim, glowing verdigris ward-star rune ───
  guard_badge: {
    cmap: {
      S: C.steel, H: C.ironHi, I: C.ironMid, K: C.iron,
      m: C.runeLo, R: C.rune, Q: C.runeHi,
    },
    rows: [
      '..SSSSSSSSSS..',
      '.SHIIIIIIIIKI.',
      '.SHIIImmIIIKI.',
      '.SHIIIRRIIIKI.',
      '.SHIImRRmIIKI.',
      '.SHmmRQQRmmKI.',
      '.SHImRQQRmIKI.',
      '.SHIImRRmIIKI.',
      '.SHIIImmIIIKI.',
      '..SHIIIIIIKI..',
      '...SHIIIIKI...',
      '....SHIIKI....',
      '.....SHKI.....',
      '......SI......',
    ],
  },
};

function stamp(buf: PixBuf, x: number, y: number, art: IconArt): void {
  art.rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const ch = row[rx]!;
      if (ch === '.') continue;
      const c = art.cmap[ch];
      if (c) buf.set(x + rx, y + ry, c);
    }
  });
}

/** Renders a single utility item at 16×16 logical pixels. */
export function drawItemIcon(kind: ItemKind): PixBuf {
  const b = new PixBuf(16, 16);
  const art = ICONS[kind] ?? ICONS.ink_soda;
  stamp(b, 1, 1, art);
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
