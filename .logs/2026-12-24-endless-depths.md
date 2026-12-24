# NEON INK — Build Log: Endless Depths, Slice B (2026-12-24)

This pass adds **Endless Depths** on top of the dark-fantasy rework (Slice A). It ships the endless mode, its rotating affixes and depth scaling, Cash Out vs death banking, the three depth-gated Hideout unlocks (Cinder Pact, Ember Ward, Grave Tithe), the Cinder Hoard temper, persistent records, saves for the Endless hub, the Descend bridge from a story victory, and the Ember/Cinder scene FX.

## 1. Core (`src/game/endless.ts` new; `run.ts`, `map.ts`, `combat.ts`, `data.ts`, `bot.ts`, `src/core/{types,storage}.ts`)

- **Meta:** `bestEndlessDepth`, `bestEndlessCashOut`, `cinderPact` (defaults 0/0/false; sanitized).
- **Data:** tags 27 (new `ember_ward`, `grave_tithe`, both `unlockId`, rare, stack 2); tempers 4 (new `cinder_hoard`, base price 30); unlocks 11 (new depth-gated `boon_cinder_pact` 30 / Depth 5, `tag_ember_ward` 40 / Depth 5, `tag_grave_tithe` 50 / Depth 10 via `UnlockDef.minDepth`).
- **`endless.ts`:** `AffixId`, `AffixState`, `AFFIXES` (blood_moon, frenzy, iron_hide, swift, grasp, sunder; rank I/II text), `affixesForDepth` (band = ⌊(d−1)/5⌋; band 0 `[a0 I]`, band 1 `[a0 I, a1 I]`, band 2+ `[prev II, cur I]`; max 2), `isWardenDepth` (d%10=5), `isAscendantDepth` (d%10=0), `depthDistrict` (cycle 1–4; Warden 3; Ascendant 4), `generateEndlessChoices` (forced single node on champion floors; else 2–3 distinct weighted rooms — skirmish 34, elite 22, shrine/forge/supply/refuge 11 — always ≥1 combat), `cashOutBonus` = `round((2d + 25⌊d/10⌋) × (100+5·asc) / 100)` (integer math to avoid FP half-boundary drift), `deathCashOutBonus`, `emptyRunMap`.
- **`run.ts`:** `RunState` v2 gains `endless?: { depth, choices, maxDepth }`, `cinderPact?`, `flags.cashedOut?`. New: `ENDLESS_DRAFT_ID`, `endlessUnlocked(meta)` (wins > 0), `startEndlessRun` (Depth 1 choices + starter draft reward `endless-draft`, Cinder Pact = unlock ∧ toggle, Fresh Can / Extra Reroll), `descendIntoEndless` (story victory only; keeps build, resets path/stats/result/marks), `isCashedOut`, `choicesForRun` branching. `recordClearedNode` endless: pushes path (`step = depth`), increments rooms, maxDepth, advances `endless.depth`, regenerates choices. `isEliteRewardNode` adds Endless boss nodes. `applyCombatOutcome`: endless defeat records `maxDepth = max(…, node.depth)`; endless victories always create a reward (boss floors do not end the run); Warden +10 Chroma unchanged. `finalizeRun`: story unchanged; endless adds full `cashOutBonus` on cash-out (`flags.cashedOut`) or `floor(bonus/2)` on death, adds normal marks (`2·rooms + 4·elites`; story win bonus only for story), never increments `wins`/`bestTimeMs`, updates `bestEndlessDepth`/`bestEndlessCashOut`/`bestCombo`/`runs`. `calculateMarks` win bonus gated to story. `unlockWithMarks` enforces `bestEndlessDepth >= minDepth`. `makeForgeOffers` hides `cinder_hoard` unless `ember_ward` is held. `canSaveRun`: endless needs non-ended, no reward/shop, choices present; `sanitizeRun` validates endless state (depth 1–9999, maxDepth ≥ 1, 1–3 structurally valid choice nodes, nextStep 0, no reward/shop/result) and rebuilds the placeholder map; story validation unchanged; v1 still rejected.
- **`map.ts`:** `MapNode.depth?`, `Encounter.ascendant?`; `generateEncounter` routes depth nodes to `generateEndlessEncounter` (boss → `ascendant: true`; warden → champion + retainer at Depth 15+, second at 25+; shrine/forge empty; regular → depth hordes: wave 1 = `min(7, 2+⌊d/5⌋ [+1 elite])`, wave 2 = `min(10, 3+⌊d/3⌋ [+1 elite])`, heavy budget `min(12, d≥5 ? ⌊(d+[2 if elite])/3⌋ : (elite ? 1 : 0))`, heavies 42% Gilded / 58% Neon Rusher (55% Gilded at d≥14), ≤2 Spitters per wave (anti guard-loop lock), Ascension ≥2 +1 goon / ≥4 +1 Dull). Story boss now reports its own district (still 4).
- **`combat.ts`:** `CombatInit` adds `depth?`, `affixes?`; `CombatLoadout` adds `cinderPact?`; `SimEvent` adds `embers?`; `DamageSource` adds `'ember'`; `AttackRuntime.attackClass?` (effective class). Depth scaling: HP ×(1+0.07(d−1)), damage ×(1+0.04(d−1)); district multipliers skipped when `endlessDepth > 0`. Token cap `2+min(2,⌊d/10⌋)` for regular enemies (boss adds 1). Affix effects: Blood Moon special cooldown ×0.85/×0.75; Frenzy recovery ×0.8/×0.65 (regular recover, boss attack cooldown ×0.8/×0.65); Iron Hide strong/Warden poise max ×1.4/×1.8 (copied config, never mutates `ENEMY_POISE`); Swift speed ×1.12/×1.24 (regular orbit/approach, Warden approach, boss reposition/charge); Grasp roll cooldown ×1.25/×1.5; Sunder converts RED casts to PURPLE at cast time with `rng.next() < 50%/100%` (effective class stored on the attack → telegraph, snapshot, hitPlayer, swing events). Ember system: `ember`, `emberCap() = 3 + (stacks−1) + (cinder_hoard?1:0)` (0 without Ember Ward), `cinderPact`, `cinderPactUsed`; start +1 Ember when pact ∧ Ember Ward; `onBlockedHit` after a surviving block (ember gain + once-per-room `cinderBurst` 18 dmg / 14 poise / radius 132); Crit Sweep releases `releaseEmberNova(embers)` (radius 150+22·(e−1), 14·e dmg, 16·e poise, `sourceKind:'ember'`, `fromCrit`); `onKillBySource` Grave Tithe heals 2/stack on finisher/crit/nova kills. Snapshot adds `depth`, `affixes`, `ascendantEncounter`, `ember`, `emberCap`, `cinderPact`, `cinderPactUsed`; enemy `attackClass` reports effective class. New events `emberGain`, `emberNova`, `cinderBurst`, `titheHeal`.
- **`bot.ts`:** delayed-blast escape points that clamp to an arena wall now steer toward the nearest live enemy when it is > 300 px away and ≥ 160 ms remain (fixes a two-Spitter guard-loop stalemate seen in deep Endless skirmishes). Story soak re-verified 10/10 wins.

