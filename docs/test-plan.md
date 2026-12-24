# NEON INK — Test Plan & QA Report

## Commands

| Command | Scope | Notes |
|---|---|---|
| `npm.cmd test` | Vitest unit tests (54) | `tests/unit/**/*.test.ts`, Node environment |
| `npm.cmd run test:e2e` | Playwright E2E (14) | Chromium headless; auto-starts Vite dev server on 5173 |
| `npm.cmd run build` | Type-check + production build | `tsc --noEmit && vite build` |
| `npm.cmd run validate` | Asset manifest + hidden external-asset check | `tools/validate-assets.mjs` |
| `node tools/bot-run.mjs ...` | Full-run bot soak | Real UI flow; bot combat via InputFrames |
| `node tools/visual-qa.mjs` / `visual-qa-boss.mjs` | Screenshot visual QA | Writes PNGs under `test-results/` |
| `node tools/fps.mjs` | Headless performance check | Title + combat average FPS / p95 |

Windows PowerShell blocks `npm.ps1` by default; always use `npm.cmd`. Playwright Chromium was installed with `npx playwright install chromium`. If `@playwright/test` is ever missing from `node_modules` (e.g., an npx install pruned it), run `npm.cmd install` again.

## Unit coverage (`tests/unit`)

### `data-run.test.ts` (19 tests)
- RNG determinism, distinct seeds, weighted distribution.
- Data integrity: 24 tags (20 base + 4 unlockable), 3 styles, 8 unlocks, 6 Ascensions, every unlock id wired.
- Map generation: deterministic, 6 steps, opening skirmish, 2 choices for steps 2–6, both Supply and Refuge guaranteed, districts `[1,1,2,2,3,3]`, every step has a combat option, boss fixed; encounter determinism and elite/boss composition.
- Run flow: startRun stats/rerolls/start Ink/unlock-gated Ascension; applyCombatOutcome, Fresh Coat, node advancement, rewards; reroll tokens; Supply buy/heal/tag/utility/leave; Refuge rest/meditate; full seeded run through boss and finalize; idempotent finalize; defeat partial marks and run save blocked; Hideout unlock costs; save/load roundtrip and snapshot rejection cases.
- Settings/meta sanitization of corrupt/out-of-range data.

### `input.test.ts` (9 tests)
- Binding validation: reserved Esc/Start/D-pad/Back/Guide rules; conflict detection; swap; clear; reset device; per-profile independence and persistence callback; capture reporting reserved buttons; capture cancel via Start.
- Gamepad simulation: edges (only once per press), deadzone scaling + custom deadzone, D-pad movement, diagonal normalization, reserved Start pause even after Pause is rebound, rebind effects, disabled input ignoring actions, `pollSystemPause` detecting Start while paused.

### `combat.test.ts` (12 tests)
- Spawn delays; 3-hit chain (Jab→Cross→Finisher) damage values, combo count, launch, Ink gain; enemy AI attack → player defeat → outcome; kill → victory chroma bonus; two-wave flow; Ink Burst cost, invulnerability, AoE; Second Wind; Tough Hide + Paint Blood; Echo Jab/Aftershock/Splat Dash/Phantom Mark; style derived stats; Lingering Color/Chromatic Echo/Vampiric Ink; boss phase 2 trigger, invulnerability, adds, boss death + add cleanup + victory.

### `tags.test.ts` (14 tests)
- Catalog integrity + unlockable archetype spread; reward pool constraints (unique, max stacks, unlocks, weights path); random tag respects unlocks.
- Damage formulas for Street/Flow/Ink; Heavy Line, One-Two, Big Burst, Skyline, Last Stroke, Quick Dry; Ink gain multipliers and room-start Ink clamp; dash tags (Slick Steps, Ghost Step, Double Step).
- Stain stacking/ticks/expiry; Echo Jab pierce + Ricochet wave damage; Aftershock behind-the-player hit; Splat Dash puddle damage/radius/timer; Skyline damage; Thick Skin stacking + unique tag gating; Fresh Coat heal; Ascension enemy scaling + D3 elite backup; rarity price constants.

## E2E coverage (`tests/e2e`, Playwright)

Chromium headless + SwiftShader → `chooseRenderer()` auto-selects Canvas (asserted as renderer type 1). `page.addInitScript` provides a simulated standard-mapping gamepad for controller tests.

