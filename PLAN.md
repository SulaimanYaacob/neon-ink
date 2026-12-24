# NEON INK — Game Plan v1.5 (dark-fantasy rework, Slice A) — DELIVERED

**Working title:** NEON INK  
**Platform:** Desktop browser, 16:9 1280×720 stage on a 640×360 logical pixel grid (×2 nearest-neighbour)  
**Stack:** Phaser 4.3.0 + TypeScript 7 + Vite 8; DOM/CSS pixel UI; Web Audio synthesis; Playwright + Vitest  
**Location:** `D:\beat-em-up`  
**Status:** **Slice A — dark-fantasy rework** is implemented and verified (full art/UI re-theme, male Inkbound Exile Rin with one neon-ink gauntlet, muted dark-fantasy enemy redesigns with second basic attacks and dedicated guard-stance art, RED Perfect-Parry rule, Warden champions, Shrine/Forge event rooms, 9-room 4-district story run, Accessibility toggles, Bestiary). **Slice B — Endless Depths** (endless mode, depth-gated Hideout unlocks, Cinder Pact / Ember Ward / Grave Tithe, persistent records) follows as the next slice.

---

## 1. Vision

**Pitch:** A fast, readable dark-fantasy pixel beat ’em up roguelike. Pick a fighter style, use three action buttons + directions, read colour-coded enemy specials, cut through nine rooms across four gothic districts, bargain at Shrines and temper your gauntlet at Forges, break two Warden champions, run for the exit gate after every clear, pick a tag and next room on one compact screen, and take the Reliquary back from The Curator.

**Design pillars**

1. **Simple controls, expressive combinations** — Attack / Jump / Defend + directions; `Defend + direction + Attack` supers; double jump; fresh Defend tap = Perfect Parry (now also negates RED); `Defend + Jump` Evade Roll.
2. **Readable dark-fantasy characters** — muted gothic silhouettes with tuned value ladders, warm-dark 1 px ink outlines, baked rim light, one signature detail each (Rin: a single oversized neon-ink gauntlet); class colours stay vivid (normal amber/paper, PURPLE violet, RED hot ember, YELLOW gold). Action-first poses: every windup reads by silhouette alone.
3. **Color-coded defense language** — Normal (block/roll/parry), PURPLE Roll-Breaker (block/parry/jump; roll fails), **RED Guard-Breaker (parry, roll, jump, outspace; block fails)**, YELLOW Jump-Only (jump only). Guard Badge absorbs one hit of any class.
4. **Diegetic feedback** — no HUD stagger/poise bars: a segmented rune-etched iron ward ring cracks around Rin, strong enemies show crack shards, a golden shell when fortified and shatter on BREAK; telegraphed entry warnings, class badges and blast markers carry the rest.
5. **Roguelike structure with events** — 9 rooms / 4 districts; Wardens at R5 give elite-odds tags + bonus Chroma; Shrine (curse → rare/epic tag) and Forge (Chroma → run-permanent tempers) each appear once; Supply/Refuge each once; Ascension 0–5.
6. **Accessibility** — high-contrast telegraphs and reduced-FX toggles persisted in options; a 9-entry Bestiary reachable from Title, Options and Pause.
7. **Testable from day one** — deterministic 60 Hz sim, 137 unit tests, 23 E2E tests, deterministic bot soak, visual QA tools, contact sheets.

---

## 2. Delivered in this pass (Slice A — dark-fantasy rework)

### Art (`src/game/art/*`, `src/game/pixelChars.ts`, `src/game/backgrounds.ts`, `src/game/pixelTags.ts`, `src/game/pixelItems.ts`)
- **Rin the Inkbound Exile** — lean male exorcist (88 px metric, ~4 heads) in a tattered charcoal hooded mantle, wraps, ragged tabard, oxblood sash, iron-toed boots; ONE oversized neon-ink gauntlet on the lead fist (Street cyan-teal, Flow ghost-green, Ink blood-rose). 30 anims / 90 frames per variant incl. `guardRaise(2)`, `guard(2)`, `guardHit(2)`.
- **Enemies** (size ladder + 2 basics + 1 special, all frames hand-authored):
  - Dull 92 px tomb-bell penitent brute + reliquary mallet (`ram` 4f).
  - Rusher 98 px bandaged flagellant speedster + bone cleaver (`rip` 4f).
  - Spitter 92 px plague-mask censer acolyte + verdigris tank/hose (`whip` 4f).
  - Gilded 108 px cathedral-plate executioner + piston gauntlets (`stomp` 4f).
  - Neon Rusher 112 px blade-saint duellist + energy blade (`crescent` 4f).
  - The Curator 140 px colossal anti-saint + giant roller (`backhand` 4f).
  - Variants: `warden_iron` (110 px, `wardenToll` 5f), `warden_sparks` (114 px, `sparkFlurry` 5f), `curator_ascendant` (142 px) → 12 sprite variants total.
