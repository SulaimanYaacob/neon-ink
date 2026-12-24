# NEON INK — Combat & Systems Design (Pixel / LF2 pass)

Source of truth: `src/game/combat.ts`, `src/game/data.ts`, `src/game/pixelItems.ts`, `src/game/run.ts`, `src/game/bot.ts`, `src/core/types.ts`, `src/core/input.ts`. Update this file when tuning changes.

## Control grammar (LF2-inspired, original moves)

Three action buttons + directions. No dedicated Dash or Special button.

| Input | Action |
|---|---|
| Directions | Walk (240 px/s × Flow 1.1); depth ×0.72 |
| Hold direction 0.35 s, or double-tap within 0.30 s | **Run** (Street/Ink 360 px/s, Flow 422 px/s); release/reverse stops; dust events |
| Attack (J) | Ground 3-hit combo: **Jab → Cross → Finisher** |
| Attack while running | **Streak** lunge attack |
| Jump (K) | Jump (`vz=540`, gravity 1500); mid-air Attack = **Dive Kick** |
| Jump again in mid-air | **Double Jump** (one free air jump, flip animation, `vz=510`, Flow 570; resets on landing/roll) |
| Hold Defend (L) | **Guard**: chip only (20% of incoming damage, min 1, reduced by Tough Hide), no launch, no flinch; dropping Defend exits guard immediately |
| Defend + Jump | **Evade Roll** (0 MP): i-frames 250 ms (+40 ms/Ghost Step, +30 Flow), roll in held direction (neutral = backstep), 340 ms, cooldown 420 ms × Flow 0.75 × Slick Steps (0 with Double Step) |
| Defend + Attack (neutral) | **Ink Burst** — 35 MP · radial AoE |
| Defend + Left/Right + Attack | **Chroma Wave** — 25 MP · turns toward that side, fires piercing crescent |
| Defend + Up + Attack | **Rising Ink** — 30 MP (Flow 24) · leaping uppercut launcher |
| Defend + Down + Attack | **Paint Slam** — 30 MP · ground AoE |
| Defend + Attack while airborne | **Paint Slam** dive (same 30 MP cost) |
| Attack while holding Chroma Bomb | **Throw** replaces the next Attack |

- Default keyboard: **Arrow keys** move, **J** Attack, **K** Jump, **L** Defend, **Esc** Pause (all remappable).
- Default controller: **X** Attack, **A** Jump, **B** Defend, **Start** Pause; movement = left stick + D-pad.
- Input buffers: Attack 200 ms, Jump 140 ms, fresh Defend 200 ms (used only to bridge tap commands; Guard drops the moment Defend is released).
- Insufficient MP: no attack starts, emits `noMp` (HUD MP bar flashes, error SFX, small callout).
- Debug/QA hooks expose `calmEnemies(ms)` to hold enemy attacks; normal play never calls it.

## Simulation model

- Fixed step `STEP_MS = 1000/60` ms. `CombatSim.advance(dt, input, maxSteps=12)` accumulates render delta; edges apply only on the first step. `stepFixed` is used directly by tests, the bot and `debugAdvanceTime`.
- Arena: x ∈ [62, 1218], floor depth y ∈ [500, 640]; 1280×720 presentation with a 640×360 logical pixel grid ×2. Entities have foot position `(x, y)` and jump height `z`; depth sort uses feet y.
- Hit detection: AABB in x/depth around attacks plus `z` limits (normal enemy attacks require `p.z <= 34`; boss slam `<=40`; timed blasts `<=40`). Player melee skips targets if `z > 36`. Enemy hitbars/projectile tests use radius overlap.
- Hitstop: global freeze while `hitstopMs > 0`; input edges still buffer. Presentation FX/camera continue.
- Combo window: 1.6 s; resets when the player is hit. Counts direct hits, specials, projectiles, shockwaves, puddles and bombs per source rules.
- Pushboxes: soft separation; player skipped during Roll/Dive Kick or z>18; connected attacks are not pushed; boss is barely pushed.
- Enemy opening grace: non-boss enemies start with 600–700 ms cooldown so the player can read the room and test commands.

## MP / mana economy

