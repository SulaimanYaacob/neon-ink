# Build log — 2026-12-24 — LF2 80×80 cells, exit gate, manual pickups, parry/crit, guard break, poise, 25 tag seals

Builds on commit `f9384da` (LF2-simple pixel slice). This pass keeps the three-button LF2 grammar and roguelike run, and adds the LF2 stage-end loop, hand-picked items, a real MP economy with regeneration, defensive layers (Perfect Parry → Crit Sweep, Guard Stagger / Guard Break, strong-enemy poise), exact live-only super direction, and pictogram seals for every Ink Tag. No new dependencies or external assets (still Phaser 4.3 + Silkscreen/Sora/Manrope).

## What changed

### 1. LF2 80×80 sprite cells (`src/game/pixelChars.ts`, `tests/unit/pixel-art.test.ts`)
- `PIXEL_W = 80`, `PIXEL_H = 80`, `PIXEL_GX = 40`, `PIXEL_GY = 77`, `PIXEL_ORIGIN_Y = PIXEL_GY / PIXEL_H`; 79×79 usable art inside a **1 px transparent safety border** enforced on every rendered frame by `enforceCellBorder()` (after `flip`/`roll` rotation); 2× nearest-neighbour export (`PX = 2` → 160×160 textures); shared ground anchor for all variants; drawn right-facing, flipped in engine.
- New animations: `spawn` 3, `parry` 2, `crit` 5, `pickup` 4, `guardBroken` 3, `broken` 2. Existing frames retained. `SPRITE_VARIANTS` = 9 (Rin, Rin Flow, Rin Ink, Dull, Rusher, Spitter, Gilded, Neon Rusher, Curator).
- New `tests/unit/pixel-art.test.ts` (4 tests): every frame is 80×80 with a clear 1 px border and >40 opaque interior pixels; 7 distinct idle silhouettes and 9 unique variants; per-enemy attack/break/spawn anims with different art for shared labels; 25 unique 24×24 tag icons.

### 2. Enemy rebuild / identity (`src/game/pixelChars.ts`, `src/game/GameScene.ts`)
- Dull = squat hooded bruiser with paint-can mallet (`drawCanMallet`), slow overhead two-hand swing.
- Rusher = wiry sprinter with short forearm blade (`drawArmBlade(..., false)`), low shoulder lunge.
- Spitter = hunched masked lobber with tank + hose (`drawTank`, `drawHose`), underhand lob.
- Gilded = armoured elite with cape (`drawCape`), big pauldrons/gauntlets, short two-fist ground slam; `broken` frames on poise break.
- Neon Rusher = tall ribbon-scarf duelist with long neon blade (`drawArmBlade(..., true)`), upright cross slash; `broken` frames.
- Curator = halo (`drawHalo`), coat tails (`drawCoatTails`), giant roller (`drawRoller`), `phase` state, `broken` frames.
- Regular Dull/Rusher/Spitter keep responsive flinch. No palette-swap enemies.

### 3. Stage clear / exit flow (`src/game/combat.ts`, `src/app.ts`, `src/game/GameScene.ts`, `src/pixel.css`, `index.html`, `src/game/bot.ts`)
- `onVictory()` on last-wave/boss death: `phase = 'victory'`, `exitOpen = true`, `exitOpenMs = 0`, `exitReached = false`, `finishTimerMs = 0`, +20 MP, enemy blasts removed, guard/parry/stagger reset, player guard states → idle, leftover pickups left on the floor. No victory auto-finish timer.
- `updateCleared()`: move/run/double jump/roll/guard/pickup allowed; attacks/supers/dive kick/throw/crit disabled; no MP regen. Gate live after `EXIT_OPEN_DELAY_MS = 450`; crossing `EXIT_TRIGGER_X = ARENA_MAX_X − 8` (1210) on the ground (`z ≤ 20`) sets `exitReached` and emits `stageExit`. `readyToFinish` = defeat timer done OR `victory && exitReached`.
- Canvas gate (`drawExitGate`) with `LOCKED` → `EXIT >>` label, lit doorway + chevrons + threshold lane; DOM banner `STAGE CLEAR` + `RUN RIGHT TO THE EXIT >>` (boss: `CURATOR DOWN`), hint `RUN TO EXIT`, `exit_open` sound. `finishCombat()` plays the 0.44 s 7-step `#stage-wipe` CSS animation on victory, then reward (normal) or results (boss); defeat still auto-finishes after 1 s. Leftover items are forfeited on exit.
- Bot runs right into the exit gate when `phase === 'victory'`.

