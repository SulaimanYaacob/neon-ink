# NEON INK — Art Bible (Pixel / LF2-simple pass, 80×80 cells & Ink Tag seals)

> **Current direction (dark-fantasy rework, Slice A):** the chibi bright-neon designs below are superseded by the dark-fantasy gothic rework. Rin is now the male **Inkbound Exile** — a lean wandering exorcist in a tattered charcoal hooded mantle, arm wraps and oxblood sash with **one oversized cursed neon-ink gauntlet on the lead fist** (white-cyan core + cyan halo; Flow = ghost-green glow, Ink = blood-rose glow), ~88 px tall (~4 heads), muted palette, one signature detail. Enemies are muted dark-fantasy redesigns with class-coloured accents and action-first silhouettes: Dull = tomb-bell penitent brute with an iron reliquary-censer mallet (92 px); Rusher = bandaged flagellant speedster with a forearm cleaver (98 px); Spitter = tiny plague-mask censer acolyte with a verdigris tank + hose (92 px); Gilded = cathedral-plate executioner with tarnished gold/steel, piston gauntlets and violet cape (108 px); Neon Rusher = tall blade-saint duellist in an indigo coat, wide-brim hat, forked scarf and ghostly energy blade (112 px); Curator = colossal anti-saint with golden halo, ivory mask, hunched violet coat mass and giant roller (140 px). Champion/endless palette variants: `warden_iron` (ashen-crimson Warden of Iron, 110 px), `warden_sparks` (ember-ash Warden of Sparks, 114 px), `curator_ascendant` (ashen-bone/ember Ascendant Curator, 142 px). **Guard stance set:** `guardRaise` 2 (gauntlet snaps across chest/chin, off-hand braces), `guard` 2 (braced loop with soft ward glow), `guardHit` 2 (block recoil), `parry` 2, `guardBroken` 3. New enemy anims: `ram`, `rip`, `whip`, `stomp`, `crescent`, `backhand`, `wardenToll`, `sparkFlurry` (see `src/game/art/types.ts`). Pixel FX keep class colours vivid: normal amber/paper, PURPLE violet, RED hot ember-red, YELLOW gold. Backdrops: 4 gothic districts × drained/lit = 8 (Lantern Market = candle-lit cathedral market lane; Arcade Alley = ossuary arcade vaults; Rooftop Marquee = blood-moon cathedral roof; The Reliquary = vaulted crypt-basilica). Tag seals and item icons are restyled as dark reliquary plates while keeping their pictograms. **Endless Depths (Slice B) FX:** pixel Ember motes hover beside Rin's lead gauntlet (up to the Ember Ward cap), the Cinder Pact lights the gauntlet with ember pigment + rising motes and a pulsing ready sigil until the first blocked hit bursts (`CINDER PACT` ring 132 px in ember/gold/paper), the Ember Nova draws ink-rose + ember-gold rings at the exact blast radius (`150 + 22·(embers-1)`) with a dense ember/gold/paper spark field and `EMBER NOVA xN` floater, and Grave Tithe draws rose/bone wisps + a `+N` floater. All new FX are hard-edged Graphics rects/dots (no gradients), respect `reducedFx` (fewer sparks, dimmer flash, lighter shake; radii unchanged) and keep the one-pixel ink-outline language. `docs/art-bible.md` sections below remain as historical detail for the earlier chibi pass and pixel/cell mechanics; the cell standard (80×80, 1 px border, 2× nearest) is unchanged.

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
- **Code-generated correctness guard:** `tests/unit/pixel-art.test.ts` renders every frame of every variant and asserts: 80×80 size, fully transparent 1 px border, non-empty interior (more than 40 opaque pixels), 7 distinct idle silhouettes, all 9 `SPRITE_VARIANTS` unique, every variant ships the full core + kit animation set and a distinct 6-frame death sequence, head crops are non-empty, and heights are tiered (Curator tallest).

