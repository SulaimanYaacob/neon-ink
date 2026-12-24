# NEON INK — Build Log: Dark-Fantasy Rework, Slice A (2026-12-24)

This pass re-themes NEON INK as a muted gothic dark-fantasy pixel roguelike and widens the run: a rebuilt male protagonist with one oversized neon-ink gauntlet, muted dark-fantasy enemy redesigns with **two basics + a special** each, a dedicated guard-stance animation set, **RED made Perfect-Parryable**, two **Warden** champions, **Shrine** and **Forge** event rooms, a **9-room / 4-district** story run, **Accessibility** toggles and a **Bestiary**. Names, lore and the LF2-simple control grammar are unchanged. Slice B (Endless Depths) builds on the `curator_ascendant` variant + `ascendant` combat/snapshot plumbing added here.

## 1. Art re-theme (`src/game/art/*`, `src/game/pixelChars.ts`, `src/game/backgrounds.ts`, `src/game/pixelTags.ts`, `src/game/pixelItems.ts`)

- **Frozen art contract extended** (`art/types.ts`): new `PixelAnim`s `guardRaise` (2f), `guard` (2f), `guardHit` (2f), `ram` (4f), `rip` (4f), `whip` (4f), `stomp` (4f), `crescent` (4f), `backhand` (4f), `wardenToll` (5f), `sparkFlurry` (5f); new variants `warden_iron`, `warden_sparks`, `curator_ascendant` (12 total). `baseKindOf(variant)` / `enemyVariantOf(kind, warden, ascendant)` map combat ids to art variants; `PIXEL_HEIGHT` ladder: Rin 88, Dull 92, Rusher 98, Spitter 92, Gilded 108, Neon Rusher 112, Curator 140, Warden of Iron 110, Warden of Sparks 114, Ascendant 142.
- **Rin — The Inkbound Exile** (`art/rin.ts`, 30 anims / 90 frames per palette): lean male exorcist (~4 heads) in a tattered charcoal hooded mantle, wraps, ragged tabard, oxblood sash, leather straps, iron-toed boots; **one oversized cursed neon-ink gauntlet** on the lead fist is the only saturated mass (Street cyan-teal, Flow ghost-green, Ink blood-rose). Baked rim-light pass, warm-dark 1 px outline, `rim=true` i-frame frames flash pale blue.
- **Enemies rebuilt**:
  - Dull = tomb-bell penitent brute + rusted iron reliquary-censer mallet.
  - Rusher = bandaged flagellant speedster + bone-ivory cleaver.
  - Spitter = tiny plague-mask censer acolyte + verdigris brass tank/hose.
  - Gilded = cathedral-plate executioner (tarnished gold/steel, piston gauntlets, violet cape) + `warden_iron` ashen-crimson iron variant.
  - Neon Rusher = tall blade-saint duellist (indigo coat, wide-brim hat, forked scarf, ghostly mint blade) + `warden_sparks` ember-ash variant.
  - Curator = colossal anti-saint (ivory mask, tarnished halo, violet coat mass, giant roller) + `curator_ascendant` ashen-bone/ember variant.
- **Backdrops** (`backgrounds.ts`): 4 districts × drained/lit = 8 hand-built 640×360 pixel arenas — Lantern Market (cathedral market lane, rose window, bell-gable, lanterns, stalls), Arcade Alley (ossuary arcade vaults, skull niches, iron gate), Rooftop Marquee (blood-moon cathedral roof, broken rose window, buttresses, gargoyles, cracked bell), The Reliquary (vaulted crypt-basilica apse, giant monstrance, oculus shaft, colonnade, effigy tombs). Full 5×7 A–Z pixel font; hard pixels only; tinted-ink value ladder with the combat band kept dark.
- **Seals & items**: 25 tag seals rebuilt as forged reliquary plates (unique pictograms kept, rarity-coloured bevels); 4 utility icons restyled (alchemical ink flask, bone carton with heart stamp, banded iron bomb, rune shield).
- **UI reskin** (`src/pixel.css` ~108 KB, `src/styles.css`, `index.html`): letterpress old-style title with forged-gold/oxblood rule, iron/bone panels, ember highlights, cyan reserved for MP/focus; new Shrine, Forge, Bestiary, Accessibility and run-effect pill styles.

