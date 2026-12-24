# NEON INK — Game Plan v1.6 (dark-fantasy rework + Endless Depths) — DELIVERED

**Working title:** NEON INK  
**Platform:** Desktop browser, 16:9 1280×720 stage on a 640×360 logical pixel grid (×2 nearest-neighbour)  
**Stack:** Phaser 4.3.0 + TypeScript 7 + Vite 8; DOM/CSS pixel UI; Web Audio synthesis; Playwright + Vitest  
**Location:** `D:\beat-em-up`  
**Status:** **Slice A — dark-fantasy rework** and **Slice B — Endless Depths** are implemented and verified. The game is now a dark-fantasy gothic pixel roguelike: male Inkbound Exile Rin with one oversized neon-ink gauntlet, muted dark-fantasy enemy redesigns with two basics + a special each, dedicated guard-stance art, RED Perfect-Parry, Warden champions, Shrine/Forge event rooms, a 9-room / 4-district story run, Accessibility toggles and a Bestiary — plus the **Endless Depths** endless mode (Depth 1→, forced Warden every 5th depth, Ascendant Curator every 10th, 6-affix rotation, Cash Out, starter draft, Descend from a story win, depth-gated Hideout unlocks, records, saves and ember/pact FX). Training room, run inventory, a dedicated audio pass, real-hardware checks and optimisation remain deferred.

---

## 1. Vision

**Pitch:** A fast, readable dark-fantasy pixel beat ’em up roguelike. Pick a fighter style, use three action buttons + directions, read colour-coded enemy specials, cut through nine rooms across four gothic districts, bargain at Shrines and temper your gauntlet at Forges, break two Warden champions, run for the exit gate after every clear, pick a tag and next room on one compact screen, take the Reliquary back from The Curator — then descend into the Endless Depths for as long as you dare, cash out for marks, and unlock the Cinder Pact, Ember Ward and Grave Tithe.

**Design pillars**

1. **Simple controls, expressive combinations** — Attack / Jump / Defend + directions; `Defend + direction + Attack` supers; double jump; fresh Defend tap = Perfect Parry (also negates RED); `Defend + Jump` Evade Roll.
2. **Readable dark-fantasy characters** — muted gothic silhouettes on a tuned value ladder, warm-dark 1 px ink outlines, baked rim light, one signature detail each (Rin: a single oversized neon-ink gauntlet); class colours stay vivid (normal amber/paper, PURPLE violet, RED hot ember, YELLOW gold). Action-first poses: every windup reads by silhouette alone.
3. **Color-coded defense language** — Normal (block/roll/parry), PURPLE Roll-Breaker (block/parry/jump; roll fails), **RED Guard-Breaker (parry, roll, jump, outspace; block fails)**, YELLOW Jump-Only (jump only). Guard Badge absorbs one hit of any class. Endless Sunder can surface RED casts as PURPLE.
4. **Diegetic feedback** — no HUD stagger/poise bars: a segmented rune-etched iron ward ring cracks around Rin, strong enemies show crack shards, a golden shell when fortified and shatter on BREAK; Embers hover beside Rin's gauntlet; telegraphed entry warnings, class badges and blast markers carry the rest.
5. **Roguelike structure with events** — 9 rooms / 4 districts; Wardens at R5 give elite-odds tags + bonus Chroma; Shrine (curse → rare/epic tag) and Forge (Chroma → run-permanent tempers) each appear once; Supply/Refuge each once; Ascension 0–5.
6. **Endless Depths** — an endless mode with real stakes and real rewards: depth scaling, rotating affixes (max 2 active, rank I/II), forced champions, Cash Out vs death, depth-gated Hideout unlocks, records, saves for the hub, and a Descend option that carries your winning story build.
7. **Accessibility & intel** — high-contrast telegraphs and reduced-FX toggles persisted in options; a 9-entry Bestiary reachable from Title, Options and Pause.
8. **Testable from day one** — deterministic 60 Hz sim, 161 unit tests, 28 E2E tests, deterministic story and Endless bot soaks, visual QA tools, contact sheets.

---

