# NEON INK — Combat & Systems Design (LF2-simple pass + exit & mechanics pass)

Source of truth: `src/game/combat.ts`, `src/game/data.ts`, `src/game/pixelItems.ts`, `src/game/pixelTags.ts`, `src/game/run.ts`, `src/game/bot.ts`, `src/core/types.ts`, `src/core/input.ts`, `src/game/GameScene.ts`, `src/app.ts`. Update this file when tuning changes. All numbers below are from the current code; constants live at the top of `src/game/combat.ts` unless noted.

## Control grammar (LF2-inspired, original moves)

Three action buttons + directions. No dedicated Dash or Special button. Default keyboard: **Arrow keys** move, **J** Attack, **K** Jump, **L** Defend, **Esc** Pause (all remappable). Default controller: **X** Attack, **A** Jump, **B** Defend, **Start** Pause; movement = left stick + D-pad.

| Input | Action |
|---|---|
| Directions | Walk (240 px/s × Flow 1.1); depth ×0.72 |
| Hold direction 0.35 s, or double-tap within 0.30 s | **Run** (Street/Ink 360 px/s, Flow 422 px/s); release/reverse stops; dust events |
| Attack (J) | Ground 3-hit combo **Jab → Cross → Finisher**; near a usable landed item (idle/move/run): **Pick Up** instead |
| Attack while running | **Streak** lunge attack (or Pick Up near a usable item) |
| Jump (K) | Jump (`vz = 540`, gravity 1500); mid-air Attack = **Dive Kick** |
| Jump again in mid-air | **Double Jump** (one free air jump, flip animation, `vz = 510`, Flow 570; resets on landing/roll; also allowed while cleared) |
| Hold Defend (L) | **Guard**: 20% chip, no launch, no flinch; blocked hits fill the Guard Stagger meter; dropping Defend exits guard immediately |
| Tap Defend just before a hit | **Perfect Parry** (180 ms window armed only by a fresh Defend press): negates the hit with no chip/stagger, recoils the attacker, opens **Crit Sweep** for 600 ms |
| Attack within 600 ms after a Perfect Parry | **Crit Sweep** — 0 MP radial crit (works even while holding Defend; takes priority over supers, bomb throw and pickup) |
| Defend + Jump | **Evade Roll** (0 MP): i-frames 250 ms (+40 ms/Ghost Step, +30 Flow), roll in held direction (neutral = backstep), 340 ms, cooldown 420 ms × Flow 0.75 × Slick Steps (0 with Double Step) |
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
- Phases: `fighting` → `victory` (room cleared, exit gate open, waiting for Rin to leave) or `defeat` (1 s finish timer). See "Stage-clear & exit flow".
- Step order while `fighting`: buffer edges → hitstop check (freezes sim, buffers still decay) → `tickGlobalTimers` → player → enemies → player projectiles → blasts → zones → statuses → pickups → pushboxes → clamp → wave flow.
- Hit detection: AABB in x/depth around attacks plus `z` limits (normal enemy attacks require `p.z <= 34`; boss slam `<= 40`; timed blasts `<= 40`). Player melee skips targets if `z > 36`. Crit Sweep skips targets with `z > 90`. Enemy hitbars/projectile tests use radius overlap.
- Hitstop: global freeze while `hitstopMs > 0`; input edges still buffer; no MP regen, stagger decay or poise regen during hitstop (they live in `tickGlobalTimers`, which is skipped).
- Combo window: 1.6 s; resets when the player is hit. `hitEnemy` adds combo when the hit comes from a player source, is not flagged `noCombo`, and is not `stain`/`zone`/`puddle`: direct melee hits (Jab/Cross/Finisher/Dive Kick/Streak), Burst, Rising Ink, Paint Slam, Chroma Bomb, Crit Sweep and Aftershock shockwaves count; Chroma Wave / Echo Jab / Ricochet Ink / Chromatic Echo projectiles, Splat Dash puddles, Stain ticks, Lingering Color zones and Paint Blood thorns do not add combo.
- Pushboxes: soft separation; player skipped during Roll/Dive Kick or z > 18; connected attacks are not pushed; boss is barely pushed. Base HP and pushbox numbers are unchanged from the LF2 slice.
- Enemy opening grace: non-boss enemies start with 600–700 ms cooldown (Rusher/Neon Rusher 700 ms) so the player can read the room.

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