## 2. Combat (`src/game/combat.ts`, `src/game/bot.ts`)

- **RED is now Perfect-Parryable.** `hitPlayer` guard branch: fresh guard (`guardFreshMs > 0`, armed only by `defendEdge`) parries `normal | purple | red`; block chip/stagger only for `normal | purple`; **stale RED** still shatters guard (`guardShattered`, `needDefendRelease`, `guardLockMs >= 280`, full hit); YELLOW bypasses guard. Roll i-frames still evade normal + RED; jump/outspace unchanged. Guard Badge still absorbs one otherwise-connecting hit of any class.
- **Two basics + one special per enemy** (Curator: 3 basics + specials), all new basics `normal`:
  - `dull_ram` (Shoulder Ram, 340/90/380, 66×58, ×0.85), `rusher_rip` (Rising Rip, 350/90/380, 76×60, ×0.85), `spitter_whip` (Hose Whip, 470/110/480, 118×60, ×0.85, mid-range when hugged), `gilded_stomp` (Quake Stomp, 560/120/680, 232×124 radial, ×0.9), `neon_crescent` (Crescent Cast 420/70/420: spawns a normal-class `crescent` `TimedBlast` radius 56 at `e.x + facing × 150` after 420 ms — hits airborne, block/roll/parry work), `boss_backhand` (Backhand Roller, 540/150/660, 236×104 radial, launch, armour).
  - Warden specials: `warden_toll` (Iron Toll, YELLOW, 700/130/820, 250×124 radial), `spark_flurry` (Spark Flurry, RED, 420/200/520 lunge, 116×74, launch).
  - Boss patterns: phase 1 `verdict, boss_sweep, boss_backhand, boss_charge, boss_sweep`; phase 2 `color_rain, gallery_sweep, verdict, boss_backhand, boss_charge, boss_sweep, gallery_sweep`.
  - **Fix:** `updateBossAI` used a fixed `p.x − 190` approach for sweep/verdict/backhand, so Backhand's `wantRange = 120` was never reached and the boss stalled at ~190 px. It now closes to `wantRange` (Verdict 255, Sweep 235, Backhand 120) before starting.
- **Wardens** (`CombatInit.warden: 'iron' | 'sparks'`, snapshot `enemy.warden`): Warden of Iron (Gilded base, HP ×1.7, dmg ×1.12, poise 100, `WARDEN_POISE`), Warden of Sparks (Neon Rusher base, HP ×1.65, dmg ×1.12, poise 65). `WARDEN_NAMES`, `WARDEN_PATTERNS`, `updateWardenAI`, 900 ms entry warning, `elite` reward class, `WARDEN_BONUS_CHROMA = 10`.
- **Curses & tempers** (via `CombatLoadout.curses` / `loadout.tempers`): Frail (run-level −15% max HP), Blood Price (×1.2 damage taken), Leaden Arms (×1.2 roll cooldown), Empty Vessel (×0.8 MP gain), Hunted (×1.15 HP for elites/Wardens); Whet Ink (×1.12 gauntlet strikes via `meleeStyleMul`; not burst/wave/slam/bomb), Deep Breath (+30 ms fresh guard window), Wide Arc (×1.15 Crit Sweep radius). `ascendant?: boolean` on `CombatInit`/snapshot enemy is plumbed for Slice B (Curator with `ascendant` becomes `curator_ascendant` in the scene).
- **Bot** (`bot.ts`): danger detection generalized to any melee box/lane/blast so it handles second basics, Warden moves and the new `crescent` blast. No new moves or i-frame/telegraph cuts.

## 3. Map, run state, events & saves (`src/game/map.ts`, `src/game/run.ts`, `src/game/data.ts`)

