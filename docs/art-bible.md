# NEON INK — Art Bible (Pixel / LF2-simple pass, 80×80 cells & Ink Tag seals)

## Core idea

**“The city lost its color. Rin is here to spray it back.”**

NEON INK is a **pixel-art, LF2-simple beat ’em up roguelike**. The reference is the clarity and speed of classic 2D beat ’em ups (especially *Little Fighter 2*), not their assets: three action buttons + directions, fast readable rounds, and discrete cartoon animation. All characters, moves, items, tag seals, backdrops and names are original.

- **True pixel pipeline, no filters:** every sprite, icon, tag seal and backdrop is rasterised by `src/game/pixelCore.ts` on logical pixel grids with hard primitives (no anti-aliasing, gradients or sub-pixel coordinates) and upscaled nearest-neighbour ×2 (`PX = 2`). The game sits on a **640×360 art grid** displayed inside the 1280×720 stage.
- **Chunky and few colours:** flat palettes per fighter with one 1 px ink outline and one baked shade per material. No gloss, soft glow or dithered noise.
- **Silhouette first:** the seven approved identities are kept and rebuilt as 80×80 LF2-style cells; every enemy has its own proportions, prop and attack silhouette — no palette-swap enemies.
- **UI is part of the art:** Silkscreen bitmap type, 2–3 px borders, square corners, hard offset shadows, compact HUD cards, 24×24 Ink Tag seals.
- **Quiet screens, loud hits:** backdrops are flat and sparse; sparks/rings/numbers are chunky and short-lived.

## Pixel pipeline

| Layer | Logical grid | Output | Notes |
|---|---|---|---|
| Fighters | **80×80 px cell** (79×79 usable art) | 160×160 texture at ×2 | 1 px transparent safety border enforced on every frame; 1 px ink outline inside it; shared ground anchor (40, 77); origin `(0.5, 77/80)` |
| Ink Tag seals | **24×24 px** | 48×48 (2×) cards, 24×24 (1×) chips; 3× review | 2 px rarity border, archetype plate, 1 px ink outline, unique pictogram |
| Utility items | 16×16 px | 32×32 texture at ×2 | World item, HUD item slot, Move List, item sheet |
| Arenas | 640×360 px | 1280×720 texture at ×2 | Drained + lit pair per district, baked at boot |
| FX | 2–20 px blocks | Phaser Graphics on a 2 px grid | Square sparks, dotted rings, blocky arcs, flat bars |
| HUD / menus | DOM at 1280×720 | Pixel CSS + Silkscreen | Snap to 2 px visual rhythm |

### LF2-style 80×80 cell standard (`src/game/pixelChars.ts`)

- **Constants:** `PIXEL_W = 80`, `PIXEL_H = 80`, `PIXEL_GX = 40`, `PIXEL_GY = 77`, `PIXEL_ORIGIN_Y = PIXEL_GY / PIXEL_H` (= 0.9625). The display origin is `(0.5, PIXEL_ORIGIN_Y)`.
- **79×79 usable sprite area inside an 80×80 cell with a 1 px transparent safety border.** `enforceCellBorder()` clears the outermost 1 px ring of every rendered frame (after `flip`/`roll` rotation), so cells can sit edge-to-edge on a sprite sheet without bleeding and nothing ever touches the cell edge.
- **Export:** each logical cell is exported at `PX = 2` with nearest-neighbour scaling → a 160×160 stage texture (`px_<variant>_<anim>_<frame>[_rim]`). No anti-aliasing, no gradients, hard palette, 1 px outline (`#080C17`-family ink); `down`/`getup` frames get a pale-blue rim outline variant.
- **Ground anchor:** every frame is a cell on the shared ground anchor `(PIXEL_GX, PIXEL_GY)` = (40, 77); the feet baseline of all fighters sits on the same row so sprites line up when swapped on a sheet.
- **Facing:** sprites are drawn right-facing and flipped in the engine (`setFlipX(true)` when facing left).
- **Baked at boot:** `ensurePixelArt(scene)` bakes every frame of every animation in `animsForVariant(variant)` plus `px_shadow` and `px_glint`. HUD portraits crop Rin's mirrored idle cell.
- **Code-generated correctness guard:** `tests/unit/pixel-art.test.ts` renders every frame of every variant and asserts: 80×80 size, fully transparent 1 px border, non-empty interior (more than 40 opaque pixels), 7 distinct idle silhouettes, all 9 `SPRITE_VARIANTS` unique, and an attack/break/spawn set per enemy.

