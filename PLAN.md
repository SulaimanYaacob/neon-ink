# NEON INK — Game Plan v1.3 (LF2-simple pixel slice + exit & mechanics pass) — DELIVERED

**Working title:** NEON INK  
**Platform:** Desktop browser, 16:9 1280×720 stage with a 640×360 logical pixel grid (×2 nearest-neighbour)  
**Stack:** Phaser 4.3.0 + TypeScript 7 + Vite 8; DOM/CSS pixel UI; Web Audio synthesis; Playwright + Vitest  
**Location:** `D:\beat-em-up`  
**Status:** LF2-simple vertical slice **plus the exit & mechanics pass** implemented and covered by simulation tests/E2E specs; real-hardware checks, QA screenshot regeneration, training room, run inventory, dedicated audio pass and optimisation deliberately deferred.

---

## 1. Vision

**Pitch:** A fast, readable LF2-simple pixel beat ’em up roguelike. Pick a fighter style, use three action buttons + directions, clear six branching rooms, run for the exit gate after every clear, and take the color back from The Curator.

**Design pillars**

1. **Simple controls, expressive combinations** — Attack / Jump / Defend + directions; `Defend + direction + Attack` produces each super from the direction *currently held*; running comes from double-tap/hold; double jump is one free air jump; a fresh Defend tap is a Perfect Parry that opens a free Crit Sweep.
2. **True pixel art at native low resolution** — 640×360 art grid, fighters on LF2-style 80×80 cells with a 1 px transparent safety border, 1 px ink outline, flat palettes, discrete frames, chunky FX, bitmap UI, 24×24 Ink Tag seals.
3. **Readable feedback first** — wake-up invulnerability with a pale-blue rim, Guard Stagger and poise bars, clear MP/item HUD, priority context hints, command callouts, big silhouettes with one signature prop each, live Move List.
4. **Playable cleared rooms** — beating the last wave opens the exit gate, leaves leftover items on the floor for manual pickup, and lets Rin run/jump/roll to the gate at her own pace before the reward.
5. **Roguelike replayability kept** — 3 style-fighters × 25 Ink Tags (21 base + 4 unlockable) × seeded 6-room branch map × Curator × Supply/Refuge × Ascension 0–5 × Hideout unlocks.
6. **Testable from day one** — deterministic 60 Hz sim, unit tests for every rule (incl. pixel-cell and tag-icon invariants), real-time E2E, full-run bot soak, QA contact sheets.

---

## 2. Delivered in this pass (exit & mechanics pass)

### LF2 80×80 sprite cells & animation (`src/game/pixelChars.ts`, `tests/unit/pixel-art.test.ts`)
- Every frame is an **80×80 cell**: `PIXEL_W=80`, `PIXEL_H=80`, `PIXEL_GX=40`, `PIXEL_GY=77`, `PIXEL_ORIGIN_Y=GY/H`; usable art is **79×79 inside a 1 px transparent safety border** enforced on every frame by `enforceCellBorder()`; **2× nearest-neighbour** export (160×160 stage texture); shared ground anchor on every frame; right-facing, flipped in the engine.
- New animation states: **`spawn` 3, `parry` 2, `crit` 5, `pickup` 4, `guardBroken` 3, `broken` 2**; all existing frames retained. `SPRITE_VARIANTS` = 9 (`rin`, `rin_flow`, `rin_ink`, `dull`, `rusher`, `spitter`, `gilded`, `neon_rusher`, `curator`).
- Unit test renders every frame of every variant and asserts border, interior coverage, distinct silhouettes/uniqueness, enemy attack/break/spawn sets, and 25 unique tag icons.

### Enemy rebuild / identity (`src/game/pixelChars.ts`, `src/game/GameScene.ts`)
- **Dull:** squat hooded bruiser with paint-can mallet (`drawCanMallet`), slow overhead two-hand swing; responsive flinch.
- **Rusher:** wiry sprinter with short forearm blade (`drawArmBlade` short), low shoulder lunge; responsive flinch.
- **Spitter:** hunched masked lobber with tank + hose (`drawTank`, `drawHose`), underhand lob; responsive flinch.
- **Gilded Dull:** armoured elite with cape (`drawCape`), big pauldrons/gauntlets, short two-fist ground slam; poise break → `broken` frames.
- **Neon Rusher:** tall ribbon-scarf duelist with long neon blade (`drawArmBlade` long), upright cross slash; poise break → `broken` frames.
- **The Curator:** towering boss with halo, coat tails, giant roller, phase-2 state; poise break → `broken` frames.
- Every enemy owns its attack/break frames — not palette swaps.