`PixBuf` in `src/game/pixelCore.ts` provides `rect`, `disc`, `ellipse`, `line`, `poly`, `outline`, `rotate90`, `mirrorX`, `toCanvas`. Since the character rework pass, each fighter is drawn by its own module under `src/game/art/` using flat rotated pixel primitives, parametric limb IK (`twoBoneIK`) and hand-authored per-frame anchors/props — still discrete hard-pixel frames with no smooth limb tweens. `enforceCellBorder()` runs on every frame returned by `renderCharacterFrame`. A pale-blue outline variant (`rim = true`) is baked for `down` and `getup` frames; `ActorView` alternates it with the ink-outlined frame to show knockdown invulnerability.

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

## Fighters (7 identities + props, 9 sprite variants) — current pass

Every fighter is now a ground-up **LF2-style chibi brawler** (3–4 heads tall, oversized head/hands/feet, bold 1 px ink outline, flat 4–6 colour palettes) rasterised per frame through `PixBuf`. Each variant has its own hand-built rig and pose library inside its own module under `src/game/art/` (`types.ts` is the frozen contract, `kit.ts` holds shared helpers: two-bone IK, `drawEye`, `drawBoot`, `drawFist`, etc.). `src/game/pixelChars.ts` is a thin registry (module imports, `animsForVariant`, `pixelTextureKey`, `headTextureKey`, `renderCharacterFrame`, `headCrop`, `ensurePixelArt`, `portraitDataUrl`, `headIconDataUrl`).

`SPRITE_VARIANTS = ['rin', 'rin_flow', 'rin_ink', 'dull', 'rusher', 'spitter', 'gilded', 'neon_rusher', 'curator']` — three Rin palettes plus six enemies. Display heights (`PIXEL_HEIGHT`, px on the 2× stage): Rin 100, Dull 96, Rusher 104, Spitter 96, Gilded 112, Neon Rusher 116, Curator 144.

