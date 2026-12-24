# NEON INK

**A dark-fantasy pixel-art beat ’em up roguelike for the browser.**  
Three buttons and a direction, supers on `Defend + direction + Attack`, double jumps, rolls, **Perfect Parry → Crit Sweep**, **color-coded enemy specials** (PURPLE Roll-Breaker, RED Guard-Breaker — now **parryable**, YELLOW Jump-Only), **diegetic guard ring & enemy poise shards**, side-lane enemy entries, manual item pickups, an exit gate you run through after every clear, **one compact Next screen** for tags + next rooms, **25 Ink Tags with hand-built seals**, **Warden champions**, **Shrine curse-bargains and Forge gauntlet tempers**, a **Bestiary** — wrapped in the **9-room, 4-district Night Run** through Lantern Market, Arcade Alley, Rooftop Marquee and The Reliquary.

![NEON INK title screen](docs/screenshots/title.png)

> **Status:** the **dark-fantasy rework (Slice A)** is delivered: every fighter and enemy is rebuilt as a muted gothic pixel sprite with vivid class accents, Rin is the male **Inkbound Exile** with one oversized neon-ink gauntlet, enemies gained a second basic attack and a dedicated guard stance (`guardRaise → guard → guardHit`), RED is now Perfect-Parryable, runs are 9 rooms across 4 districts with two **Wardens**, **Shrine** / **Forge** event rooms and **Bestiary** + **Accessibility** toggles. The **Endless Depths** mode (Slice B) is the next slice.

---

## Quick start

```powershell
npm.cmd install
npm.cmd run dev        # http://127.0.0.1:5173
npm.cmd test           # 137 unit tests (9 files, ~2.5 s)
npm.cmd run build      # type-check + production build in dist/
npx.cmd playwright test # 23 E2E tests in real Chromium (needs dev server on :5173)
npm.cmd run validate   # manifest / asset policy check
```

`?test=1` exposes the deterministic debug hooks used by the test & QA tools (`window.__NEONINK__`).

---

## Controls (LF2 grammar, original moves)

Default keyboard: **Arrows** move, **J** Attack, **K** Jump, **L** Defend, **Esc** Pause — all remappable (keyboard or controller). Default controller: **X** Attack, **A** Jump, **B** Defend, **Start** Pause. Menus work with arrows/Enter/Esc and D-pad/A/B.

| Input | Move | MP | What it does |
|---|---|---|---|
| Walk / hold direction 0.35 s or double-tap | Run | 0 | 240 px/s walk; 360 px/s run (Flow 422). Walking/running into an enemy stops at contact — Rin never pushes bodies |
| Attack (J) | 3-hit combo: **Jab → Cross → Finisher** | 0 | Fast strings ending in a launching Finisher; Attack near a usable item picks it up instead |
| Attack while running | **Streak** | 0 | Lunging running attack |
| Jump (K) / Jump again in air | **Jump** / **Double Jump** | 0 | Mobility and air-attack positioning only: normal attacks still hit airborne Rin; only special classes whiff while clearly airborne. Double jump is one free air jump (Flow jumps higher) |
| Jump + Attack (air) | **Dive Kick** | 0 | Downward aerial kick |
| Hold Defend (L) | **Guard** | 0 | Blocks **normal + PURPLE** hits for 20% chip, builds Guard Stagger (a diegetic ring around Rin cracks; at 100 → **Guard Break**). Dropping Defend ends guard. The gauntlet snaps up with a **guardRaise → guard → guardHit** stance |
| Tap Defend just before a **normal, PURPLE or RED** hit | **Perfect Parry** | 0 | 180 ms fresh-press window: negates the hit (no chip/stagger, attacker recoils) and opens **Crit Sweep** for 600 ms |
| Attack within the parry window | **Crit Sweep** | 0 | Free radial crit (works while holding Defend; takes priority over supers/bomb/pickup) |
| Defend + Jump | **Evade Roll** | 0 | 340 ms roll with 250 ms i-frames (+40/Ghost Step, +30 Flow); i-frames evade **normal + RED** only. Cooldown 420 ms − Flow 0.75 − Slick Steps (0 with Double Step) |
| Defend + Attack (no arrow) | **Ink Burst** | 35 | Radial AoE burst with startup invulnerability |
| Defend + Left/Right + Attack | **Chroma Wave** | 25 | Turns toward that side and fires a piercing crescent |
| Defend + Up + Attack | **Rising Ink** | 30 (Flow 24) | Leaping uppercut launcher |
| Defend + Down + Attack (or Defend+Attack in air) | **Paint Slam** | 30 | Ground AoE (also a dive slam from the air) |
| Attack while holding a Chroma Bomb | **Throw** | 0 | Throws the bomb (20 dmg + knockdown, 70 px radius) |