### Combat mechanics (`src/game/combat.ts`)
- **Stage clear / exit flow:** victory no longer auto-finishes on a timer. On last-wave/boss death: `phase='victory'`, `exitOpen=true`, `exitOpenMs=0`, `finishTimerMs=0`, enemy blasts cleared, guard/parry reset, +20 MP, leftover items left on the floor. Cleared state allows movement/run/double jump/roll/guard/pickup; attacks/supers/divekick/throw/crit disabled; no MP regen. Gate live after `EXIT_OPEN_DELAY_MS=450`; right-hand trigger `EXIT_TRIGGER_X=ARENA_MAX_X-8` (1210), crossing on the ground (`z<=20`) sets `exitReached`; `readyToFinish` true only for defeat timer or victory + exitReached. Defeat still auto-finishes after 1 s. Leftover items are forfeited on exit.
- **Manual item pickups:** no pickup on touch, no room-clear vacuum. `pickupPrompt()` selects the nearest landed item within its `pickupRadius` (46–48). Attack in idle/move/run (or guard while cleared) near a usable item calls `tryPickup()`: `pickup` state 180 ms, item removed, effect applied, `pickupStart` + `pickup` emitted. Holding Defend in combat never picks up (Defend + Attack stays a command). Blocked reasons `MP FULL`, `HP FULL`, `BADGE READY`, `SLOT FULL` keep the item on the floor and Attack falls back to a normal action. Effects unchanged (Ink Soda +35 MP, Paint Carton +30 HP, Guard Badge absorb + 500 ms invuln, Chroma Bomb fills the 1 slot and the next Attack throws it for 20 dmg + knockdown at radius 70). +20 MP clear bonus remains. Reach highlight on the world item + HUD prompt/blocked hint.
- **MP regen + Steady Drip:** `MP_REGEN_BASE=2` MP/s (fractional, cap 100) only while `phase==='fighting'`, alive, not in hitstop/pause/cleared/defeat. `mpRegenRate() = 2 × inkGainMul() × (1 + 0.4 × steady_drip)`; `inkGainMul = (Ink 1.25) × (1+0.2/Quick Dry stack) × (1+0.15/Overflow stack)`. Discrete gains unchanged (+3 clean direct melee hit, +10 Phantom Mark, +20 room clear, +35 soda, start 50 + room-start bonuses). New common Ink tag **Steady Drip** ("MP regeneration +40% per stack", stackable ×2, base pool); hit MP not boosted by it. Tag total **25** (21 base + 4 unlockable).
- **Perfect Parry → Crit Sweep:** `PARRY_WINDOW_MS=180`, set only on entering guard from non-guard **and only on the fixed step where Defend transitions up→down (`defendEdge`)** — holding guard never re-arms it, and holding Defend through a landing, getup or recovery starts/keeps guard with no parry window. Hit inside window = parry: no chip/stagger, badge not consumed, `guardFreshMs=0`, `invulnMs≥250`, `parryCritMs=600`, hitstop 50–70 ms, emits `parry`; attacker recoil 450 ms regular / 250 ms elite / 200 ms boss with attack cancelled; strong enemy loses 6 poise (min 1, only if not fortified); parry never breaks poise. Follow-up Attack starts `crit_sweep` (startup 110 / active 130 / recovery 300), taking priority over super/bomb throw/pickup, works while holding Defend, 0 MP, `CRIT_RADIUS=160`, damage `24 × outMul` (Last Stroke applies), launch (hitstun 520, kb 360, launchVz 480), 38 poise damage, counts for combo but not direct-hit +3 MP. One crit per parry; window expiry falls back to normal super rules.
- **Guard stagger / Guard Break:** `GUARD_STAGGER_MAX=100`; blocked hits add stagger (`ENEMY_ATTACK_STAGGER`: dull_swing 22, rusher_dash 24, gilded_slam 34, neon_dash 28, boss_slam 45, boss_sweep 32, boss_charge 38; globs 14, rain 10; unlisted melee `max(12, round(enemyDmg×1.4 + launch?6:0))`; `hitPlayer` default `max(10, round(raw×1.1 + launch?6:0))`). `GUARD_STAGGER_DECAY_DELAY_MS=1200` quiet then `GUARD_STAGGER_DECAY_PER_S=15`; does not reset on guard release. Blocked hit still chips 20% (Tough Hide floor 0.5). At 100: chip resolves, then `breakGuard`: state `guardBroken`, `GUARD_BREAK_MS=1200`, no actions/i-frames, hits deal full damage, stagger=0, emits `guardBreak`; further hits during break are normal. Recovery: `GUARD_REGUARD_LOCK_MS=300` + requires Defend release/re-press if held through recovery. Guard Badge doesn't stop stagger while guarding; still triggers on unguarded hits during break. HUD stagger bar hidden until guarding/stagger>0; red at ≥70 or broken; label `GUARD BREAK!`. Parry adds no stagger.
- **Defend super direction fix:** removed `defendDirX/Y` and any stored direction. `commandDir()` reads only the currently held input at execution: Up (<-0.5) > Down (>0.5) > Left/Right (|x|>0.5) > neutral. `defendMs=200` remains only as same-beat Defend+Attack/Jump bridging. Neutral = Ink Burst always; no arrow never repeats the prior Wave/Rising/Slam; 0.5 threshold makes a half-released analog stick neutral. Bot panic Burst zeroes move axes. Regression tests cover all 4 directions, 0.4 analog, and real-time E2E.
- **Strong-enemy poise:** only Gilded / Neon Rusher / Curator have poise (`ENEMY_POISE`: 70/900/2000/1500/25, 50/700/1500/1500/20, 140/1100/3500/2000/30). Regular enemies keep responsive flinch. Poise damage table (`POISE_DAMAGE`): jab 4, cross 5, finisher 12, divekick 10, streak 8, burst 24, wave 8, bolt 4, rising 16, slam 24, bomb 20, crit 38, shock 8, puddle 4, zone 2, stain/thorns 0. While poise>0 or fortified: HP damage/status only, no flinch/launch/kb/interruption (`poiseHit`). On poise→0: `poiseBreak`, attack cancelled, that hit applies its normal launch/flinch (`breakMs` for hurt; launched uses normal knockdown). Already broken: damage only, never extend/refresh. Recovery from hurt end/getup end refills poise + fortifies + resets regen delay; fortify locks poise. Regen after delay when below max and not fortified. Boss phase transition at ≤50% HP: `phase` 900 ms, invuln 950 ms, refills poise and fortifies 3500 ms. Strong `hurt` at poise 0 uses `broken` anim; spawn uses `spawn` anim; HP/pushbox numbers unchanged.

