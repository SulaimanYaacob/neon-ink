# NEON INK — Credits & Third-Party Licenses

_Last updated: 2026-12-24 (exit & mechanics pass — no new external packages, fonts, images or audio files were added)._

## Original work

**NEON INK** — game design, code, code-drawn pixel art, sprite animation, synthesized audio, UI, tests, and documentation were created for this project.

All in-game visual and audio assets are generated at runtime from source code:

- Pixel rasteriser, 1 px auto-outline, rotation and nearest-neighbour export — `src/game/pixelCore.ts`
- Pixel fighters on LF2-style 80×80 cells (79×79 art + 1 px transparent safety border): 9 variants (Rin Street/Flow/Ink, Dull, Rusher, Spitter, Gilded Dull, Neon Rusher, The Curator), signature props (paint-can mallet, forearm blades, tank + hose, cape, halo/coat/roller), action frames, parry/crit/pickup/guard-break/broken/spawn animations, rim variants and HUD portrait — `src/game/pixelChars.ts`
- 25 Ink Tag seals (24×24 archetype plates, rarity borders, unique pictograms) — `src/game/pixelTags.ts`
- Utility item icons (Ink Soda, Paint Carton, Chroma Bomb, Guard Badge) — `src/game/pixelItems.ts`
- Pixel district arenas — `src/game/backgrounds.ts`
- Pixel VFX, telegraphs, parry/crit/guard-break/poise FX, exit gate, pickup highlights, poise strips, callouts and floating numbers — `src/game/GameScene.ts`
- Sound effects and music loops (including the Perfect Parry, Crit Sweep, Guard Break, poise-break and exit-open cues) — `src/core/audio.ts`
- Pixel UI, HUD (stagger/poise bars, priority hints), 10-row Move List, pause command sheet, Ink Tag cards/pills, stage-wipe overlay — `src/app.ts`, `src/styles.css`, `src/pixel.css`, `src/main.ts`, `index.html`

No third-party images, sprite packs, fonts outside the packages below, music, sound effects, or 3D models are bundled with the game. All characters, move names, item names, tag names and world elements are original to NEON INK.

## Reference and inspiration

- Control grammar and the run / double jump / knockdown wake-up / stage-exit-gate feel are **inspired by** Little Fighter 2 (Martino Wullems / 1cK). No LF2 sprites, names, audio, code or assets are used. Perfect Parry, Crit Sweep, guard stagger/break, strong-enemy poise, manual pickups and Ink Tags are original NEON INK systems.
- Utility item icon readability follows public icon-design guidance: silhouette first, one distinct outer shape per family, exaggerated defining feature, value contrast beyond hue, grayscale and native-size checks. The Ink Tag seal system applies the same discipline with archetype plate shapes and rarity borders.

## Runtime dependencies

| Package | Version | License | Use |
|---|---|---|---|
| [Phaser](https://phaser.io/) | 4.3.0 | MIT | 2D game framework (scene, rendering, camera) |
| [@fontsource/silkscreen](https://fontsource.org/fonts/silkscreen) | 5.3.1 | SIL Open Font License 1.1 | Pixel display/UI typography (Silkscreen; 400 / 700) |
| [@fontsource/sora](https://fontsource.org/fonts/sora) | 5.3.1 | SIL Open Font License 1.1 | Legacy fallback font (Sora; 600 / 700 / 800) |
| [@fontsource/manrope](https://fontsource.org/fonts/manrope) | 5.3.2 | SIL Open Font License 1.1 | Legacy fallback font (Manrope; 500 / 600 / 700) |

Font subsets are bundled by Vite from `node_modules/@fontsource/*`; the full license texts ship inside those packages (`LICENSE` files).

## Development dependencies

Vite 8.4.5 (MIT), TypeScript 7.1.2 (Apache-2.0), Vitest 5.1.2 (MIT), Playwright 1.66.1 (Apache-2.0), and their transitive dependencies are used for building and testing only.

## AI disclosure (if publishing)

- Gameplay code, tooling, tests, and documentation were written with AI assistance (OpenCode).
- Art, sound effects, and music are **procedural/code-generated** — no pretrained generative image, audio, or 3D models produced the shipped assets (including the 25 Ink Tag seals and the rebuilt enemy frames).
- If you publish on Steam or itch.io, check their current AI-content disclosure requirements; code assistance may be exempt, while code-generated assets are original deterministic output of the game itself.