`PixBuf` in `src/game/pixelCore.ts` provides `rect`, `disc`, `ellipse`, `line`, `poly`, `outline`, `rotate90`, `mirrorX`, `toCanvas`. Fighters in `pixelChars.ts` are built from a compact side-view skeleton (explicit foot targets with two-bone leg IK, FK arms, torso, head, per-character props); poses are selected per discrete animation frame — there are no smooth limb tweens. A pale-blue outline variant (`rim = true`) is baked for `down` and `getup` frames; `ActorView` alternates it with the ink-outlined frame to show knockdown invulnerability.

## Palette

| Role | Hex | Use |
|---|---|---|
| Stage / ink | `#070B16`, `#080C17`, `#0D1629`, `#111C36` | Stage, panels, outlines, HUD boxes |
| Paper | `#F4EAD6` / `#F1ECE2` | Headlines, primary buttons, HUD numbers, rim highlight |
| Muted | `#9AA7C4` | Secondary copy |
| Cyan | `#79D8F0` / `#9CE6FF` (Rin jacket `#58C3CE`) | Focus, MP, Chroma Wave, common tag border, poise bar, Skirmish |
| Rose | `#E58FA8` / `#EB9CB5` | HP, danger, Paint Carton, Ink Burst, epic tag border, Syndicate, Curator roller |
| Gold | `#F2D79A` | Chroma, rewards, rare tag border, Curator halo, combo, Paint Slam, parry/crit/exit accents |
| Mint | `#A8DCC4` | Pickups/Guard Badge, Spitter tank, Neon Rusher scarf/blade, Flow palette |
| Amber / orange | `#F0B784` | Lantern light, boss sweep warnings, Fists plate line |
| Red | `#E88A96` | Hurt, hostile telegraphs, denied MP flash, blocked pickup hint, guard-break danger |

District palettes (drained → lit) live in `src/game/backgrounds.ts`; HUD/UI tokens live in `src/pixel.css`; tag-seal inks live in `src/game/pixelTags.ts` (`C`).

## Typography

- **Silkscreen 400 / 700** (SIL OFL, `@fontsource/silkscreen`) drives the entire interface and in-canvas damage numbers/callouts. Sora and Manrope remain in the bundle as fallback but are no longer the visual voice.
- UI text is uppercase pixel type; long descriptions sit at compact sizes with 1.6–1.8 line-height. The rewritten Move List fits 720p with 10 move rows and the utility item cards in the left column.
- Keyboard labels use ASCII (`LEFT`, `RIGHT`, `UP`, `DOWN`, `J`, `K`, `L`, `ESC`, `>`, `-`, `x`) where bitmap glyph coverage is unreliable; pixel arrows are not required.

## Fighters (7 identities + props, 9 sprite variants)

`SPRITE_VARIANTS = ['rin', 'rin_flow', 'rin_ink', 'dull', 'rusher', 'spitter', 'gilded', 'neon_rusher', 'curator']` — three Rin palettes plus six enemies.

