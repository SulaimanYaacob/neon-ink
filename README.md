# NEON INK

**A dark-fantasy pixel-art beat ’em up roguelike for the browser.**  
Three buttons and a direction, supers on `Defend + direction + Attack`, double jumps, rolls, **Perfect Parry → Crit Sweep**, **color-coded enemy specials** (PURPLE Roll-Breaker, RED Guard-Breaker — **parryable**, YELLOW Jump-Only), **diegetic guard ring & enemy poise shards**, side-lane enemy entries, manual item pickups, an exit gate you run through after every clear, **one compact Next screen** for tags + next rooms, **27 Ink Tags with hand-built seals**, **Warden champions**, **Shrine curse-bargains and Forge gauntlet tempers**, a **Bestiary**, a **9-room, 4-district Night Run** through Lantern Market, Arcade Alley, Rooftop Marquee and The Reliquary — and the **Endless Depths**: descend depth after depth through rotating affixes, Cash Out for full marks or die and bank half, and unlock the **Cinder Pact**, **Ember Ward** and **Grave Tithe**.

![NEON INK title screen](docs/screenshots/title.png)

> **Status:** **Slice A — dark-fantasy rework** and **Slice B — Endless Depths** are delivered: male **Inkbound Exile** Rin with one oversized neon-ink gauntlet, muted dark-fantasy enemy redesigns with two basics + a special each, guard stance set (`guardRaise → guard → guardHit`), RED Perfect-Parry, Wardens, Shrine/Forge, 9-room / 4-district story run, Accessibility toggles and Bestiary — plus the **Endless Depths** endless mode (Depth 1→, forced Warden every 5th depth, **Ascendant Curator** every 10th, 6-affix rotation, Cash Out, starter draft, Descend from story victory, depth-gated Hideout unlocks, records, saves and ember/pact FX).

---

## Quick start

