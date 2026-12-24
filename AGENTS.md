# AGENTS.md — NEON INK

Guidance for AI coding agents working in this repository.

## Commands

- Windows PowerShell: `npm` may be blocked by execution policy — use `npm.cmd`.
- `npm.cmd run dev` — Vite dev server at http://127.0.0.1:5173 (strict port).
- `npm.cmd run build` — `tsc --noEmit && vite build` → `dist/`.
- `npm.cmd run preview` — serve `dist/` at http://127.0.0.1:4173.
- `npm.cmd test` — Vitest unit tests (`tests/unit/**/*.test.ts`).
- `npm.cmd run test:e2e` — Playwright E2E (auto-starts/reuses dev server; Chromium).
- `npm.cmd run validate` — asset manifest / no-external-assets check.
- `node tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll --verbose` — full UI + bot combat soak.
- `node tools/visual-qa.mjs test-results/visual` / `node tools/visual-qa-boss.mjs test-results/visual` — screenshot passes.
- `node tools/pixel-qa.mjs test-results/pixel-qa` — pixel gameplay pass (title, Move List, item sheet, map, run, double jump, guard, burst, roll, pause, pickup, bomb throw).
- `node tools/rig-sheet.mjs test-results/rig-sheet` — pixel sprite contact sheets (idle/move/run/attack/burst/jump/guard/roll/down/hurt, pure silhouettes, 3× close-ups). Run after any pixel/pose change.
- `node tools/fps.mjs` — headless title/combat FPS check (design before optimisation; not a current gate beyond E2E >45 fps).

Do not rewrite git history. Stage only intended files. `test-results/` and `dist/` are ignored.

## Architecture rules (do not break)

1. **Simulation purity:** `src/game/combat.ts` (`CombatSim`) must never import Phaser, touch the DOM, use wall-clock time, or use `Math.random`. It runs fixed 60 Hz steps and is tested in Node. Visual randomness belongs in `GameScene.ts`; seeds belong in `Rng`.
2. **Determinism:** all run/map/encounter/reward/shop RNG must come from `src/game/rng.ts` with seeds derived from the run/room seed. Never use `Math.random` in `src/game/**` logic or `src/core/input.ts`/`storage.ts`. (Procedural music/SFX noise and visual particles are fine.)
3. **Input is action-based:** gameplay and UI logic consume `InputFrame` (`moveX, moveY, attack, jump, defend`) from `InputManager`; never hardcode J/K/L/Esc checks in gameplay. Defaults are arrows + J/K/L and pad X/A/B. `defend` is a held state; attack/jump are edges. `Esc` and controller button 9 (Start) are reserved system pause; UI navigation keys are reserved for menus. `pollMenu()` supplies edge-triggered D-pad/stick/A/B for menus.
4. **Runs and meta are data-driven:** base tags/styles/unlocks/ascension live in `src/game/data.ts`; tuning values live in the relevant modules / `run.ts` / `combat.ts`. Keep `PLAN.md` / docs in sync for player-facing changes.
5. **Persistence safety:** settings/meta/run are stored under versioned keys (`neonink.settings.v1`, `neonink.meta.v1`, `neonink.run.v1`). `sanitizeSettings`, `sanitizeMeta`, `sanitizeRun` must tolerate corrupt/old data and fall back to safe defaults. Run snapshots only save at map screens (no pending reward/shop, result null).
6. **Renderer & pixel pipeline:** Browser with real WebGL uses Phaser WebGL (`sdfShapes: false`, `pixelArt`, `roundPixels`, no AA); software WebGL auto-falls back to Phaser Canvas via `chooseRenderer()`. Fighters/items/arenas are rasterised by `PixBuf` on the 640×360 logical grid and upscaled ×2 at boot; never add anti-aliased vector limbs or gradients to in-game art. Tint/flash calls are guarded by `tintSupported`; don't call tint APIs unconditionally in Canvas.
7. **No runtime external assets:** no image/audio/model downloads or `this.load.image/audio` calls. All visuals/audio are generated in code; only Phaser + three OFL font packages (Silkscreen active; Sora/Manrope fallback) are external dependencies. Update `public/assets/manifest.json` if you add a generated asset group or dependency.
8. **Overlay layers:** `#game-root` (Phaser canvas) < `#hud` (DOM HUD, z-index 20) < `#ui-root` (screens/overlays, 30) < `#toast-layer` (45) < `#boot-screen` (60). The 1280×720 `#stage` is scaled as one unit by `App.resizeStage()`.
9. **Screens:** `App.screen` drives which UI is visible. When `screen === 'combat'` and not paused, `App.onFrame → stepCombat` polls input, advances sim, drains events (`scene.handleEvents` + `handleSimEvents`), refreshes HUD and handles finish. Menus call `input.setEnabled(false)`. Opening settings from pause keeps `paused = true` and hides HUD; `closeSettings()` rebuilds HUD before re-showing the pause overlay. `renderCombatHud()` clears `#ui-root`.
10. **Debug hooks (`window.__NEONINK__`) are exposed only when `?test=1`** (see `installDebug` in `src/app.ts`). Playwright/bot tools rely on them. Keep existing method names/semantics unless updating tools + tests together.