### 4. Manual item pickups (`src/game/combat.ts`, `src/app.ts`, `src/game/GameScene.ts`)
- No touch pickup and no clear vacuum. `pickupPrompt()` = nearest landed pickup inside `ITEM_DEFS[kind].pickupRadius` (46; 48 bomb) for a grounded living Rin (`dist = hypot(dx, dy×1.3)`), with `usable` + reason.
- Attack in idle/move/run near a usable item calls `tryPickup()` before attacking: state `pickup` for `PICKUP_MS = 180`, buffers cleared, item removed immediately, effect applied, `pickupStart` + `pickup` events. Holding Defend in combat never picks up (Defend + Attack remains a command); when cleared, guard + Attack does pick up. Blocked reasons: `MP FULL`, `HP FULL`, `BADGE READY`, `SLOT FULL`; blocked items stay on the floor and Attack falls back to jab/throw/nothing.
- Effects unchanged: Ink Soda +35 MP, Paint Carton +30 HP, Guard Badge absorb + 500 ms invuln, Chroma Bomb fills the one slot and the next Attack throws it (20 dmg + knockdown, radius 70, 440 ms). +20 MP clear bonus unchanged.
- World highlight: pulsing corner brackets on the prompt-selected item (yellow usable / red blocked); HUD prompt/blocked hint via live Attack key.

### 5. MP regen + Steady Drip (`src/game/combat.ts`, `src/game/data.ts`, `src/game/pixelTags.ts`, `tests/unit/lf2.test.ts`, `tests/unit/data-run.test.ts`)
- `MP_REGEN_BASE = 2` MP/s, fractional, cap 100, only in `tickGlobalTimers` while `phase === 'fighting'`, alive, outside hitstop/pause/cleared/defeat. `mpRegenRate() = 2 × inkGainMul() × (1 + 0.4 × steady_drip)`; `inkGainMul = (1 + 0.25 Ink) × (1 + 0.2 quick_dry) × (1 + 0.15 overflow)`.
- Discrete gains unchanged (+3 × mul direct melee hits, +10 × mul Phantom Mark, +20 room clear, +35 soda, 50 start + room-start bonuses). Crit Sweep gives no +3 MP.
- New common Ink tag `steady_drip` ("MP regeneration +40% per stack", stackable ×2, base pool). Tags now 25 = 21 base + 4 unlockable; bot-run `preferredTags`/`defensive` lists include it.

### 6. Perfect Parry → Crit Sweep (`src/game/combat.ts`, `src/app.ts`, `src/game/GameScene.ts`, `src/core/audio.ts`)
- `PARRY_WINDOW_MS = 180`. `stepFixed` records `defendEdge = input.defend && !prevDefend`; `startGuard()` sets `guardFreshMs = defendEdge ? 180 : 0` only when entering guard from non-guard. Holding guard never re-arms; holding Defend through landing/getup/recovery/Guard Break starts guard without a parry window (added after the first implementation, with a regression test).
- Hit in `hitPlayer` while `state === 'guard' && guardFreshMs > 0` → `resolveParry()`: no chip/stagger, badge untouched, `guardFreshMs = 0`, `parryCritMs = 600`, `invulnMs ≥ 250`, hitstop 50–70 ms, `parry` event; attacker attack cancelled, `hurt` recoil 450 ms regular / 250 ms elite / 200 ms boss; strong enemy −6 poise (floor 1, only if not fortified; parry never breaks poise).
- Attack in idle/move/run/guard with `parryCritMs > 0` starts `crit_sweep` (110/130/300, 0 MP, `CRIT_RADIUS = 160`, `24 × outMul`, launch hitstun 520 / kb 360 / launchVz 480, poise 38, counts combo, no direct +3 MP) ahead of super/bomb throw/pickup, even while holding Defend. One crit per parry; expiry falls back to normal rules.
- FX/sound: parry sparks + rings + `PARRY!` + flash/shake + `parry`; crit `CRIT SWEEP`/`CRIT SWEEP READY!` hint, gold floor bracket, triple rings + flash + shake + `crit`; 5-frame `crit` animation.