```powershell
npm.cmd install
npm.cmd run dev        # http://127.0.0.1:5173
npm.cmd test           # 161 unit tests (11 files, ~3 s)
npm.cmd run build      # type-check + production build in dist/
npx.cmd playwright test # 28 E2E tests in real Chromium (needs dev server on :5173)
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
| **RED — Guard-Breaker** | hot-ember square + ! | **no** (guard shattered, full hit) | **yes → crit** | yes | yes | yes | absorbs one hit |
| **YELLOW — Jump-Only** | gold triangle + ^ | **no** (guard shattered, full hit) | **no** | **no** | yes | yes | absorbs one hit |

- **RED is Perfect-Parryable:** a fresh Defend tap right before a RED hit negates it and opens Crit Sweep; roll i-frames, jump and outspacing still work; holding block (stale guard) still shatters the guard for a full hit. With the **Sunder** Endless affix some/all RED enemy casts surface as **PURPLE** instead (roll fails; parry/block still work).
- Every enemy has **two basic attacks + one signature special** (The Curator has three basics + specials). Basics are `normal` class so block, roll and parry all work; each has its own windup, reach, pose and telegraph shape (see the Bestiary in-game).
- The **Guard Badge** is a true one-hit shield: it absorbs any otherwise-connecting hit of any class (including RED/YELLOW that bypass guard) and grants 500 ms of invulnerability. Blocked, parried or rolled hits never consume it.

### Diegetic indicators

- **Guard ring:** while guarding, six chunky segments orbit Rin. Blocked hits crack and remove segments; at ≥ 70 stagger the remaining pieces flash red and pulse; Guard Break / guard-shattered shatters the ring. When guard is released a small cracked shield lingers beside Rin while stagger decays.
- **Enemy poise:** strong enemies (Gilded 70, Neon Rusher 50, Curator 140, Warden of Iron 100, Warden of Sparks 65) show orbiting crystal shards that crack and change cyan → gold → red as poise falls. Fortified poise displays a solid pulsing golden shell; at 0 the shards shatter with `BREAK!` and the enemy kneels in its `broken` frames.
- **Embers (Ember Ward):** blocked hits store pixel Embers that hover beside Rin's gauntlet; the next Crit Sweep spends them in an ink nova. **Cinder Pact** lights the gauntlet with ember pigment and a ready sigil until the first blocked hit of the room bursts.
- **No HUD stagger or poise bars.** Health bars stay as simple strips; hints, Guard Badge pip, combo, boss/warden HP strip, Endless depth/affix strip and the banner remain.

---

## Endless Depths (Slice B)

Unlocked on the Title after your first story Curator kill. **Descend** on the story victory results keeps your whole build and starts Endless at Depth 1.

- **Fresh run:** Style (Street / Flow / Ink) + Ascension (applies and **stacks** with depth scaling) + a **starter draft** of 3 Ink Tags (pick 1) + the **Cinder Pact** boon if unlocked and toggled on in the Hideout.
- **Depth structure:** every cleared room advances **+1 Depth** and re-rolls 2–3 rooms (Skirmish / Elite / Shrine / Forge / Supply / Refuge, always at least one combat room). **Depth 5, 15, 25… are forced Warden champions**; **Depth 10, 20, 30… are the Ascendant Curator** (`curator_ascendant` ashen-bone/ember art, `ASCENDANT CURATOR` HUD, elite-odds reward). Boss floors do not end the run.
- **Scaling:** linear **+7% enemy HP / +4% enemy damage per depth** beyond Depth 1 (replaces story district scaling; Ascension stacks on top), hordes grow with depth (more goons, Gilded / Neon Rusher heavies, at most two Spitters per wave; Wardens bring retainers from Depth 15+), and the regular-enemy token cap rises from 2 to 3 at Depth 10 and 4 at Depth 20.
- **Affix rotation — 6 affixes, one enters every 5 depths, max 2 active, rank I → II:**
  - **Blood Moon** — enemy specials recover 15% / 25% faster.
  - **Frenzy** — enemies recover between attacks 20% / 35% faster.
  - **Iron Hide** — strong enemies and Wardens gain +40% / +80% poise.
  - **Swift** — enemies move 12% / 24% faster.
  - **Grasp** — Evade Roll cooldown +25% / +50%.
  - **Sunder** — RED enemy specials surface as PURPLE 50% / 100% of the time.
  - Depth 1–5: Blood Moon I · 6–10: Blood Moon I + Frenzy I · 11–15: Frenzy II + Iron Hide I · 16–20: Iron Hide II + Swift I · 21–25: Swift II + Grasp I · 26–30: Grasp II + Sunder I · then the cycle repeats with the survivor at rank II.
- **Cash Out on every Next** once a depth is cleared (two-step confirm): bank `round((2 × depth + 25 × bosses) × (1 + 5% × Ascension))` bonus marks on top of normal marks (`2 × rooms + 4 × elites`). Dying banks **half** the bonus (floored) plus normal marks. Endless never counts as a story win.
- **Records:** persistent **Best Depth** and **Best Cash-Out** on the Title and Hideout.
- **Depth-gated Hideout unlocks:**
  - **Cinder Pact** boon (Reach Depth 5, 30 marks, toggle): ember pigment on Rin's gauntlet, the first blocked hit each room bursts for 18 fire damage around you, rooms start with +1 Ember when Ember Ward is held.
  - **Ember Ward** tag (Reach Depth 5, 40 marks; stack ×2, enters both reward pools): blocked hits store an Ember (cap 3, +1 per extra stack, +1 with Cinder Hoard). Your next Crit Sweep spends every Ember on an ink nova — 14 damage and 16 poise per Ember in a wider radius.
  - **Grave Tithe** tag (Reach Depth 10, 50 marks, stack ×2, enters both reward pools): Finisher and Crit kills heal 2 HP per stack.
- **Cinder Hoard** temper joins the Forge (only stocked once the run holds Ember Ward): Ember cap +1.
- **Saves & Continue:** Endless runs save on Next after each tag pick / support / event, and Continue resumes the Endless hub. The starter draft is not saved until you pick. Old v1 saves are still discarded cleanly.

---

## What’s new in Slice A (dark-fantasy rework)

### 1. Dark-fantasy art re-theme (`src/game/art/*`, `src/game/backgrounds.ts`, `src/game/pixelTags.ts`, `src/game/pixelItems.ts`, `src/game/GameScene.ts`)

Every sprite, stage, tag seal, item icon and UI surface is re-themed as muted gothic dark fantasy while keeping the names, lore and gameplay:

- **Rin — The Inkbound Exile** (Street / Flow / Ink): a lean wandering exorcist (~88 px, ~4 heads) in a tattered charcoal hooded mantle, arm wraps, ragged tabard, leather straps, oxblood sash and iron-toed boots. **One oversized cursed neon-ink gauntlet** on the lead fist is the only bright/saturated element (Street cyan-teal, Flow ghost-green, Ink blood-rose). 30 anims / 90 frames per variant including the dedicated guard stance.
- **Enemies** (all rebuilt, muted dark-fantasy, vivid class-coloured tells on a size ladder):
  - **Dull** (92 px) — tomb-bell penitent brute with a rusted iron reliquary-censer mallet.
  - **Rusher** (98 px) — bandaged flagellant speedster with a bone-ivory serrated cleaver.
  - **Spitter** (92 px) — tiny plague-mask censer acolyte with a verdigris brass tank and hose.
  - **Gilded** (108 px) — cathedral-plate executioner, tarnished gold/steel plate, piston gauntlets, violet cape.
  - **Neon Rusher** (112 px) — tall blade-saint duellist, deep-indigo coat, wide-brim hat, forked scarf, ghostly cyan-mint blade.
  - **The Curator** (140 px) — colossal anti-saint: aged-ivory mask, tarnished-gold halo, hunched violet coat mass, giant roller.
- **Champion palettes:** `warden_iron` (ashen-crimson Warden of Iron, 110 px), `warden_sparks` (ember-ash Warden of Sparks, 114 px), `curator_ascendant` (ashen-bone/ember Ascendant Curator, 142 px).
- **Guard stance set:** `guardRaise` 2 frames → `guard` 2-frame braced loop → `guardHit` 2-frame recoil on blocked hits; `parry` and `guardBroken` remain.
- **New enemy anims:** `ram`, `rip`, `whip`, `stomp`, `crescent`, `backhand`, `wardenToll`, `sparkFlurry`.
- **Backdrops:** 4 districts × drained/lit = 8 hand-built 640×360 pixel arenas (Lantern Market cathedral market lane; Arcade Alley ossuary arcade; Rooftop Marquee blood-moon cathedral roof; The Reliquary vaulted crypt-basilica with monstrance).
- **Seals & items:** 27 Ink Tag seals as forged reliquary plates (unique pictograms); 4 utility items restyled as alchemical ink flask, bone gable carton, banded iron bomb and rune shield.
- **UI:** full dark-fantasy reskin (iron/charcoal panels, bone type, forged gold, oxblood, ember; cyan reserved for MP/focus) plus the Endless accents.

### 2. Second basic attacks & new specials (`src/game/combat.ts`)

| Enemy | Basics (normal) | Signature special |
|---|---|---|
| Dull | Mallet Swing · **Shoulder Ram** (`dull_ram`) | **Can Crusher** — RED overhead mallet slam |
| Rusher | Dash Slash · **Rising Rip** (`rusher_rip`) | **Slide Sweep** — YELLOW low skid (jump only) |
| Spitter | Paint Glob · **Hose Whip** (`spitter_whip`) | **Sticky Geyser** — PURPLE burst under Rin |
| Gilded | Piston Slam · **Quake Stomp** (`gilded_stomp`) | **Fault Line** — RED wide two-fist slam |
| Neon Rusher | Neon Slash · **Crescent Cast** (`neon_crescent`, fires a jumpable `crescent` blast) | **Neon Cross** — PURPLE delayed X-slash |
| The Curator | Roller Sweep · Paint Charge · **Backhand Roller** (`boss_backhand`) | **Verdict** (RED), phase 2 adds **Gallery Sweep** (YELLOW waves) + **Color Rain** (PURPLE drops) |

### 3. 9-room, 4-district story run

- **Districts:** 1 Lantern Market → 2 Arcade Alley → 3 Rooftop Marquee → 4 **The Reliquary** (final Curator room).
- **Route (9 rooms):** R1 Skirmish → R2 [Skirmish | Support] → R3 [Skirmish | Elite] → R4 [Skirmish | **Shrine / Forge**] → **R5 Warden** → R6 [Skirmish | Elite] → R7 [**Event B** | Support B] → R8 [Skirmish | Elite] → **R9 The Curator**. Both supports and both event rooms are offered exactly once per run; encounters scale by district.

### 4. Wardens, Shrine & Forge, Accessibility, Bestiary

- **Warden of Iron** (Gilded, HP ×1.7, dmg ×1.12, poise 100): `gilded_slam → gilded_stomp → fault_line → warden_toll` (YELLOW Iron Toll). **Warden of Sparks** (Neon Rusher, HP ×1.65, dmg ×1.12, poise 65): `neon_dash → neon_crescent → neon_cross → spark_flurry` (RED, parryable). Elites, 900 ms entry warning, nameplate + aura, boss-style HUD strip, **+10 bonus Chroma** and elite-odds tag reward.
- **Shrine:** accept one unheld run-long curse (Frail −15% max HP, Blood Price +20% damage taken, Leaden Arms +20% roll cooldown, Empty Vessel −20% MP gain, Hunted +15% HP for Wardens/elites) for a rare or epic Ink Tag; silent when all five are held.
- **Forge:** spend Chroma on run-permanent gauntlet tempers — Whet Ink (+12% gauntlet strikes), Deep Breath (+30 ms parry window), Wide Arc (+15% Crit Sweep radius), plus Cinder Hoard (Ember cap +1, with Ember Ward).
- **Accessibility:** Options → Accessibility toggles `High contrast` and `Reduced FX` (persisted; bolder telegraphs/badges/foot rings, fewer sparks/flashes/shake).
- **Bestiary:** 9 entries (6 enemies, 2 Wardens, Ascendant Curator) from Title, Options and Pause, with live move classes from `COMBAT_MOVES` and how-to-answer lines.
- **Save schema v2:** `mode`, `curses`, `tempers`, `endless`, `cinderPact`; old v1 saves are discarded cleanly.

---

## How a run flows

1. **Title → Style Select** (Street / Flow / Ink; Flow & Ink unlocked in Hideout) → optional intro comic → route map (room 1) or seeded debug start.
2. **Combat rooms (Skirmish / Elite / Warden / Boss):** side-lane warnings → run-ins → brawl. Clear the last wave → exit gate opens → run right through it.
3. **Next screen:** pick an Ink Tag (Wardens give elite odds), then pick the next room.
4. **Supply:** spend Chroma on a tag, repair kit or utility. **Refuge:** rest (heal 30% max HP) or meditate (random tag). **Shrine:** accept a curse for a rare/epic tag, or leave. **Forge:** buy gauntlet tempers, then leave.
5. **The Curator** (room 9, The Reliquary): phase 1 → ≤ 50% HP invulnerable roar, poise refill + two Dull adds; phase 2 adds Gallery Sweep, Color Rain and Backhand Roller. Defeat → results (marks banked, Ascension unlocked, **Descend** into Endless available).
6. **Endless Depths:** after the first Curator kill, Title → **Endless Depths** → style/ascension → starter draft → Depth 1. Clear a room → Next with reward + next-depth rooms + **Cash Out**. Forced Warden at Depth 5/15/25…, Ascendant Curator at 10/20/30… Cash out for the full bonus or die and bank half; both update Best Depth / Best Cash-Out.

---

## Screenshots & pixel art

All images in `docs/screenshots/` were regenerated from the current build with `tools/pixel-qa.mjs`, `tools/rig-sheet.mjs`, `tools/visual-qa.mjs`, `tools/visual-qa-boss.mjs`, `tools/visual-qa-endless.mjs` and `tools/bot-run.mjs`.

| | |
|---|---|
| ![Title](docs/screenshots/title.png) **Title screen (with Endless Depths unlocked)** | ![Title locked](docs/screenshots/title-endless-locked.png) **Title before the first Curator kill — no Endless entry** |
| ![Endless style](docs/screenshots/endless-style.png) **Endless Depths style select** | ![Opening draft](docs/screenshots/endless-draft.png) **Endless opening draft — pick one of 3 Ink Tags** |
| ![Endless Next](docs/screenshots/endless-next.png) **Endless hub — depth, affix pills, rooms, Cash Out preview** | ![Cash out armed](docs/screenshots/endless-cashout-armed.png) **Cash Out armed — confirm to bank the bonus** |
| ![Cashed out](docs/screenshots/endless-cashed-out.png) **Endless cash-out results — bonus breakdown, depth log, records** | ![Endless death](docs/screenshots/endless-death.png) **Endless death results — half bonus banked** |
| ![Warden floor](docs/screenshots/endless-warden.png) **Forced Warden floor at Depth 5 — HUD depth/affix, WARDEN strip** | ![Ascendant](docs/screenshots/endless-ascendant.png) **Ascendant Curator at Depth 10 — ASCENDANT CURATOR HUD** |
| ![Ember HUD](docs/screenshots/endless-ember.png) **Ember Ward + Cinder Pact HUD (Depth 12, rank II affix)** | ![Hideout gates](docs/screenshots/hideout-depth-gates.png) **Hideout — depth-gated Endless unlocks + records** |
| ![Cinder Pact](docs/screenshots/hideout-cinder-pact.png) **Cinder Pact owned + toggle, Ember Ward owned, Grave Tithe still gated** | ![Descend](docs/screenshots/story-victory-descend.png) **Story victory results with Descend** |
| ![After descend](docs/screenshots/endless-after-descend.png) **Endless Depth 1 keeping the story build** | ![Bestiary Ascendant](docs/screenshots/bestiary-ascendant.png) **Bestiary — Ascendant Curator** |
| ![Roster](docs/screenshots/roster.png) **Roster — dark-fantasy identities on 80×80 cells** | ![Silhouettes](docs/screenshots/roster-silhouette.png) **Pure silhouette test** |
| ![Champions](docs/screenshots/champions.png) **Champions — Warden of Iron, Warden of Sparks, Ascendant Curator** | ![Guard stance](docs/screenshots/guard-stance.png) **Rin guard stance — raise, braced ward loop, block recoil** |
| ![Move List](docs/screenshots/movelist.png) **Move List & How to Play** | ![Bestiary](docs/screenshots/bestiary.png) **Bestiary — 9 entries with class icons and how-to-answer lines** |
| ![Map](docs/screenshots/map.png) **Route map — 9 rooms across 4 districts** | ![Combat warnings](docs/screenshots/combat-warnings.png) **Side-lane entry warnings with head icons + countdown pips** |
| ![Combat](docs/screenshots/combat.png) **Combat — Lantern Market** | ![Guard](docs/screenshots/guard.png) **Guard stance with the rune-etched ward ring** |
| ![Parry](docs/screenshots/combat-parry.png) **Perfect Parry — PARRY! + CRIT SWEEP READY** | ![Crit](docs/screenshots/combat-crit.png) **Crit Sweep launching an enemy** |
| ![Shrine](docs/screenshots/shrine.png) **Shrine — curse-for-relic bargain** | ![Forge](docs/screenshots/forge.png) **Forge — gauntlet tempers for Chroma** |
| ![Warden](docs/screenshots/warden.png) **Warden fight — boss-style HUD strip and nameplate** | ![Warden reward](docs/screenshots/warden-reward.png) **Next — Warden felled, elite-odds tag reward + bonus Chroma** |
| ![Next locked](docs/screenshots/next-locked.png) **Next — tag cards + locked next rooms** | ![Next unlocked](docs/screenshots/next-unlocked.png) **Next — tag picked, rooms unlocked, run saved** |
| ![Boss](docs/screenshots/boss.png) **The Curator in The Reliquary** | ![Victory](docs/screenshots/victory.png) **Story results — victory** |
| ![Hideout](docs/screenshots/hideout.png) **Hideout unlocks** | ![Shop](docs/screenshots/shop.png) **Supply stop** · ![Refuge](docs/screenshots/refuge.png) **Refuge** |
| ![Tag icons](docs/screenshots/tag-icons.png) **27 Ink Tag seals** | ![Items](docs/screenshots/items.png) **Utility item icon sheet** |

More captures live in `docs/screenshots/`: `settings`, `controls`, `pause`, `next-route`, `next-after-support`, `combat-action`, `combat-burst`, `combat-roll`, `combat-run`, `combat-doublejump`, `combat-idle`, `bomb-held`, `pickup-prompt`, `pickup-blocked`, `guard-ring`, `guard-ring-critical`, `guard-break`, `exit-gate`, `exit-locked`, `poise-broken`, `closeup-*` (7), `roster-silhouette-raw`, `guard-raise-sheet`, `guard-hit-sheet`, and the contact sheets (`run`, `attack`, `parry`, `crit`, `deaths`, `broken`, `ram`, `rip`, `whip`, `stomp`, `crescent`, `backhand`, `warden-toll`, `spark-flurry`, `verdict`, `gallery-sweep`, `color-rain`, `boss-charge`, `phase`, `can-crusher`, `slide-sweep`, `geyser`, `fault-line`, `neon-cross`).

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
├─ public/assets/manifest.json asset metadata (v1.5.0, 12 entries)
├─ src/
│  ├─ main.ts                  Phaser bootstrap + App wiring + input loop
│  ├─ app.ts                   DOM screens & flow: title, hideout, style select, intro, map,
│  │                           combat HUD, Next (story + Endless hub), shop, refuge, shrine, forge,
│  │                           bestiary, results; Endless cash-out / descend; debug/QA hooks
│  ├─ pixel.css / styles.css   dark-fantasy pixel UI theme + Endless styles
│  ├─ core/
│  │  ├─ input.ts              keyboard/gamepad bindings, profiles, poll(), pollMenu()
│  │  ├─ storage.ts            meta/run/settings persistence (defaultMeta, saves, v2 sanitize)
│  │  ├─ audio.ts              procedural Web Audio SFX + chiptune loops
│  │  ├─ types.ts              shared settings/profile/meta types (incl. Endless records)
│  │  ├─ settings.ts           settings store
│  │  └─ rng.ts                seeded RNG + hashing
│  └─ game/
│     ├─ data.ts               styles, 27 tags, 11 unlocks (depth gates), ascension, curses, tempers
│     ├─ map.ts                seeded 9-room/4-district map + story & Endless encounter generators
│     ├─ endless.ts            Endless helpers: affix rotation, depth choices, cash-out math
│     ├─ tags.ts               reward rolling / weights
│     ├─ run.ts                run state (story + Endless): rewards, shop, refuge, shrine, forge,
│     │                        starter draft, cash-out, descend, records, save/continue (v2)
│     ├─ combat.ts             deterministic 60 Hz sim: LF2 commands, defense classes, second basics,
│     │                        Wardens, Ascendant Curator, curses/tempers, Ember Ward / Cinder Pact /
│     │                        Grave Tithe, Endless depth scaling + affixes, side-lane entries, solid
│     │                        bodies, guard/parry/poise, crescent blast, tiered deaths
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
│     ├─ pixelTags.ts          24×24 Ink Tag seals (27 unique reliquary pictograms)
│     ├─ backgrounds.ts        8 dark-fantasy pixel arenas (4 districts × drained/lit)
│     └─ GameScene.ts          Phaser scene: actor views, guard stance, variants, accessibility,
│                              side-lane warnings, class telegraphs, blast markers, guard ring,
│                              poise shards/shell, crescent blast, Warden/Ascendant plates + auras,
│                              Ember motes, Cinder Pact pigment, ember nova / cinder burst / tithe FX,
│                              tiered death FX, exit gate, pickups, lineup/showcase
├─ tests/
│  ├─ unit/                    vitest: combat, dark, data-run, endless, endless-soak, input, lf2,
│  │                           pixel-art, rework, sim-soak, tags (161)
│  └─ e2e/                     playwright: smoke, controls, combat, roguelike, dark, endless (28)
├─ tools/                      rig-sheet, pixel-qa, visual-qa, visual-qa-boss, visual-qa-endless,
│                              bot-run, dev-shot, fps, validate-assets, check-preview
├─ docs/                       art-bible, combat-design, test-plan, screenshots/
├─ .logs/                      per-pass build logs
├─ PLAN.md · AGENTS.md · README.md · CREDITS.md
```

---

## Testing & QA

| Suite | Count | Notes |
|---|---|---|
| `npm.cmd test` | **161 / 161** in 11 files | adds `endless.test.ts` (23: affix rotation, depth choices, cash-out math, Ember Ward / Cinder Pact / Grave Tithe, depth scaling, Ascension/affix sim effects, Descend, Hideout gates, saves) and `endless-soak.test.ts` (bot descends to a mean Depth ~16 across 6 seeds, all reaching the Depth 10 Ascendant Curator) |
| `npx.cmd playwright test` | **28 / 28** in 6 specs | adds `endless.spec.ts` (5: title gating + draft + cash-out, Hideout depth gates + toggle, forced Warden/Ascendant floors + Ember/Cinder HUD, Endless save/Continue + death half bank, Descend from story victory) |
| `node tools/bot-run.mjs` | victory | QA-WIN-1 street asc 0 full 9-room story run; zero console errors |
| `node tools/pixel-qa.mjs` | self-checking captures | story map/run, guard ring, parry, Next flow, events, Warden, Boss, Bestiary/accessibility |
| `node tools/rig-sheet.mjs` | 48 files | every anim state, Rin guard stance, champions sheet |
| `node tools/visual-qa.mjs` / `visual-qa-boss.mjs` / `visual-qa-endless.mjs` | run captures | story screens + Endless title/style/draft/Next/cash-out/results/Warden/Ascendant/Ember HUD/Hideout gates/Descend |
| `npm.cmd run validate` | 0 problems | manifest v1.5.0, 12 entries, no external asset refs |

Full detail and the manual checklist are in [docs/test-plan.md](docs/test-plan.md).

---

## Debug / QA hooks (`?test=1`)

- State: `getState()` (screen, paused, routeOpen, run, settings, `bestiary*`, `shrineOffer`, `forgeOffers`, `endless` { depth, maxDepth, cleared, cashOutPreview, deathCashOut, affixes, cinderPact, draft, cashOutArmed }, sim snapshot incl. `depth`, `affixes`, `ascendantEncounter`, `ember`, `emberCap`, `cinderPact`, `cinderPactUsed`, enemy `warden`/`ascendant`), `currentChoices()`, `getSavedRun()`, `currentShrineOffer()`, `currentForgeOffers()`.
- Run control: `startRun({seed, style, ascension, skipIntro})`, `startEndlessRun({seed, style, ascension, depth?})` (jump to a depth without a draft for QA), `unlockAll()`, `setMarks`, `setEndlessBest(depth, cashOut?)`, `setSeenIntro`, `setHp`, `setChroma`, `giveTag`, `resetAll`.
- Flow: `autoPlayCombat(ms)`, `autoWinCombat()`, `autoPickReward()`, `nextNode(nodeId)`, `cashOutRun()`, `descendRun()`, `toggleCinderPact()`, `chooseShrine(accept)`, `buyTemper(id)`, `leaveForge()`, `openBestiary(entryId?)`, `closeBestiary()`, `selectBestiaryEntry(id)`, `rigLineup({state, only, backdrop, scale, facing, variants})`, `showItemSheet()`, `showTagSheet()`.
- Combat staging: `calmEnemies(ms)`, `enemyStrike(amount, {stagger, launch, dir})`, `spawnEnemy(kind)`, `strikeEnemy(damage, poiseDamage, source)`, `spawnPickup(kind, x, y)`, `clearRoom()`, `advanceTime(ms, frame?)`.

---

## Docs & credits

- [PLAN.md](PLAN.md) — current plan, delivered passes and backlog.
- [docs/combat-design.md](docs/combat-design.md) — exact rules, numbers and the current-pass matrices (story + Endless).
- [docs/art-bible.md](docs/art-bible.md) — pixel standards, character identities and animation contract.
- [docs/test-plan.md](docs/test-plan.md) — test coverage, QA report and manual checklist.
- [.logs/2026-12-24-endless-depths.md](.logs/2026-12-24-endless-depths.md) — build log for Slice B.
- Earlier logs: `.logs/2026-12-24-dark-fantasy-rework.md`, `.logs/2026-12-24-entry-defense-rework.md`, `.logs/2026-12-24-lf2-exit-and-mechanics.md`.
- [CREDITS.md](CREDITS.md) — Phaser 4.3.0 (MIT); Silkscreen, Sora, Manrope (SIL OFL 1.1 via Fontsource); all other art, audio and UI original and code-generated. LF2 is cited as design inspiration only — no LF2 assets or names are used.
- Asset metadata lives in [public/assets/manifest.json](public/assets/manifest.json) and is checked by `npm.cmd run validate`.
