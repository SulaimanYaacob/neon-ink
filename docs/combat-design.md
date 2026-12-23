# NEON INK — Combat & Systems Design

Source of truth: `src/game/data.ts`, `src/game/run.ts`, `src/game/map.ts`, `src/game/combat.ts`, `src/game/bot.ts`. This document mirrors those values; update it when tuning changes.

## Simulation model

- Fixed step: `STEP_MS = 1000/60` ms. `CombatSim.advance(dt, input, maxSteps=12)` accumulates render delta and runs fixed steps; edge inputs apply only on the first step. `debugAdvanceTime` / the bot call `stepFixed` directly for accelerated, deterministic loops.
- Arena: x ∈ [62, 1218], floor depth y ∈ [500, 640]; 1280×720 presentation. Entities have a foot position `(x, y)` and jump height `z`. Depth sort uses feet y.
- Hit detection: temporary AABB in x / depth band, using attack reach/width/depth around the attacker, plus `z` limits:
  - Enemy attacks hit the player only if `p.z <= 34` (dive kick hitbox applies above `p.z > 4`; some AoEs use z ≤ 40/44 checks).
  - Player melee: target skipped if `target.z > 36`, skipped if spawning; x overlap uses `0.85 × radius`; depth tolerance `def.depth/2 + radius × 0.55`; `divekick` uses width/depth scale ×(1 + 0.3 × Skyline stacks).
  - Pushboxes: enemies and player separate softly (2 iterations); player is skipped while dashing/diving and while launch `z > 18`; bosses push the player much more than they are pushed. During a connected player attack the player is not pushed.
- Hitstop: global freeze while `hitstopMs > 0`; input edges are still buffered (attack 200 ms, dash 160 ms, jump 140 ms). Hitstop pauses all entity timers, projectiles, blasts, zones, and stains, while presentation FX/camera continue.
- Buffers: attack/jump/dash edges refresh 200/140/160 ms buffers; dash and jump are consumed from idle/move; attack chains from recovery. Combo chain window for Jab/Cross starts at `startup + active + 35 ms` while in recovery.
- Combo counter: increments on player hits from direct attacks, bursts, waves, bolts, shocks, puddles; resets after 1.6 s without a hit or when the player is hit. Tracked for HUD and max combo stats.
- Ink: cap 100. Direct melee hits grant `(10 + 15 if Finisher) × inkGainMul`; Finisher pools `+25`. Ink carries between rooms; room-start Ink comes from style/tag.

## Player actions & frame data

Ink style: melee damage ×0.9, Burst damage ×1.1, Burst radius ×1.15, room-start +25 Ink. Street: Finisher ×1.15. Flow: move speed ×1.1 (240→264 px/s), dash cooldown ×0.75, max HP −10.

| Move | Startup / Active / Recovery (ms) | Hitbox (offset, width, depth) | Base dmg | Hitstop / Hitstun / Knockback | Notes |
|---|---|---|---|---|---|
| Jab | 80 / 90 / 160 | 64, 86, 62 | 6 × One-Two × style × Last Stroke | 55 / 260 / 120 | Advances 10 px; chains to Cross |
| Cross | 100 / 100 / 180 | 68, 94, 66 | 8 × One-Two × style × Last Stroke | 70 / 300 / 160 | Advances 14 px; chains to Finisher |
| Finisher | 160 / 140 / 320 | 74, 120, 76 | 14 × (Street 1.15) × (1+0.25×Heavy Line) × style × Last Stroke | 110 / 430 / 340 | Advances 20 px; launches |
| Dive kick | 30 min / up to landing (≤700) / landing 150 | 24, 86×Skyline, 66×Skyline | 10 × (1+0.5×Skyline) × style × Last Stroke | 90 / 350 / 180 | Triggered by Attack in air; soft-aims nearby target; launches |
| Ink Burst | 140 / 160 / 300 | radius 150 × (Ink 1.15) × (1+0.2×Big Burst) | 20 × (Ink 1.1) × Last Stroke | 100 / 430 / 330 | Costs 100 Ink; invulnerable 360 ms from start; AoE all around; launches |