## Player damage taken (`hitPlayer`) — exact order

1. **Reject:** `phase !== 'fighting'` or player dead → false; `invulnMs > 0` → false; `down`/`getup` → false. Knockdown immunity covers down + getup + 150 ms wake grace.
2. **Perfect Parry:** if `player.state === 'guard' && guardFreshMs > 0` → `resolveParry()` (see below); no HP loss, no chip, no stagger, Guard Badge untouched.
3. **Guard block:** if `player.state === 'guard'` → chip `max(1, round(raw × 0.2 × toughMul))` where `toughMul = max(0.5, 1 − 0.1 × Tough Hide stacks)`; flash 90; faces the attacker; block hitstop `min(50, opts.hitstop)`; add stagger (below); emit `guardHit` (`amount` = chip, `radius` = stagger added). Lethal chip: Second Wind can trigger (resets guard/parry, 30% max HP, 1.5 s invuln, returns); otherwise death. If stagger reaches 100 and Rin survived, `breakGuard()` runs after the chip is applied.
4. **Guard Badge:** if `shield > 0` → fully absorbs the hit, `shield = 0`, `invulnMs >= 500`, flash 80, hitstop `min(60, opts.hitstop)`, emits `shieldAbsorb` (`GUARD BADGE`) + `shieldBreak`. Because steps 2–3 come first, the badge is **not** consumed by blocked hits, does **not** stop guard stagger, and **does** trigger on unguarded hits (including during `guardBroken`).
5. **Normal hit:** Tough Hide scales damage (`max(0.5, 1 − 0.1 × stacks)`), minimum 1; HP loss, flash, combo reset; Paint Blood retaliates `6 × stacks` on the attacker; Second Wind converts lethal damage once per run into 30% max HP + 1.5 s invuln; otherwise `playerHit`, hitstop, death check, then hurt 360 ms (or launched `vz = 470`), 180 ms invulnerability, knockback. On ground impact enters `down` with knockdown immunity. Defeat → 1 s finish timer → results.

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
| `rusher_dash` | 24 |
| `gilded_slam` | 34 |
| `neon_dash` | 28 |
| `boss_slam` | 45 |
| `boss_sweep` | 32 |
| `boss_charge` | 38 |
| Spitter glob blast / boss Paint Rain blast | 14 / 10 |
| Unlisted regular/enemy melee in `updateEnemyAttack` | `max(12, round(enemyDamage × 1.4 + (launch ? 6 : 0)))` |
| `hitPlayer` default when `opts.stagger` omitted | `max(10, round(rawDamage × 1.1 + (launch ? 6 : 0)))` |

- **Decay:** in `tickGlobalTimers` while `phase === 'fighting'` and `guardStagger > 0`: if `guardStaggerQuietMs > 0` decrement it (reset to 1200 on every blocked hit); otherwise decay `15 × dt/1000` per second. Decay continues whether guarding or not; **releasing guard does not reset stagger**.
- **At 100:** chip/`guardHit` resolve first; if Rin survived, `breakGuard(dirIn)`:
  - Player state `guardBroken`, `stateMs = 1200`, `attack = null`, `vx/vy/z/vz = 0` (no movement or actions, no i-frames), `guardFreshMs = 0`, `parryCritMs = 0`, `guardStagger = 0`, quiet timer 0, buffered attack/jump cleared, emits `guardBreak`.
  - Incoming hits during the break are **normal hits** (full damage after Tough Hide, launch/hurt, Guard Badge can absorb one, Second Wind can trigger).
  - Perfect Parry adds no stagger; Guard Badge does not absorb stagger while guarding.