- Cap **100**, run starts at **50 MP** (+25 with Hideout *Fresh Can*). Carries between rooms as `run.ink`; HUD shows `MP n / 100`.
- **No passive regen.** Clean direct melee hits (Jab, Cross, Finisher, Streak, Dive Kick) grant `3 × inkGainMul` MP.
- Room clear grants **+20 MP** flat.
- `inkGainMul = (1 + 0.25 if Ink style) × (1 + 0.2 × Quick Dry) × (1 + 0.15 × Overflow)`.
- Ink style rooms also start with +25 MP (plus Overflow +20/stack); `Fresh Can` perk adds +25 to the 50 starting MP.
- Super costs are paid at command start: Burst 35, Wave 25, Rising 30 (Flow 24), Slam 30, Roll 0.

## Player moves & frame data

| Move | Startup / Active / Recovery (ms) | Base damage | Notes |
|---|---|---|---|
| Jab | 80 / 90 / 170 | 6 × (1+0.3×One-Two) × out | advance 10; chains to Cross; hitstop 55, stun 260, KB 120 |
| Cross | 100 / 100 / 190 | 8 × (1+0.3×One-Two) × out | advance 14; chains to Finisher; 70 / 300 / 160 |
| Finisher | 160 / 140 / 330 | 14 × (Street 1.15) × (1+0.25×Heavy Line) × out | advance 20; launches; 110 / 430 / 340 |
| Dive Kick | 30 / up to landing / 120 | 10 × (1+0.5×Skyline) × out | air Attack; soft-aims; launches; 90 / 350 / 180 |
| Streak | 80 / 170 / 300 | 10 × out | running Attack; advance 26; 80 / 380 / 270 |
| Ink Burst | 130 / 160 / 280 | 20 × (Ink 1.15) × out | 35 MP; invuln 340 ms from start; radius 150 × (Ink 1.12) × (1+0.2×Big Burst); launches; 110 hitstop |
| Chroma Wave | 130 / 90 / 300 | 12 × (Ink 1.15) × out | 25 MP; projectile at facing×34, speed 720, radius 34, life 950 ms, pierces each enemy once, skips invulnerable/down targets |
| Rising Ink | 100 / 150 / 330 | 16 × out | 30 MP (Flow 24); invuln 200 ms; leaps (`vz=430`); front/above rectangular hit; launch `vz=640`; 90 hitstop |
| Paint Slam | 150 / 90 / 380 | 18 × (Ink 1.15) × out | 30 MP; ground AoE radius `128 × (1+0.2×Big Burst)`; launch; 110 hitstop. Air version dives (`vz <= -760`) and detonates on landing |
| Chroma Bomb throw | 110 / 60 / 240 | 20 × out | 20 dmg + knockdown at blast centre, radius 70, lands at facing×200 after 440 ms; 90 hitstop if it connects |

`out = 1.3` while below 35% HP with Last Stroke. Dive Kick hitbox scales ×(1 + 0.3 × Skyline); damage ×(1+0.5×Skyline).

**Player damage taken**
1. If invulnerable, down, getup, or in an i-frame Roll/Burst/Rising window → miss. Knockdown immunity covers down + getup + 150 ms after standing.
2. If Guarding → chip `round(raw × 0.2)` (Tough Hide applies, minimum 1), emit `guardHit`; no launch/flinch; Second Wind can trigger on lethal chip.
3. Else Guard Badge (`shield > 0`) → fully absorbs one hit, clears badge, grants 500 ms invulnerability, emits `shieldAbsorb` + `shieldBreak`.
4. Tough Hide scales damage; Second Wind converts lethal damage once per run into 30% max HP + 1.5 s invulnerability.
5. Hurt 360 ms (or launched `vz=470`), 180 ms invulnerability, knockback; on ground impact enters `down` with knockdown immunity.
6. Paint Blood retaliates 6 × stacks on non-blocked hits. Combo resets. Defeat after 1 s finish delay → results.

## Knockdown invulnerability (enemies and player)

- Begins the instant a launched fighter hits the ground (`updateLaunchPhysics`): `invulnMs = downMs + getupMs + 150 ms`.
  - Enemy: `down` 430 ms → `getup` 240 ms → wake grace 150 ms.
  - Player: `down` 500 ms → `getup` 250 ms → wake grace 150 ms.
