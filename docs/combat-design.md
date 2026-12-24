# NEON INK ? Combat & Systems Design (LF2-simple, dark-fantasy rework + Endless Depths passes)

> **Current passes:** **Slice B ? Endless Depths** (first section below: depth structure, affix rotation, scaling, Cash Out, Ember Ward / Cinder Pact / Grave Tithe) and **Slice A ? dark-fantasy rework** (second section: RED Perfect-Parry, second basics, Wardens, Shrine/Forge, 9 rooms / 4 districts, save v2, curses/tempers, accessibility). Where either conflicts with older paragraphs, the newer section wins. Source of truth remains `src/game/combat.ts` / `run.ts` / `endless.ts`.

Source of truth: `src/game/combat.ts`, `src/game/data.ts`, `src/game/pixelItems.ts`, `src/game/pixelTags.ts`, `src/game/run.ts`, `src/game/bot.ts`, `src/core/types.ts`, `src/core/input.ts`, `src/game/GameScene.ts`, `src/app.ts`. Update this file when tuning changes. All numbers below are from the current code; constants live at the top of `src/game/combat.ts` unless noted.

## Endless Depths pass (Slice B) — current rules

This pass adds **Endless Depths**.

### Entry & run lifecycle

- **Unlock:** Endless is available once `meta.wins > 0` (first Curator kill in the story run). The Title screen shows an **Endless Depths** button only when unlocked (`endlessUnlocked(meta)`).
- **Fresh start:** Title → Endless → style select (same 3 styles + seed + Ascension 0–5) → `startEndlessRun(seed, style, ascension, meta)`: Depth 1; **Ascension applies and stacks** with depth scaling; a **starter draft** of 3 Ink Tags (pick 1; `run.reward.nodeId === 'endless-draft'`); **Cinder Pact** boon active when `boon_cinder_pact` is unlocked and `meta.cinderPact` is on; Fresh Can / Extra Reroll perks apply as in story runs.
- **Descend:** after any story Curator win the Results screen offers **Descend** (`descendIntoEndless(run, meta)`): keeps HP/MP/Chroma/tags/curses/tempers/rerolls and converts the run into Endless Depth 1 (path, stats, result, marks and reward reset; no second draft; Cinder Pact re-evaluated from meta). Story marks were already banked by the victory finalize.
- **Depth advance:** each cleared room at Depth `d` records the room, pushes `endless.depth` to `d + 1`, regenerates `endless.choices` for the new depth and rolls a tag reward (elite odds for Elite / Warden / Ascendant boss floors). Boss floors do **not** end an Endless run. `run.nextStep` stays 0 in Endless; `run.endless = { depth, choices, maxDepth }`.
- **Cash Out:** offered on every Endless Next screen once at least one depth is cleared (never during the opening draft). Confirming sets `run.flags.cashedOut` and finalizes the run as a cash-out. `cashOutBonus(depthCleared, asc) = round((2 × depth + 25 × floor(depth / 10)) × (100 + 5 × asc) / 100)`; `depthCleared = run.path.length`. Death banks `floor(cashOutBonus(depthCleared, asc) / 2)`.
- **Marks:** `calculateMarks` = `2 × roomsCleared + 4 × elitesCleared` (+15 story-win bonus only for story victories). Endless cash-out adds the full bonus; Endless death adds half. Endless `finalizeRun` never increments `meta.wins` or `bestTimeMs`; it increments `meta.runs`, updates `meta.bestCombo`, `meta.bestEndlessDepth = max(meta.bestEndlessDepth, run.endless.maxDepth)` and `meta.bestEndlessCashOut = max(meta.bestEndlessCashOut, marksAwarded)`.

### Depth structure (`src/game/endless.ts`, `src/game/map.ts`)

- **Forced floors:** Warden at depths 5, 15, 25, … (`depth % 10 === 5`, single `warden` node); **Ascendant Curator** at depths 10, 20, 30, … (`depth % 10 === 0`, single `boss` node labelled `Ascendant Curator`, encounter `ascendant: true` → `curator_ascendant` art + `ASCENDANT CURATOR` nameplate).
- **Regular floors:** 2–3 distinct room choices from Skirmish (34), Elite (22), Shrine (11), Forge (11), Supply (11), Refuge (11), always including at least one combat room. Deterministic per `(seed, depth)`.
- **District/backdrop:** `depthDistrict(d)` cycles 1–4 (`((d - 1) % 4) + 1`); Warden floors use Rooftop Marquee (3), Ascendant floors The Reliquary (4).
- **Affix rotation:** band = `floor((depth - 1) / 5)`. Order: `blood_moon → frenzy → iron_hide → swift → grasp → sunder`. Band 0 = `[affix0 I]`; band 1 = `[affix0 I, affix1 I]`; band 2+ = `[previous affix II, current affix I]` (max 2 active; rank II from depth 11; rank I again when an affix cycles back).
  - **Blood Moon** (I/II): enemy special cooldowns ×0.85 / ×0.75.
  - **Frenzy** (I/II): enemy recovery between attacks ×0.8 / ×0.65 (regular recovery + boss attack cooldown).
  - **Iron Hide** (I/II): strong enemies and Wardens gain +40% / +80% poise (max poise ×1.4 / ×1.8).
  - **Swift** (I/II): enemy movement speed ×1.12 / ×1.24 (regular AI, Warden AI, boss AI).
  - **Grasp** (I/II): Evade Roll cooldown ×1.25 / ×1.5 (stacks with curses/tags; Double Step still zeroes it).
  - **Sunder** (I/II): RED specials surface as **PURPLE** 50% / 100% of the time at cast (effective class is stored on the attack and drives telegraph/badge/hitPlayer — roll fails, parry/block work).
- **Depth scaling:** linear per depth beyond 1: **HP ×(1 + 0.07 × (depth − 1))**, **enemy damage ×(1 + 0.04 × (depth − 1))**; story district multipliers are not applied in Endless (the district only picks the backdrop). Ascension multipliers stack on top. Regular-enemy **token limit** rises with depth: `2 + min(2, floor(depth / 10))` (2 → 3 at Depth 10 → 4 at Depth 20); boss adds remain capped at 1.
- **Endless encounters** (`generateEndlessEncounter`): waves grow with depth. Wave 1 = `min(7, 2 + floor(depth / 5) [+1 elite room])` enemies, wave 2 = `min(10, 3 + floor(depth / 3) [+1 elite room])`; heavy budget (Gilded / Neon Rusher bodyguards) = `min(12, depth ≥ 5 ? floor((depth + [2 if elite room]) / 3) : [1 if elite room else 0])`, split ~45% into wave 1 and the rest into wave 2 (+1 heavy in elite rooms); heavies are 42% Gilded / 58% Neon Rusher (55% Gilded at depth ≥ 14); each wave holds at most 2 Spitters. Ascension ≥ 2 adds one extra goon to wave 2, ≥ 4 adds a Dull. Wardens bring a retainer from Depth 15+ and a second from Depth 25+.

### Ember Ward, Cinder Pact, Grave Tithe, Cinder Hoard (`src/game/combat.ts`, `src/game/run.ts`)

- **Ember Ward** (tag, rare, stack ×2, 2 Embers shown as orbiting motes + HUD pips): each **blocked hit** (a normal/PURPLE hit resolved through the block branch with Rin surviving) stores **+1 Ember** up to the cap = `3 + (stacks − 1) + (Cinder Hoard ? 1 : 0)` (stack 1 → 3, stack 2 → 4, +1 with Cinder Hoard). Events: `emberGain { embers }`. The **next Crit Sweep spent Embers** releases an ink nova: radius `150 + 22 × (embers − 1)`, damage `14 × embers`, poise `16 × embers` to every hittable enemy in radius (source `'ember'`, counts as a crit kill for Grave Tithe); all Embers are consumed (`ember = 0`), event `emberNova { radius, amount, embers }`. No Embers → plain Crit Sweep.
- **Cinder Pact** (boon, Hideout unlock `boon_cinder_pact`, 30 marks, requires Depth 5, meta toggle `cinderPact`): at run start `run.cinderPact` snapshots unlock ∧ toggle; `CombatSim` rooms start with **+1 Ember** when Ember Ward is held; the **first blocked hit each room** triggers an ember burst (`cinderBurst { radius: 132, amount: 18 }`, 18 fire damage + 14 poise to enemies in radius, once per room) and also stores that hit's Ember; visual ember pigment on Rin's gauntlet in `GameScene`. `cinderPactUsed` resets every room (new sim).
- **Grave Tithe** (tag, rare, stack ×2): Finisher and Crit kills (including Ember-nova kills released by a Crit Sweep) heal `2 HP × stacks`, clamped to `maxHp`; event `titheHeal { amount }`.
- **Cinder Hoard** (Forge temper, base price 30): +1 Ember cap. Only stocked by `makeForgeOffers` once the run holds Ember Ward.
- **Hideout unlocks:** `boon_cinder_pact` (Depth 5, 30 marks), `tag_ember_ward` (Depth 5, 40 marks), `tag_grave_tithe` (Depth 10, 50 marks). `unlockWithMarks` rejects a purchase while `meta.bestEndlessDepth < minDepth`. Once unlocked, Ember Ward and Grave Tithe enter the reward pool of **both** modes (and shop/shrine/refuge rolls).

### Persistence, debug & UI

- **Schema v2 extended (no version bump):** `RunState` gains `endless?`, `cinderPact?`, `flags.cashedOut?`; `MetaState` gains `bestEndlessDepth`, `bestEndlessCashOut`, `cinderPact`. `sanitizeRun` validates Endless saves (depth 1–9999, maxDepth ≥ 1, 1–3 valid choice nodes, `nextStep === 0`, no pending reward/shop/result); story saves are validated as before; v1 saves are still discarded. `canSaveRun` in Endless saves whenever no reward/shop is pending and the run has not ended (after draft/tag picks, support/event leaves, descend). Continue on an Endless save opens the Next hub.
- **Snapshot additions:** `depth`, `affixes`, `ascendantEncounter`, `ember`, `emberCap`, `cinderPact`, `cinderPactUsed`; enemy `attackClass` reports the effective class (Sunder). New events `emberGain`, `emberNova`, `cinderBurst`, `titheHeal`; new damage source `'ember'` (ember-orange hit sparks). `GameScene` renders Ember motes, the Cinder Pact gauntlet pigment/ready sigil, the cinder burst and ember nova rings, and `+N` tithe heal floaters; all respect `reducedFx`.
- **UI:** Title Endless button (unlocked only), Endless style select, Next hub with depth header, affix pills, forced room buttons, Cash Out (two-step arm → confirm) with preview, opening-draft heading, results (cash-out / death) with bonus breakdown + depth history + records, story victory results Descend button, Hideout records + depth-locked unlock buttons + Cinder Pact toggle, HUD depth/affix/ember/pact chips.