### `smoke.spec.ts` (3 tests)
1. Boot → title (wordmark, Start, stats line) → Hideout (8 unlock rows) → Options → How to Play (open, close, Escape closes overlay only) → back; zero console/page errors; renderer type 1.
2. New run: style select (Flow/Ink locked; Street selected) → seed sanitization (`qa-flow-one!` → `QA-FLOW-ONE`) → intro comic (3 panels with RIN/CURATOR) → map → combat via bot → HUD/banner → reroll token flow → reward pick → map state → page reload → Continue Run restores seed/step/tag.
3. Fresh profile has no Continue button; map structure: 3 district columns, 12 map nodes, 1 available (opening skirmish), future nodes disabled, boss future; Abandon requires two clicks and Escape cancels arming.

### `controls.spec.ts` (4 tests)
1. Keyboard: rebind Attack J→U; conflict Swap (Attack=K, Jump=U); conflict Replace (Dash=K, Attack unbound); conflict Cancel keeps old; Esc cancels capture; reset device; reload persistence; Profile B independent from A; active profile + bindings persist; reset whole profile doesn't touch A.
2. Pause: rebind Pause to P; combat: P pauses/resumes; reserved Esc still pauses/resumes; pause → Controls & Options → Back returns to pause overlay and HUD survives resume.
3. Controller (simulated pad): detection status; rebind Attack X→RB; reserved D-pad rejected with message and no binding; conflict Replace (Jump=RB, Attack unbound); reset controller defaults; rebind Attack RB again; Start always pauses and resumes; RB triggers an attack in live combat.
4. Settings: volume sliders, deadzone 0.36, screen-shake and rumble off; values persist across reload; controls screen reflects them.

### `combat.spec.ts` (3 tests)
1. Real-time: spawn wait, HUD/hints, D movement, W depth movement, J attack starts Jab, K jump, L dash, Esc pause freezes sim time by <20 ms, button resume advances sim, avg FPS >45, zero errors, renderer type 1.
2. Remapped combat keys (Attack=U, Dash=O, Pause=P): old J does nothing; U triggers Jab; O consumes dash charge/starts dash; P pauses; pause overlay shows custom binding; Esc resumes.
3. HUD mirrors sim: HP text 100%, `INK 0 / 100`, room type SKIRMISH, wave 1/n, HP bar width 100%, one dash charge.

### `roguelike.spec.ts` (4 tests)
1. Hideout: 30 marks → buy Flow (marks 0, Ink disabled); Flow enabled in style select, Ink still locked; Ascension locked before first win; Flow run starts with 90 HP/90 max HP; with a win recorded, all Ascensions enabled, ASC 3 selectable, description updates, 8 unlocks.
2. Support-heavy route: walks the map choosing every support room in rooms 2/4/6; asserts both Supply and Refuge appear; buys tag + heal in Supply with reduced chroma/prices; tests Refuge rest heal; automated combat nodes produce reward screens with 3 cards; final boss node has HUD boss bar; victory results `COLOR RESTORED`, 7-step path, wins++, marks >15, saved run cleared; results→Hideout shows marks.
3. Defeat by idling in combat (`advanceTime(60s)`) → INKED OUT; results meta updates; saved run cleared; Continue hidden on title. Abandon from map (two-step, Esc cancels arming) → RUN ABANDONED. Abandon from pause (two-step) → RUN ABANDONED, runs incremented.
4. Full bot run (seed `QA-WIN-1`, Street, A0, all unlocks): UI-driven map/reward/shop/refuge choices; `autoPlayCombat` for every fight; expects victory, 7 path entries ending in boss, wins incremented, marks ≥30; Run Again returns to style select with Street selected and Ascension 5 enabled.

## Bot soak & balance evidence

`tools/bot-run.mjs` plays the actual UI (DOM clicks for map/rewards/shop/refuge) and uses `__NEONINK__.autoPlayCombat` (only `stepFixed` + real InputFrames, no state mutation) for combat.

Observed runs (0 console/page errors on all):

| Seed | Style | Asc | Unlocks | Result | Rooms | End HP / Max | Marks |
|---|---|---|---|---|---|---|---|
| QA-WIN-1 | Street | 0 | All | Victory | 7/7 | 120/120 | 41 |
| SOAK-1 | Street | 0 | None | Victory | 7/7 | 128/120* | 41 |
| SOAK-2 | Street | 0 | None | Victory | 7/7 | 80/120* | 41 |
| SOAK-3 | Street | 0 | None | Victory | 7/7 | 103/120* | 41 |
| SOAK-4 | Street | 0 | None | Victory | 7/7 | 93/120* | 41 |
| SOAK-FLOW | Flow | 0 | None | Victory | 7/7 | 133/150* | 41 |
| SOAK-INK | Ink | 0 | None | Victory | 7/7 | 113/120* | 41 |
| SOAK-ASC5 | Street | 5 | All | Victory | 7/7 | 120/120 | 41 |
| SOAK-ASC3 | Flow | 3 | All | Victory | 7/7 | 78/90 | 41 |

