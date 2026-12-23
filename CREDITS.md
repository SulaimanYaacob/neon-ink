# NEON INK — Credits & Third-Party Licenses

## Original work

**NEON INK** — game design, code, code-drawn art, procedural animation, synthesized audio, UI, tests, and documentation were created for this project.

All in-game visual and audio assets are generated at runtime from source code:

- Character and enemy rigs — `src/game/rigs.ts`
- District backdrops — `src/game/backgrounds.ts`
- Procedural poses and animation — `src/game/pose.ts`
- VFX, telegraphs, particles, weather — `src/game/GameScene.ts`
- Sound effects and music loops — `src/core/audio.ts`
- UI and HUD — `src/app.ts`, `src/styles.css`, `index.html`

No third-party images, sprite packs, music, sound effects, or 3D models are bundled with the game.

## Runtime dependency

| Package | Version | License | Use |
|---|---|---|---|
| [Phaser](https://phaser.io/) | 4.3.0 | MIT | 2D game framework (scene, rendering, camera) |
| [@fontsource/bungee](https://fontsource.org/fonts/bungee) | 5.3.1 | SIL Open Font License 1.1 | Display typography (Bungee by David Jonathan Ross) |
| [@fontsource/rajdhani](https://fontsource.org/fonts/rajdhani) | 5.3.1 | SIL Open Font License 1.1 | UI/body typography (Rajdhani by Indian Type Foundry) |

Font subsets are bundled by Vite from `node_modules/@fontsource/*`; the full license texts ship inside those packages (`LICENSE` files).

## Development dependencies

Vite 8.4.5 (MIT), TypeScript 7.1.2 (Apache-2.0), Vitest 5.1.2 (MIT), Playwright 1.66.1 (Apache-2.0), and their transitive dependencies are used for building and testing only.

## AI disclosure (if publishing)

- Gameplay code, tooling, tests, and documentation were written with AI assistance (OpenCode).
- Art, sound effects, and music are **procedural/code-generated** — no pretrained generative image, audio, or 3D models produced the shipped assets.
- If you publish on Steam or itch.io, check their current AI-content disclosure requirements; code assistance may be exempt, while code-generated assets are original deterministic output of the game itself.
