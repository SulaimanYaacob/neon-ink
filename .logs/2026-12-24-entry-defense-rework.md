# NEON INK — Build Log: Entry, Defense Classes, Diegetic Indicators, Tiered Deaths & Compact Next Screen (2026-12-24)

This pass rebuilds the look and combat language of NEON INK around a simpler, more readable LF2-like core, while keeping the roguelike structure, tag economy and run flow intact.

## What changed

### 1. Full chibi character/enemy art redesign (`src/game/art/*`, `src/game/pixelChars.ts`)
- Froze an art contract in `src/game/art/types.ts` (80×80 cells, 79×79 art inside a 1 px transparent border, 2× nearest-neighbour, `PIXEL_ANIM_FRAMES`, `CharacterArtModule`) plus shared helpers in `src/game/art/kit.ts` (two-bone IK, eye/boot/fist primitives).
- `pixelChars.ts` is now a registry: seven hand-authored modules (`rin`, `dull`, `rusher`, `spitter`, `gilded`, `neonRusher`, `curator`) replace the old monolithic renderer. Every frame is drawn from scratch in hard pixels with flat 4–6 colour palettes and a 1 px ink outline; `enforceCellBorder()` strips the outer ring on every frame.
- 3–4-head chibi proportions, big heads/hands/feet, distinct body plan per fighter (idle silhouettes are all unique):
  - **Rin — Neon Courier brawler** (3 palettes): oversized teal bomber with cream shearling collar, chunky pink high-tops, high ponytail + long ribbon scarf, headphones, hip paint canister, wrapped fists. Street = teal/rose/cream; Flow = mint/cyan, deeper blue boots, pale mint scarf; Ink = rose jacket, gold collar/scarf, indigo pants/boots, gold soles. 86 poses per palette (258 frames).
  - **Dull**: squat lineman brute, tiny hooded head with pink visor slit, huge shoulders/forearms, rectangular paint-can mallet.
  - **Rusher**: whip-thin rubber-limbed speedster, swept-back pink crest, oversized fists/winged cleats, forearm cleaver.
  - **Spitter**: tiny hunched figure dwarfed by a huge pale mask, teal tank backpack (valve/gauge/fluid window) and looping hose.
  - **Gilded (elite)**: top-heavy armoured wall, tiny gold helm, asymmetric pauldrons/piston gauntlets, violet cape.
  - **Neon Rusher (elite)**: tall sleek showman duelist, long indigo coat, wide-brim hat, forked ribbon scarf, long mint energy blade.
  - **Curator (boss)**: colossal regal/monstrous body — golden halo, tall ivory mask, hunched violet coat mass, giant roller staff; uses nearly the whole cell.
- New `PixelAnim` set: core `idle(4) walk(6) run(6) jump(1) fall(1) land(1) hurt(1) launched(1) down(2, rim) getup(2, rim) death(6)` + per-fighter kits (`flip/jab/cross/finisher/streak/dive/guard/parry/roll/guardBroken/pickup/burst/wave/rising/slam/itemThrow/crit`, `swing`, `canCrusher`, `slideSweep`, `throw`, `geyser`, `faultLine`, `neonCross`, `neonCross`, `bossCharge`, `verdict`, `gallerySweep`, `colorRain`, `phase`, `broken`). Removed `spawn`, `ko`, `bossSlam`, `bossRain`.
- `headCrop(variant, 28|30)` provides 28×28 warning icons (+ ink silhouette) and the mirrored 30×30 HUD portrait without storing extra sprites.

### 2. Side-lane enemy entries & solid bodies (`src/game/combat.ts`)
- Every wave enemy stages off-screen (`x = -34` / `1314`, state `spawn`) with an `EntryInfo` plan; a side-lane warning counts down (`ENTRY_WARNING_MS = 800` + 420 ms per order, boss 900 ms; up to 2 warnings per side) while the enemy is hidden, untargetable and harmless. When the warning ends it runs visibly into the arena and becomes active with a per-kind opening cooldown. Boss phase-2 Dull adds enter the same way (left/right, 420/760 ms warnings). No continuous respawns.
- `debugSnapshot()` now reports `warnings` (`id/kind/side/laneY/remainingMs/totalMs`) and enemy entry fields (`entrySide/entryWarnMs/entryWarnTotalMs/entryEntering/entryLaneY`).
- **Rin never pushes enemies by walking/running**: `movePlayer`/`playerBlockedAt` stop her at body contact; `resolvePushboxes` only nudges the enemy out of any residual overlap. Attacks and knockback still move bodies; enemies steer around each other; entering/dead bodies never collide.