**Command rules in one line:** supers read only the direction *held at execution* — `Defend + Attack` with no arrow (or a half-released stick) is always **Ink Burst**, never a repeat of the last direction.

### Defense classes (the core read)

Enemies telegraph their attack class by color, badge and ground marker:

| Class | Visual | Hold Block | Perfect Parry | Roll i-frames | Jump (> 26 px) | Outspace | Guard Badge |
|---|---|---|---|---|---|---|---|
| **normal** | amber/paper diamond | chip 20% + stagger | yes → crit | yes | **no** (hits airborne) | yes | absorbs one hit |
| **PURPLE — Roll-Breaker** | violet diamond + X | chip 20% + stagger | yes → crit | **no** | yes | yes | absorbs one hit |
| **RED — Guard-Breaker** | hot-ember square + ! | **no** (guard shattered, full hit) | **yes → crit** (Slice A) | yes | yes | yes | absorbs one hit |
| **YELLOW — Jump-Only** | gold triangle + ^ | **no** (guard shattered, full hit) | **no** | **no** | yes | yes | absorbs one hit |

- **RED is now Perfect-Parryable:** a fresh Defend tap right before a RED hit negates it and opens Crit Sweep; roll i-frames, jump and outspacing still work; holding block (stale guard) still shatters the guard for a full hit.
- Every enemy now has **two basic attacks + one signature special** (The Curator has three basics + specials). Basics are `normal` class so block, roll and parry all work; each has its own windup, reach, pose and telegraph shape (see the Bestiary in-game).
- The **Guard Badge** is a true one-hit shield: it absorbs any otherwise-connecting hit of any class (including RED/YELLOW that bypass guard) and grants 500 ms of invulnerability. Blocked, parried or rolled hits never consume it.

### Diegetic indicators

- **Guard ring:** while guarding, six chunky segments orbit Rin. Blocked hits crack and remove segments; at ≥ 70 stagger the remaining pieces flash red and pulse; Guard Break / guard-shattered shatters the ring. When guard is released a small cracked shield lingers beside Rin while stagger decays.
- **Enemy poise:** strong enemies (Gilded 70, Neon Rusher 50, Curator 140, Warden of Iron 100, Warden of Sparks 65) show orbiting crystal shards that crack and change cyan → gold → red as poise falls. Fortified poise displays a solid pulsing golden shell; at 0 the shards shatter with `BREAK!` and the enemy kneels in its `broken` frames.
- **No HUD stagger or poise bars.** Health bars stay as simple strips; hints, Guard Badge pip, combo, boss/warden HP strip and the banner remain.

---

## What’s new in this pass (dark-fantasy rework, Slice A)

### 1. Dark-fantasy art re-theme (`src/game/art/*`, `src/game/backgrounds.ts`, `src/game/pixelTags.ts`, `src/game/pixelItems.ts`, `src/game/GameScene.ts`)

Every sprite, stage, tag seal, item icon and UI surface is re-themed as muted gothic dark fantasy while keeping the names, lore and gameplay:

- **Rin — The Inkbound Exile** (Street / Flow / Ink): a lean wandering exorcist (~88 px, ~4 heads) in a tattered charcoal hooded mantle, arm wraps, ragged tabard, leather straps, oxblood sash and iron-toed boots. **One oversized cursed neon-ink gauntlet** on the lead fist is the only bright/saturated element (Street cyan-teal, Flow ghost-green, Ink blood-rose). 30 anims / 90 frames per variant including the dedicated guard stance.
- **Enemies** (all rebuilt, muted dark-fantasy, vivid class-coloured tells on a size ladder):
  - **Dull** (92 px) — tomb-bell penitent brute with a rusted iron reliquary-censer mallet.
  - **Rusher** (98 px) — bandaged flagellant speedster with a bone-ivory serrated cleaver.
  - **Spitter** (92 px) — tiny plaguer-mask censer acolyte with a verdigris brass tank and hose.
  - **Gilded** (108 px) — cathedral-plate executioner, tarnished gold/steel plate, piston gauntlets, violet cape.
  - **Neon Rusher** (112 px) — tall blade-saint duellist, deep-indigo coat, wide-brim hat, forked scarf, ghostly cyan-mint blade.
  - **The Curator** (140 px) — colossal anti-saint: aged-ivory mask, tarnished-gold halo, hunched violet coat mass, giant roller.
- **Champion / variant palettes:** `warden_iron` (ashen-crimson Warden of Iron), `warden_sparks` (ember-ash Warden of Sparks), `curator_ascendant` (ashen-bone/ember Ascendant Curator, reserved for the Endless slice).
- **Guard stance set:** `guardRaise` 2 frames (gauntlet snaps across chest/chin, off-hand braces) → `guard` 2-frame braced loop with a soft ward glow → `guardHit` 2-frame recoil on blocked hits; `parry` and `guardBroken` remain.
- **New enemy anims:** `ram`, `rip`, `whip`, `stomp`, `crescent`, `backhand`, `wardenToll`, `sparkFlurry`.
- **Backdrops:** 4 districts × drained/lit = 8 hand-built 640×360 pixel arenas (Lantern Market cathedral market lane; Arcade Alley ossuary arcade; Rooftop Marquee blood-moon cathedral roof; The Reliquary vaulted crypt-basilica with monstrance). Tinted-ink value-ladder palettes, 5×7 pixel-font signboards.
- **Seals & items:** 25 Ink Tag seals restyled as forged reliquary plates (unique pictograms kept); 4 utility items restyled as alchemical ink flask, bone gable carton, banded iron bomb and rune shield.
- **UI:** full dark-fantasy reskin of every screen (iron/charcoal panels, bone type, forged gold, oxblood, ember; cyan reserved for MP/focus).

### 2. Second basic attacks & new specials (`src/game/combat.ts`)

| Enemy | Basics (normal) | Signature special |
|---|---|---|
| Dull | Mallet Swing · **Shoulder Ram** (`dull_ram`, quick close barge) | **Can Crusher** — RED overhead mallet slam |
| Rusher | Dash Slash · **Rising Rip** (`rusher_rip`, fast cleaver riposte) | **Slide Sweep** — YELLOW low skid (jump only) |
| Spitter | Paint Glob · **Hose Whip** (`spitter_whip`, mid-range lash when hugged) | **Sticky Geyser** — PURPLE burst under Rin |
| Gilded | Piston Slam · **Quake Stomp** (`gilded_stomp`, radial stomp) | **Fault Line** — RED wide two-fist slam |
| Neon Rusher | Neon Slash · **Crescent Cast** (`neon_crescent`, fires a jumpable `crescent` blast) | **Neon Cross** — PURPLE delayed X-slash |
| The Curator | Roller Sweep · Paint Charge · **Backhand Roller** (`boss_backhand`, radial launch) | **Verdict** (RED), phase 2 adds **Gallery Sweep** (YELLOW waves) + **Color Rain** (PURPLE drops) |

### 3. 9-room, 4-district story run (`src/game/map.ts`, `src/game/run.ts`, `src/app.ts`)

- **Districts:** 1 Lantern Market → 2 Arcade Alley → 3 Rooftop Marquee → 4 **The Reliquary** (final Curator room).
- **Route (9 rooms):** R1 Skirmish → R2 [Skirmish | Support] → R3 [Skirmish | Elite] → R4 [Skirmish | **Shrine / Forge**] → **R5 Warden** → R6 [Skirmish | Elite] → R7 [**Event B** | Support B] → R8 [Skirmish | Elite] → **R9 The Curator**.
- Both Support types (Supply + Refuge) and both event rooms (Shrine + Forge) are offered exactly once per run. Encounters scale by district (denser waves in The Reliquary; elites there add a backup; Ascension ≥ 2/4 adds more).

### 4. Warden champions (`nodeType: 'warden'`)

