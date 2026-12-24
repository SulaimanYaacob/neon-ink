# NEON INK — Game Plan v1.2 (Pixel LF2-simple vertical slice) — DELIVERED

**Working title:** NEON INK  
**Platform:** Desktop browser, 16:9 1280×720 stage with a 640×360 logical pixel grid (×2 nearest-neighbour)  
**Stack:** Phaser 4.3.0 + TypeScript 7 + Vite 8; DOM/CSS pixel UI; Web Audio synthesis; Playwright + Vitest  
**Location:** `D:\beat-em-up`  
**Status:** Pixel / LF2-simple vertical slice delivered; performance work and deeper systems deliberately deferred.

---

## 1. Vision

**Pitch:** A fast, readable LF2-simple pixel beat ’em up roguelike. Pick a fighter style, use three action buttons + directions, clear six branching rooms, and take the color back from The Curator.

**Design pillars**

1. **Simple controls, expressive combinations** — Attack / Jump / Defend + directions; `Defend + direction + Attack` produces each super; running comes from double-tap/hold; double jump is one free air jump.
2. **True pixel art at native low resolution** — 640×360 logical art grid, 1 px auto outline, flat palettes, discrete frames, chunky FX, bitmap UI.
3. **Readable feedback first** — wake-up invulnerability with a pale-blue rim, clear MP/item HUD, command callouts, big silhouettes, live Move List.
4. **Roguelike replayability kept** — 3 style-fighters × 24 Ink Tags × seeded 6-room branch map × Curator × Supply/Refuge × Ascension 0–5 × Hideout unlocks.
5. **Testable from day one** — deterministic 60 Hz sim, unit tests for every new rule, real-time E2E, full-run bot, visual QA sheets.

---

## 2. Delivered in this slice

### LF2-style controls & combat
- Actions now `Move ×4, Attack, Jump, Defend, Pause` (9 old actions → 8; dedicated Dash/Special removed).
- Defaults: Arrow keys + `J`/`K`/`L`/`Esc`; controller X/A/B + Start.
- **Run** via hold 0.35 s or double-tap (300 ms window), 360 px/s (Flow 422), dust events, 6-frame run cycle, running Attack = **Streak**, running jump keeps momentum.
- **Jump → mid-air Jump = Double Jump** (one free air jump, flip animation, Flow higher); Dive Kick unchanged; landing/roll resets air options.
- **Guard** (hold Defend): 20% chip, no launch/flinch, instant release; **Evade Roll** (Defend + Jump): 340 ms, 250 ms i-frames (+Flow/+Ghost Step), cooldown 420 ms × multipliers, 0 MP, optional direction, neutral = backstep.
- **Supers:** Ink Burst 35 MP (neutral Defend + Attack), Chroma Wave 25 MP (Defend + Left/Right + Attack, turning + piercing projectile), Rising Ink 30 MP (Flow 24; Defend + Up + Attack, leaping launcher), Paint Slam 30 MP (Defend + Down + Attack or airborne Defend + Attack, AoE / dive).
- **MP:** 0–100, starts at 50 (+25 with Fresh Can), no passive regen, +3 × multiplier per clean melee hit, +20 on room clear, +35 Ink Soda. Insufficient MP → no attack, error event, HUD bar flash.
- **Knockdown invulnerability:** starts on ground impact; covers down 430/500 ms + getup 240/250 ms + 150 ms wake grace for enemies/player. Every damage path skips it; piercing wave passes through. Visual: pale-blue rim blink on down/getup + wake pip.
- **Style differences rewritten:** Street Finisher +15%; Flow faster run, +30 ms roll i-frames, roll cooldown ×0.75, Rising 24 MP, double jump 570 vs 510, max HP −10; Ink +25 room-start MP, ×1.25 MP gain, Burst/Wave/Slam ×1.15, Burst radius ×1.12. Old dash tags remapped to Roll/MP.
- Opening enemy grace (600–700 ms cooldown) so the first room can be read.

### Utility items
- **Ink Soda** (+35 MP), **Paint Carton** (+30 HP), **Chroma Bomb** (single item slot; next Attack throws: 20 dmg + knockdown radius 70), **Guard Badge** (absorbs next hit + 0.5 s i-frames).
- Drops on KO with pity; leftover pickups auto-collected on clear; HUD item slot + badge pip + contextual hint.
- 16×16 logical-pixel icons designed silhouette-first; dev sheet review in colour / silhouette / grayscale / 32 px.

### Pixel art & animation
- `pixelCore.ts` rasteriser: 1 px auto outline, hard primitives, integer 90° rotation, nearest ×2 canvas export.
- `pixelChars.ts`: 9 variants (Rin Street/Flow/Ink + Dull, Rusher, Spitter, Gilded Dull, Neon Rusher, Curator) across full animation sets (idle 4, walk 6, run 6, jump/fall/land, flip 4, jab/cross/finisher, streak, dive, guard, roll, burst, wave, rising, slam, item throw, enemy swings/throws/dashes, boss slam/charge/rain/phase, hurt/launched/down/getup/KO). ~420 baked frames + rim variants.
- `backgrounds.ts`: three 640×360 pixel arenas × drained/lit with 5×7 bitmap signage (`LANTERN`, `ARCADE`, `INK`), lanterns, arcade cabinets with screens, marquee bulbs, pixel moon.
- `GameScene.ts`: discrete frame selection, 2× Rin title/showcase, pixel physics shadow, pixel FX, item pickups, pixel fonts, boss bar.
- `pixelItems.ts`: item icons + textures + data URLs.