## 2. UI (`src/app.ts` ~212 KB, `src/pixel.css` ~132 KB, `src/game/bestiary.ts`)

- **Title:** `[data-act="open-endless"]` only when `wins > 0` (shows `BEST DEPTH n` / `NEW` and `CASH-OUT n`); stats add Endless best depth.
- **Endless style select:** `begin-endless` action, Endless copy, same styles/seed/Ascension pills.
- **Next hub** (`renderEndlessNext`): `ENDLESS DEPTHS · DEPTH NN` header, affix bar (`.affix-pill[data-affix][data-rank]` with names + rank I/II), opening draft heading (`OPENING DRAFT · CHOOSE ONE INK TAG`), room buttons (regular 2–3, forced Warden / Ascendant Curator single), two-step Cash Out bar (`[data-act="cash-out"]`, preview + formula + half-on-death note, disabled at 0 cleared, armed → confirm; Esc/other actions disarm), depth-log route overlay, `ABANDON RUN`.
- **Endless map fallback** (`renderEndlessMap`) for direct map calls.
- **Combat HUD (Endless only):** `#hud-depth`, `#hud-affixes` (pills), `#hud-embers` (pips + `EMBER n/cap`), `#hud-pact` (`CINDER PACT READY/SPENT`), boss title `ASCENDANT CURATOR` + `#hud-boss-tag` `DEPTH NN BOSS · THE RELIQUARY`; `is-ascendant` boss strip. Story HUD unchanged.
- **Results:** cash-out (`CASHED OUT`, depth stamp, bonus breakdown rows, depth history list, records, `DESCEND AGAIN` = `open-endless`, Hideout, Title) and death (`THE DEPTHS CLAIM YOU`, half-bank explanation); story victory adds red `[data-act="descend-run"]` Descend button + hint.
- **Hideout:** records strip (`Best Depth`, `Best Cash-Out`, "Beat The Curator…" note when locked), depth-gated unlock buttons (`Reach Depth N`, `.is-depth-locked[data-min-depth]`, disabled), `DEPTH 5/10` tags on cards, Cinder Pact toggle (`[data-act="toggle-cinder-pact"]`, `aria-pressed`, ON/OFF) on the Cinder Pact card once owned.
- **Saves/continue:** Endless Continue → Next hub; save on Next after reward pick / support / event / descend; draft and pending rewards never saved; old v1 saves discarded as before.
- **Debug hooks:** `startEndlessRun({seed, style, ascension, depth?})` (jump to a depth with no draft, saves, opens Next), `cashOutRun()`, `descendRun()`, `toggleCinderPact()`, `setEndlessBest(depth, cashOut?)`; `getState()` adds `endless` (`depth, maxDepth, cleared, cashOutPreview, cashOutFull, deathCashOut, affixes, cinderPact, draft, cashOutArmed`), `styleEndless`, `cashOutArmed`; `serializeRun` adds `endless`, `cinderPact`.
- **Copy:** Move List "THE RUN" now explains Endless Depths, affixes, Cash Out/Descend; Bestiary Ascendant entry mentions every 10th depth (10/20/30…).