## Code conventions

- TypeScript strict; `noUnusedLocals`/`noUnusedParameters` are off, but avoid dead code.
- 2-space indent, single quotes, semicolons; comments explain intent, not line noise.
- UI is built with explicit HTML templates in `src/app.ts`; structural styles live in `src/styles.css` and the pixel theme overrides in `src/pixel.css` (loaded after). Escape user-controlled text (`esc()`); `data-act="..."` drives event delegation. The bitmap font is Silkscreen — avoid Unicode arrows/em-dashes in UI strings (use ASCII `>` `<` `-`/x); `keyLabel` returns LEFT/RIGHT/UP/DOWN for arrow keys.
- Sound names are dispatched in `handleSimEvents` → `SoundManager.play(name)`. Add new SFX to the switch in `src/core/audio.ts`.
- Pixel fighters live in `src/game/pixelChars.ts` (rasteriser in `pixelCore.ts`): 72×80 logical grid, leg IK + FK arms, discrete frame counts in `PIXEL_ANIM_FRAMES`, 1 px auto outline, origin bottom-centre. `GameScene.pickFrame()` maps sim state/timings to frames; non-Rin variants must fall back to idle for player-only anims. Left-facing uses `setFlipX(true)`. Preserve the seven silhouette identities and one signature prop each; verify every sprite/pose change with `tools/rig-sheet.mjs` (all seven distinguishable in `idle-silhouette.png`, no missing textures on state sheets).
- Utility items: definitions + 16×16 pixel icons live in `src/game/pixelItems.ts`; `ITEM_KINDS` feed the icon sheet, Move List, HUD and world textures. Keep one distinct outer silhouette per item and re-check the item sheet (colour/silhouette/grayscale/32 px) after edits.
- Tags: update `TAGS` in `data.ts`, add hooks in `combat.ts` (`hitEnemy`, `hitPlayer`, `executeBurst`, `executeSlam`, `onMeleeActiveStart`, `startRoll`, derived helpers) or `run.ts` (`grantTagToRun`, `applyCombatOutcome`, `chooseRefuge`), then add/extend tests in `tests/unit/tags.test.ts` (and E2E if meta-related). Dash-referencing tags now map to Roll or MP.
- Combat rules: supers are `Defend + direction + Attack`; MP costs are paid at start; hitEnemy/hitPlayer must reject down/getup/grace targets before any damage, hitstop, status or events; roll i-frames and Guard are checked in `hitPlayer`. When changing these, update `docs/combat-design.md`, README Move List text and `tests/unit/lf2.test.ts`.
- When changing gameplay feel/balance, update `docs/combat-design.md` and add a short tuning note in `.logs/`.

## Testing requirements

Before reporting a change as done:

