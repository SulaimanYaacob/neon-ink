# NEON INK — Test Plan & QA Report (Pixel LF2 slice)

## Commands

| Command | Scope | Notes |
|---|---|---|
| `npm.cmd test` | Vitest unit tests (76) | `tests/unit/**/*.test.ts`, Node environment |
| `npm.cmd run test:e2e` | Playwright E2E (16) | Chromium headless; auto-starts/reuses Vite dev server on 5173 |
| `npm.cmd run build` | Type-check + production build | `tsc --noEmit && vite build` |
| `npm.cmd run validate` | Asset manifest + external-asset check | `tools/validate-assets.mjs` |
| `node tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll --verbose` | Full-run bot soak through real UI | Bot emits only InputFrames |
| `node tools/rig-sheet.mjs test-results/rig-sheet` | Pixel sprite contact sheets | 10 state sheets, silhouette, 3× close-ups |
| `node tools/pixel-qa.mjs test-results/pixel-qa` | Pixel gameplay visual QA | Title, Move List, item sheet, map, run, double jump, guard, burst, roll, pause, pickup, bomb throw |
| `node tools/visual-qa.mjs test-results/visual` | Full UI screenshot pass + boss/results | All screens |
| `node tools/fps.mjs` | Headless title/combat FPS check | Not an optimisation gate for this slice |

Windows PowerShell blocks `npm.ps1` — always use `npm.cmd`.

## Unit coverage (`tests/unit`)

### `data-run.test.ts` (19)
RNG determinism/distribution; data integrity (24 tags, 3 styles, 8 unlocks, 6 Ascensions); map invariants/determinism, Supply+Refuge guarantee, encounter generation; run start (HP, **50 starting MP**, rerolls; **75 MP** with Fresh Can), outcomes, rewards, rerolls, shop, refuge, boss/finalize/save validation; Hideout costs; settings/meta sanitization.

### `input.test.ts` (9)
Binding validation + reserved inputs; conflict detection/swap/replace/clear/reset; 3 profiles; gamepad edges, deadzone, D-pad, reserved Start; **new defaults** (arrows, J/K/L; X/A/B); **Defend is held** (not a one-frame edge); capture reporting/cancel; `pollSystemPause`; disabled input.

### `combat.test.ts` (12)
Spawns; 3-hit combo/chain/damage/MP gain/launch; enemy attack → defeat; kill → Chroma; two-wave flow; **Ink Burst via Defend + Attack** (35 MP, invuln startup, AoE); Second Wind; Tough Hide + Paint Blood; Echo Jab/Aftershock/Splat Roll/Phantom Mark; style derived stats (Flow run/jump/roll/Rising cost, Ink MP/Burst, roll tags); Lingering Color/Chromatic Echo/Vampiric Ink; boss phase 2/adds/victory.

### `tags.test.ts` (14)
Catalog integrity; reward pool/uniques/stacks/unlocks; damage formulas for Street/Flow/Ink; tag modifiers; **MP gain multipliers** (+3 per hit × multipliers) and room-start clamp; **Roll tags** (Slick Steps cooldown, Ghost Step i-frames, Double Step zero cooldown/reuse); Stain; Echo Jab/Ricochet; Aftershock; Splat Roll puddle; Skyline; Thick Skin; Fresh Coat; Ascension scaling; prices.

### `lf2.test.ts` (22 — new in this slice)
- **Movement:** hold-to-run distance/state; double-tap run → Streak damage; one free double jump with reset on landing; Flow higher/faster than Street.
- **Defence:** Guard chip 20% / no launch / release drops guard; Roll i-frames, cooldown gate, directional travel, neutral backstep.
- **Supers:** Burst 35 MP; Chroma Wave 25 MP pierces two enemies; Defend + Left turns and fires left; Rising 30 MP (Flow 24) launches + leaping `z>0`; Paint Slam ground hits both sides; air Paint Slam dives and hits; fresh Defend resets stored direction (neutral after directional → Burst); insufficient MP emits `noMp` and starts no attack; MP economy +3 hit / +20 clear.
- **Knockdown invulnerability:** enemy down → getup → wake grace rejects direct/launch hits and status, no events, survives exactly ≥150 ms after standing then takes damage again; Chroma Wave passes through a downed enemy without being consumed; player wake immunity holds.
- **Utility pickups:** Ink Soda +35 capped 100; Paint Carton +30 HP; Guard Badge absorbs next hit fully + ~500 ms invulnerability then next hit lands; Chroma Bomb stored in one slot (second stays on floor), next Attack becomes Throw, 20 dmg + knockdown; leftover pickups auto-collected on clear with +20 MP.

## E2E coverage (`tests/e2e`, Playwright)

Headless Chromium + SwiftShader auto-selects Phaser Canvas (renderer type 1). Mock standard-mapping gamepad via `page.addInitScript(installMockPad())`.

### `smoke.spec.ts` (4)
1. Boot → title (wordmark, Start, stats) → Hideout (8 rows) → Options → Move List & How to Play overlay (open/close/Esc) → back; zero errors; renderer 1.
2. **Arrow-key menu navigation:** ArrowDown focuses Start then Move List; Enter opens overlay; overlay shows CHROMA WAVE / LEFT/RIGHT / CHROMA BOMB; Esc closes; zero errors.
3. New run flow: style select (Flow/Ink locked) → seed sanitize → intro comic 3 panels → map → combat via bot → reroll → reward → map → reload → Continue restores seed/step/tag.
4. Fresh profile has no Continue; map structure 3 columns/12 nodes/1 available/boss future; Abandon two-click with Esc cancel.

