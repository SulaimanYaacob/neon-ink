/**
 * Pixel fighter registry.
 * Each character lives in its own module under `art/` and follows the LF2-style contract:
 * 80×80 cells (79×79 art area + 1 px transparent border), 2× nearest-neighbour textures,
 * all sprites facing right with a shared ground anchor.
 */
import type Phaser from 'phaser';
import { PX, PixBuf, registerCanvasTexture } from './pixelCore';
import {
  PIXEL_ANIM_FRAMES, PIXEL_W, PIXEL_H, PIXEL_GX, PIXEL_GY, PIXEL_ORIGIN_Y,
  SPRITE_VARIANTS, baseKindOf, enforceCellBorder, enemyVariantOf,
  type CharacterArtModule, type PixelAnim, type SpriteVariant, type BaseKind, type PlayerVariant,
} from './art/types';
import { rinArt } from './art/rin';
import { dullArt } from './art/dull';
import { rusherArt } from './art/rusher';
import { spitterArt } from './art/spitter';
import { gildedArt } from './art/gilded';
import { neonRusherArt } from './art/neonRusher';
import { curatorArt } from './art/curator';

export * from './art/types';
export { PIXEL_ANIM_FRAMES, PIXEL_W, PIXEL_H, PIXEL_GX, PIXEL_GY, PIXEL_ORIGIN_Y, SPRITE_VARIANTS, baseKindOf, enemyVariantOf };
export type { PlayerVariant };

const MODULES: CharacterArtModule[] = [rinArt, dullArt, rusherArt, spitterArt, gildedArt, neonRusherArt, curatorArt];

const BY_VARIANT = new Map<SpriteVariant, CharacterArtModule>();
for (const mod of MODULES) {
  for (const v of mod.variants) BY_VARIANT.set(v, mod);
}

export function animsForVariant(v: SpriteVariant): PixelAnim[] {
  return BY_VARIANT.get(v)?.anims ?? ['idle'];
}

export function pixelTextureKey(v: SpriteVariant, anim: PixelAnim, frame: number, rim = false): string {
  return `px_${v}_${anim}_${frame}${rim ? '_rim' : ''}`;
}

export function headTextureKey(v: SpriteVariant, silhouette = false): string {
  return `px_head_${v}${silhouette ? '_sil' : ''}`;
}

/** Display height (stage px) used for enemy health bars, glints and lineup spacing. */
export const PIXEL_HEIGHT: Record<BaseKind, number> = {
  rin: 88, dull: 92, rusher: 98, spitter: 92, gilded: 108, neon_rusher: 112, curator: 140,
};
for (const mod of MODULES) {
  for (const [variant, h] of Object.entries(mod.heights)) {
    if (typeof h !== 'number') continue;
    const bk = baseKindOf(variant as SpriteVariant);
    if (bk in PIXEL_HEIGHT) PIXEL_HEIGHT[bk] = h;
  }
}

/** Legacy export kept for tooling that imported the old palette hint. */
export const CHARACTER_PALETTE_HINT = { ink: [8, 12, 23] as [number, number, number], sample: [0x58, 0xc3, 0xce] as [number, number, number] };

/**
 * Render one logical-pixel frame (80×80 cell, 1 px transparent border enforced).
 * Anims a variant does not implement fall back to `idle` so shared state names can never
 * request a missing texture.
 */
export function renderCharacterFrame(variant: SpriteVariant, anim: PixelAnim, frame: number, rim = false): PixBuf {
  const mod = BY_VARIANT.get(variant);
  if (!mod) {
    const empty = new PixBuf(PIXEL_W, PIXEL_H);
    return empty;
  }
  const effective: PixelAnim = mod.anims.includes(anim) ? anim : 'idle';
  const max = PIXEL_ANIM_FRAMES[effective] - 1;
  const f = Math.max(0, Math.min(max, frame));
  const buf = mod.draw(variant, effective, f, rim);
  if (buf.w !== PIXEL_W || buf.h !== PIXEL_H) {
    // Defensive: a module returning the wrong cell size cannot corrupt atlases.
    const fixed = new PixBuf(PIXEL_W, PIXEL_H);
    for (let y = 0; y < Math.min(buf.h, PIXEL_H); y++) {
      for (let x = 0; x < Math.min(buf.w, PIXEL_W); x++) {
        const i = (y * buf.w + x) * 4;
        if (buf.d[i + 3]! > 0) fixed.set(x, y, [buf.d[i]!, buf.d[i + 1]!, buf.d[i + 2]!]);
      }
    }
    return enforceCellBorder(fixed);
  }
  return enforceCellBorder(buf);
}