\*Max HP exceeds the base 100/90 because Thick Skin (+20 × stacks) was picked during the run. Marks came out to 41 on these runs: 7 rooms × 2 = 14, plus 3 elites defeated × 4 = 12, plus 15 for the win. One earlier policy (always choosing combat even at low HP) died at room 6 on QA-BOT-1; adding "choose Refuge/Supply when HP < 62%" to the bot policy produced wins. This confirms the support-room risk/reward is meaningful.

**Caveat:** the bot has frame-perfect reactions and is not a substitute for human difficulty testing. Manual playtests should check whether room 6 elites and phase 2 Curator feel fair, and whether HP/chroma pacing gives enough healing opportunities.

## Performance verification

- Headless Chromium, 1280×720, SwiftShader software GL:
  - Auto renderer → Canvas (type 1): title ~59.9 fps avg (p95 18.8 ms); combat with 3 enemies ~59.0 fps avg (p95 22.7 ms) over 4–5 s windows.
  - Forced WebGL (`FORCE_WEBGL`): zero errors; software WebGL runs ~34–38 fps. WebGL is intended for hardware GPUs; `sdfShapes: false` removed the worst software-WebGL cost (10→37 fps before Canvas fallback).
- Optimizations applied: all rig parts/backdrops baked once; districts pre-baked at boot; base background hidden once fully lit; SDF shapes disabled; Canvas auto-fallback for software GL; tint guarded; DOM HUD only updated via `refreshHud`; fixed-step sim with catch-up cap; entity cleanup of dead actors after 1.8 s.
- Real-GPU 60 fps is the target but was not measurable in this headless environment; flag for manual check.

## Manual QA checklist

Automated coverage cannot physically press a controller or judge fun. Before shipping a build:

- [ ] Connect a real Xbox-style controller; verify status line says connected; press buttons to wake.
- [ ] Rebind Attack to RB and Jump to A; verify in combat and on the pause hints.
- [ ] Verify rumble on hits/KO with vibration enabled (Chrome/Edge; Firefox may not support `vibrationActuator`).
- [ ] Test stick drift with deadzone 0.10 vs 0.35.
- [ ] Verify Start pause + resume, Esc pause + resume, mapped Pause key.
- [ ] Play a full run on Street and Flow without debug hooks; note difficulty, run length, healing, tags seen, and any unfair-feeling attack.
- [ ] Visually check the WebGL path on a real GPU (hit flash, baked dark back limbs, fades) and Canvas fallback (`window.FORCE_CANVAS = true`).
- [ ] Run `node tools/rig-sheet.mjs` and confirm all seven characters remain identifiable in the silhouette row and readable in idle/move/attack/hurt before accepting any rig or pose change.
- [ ] Try 1280×720, 1920×1080, and a narrow/short window; stage must letterbox and stay aligned.
- [ ] Mute/turn down volumes; confirm music/SFX respect sliders after reload.
- [ ] Refresh mid-combat (returns to prior map snapshot), refresh on reward/shop (prior map snapshot), refresh on map (Continue restores exact map/step/HP/Ink/Chroma/tags).
- [ ] Complete a run, confirm marks added, Hideout purchase, Run Again, and Ascension selection.

## Known gaps / non-goals

- No real hardware controller automation (simulated pad covers logic and UI).
- No automated audio waveform assertions; SFX/music are verified by no-error execution and code inspection.
- No pixel-diff visual regression suite; screenshots are captured for human inspection under `test-results/` and `docs/screenshots/`.
- Cross-browser E2E runs on Chromium only in CI; Firefox/WebKit smoke checks are manual.
- Touch/mobile controls, co-op, and cloud saves are out of v1.0 scope.

## Bug-fix protocol

1. Reproduce with the smallest deterministic test (unit for sim/run/input; Playwright for UI/flow).
2. Fix root cause; keep sim pure and RNG seeded.
3. Add a regression test at the lowest level that fails before and passes after; if a UI flow broke, add/extend an E2E step.
4. Run `npm.cmd test`, `npm.cmd run test:e2e`, `npm.cmd run build`, `npm.cmd run validate`.
5. For visual changes, run `node tools/visual-qa.mjs` and inspect the affected screenshots. For rig/pose changes, run `node tools/rig-sheet.mjs` and review `idle.png`, `idle-silhouette.png`, `move.png`, `attack.png` and `hurt.png`.
6. For combat/balance changes, run at least one `bot-run` soak and `tools/fps.mjs`, then update `docs/combat-design.md` / `PLAN.md` if numbers or results changed.
