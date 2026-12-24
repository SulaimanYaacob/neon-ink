# NEON INK — Test Plan & QA Report (LF2-simple pixel slice + exit & mechanics pass)

## Commands

| Command | Scope | Notes |
|---|---|---|
| `npm.cmd test` | Vitest unit tests (**101** in **6** files) | `tests/unit/**/*.test.ts`, Node environment |
| `npm.cmd run test:e2e` | Playwright E2E (**20** in **4** specs) | Chromium headless; reuses/starts the Vite dev server on :5173. List without running: `npx.cmd playwright test --list` |
| `npm.cmd run build` | Type-check + production build | `tsc --noEmit && vite build` |
| `npm.cmd run validate` | Asset manifest + external-asset check | `tools/validate-assets.mjs`; manifest v1.2.0, 12 entries (8 code-generated groups + 4 external packages/fonts) |
| `node tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll --verbose` | Full-run bot soak through the real UI | Standing soak check; bot emits only InputFrames, then runs into the exit gate on clear |
| `node tools/rig-sheet.mjs test-results/rig-sheet` | Pixel sprite contact sheets | 17 state sheets (`idle`, `move`, `run`, `attack`, `burst`, `jump`, `guard`, `roll`, `pickup`, `parry`, `crit`, `guardBroken`, `broken`, `spawn`, `hurt`, `down`, `getup`), pure-silhouette sheet, 7 close-ups at 3× (needs the dev server on :5173) |
| `node tools/pixel-qa.mjs test-results/pixel-qa` | Pixel gameplay + mechanics QA pass | Title, Move List (top/bottom), item + tag sheets, map, run, double jump, guard/burst, roll, pause, manual pickup prompt/state, bomb slot/throw, blocked pickup, exit gate → reward, guard break, parry + crit, poise-broken lineup sheet; prints CHECK/STEP failures and exits non-zero on errors (needs :5173) |
| `node tools/visual-qa.mjs test-results/visual` | Full UI screenshot pass | All screens; boss flow via `visual-qa-boss.mjs` |
| `node tools/fps.mjs` | Headless title/combat FPS check | Not an optimisation gate for this slice |

Windows PowerShell blocks `npm.ps1` — always use `npm.cmd` / `npx.cmd`.

## Verification snapshot (final, quiet workspace)

- `npm.cmd test` — **101/101 passed, 6 files**: `data-run` 19, `input` 9, `combat` 12, `tags` 14, `lf2` **43** (up from 22), `pixel-art` **4** (new).
- `npx.cmd playwright test --list` — **20 tests in 4 files**: `smoke` 4, `controls` 4, `combat` **8** (up from 4), `roguelike` 4.
- `npx.cmd playwright test --output <private temp dir>` — **20/20 passed** in ~1.5 min (Chromium headless; `combat` 8, `controls` 4, `roguelike` 4 incl. full bot run on `QA-WIN-1`, `smoke` 4). One MP-range assertion in `combat.spec.ts` ("Chroma Wave / Burst" test) was widened to allow for ~2 MP/s passive regen during Playwright's polling round-trip; the cost is still bounded within ±2.5 MP. The suite then passed cleanly.
- `npm.cmd run build` — clean (`tsc --noEmit` + Vite; JS 1,828.67 kB raw / 494.93 kB gzip, CSS 68.01 kB / 12.24 kB gzip).
- `npm.cmd run validate` — **0 problems**; manifest v1.2.0, 12 entries (8 code-generated groups incl. `art-tag-seals`, 4 external packages/fonts), 21 source files with no external asset references.
- **Bot soak (CLI):** `node tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll` — **victory**, screen `results`, **7/7 rooms** (`s0-skirmish`, `s1-skirmish`, `s2-elite`, `s3-skirmish`, `s4-elite`, `s5-elite`, `boss-curator`), 41 kills, HP 56/100, marks 41, zero console/page errors; every combat `ended=true victory=true`.
- **Preview smoke:** `tools/check-preview.mjs` against built `dist/` on :4173 — title + bot-cleared combat → reward, renderer 1, zero errors.
- **FPS:** `tools/fps.mjs` — title 59.99 fps (p95 17.8 ms), 3-enemy combat 60.01 fps (p95 18.5 ms). Not an optimisation gate for this slice.
- **Screenshots/QA sheets:** regenerated and inspected: `rig-sheet` 26 files, `pixel-qa` 27 captures, `visual` 17 captures; 40 images copied into `docs/screenshots/`.