| Fighter | Identity & silhouette | Palette / props | Kit animations | Read |
|---|---|---|---|---|
| **Rin** (Street / Flow / Ink) | **Neon Courier brawler** — ~63 logical px, big head (~24 px), huge wrapped fists and chunky high-tops, high ponytail + long ribbon scarf, oversized headphones, paint canister on hip/back, oversized bomber with ribbed hem/zip/chest badge/varsity sleeve stripes | Street: teal/cyan jacket, rose-pink boots, cream shearling collar + scarf. Flow: mint/cyan jacket, deeper blue boots, very light mint scarf, sportier trim. Ink: rose/magenta jacket, gold/cream collar + scarf, indigo pants/boots with gold soles, gold hair streak | `flip` 4, `jab` 3, `cross` 3, `finisher` 4, `streak` 4, `dive` 2, `guard` 2, `parry` 2, `roll` 4, `guardBroken` 3, `pickup` 4, `burst` 4, `wave` 3, `rising` 2, `slam` 4, `itemThrow` 2, `crit` 5 | Expressions: normal, shout, strain, hurt, shock, KO (X eyes). Scarf/ponytail phase-animated tails; baked accent stars on contact frames |
| **Dull** | **Squat lineman brute** — tiny square hood with glowing pink visor slit, huge rounded shoulder pads/forearms, short thick legs in steel-toed boots, no neck; carries a gigantic **rectangular paint-can mallet** (slate/steel can, pink label band, cyan rim + drip, dark handle) | Slate-blue jacket/pads, lifted slate highlights, steel can/boots, pink label/visor/soles, cyan rim drip | `swing` 3 (slow overhead mallet), `canCrusher` 5 (RED overhead windup → huge slam → recover) | Armoured-yet-flinchy brute; Can Crusher fills the cell with the mallet head |
| **Rusher** | **Lanky rubber-limbed speedster** — very long thin arms/legs, oversized fists and winged cleats, swept-back hot-pink mohawk crest, short cleaver strapped to the lead forearm; always leaning forward | Hot-pink crest/top, dark-indigo pants, cyan knee pads/wrist wraps/soles, skin tones | `streak` 4 (dash slash), `slideSweep` 4 (YELLOW low skid with lead leg extended, blade trailing) | Low, horizontal, springy; Slide Sweep silhouette is half-height |
| **Spitter** | **Tiny hunched loner dwarfed by gear** — body buried under a huge pale paper/plague **mask** (big dark eye holes, breather grille) and a massive teal **tank backpack** (brass valve wheel, gauge, hoops, glowing purple fluid window); long dark ribbed **hose** loops to the mask; oversized yellow rubber gloves/boots | Teal coat/tank, pale mask, brass/steel fittings, purple fluid, yellow gloves | `throw` 3 (normal underhand lob with tank recoil), `geyser` 5 (PURPLE crouch/vent → slam tank/glove down → recover) | Silhouette is mask + tank; tiny legs stay planted |
| **Gilded** (elite) | **Top-heavy armoured wall** — no visible neck; tiny gold helm with rose visor slit squeezed between massive asymmetric **pauldrons**, broad plated chest, oversized **piston gauntlets**, short thick legs, heavy dark-violet gold-trimmed **cape** | Gold/brass plates, brown leather straps, violet cape, rose visor, cyan/rose accents | `swing` 3 (two-fist piston punch/slam), `faultLine` 5 (RED both gauntlets raised → full-body ground slam with wide stance), `broken` 2 (dazed kneel, shoulders/cape slumped) | Widest shoulders in the roster; slow, planted |
| **Neon Rusher** (elite) | **Tall sleek showman duelist** — chibi head, long indigo **coat** with mint trim and flared coat-tails, high collar, glowing mint visor under a tilted wide-brim duelist hat, long forked **ribbon scarf**, long cyan/mint **energy blade** with bright core + dark hilt | Indigo coat, cyan/mint trim + blade, hat brim, rose/cyan accents | `streak` 4 (crisp two-step neon slash), `neonCross` 5 (PURPLE draw-back → channel → wide X slash → follow-through), `broken` 2 (dazed kneel, blade planted, scarf drooping) | Upright, elegant, theatrical — the polar opposite of Rusher |
| **The Curator** (boss) | **Colossal regal/monstrous boss** — uses nearly the whole cell (halo crown near y≈3, boots near y≈76, coat spanning x≈10..72): wide golden **halo ring** behind a tall ivory **mask** with rose eye slit, huge hunched royal-violet **coat mass** with rose lining and fur-like hem lobes, large ivory hands, chunky hidden legs, massive golden **roller staff** (24×12 roller head with rose band, gold ferrule, dark handle) | Royal violet coat with rose lining/gold trim, ivory mask/hands, gold halo/roller/ferrule, rose visor/band | `swing` 3 (roller sweep), `bossCharge` 3 (low bull-rush with roller forward), `verdict` 5 (RED overhead roller windup → whole-body slam → heavy recover), `gallerySweep` 5 (YELLOW crouch + flat roller sweep along the ground), `colorRain` 5 (PURPLE raise roller/hand skyward → call-down gesture), `phase` 2 (enraged roar, coat/halo flare), `broken` 2 (deep dazed kneel, roller planted) | Boss presence clear in silhouette; death sequence longest (`1800 ms`) |

## Animation set (`PixelAnim`) — current pass

`PIXEL_ANIM_FRAMES` in `src/game/art/types.ts` is the contract (every frame of every anim a module implements is baked at boot; a variant that lacks a shared state falls back to its `idle` cycle):

