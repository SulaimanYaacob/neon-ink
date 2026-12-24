# NEON INK — Test Plan & QA Report (dark-fantasy rework, Slice A)

_Last verified: 2026-12-24, final quiet-workspace pass._

## Commands

```powershell
npm.cmd test                 # Vitest unit tests (9 files, 137 tests, ~2.5 s)
npx.cmd tsc --noEmit         # TypeScript strict type-check
npx.cmd playwright test      # Playwright E2E (23 tests / 5 specs, ~2.2 min quiet, dev server on :5173)
npm.cmd run build            # tsc + vite build -> dist/
npm.cmd run validate         # manifest / no-external-assets check
node tools/check-preview.mjs # built-dist smoke (needs `npm.cmd run preview` on :4173)
```

QA tools (need the dev server on http://127.0.0.1:5173; `?test=1` hooks; each writes captures under `test-results/`):

```powershell
node tools/rig-sheet.mjs test-results/rig-sheet      # 48 files: state sheets, silhouette, close-ups, champions
node tools/pixel-qa.mjs test-results/pixel-qa        # 31 self-checking captures, prints `failures []`
node tools/visual-qa.mjs test-results/visual-qa      # 26 screens: full 9-room run, Shrine/Forge/Warden/Curator
node tools/visual-qa-boss.mjs test-results/visual-boss  # 7 screens: boss map, boss fight, victory, refuge
node tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll --shots
node tools/fps.mjs
```

> Playwright and the QA tools wipe `test-results/` on every run. Don't edit source files while an E2E run is in flight (Vite HMR reloads the page and breaks timing assertions).

## Verification snapshot (final, quiet workspace)

| Check | Result |
|---|---|
| `npm.cmd test` | **137/137 passed**, 9 files, ~2.5 s |
| `npx.cmd tsc --noEmit` | clean (0 errors) |
| `npx.cmd playwright test` | **23/23 passed**, 5 specs, 2.2 min (quiet workspace; slower if other browsers share the CPU) |
| `npm.cmd run build` | clean; JS 2,150.56 kB raw / 595.07 kB gzip, CSS 114.31 kB / 20.87 kB gzip |
| `npm.cmd run validate` | **0 problems** — manifest v1.4.0 (12 entries: 8 code-generated groups + 4 external packages/fonts); 31 source files with no external asset refs |
| `check-preview.mjs` (built `dist/`) | title `NEON INK`, renderer 1, bot clears the first room → Next, zero errors |
| `bot-run.mjs` QA-WIN-1 street asc 0 | victory, 9 rooms, HP 90/100, 49 marks, 2 rerolls left, zero console errors; Shrine/Forge/Refuge auto-handled |
| `pixel-qa.mjs` | 31 captures, `failures []`, `errors []` |
| `rig-sheet.mjs` | 48 files, `errors []` |
| `visual-qa.mjs` / `visual-qa-boss.mjs` | 26 + 7 captures, zero page/console errors |

## Unit coverage (`tests/unit`, 137 tests / 9 files)

### `data-run.test.ts` (20)
Seed determinism, hashString, weighted picks, tag catalog (25 = 21 base + 4 unlockable), 3 styles / 8 unlocks / 6 ascensions, **9-room / 4-district map validity** (R5 Warden, R9 Curator, both supports and both events offered once), deterministic encounters for every node type incl. Wardens and district-4 scaling, `startRun` (v2), victory advancement + rewards + coat heal, unlockable/unique/stack rules, reroll, Supply, Refuge, a full seeded run advanced to the boss, defeat finalization, Hideout unlocks, v2 snapshot roundtrip/save bounds, **Shrine bargains / Forge tempers / Warden reward rules**, corrupt settings/meta sanitize, default store.

### `dark.test.ts` (13) — new
- Second basics are `normal`-class moves with distinct poses/roles; Dull Shoulder Ram connects up close and whiffs at mallet range; Gilded Quake Stomp is radial and Curator Backhand hits behind.
- Neon Rusher Crescent Cast launches a normal-class `crescent` blast: airborne Rin is hit, rolling evades.
- Warden of Iron = empowered Gilded with poise 100 and YELLOW Iron Toll; Warden of Sparks = empowered Neon Rusher whose Spark Flurry is RED (parryable, not blockable).
- Curses: Blood Price +20% damage taken, Frail is run-level, Hunted +15% HP for elites/Wardens; Leaden Arms +20% roll cooldown, Empty Vessel −20% MP gain.
- Tempers: Whet Ink +12% gauntlet strikes but not Ink Burst; Deep Breath widens the fresh guard window by 30 ms; Wide Arc extends Crit Sweep reach by 15% (hits at 180 px only with the temper).
- Hit-level matrix: a fresh guard parries Can Crusher (RED), a stale guard is shattered; YELLOW stays un-parryable and RED parryable.

### `pixel-art.test.ts` (5)
Every rendered frame of every variant (12 variants incl. `warden_iron`, `warden_sparks`, `curator_ascendant`) is an 80×80 cell with a fully transparent 1 px border and non-empty interior; distinct idle silhouettes and unique variants; full kit coverage (new anims `guardRaise/guard/guardHit/ram/rip/whip/stomp/crescent/backhand/wardenToll/sparkFlurry`), 6-frame distinct deaths, height ladder (Rin 88 → Curator 140, Warden 110/114, Ascendant 142); 25 unique tag icons.

### Unchanged feature suites
- `combat.test.ts` (12), `input.test.ts` (9), `lf2.test.ts` (43), `rework.test.ts` (20) — still green on the new flow (defense matrix incl. RED parry at hit level in `dark.test.ts`, entries, solid bodies, guard/poise, tiered deaths).
- `tags.test.ts` (14) — elite node now sits at step 5; reward pools unchanged.
- `sim-soak.test.ts` (1 test, 10 seeded bot runs) — **all 10 seeds win 9-room runs** (street/flow/ink, asc 0–3) through Wardens/Shrine/Forge with healthy margins.

## E2E coverage (`tests/e2e`, Playwright, 23 tests / 5 specs)

### `smoke.spec.ts` (4)
Title + menus, keyboard arrow focus, new-run flow (style select → intro → map → combat → Next → save/continue), Continue hidden without save + **15 map nodes in 4 district columns**.

### `controls.spec.ts` (4)
Keyboard rebind/conflicts/profiles, remapped pause + Esc pause, controller remap, settings persistence (volume/deadzone/shake/rumble).

### `combat.spec.ts` (8)
Real-time controls + 60 fps HUD; LF2 commands (Chroma Wave / Ink Burst MP costs sampled at execution, manual pickups, bomb slot); Defend+direction live-only; exit gate — stage clear opens the gate, no auto-finish, run right through to Next with locked rooms; remapped keys; deterministic real-key Perfect Parry → Crit Sweep; blocked pickups; HUD bars mirror sim.

### `roguelike.spec.ts` (4)
Hideout unlocks → style select → seeded run; compact Next save semantics + Continue on the 9-room route map; defeat/abandon results; **bot completes a full 9-room run through real combat inputs** (QA-WIN-1, all unlocks) incl. Shrine/Forge/support handling.

### `dark.spec.ts` (3) — new
1. Bestiary opens from Title and Pause, shows all 9 entries with class icons and how-to-answer lines; selecting every entry updates the move table; Esc returns to Pause when opened from Pause.
2. Accessibility toggles (`highContrast`, `reducedFx`) persist across reload and reach the scene state.
3. Full 9-room flow: 4 districts / 15 map nodes, Warden chamber, Shrine and Forge event screens (accept/leave + buy/leave), Support rooms, Curator win → results with route history, zero errors.

## Visual QA & docs artifacts

- `docs/screenshots/` — 91 curated PNGs regenerated from the final build: title, Bestiary (2), Hideout, Style select, Options (accessibility), Controls, Map, Combat (start/action/guard/guard-ring/guard-break/parry/crit/roll/double jump/run/burst), Exit gate locked/open, Shrine, Forge (+ bought), Next (locked/unlocked/route/after support/warden reward), Warden fight, Boss (map/start/fight), Victory, Supply, Refuge, Pause, Move List, tag/item sheets, roster + silhouette, champions sheet, guard stance sheets, 7 close-ups and every attack/special contact sheet.
- `tools/rig-sheet.mjs` output — 48 files: 38 `rigLineup` states, silhouette, 7 close-ups, `champions.png`.

## Bot & balance notes

- Bot soak on QA-WIN-1 (street, asc 0, all unlocks): victory, 9 rooms, HP 90/100 at the end, 49 marks. Warden of Sparks (room 5 by this seed) cleared with HP 94/100; Curator cleared at 90/100.
- `sim-soak.test.ts`: 10/10 seeds win; mean room time ≈ 18–38 s per room depending on room type (QA-WIN-1 full run ≈ 3.5 min of combat in-page).
- RED is now parryable — the bot still guards/rolls/jumps by class; `dark.test.ts` covers the live hit-level matrix.

## Manual QA checklist (for a human pass)

1. **Title → Bestiary** (all 9 tabs via click and Left/Right), **Options → Accessibility**: toggle both, reload, confirm persisted and HUD/telegraphs change in combat.
2. **Style select → new run**: map shows 4 district columns / 15 nodes; R1 combat warnings, guard stance (raise → loop → recoil), RED enemy special parried on a fresh Defend tap, RED blocked on a held guard (shatter + Guard Break).
3. **R4 event**: Shrine — accept a bargain (curse pill appears on Next/Map/Results), check Frail clamps HP, Hunted buffs a Warden; Forge — buy a temper, confirm Chroma deducted and effect applied.
4. **R5 Warden**: enter, confirm Warden nameplate/aura, HUD strip reads `WARDEN`, test Iron Toll (jump) or Spark Flurry (parry), win → Next shows `WARDEN FELLED`, elite odds and +10 Chroma.
5. **R9 Curator** in The Reliquary: Backhand Roller triggers when close, phase 2 adds Gallery Sweep / Color Rain; win → Results shows 9-room route and victory copy.
6. **Save hygiene**: mid-run reload on Map/Next continues; a v1 save in localStorage is discarded and Continue stays hidden.
7. **Pause → Bestiary → Esc** returns to the pause sheet with combat still paused.

## Known gaps

- No training room / input-history trainer yet.
- Audio is still the shared procedural synth; no dedicated dark-fantasy score pass.
- Endless Depths (Slice B) is not part of this pass — `curator_ascendant` art and `ascendant` combat/snapshot plumbing exist but are not reachable from the story UI yet.
- Real-hardware controller / GPU checks and an extended human balance pass on Wardens/Curator remain.