## Unit coverage (`tests/unit`)

### `data-run.test.ts` (19)
RNG determinism/distribution; data integrity (**25 tags: 21 base + 4 unlockable**, including Steady Drip; 3 styles, 8 unlocks, 6 Ascensions; all 4 unlockable tags wired to Hideout unlocks); map invariants/determinism, Supply+Refuge guarantee, encounter generation; run start (HP, **50 starting MP**, rerolls; **75 MP** with Fresh Can), outcomes, rewards, rerolls, shop, refuge, boss/finalize/save validation; Hideout costs; settings/meta sanitization.

### `input.test.ts` (9)
Binding validation + reserved inputs; conflict detection/swap/replace/clear/reset; 3 profiles; gamepad edges, deadzone, D-pad, reserved Start; defaults (arrows, J/K/L; X/A/B); **Defend is held** (not a one-frame edge); capture reporting/cancel; `pollSystemPause`; disabled input.

### `combat.test.ts` (12)
Spawns; 3-hit combo/chain/damage/MP gain/launch; enemy attack → defeat; kill → Chroma; two-wave flow; Ink Burst via Defend + Attack (35 MP, invuln startup, AoE); Second Wind; Tough Hide + Paint Blood; Echo Jab/Aftershock/Splat Roll/Phantom Mark; style derived stats (Flow run/jump/roll/Rising cost, Ink MP/Burst, roll tags); Lingering Color/Chromatic Echo/Vampiric Ink; boss phase 2/adds/victory.

### `tags.test.ts` (14)
Catalog integrity (25 tags, unlock wiring); reward pool/uniques/stacks/unlocks; damage formulas for Street/Flow/Ink; tag modifiers; MP gain multipliers (Overflow + Quick Dry) and room-start clamp; Roll tags (Slick Steps cooldown, Ghost Step i-frames, Double Step zero cooldown); Stain stacks/ticks; Echo Jab/Ricochet; Aftershock; Splat Roll puddle; Skyline; Thick Skin; Fresh Coat; Ascension scaling; prices. (Steady Drip regen stacking is covered in `lf2.test.ts`.)

