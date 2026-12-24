import { describe, it, expect } from 'vitest';
import {
  PIXEL_W, PIXEL_H, PIXEL_ANIM_FRAMES, PIXEL_HEIGHT, SPRITE_VARIANTS, animsForVariant, renderCharacterFrame, headCrop, baseKindOf,
  type BaseKind, type PixelAnim, type SpriteVariant,
} from '../../src/game/pixelChars';
import { TAGS } from '../../src/game/data';
import { TAG_ICON_SIZE, drawTagIcon, allTagIconIds } from '../../src/game/pixelTags';

function hashAlpha(buf: { d: Uint8ClampedArray }): string {
  let h = 0;
  let opaque = 0;
  for (let i = 0; i < buf.d.length; i += 4) {
    if (buf.d[i + 3]! > 0) {
      opaque++;
      h = (h * 31 + buf.d[i]! * 3 + buf.d[i + 1]! * 5 + buf.d[i + 2]! * 7) >>> 0;
    }
  }
  return `${opaque}:${h}`;
}

describe('LF2-style 80×80 sprite cells', () => {
  it('every frame is an 80×80 cell with a fully transparent 1 px border and non-empty art', () => {
    for (const variant of SPRITE_VARIANTS) {
      for (const anim of animsForVariant(variant)) {
        const frames = PIXEL_ANIM_FRAMES[anim];
        for (let f = 0; f < frames; f++) {
          for (const rim of anim === 'down' || anim === 'getup' ? [false, true] : [false]) {
            const buf = renderCharacterFrame(variant, anim, f, rim);
            expect(buf.w).toBe(80);
            expect(buf.h).toBe(80);
            let opaque = 0;
            for (let y = 0; y < PIXEL_H; y++) {
              for (let x = 0; x < PIXEL_W; x++) {
                const a = buf.alphaAt(x, y);
                const edge = x === 0 || y === 0 || x === PIXEL_W - 1 || y === PIXEL_H - 1;
                if (edge) {
                  expect(a, `${variant}/${anim}#${f} touches the 1px border at ${x},${y}`).toBe(0);
                } else if (a > 0) opaque++;
              }
            }
            expect(opaque, `${variant}/${anim}#${f} is empty`).toBeGreaterThan(40);
          }
        }
      }
    }
  });

  it('all seven fighters have distinct idle silhouettes, and every variant (incl. Rin style palettes) renders uniquely', () => {
    const silhouette = (variant: (typeof SPRITE_VARIANTS)[number]): string => {
      const buf = renderCharacterFrame(variant, 'idle', 0);
      let h = 0;
      for (let i = 3; i < buf.d.length; i += 4) h = (h * 33 + (buf.d[i]! > 0 ? 1 : 0)) >>> 0;
      return String(h);
    };
    const kinds = ['rin', 'dull', 'rusher', 'spitter', 'gilded', 'neon_rusher', 'curator'] as const;
    expect(new Set(kinds.map((k) => silhouette(k))).size).toBe(7);
    const full = SPRITE_VARIANTS.map((v) => hashAlpha(renderCharacterFrame(v, 'idle', 0)));
    expect(new Set(full).size).toBe(SPRITE_VARIANTS.length);
    expect(SPRITE_VARIANTS.length).toBe(12);
  });

  it('each enemy has its own attack / break / spawn frames (no palette-swap-only characters)', () => {
    expect(animsForVariant('dull')).toEqual(expect.arrayContaining(['swing', 'canCrusher', 'death']));
    expect(animsForVariant('spitter')).toEqual(expect.arrayContaining(['throw', 'geyser', 'death']));
    expect(animsForVariant('rusher')).toEqual(expect.arrayContaining(['streak', 'slideSweep', 'death']));
    expect(animsForVariant('neon_rusher')).toEqual(expect.arrayContaining(['streak', 'neonCross', 'broken', 'death']));
    expect(animsForVariant('gilded')).toEqual(expect.arrayContaining(['swing', 'faultLine', 'broken', 'death']));
    expect(animsForVariant('curator')).toEqual(expect.arrayContaining(['swing', 'bossCharge', 'verdict', 'gallerySweep', 'colorRain', 'phase', 'broken', 'death']));
    expect(animsForVariant('rin')).toEqual(expect.arrayContaining(['crit', 'parry', 'pickup', 'guardBroken', 'death']));
    // Strong enemies share the 'swing' / 'streak' labels but must render different art.
    expect(hashAlpha(renderCharacterFrame('dull', 'swing', 1))).not.toBe(hashAlpha(renderCharacterFrame('gilded', 'swing', 1)));
    expect(hashAlpha(renderCharacterFrame('rusher', 'streak', 1))).not.toBe(hashAlpha(renderCharacterFrame('neon_rusher', 'streak', 1)));
  });

  it('every variant ships the full core + kit animation set, a distinct 6-frame death sequence, and tiered heights', () => {
    const CORE: PixelAnim[] = ['idle', 'walk', 'run', 'jump', 'fall', 'land', 'hurt', 'launched', 'down', 'getup', 'death'];
    const KITS: Record<BaseKind, PixelAnim[]> = {
      rin: ['flip', 'jab', 'cross', 'finisher', 'streak', 'dive', 'guardRaise', 'guard', 'guardHit', 'parry', 'roll', 'guardBroken', 'pickup', 'burst', 'wave', 'rising', 'slam', 'itemThrow', 'crit'],
      dull: ['swing', 'canCrusher', 'ram'],
      rusher: ['streak', 'slideSweep', 'rip'],
      spitter: ['throw', 'geyser', 'whip'],
      gilded: ['swing', 'faultLine', 'broken', 'stomp', 'wardenToll'],
      neon_rusher: ['streak', 'neonCross', 'broken', 'crescent', 'sparkFlurry'],
      curator: ['swing', 'bossCharge', 'verdict', 'gallerySweep', 'colorRain', 'phase', 'broken', 'backhand'],
    };
    for (const [kind, kit] of Object.entries(KITS) as Array<[BaseKind, PixelAnim[]]>) {
      const anims = animsForVariant(kind);
      expect(new Set(anims).size, `${kind} has duplicate anims`).toBe(anims.length);
      for (const anim of [...CORE, ...kit]) expect(anims, `${kind} missing ${anim}`).toContain(anim);
    }
    for (const variant of SPRITE_VARIANTS) {
      expect(PIXEL_ANIM_FRAMES.death).toBe(6);
      const hashes = Array.from({ length: 6 }, (_, f) => hashAlpha(renderCharacterFrame(variant, 'death', f)));
      expect(new Set(hashes).size, `${variant} death frames repeat`).toBeGreaterThanOrEqual(5);
      expect(hashes[0], `${variant} death frame 0 vs final`).not.toBe(hashes[5]);
      // Head crops used for HUD portraits / side-lane warnings are non-empty squares.
      const crop = headCrop(variant, 28);
      let opaque = 0;
      for (let i = 3; i < crop.d.length; i += 4) if (crop.d[i]! > 0) opaque++;
      expect(opaque, `${variant} head crop empty`).toBeGreaterThan(120);
    }
    expect(PIXEL_HEIGHT.rin).toBe(88);
    expect(PIXEL_HEIGHT.dull).toBeGreaterThanOrEqual(90);
    expect(PIXEL_HEIGHT.rusher).toBeGreaterThanOrEqual(PIXEL_HEIGHT.dull);
    expect(PIXEL_HEIGHT.gilded).toBeGreaterThanOrEqual(108);
    expect(PIXEL_HEIGHT.neon_rusher).toBeGreaterThanOrEqual(PIXEL_HEIGHT.gilded);
    expect(PIXEL_HEIGHT.curator).toBeGreaterThanOrEqual(136);
    // Base kinds map back from the champion/ascendant variants.
    expect(baseKindOf('warden_iron')).toBe('gilded');
    expect(baseKindOf('warden_sparks')).toBe('neon_rusher');
    expect(baseKindOf('curator_ascendant')).toBe('curator');
  });
});

describe('Ink Tag pictograms', () => {
  it('one 24×24 icon exists per tag (27) and every design is unique', () => {
    expect(TAG_ICON_SIZE).toBe(24);
    expect(allTagIconIds().sort()).toEqual(TAGS.map((t) => t.id).sort());
    expect(TAGS.length).toBe(27);
    const hashes = TAGS.map((t) => {
      const buf = drawTagIcon(t.id);
      expect(buf.w).toBe(24);
      expect(buf.h).toBe(24);
      return hashAlpha(buf);
    });
    expect(new Set(hashes).size).toBe(TAGS.length);
    for (const t of TAGS) {
      const buf = drawTagIcon(t.id);
      let opaque = 0;
      for (let i = 3; i < buf.d.length; i += 4) if (buf.d[i]! > 0) opaque++;
      expect(opaque, `${t.id} icon coverage`).toBeGreaterThan(180);
    }
    // New regen perk has its own distinct icon and is not a letter tile.
    expect(hashAlpha(drawTagIcon('steady_drip'))).not.toBe(hashAlpha(drawTagIcon('overflow')));
    expect(hashAlpha(drawTagIcon('steady_drip'))).not.toBe(hashAlpha(drawTagIcon('quick_dry')));
  });
});