## 2. Delivered — Slice B (Endless Depths)

### Core (`src/game/endless.ts`, `run.ts`, `map.ts`, `combat.ts`, `data.ts`, `bot.ts`, `src/core/{types,storage}.ts`)
- **Endless run state:** `RunState` (still schema v2) gains `endless: { depth, choices, maxDepth }`, `cinderPact`, `flags.cashedOut`. `startEndlessRun` (Depth 1, style + Ascension, 3-tag starter draft, Cinder Pact from unlock + toggle), `descendIntoEndless` (keeps HP/MP/Chroma/tags/curses/tempers/rerolls, resets path/stats/result), `choicesForRun`, Endless-aware `recordClearedNode` / `applyCombatOutcome` (boss floors do not end the run; elite odds for Elite/Warden/boss), `canSaveRun`, `sanitizeRun` validation for endless saves.
- **Depth structure:** `generateEndlessChoices` — Warden at 5/15/25…, Ascendant Curator at 10/20/30…, otherwise 2–3 distinct weighted rooms (always ≥1 combat); `depthDistrict` cycles 1–4 (Warden → 3, Ascendant → 4). `generateEncounter` routes depth nodes to `generateEndlessEncounter`: depth-driven hordes (wave sizes `min(7, 2+⌊d/5⌋+elite)` / `min(10, 3+⌊d/3⌋+elite)`, heavy budget `min(12, d≥5 ? ⌊(d+[2 if elite])/3⌋ : [1 if elite else 0])`, ≤2 Spitters per wave, Wardens bring retainers at 15+/25+, Ascension backups).
- **Scaling:** linear HP `×(1+0.07(d−1))`, damage `×(1+0.04(d−1))`; regular-enemy token cap `2+min(2,⌊d/10⌋)` (3 at Depth 10, 4 at Depth 20; boss adds stay 1). District combat multipliers are skipped in Endless.
- **Affix rotation:** 6 affixes, one enters every 5 depths, previous survives as rank II from band 2 (max 2 active). Blood Moon (special cooldown ×0.85/×0.75), Frenzy (recovery ×0.8/×0.65), Iron Hide (strong/Warden poise ×1.4/×1.8), Swift (speed ×1.12/×1.24), Grasp (roll cooldown ×1.25/×1.5), Sunder (RED→PURPLE 50%/100% at cast; effective class drives telegraph/badge/hitPlayer).
- **Ember Ward / Cinder Pact / Grave Tithe / Cinder Hoard:** blocked hits store Embers (cap 3, +1 per extra stack, +1 with Cinder Hoard); next Crit Sweep spends all Embers for an ink nova (radius 150+22·(e−1), 14 dmg + 16 poise per Ember, `ember` source); Cinder Pact rooms start with +1 Ember when Ember Ward is held and the first blocked hit bursts (18 dmg, 14 poise, radius 132, once per room); Grave Tithe heals 2 HP/stack on Finisher/Crit kills (incl. nova kills). New events `emberGain`, `emberNova`, `cinderBurst`, `titheHeal`; snapshot fields `depth`, `affixes`, `ascendantEncounter`, `ember`, `emberCap`, `cinderPact`, `cinderPactUsed`.
- **Cash Out & records:** `cashOutBonus = round((2d + 25⌊d/10⌋) × (100+5·asc) / 100)`; death banks `floor(bonus/2)`; normal marks `2×rooms + 4×elites`; Endless never touches `meta.wins`/`bestTimeMs`; updates `bestEndlessDepth`, `bestEndlessCashOut`, `bestCombo`, `runs`.
- **Hideout unlocks:** `boon_cinder_pact` (Depth 5, 30), `tag_ember_ward` (Depth 5, 40), `tag_grave_tithe` (Depth 10, 50); `unlockWithMarks` enforces `minDepth`; tags 27 (21 base + 6 unlockable), unlocks 11, tempers 4. New tag seals (Ember Ward flame-in-ward, Grave Tithe tombstone + tithe drop) in `pixelTags.ts`.
- **Meta:** `MetaState` gains `bestEndlessDepth`, `bestEndlessCashOut`, `cinderPact` (sanitized defaults 0/0/false).
- **Bot:** blast-escape steering now pushes off the wall toward distant enemies (prevents a 2-spitter stalemate); story soak stays 10/10 wins; **Endless soak reaches a mean max depth of 16.3** across 6 seeds (22, 23, 18, 13, 10, 12), every run reaching the Depth 10 Ascendant Curator.