- **Warden of Iron** (upgraded Gilded, 110 px, HP ×1.7, damage ×1.12, poise **100**): `gilded_slam → gilded_stomp → fault_line → warden_toll` where **Iron Toll** is a YELLOW jump-only radial toll (250×124).
- **Warden of Sparks** (upgraded Neon Rusher, 114 px, HP ×1.65, damage ×1.12, poise **65**): `neon_dash → neon_crescent → neon_cross → spark_flurry` where **Spark Flurry** is a RED (parryable) rushing flurry.
- They enter from a side lane with a 900 ms warning, show a Warden nameplate + crest and a pulsing ground aura, use the boss-style HUD strip and a `WARDEN FELLED` banner.
- **Victory reward:** elite-odds 3-card tag choice **plus +10 bonus Chroma** on top of the room clear bonus.

### 5. Shrine & Forge event rooms

- **Shrine** (`screen === 'shrine'`): a deterministic curse-for-relic bargain. Accept to take one unheld curse (Frail −15% max HP, Blood Price +20% damage taken, Leaden Arms +20% roll cooldown, Empty Vessel −20% MP gain, Hunted +15% HP for Wardens/elites) and gain a **rare or epic** Ink Tag; decline to leave. Curses last the whole run and never duplicate; when all five are held the shrine is silent.
- **Forge** (`screen === 'forge'`): spend Chroma on up to 3 run-permanent gauntlet tempers: **Whet Ink** (+12% gauntlet strike damage: jab/cross/finisher/dive/streak/rising/crit), **Deep Breath** (+30 ms Perfect Parry window), **Wide Arc** (+15% Crit Sweep radius). Prices scale by district/ascension.
- Curses and tempers show as effect pills on Next, Map, Shrine, Forge and Results.

### 6. Accessibility & Bestiary

- **Options → Accessibility:** `High contrast` (bolder/brighter telegraphs and blast markers, paper halos, larger class badges, taller shadows + cyan/paper foot rings) and `Reduced FX` (fewer sparks, dimmer flashes, lighter camera shake — telegraphs stay intact). Both default off and persist across reloads.
- **Bestiary:** accessible from Title, Options and Pause; 9 entries (Dull, Rusher, Spitter, Gilded, Neon Rusher, The Curator, Warden of Iron, Warden of Sparks, Ascendant Curator) with class icons, lore, live move list from `COMBAT_MOVES`, and how-to-answer lines. Arrow keys cycle entries; Esc returns to Pause when opened from Pause.
- **Save schema v2:** run saves add `mode`, `curses`, `tempers`; old v1 saves are discarded cleanly (no dead Continue button).

---

## How a run flows

1. **Title → Style Select** (Street / Flow / Ink; Flow & Ink unlocked in Hideout) → optional intro comic → route map (room 1) or seeded debug start.
2. **Combat rooms (Skirmish / Elite / Warden / Boss):** side-lane warnings → run-ins → brawl. Clear the last wave → exit gate opens → run right through it.
3. **Next screen:** pick an Ink Tag (Wardens give elite odds), then pick the next room. R5 is always a Warden; R9 is always The Curator.
4. **Supply:** spend Chroma on a tag, repair kit or utility. **Refuge:** rest (heal 30% max HP) or meditate (random tag).
5. **Shrine:** accept a curse for a rare/epic tag, or leave. **Forge:** buy run-permanent gauntlet tempers with Chroma, then leave.
6. **The Curator** (room 9, The Reliquary): phase 1 → at ≤ 50% HP an invulnerable roar, a refortified poise shell and two Dull adds running in from side lanes; phase 2 adds Gallery Sweep, Color Rain and Backhand Roller. Defeat → results.
7. **Results:** `Run Again / Hideout / Return to Title`, marks banked, Ascension unlocked on first win.

---

## Screenshots & pixel art

All images in `docs/screenshots/` were regenerated from the current build with `tools/pixel-qa.mjs`, `tools/rig-sheet.mjs`, `tools/visual-qa.mjs`, `tools/visual-qa-boss.mjs` and `tools/bot-run.mjs`.

