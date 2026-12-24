import { describe, it, expect } from 'vitest';
import {
  PIXEL_W, PIXEL_H, PIXEL_ANIM_FRAMES, SPRITE_VARIANTS, animsForVariant, renderCharacterFrame,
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
    expect(SPRITE_VARIANTS.length).toBe(9);
  });

  it('each enemy has its own attack / break / spawn frames (no palette-swap-only characters)', () => {
    expect(animsForVariant('dull')).toEqual(expect.arrayContaining(['swing', 'guardBroken', 'spawn']));
    expect(animsForVariant('spitter')).toEqual(expect.arrayContaining(['throw', 'spawn']));
    expect(animsForVariant('rusher')).toEqual(expect.arrayContaining(['streak']));
    expect(animsForVariant('neon_rusher')).toEqual(expect.arrayContaining(['streak', 'broken']));
    expect(animsForVariant('gilded')).toEqual(expect.arrayContaining(['swing', 'broken']));
    expect(animsForVariant('curator')).toEqual(expect.arrayContaining(['swing', 'bossSlam', 'bossCharge', 'bossRain', 'phase', 'broken']));
    expect(animsForVariant('rin')).toEqual(expect.arrayContaining(['crit', 'parry', 'pickup', 'guardBroken']));
    // Strong enemies share the 'swing' / 'streak' labels but must render different art.
    expect(hashAlpha(renderCharacterFrame('dull', 'swing', 1))).not.toBe(hashAlpha(renderCharacterFrame('gilded', 'swing', 1)));
    expect(hashAlpha(renderCharacterFrame('rusher', 'streak', 1))).not.toBe(hashAlpha(renderCharacterFrame('neon_rusher', 'streak', 1)));
  });
});

describe('Ink Tag pictograms', () => {
  it('one 24×24 icon exists per tag (25) and every design is unique', () => {
    expect(TAG_ICON_SIZE).toBe(24);
    expect(allTagIconIds().sort()).toEqual(TAGS.map((t) => t.id).sort());
    expect(TAGS.length).toBe(25);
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