### Pixel UI / UX
- `pixel.css` loaded over the structural stylesheet: Silkscreen everywhere, square cards, 2–3 px borders, hard shadows, compact portrait HP/MP/item HUD, stage counters, non-fading hints, pixel pause sheet, Move List overlay, restyled Title, Style select, Hideout, Map, Reward, Supply, Refuge, Results, Settings.
- Command reference uses **live bindings** and shows current device labels (keyboard → `LEFT`, `J`, etc.).
- Arrow-key focus navigation on menus/overlays; gamepad `pollMenu()` with D-pad/stick + A/B; Esc/B back; move list opens from Title and Options.
- Title buttons: primary Start/Continue, Move List, Hideout, Options; stats line.
- HUD hides obsolete Dash/Ink Burst buttons; hints read Attack / Jump x2 / Defend + super/roll combos and switch to `J: THROW BOMB` when holding a Chroma Bomb.

### Tooling & docs
- `tools/rig-sheet.mjs` now captures pixel state sheets (idle, move, run, attack, burst, jump, guard, roll, down, hurt), silhouettes and 3× close-ups.
- New `tools/pixel-qa.mjs` (title, Move List, item sheet, map, run, double jump, guard, burst, roll, pause, pickup, bomb throw) and `tools/pixel-shot.mjs`.
- New `__NEONINK__` QA hooks: `spawnPickup`, `calmEnemies`, `showItemSheet`.
- Manifest/credits/art bible/combat design/test plan/README/AGENTS refreshed; old `rigs.ts`/`pose.ts` removed.

---

## 3. Explicitly not in this slice (next)

1. **Training dummy room** with infinite HP/MP, recent-input history and move-name feedback.
2. **Pictogram icons for all 24 Ink Tags** (currently 2-letter archetype stamp tiles) and deeper tag re-theme around combo/run/air/guard/MP/items.
3. **Run-level item inventory / Supply item offers** (bombs currently live per combat room).
4. **Dedicated retro audio pass** for the new pixel feel (existing synth palette kept; block/pickup cues added).
5. **Hand-tuned hero frame polish / optional Aseprite pipeline** if higher animation fidelity is wanted.
6. **Performance optimisation** — intentionally not a focus until design is locked; current build still auto-falls back to Canvas on software WebGL.

---

## 4. Technical plan & status

| Area | Decision | Status |
|---|---|---|
| Engine / build | Phaser 4.3.0, Vite 8, TypeScript strict | Done |
| Pixel rendering | Custom `PixBuf` rasteriser + baked nearest-neighbour textures; Phaser `pixelArt`/`roundPixels`, no AA | Done |
| Simulation | Pure 60 Hz `CombatSim`, seeded RNG, new commands/MP/items/i-frames | Done |
| Input | 8 keyboard / 4 pad actions, held Defend, `pollMenu()` | Done |
| UI | Pixel CSS theme + Silkscreen, live Move List, pause command sheet, arrow/pad focus nav | Done |
| Audio | Existing Web Audio synth; added block/pickup cues | Partial (retro pass later) |
| Tests | 76 unit + 16 E2E incl. new `lf2.test.ts`; bot full run passes | Done |
| Visual QA | rig sheets, pixel QA, full visual QA, item sheet | Done |
| Docs | manifest, README, PLAN, AGENTS, art bible, combat design, test plan, credits, log | Done |

Project layout and file map are in `README.md`; pixel pipeline details are in `docs/art-bible.md`.

---

## 5. Verification snapshot

- `npm.cmd test` — **76/76** across 5 files (`data-run`, `input`, `combat`, `tags`, `lf2`).
- `npm.cmd run test:e2e` — **16/16** across 4 specs (`smoke` 4, `controls` 4, `combat` 4, `roguelike` 4), including full bot victory on `QA-WIN-1` and real-time LF2 commands/pickups.
- `npm.cmd run build` — clean (`tsc --noEmit` + Vite production build).
- `npm.cmd run validate` — 0 problems.
- `node tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll` — victory, 7/7 rooms, no console errors.
- Visual passes: `tools/rig-sheet.mjs`, `tools/pixel-qa.mjs`, `tools/visual-qa.mjs` — zero console/page errors; sheets and screenshots reviewed.

---

## 6. Backlog (post-slice)

- Training room + input history; tag pictograms; item inventory/persistence; Supply item rows.
- More supers/enemies/hazards only after the vertical-slice feel is approved in human play.
- Optional daily seeds/leaderboards, local co-op, touch layout, desktop wrapper.
