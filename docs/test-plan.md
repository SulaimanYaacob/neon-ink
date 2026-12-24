# NEON INK - Test Plan & QA Report (entry / defense / character-rework pass)

## Commands

| Command | Purpose |
|---|---|
| `npm.cmd test` | Vitest unit/contract suite (123 tests, 8 files, ~2.2 s) |
| `npx.cmd tsc --noEmit` | Type-check the whole repo (clean) |
| `npx.cmd playwright test` | Real-browser E2E (20 tests, 4 specs, ~3.2 min; expects dev server on :5173 or starts it) |
| `npm.cmd run build` | Type-check + production build (`dist/`) |
| `npm.cmd run validate` | Asset manifest/source validation (30 source files, 0 problems) |
| `node tools/check-preview.mjs` | Preview smoke against `dist/` on :4173 (needs `npm run preview`) |
| `node tools/rig-sheet.mjs [outDir]` | 28 state sheets + silhouette + 7 close-ups (37 files) |
| `node tools/pixel-qa.mjs [outDir]` | 31-capture self-checking gameplay/UI QA pass (needs dev server) |
| `node tools/visual-qa.mjs [outDir]` / `visual-qa-boss.mjs [outDir]` | Documentation screenshots (title/menu/Next/shop/refuge/boss/results) |
| `node tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll [--shots]` | Full-run heuristic bot soak through the real UI |
| `node tools/fps.mjs` | Title + 3-enemy combat FPS sample (software WebGL) |

---

## Verification snapshot (final, quiet workspace)

- **Unit tests:** 123/123 passed, 8 files — `data-run` 19, `input` 9, `combat` 12, `tags` 14, `lf2` 43, `pixel-art` 5, `rework` 20, `sim-soak` 1.
- **Type check:** clean (`npx.cmd tsc --noEmit`).
- **Build:** clean (`tsc --noEmit` + Vite 8; JS 1,991.04 kB raw / 545.62 kB gzip; CSS 76.66 kB / 13.59 kB gzip).
- **E2E:** 20/20 passed in 3.2 min: `smoke` 4, `controls` 4, `combat` 8, `roguelike` 4.
- **Validate:** 0 problems — manifest v1.3.0 (12 entries: 8 code-generated asset groups incl. `art-pixel-fighters` sourcing `src/game/art/*`, 4 external packages/fonts), 30 source files with no external asset references.
- **Preview smoke:** title NEON INK, renderer 1 (Canvas auto-fallback), bot-cleared first room ends on `next`, zero errors.
- **Bot soak:** QA-WIN-1 street asc 0 victory (7/7 rooms incl. Curator, HP 67/100, marks 41, zero console errors); SOAK-E flow asc 1 victory (7 rooms, HP 45/90, marks 41, zero errors). Sim-level soak: 10/10 seeded runs victory (street/flow/ink, asc 0–3), mean 28.5 s per combat room, every signature special cast.
- **Visual QA:** `rig-sheet` 37 files with zero errors; `pixel-qa` 31 captures, `failures []`, zero errors; `visual-qa` + `visual-qa-boss` victory results, zero errors. `docs/screenshots/` regenerated with 69 curated images.
- **FPS:** title 60.01 fps (p95 17.8 ms), 3-enemy combat 60.01 fps (p95 18.7 ms) on software WebGL.

---

## Unit coverage (`tests/unit`)

### `data-run.test.ts` (19)
Map generation/branching, rewards/rarity, shop/refuge pricing and effects, run state persistence (`canSaveRun` with no pending reward/shop), marks, ascension scaling, tag catalog integrity (25 tags).

### `input.test.ts` (9)
Keyboard/gamepad bindings, reserved/system inputs, conflict resolution, profiles, menu polling, settings defaults.

### `combat.test.ts` (12)
Core sim: side-lane staging + staggered warnings + run-in before activation; 3-hit combo; enemy AI attacks; Dull kill → victory + Chroma; two-wave spawn (second wave staged then enters); command supers; tag hooks; boss phase 2 (adds enter from side lanes); outcomes. Helpers updated with `waitForSpawns()` (advance until no enemy is in `spawn`).

