# NEON INK — Art Bible

## Core idea

**“The city lost its color. Rin is here to spray it back.”**

Neon Ink is a **minimal neo-noir** look built entirely from code-drawn shapes. The goal is calm, readable compositions: large quiet shapes, hairline rules, soft matte color, and a few deliberate accents — never arcade clutter.

- Fine ink outlines and matte fills; no hard cel highlights or bulky strokes.
- A restrained palette of desaturated cyan, rose, gold, mint and amber over deep navy.
- Each district exists in two moods: **Drained** (cool, dim, Syndicate-controlled) and **Lit** (warm window/lantern light restored as rooms are cleared).
- Characters carry the strongest color and silhouette; backgrounds stay sparse so fighters, telegraphs and reward cards read instantly.
- The interface is editorial rather than arcade: Sora display type, Manrope body copy, hairline borders, translucent ink panels, no 3D shadows, no scanlines, no glow.

## Palette

### UI & scene tokens (CSS variables and `GameScene.COLORS`)

| Role | Hex | Use |
|---|---|---|
| Ink | `#0A0F1C` | Dark type on accents, outlines, deepest surfaces |
| Stage background | `#060911` | Letterbox, boot screen, stage base |
| Panel | `#0E1525` / `rgba(13,19,34,.84)` | Cards, HUD surfaces |
| Paper | `#F1ECE2` | Headings, primary button fill, body highlights |
| Muted | `#97A2BA` | Secondary copy, labels, captions |
| Cyan | `#9CE6FF` | Rin, player affordances, primary accent, links |
| Rose | `#EB9CB5` (scene `#E89AB0`) | Danger, Syndicate, Ink style, HP bar |
| Gold | `#F2D79A` (scene `#F2D79A`) | Rewards, Chroma, combo, focus |
| Mint | `#A8DCC4` (scene `#A8DCC4`) | Healing, Supply, Spitter |
| Amber | `#F0B784` | Refuge, lantern glow |
| Red | `#E88A96` | Hurt feedback, hostile telegraphs |
| Periwinkle | `#B3BFE6` | Dull ink, Curator lining |

Rarity colors: Common cyan, Rare gold, Epic rose. Archetype colors: Fists amber, Flow mint, Ink rose, Grit gold. `UI_ACCENTS` in `src/game/data.ts` mirrors the CSS tokens.

### Backdrops

- **Drained** palettes: cool navy base (`#090D18` → `#1B2338` horizon), grey-blue building masses, dim window slabs, faint floor seams and soft puddles.
- **Lit** palettes: slightly warmer horizon (`#2F2B4C`), soft window/lantern lights in cyan, rose, gold, mint and amber, a bright moon with a quiet halo.
- No pure neon: bright accents are capped at mid-saturation so the scene stays calm even fully lit.

## Typography

- **Display:** Sora 600 / 700 / 800 (OFL) — logo, headings, buttons, labels, big numbers, banners.
- **Body/UI:** Manrope 500 / 600 / 700 (OFL) — descriptions, stats, notes, controls, hints.
- Both are bundled locally via `@fontsource` (latin subsets) and awaited before Canvas backdrop baking so signs and floating numbers render in Sora.
- Titles use tight tracking (`-0.01em` to `-0.045em`); small labels use wide tracking (`0.12em`–`0.22em`) at 9–11 px.

## Characters (rigs)

Each fighter is a puppet of Canvas-baked vector part textures, rendered at 2× and displayed at 0.5 scale inside a Phaser Container. Global display scale is 1.16 for strong silhouettes. Skeleton joints are computed in `GameScene.ActorView.applyPose`; poses come from `pose.ts`. Shared outline and stroke weights are scaled down (~0.74×) for a finer ink line.