| Group | Animations (frames) |
|---|---|
| Core (all 9 variants) | `idle` 4, `walk` 6, `run` 6, `jump` 1, `fall` 1, `land` 1, `hurt` 1, `launched` 1, `down` 2 (+ pale-blue rim alternate), `getup` 2 (+ rim), `death` 6 |
| Rin (×3 palettes) | `flip` 4, `jab` 3, `cross` 3, `finisher` 4, `streak` 4, `dive` 2, `guard` 2, `parry` 2, `roll` 4, `guardBroken` 3, `pickup` 4, `burst` 4, `wave` 3, `rising` 2, `slam` 4, `itemThrow` 2, `crit` 5 |
| Dull | `swing` 3, `canCrusher` 5 |
| Rusher | `streak` 4, `slideSweep` 4 |
| Spitter | `throw` 3, `geyser` 5 |
| Gilded | `swing` 3, `faultLine` 5, `broken` 2 |
| Neon Rusher | `streak` 4, `neonCross` 5, `broken` 2 |
| The Curator | `swing` 3, `bossCharge` 3, `verdict` 5, `gallerySweep` 5, `colorRain` 5, `phase` 2, `broken` 2 |

- **Rin totals 86 poses per palette (258 frames)**; each enemy owns 39–56 frames (Dull/Rusher/Spitter 39, Gilded 41, Neon Rusher 42, Curator 56). Every attack has anticipation, contact and recovery; death uses the 6-frame **tiered ink-collapse** (lethal snap → tumble/launch → bounce/dust → settle → final hold; GameScene overlays ink splash + palette-drain dissolve). The old `spawn`, `ko`, `bossSlam`, `bossRain`, `boss_slam`, `boss_rain` animation names were removed.
- **Frame selection (`GameScene.pickFrame`)**: 3-frame moves map startup/active/recovery → 0/1/2; 4–6 frame moves distribute frames over the total move duration (`startup + active + recovery`); `death` maps `deathMs / deathDurationMs` (0–17% f0, 17–34% f1, 34–50% f2, 50–74% f3, 74–87% f4, 87–100% f5); staged enemies (`spawn`, warning pending) are hidden, entering enemies play `run`; strong enemies with `poise <= 0` in `hurt` play `broken`; `guard` shows `parry` frames during the parry pose.
- **Head crops**: `headCrop(variant, 28|30)` crops the idle head as a square for `headTextureKey` (28×28 warning icons + ink silhouette) and `portraitDataUrl` (30×30 mirrored HUD portrait). No extra portrait sprites are stored.
- **`rigLineup` / `LineupState`** (QA sheet staging): `idle | move | run | attack | burst | jump | guard | roll | pickup | parry | crit | guardBroken | broken | death | hurt | down | getup | canCrusher | slideSweep | geyser | faultLine | neonCross | verdict | gallerySweep | colorRain | bossCharge | phase | throw`. Special states pin the matching move for the lineup pose; stages without that anim fall back to idle on purpose.
- **Tests & tools**: `tests/unit/pixel-art.test.ts` (5 tests) checks 80×80 size, 1 px transparent border, non-empty interiors for every frame, 7 distinct idle silhouettes / 9 unique variants, per-variant core + kit anim coverage, 6-frame death distinctness, head-crop coverage, tiered heights (Curator ≥ 136, etc.), enemy vs enemy anim distinctness and 25 unique tag icons. `tools/rig-sheet.mjs` captures 27 state sheets (idle/move/run/attack/burst/jump/guard/roll/pickup/parry/crit/guardBroken/broken/throw/canCrusher/slideSweep/geyser/faultLine/neonCross/bossCharge/verdict/gallerySweep/colorRain/phase/hurt/death/down/getup), the silhouette sheet and seven 3× close-ups.
- **Acceptance:** each fighter must read as its own silhouette (see the silhouette test); props (mallet, cleaver/neon blade, tank+hose, cape/gauntlets, halo/coat/roller, scarf/headphones/paint canister) must not merge with the torso; attack class poses must differ clearly (e.g. Can Crusher vs mallet swing, Slide Sweep vs Streak, Verdict vs roller sweep); no missing textures; the 1 px border is never touched.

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