| | |
|---|---|
| ![Title](docs/screenshots/title.png) **Title screen** | ![Roster](docs/screenshots/roster.png) **Roster — dark-fantasy identities on 80×80 cells** |
| ![Silhouettes](docs/screenshots/roster-silhouette.png) **Pure silhouette test** | ![Champions](docs/screenshots/champions.png) **Champions — Warden of Iron, Warden of Sparks, Ascendant Curator** |
| ![Guard stance](docs/screenshots/guard-stance.png) **Rin guard stance — raise, braced ward loop, block recoil** | ![Style select](docs/screenshots/style-select.png) **Style select (Street / Flow / Ink)** |
| ![Move List](docs/screenshots/movelist.png) **Move List & How to Play** | ![Bestiary](docs/screenshots/bestiary.png) **Bestiary — 9 entries with class icons and how-to-answer lines** |
| ![Bestiary Warden](docs/screenshots/bestiary-warden.png) **Bestiary — Warden of Iron** | ![Settings](docs/screenshots/settings.png) **Options — Accessibility (high contrast, reduced FX)** |
| ![Map](docs/screenshots/map.png) **Route map — 9 rooms across 4 districts** | ![Combat warnings](docs/screenshots/combat-warnings.png) **Side-lane entry warnings with head icons + countdown pips** |
| ![Combat](docs/screenshots/combat.png) **Combat — Lantern Market** | ![Combat sample](docs/screenshots/combat-sample.png) **Dark-fantasy combat with class telegraphs** |
| ![Guard](docs/screenshots/guard.png) **Guard stance with the rune-etched ward ring** | ![Parry](docs/screenshots/combat-parry.png) **Perfect Parry — PARRY! + CRIT SWEEP READY** |
| ![Shrine](docs/screenshots/shrine.png) **Shrine — curse-for-relic bargain** | ![Forge](docs/screenshots/forge.png) **Forge — gauntlet tempers for Chroma** |
| ![Warden](docs/screenshots/warden.png) **Warden of Iron — boss-style HUD strip and nameplate** | ![Warden reward](docs/screenshots/warden-reward.png) **Next — Warden felled, elite-odds tag reward + bonus Chroma** |
| ![Next locked](docs/screenshots/next-locked.png) **Next — tag cards + locked next rooms** | ![Next unlocked](docs/screenshots/next-unlocked.png) **Next — tag picked, rooms unlocked, run saved** |
| ![Boss start](docs/screenshots/boss-start.png) **The Curator enters in The Reliquary** | ![Boss](docs/screenshots/boss.png) **Boss fight — The Curator** |
| ![Victory](docs/screenshots/victory.png) **Results — victory** | ![Hideout](docs/screenshots/hideout.png) **Hideout unlocks** |
| ![Shop](docs/screenshots/shop.png) **Supply Stop** | ![Refuge](docs/screenshots/refuge.png) **Refuge** |
| ![Tag icons](docs/screenshots/tag-icons.png) **25 Ink Tag pictogram seals** | ![Items](docs/screenshots/items.png) **Utility item icon sheet** |

More captures live in `docs/screenshots/`: `pause`, `next-route`, `next-after-support`, `combat-burst`, `combat-roll`, `exit-gate`, `hud` states, `closeup-rin`, `closeup-dull`, `closeup-rusher`, `closeup-spitter`, `closeup-gilded`, `closeup-neon-rusher`, `closeup-curator`, plus the contact-sheet poses (`run-sheet`, `attack-sheet`, `parry-sheet`, `crit-sheet`, `guard-stance`, `ram-sheet`, `rip-sheet`, `whip-sheet`, `stomp-sheet`, `crescent-sheet`, `backhand-sheet`, `warden-toll-sheet`, `spark-flurry-sheet`, `verdict-sheet`, `gallery-sweep-sheet`, `color-rain-sheet`, `deaths-sheet`, `broken-sheet`).

---

## Pixel & audio policy

- Every visual is generated at boot from source code — no external image or audio files. External dependencies are Phaser 4.3.0 (MIT) and three open-source (SIL OFL) fonts bundled by Vite (Silkscreen drives the interface; Sora/Manrope remain as fallbacks).
- LF2 is cited as **design inspiration only**; no LF2 assets, names or characters are used. All characters, names, art, audio and UI are original.
- 80×80 sprite cells (79×79 usable art + 1 px transparent safety border), 2× nearest-neighbour textures, flat palettes, 1 px ink outline, baked rim light, tinted-ink darks (never pure black); `docs/art-bible.md` holds the full standard and the dark-fantasy direction.