- **Recovery:** when the 1200 ms expires → state `idle`, `guardLockMs >= 300`, `needDefendRelease = input.defend`, `invulnMs >= 80`, emits `guardRecover`. `needDefendRelease` is cleared only when Defend is released. `guardLocked()` = `guardLockMs > 0 || needDefendRelease`; while locked, neither guard nor Evade Roll can start, so holding Defend through the break never auto-guards — Defend must be released and pressed fresh. Attacks and movement are available during the lock.
- **HUD:** stagger bar (`#hud-stagger-bar`) is hidden while not guarding and stagger ≤ 0.5 (and not broken); visible while guarding or carrying stagger; fill = stagger %, turns red at ≥70 or broken; label `STAGGER n / 100` or `GUARD BREAK!` while broken; hint priority shows `GUARD BROKEN - RECOVER`.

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
- **Bars:** non-boss enemies with poise show a 4 px poise strip under the HP bar (Canvas `drawActorsOverlay`): cyan while breakable, pulsing paper/slate while fortified, empty when broken. The boss DOM bar shows `POISE` (cyan), `POISE LOCKED` (striped paper fill) or `POISE BROKEN` (empty bar, yellow border). Regular enemies show no poise bar.

## Stage-clear & exit flow (LF2 stage end)

- **Trigger:** non-boss rooms call `onVictory(bonus)` in `updateWaveFlow` when the last wave has no living enemies (bonus Chroma 8 Skirmish / 14 Elite). Boss rooms handle victory in `killEnemy(curator)`: remaining adds collapse (each drops/emits KO), then `onVictory(25)` + `bossDown`.
- **`onVictory` state:** `phase = 'victory'`; +20 MP; `finishTimerMs = 0`; `hitstopMs = 0`; `exitOpen = true`; `exitOpenMs = 0`; `exitReached = false`; enemy-source blasts removed (player blasts stay but cannot damage in victory); `guardFreshMs`, `parryCritMs`, `guardStagger`, quiet timer, `guardLockMs`, `needDefendRelease`, buffered attack all cleared; player in `guard`/`guardBroken` → `idle`; **leftover pickups are left untouched on the floor**; emits `roomClear` then `exitOpen`. There is **no auto-finish timer** on victory.
- **Cleared simulation (`updateCleared`):** `timeMs`, `exitOpenMs` (capped at `EXIT_OPEN_DELAY_MS`), global timers (cooldowns/buffs but **no MP regen** because phase is not `fighting`), then the player with `cleared = true`, player projectiles, blasts, zones, pickups, clamp, and the exit check.
  - **Allowed:** walk, run (hold/double-tap), jump, double jump, Evade Roll (Defend + Jump), Guard (hold Defend, including the fresh-guard parry window if anything could hit), manual pickups (Attack in idle/move/run without Defend; or hold Defend + Attack while guarding).
  - **Disabled:** jab/cross/finisher, Streak, Dive Kick, item throw, all supers (including air Paint Slam), Crit Sweep. Attack in the air is ignored; Defend + Attack with no pickup while guarding is consumed without spending MP.
- **Gate timing & exit trigger:** `EXIT_OPEN_DELAY_MS = 450` (gate becomes "live" 450 ms after clear); `EXIT_TRIGGER_X = ARENA_MAX_X - 8 = 1210`. In `updateCleared`, when `exitOpenMs >= 450 && p.x >= 1210 && p.z <= 20 && !exitReached` → `exitReached = true`, emits `stageExit`. `readyToFinish` is true only for `phase === 'victory' && exitReached` (or `phase === 'defeat' && finishTimerMs <= 0`).
- **What the player sees:** Canvas gate at the right edge (`GameScene.drawExitGate`, x = 1228, y = 404, 44×282) with a `LOCKED` label and slate shutter while fighting; on clear the label becomes pulsing gold/white `EXIT >>`, the gate frame turns cyan while `exitOpenMs < 450` then pulsing yellow, the doorway lights with rising scan bars and three forward chevrons, and a threshold lane is drawn at `EXIT_TRIGGER_X - 8`. HUD/overlay: banner `STAGE CLEAR` + `RUN RIGHT TO THE EXIT >>` (boss: `CURATOR DOWN` + `RUN RIGHT TO THE EXIT >>`), hint `RUN TO EXIT` (`EXIT >>`) plus pickup prompt if one is in reach, lit backdrop fades in. `stageExit` triggers a paper flash.
- **Leaving:** `App.afterCombatAdvance` calls `finishCombat()` as soon as `readyToFinish`. On victory `finishCombat()` plays the 0.44 s `#stage-wipe` animation (CSS `stageWipe 0.44s steps(7) both`), then applies the outcome (HP, rounded MP) and goes to the **tag reward** screen for normal rooms or **results** for the boss. **Leftover pickups are forfeited** when leaving; `heldItem` (Chroma Bomb) is per combat sim and also does not carry to the next room. MP carries over via `summary.ink`.
- **Defeat path:** unchanged — `killPlayer()` sets `phase = 'defeat'`, `finishTimerMs = 1000`; `readyToFinish` becomes true after 1 s and `finishCombat()` goes straight to results (no wipe, no reward).