### `tags.test.ts` (14)
Tag effect coverage (Stain, Echo Jab, Ricochet Ink, Aftershock, Splat Dash, Phantom Mark, Lingering Color, Vampiric Ink, Steady Drip, Tough Hide, Paint Blood, Last Stroke, Second Wind…), roll-tag cooldowns/i-frames via `rollIFramesMs`, helper `ready()` waits out entry.

### `lf2.test.ts` (43)
LF2 movement/combat rules carried forward and adapted: run/double jump, 3-hit chain, guard chip, supers/costs, wake-up immunity, manual pickups + blocked reasons, MP regen, Perfect Parry → Crit Sweep, guard stagger/Guard Break, live-only super direction, strong-enemy poise, cleared-room exit flow. Entry-aware helpers (`ready()`). Roll i-frame assertions read `player.rollIFramesMs`.

### `pixel-art.test.ts` (5)
- Every frame of every anim/variant: 80×80 cell, transparent 1 px border, >40 opaque interior pixels.
- 7 distinct idle silhouettes, 9 unique variants.
- Per-enemy/enemy-shared attack frames differ (Dull vs Gilded `swing`, Rusher vs Neon Rusher `streak`).
- Full core + kit anim coverage per variant (`KITS`), unique anim lists, 6-frame death sequences with distinct frames (≥5 unique, frame 0 vs final differ), non-empty 28×28 head crops, tiered `PIXEL_HEIGHT` (Curator tallest ≥136, Rusher ≥ Dull, etc.).
- 25 unique 24×24 tag icons with coverage.

### `rework.test.ts` (20) — new
- **Entry lanes:** off-screen staging with warnings, untargetable during warning/run-in, alternating sides, both sides represented, warnings cleared; boss phase-2 adds announced on side lanes and run in.
- **Solid bodies:** walking into an enemy stops Rin at contact and never moves the enemy; running likewise; jumping clears body collision while airborne.
- **Defense matrix:** move class declarations (`normal/purple/red/yellow`); normal hits airborne, specials whiff at z > 26; roll i-frames evade normal + RED, fail against PURPLE + YELLOW; block chips normal + PURPLE (no launch, badge untouched) and parries both with fresh guard; RED + YELLOW bypass guard, full damage, no parry, `guardShattered`, `needDefendRelease`, guard reset/lock; Guard Badge absorbs any class (incl. RED/YELLOW) with ≥480 ms i-frames and no second hit during the window.
- **Specials in the live sim:** Dull selects `can_crusher` in range then falls back to `dull_swing` while cooling down; Rusher → `slide_sweep`, Gilded → `fault_line`, Spitter → `sticky_geyser` then `spitter_throw`; Neon Rusher → `neon_cross` from mid range with `cross` blast; Curator opens `verdict` and phase 2 uses `color_rain` (3 blasts) / `gallery_sweep` (5 staggered lane blasts); special cooldown set on cast, not on normals.
- **Blast matrix:** YELLOW gallery blast hits a grounded blocker (guard bypass); PURPLE colorRain hits through roll i-frames; YELLOW gallery blast whiffs over airborne Rin with `JUMP` evade.
- **Aerial live attacks:** actual `updateEnemyAttack` run of `dull_swing` hits airborne Rin; `can_crusher` whiffs with an `evade` JUMP event at RED.
- **Tiered deaths:** `enemyDeathDuration` per kind (800/1100/1800); lethal hit sets `dead/deathMs/deathDir/deathDurationMs`, `ko` carries `deathMs`, body persists mid-sequence then is removed after duration + 380; player defeat runs 1600 ms death within 1900 ms delay before `readyToFinish`.

### `sim-soak.test.ts` (1 test, ~1.3 s) — new
Full seeded runs at sim level using the real bot: 10 cases — QA-WIN-1, SOAK-A..D (street asc 0, required wins), SOAK-E (flow), SOAK-F (ink), SOAK-G/H (asc 1/2), SOAK-I (flow asc 3, non-required). Asserts all required wins, every signature special (`can_crusher`, `slide_sweep`, `sticky_geyser`, `fault_line`, `neon_cross`, `verdict`, `color_rain`, `gallery_sweep`) cast organically, and logs room times.

---

## E2E coverage (`tests/e2e`, Playwright)

Helpers: `openGame`, `getState`, `waitForScreen`, `startDebugRun`, `enterFirstCombat`, `calmAllEnemies` (re-applies the debug calm until every enemy has entered, no attack is in flight and Rin is idle — entry/recover cooldowns otherwise overwrite a single calm call).