### UI & scene
- **`src/app.ts` / `src/pixel.css`:** Title Endless button (locked until `wins > 0`, shows Best Depth / Cash-Out), Endless style select (`begin-endless`), Next hub (depth header, affix pills, forced Warden/Ascendant room buttons, opening draft heading, two-step Cash Out with preview/confirm, endless View Route depth log), Save/Continue hub, combat HUD (`#hud-depth`, `#hud-affixes`, `#hud-embers` pips, `#hud-pact`, `ASCENDANT CURATOR` boss title + depth tag), cash-out & death Results (bonus breakdown, depth log, records, Descend Again), story victory Descend button, Hideout records + depth-locked unlock buttons + Cinder Pact toggle, updated Move List/Bestiary copy, debug hooks (`startEndlessRun`, `cashOutRun`, `descendRun`, `toggleCinderPact`, `setEndlessBest`, `getState().endless`/`styleEndless`).
- **`src/game/GameScene.ts`:** Ember motes beside Rin's gauntlet (0..cap, read live from the sim), Cinder Pact ember pigment + rising motes + pulsing ready sigil until spent, `emberGain` puff/ring, `cinderBurst` rings (132 px) + sparks + `CINDER PACT` floater, `emberNova` ink-rose/ember-gold rings at the exact radius + spark field + `EMBER NOVA xN` floater, `titheHeal` rose/bone wisps + `+N` floater, ember hit sparks, Sunder visual cue; all respect `reducedFx`; zero new per-frame GameObjects.

### Verification assets
- **Unit:** new `tests/unit/endless.test.ts` (23 tests) + `tests/unit/endless-soak.test.ts` (6-seed Endless bot soak); updated counts in `data-run`, `tags`, `pixel-art`, `sim-soak` (depth-gated unlocks excluded from the story baseline pool) → **161 tests / 11 files**.
- **E2E:** new `tests/e2e/endless.spec.ts` (5 tests) → **28 tests / 6 specs**; `roguelike.spec.ts` Hideout counts updated to 11.
- **Tools:** new `tools/visual-qa-endless.mjs`; `docs/screenshots/` rebuilt with Endless captures; manifest v1.5.0.

---

## 3. Delivered — Slice A (dark-fantasy rework) — summary

- Full art/UI re-theme: Rin the Inkbound Exile (male, charcoal mantle/wraps, oxblood sash, one oversized neon-ink gauntlet, 88 px, 30 anims incl. `guardRaise/guard/guardHit`), six muted dark-fantasy enemy redesigns + `warden_iron` / `warden_sparks` / `curator_ascendant` variants (12 variants), 8 dark-fantasy backdrops (4 districts × drained/lit), reliquary tag seals & item icons, dark-fantasy UI reskin.
- Combat: RED Perfect-Parry; second basics `dull_ram`, `rusher_rip`, `spitter_whip`, `gilded_stomp`, `neon_crescent` (+ `crescent` blast), `boss_backhand`; Wardens of Iron/Sparks; curses & tempers; boss Backhand approach fix.
- Run: 9 rooms / 4 districts (The Reliquary), Shrine curse-bargains, Forge tempers, Warden reward (+10 Chroma, elite odds), save schema v2, Accessibility toggles, Bestiary (9 entries).
- See `.logs/2026-12-24-dark-fantasy-rework.md` and §2 above for details.

---

## 4. Explicitly not in these passes (next)

1. **Training room / dojo** with infinite HP/MP, input history and parry timing feedback.
2. **Run-level item inventory** and Supply item offers.
3. **Dedicated retro audio pass** (Endless/Ember events reuse existing cues or none).
4. **Real-hardware checks & human balance tuning** (physical pad feel, real GPU, difficulty curve at Asc 3–5 Endless, Cinder Pact / Ember Ward tuning).
5. **Performance optimisation** and optional Aseprite/sprite-sheet pipeline.
6. **Endless extras**: leaderboards / daily seeds, more affixes or rank III, Ascendant phase variants.

