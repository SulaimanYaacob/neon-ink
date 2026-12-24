# NEON INK — Game Plan v1.4 (LF2-simple pixel roguelike + entry/defense/animation rework pass) — DELIVERED

**Working title:** NEON INK  
**Platform:** Desktop browser, 16:9 1280×720 stage on a 640×360 logical pixel grid (×2 nearest-neighbour)  
**Stack:** Phaser 4.3.0 + TypeScript 7 + Vite 8; DOM/CSS pixel UI; Web Audio synthesis; Playwright + Vitest  
**Location:** `D:\beat-em-up`  
**Status:** The **rework pass** (full chibi character/enemy redesign, side-lane entry warnings, class-based defense matrix, diegetic guard/poise indicators, tiered deaths, compact Next screen) is implemented and verified. Training room, run inventory, dedicated audio pass, optional Aseprite pipeline, real-hardware checks and optimisation remain deferred.

---

## 1. Vision

**Pitch:** A fast, readable LF2-simple pixel beat ’em up roguelike. Pick a fighter style, use three action buttons + directions, read color-coded enemy specials, clear six branching rooms, run for the exit gate after every clear, pick a tag and next room on one compact screen, and take the color back from The Curator.

**Design pillars**

1. **Simple controls, expressive combinations** — Attack / Jump / Defend + directions; `Defend + direction + Attack` supre; double jump; fresh Defend tap = Perfect Parry; `Defend + Jump` Evade Roll. Jump is mobility/air positioning — it does not dodge normal attacks, only special classes.
2. **Readable characters first** — 3–4-head chibi brawlers with big heads/hands/feet, strong props, bold 1 px ink outlines and flat 4–6 colour palettes, each on an 80×80 LF2-style cell (79×79 art + 1 px transparent safety border, 2× nearest-neighbour). Every enemy has its own body plan and redrawn frames.
3. **Color-coded defense language** — Normal (block/roll/parry), PURPLE Roll-Breaker (block/parry/jump; roll fails), RED Guard-Breaker (roll/jump/outspace; block+parry fail), YELLOW Jump-Only (jump only). Guard Badge absorbs one hit of any class.
4. **Diegetic feedback** — no HUD stagger/poise bars: a segmented guard ring cracks around Rin, strong enemies show crack shards, a golden shell when fortified and shatter on BREAK; telegraphed entry warnings, class badges and blast markers carry the rest.
5. **Playable cleared rooms + compact Next screen** — beating the last wave opens the exit gate; run through it and one screen shows Ink Tag cards + next-room buttons (locked until a tag is picked). Supply/Refuge return to the Next screen without reward cards.
6. **Roguelike replayability kept** — 3 style-fighters × 25 Ink Tags × seeded 6-room branch map × Curator × Supply/Refuge × Ascension 0–5 × Hideout unlocks.
7. **Testable from day one** — deterministic 60 Hz sim, 123 unit tests, 20 E2E tests, a deterministic bot soak, visual QA tools, contact sheets.

---

## 2. Delivered in this pass (entry / defense / character rework)

### Character art (`src/game/art/*`, `src/game/pixelChars.ts`, `src/game/GameScene.ts`)
- New per-character modules on a frozen contract (`art/types.ts`: `PIXEL_ANIM_FRAMES`, `CharacterArtModule`, cell constants; `art/kit.ts` helpers): `rin.ts`, `dull.ts`, `rusher.ts`, `spitter.ts`, `gilded.ts`, `neonRusher.ts`, `curator.ts`. `pixelChars.ts` is now a thin registry (texture keys, head crops, border guard, bake).
- **Rin — Neon Courier brawler** (Street / Flow / Ink palettes): oversized teal bomber with cream shearling collar, pink high-tops, high ponytail + long ribbon scarf, headphones, paint canister, wrapped fists; 86 poses per palette.
- **Enemies rebuilt from scratch**: Dull (squat lineman brute, tiny hooded head, huge pads/forearms, paint-can mallet), Rusher (lanky rubber-limbed speedster, crest, huge gloves/cleats, forearm cleaver), Spitter (tiny hunched body dwarfed by mask + tank + hose), Gilded (top-heavy armoured wall, tiny helm, pauldrons/gauntlets, cape), Neon Rusher (tall sleek showman duelist, long coat/scarf, visor, long energy blade), Curator (colossal halo + ivory mask + hunched coat mass + giant roller, 144 px).
- New animation contract: core `idle 4, walk 6, run 6, jump/fall/land 1, hurt 1, launched 1, down 2 (+rim), getup 2 (+rim), death 6` plus per-fighter kits. Removed `spawn`, `ko`, `bossSlam`, `bossRain`, `boss_slam`, `boss_rain`. Head crop icons (`px_head_<variant>` + `_sil`) feed warnings; HUD portrait uses a mirrored 30 px crop.
- `GameScene.pickFrame`: 3-frame startup/active/recovery mapping; 4–6 frame total-progress mapping; 6-frame death mapping; staged enemies hidden until running in; parry/broken/guardBroken/phase states mapped.

