# NEON INK — Credits & Third-Party Licenses

## Original work

**NEON INK** — game design, code, code-drawn pixel art, sprite animation, synthesized audio, UI, tests, and documentation were created for this project.

All in-game visual and audio assets are generated at runtime from source code:

- Pixel rasteriser and effect textures — `src/game/pixelCore.ts`
- Pixel fighters, animation frames and HUD portrait — `src/game/pixelChars.ts`
- Utility item icons (Ink Soda, Paint Carton, Chroma Bomb, Guard Badge) — `src/game/pixelItems.ts`
- Pixel district arenas — `src/game/backgrounds.ts`
- Pixel VFX, telegraphs, callouts and floating numbers — `src/game/GameScene.ts`
- Sound effects and music loops — `src/core/audio.ts`
- Pixel UI, HUD and Move List — `src/app.ts`, `src/styles.css`, `src/pixel.css`, `src/main.ts`, `index.html`

No third-party images, sprite packs, fonts outside the packages below, music, sound effects, or 3D models are bundled with the game. All characters, move names, item names and world elements are original to NEON INK.

## Reference and inspiration

- Control grammar and pickup / run / knockdown feel are **inspired by** Little Fighter 2 (Martino Wullems / 1cK). No LF2 sprites, names, audio, code or assets are used.
- Utility item icon readability follows public icon-design guidance: silhouette first, one distinct outer shape per family, exaggerated defining feature, value contrast beyond hue, grayscale and native-size checks.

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
- Art, sound effects, and music are **procedural/code-generated** — no pretrained generative image, audio, or 3D models produced the shipped assets.
- If you publish on Steam or itch.io, check their current AI-content disclosure requirements; code assistance may be exempt, while code-generated assets are original deterministic output of the game itself.