### `lf2.test.ts` (43 — expanded from 22)
- **LF2 movement: run and double jump (4):** holding a direction 0.35 s starts a faster run and releasing stops it; double-tap right runs immediately and running Attack becomes Streak; one free double jump with landing reset; Flow gets a higher double jump and faster run.
- **LF2 defence: guard and Evade Roll (2):** guard chip only / no launch; Defend + Jump rolls in the held direction with i-frames and cooldown, neutral backsteps.
- **LF2 supers: Defend + direction + Attack (9):** neutral Burst (35 MP, radial, i-frame startup); Right Wave (25 MP, piercing); Left Wave turns and fires left; Up Rising Ink (30 MP, Flow 24, leaping launcher); Down Paint Slam (ground AoE both sides); airborne Paint Slam dive; fresh Defend press clears the stored command direction (no stale Wave on neutral Defend + Attack); insufficient MP emits `noMp` and starts no special; MP economy +3 per clean melee hit and +20 on room clear.
- **Knockdown invulnerability (3):** enemy cannot be damaged/launched/status-hit until standing + 150 ms grace, then hits connect; Chroma Wave passes through a downed enemy unconsumed; player has the same ground-impact → getup → grace immunity.
- **Utility pickups: manual pickup only (5):** items are NOT collected on contact (standing on them does nothing until Attack); blocked items stay on the floor with a reason and Attack falls back to a normal jab; Guard Badge picked up with Attack absorbs the next hit + 0.5 s invulnerability; Chroma Bomb in one slot, second bomb blocked `SLOT FULL`, next Attack throws for 20 dmg + knockdown; leftover items stay on the floor after room clear (no auto-collect) and can still be picked up manually.
- **Gradual MP regeneration + Steady Drip (2):** ~2 MP/s in a live fight, stops once cleared, caps at 100; Steady Drip raises only regeneration, MP-gain tags (Quick Dry, Overflow, Ink style) also scale regen, stacking verified, and hit MP is not boosted by Steady Drip.
- **Perfect Parry → Crit Sweep (6):** fresh Defend tap inside 0.18 s negates a hit with no chip/stagger, recoils the attacker and opens the crit window; holding guard past the window is a normal block, not a parry; holding Defend through a landing or recovery starts guard without arming the parry window (held Defend is a normal chip+stagger block); Attack in the crit window performs Crit Sweep (0 MP, 160 radius AoE, launches, consumes the window, counts combo but no +3 MP); crit window expires after 0.6 s and the next Defend + Attack is a normal super; Crit Sweep takes priority over a held Chroma Bomb (bomb not thrown).
- **Guard stagger and Guard Break (3):** blocked hits fill stagger; at 100 the guard breaks, Rin is stunned/vulnerable and the meter resets; after recovery holding Defend does not auto-guard, a fresh press does; stagger decays slowly only after 1.2 s without blocking, while guarding or not.
- **Defend command direction is live-only (3):** holding Defend after a directional super and releasing the arrow makes the next Attack a neutral Burst; all three directional supers fall back to Burst with Defend held and no arrow (direction held still picks the super); a half-released analog stick (0.4) is neutral.
- **Strong-enemy poise (3):** Gilded and Neon Rusher absorb hits until poise breaks while weak enemies still flinch normally; breaking poise cancels the attack and staggers, further hits cannot extend it, and recovery refills + fortifies; the boss has a large poise pool and phase 2 refills and fortifies it.
- **Cleared-room exit flow (3):** victory does not auto-finish — the exit opens and running to the far-right gate finishes the stage; running to the right edge while enemies are alive does nothing (gate locked); after clearing the player can still run, double jump, roll and pick up items but earns no MP regen.

### `pixel-art.test.ts` (4 — new)
1. Every frame of every variant is an **80×80 cell** with a fully transparent **1 px border** and non-empty art (>40 opaque pixels); includes rim variants for `down`/`getup`.
2. All **seven fighters** have distinct idle silhouettes and all **9 `SPRITE_VARIANTS`** render uniquely.
3. Every enemy has its own attack/break/spawn animation set and strong/shared labels render different art (`dull` vs `gilded` swing, `rusher` vs `neon_rusher` streak); Rin has `crit`, `parry`, `pickup`, `guardBroken`.
4. One unique **24×24 Ink Tag icon per tag (25)**, coverage >180 opaque pixels each, Steady Drip differs from Overflow and Quick Dry.

## E2E coverage (`tests/e2e`, Playwright)

Headless Chromium + SwiftShader auto-selects Phaser Canvas (renderer type 1). Mock standard-mapping gamepad via `page.addInitScript(installMockPad())`. Total **20 tests**.

### `smoke.spec.ts` (4)
1. Boot → title (wordmark, Start, stats) → Hideout (8 rows) → Options → Move List & How to Play overlay (open/close/Esc) → back; zero errors; renderer 1.
2. Arrow-key menu navigation: ArrowDown focuses Start then Move List; Enter opens overlay; overlay shows Chroma Wave / Left/Right / Chroma Bomb; Esc closes; zero errors.
3. New run flow: style select (Flow/Ink locked) → seed sanitize → intro comic 3 panels → map → combat via bot → reroll → reward → map → reload → Continue restores seed/step/tag.
4. Fresh profile has no Continue; map structure 3 columns/12 nodes/1 available/boss future; Abandon two-click with Esc cancel.

