# NEON INK — Art Bible

## Core idea

**“The city lost its color. Rin is here to spray it back.”**

Neon Ink is a **minimal neon-noir** beat ’em up built entirely from code-drawn shapes. The goal is calm, readable compositions: large quiet surfaces, flat matte color, a handful of deliberate neon accents, and fighters with the iconic simplicity of classic 2D beat ’em ups such as *Little Fighter 2*.

- Characters are **compact, simple silhouettes**: fewer shapes, flat fills, one clean ink outline, one signature prop at most. Detail is deliberately removed rather than added.
- Neon is concentrated on the **fighters and one landmark per district**; everything else stays dark neutral ink.
- Backdrops are quiet stages, not illustrations: two or three large building masses, one landmark, a low-contrast floor.
- The interface is editorial: typography and whitespace carry the hierarchy. Borders appear only on things you can click; there are no dashboard panels, stacked cards, badges or chips.
- No scanlines, no grain, no glow, no 3D shadows, no gradients on characters or controls.

## Palette

| Role | Hex | Use |
|---|---|---|
| Stage | `#060911` | Letterbox, stage base, boot |
| Ink | `#0A0F1C` | Deep surfaces, dark type on accents, outlines |
| Paper | `#F1ECE2` | Headings, primary button fill, text |
| Muted | `#97A2BA` | Secondary copy, labels |
| Cyan | `#9CE6FF` | Rin, focus, primary accent, Ink meter, Skirmish |
| Rose | `#EB9CB5` (scene `#E89AB0`) | HP, danger, Syndicate, Ink style, Elite |
| Gold | `#F2D79A` | Rewards, Chroma, combo, Gilded Dull / Curator halo |
| Mint | `#A8DCC4` | Healing, Supply / Refuge, Spitter, Neon Rusher |
| Amber | `#F0B784` | Warm lantern light |
| Red | `#E88A96` | Hurt feedback, hostile telegraphs |
| Periwinkle | `#B3BFE6` | Cool structure accents |

Rarity accents: Common cyan, Rare gold, Epic rose. One accent is allowed to dominate per surface. CSS variables live in `src/styles.css`; scene colors and `UI_ACCENTS` live in `src/game/data.ts`.

## Typography

- **Display:** Sora 600 / 700 / 800 (OFL) — logo, headings, buttons, labels, large numbers, banners.
- **Body/UI:** Manrope 500 / 600 / 700 (OFL) — descriptions, stats, hints, control rows.
- Bundled locally via `@fontsource` (latin subsets) and awaited before Canvas baking so in-world signs and damage numbers use Sora.
- Titles use tight tracking (`-0.01em` to `-0.055em`); small labels use spaced caps (`0.1em`–`0.16em`) at 10–11 px, sparingly.

## Characters (rigs)

Character rig art in `src/game/rigs.ts` is designed for **readability and definition first**. Every fighter is a 2× Canvas-baked puppet displayed at **0.94×** global scale (`VISUAL_SCALE` in `GameScene.ts`), around 110–150 px tall in combat. Poses and hitboxes live in `pose.ts`; each character has its own guard/idle stance rather than sharing one collapsed pose.

![Rig sheet — idle](screenshots/roster.png)
![Rig sheet — silhouettes](screenshots/roster-silhouette.png)

**Readability rules**
- **Silhouette test:** in solid black at gameplay size, all seven rigs must be identifiable without colour or labels. Check with `node tools/rig-sheet.mjs` (`idle-silhouette.png`).
- **One-line definition:**
  - Rin — teal-jacketed street artist with a top-knot ponytail, sand scarf and lead-hand stance.
  - Dull — squat square-hooded thug with a rose visor and heavy hanging arms.
  - Rusher — lanky rose runner with a swept-back two-point crest, cyan visor and long stride.
  - Spitter — hunched, pointed-hood thrower with a paper mask, mint eyes and a huge tank on his back.
  - Gilded Dull — gold-armored brute with flared angular pauldrons, an oversized gauntlet and a helmet crest.
  - Neon Rusher — charcoal runner with a mint crest, lightning chest chevron and long streaming scarf.
  - The Curator — tall plum-coated boss with a halo ring, ivory mask, split coat tails and a giant paint roller.
- **Separate shoulders:** `RIG_META.shoulderX` places each arm at the torso edge (not at the spine), so arms emerge from the body and stay visible in silhouette.
- **Baked back limbs:** far arms/legs use darker baked textures (`rigTexBack`) and sit behind the torso. Readability therefore works identically in Canvas (no tint) and WebGL.
- **Neck gap:** `NECK` in `GameScene.ts` lifts each head 4–8 px above the torso so head, collar and body never merge into one mass.
- **Two hands, two feet:** every idle pose shows both fists and both directional boots (boots extend toward +x/forward, never mirrored bricks). Legs are staggered; hip/knee bends give each role a distinct stance.