Player movement: 240 px/s × (Flow 1.1), depth movement ×0.72. Dash: 720 px/s for 180 ms in facing/input direction; i-frames 120 ms + 40 ms × Ghost Step; charges = 1 + Double Step; recharge 500 ms × (Flow 0.75) × max(0.4, 1 − 0.2 × Slick Steps); recharge runs one charge at a time. Jump: `vz=520`, gravity 1500 (≈693 ms airtime, apex ≈90 px). Dodge rule: normal enemy attacks require `z ≤ 34`; boss slam requires `z ≤ 40`; timed blasts require `z ≤ 40`.

Player damage taken:
1. If invulnerable or down/getup → miss.
2. Tough Hide: damage × max(0.5, 1 − 0.1 × stacks).
3. If HP would drop ≤0 and Second Wind is owned and unused → HP = 30% max HP, 1.5 s invulnerability, flag consumed for the run.
4. Hurt state 360 ms (or launched with `vz=470`), brief 180 ms invulnerability, knockback; on getup 650 ms invulnerability.
5. Paint Blood: if an enemy hit connects (not fully absorbed by shield), attacker takes 6 × stacks as a flinch-capable hit (armor still blocks flinch).
6. Combo counter resets; defeat triggers 1 s finish delay → results.

## Enemies

Stats are multiplied by district scaling (HP: D1 ×1, D2 ×1.18, D3 ×1.36; damage: ×1, ×1.12, ×1.24) and Ascension scaling (HP ×(1 + 0.12 × level); damage ×(1 + 0.08 × level)). `ENEMY_BASE`:

| Enemy | HP / Dmg / Speed | Radius / Scale | Chroma | Attack & timings | Behaviour |
|---|---|---|---|---|---|
| Dull | 30 / 8 / 98 | 24 / 1.0 | 2 | `dull_swing` 440/100/520, offset 64, 88×60, hitstop 60, stun 360, KB 230; recovery cooldown 620 ms | Melee token holder; approaches, swings; otherwise orbits |
| Rusher | 22 / 10 / 142 | 23 / 0.95 | 2 | `rusher_dash` 360/170/520, speed 640, box 68×60, hitstop 75, stun 380, KB 270; cooldown 520 ms | Aligns y, backs off if too close, dashes; orbits otherwise |
| Spitter | 24 / 9 / 102 | 23 / 0.98 | 2 | `spitter_throw` 600 windup, 700 recovery; creates glob blast at target: delay 1160 ms total from windup start, 560 ms travel, radius 70, damage 9; cooldown 850 ms | Keeps 300–470 px range, retreats when rushed |
| Gilded Dull (elite) | 80 / 13 / 82 | 28 / 1.14 | 5 | `gilded_slam` 620/130/760, offset 70, 112×78, hitstop 85, stun 420, KB 340, launch, **armor on startup+active**, dmg ×1; cooldown 800 ms | Slow, armored; vulnerable during recovery |
| Neon Rusher (elite) | 40 / 12 / 170 | 24 / 1.0 | 5 | `neon_dash` 270/180/460, speed 780, box 74×60, hitstop 85, stun 390, KB 310; cooldown 480 ms | Faster, shorter windup |
| The Curator (boss) | 260 base / 15 / 94 | 46 / 1.56 | 15 | See below | Two phases, armor always, immune during phase transition |

**Attack tokens:** normal enemies hold a token from approach through recovery. Limit is 2 simultaneous token holders, reduced to 1 while the boss is alive. Token grants have a 430 ms cooldown; getting hit drops the token and sets a 420 ms AI cooldown. This keeps crowd pressure fair.

**Elites in encounters:** D2 elite wave 2 = elite + 1 add (Dull/Dull/Rusher). D3 elite wave 2 = elite + 2 adds (Dull/Rusher/Spitter mix); Ascension ≥3 adds one extra Dull. Elite type is 55% Neon Rusher in D3, otherwise 35%; else Gilded Dull.

### The Curator

- Base 260 HP; D3 scaling ×1.36 and Ascension scaling apply (≈354 HP at A0, up to ~566 at A5). Armor always on; damage always lands but never flinches. Enters with 850 ms spawn animation.
- Pattern (phase 1, 560 ms cooldown between attacks): `boss_slam → boss_sweep → boss_charge → boss_sweep` (starting pattern index randomized 0).
  - **Slam** 760/140/1000: box offset 150, width 330, whole-lane depth; hit if `p.z ≤ 40` and |p.x − center| ≤ 165 + 0.5×radius; damage ×1.07 (≈16), launch, 110 hitstop, 460 stun, 390 KB. Full-lane floor telegraph.
  - **Sweep** 520/200/680: offset 112, 172×98; damage ×0.93 (≈14), 95 hitstop, 380 stun, 310 KB. Box telegraph.
  - **Charge** 650/430/900: moves at 860 px/s while active; offset 34, 100×88; damage ×1.2 (≈18), launch, 100 hitstop, 440 stun, 430 KB; stops at arena edge. Lane telegraph.