## 3. Scene (`src/game/GameScene.ts`, +~333 lines)

- **Ember motes** orbiting Rin's lead gauntlet, reading `sim.ember` live each frame (ink-outlined diamond, ember body, gold-white core, halo, deterministic bob/flicker); `emberGain` pops the newest ember + puff rings.
- **Cinder Pact pigment** (`sim.cinderPact`): gauntlet back-glow, flickering flame tongues, rising ember motes, pulsing dotted "ready" sigil while `!cinderPactUsed`; pigment persists after use; ember/gold added to Rin's melee/crit/burst/slam spark palettes.
- **Event FX:** `cinderBurst` (discs + rings 132/106/73 px, sparks, rising embers, `CINDER PACT` floater, shake), `emberNova` (discs + ink-rose/ember-gold rings at exact `ev.radius` + trailing shockwave, inner rings, spark field scaled by Embers, flash, `EMBER NOVA xN` floater, shake 1.8), `titheHeal` (rose/bone wisps + rose ring + `+amount` floater incl. fractional), `hit kind:'ember'` sparks in ember/gold/paper.
- **Endless ambience / Sunder:** Blood Moon faint warm-red wash + bands (only in Endless), violet cue ring/sparks on PURPLE-converted telegraphs; **fix:** `drawTelegraph` + windup class badge now read the live `e.attack.attackClass` (the Slice A code used `def.attackClass`, which would have kept a Sunder-converted RED cast looking RED) and the RED-special palettes derive from the effective class. `toView` carries the effective class. `debugCounts()` extended additively.
- All new FX respect `reducedFx` (spark counts trimmed, flash dimmed, shake lighter; radii unchanged) and create no per-frame GameObjects (pooled arrays + Graphics).

## 4. Tests, tools & docs

- **Unit 137 → 161 (11 files):** new `endless.test.ts` (23) + `endless-soak.test.ts` (1, 6 seeds); `data-run` (27 tags, 11 unlocks, depth gates, all-tag unlockable pool), `tags` (27/6 unlockable), `pixel-art` (27 tag icons), `sim-soak` (baseline pool excludes depth-gated unlocks and passes 10/10).
- **E2E 23 → 28 (6 specs):** new `endless.spec.ts` (5); `smoke` + `roguelike` Hideout card counts 8 → 11.
- **Tools:** new `tools/visual-qa-endless.mjs` (19 captures: title locked/unlocked, gated Hideout, Cinder Pact ON, Endless style, draft, Depth 1 Next, 10-depth walk to Depth 11 Next, Cash Out armed, cashed-out Results, Warden Next/combat, Ascendant Next/combat, Ember HUD, death Results, story victory + Descend, after Descend, Bestiary Ascendant).
- **Docs:** README, PLAN (v1.6), AGENTS, test-plan, combat-design (Slice B section), art-bible Endless FX note, manifest v1.5.0, this log; `docs/screenshots/` refreshed with Endless captures.
- **Pictograms:** `pixelTags.ts` adds `ember_ward` (flame inside a warded ring + sparks) and `grave_tithe` (arched tombstone with engraved cross under a blood-rose tithe drop, gold base leaves).