### Combat (`src/game/combat.ts`)
- **Side-lane entry**: every wave enemy stages off-screen with `EntryInfo`, shows a warning for `warnMs` (800 ms + 420 ms per order; boss 900 ms; adds 420/760 ms), then runs visibly into the arena and activates. `debugSnapshot()` exposes `warnings` and entry fields. Untargetable/harmless while `spawn`.
- **Solid bodies**: walking/running into an enemy stops Rin at contact with zero enemy displacement; attacks/knockback still move bodies; enemies steer around each other; `spawn`/dead bodies non-colliding.
- **Jump rule**: normal attacks hit airborne Rin; special classes whiff while `p.z > JUMP_EVADE_Z (26)`.
- **Defense classes**: `normal | purple | red | yellow` on every enemy move with the exact pass/fail matrix; roll i-frames stored in `rollIFramesMs` (evade normal + RED only); Guard Badge absorbs one unguarded hit of any class + 500 ms i-frames.
- **New kits**: `dull_swing`/`can_crusher` (RED), `rusher_dash`/`slide_sweep` (YELLOW), `spitter_throw`/`sticky_geyser` (PURPLE), `gilded_slam`/`fault_line` (RED), `neon_dash`/`neon_cross` (PURPLE), `boss_sweep`/`boss_charge`/`verdict` (RED) + phase-2 `gallery_sweep` (YELLOW waves) and `color_rain` (PURPLE triple blasts). Special cooldowns (3.0–3.6 s); AI special selection ranges; boss patterns per phase.
- **Timed blasts** extended (`geyser`, `cross`, `gallery`, `colorRain`; old `rain` removed) with `attackClass`, jump evasion and class-aware `hitPlayer` resolution.
- **Tiered deaths**: regular 800 ms, elite 1100 ms, boss 1800 ms, player 1600 ms + 1900 ms defeat delay; dead bodies inert; `deathMs/deathDurationMs/deathDir` on fighters, `deathMs` on `ko`.
- **Snapshot additions**: `warnings`, player `rollIFramesMs/dead/deathMs/deathDurationMs`, enemy `attackClass/deathMs/deathDurationMs/deathDir/entrySide/entryWarnMs/entryWarnTotalMs/entryEntering/entryLaneY`; blast `attackClass`.

### Scene (`src/game/GameScene.ts`)
- Side-lane warning plates (blinking inward chevrons, head crop, countdown pips, lanes stacked max 2/side, red-gold boss frame) + entry speed lines/dust.
- Class-coloured windup telegraphs + overhead class badges (normal hollow diamond, PURPLE diamond+X, RED notched square+!, YELLOW triangle+^), new blast markers/falling shapes (geyser, cross, gallery waves, colorRain drops, glob).
- Diegetic **guard ring** (6 segments, cracks/red pulse/shatter, cracked residual shield icon) and **enemy poise shards / golden fortified shell / break fragments**; removed Canvas poise strips.
- Tiered death visuals (death anim, `deathDir` flip, ink splash/palette dissolve) and event FX for `evade`, `guardShattered`, `entryStart/entryDone`, `gallerySweep`, class telegraphs, `ko`.
- `LineupState` now 28 staged states incl. every special; `rigLineup` poses at late-active attack frames.

### Flow & UI (`src/app.ts`, `src/pixel.css`, `src/game/run.ts`)
- New `screen === 'next'`: Ink Tag cards + Reroll on the left, next room buttons (or single Curator button) on the right; room buttons locked until a tag is picked; picking stays on Next, applies the tag, saves the run and unlocks rooms. Supply/Refuge leave → Next with no reward cards. `View Route / Hide Route` overlay. Boss → results (unchanged results screen with `Run Again / Hideout / Return to Title`). Continue/full map unchanged.
- Removed HUD Guard Stagger bar and boss poise bar; HUD hints updated (no stagger bar text); Move List and pause sheet rewritten around attack classes, guard ring, solid bodies and Next flow; HUD audio wired for new events.
- Hooks: `autoPickReward` stays on Next, `nextNode(nodeId)`, `autoWinCombat` → Next/results, `autoPlayCombat` returns `screen: 'next'`, `getState().routeOpen`.

### Bot, tests, tools, docs
- `src/game/bot.ts`: class-aware jumping (45–400 ms window, double-jump for sequential waves), airborne special immunity, normal spacing/blocking, stable guard hold, RED roll fallback, panic neutral Burst, run counted as actionable, ignores `spawn` targets.
- Unit tests: **123 in 8 files**, incl. new `rework.test.ts` (20) and `sim-soak.test.ts` (10 seeded full runs), expanded `pixel-art.test.ts` (5).
- E2E: **20 tests in 4 specs** updated for Next flow, warnings, HUD removal, deterministic real-key parry test.
- Tools: `rig-sheet.mjs` (28 state sheets + silhouette + 7 close-ups), `pixel-qa.mjs` (31 captures, self-checking), `visual-qa.mjs`, `visual-qa-boss.mjs`, `bot-run.mjs`, `dev-shot.mjs`.
- Docs: `README.md`, `docs/art-bible.md`, `docs/combat-design.md`, `docs/test-plan.md`, manifest v1.3.0, this plan and the build log `.logs/2026-12-24-entry-defense-rework.md`; `docs/screenshots/` regenerated (69 images).