### 25 Ink Tag seals & UI polish (`src/game/pixelTags.ts`, `src/app.ts`, `src/game/GameScene.ts`, `src/pixel.css`, `index.html`, `src/core/audio.ts`)
- 24×24 logical-px seals: archetype plates (Fists chamfered octagon, Flow circle, Ink clipped tag plate, Grit shield), 2 px rarity border (common cyan, rare gold, epic rose), dark archetype plate, 1 px ink outline, unique effect pictogram + palette. `drawTagIcon(id)`, `tagIconDataUrl(id, scale)` (2×=48 px cards, 1×=24 px chips), `allTagIconIds()`.
- Wired into reward cards (`tagCardHtml`), tag pills (map/reward/results), shop offer icons, Hideout tag unlock icon. Debug `showTagSheet()` contact sheet (3× colour/silhouette/grayscale, 2×, 1×); unit test asserts 25 unique icons.
- HUD hints with priority: cleared `RUN TO EXIT` (+pickup), `GUARD BROKEN - RECOVER`, `CRIT SWEEP READY!`, pickup prompt (yellow usable / red blocked), `THROW BOMB`, compact default hints. New HUD stagger bar, boss poise bar, elite poise strips.
- Move List & How to Play rewritten: 10 move rows incl. Perfect Parry / Crit Sweep, manual pickup note, MP regen, poise, guard break, exit; utility items in the left column; compacted for 720p. Pause sheet generated from the same rows.
- Title showcase draws 80×80 cells (Rin at 2× extra scale); `rigLineup` states `idle | move | run | attack | burst | jump | guard | roll | pickup | parry | crit | guardBroken | broken | spawn | hurt | down | getup`.
- New sounds in `src/core/audio.ts`: `parry`, `crit`, `guard_break`, `poise_break`, `exit_open` (procedural WebAudio, no new external assets). `index.html` gained `#stage-wipe` (0.44 s CSS pixel wipe).
- New test hooks: `clearRoom()`, `showTagSheet()` (plus `enemyStrike()`, `spawnEnemy()`, `strikeEnemy()` for staging guard break / poise visuals). No new dependencies — still Phaser 4.3 + Silkscreen/Sora/Manrope.