### `controls.spec.ts` (4)
1. Keyboard defaults (arrows + J/K/L); rebind Attack→U; conflict Swap Jump→U; conflict Replace Defend→K unbinds Attack; conflict Cancel; Esc cancels capture; reset asserts defaults; persistence; Profile B independent; reset profile.
2. Remapped Pause=P works in combat; Esc always pauses/resumes; pause → Options → back rebuilds pause sheet + HUD survives.
3. Controller: A/X/B defaults; rebind Attack X→RB; reserved D-pad rejected; conflict Replace; reset asserts `{attack:2,jump:0,defend:1,pause:9}`; Start pauses/resumes; RB attacks in live combat.
4. Settings sliders/deadzone/toggles persist across reload.

### `combat.spec.ts` (8)
1. **Real-time LF2 controls:** HUD (RIN/STREET, hints Attack/Jump x2/Defend + super/roll/parry tip, no Dash); ArrowRight/ArrowUp movement; J Jab; K + K = double jump (`doubleJumped`, `airJumpsLeft=0`, then reset); hold L Guard + release; L + ArrowLeft + K Roll; Esc pause freezes sim, Resume button; avg FPS > 45; Canvas fallback; zero errors.
2. **Real-time commands + manual pickups + item slot:** Defend + Right + Attack → Chroma Wave (25 MP, facing right; MP regen accounted for); standing on an Ink Soda does nothing until Attack, then `pickupPrompt` + HUD `PICK UP`/`INK SODA` and Attack raises MP by ~35; spawn Chroma Bomb at reach, Attack picks it up → HUD `CHROMA BOMB` + `THROW BOMB`, next Attack → `item_throw` and slot empties; neutral Defend + Attack → Burst; badge off; zero errors.
3. **Live-only direction in real time:** pick up a soda, Defend + Right + Attack → Chroma Wave, keep Defend held and release Right, next Attack → Ink Burst (35 MP), never a repeated Wave; zero errors.
4. **Stage clear & exit:** `clearRoom()` → `phase='victory'`, `exitOpen=true`, `readyToFinish=false`; banner `STAGE CLEAR`; hint `RUN TO EXIT`; waiting 1.5 s stays in combat (no auto-finish); holding ArrowRight runs right and crossing the gate lands on the reward screen with `.tag-card` visible; zero errors.
5. **Remapped keyboard keys:** Attack=U, Defend=O, Pause=P; old J ignored; U jabs; O guards then releases; hints show U/O; P pauses, pause note shows P; Esc resumes.
6. **Perfect Parry in real time:** waits for a Dull's `dull_swing` to reach `attackT` 330–439 ms, presses/holds L just before impact → `parryCritMs > 0` (≥400), state `guard`, `guardStagger = 0`, HP unchanged, HUD hint contains `CRIT SWEEP READY`; J while still holding L starts `crit_sweep` (not Ink Burst), `parryCritMs = 0`, MP not spent; zero errors.
7. **Blocked pickups (`MP FULL`):** picks up sodas with Attack until MP is exactly 100; spawning a soda at reach yields `pickupPrompt = { kind: 'ink_soda', usable: false, reason: 'MP FULL' }` and HUD `MP FULL - INK SODA`; J performs a normal `jab`, the soda stays on the floor and MP stays 100; zero errors.
8. **HUD bars mirror sim:** HP text, `MP n / 100` with fractional regen (~2/s, >50 and <56 after the opening wait), SKIRMISH, WAVE 1/, portrait visible, `ITEM SLOT`, stagger bar `is-idle`, HP bar 100%, MP rises again over 700 ms; zero errors.