| Rig | Identity | Palette / signature | Notes |
|---|---|---|---|
| **Rin** | Hero; street artist | Muted teal bomber jacket, sand scarf/hem, rose boots + cuffs, black hair, warm skin | Compact hair spikes, single soft hair highlight, scarf ribbon accessory, sand gloves |
| **Dull** | Grunt | Slate-blue hoodie/hood, rose visor slits, rose soles | Bulkier torso, slow hook |
| **Rusher** | Fast pressure | Dusty-rose jacket, pale cyan visor + bolt, rose hair, sand boots | Lean, dash pose |
| **Spitter** | Ranged zoner | Teal hoodie, pale mask with mint pupils, goo tank backpack | Hood shape + tank |
| **Gilded Dull** | Elite brute | Sand-gold hoodie, gold crest/halo, rose visor, muted gold accents | Scale 1.14; halo accessory; armor on active attacks |
| **Neon Rusher** | Elite speedster | Charcoal jacket with mint trim, mint visor/hair/boots | Scale 1.0, faster dash |
| **The Curator** | Final boss | Deep plum long coat with rose lining, ivory mask + muted gold halo/crown, rose paint roller | Scale 1.56, brush weapon, coat tails, 1.22× hands |

### Rig conventions

- Limb textures point **down** from a top pivot; 0° = down, positive angles swing forward (+x). Rendering faces right and mirrors with `scaleX = -1` for left.
- Whole-body fall/tilt is `bodyRot` (negative = backward), multiplied by facing for left-facing characters.
- Back limbs are tinted darker in WebGL; hit flash uses `TintModes.FILL` white (WebGL only).
- Spawn: alpha fades in over ~0.36 s. Dash: alpha 0.62 while invulnerable. Dead: falls backward over ~0.32 s, fades out from 1.15 s after KO.
- Shadow scales with body radius and shrinks/fades with jump height (`z`); shadow stays on the ground while the rig rises.

## Backdrops

Each district is a single 1280×720 Canvas-baked scene, generated twice (drained + lit) during boot. The scene cross-fades `bgLit` over `bgBase`; when fully lit the base layer is hidden (overdraw optimization).

| District | Mood | Key set pieces |
|---|---|---|
| **1 · Lantern Market** | Quiet shophouse street, one string of seven muted lanterns, wet paving | Three large building masses, ribbon window slabs, LANTERN hall sign + light band, sparse warm/cyan windows, calm moon (kept clear of lanterns) |
| **2 · Arcade Alley** | Sparse elevated line, one big screen, vending slabs | ARCADE tower + clean entrance, screen with concentric-ring emblem and LIVE tag, OPEN sign, three lit vending slabs with soft reflections |
| **3 · Rooftop Marquee** | Open sky, large moon, rooftop silhouette, water tower, billboard | Water tower silhouette, THE CURATOR billboard with single ring + dot motif, minimal vents; billboard line flips from “COLOR IS A PRIVILEGE” to “NEON NEVER DIES” when lit |

- Floors use soft gradients, a faint horizon hairline, and a few low-contrast perspective seams; puddles are soft translucent pools with blended glow and no hard outline.
- Floor/combat band (y ≈ 500–640) stays low-contrast so fighters, telegraphs and effects read clearly.
- All signs, windows, puddles, and props are code-drawn; no external images.

## In-world readability

- **Telegraphs** are drawn on the ground layer before actors: restrained fills with firm 2.5 px outlines — red ellipses for melee, rose lanes for dashes/charges, amber for sweeps, shrinking inner rings for timed blasts, and chevrons for direction. Every dangerous pattern is visible on the floor as shape, not color alone.
- **Boss attacks:** slam = full-lane rose box; sweep = amber box; charge = long rose lane; rain = circular markers with shrinking rings and small falling paint drops.
- **Spitter globs:** circular marker from windup start; a mint glob arcs from Spitter to target during the last 560 ms.
- **Player affordances:** a single slim cyan ring under Rin; enemy health bars are 36×4 px slim bars shown only when damaged or elite; boss bar in the HUD; marked enemies show a small floating rose/paper diamond; Stain stacks show up to six tiny pips.
- **Projectiles:** Echo/Ricochet waves are cyan chevron blades with short trails; Chromatic Echo bolts are mint orbs with faint trails.

## Motion & juice