### 3. Defense classes + jump rule (`src/game/combat.ts`)
- Jump is mobility / air-attack positioning only. **Normal enemy attacks hit airborne Rin** in footprint. Special classes whiff while `p.z > JUMP_EVADE_Z (26)` (about 52–668 ms of the 720 ms jump); live melee and blasts emit `evade` (`JUMP` / `ROLL`).
- `AttackClass = normal | purple | red | yellow` on every move:
  - **normal**: block (20% chip + stagger), roll i-frames, Perfect Parry -> crit; hits airborne.
  - **PURPLE (Roll-Breaker)**: block, parry or jump; **roll i-frames fail**.
  - **RED (Guard-Breaker)**: roll i-frames, jump or outspace; **block and parry fail** — guard is knocked away/reset (`needDefendRelease`, `guardLockMs >= 280`, `guardStagger = 0`, `guardShattered` event).
  - **YELLOW (Low / Jump-Only)**: **jump only**; block, roll and parry all fail (guard bypassed like RED).
- **Guard Badge** is a true one-hit shield: absorbs any otherwise-connecting hit of any class (unguarded, or guard bypassed by RED/YELLOW), grants 500 ms i-frames (`shieldAbsorb` + `shieldBreak`), never consumed by blocked/parried/rolled hits.
- Roll i-frames moved from `invulnMs` to `rollIFramesMs` and are class-aware.

### 4. New enemy kits, AI, telegraph classes
- **Dull**: `dull_swing` (normal mallet) + `can_crusher` (**RED** 720/140/820 overhead mallet slam, 150×92, launch).
- **Rusher**: `rusher_dash` (normal dash) + `slide_sweep` (**YELLOW** 430/260/520 low skid, jump-only).
- **Spitter**: `spitter_throw` (normal glob blast) + `sticky_geyser` (**PURPLE** 560/80/760 targeted burst under Rin).
- **Gilded**: `gilded_slam` (normal) + `fault_line` (**RED** 800/160/900 wide slam).
- **Neon Rusher**: `neon_dash` (normal) + `neon_cross` (**PURPLE** 480/80/720 targeted X-slash field from mid range).
- **The Curator**: `boss_sweep` + `boss_charge` (normal), `verdict` (**RED** 860/160/980 wide slam); phase 1 pattern `verdict, boss_sweep, boss_charge, boss_sweep`; phase 2 (<=50% HP, invulnerable roar, two Dull adds) adds `gallery_sweep` (**YELLOW** 5 sequential floor waves) and `color_rain` (**PURPLE** 3 blasts around Rin) with pattern `color_rain, gallery_sweep, verdict, boss_charge, boss_sweep, gallery_sweep`.
- Specials go on `ai.specialCooldownMs` (3000–3600 ms; normals do not). AI picks specials when in range/ready, otherwise falls back to normals.

### 5. Diegetic indicators (HUD bars removed) (`src/game/GameScene.ts`, `src/app.ts`, `src/pixel.css`)
- Removed `#hud-stagger-bar` and `#hud-boss-poise` (plus Canvas poise strips).
- **Player guard ring** around Rin: 6 chunky segments showing `1 - guardStagger/100` while guarding; cracks/disappears as blocks land, flashes red/pulses at >=70, shatters outward on `guardBreak`/`guardShattered`; a cracked shield icon lingers beside Rin while stagger decays after guard release.
- **Strong enemies** (Gilded 70 / Neon Rusher 50 / Curator 140 poise): orbiting crack shards (cyan → gold → red, cracking/gapping as poise drops), solid pulsing golden shell when fortified (`poiseFortifyMs > 0`), shatter + existing `BREAK!` floater at 0; `broken` kneel frames in `hurt`.
- Scene FX: warning plates (chevron, enemy head crop, 1–3 countdown pips, red-gold boss frame), entry speed lines/dust, class-coloured ground telegraphs + overhead class badges (normal hollow orange diamond, PURPLE violet diamond+X, RED red notched square+!, YELLOW gold triangle+^), blast markers (geyser/cross/gallery/colorRain/glob), class-coloured enemy swing/blast/evade/parry/crit/guard-shattered effects.

### 6. Tiered death sequence
- `ENEMY_DEATH_MS_REGULAR = 800` (Dull/Rusher/Spitter), `ELITE = 1100` (Gilded/Neon Rusher), `BOSS = 1800` (Curator), `PLAYER_DEATH_MS = 1600`, `DEFEAT_DELAY_MS = 1900`.
- Lethal hits mark bodies inert immediately (`dead`, `deathMs = 0`, `deathDir`); 6-frame `death` anim (snap → tumble → bounce → settle → hold) mapped from `deathMs / deathDurationMs`, flipped by `deathDir`, with ink splash/palette-drain dissolve in GameScene. Enemy bodies are removed after `deathDurationMs + 380`; Curator persists until results. `ko` events carry `deathMs`.
- Defeat: player death anim plays for 1.6 s during the 1.9 s defeat delay before results.