- **9 rooms / 4 districts:** `REGULAR_STEP_COUNT = 8`, `BOSS_STEP = 8`, `RUN_COMPLETE_STEP = 9`; `STEP_DISTRICTS = [1,1,2,2,3,3,4,4]`; district 4 = **The Reliquary**. Layout: R1 Skirmish; R2 [Skirmish|Support]; R3 [Skirmish|Elite]; R4 [Skirmish|Shrine/Forge]; R5 **Warden** (`iron`/`sparks` from node seed); R6 [Skirmish|Elite]; R7 [other event|other support]; R8 [Skirmish|Elite]; R9 **The Curator**. Both supports and both events appear once per run. Encounters denser in D4; elites there add backup; Ascension ≥ 2/4 adds more.
- **Shrine:** `makeShrineOffer` pairs one unheld curse with a rare/epic tag from `availableTagPool`; `resolveShrine` applies on accept (or just clears/advances on decline); silent when all curses are held.
- **Forge:** `makeForgeOffers` (≤3 unowned tempers, price scales by district/ascension), `canBuyTemper`, `buyTemper`, `leaveForge`.
- **Warden reward:** elite-odds 3-card reward + `WARDEN_BONUS_CHROMA = 10` added to Chroma.
- **Save v2:** `RunState.version = 2` adds `mode`, `curses`, `tempers`; `sanitizeRun` rejects v1/unknown versions and validates the 8-step map; `canSaveRun` accepts `nextStep <= 8`; Warden reward pending until a tag pick; events save on accept/leave (Forge buys persist on leave).

## 4. Scene & app (`src/game/GameScene.ts`, `src/app.ts`, `src/game/bestiary.ts`)

- **GameScene:** `attackAnim` maps the new moves to `ram/rip/whip/stomp/crescent/backhand/wardenToll/sparkFlurry`; `enemyVariantFor` picks the rendered variant (actor creation, runtime rebuild, edge-warning head crops, lineup); guard state machine drives `guardRaise` (140 ms) → `guard` (320 ms loop) → `guardHit` recoil (160 ms) → `parry`; `crescent` blast marker + arc-wave burst; explicit telegraph shapes for each new move; Warden/Ascendant nameplates with dark plate + crest, ember/gold ground aura and crown ring; pre-bakes districts 1–4; `setAccessibility({ highContrast, reducedFx })` (bolder/brighter telegraphs + paper halos, larger class badges, actor foot rings; fewer sparks, dimmer flashes, ×0.3 shake).
- **App (`src/app.ts`, ~164 KB):** 9-room copy and route map, Warden HUD strip/banner (`WARDEN OF IRON/SPARKS`, `WARDEN · <district>`), boss HUD `FINAL BOSS / THE RELIQUARY`, Shrine screen (`shrine-accept`/`shrine-leave`, curse card + rare/epic relic preview), Forge screen (`buy-temper`/`leave-forge`, Chroma prices, owned strip), run-effect pills on Next/Map/Shrine/Forge/Results, stale v1 saves discarded on boot/title/continue, **Bestiary overlay** (Title/Options/Pause, 9 entries, live move list from `COMBAT_MOVES`, arrow-key cycling, Esc returns to pause), **Accessibility** options group, debug hooks `openBestiary/closeBestiary/selectBestiaryEntry/currentShrineOffer/chooseShrine/currentForgeOffers/buyTemper/leaveForge`.
- **Bestiary data (`src/game/bestiary.ts`):** 9 entries (`dull, rusher, spitter, gilded, neon_rusher, curator, warden_iron, warden_sparks, curator_ascendant`), `ATTACK_CLASS_INFO`, `GUARD_BADGE_NOTE`; moves/classes read live from `COMBAT_MOVES`.
- **Settings (`src/core/types.ts`, `src/core/storage.ts`):** `highContrast` / `reducedFx` (defaults false, sanitized).

## 5. Tests, tools & docs