## 5. Balance calibration notes

- Locked formulas kept exact: +7% HP / +4% damage per depth linear, 2×depth + 25 per 10-depth boss × (1 + 0.05×asc), death half, max 2 affixes, rank I/II, 6-affix rotation every 5 depths.
- First soak cut (pure +7%/+4% + district-like waves) let the full-unlock bot clear 60+ depths (snowball + reliable dodging). Levers chosen to hit the ~15–20 budget without touching locked numbers: **depth-driven horde growth** (heavies from the heavy budget, larger waves) and the **token cap rising with depth** (2 → 3 at Depth 10 → 4 at Depth 20); a Spitter cap of 2 per wave removes a guard-loop stalemate. Result: 6 seeds 22/23/18/13/10/12 → mean 16.3, all real deaths, all reach the Depth 10 Ascendant Curator.
- Bot fix (wall-pinned blast steering) was required for deep 2-Spitter rooms; story soak stayed 10/10 with the same seeds.

## 6. Verification (final, quiet workspace)

- `npm.cmd test` ? **161/161 passed**, 11 files (~2.8 s); includes `endless.test.ts` (23) and `endless-soak.test.ts` (6-seed soak: max depths 22/23/18/13/10/12, mean 16.3, all real deaths, all reach Depth 10).
- `npx.cmd tsc --noEmit` ? clean (0 errors).
- `npx.cmd playwright test` ? **28/28 passed**, 6 specs, **2.7 min** (quiet workspace): `combat` 8, `controls` 4, `dark` 3, `endless` 5, `roguelike` 4, `smoke` 4; zero retries/skips.
- `npm.cmd run build` ? clean in 1.67 s; JS **2,205.40 kB** raw / **607.98 kB** gzip; CSS **132.74 kB** / **23.95 kB** gzip.
- `npm.cmd run validate` ? **0 problems**: manifest v1.5.0 (12 entries), 32 source files with no external asset references.
- QA tools (final pass on the quiet workspace, dev server :5173):
  - `tools/rig-sheet.mjs` ? 48 files, `errors []` (22.6 s).
  - `tools/pixel-qa.mjs` ? 31 captures, `failures []`, `errors []` (37.6 s); self-check updated to 27 tag sheet cards.
  - `tools/visual-qa.mjs` ? 26 story captures (9-room run through Shrine accept, Forge buy, Warden, Curator, victory), zero errors (31.3 s).
  - `tools/visual-qa-boss.mjs` ? 6 captures (boss Next, boss start/fight, victory, Refuge), `errors []` (26.9 s).
  - `tools/visual-qa-endless.mjs` ? 19 Endless captures (title locked/unlocked, depth-gated Hideout, Cinder Pact ON, Endless style, draft, Depth 1 Next, 10-depth walk ? Depth 11 Next with Cash Out +45, armed, cashed-out Results, Warden Next/combat, Ascendant Next/combat, Ember HUD, death Results, story victory + Descend, after Descend, Bestiary Ascendant), `errors []` (32.7 s).
  - `tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll --shots` ? story **victory**, 9 rooms, 49 marks, zero console errors (57.9 s); the run picks from the full 27-tag pool.
  - `tools/check-preview.mjs` on built `dist/` ? title `NEON INK`, renderer 1, bot clears first room ? Next, zero errors.
- `docs/screenshots/` ? wiped and rebuilt with **110** curated PNGs (story + Endless); all 41 README references resolve.


## 7. Notes / follow-ups

- No dedicated SFX for `emberGain`/`emberNova`/`cinderBurst`/`titheHeal` (scene FX + HUD only) — audio pass remains on the backlog.
- `curator_ascendant` art, nameplate and crown aura from Slice A are now reachable live in Endless at depths 10/20/30…; the Ascendant boss uses the same pattern/phase kit as the story Curator, scaled by depth + active affixes.
- Endless runs never count as story wins; Ascension is still unlocked by the first story Curator kill (which also unlocks Endless).