### `smoke.spec.ts` (4)
- Boots to title, opens Hideout/Options, no console errors.
- Keyboard arrow navigation → focused buttons, Enter opens Move List, Esc closes.
- New run flow: style select → intro comic → map → combat (bot) → **compact Next** (3 cards, rooms locked, reroll, tag pick unlocks rooms and stays on Next, View Route toggles) → saved run → reload → Continue restores seed/step/tags on the map.
- Continue hidden without a save; map node structure.

### `controls.spec.ts` (4)
Keyboard rebinding/conflicts/profiles, remapped pause + Esc/Start system pause, mock gamepad defaults/remap/reserved/conflict/reset/in-game attack, settings persistence. (Pause tests call calmEnemies only for brief freezes; unaffected.)

### `combat.spec.ts` (8)
- Real-time movement/attack/jump/double jump/guard/roll/pause + ~60 fps + HUD hints (no Dash).
- Real-time commands (Defend+Right+Attack = Chroma Wave, Defend+Attack = Ink Burst, manual pickups, bomb slot/throw).
- Live-only super direction.
- **Stage-clear exit gate → compact Next:** clear with calm enemies; wait in place (no auto-finish); gate opens after 450 ms; run right through gate → `screen === 'next'`; Next reward cards visible, room buttons locked.
- Remapped keyboard keys control combat (U/O/P), hints show custom keys.
- **Perfect Parry (deterministic, real keys):** with AI calmed via `calmAllEnemies`, a fresh `l` keydown opens the 180 ms parry window; `enemyStrike(12, {stagger:22})` is parried (`parryCritMs > 0`, state guard, stagger 0, HP unchanged, hint `CRIT SWEEP READY`); Attack while holding Defend starts `crit_sweep` at 0 MP; after recovery, a stale held guard (>180 ms) only blocks the same strike (chip, stagger > 0, no parry).
- Blocked pickups: full MP shows `MP FULL`, soda stays, Attack falls back to jab.
- HUD mirrors sim: HP/MP, wave/room, portrait, item slot, boss poise & stagger bars absent (`#hud-stagger-bar`/`#hud-boss-poise` count 0), Guard Badge pip visible.

### `roguelike.spec.ts` (4)
- Hideout unlocks: buy Flow, style select gating, Ascension locked until win, Flow stats, unlock-all path.
- **Next screen + support rooms end-to-end:** after combat wins → Next with 3 reward cards and locked room buttons; picking a tag applies it, stays on Next, unlocks rooms, saves; Supply purchases + heal and `Leave Supply` → Next with no reward cards; Refuge rest/meditate → Next with no reward cards and no card grid; every room entered from Next; boss step → single Curator node (reward picked if pending) → boss combat → results `COLOR RESTORED`, marks > 15, saved run cleared; results → Hideout.
- Defeat by standing still (`advanceTime(60000)` runs the 1600/1900 ms defeat sequence), abandon from map (two-step, Esc cancels), abandon from pause → results reports.
- **Bot full run (QA-WIN-1, unlockAll):** drives the real UI: map → combat bot (`autoPlayCombat`) → Next (pick tag → 2 `.next-node.is-available` buttons) → shop/refuge → Next (no cards) → boss → results. Asserts victory, 7-room path ending in boss, marks ≥ 30, `Run Again` remembers style and offers Ascension.

---

## Visual QA & tooling artifacts