- **Unit tests 123 → 137 (9 files):** new `dark.test.ts` (13); `data-run.test.ts` 19 → 20 (9-room/4-district map, Warden encounters, Shrine/Forge/Warden rules, v2 saves); `tags.test.ts` (elite node step 5); `pixel-art.test.ts` updated for 12 variants/heights/new kits; `sim-soak.test.ts` (10 seeded 9-room runs; all win, QA-WIN-1 last room 55/100).
- **E2E 20 → 23 (5 specs):** new `dark.spec.ts` (Bestiary; accessibility persistence; full 9-room flow through Warden/Shrine/Forge/support/Curator); `smoke` (4 cols / 15 nodes), `roguelike` (Next save semantics, bot 9-room run), `combat` (timing assertions sample MP inside `waitForFunction` to avoid slow-roundtrip regen flake).
- **Tools:** `rig-sheet.mjs` adds the new state sheets + `variants` options (champions sheet); `pixel-qa.mjs` 4 districts / 15 nodes; `visual-qa.mjs` rewritten for the full 9-room run (Shrine/Forge/Warden/Bestiary/Curator); `visual-qa-boss.mjs` rewritten to walk 9 rooms through Next and settle events/support.
- **Docs:** README, PLAN (v1.5), AGENTS, art-bible top brief, combat-design Slice A section + heading, test-plan, manifest **v1.4.0**, this log; `docs/screenshots/` wiped and rebuilt with 91 curated PNGs from the final capture run.

## 6. Verification (final, quiet workspace)

- `npm.cmd test` — **137/137 passed**, 9 files (~2.5 s).
- `npx.cmd tsc --noEmit` — clean.
- `npx.cmd playwright test` — see final E2E line below.
- `npm.cmd run build` — clean in 1.38 s; JS **2,150.56 kB** raw / **595.07 kB** gzip; CSS **114.31 kB** / **20.87 kB** gzip.
- `npm.cmd run validate` — **0 problems** (manifest v1.4.0, 12 entries, 31 source files, no external asset refs).
- `tools/check-preview.mjs` on built `dist/` (vite preview :4173) — title `NEON INK`, renderer 1, bot clears the first room → `next`, zero errors.
- `tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll --shots` — **victory**, 9 rooms, HP 90/100, 49 marks, 2 rerolls left, zero console errors.
- `tools/rig-sheet.mjs` — 48 files, `errors []`.
- `tools/pixel-qa.mjs` — 31 captures, `failures []`, `errors []` (exit gate → Next, guard ring → Guard Break, Perfect Parry → Crit Sweep, 4-district map checks).
- `tools/visual-qa.mjs` — 26 screens (full run incl. Shrine accept, Forge buy, Warden of Sparks fight/reward, Curator, victory), zero errors.
- `tools/visual-qa-boss.mjs` — 7 screens (boss Next, boss start/fight, victory, Refuge), `errors []`.

## 7. Notes / follow-ups

- `curator_ascendant` art and `ascendant` flags exist and are exercised by the scene QA, but are not reachable in Slice A's story run — they are the input for **Slice B (Endless Depths)**: Endless mode with +1 depth per Next, forced Wardens at 5/15/25…, forced Ascendant Curator at 10/20/30… with rotating modifiers, 6-affix rotation (max 2 active), Cash Out formula `2 × depth + 25 per 10-depth boss × (1 + 0.05 × asc)` (death banks half + normal marks), depth-gated Hideout unlocks **Cinder Pact** (Depth 5, ~30 marks), **Ember Ward** tag (Depth 5, ~40, stack ×2, blocked hits store Embers cap 3 +1/stack, next Crit Sweep consumes them for an ink nova), **Grave Tithe** tag (Depth 10, ~50, stack ×2, Finisher/Crit kills heal 2 HP/stack), **Cinder Hoard** temper (+1 Ember cap), persistent best depth / best cash-out records, Cinder Pact toggle, and saves for Endless Next screens.
- Human playtest items: Warden difficulty at Asc 0, Curator Backhand frequency after the approach fix, Shrine curse balance (Frail vs rare/epic odds).