### Foundation kept from the LF2-simple slice (`f9384da`)
- 640×360 pixel pipeline (`PixBuf`, 1 px outline, ×2 nearest), drained+lit arenas, pixel FX and pixel CSS UI.
- LF2 grammar: run (hold 0.35 s / double-tap 0.30 s; 360 px/s, Flow 422), Streak, double jump (510 / Flow 570), Dive Kick, Guard (20% chip), Evade Roll (`Defend + Jump`, 340 ms, 250 ms i-frames + Flow/Ghost Step, cooldown 420 ms × Flow 0.75 × Slick Steps, 0 with Double Step), four supers (Burst 35, Wave 25, Rising 30/Flow 24, Slam 30), knockback/wake-up invulnerability (down + getup + 150 ms), style differences, utility items/drops, 6-room Night Run with Curator, Supply/Refuge, Hideout, Ascension, seeded runs/saves.
- Old slice docs: `.logs/2026-12-24-pixel-lf2-slice.md`. This pass: `.logs/2026-12-24-lf2-exit-and-mechanics.md`.

---

## 3. Explicitly not in this slice (next)

1. **Training dummy room** with infinite HP/MP, recent-input history and move-name feedback (incl. parry/crit timing practice).
2. **Run-level item inventory / Supply item offers** — Chroma Bombs are still per combat room; a held bomb does not carry across rooms.
3. **Dedicated retro audio pass** — new cues were added (`parry`, `crit`, `guard_break`, `poise_break`, `exit_open`) but the palette is still the v1 synth set.
4. **Hand-tuned hero frame polish / optional Aseprite pipeline** if higher animation fidelity is wanted; deeper tag re-theme around all mechanics beyond Steady Drip.
5. **Performance optimisation** — intentionally not a focus until design is locked; Canvas auto-fallback remains.
6. **Real-hardware checks & QA regeneration** — physical controller feel (parry timing, trigger rebinds), real-GPU WebGL visual check, human difficulty tuning, clean full E2E run, regenerated `docs/screenshots/` and reviewed QA contact sheets.

---

## 4. Technical plan & status

| Area | Decision | Status |
|---|---|---|
| Engine / build | Phaser 4.3.0, Vite 8, TypeScript strict | Done |
| Pixel rendering | `PixBuf` rasteriser + baked nearest-neighbour textures; 80×80 LF2 cells + 1 px border; Phaser `pixelArt`/`roundPixels`, no AA | Done |
| Simulation | Pure 60 Hz `CombatSim`, seeded RNG; parry/crit, guard stagger/break, live-only direction, poise, manual pickups, MP regen, exit gating | Done |
| Enemies | 6 enemy kinds with distinct props/attacks/break frames; poise on Gilded / Neon Rusher / Curator | Done |
| Ink Tags | 25 tags (21 base + 4 unlockable), Steady Drip, 25 unique 24×24 seals | Done |
| Input | 8 keyboard / 4 pad actions, held Defend, `pollMenu()`, live `commandDir()` | Done |
| UI | Pixel CSS theme + Silkscreen, 10-row Move List, pause sheet, hints priority, stagger/poise bars, exit gate + 0.44 s wipe, tag icons wired | Done |
| Audio | Existing Web Audio synth + parry / crit / guard_break / poise_break / exit_open cues | Partial (retro pass later) |
| Tests | **101 unit tests / 6 files** (101/101 passed; incl. new `pixel-art.test.ts` 4, `lf2.test.ts` 43), **20 E2E tests / 4 specs** (20/20 passed; `combat.spec.ts` 8) | Done |
| Visual QA | `rig-sheet.mjs` (17 state sheets, silhouette, 7 close-ups at 3×), `pixel-qa.mjs` (27 self-checking captures), `visual-qa.mjs` + `visual-qa-boss.mjs`; `docs/screenshots/` regenerated (40 images) | Done |
| Docs | manifest v1.2.0 (12 entries), README, PLAN, AGENTS, art bible, combat design, test plan, credits, new build log | Done |