- During this whole window the target is skipped by `hitEnemy`, `hitPlayer`, melee hitboxes, Chroma Wave projectiles (not consumed), blasts, zones, Stain ticks and Shockwave/Echo secondary hits: no damage, hitstop, status, sparks or knockback.
- On entering `getup` the remaining invulnerability is re-asserted at `getup + 150 ms`; on standing it is clamped to at least 150 ms.
- Visual cue: down/getup sprites alternate ink-outlined frames with pale-blue-rimmed (`#9CE6FF`) outline variants every ~100 ms; a small pale pip sits above an enemy while wake grace remains.
- Once the 150 ms grace expires, hits connect normally (unit tests prove this for direct hits and piercing waves).

## Evade Roll & tags mapped from old Dash

- Roll replaces Dash entirely. `slick_steps` = roll cooldown −20%/stack; `ghost_step` = roll i-frames +40 ms/stack (+ Flow 30 ms); `splat_dash` = roll leaves the 450 ms ink puddle (8 dmg/stack, radius 85+15/stack); `phantom_mark` = rolling through an enemy marks it for 3 s, next hit ×1.5 and +10 MP × inkGainMul; `double_step` = roll cooldown removed.
- Flow also gets cheaper Rising Ink (24), higher double jump (570 vs 510), faster run (×1.6 vs ×1.5), longer roll i-frames (+30), roll cooldown ×0.75, max HP −10.
- Street: Finisher ×1.15.
- Ink: +25 room-start MP, ×1.25 MP gain, Burst/Slam/Wave ×1.15 damage, Burst radius ×1.12; full melee damage.
- `double_step` no longer grants extra dashes; there are none.

## Utility items & drops

Defined in `src/game/pixelItems.ts`; world entities live in `CombatSim.pickups`. Icons/readability rules are in `docs/art-bible.md`.

| Item | Effect on pickup | Notes |
|---|---|---|
| **Ink Soda** | +35 MP (capped at 100) | Auto-consume on touch |
| **Paint Carton** | +30 HP (capped at max HP) | Auto-consume on touch |
| **Guard Badge** | `shield=1`: next hit fully absorbed + 500 ms i-frames | Auto-consume; HUD badge pip lights up |
| **Chroma Bomb** | Stored in the single item slot (`sim.heldItem='chroma_bomb'`) | Next Attack becomes Throw; second bomb stays on floor while slot is full; HUD shows CHROMA BOMB + hint `J: THROW BOMB` |

- Drop trigger on enemy KO: boss 100% (Paint Carton), elite 70%, normal 32%; pity forces a drop after 3 normal kills (2 elite kills) without one. Drop kind weighted by need: Ink Soda 28 (+18 if MP<55), Paint Carton 24 (+22 if HP<60%), Chroma Bomb 28 (4 if already holding one), Guard Badge 18.
- Pickup pop: spawned with `z=16, vz=190`, lands under gravity; pickup radius 46 px (48 for bomb), requires player `z <= 20`.
- Leftover pickups are auto-collected on room clear (before `roomClear` events finish), so HP/MP/bombs are not lost to the fade-out. The +20 MP clear bonus is applied too.
- Drops/rooms do **not** yet persist a carried bomb across rooms; bomb slot resets at room start. Future slice: Supply offers, run-level item inventory, iconized Ink Tags.

## Enemies

Stats scale by district (HP ×1, ×1.18, ×1.36; damage ×1, ×1.12, ×1.24) and Ascension (HP ×(1+0.12×L), damage ×(1+0.08×L)). Initial cooldown 600 ms (700 ms for Rusher/Neon Rusher).

