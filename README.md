# NEON INK

**An LF2-simple pixel-art beat ’em up roguelike for the browser.**  
Three buttons and a direction, supers on `Defend + direction + Attack`, double jumps, rolls, **Perfect Parry → Crit Sweep**, **color-coded enemy specials** (PURPLE Roll-Breaker, RED Guard-Breaker, YELLOW Jump-Only), **diegetic guard ring & enemy poise shards**, side-lane enemy entries, manual item pickups, an exit gate you run through after every clear, **one compact Next screen** for tags + next rooms, and **25 Ink Tags with hand-built pictogram seals** — wrapped in the six-room Night Run.

![NEON INK title screen](docs/screenshots/title.png)

> **Status:** the **entry / defense / character-rework pass** is delivered: every fighter and enemy is rebuilt from scratch in an original LF2-like chibi pixel style, enemies stage on side lanes with edge warnings and run in, the defense matrix and jump rule are class-based, the HUD stagger/poise bars were replaced by diegetic guard-ring and poise-crack indicators, deaths are tiered 5-beat collapses, and the standalone reward screen was replaced by a compact **Next** screen. Training room, run inventory, audio pass and optimisation remain deferred.

---

## Quick start

```powershell
npm.cmd install
npm.cmd run dev        # http://127.0.0.1:5173
npm.cmd test           # 123 unit tests (8 files, ~2 s)
npm.cmd run build      # type-check + production build in dist/
npx.cmd playwright test # 20 E2E tests in real Chromium (needs dev server on :5173)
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
| Hold Defend (L) | **Guard** | 0 | Blocks **normal + PURPLE** hits for 20% chip, builds Guard Stagger (a diegetic ring around Rin cracks; at 100 → **Guard Break**). Dropping Defend ends guard |
| Tap Defend just before a normal/PURPLE hit | **Perfect Parry** | 0 | 180 ms fresh-press window: negates the hit (no chip/stagger, attacker recoils) and opens **Crit Sweep** for 600 ms |
| Attack within the parry window | **Crit Sweep** | 0 | Free radial crit (works while holding Defend; takes priority over supers/bomb/pickup) |
| Defend + Jump | **Evade Roll** | 0 | 340 ms roll with 250 ms i-frames (+40/Ghost Step, +30 Flow); i-frames evade **normal + RED** only. Cooldown 420 ms × Flow 0.75 × Slick Steps (0 with Double Step) |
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
| **normal** | orange diamond | chip 20% + stagger | yes → crit | yes | **no** (hits airborne) | yes | absorbs one hit |
| **PURPLE — Roll-Breaker** | violet diamond + X | chip 20% + stagger | yes → crit | **no** | yes | yes | absorbs one hit |
| **RED — Guard-Breaker** | hot-red square + ! | **no** (guard shattered, full hit) | **no** | yes | yes | yes | absorbs one hit |
| **YELLOW — Jump-Only** | gold triangle + ^ | **no** (guard shattered, full hit) | **no** | **no** | yes | yes | absorbs one hit |

- The **Guard Badge** is a true one-hit shield: it absorbs any otherwise-connecting hit of any class (including RED/YELLOW that bypass guard) and grants 500 ms of invulnerability. Blocked, parried or rolled hits never consume it.

### Diegetic indicators

- **Guard ring:** while guarding, six chunky segments orbit Rin. Blocked hits crack and remove segments; at ≥ 70 stagger the remaining pieces flash red and pulse; Guard Break / guard-shattered shatters the ring. When guard is released a small cracked shield lingers beside Rin while stagger decays.
- **Enemy poise:** strong enemies (Gilded 70, Neon Rusher 50, Curator 140) show orbiting crystal shards that crack and change cyan → gold → red as poise falls. Fortified poise displays a solid pulsing golden shell; at 0 the shards shatter with `BREAK!` and the enemy kneels in its `broken` frames.
- **No HUD stagger or poise bars.** Health bars stay as simple strips; hints, Guard Badge pip, combo, boss HP/phase and the banner remain.

---

## What’s new in this pass

### 1. Rebuilt chibi fighters & enemies (`src/game/art/*`, `src/game/pixelChars.ts`)

Every character is now a hand-authored 3–4-head chibi brawler drawn frame by frame in hard pixels (flat 4–6 color palettes, 1 px ink outline) on LF2-style **80×80 cells** (79×79 art inside a 1 px transparent safety border, 2× nearest-neighbour). Each fighter has its own module, rig, props and pose library:

- **Rin — Neon Courier brawler** (Street / Flow / Ink): oversized teal bomber with cream shearling collar, chunky pink high-tops, high ponytail + long ribbon scarf, oversized headphones, hip paint canister, big wrapped fists. Flow swaps to mint/cyan with deeper blue boots; Ink wears rose/magenta with gold-cream collar/scarf and indigo pants/boots. 86 poses per palette.
- **Dull:** squat lineman brute, tiny hooded head with glowing pink visor slit, huge rounded pads/forearms, short thick legs, giant rectangular **paint-can mallet**.
- **Rusher:** lanky rubber-limbed speedster, swept-back pink mohawk crest, huge fists and winged cleats, short forearm cleaver.
- **Spitter:** tiny hunched figure dwarfed by a huge pale paper/plague mask, teal tank backpack (valve, gauge, purple fluid window) and looping ribbed hose.
- **Gilded** (elite): top-heavy armoured wall, tiny gold helm, asymmetric pauldrons, oversized piston gauntlets, violet gold-trimmed cape.
- **Neon Rusher** (elite): tall sleek showman duelist, long indigo coat with flared tails, wide-brim hat, forked mint ribbon scarf, long cyan/mint energy blade.
- **The Curator** (boss): colossal haloed figure — wide golden halo ring, tall ivory mask, hunched violet coat mass, massive golden roller staff; uses nearly the entire cell.

Animation set: core `idle(4) walk(6) run(6) jump(1) fall(1) land(1) hurt(1) launched(1) down(2, rim) getup(2, rim) death(6)` plus Rin’s full kit (`flip, jab, cross, finisher, streak, dive, guard, parry, roll, guardBroken, pickup, burst, wave, rising, slam, itemThrow, crit`) and each enemy’s dedicated kit (`swing`, `canCrusher`, `slideSweep`, `throw`, `geyser`, `faultLine`, `neonCross`, `bossCharge`, `verdict`, `gallerySweep`, `colorRain`, `phase`, `broken`). Old `spawn`/`ko`/`bossSlam`/`bossRain` animations are gone.

### 2. Side-lane entries with edge warnings

Enemies no longer pop in. Each wave is staged off-screen on left/right lanes:

- A warning plate sits at the lane’s screen edge with a blinking inward chevron, the enemy’s head icon, 1–3 countdown pips and a floor lane marker (up to 2 stacked per side, clear of the HUD). The Curator gets a larger red-gold plate.
- When the warning ends the enemy visibly runs in from off-screen to its target before it can be hit or attack. Boss phase-2 adds enter the same way.
- Warnings are untargetable and harmless; entering enemies have no health bars/overlays until active. No continuous respawns.

### 3. New enemy specials & the defense matrix

Every enemy keeps a normal attack and gains a signature class-tagged special on a 3.0–3.6 s cooldown:

| Enemy | Normal attack | Signature special | Reads |
|---|---|---|---|
| Dull | Mallet Swing (normal) | **Can Crusher** — RED overhead paint-can slam | guard-breaker |
| Rusher | Dash Slash (normal) | **Slide Sweep** — YELLOW low skid | jump only |
| Spitter | Paint Glob (normal lobbed blast) | **Sticky Geyser** — PURPLE burst under Rin | roll-breaker |
| Gilded | Piston Slam (normal, armoured by poise) | **Fault Line** — RED wide two-fist slam | guard-breaker |
| Neon Rusher | Neon Slash (normal dash) | **Neon Cross** — PURPLE delayed X-slash field at mid range | roll-breaker |
| The Curator | Roller Sweep + Paint Charge (normal) | **Verdict** — RED huge roller slam; phase 2 adds **Gallery Sweep** (YELLOW floor waves) and **Color Rain** (PURPLE triple drops) | boss exam |

- **Jump** is now purely mobility: normal attacks and globs still hit airborne Rin. Only PURPLE/RED/YELLOW specials whiff while Rin is clearly airborne (z > 26).
- **Roll i-frames** live in `rollIFramesMs` and evade normal + RED only; PURPLE and YELLOW ignore them.
- **RED/YELLOW** shatter the guard: no chip, no parry, guard reset and locked until Defend is released; Guard Badge still absorbs one hit.
- **Solid bodies:** walking or running into an enemy stops Rin at contact and never nudges the enemy; attacks and knockback still move bodies, and enemies steer around each other.

### 4. Diegetic guard ring, enemy poise shards and class telegraphs

- Removed the DOM Guard Stagger bar and boss poise bar (`#hud-stagger-bar`, `#hud-boss-poise`) and the Canvas poise strips.
- The **guard ring** and **poise crack shards / golden fortified shell** now live on the stage around the fighters.
- Windup telegraphs and blast markers are class-coloured, and a small badge above each enemy shows the class while winding up (normal hollow orange diamond, PURPLE violet diamond+X, RED red notched square+!, YELLOW gold triangle+^).
- New Monster-style edge/floor cues for `gallery_sweep` waves, `color_rain` drops, `geyser` diamond, `neon_cross` X marker and `sticky_geyser` target rings; `evade` shows `JUMP!` / `ROLL!` floaters in the class color.

### 5. Tiered death animations

- Lethal hits mark bodies inert immediately and start a 5-beat ink-collapse: hit snap → unique tumble (flipped by knock direction) → ground bounce/dust → per-body settle → ink splash + palette-drain dissolve. Dead bodies stay for the sequence before removal.
- Regular enemies 0.8 s, elites 1.1 s, Curator 1.8 s, player 1.6 s with slow-mo/darken and a 1.9 s defeat delay before results.

### 6. Compact Next screen (`screen === 'next'`)

After you clear a room and run through the exit gate (0.44 s pixel wipe), one screen replaces the old reward → map round-trip:

- **Left:** up to 3 Ink Tag reward cards with icons, rarity, stack and description + Reroll tokens (usable before picking).
- **Right:** the next step’s room buttons (two choices, or the single **The Curator** button at step 6), big enough for keyboard/gamepad focus. While a tag reward is pending the room buttons are **LOCKED** with a hint; picking a tag applies it, stays on the screen, hides the reward panel, unlocks the rooms and saves the run.
- **Supply / Refuge** work as before; leaving them goes to Next for the following step with **no reward cards** (just the empty “Choose your next room” panel).
- **View Route / Hide Route** toggles a read-only route map overlay inside Next (Esc closes it); it never adds duplicate choose actions.
- Starting a new run or **Continue Run** still opens the full route map at the right step; boss wins go to the unchanged results screen (`Run Again / Hideout / Return to Title`).

### 7. HUD, Move List & audio hooks

- HUD hints retain priority (`RUN TO EXIT`, `GUARD BROKEN - RECOVER`, `CRIT SWEEP READY!`, pickup prompt, `THROW BOMB`, compact command strip) and no longer mention a stagger bar.
- Move List and pause sheet were rewritten: 10 move rows plus four compact rule cards covering defense classes, diegetic guard ring, the jump rule, solid bodies and the Next flow — all fitting 1280×720 without scroll.
- New sound mappings: `entryStart`, `entryDone`, `evade`, `guardShattered`, `gallerySweep`, class telegraphs; all still procedural Web Audio.

---

## How a run flows

1. **Title → Style Select** (Street / Flow / Ink; Flow & Ink unlocked in Hideout) → optional intro comic → route map (room 1) or seeded debug start.
2. **Combat rooms (Skirmish / Elite / Boss):** side-lane warnings → run-ins → brawl. Clear the last wave → exit gate opens → run right through it.
3. **Next screen:** pick an Ink Tag, then pick the next room (or leave a Supply/Refuge and choose the next room without a reward).
4. **Supply:** spend Chroma on a tag, repair kit or utility. **Refuge:** rest (heal 30% max HP) or meditate (random tag).
5. **The Curator** (step 6): phase 1 → at ≤ 50% HP an invulnerable roar, a refortified poise shell and two Dull adds running in from side lanes; phase 2 adds Gallery Sweep and Color Rain. Defeat → results.
6. **Results:** `Run Again / Hideout / Return to Title`, marks banked, Ascension unlocked on first win.

---

## Screenshots & pixel art

All images in `docs/screenshots/` were regenerated from the current build with `tools/pixel-qa.mjs`, `tools/rig-sheet.mjs`, `tools/visual-qa.mjs`, `tools/visual-qa-boss.mjs` and `tools/bot-run.mjs`.

| | |
|---|---|
| ![Title](docs/screenshots/title.png) **Title screen** | ![Roster](docs/screenshots/roster.png) **Roster — seven rebuilt chibi identities on 80×80 cells** |
| ![Silhouettes](docs/screenshots/roster-silhouette.png) **Pure silhouette test — all seven read apart** | ![Style select](docs/screenshots/style-select.png) **Style select (Street / Flow / Ink)** |
| ![Move List](docs/screenshots/movelist.png) **Move List & How to Play (defense classes, guard ring, jump rule, Next flow)** | ![Combat warnings](docs/screenshots/combat-warnings.png) **Side-lane entry warnings with head icons + countdown pips** |
| ![Next locked](docs/screenshots/next-locked.png) **Next — tag cards + locked next rooms** | ![Next unlocked](docs/screenshots/next-unlocked.png) **Next — tag picked, rooms unlocked, run saved** |
| ![Next route](docs/screenshots/next-route.png) **View Route overlay inside Next** | ![Next after support](docs/screenshots/next-after-support.png) **Next after Supply/Refuge — no reward cards** |
| ![Combat](docs/screenshots/combat.png) **Combat — Lane Market, WAVE 1/2** | ![Combat sample](docs/screenshots/combat-sample.png) **Ink Burst, damage numbers and class telegraphs** |
| ![Guard ring](docs/screenshots/guard-ring.png) **Guard ring cracked after blocked hits (diegetic stagger)** | ![Guard break](docs/screenshots/guard-break.png) **Guard Break shatter + GUARD BROKEN hint** |
| ![Parry](docs/screenshots/combat-parry.png) **Perfect Parry — PARRY! + CRIT SWEEP READY** | ![Crit](docs/screenshots/combat-crit.png) **Crit Sweep launching an enemy** |
| ![Exit gate](docs/screenshots/exit-gate.png) **STAGE CLEAR — exit gate open, run right to leave** | ![Exit locked](docs/screenshots/exit-locked.png) **Locked gate while enemies remain** |
| ![Boss start](docs/screenshots/boss-start.png) **The Curator enters for the final room** | ![Boss](docs/screenshots/boss.png) **Boss fight — phase 2** |
| ![Victory](docs/screenshots/victory.png) **Results — COLOR RESTORED** | ![Hideout](docs/screenshots/hideout.png) **Hideout unlocks** |
| ![Shop](docs/screenshots/shop.png) **Supply Stop** | ![Refuge](docs/screenshots/refuge.png) **Refuge** |
| ![Poise broken](docs/screenshots/poise-broken.png) **Poise-broken strong enemies (`broken` kneel)** | ![Tag icons](docs/screenshots/tag-icons.png) **25 Ink Tag pictogram seals** |
| ![Items](docs/screenshots/items.png) **Utility item icon sheet** | ![Pause](docs/screenshots/pause.png) **Pause command sheet** |

More captures live in `docs/screenshots/`: `combat-run`, `combat-doublejump`, `combat-guard`, `combat-burst`, `combat-roll`, `combat-pickup`, `bomb-held`, `pickup-blocked`, `guard-ring-critical`, `next-after-support`, `boss-next`, `boss-fight`, `bot-next-elite`, `bot-shop`, `bot-results`, `map`, `settings`, `controls`, seven `closeup-*` at 3×, `run-sheet`, `attack-sheet`, `parry-sheet`, `crit-sheet`, `deaths-sheet`, `broken-sheet`, and one-pose sheets for every special (`can-crusher-sheet`, `slide-sweep-sheet`, `geyser-sheet`, `fault-line-sheet`, `neon-cross-sheet`, `verdict-sheet`, `gallery-sweep-sheet`, `color-rain-sheet`, `boss-charge-sheet`, `phase-sheet`).

---

## Pixel & audio policy

- Every visual is generated at boot from source code — no external image or audio files. External dependencies are Phaser 4.3.0 (MIT) and three open-source (SIL OFL) fonts bundled by Vite (Silkscreen drives the interface; Sora/Manrope remain as fallbacks).
- LF2 is cited as **design inspiration only**; no LF2 assets, names or characters are used. All characters, names, art, audio and UI are original.
- 80×80 sprite cells (79×79 usable art + 1 px transparent safety border), 2× nearest-neighbour textures, flat palettes, 1 px ink outline; `docs/art-bible.md` holds the full standard.

---

## Project structure

```
D:\beat-em-up
├─ index.html                  Vite entry (stage, HUD, wipe, #ui-root)
├─ public/assets/manifest.json asset metadata (v1.3.0, 12 entries)
├─ src/
│  ├─ main.ts                  Phaser bootstrap + App wiring + input loop
│  ├─ app.ts                   DOM screens & flow: title, hideout, style select, intro, map,
│  │                           combat HUD, Next, shop, refuge, results; debug/QA hooks
│  ├─ pixel.css / styles.css   pixel UI theme, Move List/pause rules, Next screen, HUD
│  ├─ core/
│  │  ├─ input.ts              keyboard/gamepad bindings, profiles, poll(), pollMenu()
│  │  ├─ storage.ts            meta/run/settings persistence (defaultMeta, saves)
│  │  ├─ audio.ts              procedural Web Audio SFX + chiptune loops
│  │  ├─ types.ts              shared settings/profile/meta types
│  │  ├─ settings.ts           settings store
│  │  └─ rng.ts                seeded RNG + hashing
│  └─ game/
│     ├─ data.ts               styles, phases, tags catalog, districts, ascension
│     ├─ map.ts                seeded 7-step branching map + encounter generator
│     ├─ tags.ts               reward rolling / weights
│     ├─ run.ts                run state: rewards, shop, refuge, marks, save/continue
│     ├─ combat.ts             deterministic 60 Hz sim: LF2 commands, defense classes,
│     │                        side-lane entries, solid bodies, guard/parry/poise, tiered deaths
│     ├─ bot.ts                heuristic bot emitting ordinary frames from debug snapshots
│     ├─ pixelCore.ts          PixBuf rasteriser + texture registration
│     ├─ pixelChars.ts         character art registry: textures, head crops, bake, border guard
│     ├─ art/
│     │  ├─ types.ts           frozen art contract (PIXEL_ANIM_FRAMES, CharacterArtModule, 80×80)
│     │  ├─ kit.ts             shared chibi drawing helpers (twoBoneIK, drawEye, drawBoot, drawFist…)
│     │  ├─ rin.ts             Neon Courier brawler (3 palettes, 86 poses each)
│     │  ├─ dull.ts            squat lineman brute + paint-can mallet
│     │  ├─ rusher.ts          rubber-limbed speedster + cleaver
│     │  ├─ spitter.ts         masked zoner + tank/hose
│     │  ├─ gilded.ts          armoured wall + cape/gauntlets
│     │  ├─ neonRusher.ts      sleek showman duelist + energy blade
│     │  └─ curator.ts         colossal haloed boss + giant roller
│     ├─ pixelItems.ts         16×16 utility item icons (Ink Soda, Paint Carton, Chroma Bomb, Guard Badge)
│     ├─ pixelTags.ts          24×24 Ink Tag seals (25 unique pictograms)
│     ├─ backgrounds.ts        pixel stages (Lantern Market, Arcade Alley, Rooftop Marquee)
│     └─ GameScene.ts          Phaser scene: actor views, side-lane warnings, class telegraphs,
│                              blast markers, guard ring, poise shards/shell, tiered death FX,
│                              exit gate, pickups, lineup/showcase
├─ tests/
│  ├─ unit/                    vitest: data-run, input, combat, tags, lf2, pixel-art, rework, sim-soak (123)
│  └─ e2e/                     playwright: smoke, controls, combat, roguelike (20)
├─ tools/                      rig-sheet, pixel-qa, visual-qa, visual-qa-boss, bot-run, dev-shot,
│                              fps, validate-assets, check-preview, rig/fx helpers
├─ docs/                       art-bible, combat-design, test-plan, screenshots/ (69 images)
├─ .logs/                      per-pass build logs
├─ PLAN.md · AGENTS.md · README.md · CREDITS.md
```

---

## Testing & QA

| Suite | Count | Notes |
|---|---|---|
| `npm.cmd test` | **123 / 123** in 8 files | includes new `rework.test.ts` (entry, solid bodies, defense matrix, Guard Badge, special AI, aerial rules, tiered deaths) and `sim-soak.test.ts` (10 seeded full runs at sim level) |
| `npx.cmd playwright test` | **20 / 20** in 4 specs | real Chromium, 3.2 min; covers Next flow, support rooms, boss, deterministic real-key parry, exit gate → Next, HUD bars removed, full bot run on QA-WIN-1 |
| `node tools/bot-run.mjs` | victory | QA-WIN-1 street asc 0: 7 rooms, HP 67/100, 41 marks, zero console errors; SOAK-E flow asc 1: victory, HP 45/90 |
| `node tools/pixel-qa.mjs` | 31 captures, `failures []` | self-checking screenshots incl. warnings, Next locked/unlocked/route, guard ring/break, parry+crit |
| `node tools/rig-sheet.mjs` | 37 files | 28 state sheets incl. every special + silhouette + 7 close-ups |
| `node tools/visual-qa.mjs` / `visual-qa-boss.mjs` | 21 captures | zero page/console errors |
| `npm.cmd run validate` | 0 problems | manifest v1.3.0, 30 source files with no external asset refs |

Full detail and the manual checklist are in [docs/test-plan.md](docs/test-plan.md).

---

## Debug / QA hooks (`?test=1`)

- State: `getState()` (screen, paused, routeOpen, run, sim snapshot incl. `warnings`, enemy `attackClass`/entry/death fields, player `rollIFramesMs`/`dead`), `currentChoices()`, `getSavedRun()`.
- Run control: `startRun({seed, style, ascension, skipIntro})`, `unlockAll()`, `setMarks`, `setSeenIntro`, `setHp`, `setChroma`, `giveTag`, `resetAll`.
- Combat staging: `calmEnemies(ms)`, `enemyStrike(amount, {stagger, launch, dir})`, `spawnEnemy(kind)`, `strikeEnemy(damage, poiseDamage, source)`, `spawnPickup(kind, x, y)`, `clearRoom()`, `advanceTime(ms, frame?)`.
- Flow: `autoPlayCombat(ms)` (synchronous bot loop → returns `screen: 'next' | 'results'`), `autoWinCombat()`, `autoPickReward()` (stays on Next), `nextNode(nodeId)`, `rigLineup({state, only, backdrop, scale, facing})`, `showItemSheet()`, `showTagSheet()`.

---

## Docs & credits

- [PLAN.md](PLAN.md) — current plan, delivered pass and backlog.
- [docs/combat-design.md](docs/combat-design.md) — exact rules, numbers and the current-pass matrix.
- [docs/art-bible.md](docs/art-bible.md) — pixel standards, character identities and animation contract.
- [docs/test-plan.md](docs/test-plan.md) — test coverage, QA report and manual checklist.
- [.logs/2026-12-24-entry-defense-rework.md](.logs/2026-12-24-entry-defense-rework.md) — build log for this pass.
- Earlier logs: `.logs/2026-12-24-lf2-exit-and-mechanics.md`, `.logs/2026-12-24-character-readability-pass.md`, `.logs/2026-12-24-pixel-lf2-slice.md`.
- [CREDITS.md](CREDITS.md) — Phaser 4.3.0 (MIT); Silkscreen, Sora, Manrope (SIL OFL 1.1 via Fontsource); all other art, audio and UI original and code-generated. LF2 is cited as design inspiration only — no LF2 assets or names are used.
- Asset metadata lives in [public/assets/manifest.json](public/assets/manifest.json) and is checked by `npm.cmd run validate`.