- **Backdrops** — 8 dark-fantasy 640×360 pixel arenas (4 districts × drained/lit): Lantern Market, Arcade Alley, Rooftop Marquee, The Reliquary.
- **Seals & items** — 25 Ink Tag seals rebuilt as forged reliquary plates; 4 utility icons restyled (ink flask, gore carton, iron bomb, rune shield).
- **UI** — full dark-fantasy reskin (`src/pixel.css`, `src/styles.css`, `index.html`) with new Shrine, Forge, Bestiary and Accessibility styles.

### Combat & flow (`src/game/combat.ts`, `src/game/map.ts`, `src/game/run.ts`, `src/game/data.ts`, `src/app.ts`, `src/game/GameScene.ts`)
- **RED is Perfect-Parryable** (`hitPlayer` guard branch: fresh guard parry for normal/PURPLE/RED; stale RED still shatters guard; roll i-frames evade normal + RED; jump/outspace unaffected).
- **Second basics + specials + `crescent` blast** — `dull_ram`, `rusher_rip`, `spitter_whip`, `gilded_stomp`, `neon_crescent` (spawns a normal-class `crescent` blast), `boss_backhand`; boss patterns now include `boss_backhand` (with a fixed approach that actually reaches its 120 px range).
- **Wardens** (`warden: 'iron' | 'sparks'`): Gilded / Neon Rusher bases with HP ×1.7 / ×1.65, damage ×1.12, poise 100 / 65, dedicated patterns with YELLOW `warden_toll` / RED `spark_flurry`, 900 ms entry warning, Warden nameplate + aura, boss-style HUD strip, elite-odds reward + 10 bonus Chroma.
- **9-room / 4-district map:** R1 Skirmish; R2 [Skirmish|Support]; R3 [Skirmish|Elite]; R4 [Skirmish|Shrine/Forge]; R5 Warden; R6 [Skirmish|Elite]; R7 [Event B|Support B]; R8 [Skirmish|Elite]; R9 Curator. Both supports and both events offered once per run; district-4 density + Ascension backups.
- **Shrine:** deterministic unheld-curse + rare/epic-tag bargain (`makeShrineOffer`, `resolveShrine`); curses Frail, Blood Price, Leaden Arms, Empty Vessel, Hunted applied run-long via `loadout.curses`; silent when all held.
- **Forge:** `makeForgeOffers` / `canBuyTemper` / `buyTemper` / `leaveForge`; Whet Ink (+12% melee), Deep Breath (+30 ms parry window), Wide Arc (+15% crit radius) via `loadout.tempers`.
- **Save v2:** `RunState.version = 2` + `mode`, `curses`, `tempers`; `sanitizeRun` discards v1/invalid saves; `canSaveRun` allows `nextStep ≤ 8`; events save on accept/leave; Warden reward pending until tag pick.
- **Accessibility:** `Settings.highContrast`, `Settings.reducedFx` (defaults false, persisted) → `GameScene.setAccessibility` (bolder telegraphs/badges/foot rings; fewer sparks/flashes/shake).
- **Bestiary:** `src/game/bestiary.ts` + overlay (`screen === 'bestiary'`) from Title / Options / Pause, 9 entries with live move classes from `COMBAT_MOVES`.
- **Scene:** new anims mapping + variant selection (`enemyVariantOf`), guardRaise → guard → guardHit stance machine, class telegraph shapes for every new move, crescent blast marker/burst, Warden/Ascendant nameplates + auras, accessibility modes, all 4 districts pre-baked.
- **Bot:** danger detection generalized to every melee box/lane/blast (second basics, Warden moves, `crescent` blast) — still clears 10/10 seeded 9-room runs.

### Tests, tools & docs
- **Unit tests:** **137 in 9 files** — new `dark.test.ts` (13: second basics, Wardens, curses, tempers, RED live parry, class integrity); `data-run` (20) for 9-room map/events/v2 saves; `tags` (14); `pixel-art` (5) for 12 variants/heights/new kits; `sim-soak` still wins every seeded run.
- **E2E:** **23 in 5 specs** — new `dark.spec.ts` (Bestiary, accessibility persistence, full 9-room flow through Warden / Shrine / Forge / support / Curator); `smoke` (4), `controls` (4), `combat` (8), `roguelike` (4) updated.
- **Tools:** `rig-sheet.mjs` (new state sheets + `champions.png`), `pixel-qa.mjs` (4 districts / 15-node map), `visual-qa.mjs` (full 9-room run capturing Shrine/Forge/Warden/Bestiary/Curator), `bot-run.mjs` (event handling).
- **Docs:** README, PLAN, AGENTS, art bible, combat design, test plan, manifest v1.4.0, this plan and the build log `.logs/2026-12-24-dark-fantasy-rework.md`; `docs/screenshots/` regenerated.