| Enemy | HP / Dmg / Speed | Chroma | Attack & timings | Behaviour |
|---|---|---|---|---|
| Dull | 30 / 8 / 98 | 2 | `dull_swing` 440/100/520, offset 64, 88×60, 60 hitstop, 360 stun, 230 KB; cooldown 620 ms | Token holder; approaches and swings; otherwise orbits |
| Rusher | 22 / 10 / 142 | 2 | `rusher_dash` 360/170/520, speed 640, box 68×60, 75 hitstop, 380 stun, 270 KB; cooldown 520 ms | Aligns depth, backs off when close, dashes |
| Spitter | 24 / 9 / 102 | 2 | `spitter_throw` 600 windup / 700 recovery; creates a glob blast (radius 70, total delay 1160 ms, 560 ms travel); cooldown 850 ms | Keeps 300–470 px range, retreats when rushed |
| Gilded Dull (elite) | 80 / 13 / 82 | 5 | `gilded_slam` 620/130/760, 112×78 box, armor on startup+active, launch, 85/420/340; cooldown 800 ms | Slow armored brute; vulnerable in recovery |
| Neon Rusher (elite) | 40 / 12 / 170 | 5 | `neon_dash` 270/180/460, speed 780, box 74×60, 85/390/310; cooldown 480 ms | Faster, shorter windup |
| The Curator (boss) | 260 / 15 / 94 | 15 | `boss_slam`, `boss_sweep`, `boss_charge`, phase-2 `boss_rain`; 850 ms spawn, armor always | Two phases; +25 Chroma on defeat |

- Attack tokens: at most 2 token holders; 1 while the boss lives; 430 ms token grant cooldown; being hit drops token + 420 ms AI cooldown.
- Curator phase 2 at ≤50% HP: 900 ms roar, 950 ms invulnerability, summons two 85%-HP Dulls, cooldown 330 ms, pattern `boss_rain → boss_slam → boss_charge → boss_sweep → boss_rain → boss_charge → boss_sweep`.
- Boss attacks: Slam 760/140/1000 (offset 150, 330 wide, whole lane, launch); Sweep 520/200/680 (offset 112, 172×98); Charge 650/430/900 (speed 860, 100×88, launch); Paint Rain 650/160/800 (3 blasts radius 74, delay 1270 ms, ×0.8 dmg).

## Ink Tags (24) — current hook mapping

Reward pool, weights, unlocks and stacks are unchanged; dash references now map to Roll or MP.

| Tag | Archetype / Rarity / Stacks | Effect as implemented |
|---|---|---|
| Heavy Line | Fists / Common / 3 | Finisher damage +25%/stack |
| One-Two | Fists / Common / 2 | Jab & Cross damage +30%/stack |
| Echo Jab | Fists / Rare / unique | Jab fires a piercing wave for 50% of modified Jab |
| Aftershock | Fists / Epic / unique | Finisher releases a 130-radius shockwave for 10 × Last Stroke |
| Stain | Fists / Rare / 2 | Hits apply Stain (max 5 + 2 per extra copy); 2 dmg × stacks every 0.5 s for 3 s; skipped during knockdown immunity |
| Ricochet Ink *(unlock)* | Fists / Rare / unique | Finisher fires a piercing wave for 60% of modified Finisher |
| Slick Steps | Flow / Common / 2 | Evade Roll cooldown −20%/stack |
| Ghost Step | Flow / Common / 2 | Evade Roll i-frames +40 ms/stack |
| Splat Dash | Flow / Rare / 2 | Evade Roll leaves puddle: 450 ms, 8 × stacks dmg, radius 85 + 15 × (stacks−1) |
| Skyline | Flow / Rare / 2 | Dive Kick damage +50% and hitbox +30%/stack |
| Phantom Mark | Flow / Epic / unique | Roll through enemy marks 3 s; next hit ×1.5 and grants +10 × inkGainMul MP |
| Double Step *(unlock)* | Flow / Rare / unique | Evade Roll cooldown removed |
| Overflow | Ink / Common / 2 | +20 room-start MP/stack; MP gain +15%/stack |
| Big Burst | Ink / Common / 2 | Ink Burst radius +20%/stack; also Paint Slam radius +20%/stack |
| Quick Dry | Ink / Common / 2 | MP gain +20%/stack |
| Vampiric Ink | Ink / Rare / 2 | Ink Burst heals 5 HP × stacks per enemy hit, capped 20 × stacks |
| Lingering Color | Ink / Epic / unique | Ink Burst leaves 3 s paint zone: 5 × Last Stroke every 0.5 s |
| Chromatic Echo *(unlock)* | Ink / Rare / unique | Ink Burst fires 8 radial bolts (6 × Ink 1.15 × Last Stroke) |
| Thick Skin | Grit / Common / 3 | On pickup +20 max HP and heal 20/stack |
| Fresh Coat | Grit / Common / 2 | Heal 5 × stacks after clearing any room |
| Paint Blood | Grit / Rare / 2 | Enemy that hits you takes 6 × stacks (unless blocked/absorbed) |
| Second Wind | Grit / Epic / unique | Once/run survive lethal hit at 30% max HP + 1.5 s invulnerability |
| Last Stroke | Grit / Rare / unique | Below 35% HP all outgoing damage ×1.3 |
| Tough Hide *(unlock)* | Grit / Rare / 2 | Damage taken −10%/stack |