### 7. Guard stagger / Guard Break (`src/game/combat.ts`, `src/app.ts`, `src/pixel.css`)
- `GUARD_STAGGER_MAX = 100`, `GUARD_BREAK_MS = 1200`, `GUARD_REGUARD_LOCK_MS = 300`, `GUARD_STAGGER_DECAY_DELAY_MS = 1200`, `GUARD_STAGGER_DECAY_PER_S = 15`.
- Blocked hits still chip 20% (Tough Hide floor 0.5, min 1), then add stagger from `ENEMY_ATTACK_STAGGER` (dull_swing 22, rusher_dash 24, gilded_slam 34, neon_dash 28, boss_slam 45, boss_sweep 32, boss_charge 38), globs 14, rain 10; unlisted regular melee `max(12, round(enemyDmg × 1.4 + launch?6:0))`; `hitPlayer` default `max(10, round(raw × 1.1 + launch?6:0))`. Quiet 1.2 s, then 15/s decay; never resets on guard release; parry adds none.
- At 100: chip resolves, then `breakGuard()` → `guardBroken` 1200 ms (no actions/i-frames, hits are normal full-damage hits, stagger 0, `guardBreak` event). Recovery: 300 ms `guardLockMs`, `needDefendRelease` if Defend still held (no auto-guard), 80 ms invuln, `guardRecover`.
- Guard Badge does not stop stagger while guarding and still triggers on unguarded hits during the break. HUD stagger bar hidden until guarding/stagger > 0; red ≥70 or broken; `GUARD BREAK!` label.

### 8. Defend super direction fix (`src/game/combat.ts`, `src/game/bot.ts`)
- Removed `defendDirX/Y` and any stored direction. `commandDir(input)` reads only the current frame: Up (`moveY < -0.5`) > Down (`> 0.5`) > Left/Right (`|moveX| > 0.5`) > neutral. `buffered.defendMs = 200` only bridges same-beat commands. Half-released analog (0.4) = neutral Burst. Bot panic bursts zero move axes.

### 9. Strong-enemy poise (`src/game/combat.ts`, `src/game/GameScene.ts`, `src/app.ts`)
- `ENEMY_POISE`: gilded 70 / 900 / 2000 / 1500 / 25; neon_rusher 50 / 700 / 1500 / 1500 / 20; curator 140 / 1100 / 3500 / 2000 / 30 (max / breakMs / fortifyMs / regenDelayMs / regenPerS). Regular enemies have no poise.
- `POISE_DAMAGE`: jab 4, cross 5, finisher 12, divekick 10, streak 8, burst 24, wave 8, bolt 4, rising 16, slam 24, bomb 20, crit 38, shock 8, puddle 4, zone 2, stain/thorns 0.
- In `hitEnemy` after damage/death/boss-phase: fortified or poise > 0 → damage/status only, `poiseHit`, return; poise reaches 0 → `poiseBreak`, attack cancelled, that hit applies its normal flinch/launch with `breakMs` for hurt (launched goes through normal knockdown); already broken → damage only, no extension/refresh. Recovery from hurt end/getup end/idle safety refills poise, fortifies and resets regen delay. Regen after delay when below max and not fortified. Boss phase 2 (≤50% HP) refills poise and fortifies 3500 ms (plus `phase` 900 ms, invuln 950 ms, two Dull adds).
- Strong enemy `hurt` at poise 0 renders `broken` (2 frames); `spawn` state renders `spawn` (3 frames). UI: cyan poise strip under elite HP bars (pulsing paper/slate fortified, empty broken); boss DOM poise bar (`POISE`, `POISE LOCKED`, `POISE BROKEN`, striped paper / yellow border). Base HP/pushbox numbers unchanged.