### `roguelike.spec.ts` (4)
1. Hideout purchase Flow → select → 90 HP run; Ascension gate before win; unlock all → Asc 0–5 enabled; Asc 3 description.
2. Support-heavy route: Supply buy tag/heal, Refuge rest/meditate, Fresh Coat, rewards, boss bar, victory → COLOR RESTORED → results → Hideout marks.
3. Defeat idle, abandon from map, abandon from pause → results reports; saved run cleared.
4. Full bot run (`QA-WIN-1`, Street, A0, all unlocks) through real inputs and UI choices → victory 7/7 path ending boss (including running through the exit gate), wins=2, marks ≥30, Run Again → style select with Street selected and Asc 5 enabled.

## Visual QA & tooling artifacts

- `tools/rig-sheet.mjs` — **pass, 26 files, `errors []`**: 17 state sheets across all seven fighters (`idle`, `move`, `run`, `attack`, `burst`, `jump`, `guard`, `roll`, `pickup`, `parry`, `crit`, `guardBroken`, `broken`, `spawn`, `hurt`, `down`, `getup`), `idle-silhouette.png` (+ raw), 7 closeups at 3×; titles read `80x80 CELLS (79x79 ART + 1PX BORDER) - 2X NEAREST`. Non-Rin variants fall back to idle for Rin-only states; `broken` only shows the dazed kneel on strong enemies (Curator got a deeper kneel + planted roller after QA review).
- `tools/pixel-qa.mjs` — **pass, 27 captures, `failures []`, `errors []`**: title; Move List (10 rows, 4 items in a 2-column block, panel 1120×663, no scroll/clipping); item and tag sheets (tag sheet top/mid/bottom, 25 cards); map; idle/run/double-jump/guard (past 180 ms window, stagger bar visible)/burst/roll/pause; manual `ink_soda` prompt → `pickup` state (+35 MP); `chroma_bomb` pickup/held slot → `item_throw`; blocked pickup `HP FULL - PAINT CARTON` (Attack does not consume); run to `CLOSED` gate; `clearRoom()` leaves combat on `victory` with `readyToFinish:false` → open gate + `RUN TO EXIT` hint → real ArrowRight → reward; real-gameplay guard stagger (69) → `guardBroken` (`GUARD BREAK!`, `GUARD BROKEN - RECOVER`); real-gameplay Perfect Parry (`parryCritMs:600`, `CRIT SWEEP READY!`) → `crit_sweep`; Gilded/Neon Rusher/Curator poise-broken lineup sheet. It accumulates `CHECK FAIL` / `STEP FAIL` lines and exits non-zero on tool/page errors.
- `tools/visual-qa.mjs` / `tools/visual-qa-boss.mjs` — **pass, `errors []`, `consoleErrors []`**: full UI flow through title, Hideout, style select, settings keyboard/gamepad, map, combat, reward, Supply, Refuge, boss map/start/fight, results. The bot's combat room ended at `screen:"reward"` through the exit gate.
- `__NEONINK__.showTagSheet()` renders the 25-seal contact sheet (3× colour/silhouette/grayscale, 2× card, 1× chip); `showItemSheet()` renders the 4-item sheet.
- **QA findings fixed before final runs:** simultaneous blocked-hit floaters now sum (`BLOCK n`), labels are de-duplicated/stacked upward and clamped inside the stage; stagger bar label sits on a dark plate; Move List footnote redesigned as three headed cards (MP / DEFEND / POISE & ITEMS); Curator broken pose reads as a kneel; fighting light raised to 0.46 + Dull palette lifted; near-gate hint `CLEAR THE ROOM TO OPEN THE GATE`; reward wipe timing (~0.44 s) covered by waiting 820 ms in QA tools.
- **Screenshots:** 40 images copied into `docs/screenshots/` (title, movelist, items, tag-icons, map, combat, combat-pickup, combat-parry, combat-crit, guard-break, exit-gate, poise-broken, reward, boss, shop, hideout, pause, victory, refuge, roster, roster-silhouette, run, attack-sheet, plus extra gameplay sheets and 7 closeups). Review criteria: 7 distinct silhouettes, readable enemy props/break frames, no missing textures, cell borders clean, tag seals readable at 1×/2×/grayscale — all checked.