## Knockdown invulnerability (enemies and player)

- Begins the instant a launched fighter hits the ground (`updateLaunchPhysics`): `invulnMs = downMs + getupMs + 150 ms`.
  - Enemy: `down` 430 ms → `getup` 240 ms → wake grace 150 ms.
  - Player: `down` 500 ms → `getup` 250 ms → wake grace 150 ms.
- During this whole window the target is skipped by `hitEnemy`, `hitPlayer`, melee hitboxes, Chroma Wave projectiles (not consumed), blasts, zones, Stain ticks and Shockwave/Echo secondary hits: no damage, hitstop, status, sparks or knockback.
- On entering `getup` the remaining invulnerability is re-asserted at `getup + 150 ms`; on standing it is clamped to at least 150 ms.
- Visual cue: down/getup sprites alternate ink-outlined frames with pale-blue-rimmed (`#9CE6FF`) outline variants every ~95–100 ms; a small pale pip sits above an enemy while wake grace remains.
- Once the 150 ms grace expires, hits connect normally (unit tests prove this for direct hits and piercing waves).
- Defeat timer: 1 s after death before the results screen.

## Evade Roll & tags mapped from old Dash

- Roll replaces Dash entirely. `slick_steps` = roll cooldown −20%/stack (floor ×0.4); `ghost_step` = roll i-frames +40 ms/stack (+ Flow 30 ms); `splat_dash` = roll leaves the 450 ms ink puddle (8 dmg/stack, radius 85 + 15/stack (−1), i.e. 85 or 100); `phantom_mark` = rolling through an enemy marks it for 3 s, next hit ×1.5 and +10 MP × inkGainMul; `double_step` = roll cooldown removed.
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
| **Guard Badge** | `shield = 1`: next unguarded hit fully absorbed + 500 ms invulnerability; HUD badge pip lights up | `shield > 0` → `BADGE READY` | `PICK UP - GUARD BADGE` / `BADGE READY - GUARD BADGE` |
| **Chroma Bomb** | Stored in the single item slot (`sim.heldItem = 'chroma_bomb'`) | already held → `SLOT FULL` | `PICK UP - CHROMA BOMB` / `SLOT FULL - CHROMA BOMB` |

- **No pickup on touch, no room-clear vacuum.** `updatePickups` only advances pop physics: spawned with `z = 16, vz = 190`, gravity 1200 px/s² until `z = 0` (`landed = true`). Items never apply effects on contact.
- **`pickupPrompt()`** returns the nearest **landed** item within its reach for a living, grounded player (`z <= 20`): `dist = hypot(px − item.x, (py − item.y) × 1.3) <= ITEM_DEFS[kind].pickupRadius` (46 px; 48 px for Chroma Bomb). Result: `{ id, kind, usable, reason }` or `null`.
- **Picking up:** in `idle`/`move`/`run`, an Attack press with a usable prompt calls `tryPickup()` **before** attacking — but only if not holding Defend (and no fresh Defend buffer); in combat, **Defend + Attack is always a command, never a pickup**. While cleared, Defend may be held (in `guard` state, cleared + Attack calls `tryPickup()`). In `guard` during combat, Attack runs the super logic. A jump does not pick up.
  - `tryPickup()` fails (returns false) when there is no prompt or `usable === false`; Attack then falls back to its normal action (jab/Streak, bomb throw, or nothing while cleared). **Blocked items stay on the floor with their reason.**
  - `startPickup()`: `buffered.attackMs = 0`, state `pickup` for `PICKUP_MS = 180`, `attack = null`, movement stopped, `z = 0`, faces the item if `|dx| > 3`, removes the item immediately, emits `pickupStart` then applies the effect and emits `pickup` (`amount`, item name).