### 10. 25 Ink Tag seals (`src/game/pixelTags.ts`, `src/app.ts`)
- 24×24 logical-px seals: archetype plates (Fists chamfered octagon, Flow circle, Ink clipped tag plate with eyelet, Grit shield), 2 px rarity border (common cyan, rare gold, epic rose), dark archetype plate, 1 px ink outline, unique effect pictogram + palette per tag.
- `drawTagIcon(id)` (cached), `tagIconDataUrl(id, scale = 2)` (2× = 48 px cards, 1× = 24 px chips), `allTagIconIds()`. Wired into `tagCardHtml` (reward & shop cards), `miniTagHtml` pills (map/reward/results), shop offer icons, Hideout tag-unlock icon. Debug `showTagSheet()` renders 25 cards at 3× colour/silhouette/grayscale + 2× card + 1× chip.

### 11. HUD / UI / audio / hooks (`src/app.ts`, `src/game/GameScene.ts`, `src/pixel.css`, `src/core/audio.ts`, `index.html`)
- Hint priority: cleared `RUN TO EXIT` (+pickup prompt) → `GUARD BROKEN - RECOVER` → `CRIT SWEEP READY!` → pickup prompt (yellow usable / red blocked) → `THROW BOMB` → compact default (`Attack`, `Jump x2`, `Defend` + supers/roll/parry tip). Rebuilt only when `data-key` changes.
- Guard Stagger bar, boss poise bar; Move List & How to Play rewritten (10 move rows incl. Perfect Parry / Crit Sweep, run/jump/exit section, utility items in left column, MP regen / Steady Drip / poise / guard break notes, compacted for 720p); pause sheet generated from the same rows; title showcase uses the 80×80 cells at 2× extra scale; `rigLineup` supports `pickup | parry | crit | guardBroken | broken | spawn` in addition to earlier states.
- New procedural SFX: `parry`, `crit`, `guard_break`, `poise_break`, `exit_open`. `index.html` gained `#stage-wipe`; pixel.css adds `stageWipe` 0.44 s steps(7), stagger/poise bar styles, pickup/go/crit hints.
- Debug hooks added: `clearRoom()`, `showTagSheet()`, `enemyStrike()`, `spawnEnemy()`, `strikeEnemy()`; `rigLineup` new states; `getState` exposes exit/pickup/guard/parry/regen/poise fields.

### 12. Tests, QA tooling, docs
- `tests/unit/lf2.test.ts` expanded 22 → 43 tests (manual pickups, regen + Steady Drip, parry→crit incl. held-Defend-through-landing/recovery, guard stagger/break, live-only direction incl. 0.4 analog, strong-enemy poise, cleared exit flow). `tests/e2e/combat.spec.ts` expanded 4 → 8 tests (exit gate → reward, live-only direction, real-time Perfect Parry → Crit Sweep, blocked pickup `MP FULL`). `data-run`/`tags`/`combat` tests updated for 25 tags. New `tests/unit/pixel-art.test.ts` (4).
- `tools/rig-sheet.mjs` updated (17 `rigLineup` state sheets, silhouette sheet, 7 close-ups at 3×); `tools/pixel-qa.mjs` updated (Move List top/bottom, item + tag sheets, manual pickup prompt/state, bomb throw, blocked pickup, exit gate → reward, guard break, parry + crit, poise-broken sheet, CHECK/STEP failure reporting); `tools/bot-run.mjs` and `tests/e2e/roguelike.spec.ts` gained `steady_drip` in preferred/defensive tag lists and victory reporting.
- Docs refreshed: `README.md`, `PLAN.md`, `AGENTS.md`, `CREDITS.md`, `docs/art-bible.md`, `docs/combat-design.md`, `docs/test-plan.md`, `public/assets/manifest.json` (v1.2.0, new `art-tag-seals` group, updated fighter/VFX/SFX/UI descriptions), `index.html` meta description. This log added. `.logs/2026-12-24-pixel-lf2-slice.md` and `feedback.txt` untouched.