**Detail budget**
- Shapes: head/hair, torso, two arms, two legs, at most one signature prop/accessory.
- Flat fills only: one main tone + one baked shade tone per material, one neon identity accent. No gradients, highlights, laces or knuckle lines.
- One consistent ink outline (`LINE = 3.2` texture units → ~1.5 px on the 720p stage).
- Faces: Rin has a visible eye, brow and swept fringe; Dull/Gilded share a square hood with dark opening + rose visor bar; Rusher/Neon Rusher have a framed visor bar and swept fringe; Spitter has a paper mask with two mint eye circles; Curator has an ivory mask with one rose slit.
- Signature props (one each): Rin's sand scarf, Spitter's tank, Gilded Dull's pauldrons + gauntlet, Neon Rusher's long scarf, Curator's halo + coat tails + roller. Dull and Rusher carry no prop.
- Torso accents are purposeful, not random stripes: Rin's cream collar/ribbed hem, Rusher's cyan zip line, Neon Rusher's mint lightning chevron, Spitter's diagonal tank strap, Gilded Dull's faceted plates, Curator's dark coat opening + rose lapel + gold hem.

| Rig | Proportion family | Silhouette hooks | Palette |
|---|---|---|---|
| **Rin** | Medium athletic (legs 24/26, torso 42, head 32) | Top-knot + swept back hair, bob fringe, lead fist, rear fist trailing at hip, scarfed back, rose boots | Teal jacket, ink trousers, paper/skin, rose boots/belt accent, sand scarf |
| **Dull** | Short & wide (legs 19/20, torso 40, armW 21, head 37) | Square hood with peak, dark face opening, huge round arms/fists, short chunky boots | Slate hood + jacket, ink gloves/boots, rose visor + soles |
| **Rusher** | Tall & lean (legs 27/30, torso 42, armW 13, head 30) | Two-point swept-back crest, framed cyan visor, wide sprinter stance, long legs | Dusty rose jacket/crest, ink trousers/boots, cyan visor/zip/cuffs/soles |
| **Spitter** | Hunched medium (legs 22/24, torso 41, armW 14, head 33) | Pointed hood, big paper mask with two mint eyes, giant rounded tank behind the torso, raised throwing hand, diagonal strap | Deep teal hoodie, paper mask, mint tank/eyes/gloves/strap |
| **Gilded Dull** | Heavy & wide (legs 22/23, torso 45, armW 24, head 39) | Dull family + angular flared gold pauldrons, raised helmet crest, oversized gauntlet block, huge fists | Ochre/gold body, bright gold armor/sole, ink gloves, rose visor |
| **Neon Rusher** | Tall & sharp (legs 28/31, torso 42, armW 13, head 31) | Rusher family + long mint scarf tails, lightning chest chevron, mint hair/gloves/boots | Charcoal jacket, ink trousers, mint scarf/crest/visor/chevron, paper soles |
| **The Curator** | Very tall boss (legs 34/34, torso 62, armW 24, head 46 + 26 pad) | Full halo ring, ivory mask, tall plum hood, split coat tails flaring to the floor, long roller held upright | Plum coat, deep plum tails, ivory mask/hands, rose slit/lapel/roller, gold halo/hem/cuffs/sole |

**Pose conventions**
- Limb textures point down from a top pivot; 0° = down, positive angles swing forward (+x). Rigs face right and mirror with `scaleX = -1`.
- Guard/idle stances are per character in `guardPose`: Rin boxer guard; Dull heavy hanging arms; Rusher / Neon Rusher sprinter lean with trailing rear arm; Spitter hunched with a raised throwing hand; Gilded wide with gauntlets clear of the torso; Curator upright with the roller like a staff.
- Whole-body fall/tilt is `bodyRot`; launched/down/dead use the same skeleton.
- Renderer parity: WebGL adds a soft white hit flash; Canvas skips tint. Back-limb shading is baked, so no gameplay or character read depends on renderer tint.
- Shadows are soft unoutlined ellipses that shrink/fade with jump height. There is no player ground ring.
- **Rig QA tool:** `node tools/rig-sheet.mjs [outDir]` renders all seven rigs in idle/move/attack/hurt, a pure-silhouette row (chroma-key extraction so paper masks and halos stay in the silhouette), and per-character close-ups.

## Backdrops