### 7. Compact Next screen (`src/app.ts`, `src/game/run.ts`, `src/pixel.css`)
- New `screen === 'next'` replaces the old `reward -> map` loop. After exit-gate crossing + 0.44 s wipe: left = up to 3 Ink Tag cards + Reroll; right = next step's room buttons (or single Curator button at step 6). Picking a tag applies it, stays on Next, unlocks the rooms and saves; rooms are `LOCKED`/disabled while a reward is pending. Reroll only before picking.
- Supply/Refuge leave to Next for the following step with no reward cards (empty "Choose your next room" panel). `View Route / Hide Route` toggles a read-only route overlay in place. Boss step shows pending reward + single boss room; boss win goes to the unchanged results screen. Zero-choice rewards unlock immediately.
- `canSaveRun` unchanged in shape (saved only with no pending reward/shop/result); Continue resumes on the full map at the next step. New run start still opens the full route map.
- Debug hooks: `autoPickReward()` stays on Next; `nextNode(nodeId)`; `autoWinCombat()` routes regular wins to Next; `autoPlayCombat()` returns `screen: 'next' | 'results'`; `getState().routeOpen`.
- HUD copy/Move List/pause rules rewritten for attack classes, guard ring, solid bodies and Next flow; hints drop stagger-bar references. Sound cues wired for `entryStart/entryDone/evade/guardShattered/gallerySweep` and class telegraphs.

### 8. Bot, tests & tools
- `src/game/bot.ts`: class-aware danger handling — jumps PURPLE/RED/YELLOW when the hit is due 45–400 ms ahead (double-jump for waves), ignores specials while airborne, spaces/blocks normal attacks and globs, never flickers guard while a blockable hit is coming, rolls RED as fallback, panic neutral Ink Burst; treats `run` as actionable for defence; ignores `spawn` enemies.
- Unit tests: **123 tests in 8 files** — new `rework.test.ts` (20: entry/warnings, solid bodies, defense matrix, Guard Badge, special AI, aerial rules, tiered deaths) and `sim-soak.test.ts` (10 full seeded runs at sim level across seeds/styles/ascensions, asserting victory and organic casts of every signature special); extended `pixel-art.test.ts` (5: full kit coverage, 6-frame death distinctness, head crops, height tiers); updated helpers in `combat/lf2/tags` for entry timing and `rollIFramesMs`.
- E2E: updated all 20 specs for Next flow, HUD removal, side-lane entries, `calmAllEnemies` helper, deterministic real-key Perfect Parry test (fresh press parries; stale held guard only blocks).
- Tools: `rig-sheet.mjs` 28 state sheets incl. every new special; `pixel-qa.mjs` updated (warnings capture, Next locked/unlocked/route, diegetic guard ring/break via strike hook, deterministic parry+crit) with 31 captures; `visual-qa.mjs`, `visual-qa-boss.mjs`, `bot-run.mjs`, `dev-shot.mjs` updated for Next flow (bot-run policy bug fixed so elites are chosen per the intended healthy-and-tagged rule).

## Verification snapshot (final)
- `npm.cmd test`: **123/123 passed, 8 files** (data-run 19, input 9, combat 12, tags 14, lf2 43, pixel-art 5, rework 20, sim-soak 1) in ~2.2 s.
- `npx.cmd tsc --noEmit`: clean.
- `npx.cmd playwright test`: **20/20 passed in 4 specs** (smoke 4, controls 4, combat 8, roguelike 4) in 3.2 min on a quiet workspace.
- `npm.cmd run build`: clean — JS 1,991.04 kB raw / 545.62 kB gzip, CSS 76.66 kB / 13.59 kB gzip.
- `npm.cmd run validate`: **0 problems** — manifest v1.3.0 (12 entries: 8 code-generated groups, 4 external packages/fonts), 30 source files with no external asset references.
- Preview smoke (`tools/check-preview.mjs` on built `dist/`): title NEON INK, renderer 1 (Canvas auto-fallback), bot-cleared first room → Next screen, zero errors.
- Bot soak: `tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll --shots` — **victory**, 7 rooms (all elites, Curator), HP 67/100, 41 marks, zero console errors; `--seed=SOAK-E --style=flow --asc=1 --unlockAll` — victory, 7 rooms, HP 45/90, 41 marks, zero errors. Sim-level soak: 10/10 runs victory (street/flow/ink, asc 0–3), 69 rooms, mean 28.5 s per room; every signature special cast.
- Visual QA: `rig-sheet.mjs` → 37 files (28 state sheets + silhouette + raw + 7 close-ups), zero errors; `pixel-qa.mjs` → 31 captures, `failures []`, zero errors; `visual-qa.mjs` + `visual-qa-boss.mjs` → victory results, zero errors. `docs/screenshots/` regenerated with 69 curated images.
- FPS (`tools/fps.mjs`): title 60.01 fps (p95 17.8 ms), 3-enemy combat 60.01 fps (p95 18.7 ms) on software WebGL.

## Notes / deferred
- Training dummy room, run-level item inventory/Supply item offers, dedicated retro audio pass and performance optimisation remain deferred to following slices.
- Right-edge lane warnings/floor markers can visually overlap the exit gate when a lane sits at y≈575–590 (cosmetic only).
- Blast detonation FX for geyser/colorRain/gallery and guard-shatter were exercised in bot runs and lineup sheets; individual frozen captures live in the agent QA archive, not all in `docs/screenshots/`.
