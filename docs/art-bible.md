# NEON INK — Art Bible (Pixel / LF2-simple pass)

## Core idea

**“The city lost its color. Rin is here to spray it back.”**

NEON INK is now a **pixel-art, LF2-simple beat ’em up roguelike**. The reference is the clarity and speed of classic 2D beat ’em ups (especially *Little Fighter 2*), not their assets: three action buttons + directions, fast readable rounds, and discrete cartoon animation. All characters, moves, items, backdrops and names are original.

- **True pixel pipeline, no filters:** every sprite, icon and backdrop is rasterised by `src/game/pixelCore.ts` on logical pixel grids with hard primitives (no anti-aliasing, gradients or sub-pixel coordinates) and upscaled nearest-neighbour ×2. The game sits on a **640×360 art grid** displayed inside the 1280×720 stage.
- **Chunky and few colours:** 5–8 flat colours per fighter including one 1 px ink outline and one baked shade per material. No gloss, soft glow or dithered noise.
- **Silhouette first:** the seven approved identities from the previous pass are kept, then rebuilt as pixel sprites.
- **UI is part of the art:** Silkscreen bitmap type, 2–3 px borders, square corners, hard offset shadows, compact HUD cards.
- **Quiet screens, loud hits:** backdrops are flat and sparse; sparks/rings/numbers are chunky and short-lived.

## Pixel pipeline

| Layer | Logical grid | Output | Notes |
|---|---|---|---|
| Fighters | 72×80 px sprite canvas, ~45–73 px tall character | 144×160 texture at ×2 | 1 px auto outline (4-neighbour); origin bottom-centre at (0.5, 0.95) |
| Utility items | 16×16 px | 32×32 texture at ×2 | Shown in world, HUD item slot, Move List, item sheet |
| Arenas | 640×360 px | 1280×720 texture at ×2 | Drained + lit pair per district, baked at boot |
| FX | 2–20 px blocks | Phaser Graphics on 2 px grid | Square sparks, dotted rings, blocky arcs, flat bars |
| HUD / menus | DOM at 1280×720 | Pixel CSS + Silkscreen | Snap to 2 px visual rhythm |

- `PixBuf` in `src/game/pixelCore.ts` provides `rect`, `disc`, `ellipse`, `line`, `poly`, `outline`, `rotate90`, `mirrorX`, `toCanvas`.
- Fighters in `src/game/pixelChars.ts` are built from a tiny side-view skeleton: explicit foot targets with two-bone leg IK, FK arms, torso, head, and per-character props. Poses are selected per discrete animation frame — there are no smooth limb tweens.
- A pale-blue outline variant (`rim = true`) is baked for `down` and `getup` frames; `ActorView` alternates it with the ink-outlined frame to show knockdown invulnerability.

## Palette

| Role | Hex | Use |
|---|---|---|
| Stage / ink | `#070B16`, `#080C17`, `#0D1629`, `#111C36` | Stage, panels, outlines, HUD boxes |
| Paper | `#F4EAD6` | Headlines, primary buttons, HUD numbers |
| Muted | `#9AA7C4` | Secondary copy |
| Cyan | `#79D8F0` (Rin jacket `#58C3CE`) | Focus, MP, Chroma Wave, Chroma Bomb dash, Skirmish |
| Rose | `#E58FA8` (UI `#EB9CB5`) | HP, danger, Paint Carton, Ink Burst, Syndicate |
| Gold | `#F2D79A` | Chroma, rewards, Curator halo, combo, Paint Slam |
| Mint | `#A8DCC4` | Pickups/Guard Badge, Spitter, Neon Rusher, Flow palette |
| Amber / orange | `#F0B784` | Lantern light, boss sweep warnings |
| Red | `#E88A96` | Hurt, hostile telegraphs, denied MP flash |

District palettes (drained → lit) live in `src/game/backgrounds.ts`; HUD/UI tokens live in `src/pixel.css`.

## Typography

- **Silkscreen 400 / 700** (SIL OFL, `@fontsource/silkscreen`) drives the entire interface and in-canvas damage numbers/callouts. Sora and Manrope remain in the bundle as fallback but are no longer the visual voice.
- UI text is uppercase pixel type; long descriptions sit at 9.5–11 px with 1.6–1.8 line-height.
- Keyboard labels use ASCII (`LEFT`, `RIGHT`, `UP`, `DOWN`, `J`, `K`, `L`, `ESC`) where bitmap glyph coverage is unreliable; pixel arrows are not required.

## Fighters

Seven fighters, same identities as before, rebuilt as pixel sprites:

| Fighter | One-line definition | Pixel identity hooks |
|---|---|---|
| **Rin** (Street / Flow / Ink palettes) | Teal-jacketed street artist with top-knot, sand scarf, lead-hand stance | Bun + ponytail, single eye pixel, cream collar/hem, wrapped lead fist, trailing rear hand, sand scarf streaming on run |
| **Dull** | Squat square-hooded thug with a rose visor and heavy arms | Square hood block, rear peak, rose visor slit, dark face opening, huge gloves, short legs |
| **Rusher** | Lanky rose runner with a two-point crest and cyan visor | Swept-back two-spike crest, framed cyan visor, cyan zip/cuff/knee accent, wide sprinter lean |
| **Spitter** | Pointed-hood thrower with paper mask and huge tank | Teal pointed hood, paper mask with two mint eyes + slit mouth, diagonal strap, big mint tank with cap/band |
| **Gilded Dull** | Gold-armored brute with pauldrons, crest and gauntlets | Dull family + gold hood/crest, gold pauldrons (back darker), oversized gauntlet blocks, gold soles |
| **Neon Rusher** | Charcoal runner with mint crest, chevron and long scarf | Rusher family + charcoal hood, mint crest/visor/chevron, long mint scarf |
| **The Curator** | Tall plum-coated boss with halo, mask and giant roller | Gold pixel halo ring, tall hood, ivory mask with rose slit, split coat tails, oversized rose paint roller (weapon angle animates) |

**Rin style variants**
- **Street:** teal jacket, rose boots, cyan accents, sand scarf.
- **Flow:** mint jacket, cyan boots, pale mint scarf.
- **Ink:** rose jacket, charcoal boots with rose soles, gold collar, paper scarf.

**Animation set (`PixelAnim`)** — discrete frames at `PIXEL_ANIM_FRAMES`:
- Common: `idle` 4, `walk` 6, `run` 6, `jump` 1, `fall` 1, `land` 1, `hurt` 1, `launched` 1, `down` 2 (+ pale-blue rim alternates), `getup` 2 (+ rim), `ko` 1.
- Rin + style palettes: `flip` 4 (double jump somersault), `jab` 3, `cross` 3, `finisher` 3, `streak` 3, `dive` 2, `guard` 2, `roll` 4, `burst` 3, `wave` 3, `rising` 2, `slam` 3, `itemThrow` 2.
- Dull / Gilded: `swing` 3. Rusher / Neon Rusher: `streak` 3. Spitter: `throw` 3.
- Curator: `swing` 3, `bossSlam` 3, `bossCharge` 3, `bossRain` 3, `phase` 2.

Frame selection lives in `pickFrame` (`src/game/GameScene.ts`): attack frames follow real startup/active/recovery timings from `COMBAT_MOVES`; roll/flip frames step via `stateMs`/flip timer; an unavailable variant animation falls back safely to idle.

**Contact sheets and QA**
- `node tools/rig-sheet.mjs test-results/rig-sheet` captures all seven in idle, walk, run, attack, burst, jump, guard, roll, down, hurt, a pure silhouette row and 3× close-ups.
- Acceptance: every fighter must stay identifiable in `idle-silhouette.png`; props (scarf, tank, pauldrons, halo/roller) must not merge with the torso; run/attack/roll/down sheets must have no missing textures.

## Utility item icons (`src/game/pixelItems.ts`)

Design rules from icon-readability research: silhouette first, one distinct outer shape per item family, exaggerate one defining feature, rely on value contrast as well as hue, consistent 1 px ink outline, and test at native size, in grayscale and in pure silhouette.

| Item | Outer silhouette | Defining detail | Effect |
|---|---|---|---|
| **Ink Soda** | Tapered can | Paper label band with cyan droplet + rose stripe | +35 MP on pickup |
| **Paint Carton** | Gable-top carton | Paper roof ridge + paper heart stamp | +30 HP on pickup |
| **Chroma Bomb** | Round dark bomb + cap + fuse | Gold cap, curved paper fuse, spark, pink highlight | Stored in item slot; next Attack throws it: 20 dmg + knockdown, radius 70 |
| **Guard Badge** | Mint shield | Paper top edge + gold 5 px star | Absorbs next hit fully + 0.5 s invulnerability |

- All four are 16×16 logical px, shown at 32 px in world and HUD.
- `?test=1` → `__NEONINK__.showItemSheet()` renders the dev review sheet: **8× colour, 8× silhouette (black on paper), 8× grayscale, 32 px HUD**. Reviewed and accepted: can / gable carton / round bomb+fuse / shield are all nameable without labels.
- World pickups bob one 2 px step every 200 ms and cast a flat 24×6 shadow.