Each district is two 1280×720 Canvas-baked scenes (drained + lit) generated at boot in `src/game/backgrounds.ts`. The lit layer cross-fades over the drained layer when a room is cleared; wording is identical in both layers so the fade never ghosts. When fully lit the base layer is hidden.

**Stage rules**
- Sky: one quiet vertical gradient, no stars, clouds or halo.
- Masses: two or three large flat building silhouettes with a simple roof lip, plus low far blocks along the horizon.
- Landmark: exactly one per district, carrying the lit accents.
- Lights: at most six lit accents, all part of the landmark; unlit window slots are plain dark cutouts.
- Floor: one vertical gradient from horizon (`y = 456`) to stage bottom, one hairline horizon, optional single soft radial reflection beneath the landmark when lit. No seams, puddles, perspective grids or particles.
- Combat band (`y ≈ 500–640`) stays low-contrast and dark.

| District | Landmark | Lit accents |
|---|---|---|
| **1 · Lantern Market** | Central hall with `LANTERN` sign and a single string of five flat bulbs | Five bulbs (amber, cyan, rose), sign text + underline |
| **2 · Arcade Alley** | Big screen with a concentric-ring emblem under an `ARCADE` sign | Cyan outer ring, rose inner ring + dot, cyan/rose side strips, sign + corner ticks |
| **3 · Rooftop Marquee** | Water tower silhouette + `THE CURATOR` billboard with one ring + dot and `NEON NEVER DIES` | Gold ring, rose dot/subline, paper headline, warm sky + pale moon disc |

## Combat readability & FX budget

- **Telegraphs:** one ground shape per attack — soft fill, simple progress fill, firm 2.5 px outline. Melee ellipses (red), dash lanes (rose), boss sweep (amber), full-lane slam/charge boxes (rose). No nested pulsing rings, chevrons or crosshairs on the same attack.
- **Timed blasts:** fill + firm outline + one shrinking inner ring for the timer. Player puddles show a simple growing inner fill.
- **Lingering paint zones:** one translucent rose ellipse with one cyan outline.
- **Hits:** 3 sparks on light hits, 6 on heavy hits (pool cap 70). One thin impact ring only on heavy hits, player hits, bursts, shockwave, boss slams/phase changes, KO on elites/boss and room clear. Slashes are one clean arc with no double stroke.
- **Damage numbers:** Sora 600, 18 px (22 px heavy), 3 px ink stroke, pool of 12. Only real damage or healing is shown. Rapid hits on the same target coalesce into one number. Stain ticks, Mark, Crit, Guard, KO Chroma and Paint Rain labels do not spawn text; status is shown by enemy pips/bars or the HUD.
- **Combo:** a single Sora 700 number at top-right, no label or chip.
- **Enemy status:** 30 px (40 px elite) × 3 px health bar shown only after the enemy has taken damage; boss uses the top-centre HUD bar. Phantom Mark is one rose pip; Stain is up to five static mint pips.
- **Camera & flashes:** subtle 1.015 zoom hides shake edges; shake intensity is reduced and toggleable. Full-screen flashes are rare and very soft (alpha 0.035–0.1).
- **Removed:** rain, ambient particles, background flicker/drift, player ground ring, floating `+Chroma`, screen-scrim wave-clear banner, phase/rain text floaters.

## Interface system

**Global rules**
- One near-opaque ink surface per screen (`rgba(6,10,19,.996)` → `rgba(5,8,16,.999)`); the live stage shows only on the title and in combat. No nested panels.
- No rectangular cards around HUD data, no pills/chips except real choice controls (style Ascension buttons, settings profile/tab buttons), no uppercase kicker on every screen, no per-button hint text, no footers or version labels.
- Screen headers: Sora 600 30 px title with one cyan `<em>` word, optional one-line muted subhead, right-aligned plain-text meta or quiet buttons.
- Hairlines (`rgba(168,184,216,.14)`) mark list rows, clickable outlines and section tops. Generous padding (30–52 px) and negative space.
- Buttons: paper fill with ink text for primary, transparent with hairline border for quiet/secondary, yellow outline for reward/shop emphasis, `btn--title` text rows for menus. 8 px radius, no transform/lift effects.

**Title**
- Cinematic left gradient over the Lantern Market scene, with Rin idling on the right.
- Sora 800 106 px wordmark (`NEON` paper, `INK` cyan), three actions — Start/Continue Night Run, Hideout (marks · unlocks), Options — plus one quiet stats line.
- Kicker, tagline, blurb, stat chips, footer microcopy and version label are removed. **How to Play** lives inside Options (and is reachable from Pause via Options).