---

## 5. Technical plan & status

| Area | Decision | Status |
|---|---|---|
| Engine / build | Phaser 4.3.0, Vite 8, TypeScript strict | Done |
| Pixel rendering | `PixBuf` rasteriser, 80×80 cells + 1 px border, 2× nearest, dark-fantasy palettes + rim pass | Done |
| Simulation | Pure 60 Hz `CombatSim`: second basics, `crescent` blast, Wardens, curses/tempers, RED parry, Ember/Cinder/Tithe, Endless scaling & affixes | Done |
| Enemies | 6 dark-fantasy identities + 2 Warden variants + Ascendant variant; story district & Endless depth encounters | Done |
| Flow / UI | 9 rooms / 4 districts, Next (story + Endless hub), Shrine, Forge, Bestiary, Accessibility, Cash Out, Descend, Hideout depth gates/toggle, dark-fantasy + Endless styles | Done |
| Ink Tags | 27 seals (21 base + 6 unlockable incl. Ember Ward, Grave Tithe); 4 tempers | Done |
| Meta | Marks, 11 unlocks (3 depth-gated), Ascension 0–5, Endless records, Cinder Pact toggle | Done |
| Input | 8 keyboard / 4 pad actions, held Defend, `pollMenu()`, live `commandDir()` | Done |
| Audio | Existing Web Audio synth; new Endless/Ember events reuse existing cues | Partial (retro pass later) |
| Saves | v2 schema (`mode`, `curses`, `tempers`, `endless`, `cinderPact`); v1 discarded | Done |
| Tests | **161 unit tests / 11 files**, **28 E2E tests / 6 specs** | Done |
| Visual QA | `rig-sheet`, `pixel-qa`, `visual-qa`, `visual-qa-boss`, `visual-qa-endless`, `bot-run`; refreshed `docs/screenshots/` | Done |
| Docs | README, PLAN, AGENTS, art bible, combat design, test plan, manifest v1.5.0, build logs | Done |

Project layout and file map are in `README.md`; cell/art standards are in `docs/art-bible.md`; exact rules and numbers are in `docs/combat-design.md`.

---

## 6. Verification snapshot (final, quiet workspace)

_Filled from the final QA pass — see `.logs/2026-12-24-endless-depths.md` for command outputs._

- `npm.cmd test` — **161/161 passed, 11 files**: `combat` 12, `dark` 13, `data-run` 20, `endless` 23, `endless-soak` 1, `input` 9, `lf2` 43, `pixel-art` 5, `rework` 20, `sim-soak` 1, `tags` 14.
- `npx.cmd tsc --noEmit` — clean.
- `npx.cmd playwright test` - **28/28 passed** in 2.7 min, 6 specs (`smoke` 4, `controls` 4, `combat` 8, `roguelike` 4, `dark` 3, `endless` 5).
- `npm.cmd run build` - clean in 1.67 s; JS 2,205.40 kB raw / 607.98 kB gzip, CSS 132.74 kB / 23.95 kB gzip.
- `npm.cmd run validate` — **0 problems** (manifest v1.5.0, 12 entries).
- Bot soak `bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll` — story victory in 9 rooms, zero console errors; sim Endless soak mean Depth 16.3 (6 seeds).
- Visual QA tools (`rig-sheet`, `pixel-qa`, `visual-qa`, `visual-qa-boss`, `visual-qa-endless`) — zero page/console errors; screenshots refreshed.

---

## 7. Backlog (post-Slice B)

- Training room with parry timing trainer; run-level item inventory / Supply item offers; dedicated retro audio pass; performance profiling/optimisation; real-hardware controller/WebGL checks; human balance pass on Wardens, Ascendant Curator, Endless depth scaling/affixes and the new Hideout unlocks.
- Daily seeds/leaderboards, local co-op, touch layout, desktop wrapper.