---

## 3. Explicitly not in this pass (next)

1. **Training room / dojo** with infinite HP/MP, input history and move/parry timing feedback.
2. **Run-level item inventory** and Supply item offers (Chroma Bombs remain per combat room).
3. **Dedicated retro audio pass** (new cues reuse the existing synth palette).
4. **Real-hardware checks & human balance tuning** (physical pad parry feel, real-GPU WebGL, difficulty curve across tag sets).
5. **Performance optimisation** and optional Aseprite/sprite-sheet pipeline if hand-tuned frames are wanted later.

---

## 4. Technical plan & status

| Area | Decision | Status |
|---|---|---|
| Engine / build | Phaser 4.3.0, Vite 8, TypeScript strict | Done |
| Pixel rendering | `PixBuf` rasteriser + baked nearest-neighbour textures; per-fighter modules; 80×80 cells + 1 px border; 2× | Done |
| Simulation | Pure 60 Hz `CombatSim`; entry lanes, solid bodies, defense classes, roll i-frames, Guard Badge, poise, exit gating, tiered deaths | Done |
| Enemies | 6 rebuilt chibi identities with kits, cooldowns, phase-2 adds from side lanes, AI special selection | Done |
| Flow / UI | Compact Next screen + View Route, HUD bars removed, diegetic guard/poise indicators, rewritten Move List/pause rules | Done |
| Ink Tags | 25 tags (21 base + 4 unlockable), Steady Drip, 25 unique 24×24 seals | Done |
| Input | 8 keyboard / 4 pad actions, held Defend, `pollMenu()`, live `commandDir()` | Done |
| Audio | Existing Web Audio synth + new event mappings | Partial (retro pass later) |
| Tests | **123 unit tests / 8 files**, **20 E2E tests / 4 specs** | Done |
| Visual QA | `rig-sheet` 37 files, `pixel-qa` 31 captures (`failures []`), `visual-qa` + `visual-qa-boss`, `bot-run` (QA-WIN-1 + SOAK-E victory), 69 screenshots | Done |
| Docs | README, PLAN, AGENTS, art bible, combat design, test plan, manifest v1.3.0, build log | Done |

Project layout and file map are in `README.md`; cell/art standards are in `docs/art-bible.md`; exact rules and numbers are in `docs/combat-design.md`.

---

## 5. Verification snapshot (final, quiet workspace)

- `npm.cmd test` — **123/123 passed, 8 files**: `data-run` 19, `input` 9, `combat` 12, `tags` 14, `lf2` 43, `pixel-art` 5, `rework` 20, `sim-soak` 1 (~2.2 s).
- `npx.cmd tsc --noEmit` — clean.
- `npx.cmd playwright test` — **20/20 passed** in 3.2 min: `smoke` 4, `controls` 4, `combat` 8 (incl. deterministic real-key Perfect Parry + stale-guard block, exit gate → Next screen, HUD bars gone), `roguelike` 4 (Next + support rooms + boss, bot full run on QA-WIN-1, defeat/abandon, Hideout).
- `npm.cmd run build` — clean; JS 1,991.04 kB raw / 545.62 kB gzip, CSS 76.66 kB / 13.59 kB gzip.
- `npm.cmd run validate` — **0 problems**: manifest v1.3.0 (12 entries: 8 code-generated groups, 4 external packages/fonts), 30 source files with no external asset references.
- Preview smoke on built `dist/` — title NEON INK, renderer 1, bot-cleared first room → Next, zero errors.
- **Bot soak:** `bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll --shots` — victory, 7 rooms, HP 67/100, 41 marks, zero console errors; `--seed=SOAK-E --style=flow --asc=1 --unlockAll` — victory, 7 rooms, HP 45/90, 41 marks, zero errors. Sim-level `sim-soak.test.ts`: 10/10 runs victory (street/flow/ink, asc 0–3), every signature special cast organically.
- **Visual QA:** `rig-sheet.mjs` → 37 files, 0 errors; `pixel-qa.mjs` → 31 captures, `failures []`, 0 errors; `visual-qa.mjs` + `visual-qa-boss.mjs` → victory results, 0 errors. 69 curated images copied to `docs/screenshots/`.
- **FPS:** title 60.01 fps (p95 17.8 ms), 3-enemy combat 60.01 fps (p95 18.7 ms) on software WebGL.

---

## 6. Backlog (post-pass)

- Training room + live input history / parry timing trainer; run-level item inventory / Supply item offers; dedicated retro audio pass; performance profiling/optimisation; real-hardware controller/WebGL/display checks; human balance pass on the boss and tag sets.
- More enemy types/hazards only after the core loop feels approved in human play.
- Optional daily seeds/leaderboards, local co-op, touch layout, desktop wrapper.