1. `npm.cmd test` passes.
2. `npm.cmd run test:e2e` passes (or run relevant specs and explain why full E2E wasn't run).
3. `npm.cmd run build` passes with zero TS errors.
4. `npm.cmd run validate` passes.
5. For UI/visual changes, run a screenshot pass (`node tools/visual-qa.mjs`) and inspect key images.
6. For combat/balance changes, run at least one `node tools/bot-run.mjs` full run plus `node tools/fps.mjs`; no page/console errors allowed.

Known test-mode facts: Playwright headless uses SwiftShader, so `chooseRenderer()` picks Canvas (renderer type 1) → ~60 fps. A full bot run is deterministic given seed/style/ascension/unlocks/UI choices. `unlockAll()` sets wins to at least 1 and grants 999 marks — tests account for this (e.g., victory then makes wins 2).

## File map

- `src/app.ts` — App class: boot, screens, pixel HUD, live Move List/pause command sheet, settings/capture, menu focus helpers (`moveFocus`, `handleMenuInput`), debug/bot hooks (`spawnPickup`, `calmEnemies`, `showItemSheet`). Big file; keep render methods isolated and avoid per-frame DOM rebuilds (HUD updates via `refreshHud`).
- `src/core/input.ts` — InputManager. `poll()` consumes edges and returns held `defend`; `pollSystemPause()` consumes reserved Start while disabled; `pollMenu()` supplies pad menu edges/confirm/back; `beginCapture()` handles rebinding.
- `src/game/GameScene.ts` — BattleScene + pixel ActorView + pixel FX + item pickup views. `update()` calls the app tick handler first, then renders visuals.
- `src/game/pixelCore.ts` — `PixBuf` pixel rasteriser, `hex`/`shade` helpers, nearest-neighbour canvas export, texture registration. Pure DOM canvas only (no Node imports).
- `src/game/pixelChars.ts` — specs/palettes, `poseFor`/`rinAttackPose`, `drawFrame`, `renderCharacterFrame`, `ensurePixelArt`, `portraitDataUrl`, `PIXEL_ANIM_FRAMES`, `PIXEL_HEIGHT`.
- `src/game/pixelItems.ts` — `ItemKind`, `ITEM_DEFS`, `drawItemIcon`, item textures/data URLs.
- `src/game/backgrounds.ts` — pixel arena generator + 5×7 `GLYPHS`.
- `src/game/bot.ts` — `botInputForSnapshot(snapshot, state)`; reads only `CombatDebugSnapshot`, never mutates sim. Escapes telegraphs/blasts, jumps, attacks in range, fires neutral Ink Burst via `defend + attack` when MP ≥35; no dash logic.
- `tools/*.mjs` — Playwright scripts using the ?test=1 hooks. They import from `@playwright/test` (the `playwright` package is also present transitively; don't confuse them).
- `docs/` — keep in sync with features; `docs/screenshots/` holds README images.

## Common pitfalls

- In PowerShell, `npm` script execution fails; always `npm.cmd`.
- The dev server is strict on port 5173; Playwright `webServer` reuses it when already running.
- Toast/banner timers are independent; `startCombat()` clears toasts, and `scene.setShowcase()` clears transient FX.
- `screen === 'combat'` remains true while paused; use `paused` and the `.pause-panel` overlay to distinguish.
- `handleUiInput` sanitizes `#seed-input` in place on every keystroke; `handleUiChange` sanitizes again on blur.
- In `InputManager`, keyboard binding `Escape` is reserved for pause/menus except as the Pause action default; capture cancels on Escape before validation.
- `CombatSim.advance(dt, input)` caps catch-up steps (default 12) to avoid spiral-of-death; `debugAdvanceTime` steps `stepFixed` directly in a loop for accelerated tests.
- After changing a glyph/font dependency, re-run `npm.cmd run validate` and confirm `public/assets/manifest.json` files still exist.
- `buffered.defendDirX/Y` must reset on every fresh Defend edge; otherwise a later neutral Defend + Attack can fire a stale directional super. Guard must drop the moment `input.defend` is released.
- `pickFrame`/`attackAnim` receive ids such as `chroma_wave`, `rising_ink`, `paint_slam`, `item_throw`, `streak`, `rusher_dash`; keep `COMBAT_MOVES` in sync.
- In menus, cards must not translate on hover (Playwright click stability + hover loops); use border/background/shadow shifts instead.
- HUD `MP` is internally still `ink`/`player.ink`/`run.ink` for save compatibility; player-facing copy says MP. `BASE_INK_CAP`/`MP_CAP` = 100.