## Decisions worth remembering

- **Parry needs a Defend edge, not just a guard state.** `guardFreshMs` is armed only on `defendEdge` in `startGuard()`, so holding Defend through landings, recovery frames or Guard Break never yields a parry. This closed a hole where holding Defend through landing/knockback recovery auto-armed the 180 ms window.
- **Stagger fallbacks:** documented as implemented: `ENEMY_ATTACK_STAGGER` covers all mapped enemy attacks; unlisted regular melee uses `max(12, round(enemyDamage × 1.4 + (launch ? 6 : 0)))`, while `hitPlayer`'s generic default (when `opts.stagger` is omitted) is `max(10, round(rawDamage × 1.1 + (launch ? 6 : 0)))`.
- **Poise before armour.** `hitEnemy` resolves poise before the `armor` flag, so strong enemies are effectively armoured until their poise breaks; the breaking hit overrides armour. Fortified poise cannot drop at all (hits deal HP damage + status + hitstop, then return).
- **Special on clear.** Player-owned blasts/projectiles may still be stepped in `updateCleared`, but `hitEnemy` rejects everything outside `phase === 'fighting'` and enemy blasts are filtered in `onVictory`, so no post-clear damage occurs.
- **Guard Badge ordering:** parry → guard block → Guard Badge → normal hit. Badge is never consumed by a parried or blocked hit, does not reduce stagger, and can absorb one hit during `guardBroken`.
- **Tag seals:** one `drawSymbol()` case per tag id; the unit test requires exact id coverage (`allTagIconIds()` equals `TAGS` ids). Adding a 26th tag without a pictogram fails `pixel-art.test.ts`.
- **`heldItem` is per sim.** MP/HP carry between rooms via `CombatSummary`; a held Chroma Bomb and floor pickups do not.

## Verification (final, quiet workspace)

- **Unit:** `npm.cmd test` — **101/101 passed, 6 files** (`data-run` 19, `input` 9, `combat` 12, `tags` 14, `lf2` 43, `pixel-art` 4).
- **E2E list:** `npx.cmd playwright test --list` — **20 tests in 4 files** (`smoke` 4, `controls` 4, `combat` 8, `roguelike` 4).
- **E2E run:** `npx.cmd playwright test --output <private temp dir>` — **20/20 passed** in ~1.5 min (Chromium headless; `combat` 8 incl. real-time Perfect Parry → Crit Sweep, blocked pickup `MP FULL`, stage-clear exit gate → reward, live-only direction; `controls` 4; `roguelike` 4 incl. full bot run on `QA-WIN-1` through the exit gate; `smoke` 4). A flaky MP-range assertion in the `combat` Wave/Burst test was widened to allow passive regen during Playwright's polling round-trip (±2.5 MP around the 25/35 MP costs); no product code changed for it.
- **Build:** `npm.cmd run build` — clean (`tsc --noEmit` + Vite; JS 1,828.67 kB raw / 494.93 kB gzip, CSS 68.01 kB / 12.24 kB gzip).
- **Validate:** `npm.cmd run validate` — **0 problems**: manifest v1.2.0, 12 entries, 8 code-generated groups (incl. `art-tag-seals`), 4 external packages/fonts (Phaser 4.3.0, Silkscreen 5.3.1, Sora 5.3.1, Manrope 5.3.2), 21 source files with no external asset references.
- **Bot soak:** `node tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll` — **victory**, screen `results`, **7/7 rooms** (`s0-skirmish`, `s1-skirmish`, `s2-elite`, `s3-skirmish`, `s4-elite`, `s5-elite`, `boss-curator`), 41 kills, HP 56/100, marks 41, zero console/page errors; every combat `ended=true victory=true`. The bot runs right into the exit gate on every clear.
- **Preview smoke:** `tools/check-preview.mjs` against built `dist/` on :4173 — title + bot-cleared combat → reward, renderer 1 (Canvas fallback), zero errors.
- **FPS:** `tools/fps.mjs` — title 59.99 fps (p95 17.8 ms), 3-enemy combat 60.01 fps (p95 18.5 ms); not an optimisation gate.
- **Visual QA:** `tools/rig-sheet.mjs` → **26 files, `errors []`** (17 states incl. pickup/parry/crit/guardBroken/broken/spawn/getup, silhouette + raw, 7 closeups at 3×); `tools/pixel-qa.mjs` → **27 captures, `failures []`, `errors []`** (self-checks Move List fit 1120×663, pause fit 643/643, manual pickups, blocked prompt, closed/open gate, run-to-exit → reward, guard stagger 69 → guard break, parry → crit sweep, poise-broken lineup); `tools/visual-qa.mjs` + `tools/visual-qa-boss.mjs` → full flow incl. boss and results, zero errors.
- **QA findings fixed before final runs:** simultaneous blocked-hit floaters now sum into `BLOCK n`, labels de-duplicate and stack upward, and every floater is clamped inside 1280×720; stagger bar label sits on a dark plate for contrast; Move List footnote is three headed cards (MP / DEFEND / POISE & ITEMS) so text does not wrap across columns; Curator's `broken` pose is a deeper kneel with planted roller; fighting light raised to 0.46 and Dull's palette lifted for dark-stage contrast; near-gate hint `CLEAR THE ROOM TO OPEN THE GATE`; Dull's can-mallet is a hard rectangle and Spitter's hose draws over the torso.
- **Screenshots:** 40 images copied into `docs/screenshots/` (new: `tag-icons`, `combat-pickup`, `combat-pickup-state`, `combat-parry`, `combat-crit`, `guard-break`, `exit-locked`, `exit-gate`, `poise-broken`, `hideout`, `shop`, `combat-guard`, `combat-run`, `crit-sheet`, `parry-sheet`, `guard-broken-sheet`, 5 more enemy closeups).