- `tools/rig-sheet.mjs` — 28 state sheets (`idle, move, run, attack, burst, jump, guard, roll, pickup, parry, crit, guardBroken, broken, throw, canCrusher, slideSweep, geyser, faultLine, neonCross, bossCharge, verdict, gallerySweep, colorRain, phase, hurt, death, down, getup`), pure silhouette sheet, seven 3× close-ups. Final run: 37 files, errors [].
- `tools/pixel-qa.mjs` — 31 captures: title; Move List fit (10 rows, 4 rule cards, no clipping/overlap, 650 px fit); item/tag icon sheets; route map; **warnings at wave start** (`04b-combat-warnings`, state-checked); movement/double-jump/guard/burst/roll/pause (HUD bars absent); manual pickup prompt/state; bomb held/throw; blocked pickup; locked gate; stage-clear open gate; **Next locked → unlocked → route overlay** (`15-next-locked`, `15b-next-unlocked`, `15c-next-route`) checks 3 cards, locked-node count = node count, pick persists on Next, route overlay has no duplicate choose actions; **diegetic guard ring** at stagger 66 and 88 (state + chip checks via `enemyStrike`) and Guard Break shatter + hint; **Perfect Parry + Crit Sweep** deterministic; poise-broken lineup. Final run: `failures []`, `errors []`, exit 0.
- `tools/visual-qa.mjs` + `tools/visual-qa-boss.mjs` — title, Hideout, style select, settings, controller settings, map, combat start/action, Next reward/unlocked/route, shop, Next after support, refuge, boss Next, boss start (with Curator entering), boss fights, victory. Zero page/console errors.
- `tools/bot-run.mjs` — full-run bot with UI choices. Fixed a policy bug where the `tags` map was missing from the state query, which had made `chooseRoom` downgrade elites to skirmishes; after the fix QA-WIN-1 follows the intended route (elites at steps 2/4/5) and wins at HP 67/100.
- `docs/screenshots/` — regenerated with 69 curated images: title, style select, settings, Hideout, Move List, pause, map, side-lane warnings, Next (locked / unlocked / route / after support / boss), shop, refuge, combat samples, guard ring (cracked / critical / break), parry, crit sweep, exit gate, boss start/fights, victory, bot results, roster + silhouette, 7 close-ups, and one-pose sheets for every signature special plus death/broken.

---

## Bot & balance notes

- The bot reads only `CombatDebugSnapshot` and emits ordinary input frames.
- Defense-aware logic: jumpable specials are jumped inside a 45–400 ms window (double jump for back-to-back gallery waves); specials are ignored while airborne; normal attacks/blasts are spaced or blocked; a held guard is never dropped while a blockable hit is pending; jumpable threats release guard a frame early; RED falls back to a roll; panic Ink Burst when trapped; `run` counts as actionable for defense; `spawn` enemies are ignored.
- Balance observations from soak runs: mean combat room 28.5 s; regular rooms usually end at full/near-full HP; elites and Curator account for almost all damage. Boss fights are the main failure point for weak tag sets (e.g. fresh_coat/heavy_line/quick_dry/aftershock/one_two + shop big_burst lost one earlier run before the bot-run policy fix); with the intended elite route QA-WIN-1 clears at 67/100 and SOAK-E flow asc 1 at 45/90.

## Performance

- Pure sim + Canvas/PixBuf rendering; measured 60.01 fps both on title and in 3-enemy combat (software WebGL, p95 17.8 / 18.7 ms) in headless Chromium.
- Boot now rasterises ~850 sprite frames (258 Rin, 39–56 per enemy) + head crops; E2E tests reach `ready` well within the 30 s timeout. Performance work remains intentionally deferred.

## Manual QA checklist

- Read the Move List and Pause sheets: confirm the four rule cards (defense classes, guard ring, jump rule, Next flow) are legible at 1280×720.
- Watch wave entry: warning plates at both edges, pip countdown, enemies running in; boss warning uses red-gold frame.
- During fights, verify each class reads by color and badge: normal orange diamond, PURPLE violet X, RED red !, YELLOW gold ^.
- Deliberately get Guard Broken: ring cracks cyan → amber → red → shatters; cracked icon remains while stagger decays.
- Fight Gilded/Neon Rusher/Curator: poise shards deplete, golden shell on fortify/recovery, shatter + BREAK! at 0; `broken` kneel.
- Kill each tier: death animation length scales regular < elite < boss; boss stays until results.
- Pick a tag on Next, confirm rooms unlock; reroll before picking; View Route; try leaving Supply/Refuge and confirm Next has no cards.
- Confirm Continue Run resumes at the route map at the right step after picking a tag.
- Confirm defeat takes ~1.9 s and results appear; abandon from Next/map/pause.

## Known gaps

- Training room with input history; run-level item inventory; dedicated retro audio pass; real-hardware/gamepad feel checks; human balance tuning on the boss; performance optimisation.
- Right-edge warning plates/floor markers can overlap the exit gate visually at lane y≈575–590 (cosmetic).
- Dense boss FX (overlapping blast warnings, shards, adds) is readable in captured frames but was not exhaustively frozen frame-by-frame in the pixel-qa tool (covered by agent QA and bot runs).