### `controls.spec.ts` (4)
1. Keyboard defaults (arrows + J/K/L); rebind Attack→U; conflict Swap Jump→U; conflict Replace Defend→K unbinds Attack; conflict Cancel; Esc cancels capture; reset device asserts full new defaults; persistence; Profile B independent; reset profile.
2. Remapped Pause=P works in combat; Esc always pauses/resumes; pause → Options → back rebuilds pause sheet + HUD survives.
3. Controller: A/X/B defaults; rebind Attack X→RB; reserved D-pad rejected; conflict Replace; reset asserts `{attack:2,jump:0,defend:1,pause:9}`; Start pauses/resumes; RB attacks in live combat.
4. Settings sliders/deadzone/toggles persist across reload.

### `combat.spec.ts` (4)
1. **Real-time LF2 controls:** HUD (RIN/STREET, hints Attack/Defend/SUPERS, no Dash); ArrowRight/ArrowUp movement; J Jab; K + K = double jump (`doubleJumped`, `airJumpsLeft=0`, then reset); hold L Guard + release; L + ArrowLeft + K Roll; Esc pause freezes sim, Resume button; avg FPS > 45; Canvas fallback; zero errors.
2. **Real-time commands + items:** Defend + Right + Attack → Chroma Wave (50→25 MP, facing right); spawn Ink Soda (+35 → 60 MP, HUD text); spawn Chroma Bomb → HUD `CHROMA BOMB` + `THROW BOMB` hint; J → `item_throw` and slot empties; neutral Defend + Attack → Burst (60→25 MP); badge off; zero errors.
3. Remapped Attack=U / Defend=O / Pause=P: old J ignored; U jabs; O guards then release; hints show U/O; P pauses, pause note shows P; Esc resumes.
4. HUD mirrors sim: HP, `MP 50 / 100`, SKIRMISH, WAVE 1, portrait image, empty item slot, HP bar 100%.

### `roguelike.spec.ts` (4)
1. Hideout purchase Flow → select → 90 HP run; Ascension gate before win; unlock all → Asc 0–5 enabled; Asc 3 description.
2. Support-heavy route: Supply buy tag/heal, Refuge rest/meditate, rewards, boss bar, victory → COLOR RESTORED → results → Hideout marks.
3. Defeat idle, abandon from map, abandon from pause → results reports; saved run cleared.
4. **Full bot run** (`QA-WIN-1`, Street, A0, all unlocks) through real inputs and UI choices → victory 7/7 path ending boss, wins=2, marks ≥30, Run Again → style select with Street selected and Asc 5 enabled.

## Visual QA artifacts

- `tools/rig-sheet.mjs`: `idle.png`, `move.png`, `run.png`, `attack.png`, `burst.png`, `jump.png`, `guard.png`, `roll.png`, `down.png`, `hurt.png`, `idle-silhouette.png`, `closeup-<fighter>.png` — reviewed: all 7 identities remain distinct in silhouette; down frames show pale-blue rim; no missing textures (non-Rin variants fall back to idle for Rin-only preview states).
- `tools/pixel-qa.mjs`: 15 screenshots including item sheet and pause sheet. Reviewed.
- `tools/visual-qa.mjs`: full flow through title, Hideout, style select, settings keyboard/gamepad, map, combat actions, reward, Supply, Refuge, boss map/start/fight, results. Zero errors.

## Bot & balance notes

- `tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll --verbose`: victory, 7/7 path including boss, zero console errors after the LF2 rewrite.
- Bot uses neutral Defend + Attack bursts when MP ≥35 and a vulnerable enemy is within Burst radius; no dash logic remains. Full-run E2E passes in ~25–35 s.
- Enemy opening cooldown raised to 600–700 ms after observing a near-side Rusher landing a hit during the room banner in QA captures; re-verified all tests and bot run.
- Caveat: bot has frame-perfect reactions; human difficulty/fun tuning still required.

## Performance

- Not a focus of this pass (per direction: design first, optimisation later). Player/sprite/backdrop grids remain lightweight: baked textures, square-particle caps, pooled damage Text, DOM HUD only updated on change.
- Headless Canvas auto-fallback remains in place. Re-run `node tools/fps.mjs` on a quiet host for current absolute figures; the real-time E2E still enforces `avgFps > 45`.

## Manual QA checklist

- [ ] Connect a real Xbox-style controller; confirm detection, D-pad/stick menu navigation + A/B, X/A/B combat, Start pause.
- [ ] Rebind Attack→RB and Defend→LB; verify Move List, HUD hints and pause sheet show them live.
- [ ] Verify rumble on hits/KO/guard (Chrome/Edge; unsupported browsers no-op).
- [ ] Play a full Street run and a Flow run by hand: check run feel, double jump, roll i-frames, guard chip, each super's reach/cost, MP pacing, item drops and wake-up rim readability.
- [ ] Confirm enemies cannot be damaged (no flash/spark/knockback) while down/getting up/grace.
- [ ] Confirm the player cannot be hit during own wake grace or roll i-frames.
- [ ] Visually check forced WebGL (`window.FORCE_WEBGL = true`) vs Canvas fallback (hit flash, colors, pickups).
- [ ] Run `node tools/rig-sheet.mjs` after any pixel/pose change; re-check silhouettes and down/rim frames.
- [ ] Run `tools/pixel-qa.mjs` + `tools/visual-qa.mjs`; inspect item sheet in grayscale/silhouette.
- [ ] Test 1280×720, 1920×1080, and narrow/short windows for stage scaling alignment.
- [ ] Run `node tools/fps.mjs` later when optimisation becomes a goal.

## Known gaps

- No real-hardware controller automation (mock pad covers logic/UI).
- No audio waveform assertions (verified by error-free execution).
- No pixel-diff regression; contact sheets/screenshots are human-reviewed.
- Chromium-only E2E.
- Training room, tag pictograms, item inventory across rooms, dedicated audio pass and optimisation are future slices.