## Bot & balance notes

- `node tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll --verbose` remains the standing full-run soak (victory, 7/7 path including the Curator, zero console errors). On clear, the bot runs right into the exit gate to reach the reward/results screen.
- Bot uses neutral Defend + Attack bursts (`moveX/moveY` zeroed) when MP ≥ 35; no dash/dodge/parry/pickup logic. It treats `crit_sweep`, `guardBroken`, `pickup` as non-actionable. Full-run E2E passes in ~25–35 s on a quiet host.
- MP now drifts upward by ~2 MP/s during live fights, so real-time E2E assertions check ranges around costs (e.g., `inkBefore − 26 < ink < inkBefore − 24`) instead of exact integers.
- Enemy opening cooldown stays at 600–700 ms; guard stagger, poise and exit flow add new timing gates (0.45 s exit open delay, 1.2 s stagger decay delay, 1.2 s Guard Break, 2.0–3.5 s fortify) covered by simulation tests.
- Caveat: the bot has frame-perfect reactions and never parries, guards, rolls or picks up items; human difficulty/fun tuning (including the 180 ms parry window, stagger pacing and poise break counts) still requires play-testing.

## Performance

- Not a focus of this pass (design first, optimisation later). Sprite cells, tag icons, backdrops and item icons are baked once at boot; square-particle caps, pooled damage Text and change-gated DOM HUD/hints keep per-frame cost low. The 25 tag icons are lazily drawn once and cached as PNG data URLs.
- Headless Canvas auto-fallback remains in place. Re-run `node tools/fps.mjs` on a quiet host for current figures; the real-time E2E still enforces `avgFps > 45`.

## Manual QA checklist