- **World/HUD feedback:** `GameScene.drawGroundLayer` draws pulsing corner brackets around the item `pickupPrompt()` selects — yellow if usable, red if blocked (paper-white brackets on other landed items). HUD hints show the yellow/red prompt with live Attack key.
- **Drops (unchanged):** on enemy KO — boss 100% (Paint Carton), elite 70%, normal 32%; pity forces a drop after 3 normal kills (2 elite kills) without one. Drop kind weights: Ink Soda 28 (+18 if MP < 55), Paint Carton 24 (+22 if HP < 60% max), Chroma Bomb 28 (4 if already holding one), Guard Badge 18. Boss drop is the carton. Drops spawn at the enemy's position with pop physics; they stay on the floor through room clear and are forfeited if Rin leaves without taking them.
- **Run persistence:** `heldItem` and floor pickups are per combat sim; a carried bomb does not persist to the next room, and there is no run-level item inventory yet. MP, HP and tags persist through `CombatSummary`.

## Enemies

Stats scale by district (HP ×1, ×1.18, ×1.36; damage ×1, ×1.12, ×1.24) and Ascension (HP ×1 + 0.12×L, damage ×1 + 0.08×L). Initial cooldown 600 ms (700 ms for Rusher/Neon Rusher). Base HP/pushbox numbers are unchanged.

| Enemy | HP / Dmg / Speed | Chroma | Poise | Guard stagger | Attack & timings | Behaviour / read |
|---|---|---|---|---|---|---|
| Dull | 30 / 8 / 98 | 2 | none | 22 (`dull_swing`) | `dull_swing` 440/100/520, offset 64, 88×60, 60 hitstop, 360 stun, 230 KB; cooldown 620 ms | Squat hooded bruiser with paint-can mallet; slow overhead two-handed swing; token holder that approaches and swings, otherwise orbits; flinches |
| Rusher | 22 / 10 / 142 | 2 | none | 24 (`rusher_dash`) | `rusher_dash` 360/170/520, speed 640, box 68×60, 75 hitstop, 380 stun, 270 KB; cooldown 520 ms | Wiry sprinter with short forearm blade; aligns depth, backs off, low shoulder lunge; flinches |
| Spitter | 24 / 9 / 102 | 2 | none | 14 (glob blast) | `spitter_throw` 600 windup / 140 active / 700 recovery; creates a glob blast (radius 70, delay 1160 ms total, travel 560 ms, hitstop 70, 340 stun, 240 KB, no thorns); cooldown 850 ms | Hunched masked lobber with tank + hose; keeps 300–470 px range, underhand lob, retreats when rushed; flinches |
| Gilded Dull (elite) | 80 / 13 / 82 | 5 | 70 / 900 / 2000 / 1500 / 25 | 34 (`gilded_slam`) | `gilded_slam` 620/130/760, offset 70, 112×78 box, armour on startup+active, launch, 85 hitstop / 420 / 340 KB; cooldown 800 ms | Armoured elite with cape, big pauldrons/gauntlets, short two-fist ground slam; slow; `broken` frames on poise break; vulnerable after break/fortify windows |
| Neon Rusher (elite) | 40 / 12 / 170 | 5 | 50 / 700 / 1500 / 1500 / 20 | 28 (`neon_dash`) | `neon_dash` 270/180/460, speed 780, offset 32, 74×60 box, 85 hitstop / 390 / 310 KB; cooldown 480 ms | Tall ribbon-scarf duelist with long neon blade; upright cross slash; faster, shorter windup; `broken` frames on poise break |
| The Curator (boss) | 260 / 15 / 94 | 15 | 140 / 1100 / 3500 / 2000 / 30 | 45 slam / 32 sweep / 38 charge (rain blast 10) | `boss_slam`, `boss_sweep`, `boss_charge`, phase-2 `boss_rain`; 850 ms spawn; poise replaces armour-stun; +25 Chroma on defeat | Towering boss with halo, coat, giant roller; two phases; `broken` frames on poise break |