Project layout and file map are in `README.md`; cell/tag-seal standards are in `docs/art-bible.md`; exact rules and numbers are in `docs/combat-design.md`.

---

## 5. Verification snapshot (final, quiet workspace)

- `npm.cmd test` — **101/101 passed, 6 files**: `data-run` 19, `input` 9, `combat` 12, `tags` 14, `lf2` **43**, `pixel-art` **4**.
- `npx.cmd playwright test --list` — **20 tests in 4 files**: `smoke` 4, `controls` 4, `combat` **8**, `roguelike` 4.
- `npx.cmd playwright test --output <private temp dir>` — **20/20 passed** in ~1.5 min: `combat` 8 (incl. real-time Perfect Parry → Crit Sweep, blocked pickup `MP FULL`, stage-clear exit gate → reward, live-only direction), `controls` 4, `roguelike` 4 (incl. full bot run on `QA-WIN-1` through the exit gate), `smoke` 4. One MP-range assertion in `combat.spec.ts` was widened to account for passive regen during Playwright's polling round-trip (cost still bounded within ±2.5 MP), then the full suite passed.
- `npm.cmd run build` — clean (`tsc --noEmit` + Vite; JS 1,828.67 kB raw / 494.93 kB gzip, CSS 68.01 kB / 12.24 kB gzip).
- `npm.cmd run validate` — **0 problems**: manifest v1.2.0 (12 entries: 8 code-generated groups incl. `art-tag-seals`, 4 external packages/fonts), 21 source files with no external asset references.
- **Bot soak:** `node tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll` — **victory**, screen `results`, **7/7 rooms** incl. all elites and `boss-curator`, 41 kills, HP 56/100, marks 41, zero page/console errors. Every combat ended `ended=true victory=true`.
- **Preview smoke:** `tools/check-preview.mjs` against built `dist/` on :4173 — title + bot-cleared combat → reward, renderer 1 (Canvas auto-fallback), zero errors.
- **FPS:** `node tools/fps.mjs` — title 59.99 fps (p95 17.8 ms), 3-enemy combat 60.01 fps (p95 18.5 ms). Performance is still intentionally not a focus.
- **Visual QA / screenshots:** `tools/rig-sheet.mjs` → 26 files, zero errors; `tools/pixel-qa.mjs` → 27 captures, `failures []`, zero errors; `tools/visual-qa.mjs` + `tools/visual-qa-boss.mjs` → victory results + boss flow, zero errors. QA findings were fixed before the final run: floater stacking/coalescing + edge clamping, stagger bar label contrast, 3-card Move List footnote, Curator's deeper broken kneel, brighter fighting light + Dull palette, and a `CLEAR THE ROOM TO OPEN THE GATE` hint near the closed gate. `docs/screenshots/` now holds 40 regenerated images copied from those passes.

---

## 6. Backlog (post-slice)

- Training room + live input history / parry timing trainer; run-level item inventory / Supply item rows; dedicated retro audio pass; performance profiling and optimisation; real-hardware controller/WebGL/display checks; human balance pass on parry window, guard stagger, poise break counts and exit pacing.
- More supers/enemies/hazards only after the slice feel is approved in human play.
- Optional daily seeds/leaderboards, local co-op, touch layout, desktop wrapper.