- [ ] Connect a real Xbox-style controller; confirm detection, D-pad/stick menu navigation + A/B, X/A/B combat, Start pause.
- [ ] On a real pad: tap Defend for Perfect Parry (180 ms window) and confirm it feels achievable; hold Defend + On stick Up/Down/Left/Right + Attack for each super; release the stick to ~40% while holding Defend + Attack and confirm the result is Ink Burst.
- [ ] Rebind Attack→RB and Defend→LB; verify Move List, HUD hints and pause sheet show them live.
- [ ] Verify rumble on hits/KO/guard/parry/guard break/poise break (Chrome/Edge; unsupported browsers no-op).
- [ ] Play a full Street run and a Flow run by hand: run feel, double jump, roll i-frames, guard chip, super reach/cost, MP regen pacing, Steady Drip stacking, item drop rates and wake-up rim readability.
- [ ] Perfect Parry a regular attack, an elite slam, a boss slam and a Spitter glob: confirm no chip/stagger, badge pip still lit, attacker recoil, `CRIT SWEEP READY!` hint, gold floor bracket, and that Attack (with Defend still held) fires Crit Sweep; second Attack follows normal rules; window expiry falls back to normal super rules. Hold Defend through a jump landing / wake-up / Guard Break recovery and confirm the first hit is a normal block (chip + stagger), not a parry.
- [ ] Guard Break: block hits until stagger reaches 100 — chip resolves on the breaking hit, `GUARD BREAK!`, 1.2 s vulnerable stun with full-damage hits, then 0.3 s lock; holding Defend through recovery does not auto-guard; releasing and re-pressing does. Confirm stagger decays only after 1.2 s and releasing guard does not reset it.
- [ ] Strong-enemy poise: Gilded, Neon Rusher and Curator absorb hits with a cyan poise bar (no flinch); break it to see `broken` kneel, `BREAK!`, a cancelled attack and a staggerable window; further hits during the break deal damage only; recovery refills and shows the fortified bar (striped/locked). Confirm Dull/Rusher/Spitter still flinch on every hit. Confirm Curator phase 2 refills and locks poise.
- [ ] Items: stand on each item (no pickup), Attack near it (pickup animation, effect), check blocked states `MP FULL`, `HP FULL`, `BADGE READY`, `SLOT FULL` keep the item on the floor while Attack falls back to a jab; confirm Guard + Attack in combat never grabs an item; confirm pickup works when cleared with or without Defend held; leftover items are forfeited on exit.
- [ ] Exit flow: clear a normal room — gate shows `LOCKED` during the fight, `EXIT >>` + lit gate after clear, banner `STAGE CLEAR` / `RUN RIGHT TO THE EXIT >>`, hints `RUN TO EXIT`; wait (no auto-finish); try attacking/super/dive kick (disabled) while run/double jump/roll/guard/pickup still work and MP does not regenerate; cross the right edge on the ground → 0.44 s wipe → reward. Clear the boss → `CURATOR DOWN` → wipe → results. Die on purpose → 1 s delay → results with no wipe.
- [ ] Confirm enemies cannot be damaged (no flash/spark/knockback) while down/getting up/in grace; the player cannot be hit during own wake grace or roll i-frames.
- [ ] Inspect the 25 tag seals at 1×, 2×, silhouette and grayscale (`showTagSheet()`): archetype shapes and rarity borders distinguishable, each pictogram unique and readable; check reward cards, shop offers, map/reward/results pills and Hideout tag-unlock icons.
- [ ] Inspect enemy identity/attack/break frames via `rig-sheet.mjs` (17 state sheets + silhouette + close-ups): Dull's can mallet, Rusher's forearm blade, Spitter's tank/hose, Gilded's cape/pauldrons, Neon Rusher's long blade, Curator's halo/coat/roller all read clearly.
- [ ] Visually check forced WebGL (`window.FORCE_WEBGL = true`) vs Canvas fallback (hit flash, colors, pickups, exit gate, poise bars).
- [ ] Check Move List and pause sheet fit at 1280×720 without scrolling/clipping; check hints at each priority level.
- [ ] Test 1280×720, 1920×1080, and narrow/short windows for stage scaling alignment.
- [x] Final quiet-workspace verification completed: `npm.cmd run build`, `npm.cmd run validate`, `npx.cmd playwright test --output <private temp dir>` (20/20), `node tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll` (victory 7/7), `node tools/rig-sheet.mjs`, `node tools/pixel-qa.mjs` (27 checks, `failures []`), `node tools/visual-qa.mjs`, `node tools/visual-qa-boss.mjs`, `tools/check-preview.mjs`, `tools/fps.mjs`; 40 captures copied into `docs/screenshots/`.
- [ ] Run `node tools/fps.mjs` later when optimisation becomes a goal.

## Known gaps

- No real-hardware controller automation (mock pad covers logic/UI); parry timing feel needs human play.
- E2E is Chromium-only; the 20/20 pass was run headless on SwiftShader/Canvas only. Running E2E while other processes edit `src/` or clean `test-results/` causes Vite HMR reloads / artifact collisions — run the suite on a quiet workspace and pass `--output <private temp dir>` (default Playwright output dir is `test-results/`).
- No audio waveform assertions (verified by error-free execution). No pixel-diff regression; contact sheets/screenshots are human-reviewed.
- `docs/screenshots/*.png` and the QA sheets under `test-results/` are snapshots of the current build; re-run `node tools/rig-sheet.mjs`, `node tools/pixel-qa.mjs` and the two `visual-qa` scripts after any pixel/UI change, and copy the selected captures into `docs/screenshots/`.
- Training dummy room, run-level item inventory / Supply item offers, a dedicated retro audio pass and performance optimisation are future slices.