- **Attack tokens:** at most 2 token holders; 1 while the boss lives; 430 ms token grant cooldown; being hit drops the token + 420 ms AI cooldown; a Perfect Parry drops it and adds ≥320 ms AI cooldown (boss attack cooldown ≥420 ms).
- **Boss phase 2 at ≤50% HP:** 900 ms `phase` state (2-frame animation), 950 ms invulnerability, refills poise to 140 and fortifies it for 3500 ms, summons two 85%-HP Dulls once, attack cooldown 320 ms then 330 ms after each phase-2 attack (phase 1: 560 ms after each attack; 450 ms initial), pattern `boss_rain → boss_slam → boss_charge → boss_sweep → boss_rain → boss_charge → boss_sweep` (phase 1: `boss_slam → boss_sweep → boss_charge → boss_sweep`).
- **Boss attacks:** Slam 760/140/1000 (offset 150, 330 wide, whole lane, launch, `dmgMul 1.07`, 45 stagger); Sweep 520/200/680 (offset 112, 172×98, `dmgMul 0.93`, 32 stagger); Charge 650/430/900 (speed 860, 100×88, launch, `dmgMul 1.2`, 38 stagger; wall hit event); Paint Rain 650/160/800 (3 blasts radius 74, delay = startup + 620 ms = 1270 ms, `dmgMul 0.8`, 10 stagger each).
- **Stagger armour note:** Gilded/Neon Rusher still have `armor` on their attack startup+active in the move defs, but because `hitEnemy` resolves poise first, a non-broken strong enemy is effectively armoured for all hits while `poise > 0` or fortified. A poise break overrides armour for that hit.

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

## Run structure, rewards, economy & persistence

- `generateMap(seed)` unchanged: districts `[1,1,2,2,3,3]`; step 0 Skirmish; steps 1/3/5 `[Skirmish, support]` with Supply/Refuge both guaranteed; steps 2/4 `[Skirmish, Elite]`; boss `boss-curator` at step 6.
- Rewards: 3 tags, rarity weights normal 62/30/8, elite 32/43/25; 1 reroll token (+1 Hideout reroll).
- Chroma: kills 2 normal / 5 elite / 15 boss; clear bonus 8 Skirmish / 14 Elite / 25 Boss; Ascension scales final Chroma by max(0.5, 1 − 0.05×asc).
- Supply: tag (28/48/72 × scale), Repair Kit (+30% max HP, 24 + 6×(d−1) × scale), utility (Reroll token 18×scale or Extra Layer +10 max HP & heal 10 for 34×scale). Scale = (1 + 0.1×asc) × (1 + 0.1×(district−1)).
- Refuge: Rest heals 30% max HP; Meditate grants a random tag; both trigger Fresh Coat.
- Ink Marks: 2×rooms + 4×elites + 15 win; wins unlock Ascension 0–5.
- Save: snapshot only at map screens (`canSaveRun`); runs start with 50 MP (75 with Fresh Can); `applyCombatOutcome` writes `run.ink = clamp(round(summary.ink), 0, 100)` so MP carries over; HP carries over; `heldItem` does not.
- With 25 tags the reward pool covers 21 base tags at run start and all 25 once the four Hideout tag unlocks are bought.

## AI bot (`src/game/bot.ts`)

- Reads only `CombatDebugSnapshot` and emits ordinary `InputFrameLike` values (`moveX/moveY/attack/jump/defend`).
- **Cleared room:** when `snap.phase === 'victory'`, the bot simply runs right toward the exit (x < 1240, nudging depth toward the floor centre), pausing for `guardBroken`/`pickup`/`down`/`getup`. It never picks up optional items.
- **Danger handling:** escapes telegraph boxes/lanes/blasts by moving/jumping; panic Ink Burst via `defend: true, attack: true, moveX: 0, moveY: 0` when urgent and MP ≥ 35 — zeroing the move axes guarantees a neutral Burst (never a stale directional super).
- **Offence:** approaches a side position, pulses Attack for the 3-hit combo, fires neutral Ink Burst when any vulnerable enemy is within 150 px (radius) and MP ≥ 35. It treats `crit_sweep`, `guardBroken` and `pickup` states as non-actionable. No dash/dodge/parry/pickup logic.
- Deterministic full-run E2E (`roguelike.spec.ts` test 4) and `tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll` remain the standing soak check.