## Invariants / notes

- **Poise before armour.** `hitEnemy` resolves poise before the `armor` flag, so strong enemies are effectively armoured until their poise breaks; the breaking hit overrides armour. Fortified poise cannot drop at all (hits deal HP damage + status + hitstop, then return).
- **Special on clear.** Player-owned blasts/projectiles may still be stepped in `updateCleared`, but `hitEnemy` rejects everything outside `phase === 'fighting'` and enemy blasts are filtered in `onVictory`, so no post-clear damage occurs.
- **Guard Badge ordering:** parry → guard block → Guard Badge → normal hit. Badge is never consumed by a parried or blocked hit, does not reduce stagger, and can absorb one hit during `guardBroken`.
- **Parry arming:** `guardFreshMs` is set only on a fresh Defend edge (`defendEdge`). Holding Defend through a jump landing, getup, recovery or Guard Break starts guard with no parry window.
- **Tag seals:** one `drawSymbol()` case per tag id; the unit test requires exact id coverage (`allTagIconIds()` equals `TAGS` ids). Adding a 26th tag without a pictogram fails `pixel-art.test.ts`.
- **`heldItem` is per sim.** MP/HP carry between rooms via `CombatSummary`; a held Chroma Bomb and floor pickups do not.
- Minor: `src/game/combat.ts` still exposes legacy `dashCharges`/`maxDashCharges`/`dashCooldownMs()` shims for tooling and saves; they are not used by gameplay.

## Remaining manual checks / deferred

- Physical controller: parry timing, super directions on stick (incl. half-release → Burst), trigger rebinds, rumble; human difficulty/fun pass on the 180 ms parry window, 1.2 s guard break / 0.3 s re-guard lock, stagger values, poise pools/fortify windows, exit pacing, MP regen pace with Steady Drip.
- Real-GPU WebGL vs Canvas visual check (tint flash, exit gate, poise strips); 1280×720 / 1920×1080 / narrow-window scaling.
- Deferred slices: training dummy room with input history; run-level item inventory / Supply item offers; dedicated retro audio pass; hand-tuned hero frames / optional Aseprite pipeline; performance optimisation.