---

## Project structure

```
D:\beat-em-up
├─ index.html                  Vite entry (stage, HUD, wipe, #ui-root)
├─ public/assets/manifest.json asset metadata (v1.4.0, 12 entries)
├─ src/
│  ├─ main.ts                  Phaser bootstrap + App wiring + input loop
│  ├─ app.ts                   DOM screens & flow: title, hideout, style select, intro, map,
│  │                           combat HUD, Next, shop, refuge, shrine, forge, bestiary, results;
│  │                           debug/QA hooks
│  ├─ pixel.css / styles.css   dark-fantasy pixel UI theme, Move List/pause rules, Next, HUD
│  ├─ core/
│  │  ├─ input.ts              keyboard/gamepad bindings, profiles, poll(), pollMenu()
│  │  ├─ storage.ts            meta/run/settings persistence (defaultMeta, saves, v2 sanitize)
│  │  ├─ audio.ts              procedural Web Audio SFX + chiptune loops
│  │  ├─ types.ts              shared settings/profile/meta types
│  │  ├─ settings.ts           settings store
│  │  └─ rng.ts                seeded RNG + hashing
│  └─ game/
│     ├─ data.ts               styles, phases, tags catalog, districts, ascension, curses, tempers
│     ├─ map.ts                seeded 9-room/4-district map + encounter generator (warden/shrine/forge)
│     ├─ tags.ts               reward rolling / weights
│     ├─ run.ts                run state: rewards, shop, refuge, shrine, forge, marks, save/continue (v2)
│     ├─ combat.ts             deterministic 60 Hz sim: LF2 commands, defense classes, second basics,
│     │                        Wardens, curses/tempers, side-lane entries, solid bodies, guard/parry/poise,
│     │                        crescent blast, tiered deaths
│     ├─ bot.ts                heuristic bot emitting ordinary frames from debug snapshots
│     ├─ bestiary.ts           9 Bestiary entries + attack-class info (live from COMBAT_MOVES)
│     ├─ pixelCore.ts          PixBuf rasteriser + texture registration
│     ├─ pixelChars.ts         character art registry: textures, head crops, bake, border guard
│     ├─ art/
│     │  ├─ types.ts           frozen art contract (PIXEL_ANIM_FRAMES, CharacterArtModule, 80×80)
│     │  ├─ kit.ts             shared pixel helpers (two-bone IK, drawing primitives)
│     │  ├─ rin.ts             The Inkbound Exile (3 palettes, 30 anims / 90 frames each)
│     │  ├─ dull.ts            tomb-bell penitent brute + reliquary mallet
│     │  ├─ rusher.ts          bandaged flagellant speedster + cleaver
│     │  ├─ spitter.ts         plague-mask censer acolyte + tank/hose
│     │  ├─ gilded.ts          cathedral-plate executioner + Warden of Iron
│     │  ├─ neonRusher.ts      blade-saint duellist + Warden of Sparks
│     │  └─ curator.ts         colossal anti-saint + Ascendant Curator
│     ├─ pixelItems.ts         16×16 utility item icons (reliquary restyle)
│     ├─ pixelTags.ts          24×24 Ink Tag seals (25 unique reliquary pictograms)
│     ├─ backgrounds.ts        8 dark-fantasy pixel arenas (4 districts × drained/lit)
│     └─ GameScene.ts          Phaser scene: actor views, guard stance, variants, accessibility,
│                              side-lane warnings, class telegraphs, blast markers, guard ring,
│                              poise shards/shell, crescent blast, Warden/Ascendant plates + auras,
│                              tiered death FX, exit gate, pickups, lineup/showcase
├─ tests/
│  ├─ unit/                    vitest: data-run, input, combat, tags, lf2, pixel-art, rework, dark, sim-soak (137)
│  └─ e2e/                     playwright: smoke, controls, combat, roguelike, dark (23)
├─ tools/                      rig-sheet, pixel-qa, visual-qa, visual-qa-boss, bot-run, dev-shot,
│                              fps, validate-assets, check-preview
├─ docs/                       art-bible, combat-design, test-plan, screenshots/
├─ .logs/                      per-pass build logs
├─ PLAN.md · AGENTS.md · README.md · CREDITS.md
```