---

## 3. Next slice (Slice B — Endless Depths, locked brief)

- **Entry:** Endless unlocked on Title after first Curator kill; `Descend` after any Curator win keeps the run; fresh Title Endless starts Depth 1 with style + Ascension (applies & stacks) and a starter draft (3 tags pick 1) + Cinder Pact boon if unlocked.
- **Structure:** Next screens in Endless = +1 Depth pick from 2–3 choices (combat / elite / Shrine / Forge / Supply / Refuge); forced Warden at depths 5/15/25…, forced **Ascendant Curator** (`curator_ascendant`, rotating modifier) at 10/20/30…; Cash Out available on every Next.
- **Cash Out:** bonus `2 × depth + 25 per 10-depth boss × (1 + 0.05 × asc)`; death banks half + normal marks.
- **Scaling:** ~+7% HP / +4% damage per depth linear; 6-affix rotation every 5 depths (Blood Moon, Frenzy, Iron Hide, Swift, Grasp, Sunder; rank I/II, max 2 active).
- **Unlocks (depth-gated, purchasable in Hideout):** **Cinder Pact** boon (Depth 5, ~30 marks), **Ember Ward** tag (Depth 5, ~40, stack ×2), **Grave Tithe** tag (Depth 10, ~50, stack ×2); unlocked tags enter reward pools of both modes; persistent best depth / best cash-out records; Cinder Pact toggle.
- **New temper:** Cinder Hoard (+1 Ember cap) joins the Forge.
- **Budget:** bot should reach ~Depth 15–20; story difficulty unchanged.

---

## 4. Technical plan & status

| Area | Decision | Status |
|---|---|---|
| Engine / build | Phaser 4.3.0, Vite 8, TypeScript strict | Done |
| Pixel rendering | `PixBuf` rasteriser, 80×80 cells + 1 px border, 2× nearest, dark-fantasy palettes + rim pass | Done |
| Simulation | Pure 60 Hz `CombatSim`: second basics, `crescent` blast, Wardens, curses/tempers, RED parry | Done |
| Enemies | 6 dark-fantasy identities + 2 Warden variants + Ascendant variant, two basics + specials | Done |
| Flow / UI | 9 rooms / 4 districts, Next, Shrine, Forge, Bestiary, Accessibility, dark-fantasy reskin | Done |
| Ink Tags | 25 tags, reliquary seals; cursed-bargain & Forge economy | Done |
| Input | 8 keyboard / 4 pad actions, held Defend, `pollMenu()`, live `commandDir()` | Done |
| Audio | Existing Web Audio synth; new event mappings | Partial (retro pass later) |
| Tests | **137 unit tests / 9 files**, **23 E2E tests / 5 specs** | Done |
| Visual QA | `rig-sheet`, `pixel-qa`, `visual-qa`, `visual-qa-boss`, `bot-run`; refreshed `docs/screenshots/` | Done |
| Docs | README, PLAN, AGENTS, art bible, combat design, test plan, manifest v1.4.0, build log | Done |
| Endless Depths | Slice B (see §3) | Next |

Project layout and file map are in `README.md`; cell/art standards are in `docs/art-bible.md`; exact rules and numbers are in `docs/combat-design.md`.

---

## 5. Verification snapshot (final, quiet workspace)

_Filled from the final QA pass — see `.logs/2026-12-24-dark-fantasy-rework.md` for the command outputs._

- `npm.cmd test` — **137/137 passed, 9 files**: `combat` 12, `dark` 13, `data-run` 20, `input` 9, `lf2` 43, `pixel-art` 5, `rework` 20, `sim-soak` 1, `tags` 14.
- `npx.cmd tsc --noEmit` — clean.
- `npx.cmd playwright test` - **23/23 passed** in 2.2 min, 5 specs (`smoke` 4, `controls` 4, `combat` 8, `roguelike` 4, `dark` 3).
- `npm.cmd run build` — clean (sizes in build log).
- `npm.cmd run validate` — **0 problems**: manifest v1.4.0 (12 entries), 31 source files with no external asset references.
- Bot soak `bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll` — victory in 9 rooms through Shrine/Forge/Warden/Curator, zero console errors.
- Visual QA tools (`rig-sheet`, `pixel-qa`, `visual-qa`) — zero page/console errors; screenshots refreshed.

---

## 6. Backlog (post-Slice B)

- Training room + live input history / parry timing trainer; run-level item inventory / Supply item offers; dedicated retro audio pass; performance profiling/optimisation; real-hardware controller/WebGL/display checks; human balance pass on Wardens, Ascendant Curator and Endless scalings.
- Daily seeds/leaderboards, local co-op, touch layout, desktop wrapper.
