# Build log — 2026-12-23 — NEON INK v1.0

Delivered in `D:\beat-em-up` from an empty folder.

## Results

- Unit: 54/54 passing (`npm.cmd test`), 4 files.
- E2E: 14/14 passing (`npm.cmd run test:e2e`), Chromium headless, 1.9 min.
- Build: `npm.cmd run build` clean; static output in `dist/` (~1.79 MB JS raw / 484 kB gzip incl. Phaser; CSS 35 kB; 8 font files).
- Validate: `npm.cmd run validate` 0 problems; 7 code-generated asset groups + 3 external dependencies/fonts.
- Production preview smoke (`tools/check-preview.mjs` on :4173): title + live bot-win combat, zero errors, renderer auto = Canvas on software GL.
- Auto renderer in headless SwiftShader: Canvas (fps ~59–60, p95 ~20–23 ms). Forced WebGL: error-free, ~34–38 fps (software rasterizer). Real GPU target: WebGL 60 fps.
- Soak: QA-WIN-1 (full unlocks) victory; SOAK-1..4 Street A0 base victory; SOAK-FLOW, SOAK-INK A0 victory; SOAK-ASC5 Street, SOAK-ASC3 Flow with unlocks victory. Zero console/page errors.

## Key discoveries while building

- Phaser 4.3's default `sdfShapes: true` is extremely slow under SwiftShader (title ~10 fps). Disabling SDF shapes raised software WebGL to ~37 fps; auto-selecting Canvas for software GL reached ~60 fps. Real hardware should stay on WebGL with SDF off.
- Rig shadow formula must account for 2× textures (scale 70/192 × radius factor, not 0.5 × width).
- Playwright capture must report reserved gamepad buttons so the UI can show a reserved message; Start (9) cancels capture and reserved buttons are otherwise ignored. While gameplay input is disabled, pad edges still need to be recorded for the pause overlay's `pollSystemPause` Start check.
- Opening controls from pause hides the HUD; `closeSettings()` must rebuild the HUD before showing the pause overlay again.
- `npm install` occasionally needed re-running after `npx playwright install` pruned `@playwright/test` (playwright package exists separately). Keep `npm.cmd install` handy.
- Reward choices/tags respect unlocks snapshot at run start; ensure `run.unlocks` is passed to every roll (`createReward`, reroll, shop, meditate).

## Remaining manual checks

- Physical gamepad: connection, rebinding face/trigger buttons, rumble, analog deadzone, Start pause/resume.
- Real-GPU WebGL visual/performance check (expected 60 fps).
- Human difficulty/fun pass: Room 6 elites + Curator phase 2; Ascension curve; healing frequency.