| Fighter | Identity | Pixel hooks & signature prop | Attack read | Hit reaction |
|---|---|---|---|---|
| **Rin** (Street / Flow / Ink palettes) | Teal-jacketed street artist with top-knot, sand scarf, lead-hand stance | Bun + short ponytail, single eye pixel, cream collar/hem, wrapped lead fist, trailing rear hand, scarf streaming on run | Jab / Cross / Finisher, Streak, Dive Kick, Crit Sweep (5-frame gold spin) | `hurt`; `guardBroken` 3-frame off-balance stagger |
| **Dull** | Squat hooded bruiser with **paint-can mallet** | Square hood block, rear peak, rose visor slit, huge gloves, short legs, dented metal can mallet (`drawCanMallet`) with paint label band and drip | Slow overhead two-handed mallet swing (`swing` 3 frames: wind-up high, downward smash, settle) | Responsive flinch (no poise) |
| **Rusher** | Wiry rose sprinter with **forearm blade** | Swept-back two-spike crest, framed cyan visor, cyan zip/cuff/knee accent, wide sprinter lean, short bracer blade bolted to the forearm (`drawArmBlade(..., false)`) | Low shoulder-first lunge (`streak` 3 frames, almost horizontal) | Responsive flinch (no poise) |
| **Spitter** | Hunched masked lobber with **tank + hose** | Teal pointed hood, paper mask with two mint eyes + slit mouth, diagonal strap, big mint back tank (`drawTank`), hose snaking from tank to mask (`drawHose`) | Underhand lob (`throw` 3 frames, arm scoops low then flings up, tank recoil) | Responsive flinch (no poise) |
| **Gilded Dull** (elite) | Armoured brute with **short heavy cape** | Dull family + gold hood/crest, big layered pauldrons and oversized gauntlet blocks, short gold-trimmed cape (`drawCape`), gold soles | Short two-fist ground slam (`swing` 3 frames: both arms raised, slam crouch, recover) — deliberately different from Dull's overhead mallet | **Poise break** → dedicated `broken` daze frames |
| **Neon Rusher** (elite) | Tall ribbon-scarf duelist with **long neon blade** | Charcoal hood, mint crest/visor, chest chevron, long mint ribbon scarf (`scarfLen 13`), long neon blade from hand (`drawArmBlade(..., true)`) with hilt and highlight | Upright cross-body cross slash (`streak` 3 frames: draw-back, cross slash, follow-through) | **Poise break** → `broken` frames |
| **The Curator** (boss) | Towering plum-coated boss with halo, coat and giant roller | Gold pixel halo ring (`drawHalo`), tall hood, ivory mask with rose slit, split coat tails (`drawCoatTails`), oversized rose paint roller on a gold-ferruled handle (`drawRoller`), tall torso/legs | `swing` (roller sweep), `bossSlam`, `bossCharge`, `bossRain`, `phase` (2 frames) | **Poise break** → `broken` frames; phase transition cancels stagger and refortifies poise |

**Rin style variants**
- **Street:** teal jacket, rose boots, cyan accents, sand scarf.
- **Flow:** mint jacket, cyan boots, pale mint scarf.
- **Ink:** rose jacket, charcoal boots with rose soles, gold collar, paper scarf.

**Enemy rebuild rule:** every enemy owns its attack and break frames (Dull = mallet swing, Rusher = shoulder lunge + short blade, Spitter = tank/hose underhand lob, Gilded = cape + two-fist slam, Neon Rusher = long blade cross slash, Curator = halo/coat/roller + boss moves). Regular Dull/Rusher/Spitter keep responsive flinch; only Gilded, Neon Rusher and Curator use poise and the `broken` animation.

## Animation set (`PixelAnim`)

Discrete frames at `PIXEL_ANIM_FRAMES`:

| Group | Animations (frames) |
|---|---|
| Common to all 9 variants | `idle` 4, `walk` 6, `run` 6, `jump` 1, `fall` 1, `land` 1, **`spawn` 3**, `pickup` 4, `hurt` 1, `launched` 1, `down` 2 (+ pale-blue rim alternate), `getup` 2 (+ rim), `ko` 1 |
| Rin + style palettes only | `flip` 4 (double jump), `jab` 3, `cross` 3, `finisher` 3, `streak` 3, `dive` 2, `guard` 2, `roll` 4, **`parry` 2**, **`crit` 5**, **`guardBroken` 3**, `burst` 3, `wave` 3, `rising` 2, `slam` 3, `itemThrow` 2 |
| Dull / Rusher / Spitter | `guardBroken` 3 + `swing` 3 (Dull), `streak` 3 (Rusher), `throw` 3 (Spitter) |
| Gilded / Neon Rusher | `guardBroken` 3, **`broken` 2** + `swing` 3 (Gilded), `streak` 3 (Neon Rusher) |
| The Curator | `guardBroken` 3, **`broken` 2**, `swing` 3, `bossSlam` 3, `bossCharge` 3, `bossRain` 3, `phase` 2 |