## Dark-fantasy pass (Slice A) — current rules

This pass re-themes the game to dark-fantasy gothic pixel art and changes several rules below; where this section conflicts with older paragraphs, this section wins.

- **Defense matrix (RED change):** `normal` = block (20% chip + stagger), roll, parry; `PURPLE` = block, parry, jump (roll i-frames fail); **`RED` = Perfect Parry now negates it and opens Crit Sweep; roll i-frames, jump and outspace still work; holding block still fails and shatters the guard (`guardShattered`, `needDefendRelease`, `guardLockMs >= 280`)**; `YELLOW` = jump only (block/roll/parry fail). Guard Badge still absorbs one otherwise-connecting hit of any class. `hitPlayer` order: jump evasion (special classes, `z > 26`) → true invuln → roll i-frames (normal + RED) → guard (fresh parry for normal/PURPLE/**RED**; block chip for normal/PURPLE only; bypass for stale RED/YELLOW) → Guard Badge → damage.
- **Enemy movesets — 2 basics + 1 special (Curator 3 basics + specials):** every basic is `normal` class so block/roll/parry work; each has its own windup, reach, pose and telegraph shape:
  - Dull: `dull_swing` (Mallet Swing) + **`dull_ram` (Shoulder Ram, 340/90/380, offset 30, 66×58, dmgMul 0.85, quick close barge)** + `can_crusher` (RED).
  - Rusher: `rusher_dash` + **`rusher_rip` (Rising Rip, 350/90/380, offset 38, 76×60, dmgMul 0.85, fast close cleaver riposte)** + `slide_sweep` (YELLOW).
  - Spitter: `spitter_throw` + **`spitter_whip` (Hose Whip, 470/110/480, offset 60, 118×60, dmgMul 0.85, mid-range lash, used when Rin hugs within 120 px)** + `sticky_geyser` (PURPLE).
  - Gilded: `gilded_slam` + **`gilded_stomp` (Quake Stomp, 560/120/680, offset 0, 232×124 radial, dmgMul 0.9)** + `fault_line` (RED).
  - Neon Rusher: `neon_dash` + **`neon_crescent` (Crescent Cast, 420/70/420, spawns a normal-class `crescent` blast radius 56 at `e.x + facing*150` after 420 ms; hits airborne, blocked/rolled normally)** + `neon_cross` (PURPLE).
  - Curator: `boss_sweep`, `boss_charge`, **`boss_backhand` (Backhand Roller, 540/150/660, offset 0, 236×104 radial, launch, armor)** + `verdict` (RED), `gallery_sweep` (YELLOW), `color_rain` (PURPLE). Boss patterns: phase 1 `verdict, boss_sweep, boss_backhand, boss_charge, boss_sweep`; phase 2 `color_rain, gallery_sweep, verdict, boss_backhand, boss_charge, boss_sweep, gallery_sweep`.
- **Warden champions** (`nodeType: 'warden'`, `CombatInit.warden: 'iron'|'sparks'`): **Warden of Iron** (Gilded base, HP ×1.7, damage ×1.12, poise 100, pattern `gilded_slam → gilded_stomp → fault_line → warden_toll`; **Iron Toll** = `warden_toll` 700/130/820, offset 0, 250×124 radial, YELLOW jump-only) and **Warden of Sparks** (Neon Rusher base, HP ×1.65, damage ×1.12, poise 65, pattern `neon_dash → neon_crescent → neon_cross → spark_flurry`; **Spark Flurry** = `spark_flurry` 420/200/520, speed 720, offset 34, 116×74, launch, RED / parryable). Wardens use a dedicated pattern AI (`updateWardenAI`), enter from a side lane with a 900 ms warning, are `elite` (elite drops/rewards) and render the `warden_iron` / `warden_sparks` sprite variants.
- **9-room story run / 4 districts (`src/game/map.ts`):** `REGULAR_STEP_COUNT = 8`, `BOSS_STEP = 8`, `RUN_COMPLETE_STEP = 9`; districts 1–3 keep their names (reskinned gothic) and district 4 is **The Reliquary**. Layout: step 0 Skirmish; step 1 [Skirmish | Support]; step 2 [Skirmish | Elite]; step 3 [Skirmish | first event]; step 4 **Warden**; step 5 [Skirmish | Elite]; step 6 [other event | other Support]; step 7 [Skirmish | Elite]; step 8 **The Curator**. Both Support types (Supply + Refuge) and both event types (Shrine + Forge) are offered exactly once per run; Warden at step 4 is chosen from node seed (`iron`/`sparks`). Encounters scale by district (D4 denser waves; elites in D4 add extra backup; Ascension ≥ 2/4 adds more backup).
- **Shrine** (`nodeType: 'shrine'`, screen `'shrine'`): `makeShrineOffer(run,node)` deterministically pairs one unheld curse (from Frail, Blood Price, Leaden Arms, Empty Vessel, Hunted) with a rare-or-epic tag from the available pool. `resolveShrine(run,node,accept)` applies the curse and tag on accept (or just advances/clears/heals on decline). Frail immediately reduces `run.maxHp` by 15% (rounded) and clamps HP; Blood Price (+20% damage taken), Leaden Arms (+20% roll cooldown), Empty Vessel (−20% MP gain) and Hunted (+15% HP for Wardens and elites) are read by `CombatSim` from `loadout.curses`. Curses never stack/duplicate; when all are held the shrine is silent.
- **Forge** (`nodeType: 'forge'`, screen `'forge'`): sells up to 3 unowned run-permanent gauntlet tempers from `TEMPERS` for Chroma (base price × district/ascension price scale): **Whet Ink** (+12% gauntlet/melee damage — jab/cross/finisher/dive/streak/rising/crit; not burst/wave/slam), **Deep Breath** (+30 ms fresh-guard parry window), **Wide Arc** (+15% Crit Sweep radius). `makeForgeOffers`, `canBuyTemper`, `buyTemper`, `leaveForge`; tempers live in `run.tempers` and are read by `CombatSim` from `loadout.tempers`. (A fourth temper, Cinder Hoard, arrives with Ember Ward in Slice B.)
- **Warden rewards:** victory adds +10 bonus Chroma on top of the Warden room clear bonus (18) and opens Next with elite-odds tag cards (`RewardState.elite = true`).
- **Save schema v2:** `RunState.version = 2` adds `mode: 'story' | 'endless'`, `curses`, `tempers`; `sanitizeRun` rejects v1/unknown versions (old runs are discarded cleanly) and validates the 8-step map; `canSaveRun` accepts `nextStep <= 8`.
- **Accessibility (`Settings.highContrast`, `Settings.reducedFx`, defaults false):** Options → Accessibility toggles; passed to `GameScene.setAccessibility({ highContrast, reducedFx })` (bolder/brighter telegraphs, larger class badges, actor under-rim; fewer particles/flashes/shake). Persisted through the existing settings store.
- **Bestiary:** dedicated overlay (`screen === 'bestiary'`) from Title, Options and Pause showing all 9 enemy/Warden/Ascendant cards, move list with live classes from `COMBAT_MOVES`, and how-to-answer lines.
- **Art:** Rin is the male "Inkbound Exile" — lean charcoal-robed exorcist with one oversized neon-ink gauntlet (lead fist), muted palette, ~88 px tall; enemies are muted dark-fantasy redesigns with class-coloured accents; guard stance uses `guardRaise` → `guard` loop → `guardHit` recoil frames; new enemy anims `ram`, `rip`, `whip`, `stomp`, `crescent`, `backhand`, `wardenToll`, `sparkFlurry`; variants `warden_iron`, `warden_sparks`, `curator_ascendant`; 4 dark-fantasy districts × drained/lit backdrops; dark-fantasy reliquary tag/item seals and UI reskin.

## Control grammar (LF2-inspired, original moves)

Three action buttons + directions. No dedicated Dash or Special button. Default keyboard: **Arrow keys** move, **J** Attack, **K** Jump, **L** Defend, **Esc** Pause (all remappable). Default controller: **X** Attack, **A** Jump, **B** Defend, **Start** Pause; movement = left stick + D-pad.

| Input | Action |
|---|---|
| Directions | Walk (240 px/s × Flow 1.1); depth ×0.72 |
| Hold direction 0.35 s, or double-tap within 0.30 s | **Run** (Street/Ink 360 px/s, Flow 422 px/s); release/reverse stops; dust events |
| Attack (J) | Ground 3-hit combo **Jab → Cross → Finisher**; near a usable landed item (idle/move/run): **Pick Up** instead |
| Attack while running | **Streak** lunge attack (or Pick Up near a usable item) |
| Jump (K) | Jump (`vz = 540`, gravity 1500); **mobility / air-attack positioning only** — normal enemy attacks still hit airborne Rin; only special classes whiff while `z > JUMP_EVADE_Z` (26). Mid-air Attack = **Dive Kick** |
| Jump again in mid-air | **Double Jump** (one free air jump, flip animation, `vz = 510`, Flow 570; resets on landing/roll; also allowed while cleared) |
| Hold Defend (L) | **Guard**: blocks **normal + PURPLE** hits (20% chip, no launch, no flinch; blocked hits fill the Guard Stagger meter). **RED Guard-Breaker (once the parry window has passed) and YELLOW Low attacks bypass guard entirely** (guard knocked away, reset, `needDefendRelease`); a fresh Perfect Parry negates RED. Dropping Defend exits guard immediately |
| Tap Defend just before a hit | **Perfect Parry** (180 ms window armed only by a fresh Defend press): negates a **normal, PURPLE or RED** hit with no chip/stagger, recoils the attacker, opens **Crit Sweep** for 600 ms. YELLOW cannot be parried (RED parries only inside the fresh window; holding block still fails) |
| Attack within 600 ms after a Perfect Parry | **Crit Sweep** — 0 MP radial crit (works even while holding Defend; takes priority over supers, bomb throw and pickup) |
| Defend + Jump | **Evade Roll** (0 MP): i-frames 250 ms (+40 ms/Ghost Step, +30 Flow), roll in held direction (neutral = backstep), 340 ms, cooldown 420 ms × Flow 0.75 × Slick Steps (0 with Double Step). Roll i-frames evade **normal + RED** only; **PURPLE (Roll-Breaker) and YELLOW ignore them** |
| Defend + Attack (no arrow held) | **Ink Burst** — 35 MP · radial AoE |
| Defend + Left/Right + Attack | **Chroma Wave** — 25 MP · turns toward that side, fires piercing crescent |
| Defend + Up + Attack | **Rising Ink** — 30 MP (Flow 24) · leaping uppercut launcher |
| Defend + Down + Attack | **Paint Slam** — 30 MP · ground AoE |
| Defend + Attack while airborne | **Paint Slam** dive (same 30 MP cost) |
| Attack while holding Chroma Bomb | **Chroma Bomb Throw** replaces the next Attack (unless a parry crit window is open) |

**Input rules**
- Input buffers: Attack 200 ms, Jump 140 ms, fresh Defend 200 ms. `buffered.defendMs` only bridges a same-beat Defend + Attack/Jump; Guard drops the moment Defend is released.
- **Supers read only the currently held direction at execution (`commandDir`).** Priority: Up (`moveY < -0.5`) > Down (`moveY > 0.5`) > Left/Right (`|moveX| > 0.5`) > neutral. There is **no stored `defendDirX/Y`** and no "last Defend direction": neutral (or a half-released analog stick, e.g. 0.4) is always **Ink Burst**, never a repeat of a previous Wave/Rising/Slam. Holding Defend after a directional super and releasing the arrow makes the next Attack a neutral Burst.
- Insufficient MP: no attack starts, emits `noMp` (HUD MP bar flashes, error SFX, small callout); if Defend is held, the player enters guard.
- After a Perfect Parry, Attack takes priority over super, bomb throw and pickup, and works while Defend is held. One crit per parry: starting Crit Sweep consumes `parryCritMs`; the next buffered attack follows normal rules. If the 600 ms window expires, Attack uses normal super rules (or a pickup/jab).
- Debug/QA hooks expose `calmEnemies(ms)` and `clearRoom()`; normal play never calls them.

## Simulation model

- Fixed step `STEP_MS = 1000/60` ms. `CombatSim.advance(dt, input, maxSteps=12)` accumulates render delta; edges apply only on the first step. `stepFixed` is used directly by tests, the bot and `debugAdvanceTime`.
- Arena: x ∈ [62, 1218] (`ARENA_MIN_X`, `ARENA_MAX_X`), floor depth y ∈ [500, 640]; 1280×720 presentation with a 640×360 logical pixel grid ×2. Entities have foot position `(x, y)` and jump height `z`; depth sort uses feet y.
- Phases: `fighting` → `victory` (room cleared, exit gate open, waiting for Rin to leave) or `defeat` (`DEFEAT_DELAY_MS = 1900` finish timer; player death animation 1600 ms). See "Stage-clear & exit flow".
- Step order while `fighting`: buffer edges → hitstop check (freezes sim, buffers still decay) → `tickGlobalTimers` → player → enemies → player projectiles → blasts → zones → statuses → pickups → pushboxes → clamp → wave flow.
- Hit detection: AABB in x/depth around attacks. **Normal-class enemy attacks hit airborne Rin (no `z` check)**; special classes (PURPLE/RED/YELLOW) whiff while `p.z > JUMP_EVADE_Z` (26) — applied in both `updateEnemyAttack` (with `evade` event) and `updateBlasts`, and again in `hitPlayer`. Player melee skips targets if `z > 36`. Crit Sweep skips targets with `z > 90`. Blast tests stay elliptical in x/depth (no `z` gate for normal globs; special blasts honor the jump rule). Enemy hitbars/projectile tests use radius overlap.
- Hitstop: global freeze while `hitstopMs > 0`; input edges still buffer; no MP regen, stagger decay or poise regen during hitstop (they live in `tickGlobalTimers`, which is skipped).
- Combo window: 1.6 s; resets when the player is hit. `hitEnemy` adds combo when the hit comes from a player source, is not flagged `noCombo`, and is not `stain`/`zone`/`puddle`: direct melee hits (Jab/Cross/Finisher/Dive Kick/Streak), Burst, Rising Ink, Paint Slam, Chroma Bomb, Crit Sweep and Aftershock shockwaves count; Chroma Wave / Echo Jab / Ricochet Ink / Chromatic Echo projectiles, Splat Dash puddles, Stain ticks, Lingering Color zones and Paint Blood thorns do not add combo.
- Pushboxes: **Rin never pushes enemies by walking/running** — `movePlayer`/`playerBlockedAt` stop her at body contact (grounded, z ≤ 18), and `resolvePushboxes` only separates enemy-vs-enemy, nudging the *enemy* out of any residual overlap with Rin (×0.65, boss ×0.12). Attacks/knockback still move bodies; enemies steer around each other; `spawn`/dead bodies never collide. Player skipped during Roll/Dive Kick or z > 18. Base HP and pushbox numbers are unchanged from the LF2 slice.
- Enemy entry: every enemy is staged off-screen on a side lane (`x = -34` or `1314`), shows a side warning for `warnMs`, runs in to its target, then activates with a per-kind opening cooldown (600–700 ms). No continuous respawns. See the current-pass section.

## MP / mana economy

- Cap **100** (`MP_CAP`). A run starts at **50 MP** (+25 with Hideout *Fresh Can*). Each combat sim adds room-start bonuses: Ink style +25, Overflow +20 per stack; clamped to 100. MP carries between rooms as `summary.ink` → `run.ink` (rounded to an integer on exit); HUD shows `MP n / 100`.
- **Passive regeneration:** `MP_REGEN_BASE = 2` MP/s, applied fractionally (not rounded per tick) in `tickGlobalTimers` only while `phase === 'fighting'`, the player is alive, and not in hitstop (pause never steps the sim), cleared, or defeat. It stops at 100.
  - `mpRegenRate() = MP_REGEN_BASE × inkGainMul() × (1 + 0.4 × steady_drip)`
  - `inkGainMul() = (1 + 0.25 if Ink style) × (1 + 0.2 × quick_dry) × (1 + 0.15 × overflow)`
  - Example: Street, no tags = 2.0 MP/s; Ink + Quick Dry ×2 + Overflow ×2 + Steady Drip ×2 = 2 × (1.25 × 1.4 × 1.3) × 1.8 = 8.19 MP/s. Base rate alone refills 50 → 100 in 25 s of live combat.
- **Discrete gains (not affected by Steady Drip):**
  - Clean direct melee hits — Jab, Cross, Finisher, Streak, Dive Kick — grant `3 × inkGainMul()` MP (attacks flagged `noInk` do not; Crit Sweep is not a "direct" hit and grants no +3 MP).
  - Phantom Mark consumption grants `10 × inkGainMul()` MP.
  - Room clear grants **+20 MP** flat (also on boss kill).
  - Ink Soda grants +35 MP (capped at 100).
  - Chroma Wave, other supers, bombs, projectiles and thorns do not grant hit MP.
- Super costs are paid at command start: Burst 35, Wave 25, Rising 30 (Flow 24), Slam 30, Roll 0, Crit Sweep 0.

## Player moves & frame data

| Move | Startup / Active / Recovery (ms) | Base damage | Poise dmg | Notes |
|---|---|---|---|---|
| Jab | 80 / 90 / 170 | 6 × (1+0.3×One-Two) × out | 4 | advance 10; chains to Cross; hitstop 55, stun 260, KB 120; +3 MP on hit |
| Cross | 100 / 100 / 190 | 8 × (1+0.3×One-Two) × out | 5 | advance 14; chains to Finisher; 70 / 300 / 160; +3 MP |
| Finisher | 160 / 140 / 330 | 14 × (Street 1.15) × (1+0.25×Heavy Line) × out | 12 | advance 20; launches; 110 / 430 / 340; +3 MP |
| Dive Kick | 30 / up to landing / 120 | 10 × (1+0.5×Skyline) × out | 10 | air Attack; soft-aims; launches; 90 / 350 / 180; +3 MP |
| Streak | 80 / 170 / 300 | 10 × out | 8 | running Attack; advance 26; 80 / 380 / 270; +3 MP |
| **Crit Sweep** | **110 / 130 / 300** | **24 × out** | **38** | 0 MP; only within 600 ms after a Perfect Parry; radius `CRIT_RADIUS = 160` (`dist = hypot(dx, dy×1.12) <= 160 + e.radius×0.45`, skips `z > 90`); launch hitstun 520, KB 360, `launchVz = 480`, hitstop 140; 120 ms invuln at start; counts for combo, **no direct +3 MP**; takes priority over super/bomb throw/pickup; one per parry |
| Ink Burst | 130 / 160 / 280 | 20 × (Ink 1.15) × out | 24 | 35 MP; invuln 340 ms from start; radius 150 × (Ink 1.12) × (1+0.2×Big Burst); launches; 110 hitstop |
| Chroma Wave | 130 / 90 / 300 | 12 × (Ink 1.15) × out | 8 (wave) | 25 MP; projectile at facing×34, speed 720, radius 34, life 950 ms, pierces each enemy once, skips invulnerable/down targets; 55 hitstop on wave hit |
| Rising Ink | 100 / 150 / 330 | 16 × out | 16 | 30 MP (Flow 24); invuln 200 ms; leaps (`vz = 430`); front/above rectangular hit; launch `vz = 640`; 90 hitstop |
| Paint Slam | 150 / 90 / 380 | 18 × (Ink 1.15) × out | 24 | 30 MP; ground AoE radius `128 × (1+0.2×Big Burst)` (`dist = hypot(dx, dy×1.15) <= radius + e.radius×0.5`); launch; 110 hitstop. Air version dives (`vz <= -760`) and detonates on landing |
| Chroma Bomb throw | 110 / 60 / 240 | 20 × out | 20 (bomb) | 20 dmg + knockdown at blast centre, radius 70, lands at facing×200 after 440 ms; 90 hitstop if it connects |
| Echo Jab wave / Ricochet wave / Chromatic bolts | projectile | 50% Jab / 60% Finisher / 6 × (Ink 1.1) × out | 8 (wave) / 4 (bolt) | Tag spawns; see Ink Tags |
| Aftershock shock / puddle / zone / stain | — | 10 × out / 8 per stack / 5 / 2 per stack per 0.5 s | 8 / 4 / 2 / 0 | Tag spawns; see Ink Tags |

- `out = outMul() = 1.3` while below 35% HP with Last Stroke.
- Dive Kick hitbox scales ×(1 + 0.3 × Skyline); damage ×(1+0.5×Skyline).
- Crit Sweep uses `getCritDamage() = 24 × outMul()` (Last Stroke applies; no Street/Ink/One-Two/Heavy Line multiplier). It starts facing toward `moveX` if `|moveX| > 0.3`, otherwise auto-faces the nearest live enemy. Starting it clears `lastSpecial`, sets `parryCritMs = 0`, and emits `critStart` then `crit` when the hitbox fires.

## Player damage taken (`hitPlayer`) - exact order (current pass)

1. **Reject:** `phase !== 'fighting'`, player dead, or player in `down`/`getup` -> false. Knockdown immunity covers down + getup + 150 ms wake grace.
2. **Jump evasion:** if `attackClass !== 'normal' && p.z > JUMP_EVADE_Z (26)` -> false (special classes whiff over clearly airborne Rin; normal attacks never check z). Live melee/blast code emits `evade` (`text: 'JUMP'`) when its own check is passed.
3. **True invulnerability:** `invulnMs > 0` -> false.
4. **Roll i-frames:** if `state === 'roll' && rollIFramesMs > 0 && (class === 'normal' || class === 'red')` -> false + `evade` (`text: 'ROLL'`). PURPLE and YELLOW ignore roll i-frames.
5. **Guard** (if `state === 'guard'`):
   - **Normal / PURPLE:** fresh guard -> `resolveParry()`; otherwise block (20% chip, stagger, `guardHit`, lethal chip/Second Wind, `breakGuard` at 100).
   - **RED / YELLOW:** guard bypassed -> guard reset to idle, `needDefendRelease = true`, `guardLockMs >= 280`, stagger/quiet/parry cleared, faces attacker, emits `guardShattered`; continue to step 6 (not a block).
6. **Guard Badge:** if `shield > 0` -> fully absorbs any class (unguarded, or guard bypassed by RED/YELLOW), `shield = 0`, `invulnMs >= 500`, flash 80, hitstop >= 60, emits `shieldAbsorb` + `shieldBreak`. Never consumed by blocked/parried/rolled hits.
7. **Normal hit:** Tough Hide scales damage (`max(0.5, 1 - 0.1 x stacks)`, min 1); HP loss, flash, combo reset; Paint Blood retaliates `6 x stacks`; Second Wind converts lethal damage once per run into 30% max HP + 1.5 s invuln; otherwise `playerHit` (with `attackClass`), hitstop, death check (`killPlayer` -> `dead`, 1600 ms death anim, `DEFEAT_DELAY_MS = 1900`), then hurt 360 ms (or launched `vz = 470`), 180 ms invulnerability, knockback. On ground impact enters `down` with knockdown immunity.

## Perfect Parry → Crit Sweep

- **Fresh-guard window:** `PARRY_WINDOW_MS = 180`. `stepFixed` records `defendEdge = input.defend && !prevDefend` (true only on the fixed step where Defend transitions from up to down). `startGuard()` sets `guardFreshMs = defendEdge ? 180 : 0` only when transitioning into `guard` from a non-guard state. Consequences: standing in guard never re-arms it; holding Defend through a landing, getup, roll recovery or Guard Break recovery starts/keeps guard with `guardFreshMs = 0` (it is a normal block, not a parry); re-entering guard from guard never re-arms it. Only releasing Defend and pressing it again on a later fresh step arms the window. `guardFreshMs` ticks down in `tickGlobalTimers` (so hitstop pauses it).
- **Parry resolution (`resolveParry`):**
  - `guardFreshMs = 0`; `parryCritMs = PARRY_CRIT_WINDOW_MS = 600`; `parryCount += 1`.
  - `player.invulnMs >= 250`; global hitstop = `min(70, max(50, opts.hitstop ?? 55))` (50–70 ms).
  - Emits `parry` (`x, y, amount = round(rawDamage), dir`).
  - **Attacker recoil:** attack cancelled (`attacker.attack = null`), state `hurt` for **450 ms regular / 250 ms elite / 200 ms boss**, armour off, knockback `vx = -dirIn × 140 / 90 / 40`, token dropped, AI cooldown `>= 320 ms`, boss attack cooldown `>= 420 ms`.
  - **Strong-enemy poise:** loses 6 poise (minimum 1) only if `poiseMax > 0 && poiseFortifyMs <= 0 && poise > 1`; poise regen delay is reset. Parry never breaks poise by itself, and fortified/broken enemies are unaffected.
  - Works against any `hitPlayer` source with an attacker or without (glob/rain blasts pass `attacker = null`; they are still parried and negated, just no recoil).
- **Crit Sweep:** see moves table. Trigger conditions in `updatePlayer` for `idle`, `move`, `run`, and `guard`: `!cleared && parryCritMs > 0 && buffered.attackMs > 0` → `startCritSweep()` **before** supers, bomb throws and pickups. Holding Defend does not block it. `startCritSweep` zeroes `parryCritMs`, sets state `attack` with `crit_sweep`, grants 120 ms invulnerability, and emits `critStart`.
- **Once only:** starting the sweep consumes the window. Any second buffered Attack is resolved by normal rules (Defend held → super; otherwise pickup/jab/throw). When `parryCritMs` reaches 0 unused, the next Defend + Attack is a normal super.
- **Held Defend does not arm a parry:** a player who holds Defend while landing from a jump, getting up, or leaving `guardBroken` gets guard as soon as able, but `defendEdge` is false on those steps, so an incoming hit is a normal blocked hit (chip + stagger). Only a release → fresh press opens `guardFreshMs` again (regression test: "holding Defend through a landing or recovery starts guard without arming Perfect Parry").
- **Presentation:** parry = yellow/paper/cyan sparks, two rings, `PARRY!` floater, small yellow flash, shake, `parry` SFX + rumble; crit = `CRIT SWEEP` floater at start, three gold/paper/pink rings, 14 sparks, yellow flash, 150 ms shake, `crit` SFX on hit; `crit_sweep` uses the 5-frame `crit` animation; pulsing gold bracket under Rin and HUD hint `CRIT SWEEP READY!` while `parryCritMs > 0`.

## Guard stagger & Guard Break

| Constant | Value | Meaning |
|---|---|---|
| `GUARD_STAGGER_MAX` | 100 | Meter full → Guard Break |
| `GUARD_BREAK_MS` | 1200 | Vulnerable stun duration |
| `GUARD_REGUARD_LOCK_MS` | 300 | No guard/roll lockout after recovery |
| `GUARD_STAGGER_DECAY_DELAY_MS` | 1200 | Quiet time after a blocked hit before decay |
| `GUARD_STAGGER_DECAY_PER_S` | 15 | Decay rate once quiet time has elapsed |

- **Blocked hits add stagger** after chip resolves. Explicit values (`ENEMY_ATTACK_STAGGER` in `combat.ts`):

| Source | Stagger |
|---|---|
| `dull_swing` | 22 |
| `can_crusher` | 45 |
| `rusher_dash` | 24 |
| `slide_sweep` | 26 |
| `gilded_slam` | 34 |
| `fault_line` | 48 |
| `neon_dash` | 28 |
| `boss_sweep` | 32 |
| `boss_charge` | 38 |
| `verdict` | 50 |
| Spitter glob / geyser or cross / boss Color Rain / Gallery wave blasts | 14 / 24 / 10 / 26 |
| Unlisted regular/enemy melee in `updateEnemyAttack` | `max(12, round(enemyDamage × 1.4 + (launch ? 6 : 0)))` |
| `hitPlayer` default when `opts.stagger` omitted | `max(10, round(rawDamage × 1.1 + (launch ? 6 : 0)))` |

Note: stagger only applies to blocked **normal / PURPLE** hits. RED and YELLOW bypass the guard branch entirely (guard knocked away, stagger reset) and therefore never add stagger.

- **Decay:** in `tickGlobalTimers` while `phase === 'fighting'` and `guardStagger > 0`: if `guardStaggerQuietMs > 0` decrement it (reset to 1200 on every blocked hit); otherwise decay `15 × dt/1000` per second. Decay continues whether guarding or not; **releasing guard does not reset stagger**.
- **At 100:** chip/`guardHit` resolve first; if Rin survived, `breakGuard(dirIn)`:
  - Player state `guardBroken`, `stateMs = 1200`, `attack = null`, `vx/vy/z/vz = 0` (no movement or actions, no i-frames), `guardFreshMs = 0`, `parryCritMs = 0`, `guardStagger = 0`, quiet timer 0, buffered attack/jump cleared, emits `guardBreak`.
  - Incoming hits during the break are **normal hits** (full damage after Tough Hide, launch/hurt, Guard Badge can absorb one, Second Wind can trigger).
  - Perfect Parry adds no stagger; Guard Badge does not absorb stagger while guarding.
- **Recovery:** when the 1200 ms expires → state `idle`, `guardLockMs >= 300`, `needDefendRelease = input.defend`, `invulnMs >= 80`, emits `guardRecover`. `needDefendRelease` is cleared only when Defend is released. `guardLocked()` = `guardLockMs > 0 || needDefendRelease`; while locked, neither guard nor Evade Roll can start, so holding Defend through the break never auto-guards — Defend must be released and pressed fresh. Attacks and movement are available during the lock.
- **HUD / diegetic indicator (current pass):** there is **no DOM stagger bar** (`#hud-stagger-bar` removed). GameScene draws a segmented **guard ring** around Rin while guarding or `guardBroken` or with residual stagger: remaining integrity = `1 − guardStagger/100`, segments crack/disappear as blocked hits land, the ring flashes red at ≥70, and shatters on `guardBreak` / `guardShattered`. When not guarding but stagger remains, a small cracked shield icon persists near Rin while stagger decays. Hint priority still shows `GUARD BROKEN - RECOVER`.

## Strong-enemy poise

Only three strong enemies have poise; regular Dull/Rusher/Spitter keep `poiseMax = 0` and flinch/launch normally on every clean hit.

| Enemy | `max` | `breakMs` | `fortifyMs` | `regenDelayMs` | `regenPerS` |
|---|---|---|---|---|---|
| Gilded Dull | 70 | 900 | 2000 | 1500 | 25 |
| Neon Rusher | 50 | 700 | 1500 | 1500 | 20 |
| The Curator | 140 | 1100 | 3500 | 2000 | 30 |

**Poise damage by source (`POISE_DAMAGE`):**

| Source | Poise dmg | Source | Poise dmg |
|---|---|---|---|
| Jab | 4 | Burst | 24 |
| Cross | 5 | Wave (Chroma Wave, Echo/Ricochet) | 8 |
| Finisher | 12 | Bolt (Chromatic Echo) | 4 |
| Dive Kick | 10 | Rising Ink | 16 |
| Streak | 8 | Paint Slam | 24 |
| Chroma Bomb | 20 | Crit Sweep | 38 |
| Shock (Aftershock) | 8 | Puddle (Splat Dash) | 4 |
| Zone (Lingering Color) | 2 | Stain / Paint Blood thorns | 0 |

**Rules (implemented in `hitEnemy`, after HP damage, kill check and boss phase-2 check):**
- Every hit sets `poiseRegenDelayMs = regenDelayMs`.
- **Fortified** (`poiseFortifyMs > 0`): poise cannot drop. The hit still deals HP damage, flash, Stain, Phantom Mark, combo and hitstop, then returns with `poiseHit` — no flinch, launch, knockback, attack cancellation or token drop.
- **Poise > 0:** subtract poise damage. If still > 0 → `poiseHit`, return (same armoured reaction). Poise is fractional (regen adds fractions; snapshot rounds to 0.1).
- **Poise reaches 0 (`poiseBreak`):** emits `poiseBreak`; the break **overrides attack armour**: the hit applies its normal flinch/launch, cancels the attack (`attack = null`), drops the token, turns armour off, raises AI cooldown to ≥420 ms. Hitstun uses **`breakMs`** for a hurt flinch; a launching hit enters `launched` with its normal launch velocity and then uses the normal knockdown sequence (`down` 430 ms + `getup` 240 ms + 150 ms wake grace).
- **Already broken** (`poise <= 0` and not fortified): further hits deal HP damage/status only, emit `poiseHit` with amount 0, and **never extend or refresh** the stagger or knockback.
- **Recovery & fortify:** `restorePoiseAfterBreak()` runs when a broken enemy finishes `hurt` (`stateMs <= 0` with `poise <= 0`), when `getup` ends, and as an idle/move safety net. It refills `poise = max`, sets `poiseFortifyMs = fortifyMs`, resets `poiseRegenDelayMs`, and emits `poiseRestore`. (A `hurt` that ends with poise > 0 — e.g. parry recoil — only resets the regen delay.)
- **Regeneration:** in `tickGlobalTimers`, if not dead and `poiseMax > 0`: decrement `poiseFortifyMs` if positive; else if `0 < poise < max`, decrement `poiseRegenDelayMs` first and, once zero, add `regenPerS × dt/1000` up to max. No regen while broken at 0, during hitstop, in victory or defeat.
- **Boss phase transition:** when Curator HP first drops to ≤50%, `triggerBossPhase` runs and the hit returns (no poise processing on that hit). The boss enters `phase` for 900 ms, gains `invulnMs >= 950`, resets its attack pattern/cooldown (320 ms), summons two 85%-HP Dulls once, refills poise to 140 and **fortifies it for 3500 ms** (regen delay 2000 ms). See Enemies.
- **Animation:** strong enemies in `hurt` with `poise <= 0` play the dedicated `broken` 2-frame kneel; all other hurt frames use `hurt`. Launched enemies use `launched`/`down`/`getup` as usual.
- **Diegetic indicators (current pass):** there are **no poise bars** (`#hud-boss-poise` removed, no Canvas poise strips). Strong enemies show **crack shards** around their body: segments deplete/crack cyan → yellow/red as poise falls; while `poiseFortifyMs > 0` a solid pulsing **golden shell** outlines the body; at poise 0 the shards shatter and `BREAK!` floats. HP strips remain simple health bars. Regular enemies show no poise indicator.

## Stage-clear & exit flow (LF2 stage end)

- **Trigger:** non-boss rooms call `onVictory(bonus)` in `updateWaveFlow` when the last wave has no living enemies (bonus Chroma 8 Skirmish / 14 Elite). Boss rooms handle victory in `killEnemy(curator)`: remaining adds collapse (each drops/emits KO), then `onVictory(25)` + `bossDown`.
- **`onVictory` state:** `phase = 'victory'`; +20 MP; `finishTimerMs = 0`; `hitstopMs = 0`; `exitOpen = true`; `exitOpenMs = 0`; `exitReached = false`; enemy-source blasts removed (player blasts stay but cannot damage in victory); `guardFreshMs`, `parryCritMs`, `guardStagger`, quiet timer, `guardLockMs`, `needDefendRelease`, buffered attack all cleared; player in `guard`/`guardBroken` → `idle`; **leftover pickups are left untouched on the floor**; emits `roomClear` then `exitOpen`. There is **no auto-finish timer** on victory.
- **Cleared simulation (`updateCleared`):** `timeMs`, `exitOpenMs` (capped at `EXIT_OPEN_DELAY_MS`), global timers (cooldowns/buffs but **no MP regen** because phase is not `fighting`), then the player with `cleared = true`, player projectiles, blasts, zones, pickups, clamp, and the exit check.
  - **Allowed:** walk, run (hold/double-tap), jump, double jump, Evade Roll (Defend + Jump), Guard (hold Defend, including the fresh-guard parry window if anything could hit), manual pickups (Attack in idle/move/run without Defend; or hold Defend + Attack while guarding).
  - **Disabled:** jab/cross/finisher, Streak, Dive Kick, item throw, all supers (including air Paint Slam), Crit Sweep. Attack in the air is ignored; Defend + Attack with no pickup while guarding is consumed without spending MP.
- **Gate timing & exit trigger:** `EXIT_OPEN_DELAY_MS = 450` (gate becomes "live" 450 ms after clear); `EXIT_TRIGGER_X = ARENA_MAX_X - 8 = 1210`. In `updateCleared`, when `exitOpenMs >= 450 && p.x >= 1210 && p.z <= 20 && !exitReached` → `exitReached = true`, emits `stageExit`. `readyToFinish` is true only for `phase === 'victory' && exitReached` (or `phase === 'defeat' && finishTimerMs <= 0`).
- **What the player sees:** Canvas gate at the right edge (`GameScene.drawExitGate`, x = 1228, y = 404, 44×282) with a `LOCKED` label and slate shutter while fighting; on clear the label becomes pulsing gold/white `EXIT >>`, the gate frame turns cyan while `exitOpenMs < 450` then pulsing yellow, the doorway lights with rising scan bars and three forward chevrons, and a threshold lane is drawn at `EXIT_TRIGGER_X - 8`. HUD/overlay: banner `STAGE CLEAR` + `RUN RIGHT TO THE EXIT >>` (boss: `CURATOR DOWN` + `RUN RIGHT TO THE EXIT >>`), hint `RUN TO EXIT` (`EXIT >>`) plus pickup prompt if one is in reach, lit backdrop fades in. `stageExit` triggers a paper flash.
- **Leaving (current pass):** `App.afterCombatAdvance` calls `finishCombat()` as soon as `readyToFinish`. On victory `finishCombat()` plays the 0.44 s `#stage-wipe` animation, then applies the outcome (HP, rounded MP) and opens the **compact Next screen** (`screen === 'next'`) for normal rooms — Ink Tag cards on the left + next-room buttons on the right (locked until a tag is picked) — or **results** for the boss. Supply/Refuge leave directly to the Next screen for the following step with **no reward cards**. **Leftover pickups are forfeited** when leaving; `heldItem` (Chroma Bomb) is per combat sim and also does not carry to the next room. MP carries over via `summary.ink`.
- **Defeat path:** `killPlayer()` sets `phase = 'defeat'` and `finishTimerMs = DEFEAT_DELAY_MS (1900)` so the 1600 ms player death animation can play; `readyToFinish` becomes true after 1.9 s and `finishCombat()` goes straight to results (no wipe, no reward). Enemy bodies freeze in place during the defeat phase.

## Knockdown invulnerability (enemies and player)

- Begins the instant a launched fighter hits the ground (`updateLaunchPhysics`): `invulnMs = downMs + getupMs + 150 ms`.
  - Enemy: `down` 430 ms → `getup` 240 ms → wake grace 150 ms.
  - Player: `down` 500 ms → `getup` 250 ms → wake grace 150 ms.
- During this whole window the target is skipped by `hitEnemy`, `hitPlayer`, melee hitboxes, Chroma Wave projectiles (not consumed), blasts, zones, Stain ticks and Shockwave/Echo secondary hits: no damage, hitstop, status, sparks or knockback.
- On entering `getup` the remaining invulnerability is re-asserted at `getup + 150 ms`; on standing it is clamped to at least 150 ms.
- Visual cue: down/getup sprites alternate ink-outlined frames with pale-blue-rimmed (`#9CE6FF`) outline variants every ~95–100 ms; a small pale pip sits above an enemy while wake grace remains.
- Once the 150 ms grace expires, hits connect normally (unit tests prove this for direct hits and piercing waves).
- Defeat timer: 1.9 s after death before the results screen (`DEFEAT_DELAY_MS`, tiered death animation 1.6 s + fade).
- **Player death animation (tiered, current pass):** 1600 ms (`PLAYER_DEATH_MS`) using the 6-frame `death` sequence (snap → tumble → bounce → settle → dissolve) with slow-mo/darken, `deathDir` = fatal hit direction.

## Evade Roll & tags mapped from old Dash

- Roll replaces Dash entirely. `slick_steps` = roll cooldown −20%/stack (floor ×0.4); `ghost_step` = roll i-frames +40 ms/stack (+ Flow 30 ms); `splat_dash` = roll leaves the 450 ms ink puddle (8 dmg/stack, radius 85 + 15/stack (−1), i.e. 85 or 100); `phantom_mark` = rolling through an enemy marks it for 3 s, next hit ×1.5 and +10 MP × inkGainMul; `double_step` = roll cooldown removed. **Current pass:** roll i-frames live in `rollIFramesMs` (not `invulnMs`) and only evade **normal + RED** attacks; **PURPLE (Roll-Breaker) and YELLOW ignore them** (see Defense class matrix). Roll still uses the 250 ms base (+40/Ghost Step, +30 Flow) and is never a blanket immunity.
- Flow also gets cheaper Rising Ink (24), higher double jump (570 vs 510), faster run (×1.6 vs ×1.5), longer roll i-frames (+30), roll cooldown ×0.75, max HP −10.
- Street: Finisher ×1.15.
- Ink: +25 room-start MP, ×1.25 MP gain (stacks multiplicatively with Quick Dry/Overflow and applies to regen too), Burst/Slam/Wave ×1.15 damage, Burst radius ×1.12; full melee damage.
- `double_step` grants no extra dashes; there are none.

## Utility items & drops (manual pickups)

Defined in `src/game/pixelItems.ts`; world entities live in `CombatSim.pickups`. Icons/readability rules are in `docs/art-bible.md`.

| Item | Effect when picked up | Blocked when | Hint text |
|---|---|---|---|
| **Ink Soda** | +35 MP (capped at 100) | MP ≥ 99.5 → `MP FULL` | `PICK UP - INK SODA` / `MP FULL - INK SODA` |
| **Paint Carton** | +30 HP (capped at max HP) | HP ≥ maxHP − 0.5 → `HP FULL` | `PICK UP - PAINT CARTON` / `HP FULL - PAINT CARTON` |
| **Guard Badge** | `shield = 1`: a true one-hit shield that fully absorbs the next **unguarded** hit of **any** class (normal/PURPLE/RED/YELLOW) + 500 ms invulnerability (`shieldAbsorb`); never consumed by a blocked or parried hit; HUD badge pip lights up | `shield > 0` → `BADGE READY` | `PICK UP - GUARD BADGE` / `BADGE READY - GUARD BADGE` |
| **Chroma Bomb** | Stored in the single item slot (`sim.heldItem = 'chroma_bomb'`) | already held → `SLOT FULL` | `PICK UP - CHROMA BOMB` / `SLOT FULL - CHROMA BOMB` |

- **No pickup on touch, no room-clear vacuum.** `updatePickups` only advances pop physics: spawned with `z = 16, vz = 190`, gravity 1200 px/s² until `z = 0` (`landed = true`). Items never apply effects on contact.
- **`pickupPrompt()`** returns the nearest **landed** item within its reach for a living, grounded player (`z <= 20`): `dist = hypot(px − item.x, (py − item.y) × 1.3) <= ITEM_DEFS[kind].pickupRadius` (46 px; 48 px for Chroma Bomb). Result: `{ id, kind, usable, reason }` or `null`.
- **Picking up:** in `idle`/`move`/`run`, an Attack press with a usable prompt calls `tryPickup()` **before** attacking — but only if not holding Defend (and no fresh Defend buffer); in combat, **Defend + Attack is always a command, never a pickup**. While cleared, Defend may be held (in `guard` state, cleared + Attack calls `tryPickup()`). In `guard` during combat, Attack runs the super logic. A jump does not pick up.
  - `tryPickup()` fails (returns false) when there is no prompt or `usable === false`; Attack then falls back to its normal action (jab/Streak, bomb throw, or nothing while cleared). **Blocked items stay on the floor with their reason.**
  - `startPickup()`: `buffered.attackMs = 0`, state `pickup` for `PICKUP_MS = 180`, `attack = null`, movement stopped, `z = 0`, faces the item if `|dx| > 3`, removes the item immediately, emits `pickupStart` then applies the effect and emits `pickup` (`amount`, item name).
- **World/HUD feedback:** `GameScene.drawGroundLayer` draws pulsing corner brackets around the item `pickupPrompt()` selects — yellow if usable, red if blocked (paper-white brackets on other landed items). HUD hints show the yellow/red prompt with live Attack key.
- **Drops (unchanged):** on enemy KO — boss 100% (Paint Carton), elite 70%, normal 32%; pity forces a drop after 3 normal kills (2 elite kills) without one. Drop kind weights: Ink Soda 28 (+18 if MP < 55), Paint Carton 24 (+22 if HP < 60% max), Chroma Bomb 28 (4 if already holding one), Guard Badge 18. Boss drop is the carton. Drops spawn at the enemy's position with pop physics; they stay on the floor through room clear and are forfeited if Rin leaves without taking them.
- **Run persistence:** `heldItem` and floor pickups are per combat sim; a carried bomb does not persist to the next room, and there is no run-level item inventory yet. MP, HP and tags persist through `CombatSummary`.

## Enemies (current pass: rebuilt bodies, side-lane entries, signature specials)

Stats scale by district (HP x1, x1.18, x1.36; damage x1, x1.12, x1.24) and Ascension (HP x1 + 0.12xL, damage x1 + 0.08xL). Base HP/damage/speed/pushbox numbers are unchanged. Every enemy has its own code-rasterised 80x80 chibi body plan and dedicated frames (see `docs/art-bible.md`).

**Defense classes** (`AttackClass`, `ATTACK_CLASS_LABEL`):
- `normal` ? NORMAL: block (20% chip), roll i-frames, parry; **hits airborne Rin**.
- `purple` ? ROLL-BREAKER: block, parry or jump; **roll i-frames fail**; hits airborne? no ? jump evades.
- `red` ? GUARD-BREAKER: roll i-frames, jump or outspace; **block and parry fail** (guard knocked away, reset, `needDefendRelease` + `guardLockMs >= 280`, emits `guardShattered`).
- `yellow` ? LOW / JUMP-ONLY: **jump only**; block, roll i-frames and parry all fail (guard bypassed like RED).
- Jump evasion: any special class whiffs while `p.z > JUMP_EVADE_Z (26)` (about 52 ms after take-off through ~668 ms of a 720 ms jump). Normal attacks always connect.
- Guard Badge: when an otherwise-unblocked/unrolled hit would connect (unguarded, or guard bypassed by RED/YELLOW) it absorbs the hit (any class), grants 500 ms i-frames, emits `shieldAbsorb`/`shieldBreak`. Never consumed by blocked or parried hits.

**Entry lanes:** every enemy spawns off-screen (`x = -34` or `1314`, state `spawn`) with an `EntryInfo`; a warning counts down for `warnMs` (no collision, untargetable, `hitEnemy` returns 0), then the enemy visibly runs in at `ENTRY_RUN_SPEED[kind]` to `(targetX, targetY)`, becomes active (`entryDone`) and takes its opening cooldown (`ENTRY_OPENING_COOLDOWN`: dull 620, rusher 520, spitter 640, gilded 640, neon_rusher 540, curator 520). No continuous respawns. See "Entry lanes" below.

| Enemy | HP / Dmg / Speed | Chroma | Poise (max/break/fortify/regenDelay/regenPerS) | Normals | Signature special (class, timings) | Behaviour / silhouette |
|---|---|---|---|---|---|---|
| **Dull** | 30 / 8 / 98 | 2 | none | `dull_swing` 440/110/520, offset 66, 94x62, hitstop 60, 360 stun, 230 KB, normal | `can_crusher` **RED** 720/140/820, offset 82, 150x92, launch, hitstop 110, 460 stun, 390 KB, `dmgMul 1.25`, stagger 45 | Squat lineman brute, tiny hooded head, huge shoulders/forearms, rectangular paint-can mallet. Opens with Can Crusher when ready and within 116 px; otherwise mallet swings at 68 px. |
| **Rusher** | 22 / 10 / 142 | 2 | none | `rusher_dash` 360/170/500, speed 640, offset 30, 70x60, hitstop 75, 380 stun, 270 KB, normal | `slide_sweep` **YELLOW** 430/260/520, speed 560, offset 42, 92x58, hitstop 85, 380 stun, 280 KB, `dmgMul 1.05`, stagger 26 | Lanky rubber-limbed speedster, crest, huge hands/cleats, forearm cleaver. Backs off to 76+, then dash-slashes or (when special ready) Slide Sweeps low through the lane ? jump only. |
| **Spitter** | 24 / 9 / 102 | 2 | none | `spitter_throw` 600/140/700 -> `glob` blast radius 70, delay startup+560, travel 560, normal, dmg x1, stagger 14 | `sticky_geyser` **PURPLE** 560/80/760 -> `geyser` blast radius 78 at Rin's cast-time position, delay startup+620, launch false, `dmgMul 1.12`, stagger 24 | Tiny hunched dwarfed by pale mask + teal tank + looping hose. Keeps 300-470 px, orbits; geyser when special ready, otherwise normal glob. |
| **Gilded** (elite) | 80 / 13 / 82 | 5 | 70 / 900 / 2000 / 1500 / 25 | `gilded_slam` 560/140/720, offset 72, 118x78, launch, hitstop 85, 420 stun, 330 KB, `dmgMul 1.1`, normal (armoured only through poise) | `fault_line` **RED** 800/160/900, offset 96, 192x96, launch, hitstop 115, 460 stun, 380 KB, `dmgMul 1.35`, stagger 48 | Top-heavy armoured wall, tiny gold helm, massive pauldrons/gauntlets, violet cape. Approach + slam; Fault Line when ready within 156 px. |
| **Neon Rusher** (elite) | 40 / 12 / 170 | 5 | 50 / 700 / 1500 / 1500 / 20 | `neon_dash` 290/170/470, speed 700, offset 32, 74x60, hitstop 85, 390 stun, 310 KB, `dmgMul 1.05`, normal | `neon_cross` **PURPLE** 480/80/720 -> `cross` blast radius 88 at Rin, delay startup+560, launch true, `dmgMul 1.2`, stagger 24 | Tall sleek showman duelist, coat-tails, long ribbon scarf, visor, long neon blade, huge mint X sweep. Opens Neon Cross from 110-440 px when ready; otherwise dash slash. |
| **The Curator** (boss) | 260 / 15 / 94 | 15 | 140 / 1100 / 3500 / 2000 / 30 | `boss_sweep` 520/200/680, offset 112, 172x98, hitstop 95, 380 stun, 310 KB, `dmgMul 0.95`, armor, normal. `boss_charge` 650/430/860, speed 860, offset 34, 100x88, launch, hitstop 100, 440 stun, 430 KB, `dmgMul 1.2`, armor, normal. | `verdict` **RED** 860/160/980, offset 110, 300x160, launch, hitstop 120, 460 stun, 400 KB, `dmgMul 1.12`, stagger 50, armor. Phase 2 adds `gallery_sweep` **YELLOW** 640/80/820 -> 5 `gallery` wave blasts (radius 66, 112 px steps along lane, 155 ms stagger, delay startup + k*155) and `color_rain` **PURPLE** 620/80/760 -> 3 `colorRain` blasts (radius 74, delay startup+700, `dmgMul 0.8`) around Rin [x, y], [x-150, y-26], [x+150, y+26]. | Colossal regal/monstrous boss: wide halo, hunched coat mass, tall ivory mask, giant roller staff. Phase 1 pattern `verdict, boss_sweep, boss_charge, boss_sweep`; phase 2 (at <= 50% HP, invulnerable roar, +2 Dull adds entering from side lanes) pattern `color_rain, gallery_sweep, verdict, boss_charge, boss_sweep, gallery_sweep`. Attack cooldown 560 ms (phase 1) / 380 ms (phase 2). Bigger death (1800 ms) and stays for the boss results transition. |

**Special cooldown:** casting a special sets `ai.specialCooldownMs = SPECIAL_COOLDOWN_MS[kind]` (dull 3000, rusher 2800, spitter 3200, gilded 3600, neon_rusher 3200; normal attacks do not). Initial values: 1500 ms (+500 for odd entry order); curator 0 (pattern-driven). Special selection (regular AI): Dull `can_crusher` when `adx <= 116 && ady <= 22`; Gilded `fault_line` when `adx <= 156 && ady <= 26`; Rusher `slide_sweep` once in dash position; Spitter `sticky_geyser` when token-held at 150-620 px; Neon Rusher `neon_cross` when `110 < adx < 440 && ady < 56`.

**Attack tokens:** at most 2 token holders; 1 while the boss lives; 430 ms token grant cooldown; being hit drops the token + 420 ms AI cooldown; a Perfect Parry drops it and adds >= 320 ms AI cooldown (boss attack cooldown >= 420 ms).

**Boss phase 2 at <= 50% HP:** 900 ms `phase` state, `invulnMs >= 950`, refills poise to 140 and fortifies it for 3500 ms, resets the pattern to the phase-2 list, attack cooldown 320 ms then 380 ms after each phase-2 attack, summons two 85%-HP Dulls once ? both enter from opposing side lanes with warnings (420 ms / 760 ms) and run in.

**Stagger armour note:** a non-broken strong enemy is effectively armoured for all hits while `poise > 0` or fortified; a poise break overrides armour for that hit. Bosses stay armoured during recovery.

**Tiered death sequence (current pass):** `ENEMY_DEATH_MS_REGULAR = 800` (Dull, Rusher, Spitter), `ENEMY_DEATH_MS_ELITE = 1100` (Gilded, Neon Rusher), `ENEMY_DEATH_MS_BOSS = 1800` (Curator), `PLAYER_DEATH_MS = 1600` (Rin). On a lethal hit the body becomes inert immediately (`dead = true`, state `dead`, `deathMs = 0`, `deathDir` = knock direction), `ko` event carries `deathMs`. `deathMs` advances in `tickGlobalTimers`; a dead non-boss body is removed at `deathDurationMs + 380` ms (ink dissolve hold), the Curator persists to the results transition. GameScene maps `deathMs / deathDurationMs` across the 6-frame `death` animation (lethal snap -> tumble -> bounce -> settle -> hold) with ink splash, palette-drain and fade; auto-flip by `deathDir`.

## Ink Tags (25) — current hook mapping

**25 tags = 21 base + 4 unlockable** (unlockables: Ricochet Ink, Double Step, Chromatic Echo, Tough Hide). Reward pool, weights and stack rules are unchanged; new in this pass: **Steady Drip** (Ink / Common / stack 2, base pool): *MP regeneration +40% per stack*, applied in `mpRegenRate()` only — it does **not** boost discrete gains (hit +3, Phantom Mark +10, room clear +20, soda +35).

| Tag | Archetype / Rarity / Stacks | Effect as implemented |
|---|---|---|
| Heavy Line | Fists / Common / 3 | Finisher damage +25%/stack |
| One-Two | Fists / Common / 2 | Jab & Cross damage +30%/stack |
| Echo Jab | Fists / Rare / unique | Jab fires a piercing wave for 50% of modified Jab |
| Aftershock | Fists / Epic / unique | Finisher releases a 130-radius shockwave for 10 × outMul, no launch; counts for combo |
| Stain | Fists / Rare / 2 | Hits apply Stain (max 5 + 2 per extra copy); 2 dmg × stacks every 0.5 s for 3 s; skipped during knockdown immunity |
| Ricochet Ink *(unlock)* | Fists / Rare / unique | Finisher fires a piercing wave for 60% of modified Finisher |
| Slick Steps | Flow / Common / 2 | Evade Roll cooldown −20%/stack |
| Ghost Step | Flow / Common / 2 | Evade Roll i-frames +40 ms/stack |
| Splat Dash | Flow / Rare / 2 | Evade Roll leaves puddle after 0.45 s: 8 × stacks dmg, radius 85 + 15 × (stacks − 1) |
| Skyline | Flow / Rare / 2 | Dive Kick damage +50% and hitbox +30%/stack |
| Phantom Mark | Flow / Epic / unique | Roll through enemy marks 3 s; next hit ×1.5 and grants +10 × inkGainMul MP |
| Double Step *(unlock)* | Flow / Rare / unique | Evade Roll cooldown removed |
| Overflow | Ink / Common / 2 | +20 room-start MP/stack; MP gain +15%/stack (applies to regen and discrete gains) |
| Big Burst | Ink / Common / 2 | Ink Burst radius +20%/stack; also Paint Slam radius +20%/stack |
| Quick Dry | Ink / Common / 2 | MP gain +20%/stack (applies to regen and discrete gains) |
| **Steady Drip** *(new)* | **Ink / Common / 2** | **MP regeneration +40%/stack (regen only)** |
| Vampiric Ink | Ink / Rare / 2 | Ink Burst heals 5 HP × stacks per enemy hit, capped 20 × stacks |
| Lingering Color | Ink / Epic / unique | Ink Burst leaves 3 s paint zone: 5 × outMul every 0.5 s |
| Chromatic Echo *(unlock)* | Ink / Rare / unique | Ink Burst fires 8 radial bolts (6 × Ink 1.1 × outMul) |
| Thick Skin | Grit / Common / 3 | On pickup +20 max HP and heal 20/stack |
| Fresh Coat | Grit / Common / 2 | Heal 5 × stacks after clearing any room |
| Paint Blood | Grit / Rare / 2 | Enemy that hits you takes 6 × stacks (unless blocked/absorbed) |
| Second Wind | Grit / Epic / unique | Once/run survive lethal hit at 30% max HP + 1.5 s invulnerability |
| Last Stroke | Grit / Rare / unique | Below 35% HP all outgoing damage ×1.3 (applies to Crit Sweep) |
| Tough Hide *(unlock)* | Grit / Rare / 2 | Damage taken −10%/stack (floor ×0.5 total; also floors guard chip multiplier at 0.5) |

- Every tag has a unique 24×24 pictogram seal in `src/game/pixelTags.ts` (see `docs/art-bible.md`).

## Entry lanes, defense classes, diegetic indicators, deaths & Next screen (current pass)

### Side-lane entries
- Every wave enemy is created with `EntryInfo` (`side: 'left'|'right'`, `laneY`, `targetX/targetY`, `warnMs`, `warnTotalMs`, `entering`, `done`, `speed`) and staged off-screen at `x = -34` (left) or `1314` (right) in state `spawn`. `laneY` equals `targetY`. `debugSnapshot().warnings` lists active edge warnings (`{ id, kind, side, laneY, remainingMs, totalMs }`).
- Warning schedule: `ENTRY_WARNING_MS = 800` + `ENTRY_STAGGER_MS = 420` × order; boss 900 ms. Entry orders alternate left/right, so up to 2 warnings can share a side; the visual stack shows up to 2 per side. While `warnMs > 0` the enemy is off-screen, stationary, untargetable (`hitEnemy` returns 0), non-colliding and harmless.
- When the warning reaches 0 the enemy sets `entering = true` and runs visibly from off-screen to its target at `ENTRY_RUN_SPEED` (dull 360, rusher 520, spitter 380, gilded 300, neon_rusher 500, curator 300 px/s), then sets `done`, state `idle`, starting its opening cooldown. While `state === 'spawn'` it stays untargetable/harmless and is excluded from push, clamp (until active), player attacks, projectiles, blasts targets and pickup prompts.
- GameScene draws the edge warnings: blinking chevron pointing into the arena, enemy head icon (baked 28×28 crop `headTextureKey(kind)` + ink silhouette variant), countdown pips from `warnMs/warnTotalMs`, red-gold frame for the Curator; warnings sit at the lane's screen-edge y and avoid the top HUD strip.
- Boss phase 2 adds (2 Dulls) enter the same way from left/right lanes with 420/760 ms warnings.
- HUD audio only for `entryStart` (soft hover tick) and `entryDone` (land thud); no banners.

### Defense class matrix (`hitPlayer` order)
1. Reject if not fighting, player dead, or player in `down`/`getup`.
2. **Jump evasion:** if `cls !== 'normal' && p.z > JUMP_EVADE_Z (26)` -> miss. Live melee attacks and blasts emit `evade` (`text: 'JUMP'`, `attackClass`) before calling `hitPlayer`. Normal attacks never check z.
3. **True invulnerability:** `p.invulnMs > 0` -> miss (Burst startup, wake grace, Second Wind, Guard Badge i-frames, post-hit 180 ms, parry 250 ms).
4. **Roll i-frames:** if `p.state === 'roll' && p.rollIFramesMs > 0 && (cls === 'normal' || cls === 'red')` -> miss + `evade` (`text: 'ROLL'`). **PURPLE and YELLOW ignore roll i-frames.**
5. **Guard branch** (`p.state === 'guard'`):
   - `parryable = cls === 'normal' || cls === 'purple'`. Fresh guard (`guardFreshMs > 0`) -> Perfect Parry (no chip/stagger, opens crit window, recoils attacker).
   - Otherwise blocked: 20% chip (Tough Hide floor 0.5, min 1), no launch, `guardHit` event, adds stagger; at 100 -> `breakGuard`.
   - **RED/YELLOW:** guard is bypassed. Player guard is reset to idle, `needDefendRelease = true`, `guardLockMs >= 280`, `guardStagger = 0`, emits `guardShattered`, then falls through to the unguarded path (Guard Badge / normal damage).
6. **Guard Badge:** if `p.shield > 0` at this point (unguarded hit, or RED/YELLOW that bypassed guard) -> absorb, `shield = 0`, `invulnMs >= 500`, hitstop >= 60, emits `shieldAbsorb` + `shieldBreak`, returns true. Blocked/parried hits never consume it.
7. **Damage:** Tough Hide multiplier, `playerHit` with `attackClass`, Paint Blood retaliation, Second Wind check, then hurt/launched (or `killPlayer` at hp <= 0).

Summary table:

| Incoming class | Hold block | Perfect Parry | Roll i-frames | Jump (>26) | Outspace | Guard Badge |
|---|---|---|---|---|---|---|
| normal | chip 20% + stagger | yes (opens crit) | yes | no (hits airborne) | yes | absorbs one |
| PURPLE (Roll-Breaker) | chip 20% + stagger | yes (opens crit) | no | yes | yes | absorbs one |
| RED (Guard-Breaker) | no (stale guard shattered, full hit) | yes (negates + opens crit) | yes | yes | yes | absorbs one |
| YELLOW (Low / Jump-Only) | no (guard shattered, full hit) | no | no | yes | yes | absorbs one |

### Diegetic indicators (no HUD stagger/poise bars)
- Player guard ring: drawn by GameScene around Rin while `state === 'guard'`, `guardBroken`, or `guardStagger > 0.5`: ring of 6 arc segments whose drawn integrity is `1 - guardStagger/100`; blocked hits crack/lose segments; at >= 70 stagger the remaining segments turn red and pulse; `guardBreak` / `guardShattered` shatter the ring outward with shard particles. While not guarding but stagger still decays, a small cracked shield icon remains beside Rin. HUD hint still shows `GUARD BROKEN - RECOVER`.
- Strong enemies (`poiseMax > 0`: Gilded 70, Neon Rusher 50, Curator 140): diegetic crack shards around the torso/feet show remaining poise (`poise/poiseMax`), cracks shift cyan -> yellow/red as poise falls; while `poiseFortifyMs > 0` a solid pulsing golden shell surrounds the body; at poise 0 shards shatter and the existing `BREAK!` floater/`poiseBreak` burst play. `hurt` at poise 0 plays the 2-frame `broken` kneel.
- Health bars stay simple strips; Guard Badge pip, combo, boss HP + phase, hints, banner remain.

### Tiered deaths
- Regular 800 ms (Dull/Rusher/Spitter), elite 1100 ms (Gilded/Neon Rusher), boss 1800 ms, player 1600 ms with slow-mo/darken and 1.9 s defeat delay.
- 5-beat 6-frame `death` anim: hit freeze/lethal snap -> unique tumble/launch (flipped by `deathDir`) -> bounce/dust -> per-body settle -> final hold (GameScene adds ink splash + palette-drain dissolve over the final portion). Bodies are inert from the lethal hit (state `dead`, `dead=true`, no collision/targeting/attacks).
- Enemy removal: `deathDurationMs + 380`; Curator persists until results. Boss `bossDown` / phase adds remain.

### Compact Next screen flow (`screen === 'next'`, replaces standalone reward -> map loop)
- After a non-boss room clear + exit gate + 0.44 s wipe, the app opens **Next** in one panel: left = up to 3 Ink Tag cards + Reroll; right = the next step's room buttons (2 choices, or the single Curator button at step 6). Picking an Ink Tag applies it, **stays on Next**, hides the cards (empty "Choose your next room" panel), unlocks the room buttons and saves the run. Reroll works only before picking. Rooms cannot be chosen while a tag reward is pending.
- Supply/Refuge open as before; leaving them (Leave Supply, refuge Rest/Meditate, Back) goes to **Next** for the following step with **no reward cards** (only the rooms panel). Starting a new run or Continue still opens the full route map (room 1); full map is unchanged for that and for debug starts.
- `View Route / Hide Route` toggles a read-only route map overlay inside the Next screen; no navigation, no duplicate choose actions, Esc closes it.
- Boss step: Next shows pending reward cards (if any) on the left and the single boss room on the right, locked until tagged; the boss win goes to the existing results screen (`Run Again / Hideout / Return to Title`), unchanged. Zero-choice rewards unlock rooms immediately.
- Save semantics: `canSaveRun` = no result, `nextStep <= 6`, no pending reward and no open shop. After a tag pick on Next (reward null) the run saves and Continue resumes on the full map at the next step.
- Debug hooks: `autoPickReward()` picks the first tag and stays on Next; `nextNode(nodeId)` enters a room from Next; `autoWinCombat()` routes regular wins to Next and boss wins to results; `autoPlayCombat()` returns `screen: 'next' | 'results'`.

### Bot adjustments (current pass)
- Reads only the debug snapshot, still emits ordinary frames.
- Defense-aware danger handling: jumpable specials (PURPLE/RED/YELLOW) are jumped when the hit is due 45-400 ms ahead (or double-jumped mid-air for back-to-back waves); airborne Rin ignores special threats. Normal attacks/blasts (globs) are spaced or blocked instead of jumped.
- Holding guard never flickers down while a blockable hit is still coming; jumpable threats release guard a frame early so the jump can start; RED uses roll i-frames as a fallback; panic neutral Ink Burst remains for last-moment saves; `run` counts as actionable for defence.
- Target selection ignores enemies still in `spawn`. No bot-side mutations.
- `tests/unit/sim-soak.test.ts` runs full seeded runs at sim level across seeds/styles/ascensions (QA-WIN-1, SOAK-A..I) and asserts victory plus every signature special being cast; `tests/unit/rework.test.ts` covers entry, solid bodies, the defense matrix, specials AI, aerial rules and tiered deaths.

## Run structure, rewards, economy & persistence

- `generateMap(seed)` unchanged: districts `[1,1,2,2,3,3]`; step 0 Skirmish; steps 1/3/5 `[Skirmish, support]` with Supply/Refuge both guaranteed; steps 2/4 `[Skirmish, Elite]`; boss `boss-curator` at step 6.
- Rewards: 3 tags, rarity weights normal 62/30/8, elite 32/43/25; 1 reroll token (+1 Hideout reroll). Post-room rewards live on the compact **Next** screen together with the next rooms (see current-pass section).
- Chroma: kills 2 normal / 5 elite / 15 boss; clear bonus 8 Skirmish / 14 Elite / 25 Boss; Ascension scales final Chroma by max(0.5, 1 − 0.05×asc).
- Supply: tag (28/48/72 × scale), Repair Kit (+30% max HP, 24 + 6×(d−1) × scale), utility (Reroll token 18×scale or Extra Layer +10 max HP & heal 10 for 34×scale). Scale = (1 + 0.1×asc) × (1 + 0.1×(district−1)).
- Refuge: Rest heals 30% max HP; Meditate grants a random tag; both trigger Fresh Coat.
- Ink Marks: 2×rooms + 4×elites + 15 win; wins unlock Ascension 0–5.
- Save: `canSaveRun` = run not finished, `nextStep <= 6`, `reward === null`, `shop === null`; runs start with 50 MP (75 with Fresh Can); `applyCombatOutcome` writes `run.ink = clamp(round(summary.ink), 0, 100)` so MP carries over; HP carries over; `heldItem` does not.
- With 25 tags the reward pool covers 21 base tags at run start and all 25 once the four Hideout tag unlocks are bought.

## AI bot (`src/game/bot.ts`)

- Reads only `CombatDebugSnapshot` and emits ordinary `InputFrameLike` values (`moveX/moveY/attack/jump/defend`).
- **Cleared room:** when `snap.phase === 'victory'`, the bot simply runs right toward the exit (x < 1240, nudging depth toward the floor centre), pausing for `guardBroken`/`pickup`/`down`/`getup`. It never picks up optional items.
- **Danger handling:** class-aware (see Bot adjustments above): jump special attacks/blasts inside the 45-400 ms window; space/block normal ones; guard held while blockable threats are pending; panic Ink Burst via `defend: true, attack: true` when urgent and MP >= 35.
- **Offence:** approaches a side position, pulses Attack for the 3-hit combo, fires neutral Ink Burst when any vulnerable enemy is within 150 px (radius) and MP >= 35. No dash/parry/pickup logic. `attack` is avoided while a danger candidate exists so the bot stays free to evade.
- Deterministic full-run E2E (`roguelike.spec.ts` bot test on QA-WIN-1) and `tools/bot-run.mjs` remain the standing soak checks; `tests/unit/sim-soak.test.ts` is the fast sim-level check.

## HUD, FX & audio hooks

- **HUD hints (`App.updateHudHints`, rebuilt only when the `data-key` changes):**
  - Cleared: `RUN TO EXIT` (`EXIT >>`, yellow, pulsing) + pickup prompt when in reach.
  - Fighting: base hints `Attack`, `Jump x2`, `Defend` + one priority tip: `GUARD BROKEN - RECOVER` > `CRIT SWEEP READY!` > pickup prompt (`PICK UP - <ITEM>` yellow, or `<REASON> - <ITEM>` red) > `THROW BOMB` (while holding a Chroma Bomb) > compact `Defend+A SUPERS · Defend+J ROLL · TAP Defend PARRY` (or the live bolted roll key).
  - Keys are live bindings (`actLabel`).
- **HUD bars:** HP, `MP n / 100` (fill turns cyan at >= 35 MP, flashes red on `noMp`), item slot (`ITEM SLOT` / `CHROMA BOMB`), Guard Badge pip, wave/room/Chroma, combo, boss bar + `PHASE 1/2`. **No Guard Stagger bar and no boss/non-boss poise bars** — those are diegetic in the stage (guard ring, poise crack shards, golden shell).
- **Banner (`showBanner`, 1.65 s):** `WAVE n` + room type for non-boss waves; `STAGE CLEAR` + `RUN RIGHT TO THE EXIT >>` on roomClear (boss: `CURATOR DOWN` + same sub); `PHASE 2` on boss phase.
- **Events → SFX (`App.handleSimEvents`):** `hit` with kind `crit` -> `crit`; `hit` finisher/heavy -> `hit_finisher`/`hit_heavy`/`hit_light`; `guardHit` -> `block`; `parry` -> `parry` + rumble; `critStart` -> `select`; `guardBreak` -> `guard_break` + rumble; `guardShattered` -> `guard_break` + rumble; `guardRecover` -> `ui_back`; `poiseBreak` -> `poise_break` + rumble; `poiseHit`/`poiseRestore` FX only; `entryStart` -> `ui_hover`; `entryDone` -> `land`; `evade` -> `ui_hover`; `gallerySweep` -> `boss_sweep`; `telegraph` warns on RED/PURPLE/YELLOW classes (`boss_windup` / `telegraph`); `exitOpen` -> `exit_open`; `stageExit` -> `select` + paper flash + stage wipe at finish; `roomClear` -> `room_clear` + `unlock`; `pickup` -> `pickup`; `pickupDrop` silent. All sounds are procedural Web Audio in `src/core/audio.ts`.
- **Tag sheets:** `showItemSheet()` (4 items) and `showTagSheet()` (25 seals at 3× colour/silhouette/grayscale, 2× card, 1× chip) are dev/QA-only overlays exposed with `?test=1`.

## Input & UI navigation (`src/core/input.ts`)

- Actions: `left, right, up, down, attack, jump, defend, pause`; gamepad actions `attack, jump, defend, pause`.
- `InputFrame = { moveX, moveY, attack, jump, defend }`; attack/jump are edges, defend is held.
- `poll()` returns `{ frame, pause }`; `pause` from Esc, Start(9), or mapped Pause. `pollSystemPause()` polls Start while paused.
- `pollMenu()` returns edge-triggered `{ dir, confirm, back }` from D-pad / left stick (>0.6) / A(0) / B(1) for DOM menus; Start is left exclusively to pause handling so it never double-fires.
- App arrow-key handler and `handleMenuInput()` share `moveFocus()` / `activateFocused()` / `handleEscape()` for keyboard + gamepad menu navigation, including overlay close with Escape/B, Next's route overlay, and skipping disabled (locked) room buttons.
- Rebinding/profiles/conflict resolution/validation are unchanged in behavior; stored old profiles are sanitized into the new 8-key keyboard / 4-button pad shape.

## Known gaps for the next slice

- Training dummy room with live input history is not built yet; the rewritten Move List, pause command sheet and HUD priority hints cover command discovery.
- Utility items are per-room manual pickups; no run-level item inventory or Supply item offers, and a held Chroma Bomb does not carry into the next room.
- Tag effects are not yet fully re-themed around all mechanics; only dash→roll/MP references were migrated in the LF2 slice and Steady Drip was added for regen.
- Audio is still the v1 synth palette plus incremental cues (parry/crit/guard_break/poise_break/exit_open and re-used entry/evade ticks); no dedicated retro sound pass yet.
- Real-hardware controller feel (parry timing on a physical pad, trigger rebinds), human difficulty tuning and the automated QA/screenshot regeneration pass are still manual/separate.
- Performance work is intentionally deferred until the design is locked.