/** Square crop around the head of the idle frame (used for HUD portraits and warning icons). */
export function headCrop(variant: SpriteVariant, size = 30): PixBuf {
  const raw = renderCharacterFrame(variant, 'idle', 0);
  let top = PIXEL_H;
  let minX = PIXEL_W; let maxX = 0;
  for (let y = 0; y < PIXEL_H; y++) {
    for (let x = 0; x < PIXEL_W; x++) {
      if (raw.alphaAt(x, y) > 0) {
        if (y < top) top = y;
        if (y < top + size && x < minX) minX = x;
        if (y < top + size && x > maxX) maxX = x;
      }
    }
  }
  if (top >= PIXEL_H) top = 12;
  const cx = maxX >= minX ? Math.round((minX + maxX) / 2) : PIXEL_GX;
  const startY = Math.max(0, Math.min(PIXEL_H - size, top - 1));
  const startX = Math.max(0, Math.min(PIXEL_W - size, cx - Math.floor(size / 2)));
  const crop = new PixBuf(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sx = startX + x; const sy = startY + y;
      if (sx >= 0 && sy >= 0 && sx < PIXEL_W && sy < PIXEL_H && raw.alphaAt(sx, sy) > 0) {
        const i = (sy * raw.w + sx) * 4;
        crop.set(x, y, [raw.d[i]!, raw.d[i + 1]!, raw.d[i + 2]!]);
      }
    }
  }
  return crop;
}

/** Bake every fighter frame, head icons, shadow and glint into Phaser textures once at boot. */
export function ensurePixelArt(scene: Phaser.Scene): void {
  for (const variant of SPRITE_VARIANTS) {
    for (const anim of animsForVariant(variant)) {
      const frames = PIXEL_ANIM_FRAMES[anim];
      for (let f = 0; f < frames; f++) {
        registerCanvasTexture(scene, pixelTextureKey(variant, anim, f), renderCharacterFrame(variant, anim, f).toCanvas(PX));
        if (anim === 'down' || anim === 'getup') {
          registerCanvasTexture(scene, pixelTextureKey(variant, anim, f, true), renderCharacterFrame(variant, anim, f, true).toCanvas(PX));
        }
      }
    }
    // Warning icon / tiny portrait: 28×28 logical head crop + ink silhouette variant.
    const head = headCrop(variant, 28);
    registerCanvasTexture(scene, headTextureKey(variant, false), head.toCanvas(PX));
    const sil = new PixBuf(head.w, head.h);
    for (let y = 0; y < head.h; y++) {
      for (let x = 0; x < head.w; x++) {
        if (head.alphaAt(x, y) > 0) sil.set(x, y, [8, 12, 23]);
      }
    }
    registerCanvasTexture(scene, headTextureKey(variant, true), sil.toCanvas(PX));
  }
  // hard-edged pixel shadow blob (logical 22×7 → 44×14 px, scaled per fighter)
  const sh = new PixBuf(22, 7);
  sh.ellipse(11, 3.5, 10.2, 3.0, [4, 7, 14]);
  registerCanvasTexture(scene, 'px_shadow', sh.toCanvas(PX));
  // pale rim-flash overlay for knockback hits (a frame-independent glint)
  const glint = new PixBuf(9, 9);
  glint.rect(4, 0, 1, 9, [241, 236, 226]);
  glint.rect(4, 4, 1, 1, [255, 255, 255]);
  glint.rect(0, 4, 9, 1, [241, 236, 226]);
  glint.rect(1, 1, 1, 1, [156, 230, 255]);
  glint.rect(7, 7, 1, 1, [156, 230, 255]);
  registerCanvasTexture(scene, 'px_glint', glint.toCanvas(PX));
}

/** Small HUD portrait (60×60 PNG data URL), facing left toward the HUD stats. */
export function portraitDataUrl(variant: SpriteVariant): string {
  const crop = headCrop(variant, 30).mirrorX();
  return crop.toCanvas(2).toDataURL('image/png');
}

/** Square head image as a PNG data URL (for DOM lists / QA sheets). */
export function headIconDataUrl(variant: SpriteVariant, size = 28): string {
  return headCrop(variant, size).toCanvas(2).toDataURL('image/png');
}