---

## Testing & QA

| Suite | Count | Notes |
|---|---|---|
| `npm.cmd test` | **137 / 137** in 9 files | adds `dark.test.ts` (second basics, Wardens, curses, tempers, RED live parry, class integrity); `data-run` expanded for the 9-room/4-district map, events, v2 saves; `sim-soak` still wins 10/10 seeded runs |
| `npx.cmd playwright test` | **23 / 23** in 5 specs | adds `dark.spec.ts` (Bestiary, accessibility persistence, full 9-room flow through Warden/Shrine/Forge/support/Curator); smoke + roguelike updated for 9 rooms / 4 districts |
| `node tools/bot-run.mjs` | victory | QA-WIN-1 street asc 0 full 9-room run through Wardens/events; zero console errors |
| `node tools/pixel-qa.mjs` | self-checking captures | 9-room/4-district map, guard ring, parry, Next flow, new screens |
| `node tools/rig-sheet.mjs` | state sheets | includes new enemy anims, Rin guard stance, and Warden/Ascendant champion sheet |
| `node tools/visual-qa.mjs` / `visual-qa-boss.mjs` | run captures | Shrine, Forge, Warden, Curator, Bestiary, map, Next flow |
| `npm.cmd run validate` | 0 problems | manifest v1.4.0, 12 entries, 31 source files with no external asset refs |

Full detail and the manual checklist are in [docs/test-plan.md](docs/test-plan.md).

---

## Debug / QA hooks (`?test=1`)

- State: `getState()` (screen, paused, routeOpen, run, settings incl. `highContrast`/`reducedFx`, `bestiaryOpen`/`bestiaryEntry`/`bestiaryReturn`, `shrineOffer`, `forgeOffers`, sim snapshot incl. enemy `warden`/`ascendant`), `currentChoices()`, `getSavedRun()`, `currentShrineOffer()`, `currentForgeOffers()`.
- Run control: `startRun({seed, style, ascension, skipIntro})`, `unlockAll()`, `setMarks`, `setSeenIntro`, `setHp`, `setChroma`, `giveTag`, `resetAll`.
- Combat staging: `calmEnemies(ms)`, `enemyStrike(amount, {stagger, launch, dir})`, `spawnEnemy(kind)`, `strikeEnemy(damage, poiseDamage, source)`, `spawnPickup(kind, x, y)`, `clearRoom()`, `advanceTime(ms, frame?)`.
- Flow: `autoPlayCombat(ms)`, `autoWinCombat()`, `autoPickReward()` (stays on Next), `nextNode(nodeId)`, `chooseShrine(accept)`, `buyTemper(id)`, `leaveForge()`, `openBestiary(entryId?)`, `closeBestiary()`, `selectBestiaryEntry(id)`, `rigLineup({state, only, backdrop, scale, facing, variants})`, `showItemSheet()`, `showTagSheet()`.

---

## Docs & credits

- [PLAN.md](PLAN.md) — current plan, delivered pass and backlog.
- [docs/combat-design.md](docs/combat-design.md) — exact rules, numbers and the current-pass matrix.
- [docs/art-bible.md](docs/art-bible.md) — pixel standards, character identities and animation contract.
- [docs/test-plan.md](docs/test-plan.md) — test coverage, QA report and manual checklist.
- [.logs/2026-12-24-dark-fantasy-rework.md](.logs/2026-12-24-dark-fantasy-rework.md) — build log for this pass.
- Earlier logs: `.logs/2026-12-24-entry-defense-rework.md`, `.logs/2026-12-24-lf2-exit-and-mechanics.md`, `.logs/2026-12-24-character-readability-pass.md`.
- [CREDITS.md](CREDITS.md) — Phaser 4.3.0 (MIT); Silkscreen, Sora, Manrope (SIL OFL 1.1 via Fontsource); all other art, audio and UI original and code-generated. LF2 is cited as design inspiration only — no LF2 assets or names are used.
- Asset metadata lives in [public/assets/manifest.json](public/assets/manifest.json) and is checked by `npm.cmd run validate`.