## Backdrops (`src/game/backgrounds.ts`)

Each district bakes a **drained** and a **lit** 640×360 bitmap (×2). When a room is cleared, `lit` cross-fades in and the drained base layer is hidden. Floors stay flat and low-contrast beneath the combat band (screen y ≈ 500–640).

| District | Landmark | Lit accents |
|---|---|---|
| **1 · Lantern Market** | Tiled-roof gate with pixel `LANTERN` sign and five hanging lanterns | Lantern cores/highlights, sign lettering, floor reflection bars, windows |
| **2 · Arcade Alley** | Wall neon strips + pixel `ARCADE` sign above two arcade cabinets with bright screens | Arcade screen glyphs, cyan/rose strips, marquee text, floor neon pools |
| **3 · Rooftop Marquee** | Huge marquee sign with pixel `INK` lettering, bulb rows, crown antenna, railing and big pixel moon | Marquee bulbs/text, moon craters, window lights, floor light pools |

- 5×7 bitmap glyphs for `LANTERN`, `ARCADE`, `INK` are defined in `backgrounds.ts` (`GLYPHS`).
- Stage rules: 3 sky bands, far stepped skyline, 2–3 near masses, one landmark, flat floor pattern (`lines`, `tile`, or `planks`), sparse 1 px stars.

## Combat readability & FX budget

- **Telegraphs:** flat rectangle fills + progress fill + 4 px outline; red melee, rose lanes/charges/slam, orange sweep. No soft vector rings.
- **Warnings:** timed blasts draw a flat rectangle frame + shrinking inner rectangle for enemy attacks; player blasts (bomb/puddle) use yellow/cyan fills.
- **Effects:** square sparks (sizes 2–10 px, pool cap 90), dotted rings made of 6–8 px blocks, blocky slash arcs made of 8 squares, solid bar projectiles, square orbiting pips. No gradients or circles for transient FX.
- **Damage numbers / callouts:** pooled Phaser Text in Silkscreen with 3 px ink stroke; numeric hits coalesce; command names (`INK BURST`, `CHROMA WAVE`, `DOUBLE JUMP`, `BLOCK`, `NEED 35 MP`, pickup labels) appear briefly near the fighter.
- **HUD:** compact top-left card (pixel portrait, HP bar, MP bar, item slot, Guard Badge pip), top-right card (wave, room type, Chroma), boss bar top-centre, persistent bottom-left key hints using live bindings, combo number at right.
- **Shadows:** hard 44×14 pixel blob scaled by fighter radius; shrinks/fades with jump height. No soft ellipses on characters.
- **Camera shake and rare soft full-screen flashes remain subtle and toggleable.**

## Interface system (`src/pixel.css`, loaded after `src/styles.css`)

- All panels are square-cornered dark cards (`#0D1629` / `#111C36`) with 2–3 px slate borders (`#2A3963` / `#4D5F96`) and hard 4–8 px offset shadows. No blur, no glass, no rounded corners.
- Buttons: Silkscreen 700 uppercase, paper fill on ink, 2 px dark border, hard shadow; hover shifts 2 px with a larger shadow, active presses in. Cards brighten/border instead of moving.
- Scanline overlay is a subtle 2 px CSS stripe on `#stage-fx` only.
- Focus: 3 px gold outline; arrow keys move focus through visible buttons on menus/pause/overlays; Enter clicks; gamepad D-pad/stick + A confirm + B back drive the same focus/click path (`InputManager.pollMenu()`).
- **Title:** pixel Lantern Market showcase + 2× Rin; kicker, wordmark, primary Run button, Move List, Hideout, Options, stats line.
- **HUD:** layout described above; hints do not auto-fade so super/roll commands stay discoverable.
- **Move List overlay:** titled `MOVE LIST & HOW TO PLAY`; live-binding command rows + four utility item cards; opened from Title or Options/Pause.
- **Pause sheet:** two-column `PAUSED` panel — Resume / Options / Abandon plus compact live command reference.
- **Other screens:** Style select, Hideout, Map, Reward, Supply, Refuge, Results and Settings keep their flow and selectors, restyled as pixel cards/chips/pills; map highlights the available room with cyan border + inset bar.

## Out of scope for this pass

- Pictogram Ink Tag icons (24) are still archetype-coloured 2-letter stamp tiles; utility items received the full icon treatment first.
- Hand-authored Aseprite frame sheets, extra fighters beyond the three style palettes, extra music, touch controls and performance optimisation remain later work.