**Style select**
- Left: three borderless list rows (glyph tile, name, accent tagline, description, Selected/Choose state). Selected row gets a cyan inset line; no cards.
- Right: plain stats line, seed input, Ascension segmented pills + selected description, full-width primary Start button pinned to the bottom. No stat boxes or helper panels.

**Hideout**
- Two-column list of 8 unlocks, each one hairline row: glyph tile, kind/name/description, right-aligned quiet cost button or `Owned`. No cards, no footer rules text.

**Intro**
- Three poster columns with flat geometric art (five bar marks, single eye ring, low-opacity sunburst), one short headline + 2-line caption each; meta + primary button in a hairline footer.

**Map**
- One header row: route title + style/seed line on the left; HP/Ink mini-bars, Chroma, Rerolls, Cleared count on the right.
- Three district columns with top hairlines and `01/02/03` numbers + names. No district subtitles, no right rail, no loadout card, no tag card, no status pills.
- Rooms are minimal rows: 26 px glyph tile, label, state mark (`→` on hover, `✓` cleared, `—` skipped). Future/skipped nodes are dimmed/struck. The boss row is pinned to the bottom of district 3.
- Hovering or focusing a node updates one fixed detail line at the bottom-left. Ink Tags sit in one strip above the footer. Abandon Run is a quiet text action at bottom-right with a two-click confirm.

**Reward / Supply / Refuge**
- Reward: three clean tag columns (rarity-tinted top hairline, glyph, name, rarity/archetype line, effect, stack note, Take). Reroll quiet button + token line; existing tags in a single hairline row.
- Supply: three full-width list rows — icon, name/meta/description, price, quiet gold-outline Buy button. Primary `Leave supply` button in the footer.
- Refuge: two large side-by-side choice rows with glyph, title, one-line effect and accent action; no explanatory paragraphs.

**Combat HUD**
- Top-left, no surface: `RIN` + style, 14 px HP bar (rose), 12 px Ink bar (cyan → gold when full); values sit inside the bars.
- Top-right, no surface: wave + room type, Chroma below.
- Boss: top-centre `THE CURATOR Phase 1/2` + 8 px gold→rose bar, only during the boss.
- Combo: single gold number below the top-right cluster.
- Hints: bottom-left, four plain key+action pairs (Attack, Jump, Dash, Ink Burst); fade out after 5 seconds. Pause and Options show the full controls.
- Wave/Boss banners: Sora 600 22 px on a soft horizontal scrim at the top centre, ~1.65 s; wave clear has no banner; room clear shows `ROOM CLEAR`/`CURATOR DOWN` only.

**Pause / Options / How to Play**
- Pause: blurred ink overlay, 36 px `PAUSED`, vertical Resume / Options / Abandon Run, one small keybind line.
- Options: title `CONTROLS & OPTIONS`, plain `ACTIVE PROFILE A` meta, quiet How to Play + paper Back button. Left column: profile pills, keyboard/controller tabs, hairline key-binding rows, reset buttons, pad status. Right column: Audio sliders and Controller & feel deadzone/toggles. No outer panels or help boxes.
- How to Play: 820 px overlay with four plain text sections (Route, Fight, Build, Controls) and one closing note. Opened from Options; Escape closes the overlay first.

**Results**
- Centred 1080 px report, no card. 46 px Sora 700 banner in gold (win) or rose (loss/abandon), one-line summary, hairline rule.
- Left: 3×2 stat grid, plain meta line (style, seed, Chroma, damage, total marks), tag strip. Right: vertical route list with dots and gold boss line, short Hideout note.
- Footer actions: paper `Run again`, gold-outline `Hideout`, quiet `Return to title`.

**Accessibility**
- High-contrast paper on deep ink, 13 px+ body copy, large click targets, cyan `:focus-visible` outlines, keyboard navigation + remappable controls, screen-shake toggle, volume sliders, reduced visual motion (no decorative loops; 0.15–0.2 s transitions), and telegraphs distinguished by shape as well as color.

## Do / Don't

- **Do** remove a visual element whenever information is still clear without it.
- **Do** keep fighters small, flat and iconic; one accent color and one signature shape each.
- **Do** leave at least half of every stage and menu as quiet empty space.
- **Do** bake heavily used visuals once and animate cheap transforms.
- **Do** review every screen at 1280×720 after visual changes and run `tools/visual-qa.mjs`.
- **Don’t** add external image/audio files or frame-by-frame sprite sheets.
- **Don’t** reintroduce rain, particles, puddles, window grids, glows, badges, boxed HUD cards, chip rows, stacked dashboard panels, scanlines, skew or splats.
- **Don’t** rely on tint for gameplay-critical information (Canvas fallback ignores tint).