- **Phase 2 trigger** at ≤50% HP (once): 900 ms roar, 950 ms invulnerability, summons two Dulls at 85% HP; emits PHASE 2 banner/ring. Boss cooldown becomes 330 ms.
- Phase 2 pattern: `boss_rain → boss_slam → boss_charge → boss_sweep → boss_rain → boss_charge → boss_sweep`.
  - **Paint Rain** 650/160/800: schedules 3 timed blasts (radius 74, delay = 650 + 620 = 1270 ms, damage ×0.8 ≈ 12) at the player's position and ±150 px; markers/shrinking rings telegraph them.
- While the boss is alive, adds share 1 attack token. Boss defeat kills remaining adds and ends the room.

## Ink Tags (24)

| Tag | Arch / Rarity / Stacks | Effect as implemented |
|---|---|---|
| Heavy Line | Fists / Common / 3 | Finisher damage +25% per stack |
| One-Two | Fists / Common / 2 | Jab & Cross damage +30% per stack |
| Echo Jab | Fists / Rare / unique | Jab launches a piercing ink wave for 50% of modified Jab damage |
| Aftershock | Fists / Epic / unique | Finisher releases a 130-radius shockwave for 10 × Last Stroke damage |
| Stain | Fists / Rare / 2 | Hits apply Stain stack (max 5 + 2 per extra copy); 2 dmg × stacks every 0.5 s for 3 s; expires 3 s after last refresh |
| Ricochet Ink *(unlock)* | Fists / Rare / unique | Finisher fires a piercing ink wave for 60% of modified Finisher damage |
| Slick Steps | Flow / Common / 2 | Dash cooldown −20% per stack (multiplicative with Flow, floor 0.4) |
| Ghost Step | Flow / Common / 2 | Dash i-frames +40 ms per stack |
| Splat Dash | Flow / Rare / 2 | Dash leaves a puddle at start position: bursts after 450 ms, 8 × stacks damage, radius 85 + 15 × (stacks−1) |
| Skyline | Flow / Rare / 2 | Dive kick damage +50% and hitbox size +30% per stack |
| Phantom Mark | Flow / Epic / unique | Dash through enemies marks them for 3 s; next player hit on a marked enemy deals ×1.5 and grants +10 × inkGain Ink |
| Double Step *(unlock)* | Flow / Rare / unique | +1 dash charge |
| Overflow | Ink / Common / 2 | Start each room with +20 Ink per stack; Ink gain +15% per stack |
| Big Burst | Ink / Common / 2 | Ink Burst radius +20% per stack |
| Quick Dry | Ink / Common / 2 | Ink gain +20% per stack |
| Vampiric Ink | Ink / Rare / 2 | Ink Burst heals 5 HP × stacks per enemy hit, capped at 20 × stacks per burst |
| Lingering Color | Ink / Epic / unique | Ink Burst leaves a paint zone at its center for 3 s: 5 × Last Stroke damage every 0.5 s |
| Chromatic Echo *(unlock)* | Ink / Rare / unique | Ink Burst fires 8 radial bolts (speed 520/380, 480 ms, 16 radius, 6 × Ink 1.1 × Last Stroke damage); each bolt hits each enemy once |
| Thick Skin | Grit / Common / 3 | On pickup: +20 max HP and heal 20 (per stack, max 3) |
| Fresh Coat | Grit / Common / 2 | Heal 5 × stacks after clearing any room (combat, shop, refuge) |
| Paint Blood | Grit / Rare / 2 | An enemy that hits you takes 6 × stacks damage (with flinch unless armored) |
| Second Wind | Grit / Epic / unique | Once per run, survive a lethal hit at 30% max HP with 1.5 s invulnerability |
| Last Stroke | Grit / Rare / unique | While below 35% HP, all outgoing damage ×1.3 |
| Tough Hide *(unlock)* | Grit / Rare / 2 | Damage taken −10% per stack |

Ink gain multiplier = `(1 + 0.2 × Quick Dry) × (1 + 0.15 × Overflow)`.

