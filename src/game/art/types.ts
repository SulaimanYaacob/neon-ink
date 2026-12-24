/**
 * Shared sprite-sheet contract for the LF2-style character art modules.
 *
 * Every frame is an 80×80 cell containing a 79×79 sprite area with a 1 px transparent safety
 * border. Modules draw right-facing art into a PixBuf; the registry enforces the border, bakes
 * 2× nearest-neighbour textures and falls back to `idle` when a variant does not implement an anim.
 */
import type { PixBuf } from '../pixelCore';

export type SpriteVariant =
  | 'rin' | 'rin_flow' | 'rin_ink'
  | 'dull' | 'rusher' | 'spitter' | 'gilded' | 'warden_iron' | 'neon_rusher' | 'warden_sparks'
  | 'curator' | 'curator_ascendant';
export type BaseKind = 'rin' | 'dull' | 'rusher' | 'spitter' | 'gilded' | 'neon_rusher' | 'curator';
export type PlayerVariant = 'rin' | 'rin_flow' | 'rin_ink';

export type PixelAnim =
  // common locomotion / reactions / death
  | 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'land'
  | 'hurt' | 'launched' | 'down' | 'getup' | 'death'
  // Rin kit
  | 'flip' | 'jab' | 'cross' | 'finisher' | 'streak' | 'dive' | 'guardRaise' | 'guard' | 'guardHit' | 'parry' | 'roll'
  | 'guardBroken' | 'pickup' | 'burst' | 'wave' | 'rising' | 'slam' | 'itemThrow' | 'crit'
  // enemy basics
  | 'swing' | 'throw' | 'ram' | 'rip' | 'whip' | 'stomp' | 'crescent' | 'backhand'
  // enemy specials & poise break
  | 'canCrusher' | 'slideSweep' | 'geyser' | 'faultLine' | 'neonCross' | 'broken'
  | 'bossCharge' | 'verdict' | 'gallerySweep' | 'colorRain' | 'phase'
  // Warden signatures
  | 'wardenToll' | 'sparkFlurry';

export const PIXEL_W = 80;
export const PIXEL_H = 80;
export const PIXEL_GX = 40;
export const PIXEL_GY = 77;
/** Ground anchor inside the 80×80 cell, used as the display origin Y. */
export const PIXEL_ORIGIN_Y = PIXEL_GY / PIXEL_H;

/** Frame count for every logical animation. Modules implement all frames of each anim they list. */
export const PIXEL_ANIM_FRAMES: Record<PixelAnim, number> = {
  idle: 4, walk: 6, run: 6, jump: 1, fall: 1, land: 1,
  hurt: 1, launched: 1, down: 2, getup: 2, death: 6,
  flip: 4, jab: 3, cross: 3, finisher: 4, streak: 4, dive: 2,
  guardRaise: 2, guard: 2, guardHit: 2, parry: 2, roll: 4,
  guardBroken: 3, pickup: 4, burst: 4, wave: 3, rising: 2, slam: 4, itemThrow: 2, crit: 5,
  swing: 3, throw: 3, ram: 4, rip: 4, whip: 4, stomp: 4, crescent: 4, backhand: 4,
  canCrusher: 5, slideSweep: 4, geyser: 5, faultLine: 5, neonCross: 5, broken: 2,
  bossCharge: 3, verdict: 5, gallerySweep: 5, colorRain: 5, phase: 2,
  wardenToll: 5, sparkFlurry: 5,
};

export const ALL_ANIMS = Object.keys(PIXEL_ANIM_FRAMES) as PixelAnim[];

/** One character (or one fighter with palette variants) implements this interface. */
export interface CharacterArtModule {
  /** Variants this module draws (e.g. Rin's three styles). */
  variants: SpriteVariant[];
  /** Animations this module implements for every variant it owns. Other anims fall back to idle. */
  anims: PixelAnim[];
  /** Display height (stage px) used for enemy health bars / glints / lineup spacing. */
  heights: Partial<Record<SpriteVariant, number>>;
  /** Draw one raw 80×80 cell (registry enforces the 1 px border and adds no other pixels). */
  draw(variant: SpriteVariant, anim: PixelAnim, frame: number, rim: boolean): PixBuf;
}

export const SPRITE_VARIANTS: SpriteVariant[] = [
  'rin', 'rin_flow', 'rin_ink', 'dull', 'rusher', 'spitter', 'gilded', 'warden_iron',
  'neon_rusher', 'warden_sparks', 'curator', 'curator_ascendant',
];

export function baseKindOf(v: SpriteVariant): BaseKind {
  if (v === 'rin_flow' || v === 'rin_ink') return 'rin';
  if (v === 'warden_iron') return 'gilded';
  if (v === 'warden_sparks') return 'neon_rusher';
  if (v === 'curator_ascendant') return 'curator';
  return v;
}

/** Map a combat enemy (+ warden/ascendant flags) to the sprite variant that draws it. */
export function enemyVariantOf(kind: BaseKind, warden?: 'iron' | 'sparks' | null, ascendant?: boolean): SpriteVariant {
  if (warden === 'iron') return 'warden_iron';
  if (warden === 'sparks') return 'warden_sparks';
  if (ascendant && kind === 'curator') return 'curator_ascendant';
  return kind;
}

/** LF2 cell rule: the outermost 1 px ring of every 80×80 frame is always transparent. */
export function enforceCellBorder(buf: PixBuf, border = 1): PixBuf {
  const w = buf.w; const h = buf.h;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < border || y < border || x >= w - border || y >= h - border) buf.set(x, y, null);
    }
  }
  return buf;
}