## HUD, FX & audio hooks

- **HUD hints (`App.updateHudHints`, rebuilt only when the `data-key` changes):**
  - Cleared: `RUN TO EXIT` (`EXIT >>`, yellow, pulsing) + pickup prompt when in reach.
  - Fighting: base hints `Attack`, `Jump x2`, `Defend` + one priority tip: `GUARD BROKEN - RECOVER` > `CRIT SWEEP READY!` > pickup prompt (`PICK UP - <ITEM>` yellow, or `<REASON> - <ITEM>` red) > `THROW BOMB` (while holding a Chroma Bomb) > compact `Defend+A SUPERS · Defend+K ROLL · TAP Defend PARRY`.
  - Keys are live bindings (`actLabel`).
- **HUD bars:** HP, `MP n / 100` (fill turns cyan via `is-full` at ≥35 MP, flashes red on `noMp`), Guard Stagger bar, item slot (`ITEM SLOT` / `CHROMA BOMB`), Guard Badge pip, wave/room/Chroma, combo, boss bar + `PHASE 1/2` + boss poise bar.
- **Banner (`showBanner`, 1.65 s):** `WAVE n` + room type for non-boss waves; `STAGE CLEAR` + `RUN RIGHT TO THE EXIT >>` on roomClear (boss: `CURATOR DOWN` + same sub); `PHASE 2` on boss phase.
- **Events → SFX (`App.handleSimEvents`):** `hit` with kind `crit` → `crit`; `hit` finisher/heavy → `hit_finisher`/`hit_heavy`/`hit_light`; `guardHit` → `block`; `parry` → `parry` + rumble; `critStart` → `select`; `guardBreak` → `guard_break` + rumble; `guardRecover` → `ui_back`; `poiseBreak` → `poise_break` + rumble; `poiseHit`/`poiseRestore` silent (FX only); `exitOpen` → `exit_open`; `stageExit` → `select` + paper flash + stage wipe at finish; `roomClear` → `room_clear` + `unlock`; `pickup` → `pickup`; `pickupDrop` silent. All sounds are procedural Web Audio in `src/core/audio.ts` (new: `parry`, `crit`, `guard_break`, `poise_break`, `exit_open`).
- **Tag sheets:** `showItemSheet()` (4 items) and `showTagSheet()` (25 seals at 3× colour/silhouette/grayscale, 2× card, 1× chip) are dev/QA-only overlays exposed with `?test=1`.

## Input & UI navigation (`src/core/input.ts`)

- Actions: `left, right, up, down, attack, jump, defend, pause`; gamepad actions `attack, jump, defend, pause`.
- `InputFrame = { moveX, moveY, attack, jump, defend }`; attack/jump are edges, defend is held.
- `poll()` returns `{ frame, pause }`; `pause` from Esc, Start(9), or mapped Pause. `pollSystemPause()` polls Start while paused.
- `pollMenu()` returns edge-triggered `{ dir, confirm, back }` from D-pad / left stick (>0.6) / A(0) / B(1) for DOM menus; Start is left exclusively to pause handling so it never double-fires.
- App arrow-key handler and `handleMenuInput()` share `moveFocus()` / `activateFocused()` / `handleEscape()` for keyboard + gamepad menu navigation, including overlay close with Escape/B.
- Rebinding/profiles/conflict resolution/validation are unchanged in behavior; stored old profiles are sanitized into the new 8-key keyboard / 4-button pad shape.

## Known gaps for the next slice

- Training dummy room with live input history is not built yet; the rewritten Move List, pause command sheet and HUD priority hints cover command discovery.
- Utility items are per-room manual pickups; no run-level item inventory or Supply item offers, and a held Chroma Bomb does not carry into the next room.
- Tag effects are not yet fully re-themed around all mechanics; only dash→roll/MP references were migrated in the LF2 slice and Steady Drip was added for regen.
- Audio is still the v1 synth palette plus incremental cues (parry/crit/guard_break/poise_break/exit_open); no dedicated retro sound pass yet.
- Real-hardware controller feel (parry timing on a physical pad, trigger rebinds), human difficulty tuning and the automated QA/screenshot regeneration pass are still manual/separate.
- Performance work is intentionally deferred until the design is locked.