## Run structure, rewards & economy

- `generateMap(seed)`:
  - Steps 0..5 districts `[1, 1, 2, 2, 3, 3]`.
  - Step 0: `[Skirmish]`.
  - Steps 1, 3, 5: `[Skirmish, support]`. Supports are drawn from `[Supply, Refuge, random(Supply|Refuge)]` shuffled so both types always appear.
  - Steps 2, 4: `[Skirmish, Elite]`.
  - Choice order within steps 1–5 is shuffled. Boss: `boss-curator` at step 6.
- Waves: generated from node seed + Ascension; D1 Dull/Rusher; D2 adds Spitter; D3 4–5 enemies per wave. Elite wave 2 contains an elite + adds. Boss = `[Curator]`. Every Skirmish/Elite has 2 waves.
- Rewards: 3 distinct tags rolled from available pool (respecting stacks/uniques/unlocks) with rarity weights — normal 62/30/8, elite 32/43/25 (common/rare/epic). One reroll token per run (+1 via Hideout); reroll decrements tokens and rolls again using a deterministic seed.
- Chroma: kills grant 2 (normal), 5 (elite), 15 (boss); room clear adds 8 (Skirmish), 14 (Elite), 25 (Boss). Final awarded Chroma = raw × max(0.5, 1 − 0.05 × Ascension).
- Supply: 3 offers — tag (price = rarity base 28/48/72 × ascension × district scaling), heal 30% max HP (24 + 6×(district−1) × scale, unavailable at full HP), and one utility (Reroll Token 18 × scale, or Extra Layer +10 max HP & heal 10 for 34 × scale). Scale = (1 + 0.1 × Ascension) × (1 + 0.1 × (district − 1)).
- Refuge: Rest heals 30% max HP (disabled at full HP); Meditate grants a random tag from the current pool (weights normal, or elite weights in D3). Both trigger Fresh Coat.
- Ink Marks: `2 × roomsCleared + 4 × elitesCleared + 15 if victory`. Awarded once at run finalize; meta.runs++, meta.wins on victory, best time and best combo updated. Win unlocks Ascension 0–5 for all future runs.
- Save rule: `saveRun` writes only when result is null, nextStep ≤6, no reward pending, no shop open. The snapshot stores unlocks at run start for reward/shop pool calculations. `sanitizeRun` validates version, seed, style, map shape, step bounds, HP, stats and path; invalid snapshots are rejected. Run is cleared on finalize.

## Controls logic (see `src/core/input.ts`)

- Actions: `left, right, up, down, attack, jump, dash, special, pause`; gamepad actions exclude movement.
- `poll()` returns `{ frame, pause }`: movement from keys + analog stick (deadzone-rescaled) + D-pad; edges from keysPressed/padJustPressed; normalized diagonals; `pause` from Esc, Start (button 9), or mapped Pause.
- When gameplay is disabled (menus, pause), `pollSystemPause()` polls only Start (button 9) for resume; Start edges are recorded while disabled and cleared when enabled.
- Rebinding: `beginCapture(device, onInput, onCancel)`; keyboard consumes next key (Esc cancels); gamepad Start cancels; every other new button (including reserved D-pad/Back/Guide) is reported so `validateBinding` can produce a clear message. `findConflict` ignores the action itself; UI resolves via `swapBindings` or `clearBinding(other) + setBinding(action)`.
- Settings validation clamps: activeProfile 0–2, deadzone 0.10–0.40, volumes 0–1, profiles always length 3, gamepad bindings integers 0–15.

## AI bot notes (`src/game/bot.ts`)

- Reads only `CombatDebugSnapshot` (includes blasts/zones). Picks the most urgent danger:
  - melee/slam/sweep boxes → move out in x/y;
  - charge/dash lanes → move out in y; if still inside when fuse ≤165 ms and grounded → jump (airborne hit immunity);
  - enemy timed blasts → move radially out of the ellipse; emergency jump or panic Ink Burst if needed.
- When safe: prioritizes nearby spitters slightly, walks to a side attack position, pulses Attack during chains, fires Ink Burst at 100 Ink when any enemy is within ~168 px, and uses offensive dash only when no enemy is attacking and the target is vulnerable.
- Soak results are tracked in `PLAN.md`; E2E uses seed `QA-WIN-1` with all unlocks as a deterministic completion test.