**New in the exit & mechanics pass**
- `spawn` 3 — materialise out of a low ink pool (used for the sim's `spawn` state).
- `parry` 2 — crisp front-forearm deflect, body compact behind it (shown for 240 ms on a Perfect Parry).
- `crit` 5 — Crit Sweep spin/arc, stepped across the full 540 ms move by total-duration ratio.
- `pickup` 4 — crouch, reach down, rise with the item (180 ms).
- `guardBroken` 3 — off-balance, arms flung wide, guard blown open (1200 ms, 3-frame progress).
- `broken` 2 — dazed one-knee kneel for strong enemies whose poise is broken (`hurt` with `poiseMax > 0 && poise <= 0`).

Frame selection lives in `pickFrame` (`src/game/GameScene.ts`): state/timing driven (`timeMs`, `stateMs`, `attackT` + `COMBAT_MOVES` startup/active/recovery, `parryMs`, flip timer). Unavailable variant animations fall back safely (non-Rin variants never receive Rin-only states); enemy `streak`/`swing` labels reuse shared anim names but render different pose code per variant. `rigLineup`/`LineupState` exposes: `idle | move | run | attack | burst | jump | guard | roll | pickup | parry | crit | guardBroken | broken | spawn | hurt | down | getup`.

**Contact sheets and QA**
- `node tools/rig-sheet.mjs test-results/rig-sheet` captures the seven fighters across 17 state sheets (`idle`, `move`, `run`, `attack`, `burst`, `jump`, `guard`, `roll`, `pickup`, `parry`, `crit`, `guardBroken`, `broken`, `spawn`, `hurt`, `down`, `getup`), a pure silhouette sheet and 3× close-ups (re-run after any pixel/pose change; the close-ups and the title showcase use the same baked 80×80 cells).
- `node tools/pixel-qa.mjs test-results/pixel-qa` is the gameplay/mechanics screenshot + self-check pass, including tag-sheet and item-sheet captures (`showTagSheet()` / `showItemSheet()`).
- Acceptance: every fighter must stay identifiable in the silhouette sheet; props (mallet, forearm/long blade, tank+hose, cape, scarves, halo/coat/roller) must not merge with the torso; each enemy's attack/break frames must read differently; no missing textures; none of the 1 px cell borders may be touched (unit test enforces this).
- `tests/unit/pixel-art.test.ts` (4 tests) is the automated acceptance gate for cell size, 1 px transparent border, interior coverage, silhouette/variant uniqueness, enemy attack/break/spawn distinctness and the 25 tag seals.

## 25 Ink Tag seals (`src/game/pixelTags.ts`)

Every Ink Tag is drawn as a **paint seal / tag plate**: **24×24 logical px** (`TAG_ICON_SIZE = 24`), exported at integer scales with no anti-aliasing.

| Layer | Rule |
|---|---|
| Archetype plate shape | **Fists** = chamfered octagon, **Flow** = circle with a small speed notch, **Ink** = clipped-corner tag plate with punched eyelet, **Grit** = shield |
| Rarity border | 2 px ring just inside the plate edge: **common = cyan** (`#9ce6ff`), **rare = gold** (`#f2d79a`), **epic = rose** (`#eb9cb5`) |
| Plate fill | Dark archetype-specific plate (plum-brown for Fists, deep teal for Flow, navy for Ink, olive-brown for Grit) with a subtle inner top highlight |
| Outline | 1 px ink outline (`#080c17`) applied to the whole composed icon via `buf.outline()` |
| Pictogram | One unique flat-colour symbol per tag describing its rule, not its initials; 3–5 colour palettes; readable at 1× (24 px) and in grayscale/silhouette |

- **API:** `drawTagIcon(id)` returns a cached 24×24 `PixBuf`; `tagIconDataUrl(id, scale = 2)` returns a cached PNG data URL (`2× = 48 px` for cards, `1× = 24 px` for chips); `allTagIconIds()` returns the 25 tag ids (`Object.keys(TAG_BY_ID)`, one icon per tag including Steady Drip).
- **Where used:** reward and shop cards (`tagCardHtml`, 2× icon), shop offer icons, Hideout tag-unlock icon (2×), and small pills on map, reward-owned list and results (`miniTagHtml`, 1× icon).
- **Contact sheet:** `?test=1` → `__NEONINK__.showTagSheet()` renders all 25 cards with **3× colour, 3× silhouette, 3× grayscale, 2× card icon and 1× chip icon**, rarity border, archetype + rarity label and description.
- **Guard:** `tests/unit/pixel-art.test.ts` asserts one 24×24 icon per tag (25), all 25 hashes unique, interior coverage >180 opaque pixels, and that Steady Drip's seal differs from Overflow and Quick Dry (no letter tiles, no duplicates).

## Utility item icons (`src/game/pixelItems.ts`)

Design rules: silhouette first, one distinct outer shape per item family, exaggerate one defining feature, rely on value contrast as well as hue, consistent 1 px ink outline, and test at native size, in grayscale and in pure silhouette.

| Item | Outer silhouette | Defining detail | Effect (picked up with Attack) |
|---|---|---|---|
| **Ink Soda** | Tapered can | Paper label band with cyan droplet + rose stripe | +35 MP (blocked if `MP FULL`) |
| **Paint Carton** | Gable-top carton | Paper roof ridge + paper heart stamp | +30 HP (blocked if `HP FULL`) |
| **Chroma Bomb** | Round dark bomb + cap + fuse | Gold cap, curved paper fuse, spark, pink highlight | Stored in the one item slot; next Attack throws it: 20 dmg + knockdown, radius 70 (blocked if `SLOT FULL`) |
| **Guard Badge** | Mint shield | Paper top edge + gold 5 px star | Absorbs next unguarded hit fully + 0.5 s invulnerability (blocked if `BADGE READY`) |

- All four are 16×16 logical px, shown at 32 px in world and HUD.
- `?test=1` → `__NEONINK__.showItemSheet()` renders the dev review sheet: **8× colour, 8× silhouette (black on paper), 8× grayscale, 32 px HUD**.
- World pickups bob one 2 px step every 200 ms and cast a flat 24×6 shadow. Items are never collected on contact: the landed item Attack would pick up gets pulsing **corner brackets** — **yellow** when usable, **red** when blocked, paper-white when out of reach — and the HUD shows the matching prompt/reason.

## Backdrops (`src/game/backgrounds.ts`)

Each district bakes a **drained** and a **lit** 640×360 bitmap (×2). When a room is cleared, `lit` cross-fades in and the drained base layer is hidden. Floors stay flat and low-contrast beneath the combat band (screen y ≈ 500–640).

| District | Landmark | Lit accents |
|---|---|---|
| **1 · Lantern Market** | Tiled-roof gate with pixel `LANTERN` sign and five hanging lanterns | Lantern cores/highlights, sign lettering, floor reflection bars, windows |
| **2 · Arcade Alley** | Wall neon strips + pixel `ARCADE` sign above two arcade cabinets with bright screens | Arcade screen glyphs, cyan/rose strips, marquee text, floor neon pools |
| **3 · Rooftop Marquee** | Huge marquee sign with pixel `INK` lettering, bulb rows, crown antenna, railing and big pixel moon | Marquee bulbs/text, moon craters, window lights, floor light pools |

- 5×7 bitmap glyphs for `LANTERN`, `ARCADE`, `INK` are defined in `backgrounds.ts` (`GLYPHS`).
- Stage rules: 3 sky bands, far stepped skyline, 2–3 near masses, one landmark, flat floor pattern (`lines`, `tile`, or `planks`), sparse 1 px stars.
- The cleared arena keeps the lit backdrop while the **exit gate** on the far right switches from a slate locked shutter to a cyan/yellow lit doorway with forward chevrons.

## Combat readability & FX budget

- **Telegraphs:** flat rectangle fills + progress fill + 4 px outline; red melee, rose lanes/charges/slam, orange sweep. No soft vector rings.
- **Warnings:** timed blasts draw a flat rectangle frame + shrinking inner rectangle for enemy attacks; player blasts (bomb/puddle) use yellow/cyan fills.
- **Effects:** square sparks (sizes 2–10 px, pool cap 90), dotted rings made of 6–8 px blocks, blocky slash arcs made of 8 squares, solid bar projectiles, square orbiting pips. No gradients or circles for transient FX.
- **Parry / Crit / Guard Break reads:**
  - Perfect Parry: yellow/paper/cyan sparks, two expanding yellow + paper rings, floater `PARRY!`, small yellow screen flash, 60 px shake.
  - Crit Sweep: `CRIT SWEEP` floater at start; on hit three expanding rings (gold outer `CRIT_RADIUS + 18`, paper mid, rose-pink inner), 14 gold/paper/pink sparks, yellow flash, strong 150 ms shake; a pulsing gold bracket under Rin during the 600 ms crit window.
  - Guard Break: cyan/red/paper sparks, red ring, `GUARD BREAK!` floater, red flash, shake.
  - Poise: absorbed hits emit only a tiny square "clink" spark; poise break draws an enemy-coloured ring + `BREAK!` floater + shake; restore draws a soft enemy-coloured ring.
- **Exit gate & HUD reads:** right-hand gate drawn in `GameScene.drawExitGate()` with a `LOCKED` / `EXIT >>` canvas label, pulsing gold once live, chevrons and a threshold lane at `EXIT_TRIGGER_X`; `STAGE CLEAR` banner with `RUN RIGHT TO THE EXIT >>`; 0.44 s 7-step pixel wipe on leaving.
- **Poise & stagger bars:** elite/boss strong enemies get a `POISE` bar under their HP bar — cyan while breakable, pulsing paper/slate while fortified, empty when broken. The boss DOM bar shows `POISE`, `POISE LOCKED` (striped paper fill) or `POISE BROKEN` (empty, yellow border). Rin's HUD stagger bar is hidden unless guarding/staggered, fills gold, and turns red at ≥70 or when broken.
- **Damage numbers / callouts:** pooled Phaser Text in Silkscreen with 3 px ink stroke; numeric hits coalesce; command names (`INK BURST`, `CHROMA WAVE`, `DOUBLE JUMP`, `BLOCK`, `PARRY!`, `CRIT SWEEP`, `GUARD BREAK!`, `BREAK!`, `NEED 35 MP`, pickup labels) appear briefly near the fighter.
- **HUD:** compact top-left card (pixel portrait, HP bar, MP bar, Guard Stagger bar, item slot, Guard Badge pip), top-right card (wave, room type, Chroma), boss bar + poise bar top-centre, persistent bottom-left context hints using live bindings, combo number at right.
- **Shadows:** hard 44×14 pixel blob scaled by fighter radius; shrinks/fades with jump height. No soft ellipses on characters.
- **Camera shake and rare soft full-screen flashes remain subtle and toggleable.**

## Interface system (`src/pixel.css`, loaded after `src/styles.css`)

- All panels are square-cornered dark cards (`#0D1629` / `#111C36`) with 2–3 px slate borders (`#2A3963` / `#4D5F96`) and hard 4–8 px offset shadows. No blur, no glass, no rounded corners.
- Buttons: Silkscreen 700 uppercase, paper fill on ink, 2 px dark border, hard shadow; hover shifts 2 px with a larger shadow, active presses in. Cards brighten/border instead of moving.
- Scanline overlay is a subtle 2 px CSS stripe on `#stage-fx` only.
- Focus: 3 px gold outline; arrow keys move focus through visible buttons on menus/pause/overlays; Enter clicks; gamepad D-pad/stick + A confirm + B back drive the same focus/click path (`InputManager.pollMenu()`).
- **Title:** pixel Lantern Market showcase + Rin's 80×80 cell at 2× extra scale (4× logical pixels on the 1280×720 stage); kicker, wordmark, primary Run button, Move List, Hideout, Options, stats line.
- **Hints (priority order):** when cleared → `RUN TO EXIT` (`EXIT >>`, yellow pulsing) + pickup prompt; in combat → `GUARD BROKEN - RECOVER` > `CRIT SWEEP READY!` > pickup prompt (yellow `PICK UP` / red blocked reason) > `THROW BOMB` > compact default (`Attack`, `Jump x2`, `Defend` + `Defend+A SUPERS · Defend+K ROLL · TAP Defend PARRY`). Hints do not auto-fade.
- **Move List overlay (`MOVE LIST & HOW TO PLAY`):** rewritten for the slice — left column: The Run, Run/Jump & the Exit, utility item cards (pressed with Attack near an item); right column: 10 live-binding move rows (Attack/combo/pickup, Jump, Defend/Guard, Perfect Parry, Crit Sweep, Evade Roll, Ink Burst, Chroma Wave, Rising Ink, Paint Slam); bottom note covers MP/regen, Steady Drip, stagger/guard break, parry→crit, strong-enemy poise, wake-up rule and Chroma Bomb. Compacted to fit 720p. Opened from Title or Options/Pause.
- **Pause sheet:** two-column `PAUSED` panel — Resume / Options / Abandon plus compact live command reference generated from the same move rows.
- **Other screens:** Style select, Hideout, Map, Reward, Supply, Refuge, Results and Settings keep their flow and selectors, restyled as pixel cards/chips/pills; Ink Tag icons replace letter stamps on reward/shop/map/results/Hideout; map highlights the available room with cyan border + inset bar.
- **Stage wipe:** `#stage-wipe` (z-index 58, pointer-events none) plays a 0.44 s stepped (7-step) pixel-block wipe when Rin crosses the exit gate.

## Out of scope for this pass

- Hand-authored Aseprite frame sheets, extra fighters beyond the three style palettes, extra music, touch controls and performance optimisation remain later work.
- QA contact sheets and `docs/screenshots/*.png` are regenerated by the separate QA tooling pass; regenerate before publishing.