## Run structure, rewards, economy & persistence

- `generateMap(seed)` unchanged: districts `[1,1,2,2,3,3]`; step 0 Skirmish; steps 1/3/5 `[Skirmish, support]` with Supply/Refuge both guaranteed; steps 2/4 `[Skirmish, Elite]`; boss `boss-curator` at step 6.
- Rewards: 3 tags, rarity weights normal 62/30/8, elite 32/43/25; 1 reroll token (+1 Hideout reroll).
- Chroma: kills 2 normal / 5 elite / 15 boss; clear bonus 8 Skirmish / 14 Elite / 25 Boss; Ascension scales final Chroma by max(0.5, 1−0.05×asc).
- Supply: tag (28/48/72 × scale), Repair Kit (+30% max HP, 24+6×(d−1) × scale), utility (Reroll token 18×scale or Extra Layer +10 max HP & heal 10 for 34×scale). Scale = (1+0.1×asc) × (1+0.1×(district−1)).
- Refuge: Rest heals 30% max HP; Meditate grants a random tag; both trigger Fresh Coat.
- Ink Marks: 2×rooms + 4×elites + 15 win; wins unlock Ascension 0–5.
- Save: snapshot only at map screens (`canSaveRun`), runs start with 50 MP; all old tags stay.
- A Run's starting MP is 50 (or 75 with Fresh Can); `applyCombatOutcome` writes `summary.ink` back so MP carries over.

## AI bot (`src/game/bot.ts`)

- Reads only `CombatDebugSnapshot` and emits ordinary `InputFrameLike` values (`moveX/moveY/attack/jump/defend`).
- Danger handling: escapes telegraph boxes/lanes/blasts by moving/jumping; panic Ink Burst via `defend:true, attack:true, moveX:0, moveY:0` when urgent and MP ≥ 35.
- Offence: approaches a side position, pulses Attack for the 3-hit combo, fires neutral Ink Burst when any vulnerable enemy is within 150 px (radius) and MP ≥ 35. No dash/dodge logic — the bot wins with basic spacing, jumps and bursts.
- Deterministic full-run E2E and `tools/bot-run.mjs` pass on seed `QA-WIN-1` after the rewrite.

## Input & UI navigation (`src/core/input.ts`)

- Actions: `left, right, up, down, attack, jump, defend, pause`; gamepad actions `attack, jump, defend, pause`.
- `InputFrame = { moveX, moveY, attack, jump, defend }`; attack/jump are edges, defend is held.
- `poll()` returns `{ frame, pause }`; `pause` from Esc, Start(9), or mapped Pause. `pollSystemPause()` polls Start while paused.
- `pollMenu()` returns edge-triggered `{ dir, confirm, back }` from D-pad / left stick (>0.6) / A(0) / B(1) for DOM menus; Start is left exclusively to pause handling so it never double-fires.
- App arrow-key handler and `handleMenuInput()` share `moveFocus()` / `activateFocused()` / `handleEscape()` for keyboard + gamepad menu navigation, including overlay close with Escape/B.
- Rebinding/profiles/conflict resolution/validation are unchanged in behavior; stored old profiles are sanitized into the new 8-key keyboard / 4-button pad shape.

## Known gaps for the next slice

- Training dummy room with live input history is not built yet; Move List + live-binding pause reference cover command discovery.
- Utility items are per-room pickups; no run inventory/Supply item offers yet.
- 24 tag icons are still letter tiles; tag effects are not yet fully re-themed around all new mechanics (only dash→roll/MP references were migrated).
- Audio is still the v1 synth palette (new block/pickup cues added); no dedicated retro sound pass yet.
- Performance work is intentionally deferred until the design is locked.