- Poses are keyframed: windup → strike → settle → guard, with ease-out snaps. Each character state (idle, walk, dash, jump, dive kick, landing, hurt, launched, down, getup, phase, dead) has a distinct pose.
- Hit feedback stack (deliberately restrained): global hitstop (55–120 ms), white/colour tint flash (WebGL), one thin impact ring on heavy hits, fewer/smaller sparks (8 heavy / 4 light), a soft slash arc, short camera shake, a single pooled floating number, and a quiet combo counter.
- Full-screen flashes are kept subtle (alpha 0.06–0.14) and never strobe.
- Camera: slight 1.015 zoom to hide shake edges; shake intensity 0.0016 + power × 0.0014 capped at power 4; can be disabled.
- Ambient: sparse, slow rain (18 drops in D1, 26 in D2, 34 in D3, 1.2 px lines at 5–14% alpha), gentle background drift, no scanlines or grain; color-return crossfade on room clear.

## UI visual system

- **Surfaces:** translucent ink panels (`rgba(13,19,34,.84)` with soft top sheen), 1 px hairline borders (`rgba(168,184,216,.15)`), 14 px radius. No offset/3D shadows or glows. A soft vignette is the only stage overlay.
- **Buttons:** Sora 600; primary = paper fill with ink text, rose and gold variants for emphasis, ghost = translucent ink with hairline border that brightens to cyan on hover. 10–12 px radius, subtle 1 px lift on hover. Inline `.key` hints sit in quiet pills.
- **Title:** editorial left column with kicker rule, 110 px Sora 800 “NEON INK” (NEON in paper, INK in cyan, no skew/shadows), paper tagline, muted Manrope blurb, a calm two-column menu grid, quiet stat chips, and a slim footer line. The showcase street and Rin stay visible on the right.
- **Screens:** standard screens use a dark gradient (0.84→0.94) so the showcase scene stays faintly present; screen headers pair a wide-tracked cyan kicker with a 32 px Sora 700 title and muted subtitle.
- **Style select:** three hairline cards with 52 px swatch tiles, name, small accent tagline, description and a pill status (CHOOSE / SELECTED / LOCKED). Right column holds stats grid, seed input, ascension pills (selected = paper fill/ink text) and the primary start button.
- **Map:** three district columns with aligned 54 px headers, compact node cards (30 px glyph tile, label, 11.5 px subtitle), cyan hairline for available rooms (no pulsing glow), mint “CLEARED” tag, skipped rooms faded, boss card pinned to the bottom of district 3. Right rail: loadout bars (7 px), stat lines, tag strip and abandon control.
- **Reward cards & shop:** hairline cards with muted rarity chip + archetype label, 46 px glyph tile, Sora name, readable 14 px rule text, divider, stack note and a quiet TAKE chip that fills gold on hover. Shop Buy buttons are quiet gold-outline buttons; the main gold CTA is “Leave Supply”.
- **Intro comic:** three poster panels with flat dark gradients, tiny muted bar-chart marks, a single thin eye ring, large tracked glyphs (“01”, CURATOR, RIN) and Sora headlines.
- **HUD:** translucent ink top-left card (300 px) with RIN + style chip, 16 px HP bar (rose) and 14 px Ink bar (cyan; gold when full); top-right card with Chroma + room/wave; boss bar top-center with 10 px gold→rose bar; combo top-right in Sora 700 46 px gold; bottom-left hint chips with quiet key caps. Wave/clear banners use Sora 700 40 px on a soft horizontal scrim.
- **Results:** 44 px Sora 700 banner (gold win / rose loss), 3×2 stat grid, chips, tag strip, full route list and ending/tip note; primary actions are gold Run Again + ghost Hideout / Return to Title.
- **Accessibility:** high-contrast paper on ink, large click targets, cyan focus-visible outlines, telegraphs use shapes + text banners as well as color, screen-shake toggle, volume sliders, reduced-motion support, and no flashing faster than ~4 Hz.

## Do / Don’t

- **Do** keep signals (danger, reward, healing) consistent across telegraphs, cards, and UI.
- **Do** prefer one accent per surface; let paper, ink and muted tones carry most of the layout.
- **Do** bake heavy visuals once; animate cheap transforms.
- **Do** review with screenshots at 1280×720 after visual changes.
- **Don’t** add external image/audio files or frame-by-frame sprite sheets.
- **Don’t** rely on tint for gameplay-critical information (Canvas fallback ignores tint).
- **Don’t** introduce gradients/noise into the combat band that hurt character silhouette readability.
- **Don’t** reintroduce scanlines, neon glows, 3D button shadows, skew, splats or saturated arcade colors.
