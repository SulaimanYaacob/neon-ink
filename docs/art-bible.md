# NEON INK — Art Bible

## Core idea

**“The city lost its color. Rin is here to spray it back.”**

Neon Ink is a graphic-novel arcade look built entirely from code-drawn shapes:

- Thick ink outlines (`#080812`) and flat cel fills with hard highlights.
- Saturated neon accents over a moody midnight/indigo base.
- Each district exists in two moods: **Drained** (muted, Syndicate-controlled) and **Lit** (full color restored after clearing rooms).
- Characters pop against the environment through cyan/magenta/yellow identity colors and exaggerated silhouettes.
- A light print/CRT finish: scanline overlay, grain, corner vignette, and chunky Bungee display type.

## Palette

| Role | Hex | Use |
|---|---|---|
| Ink | `#080812` | Outlines, panels, dark type |
| Midnight | `#0B1026` | Deep backgrounds / HUD |
| Indigo | `#221A4D` / `#10142F` | Panels, building masses |
| Hot Magenta | `#FF2E88` | Syndicate, danger, Flow/Ink UI accents |
| Electric Cyan | `#22E6FF` | Rin, primary buttons, player affordances |
| Acid Yellow | `#FFE14A` | Rewards, combos, call-to-action, gold elite |
| Paper | `#FFF4E0` | Body text, highlights, cream surfaces |
| Green | `#63FFB0` | Healing, Supply, Spitter/Neon accents |
| Orange | `#FF8A3D` | Refuge, lantern glow |
| Red | `#FF4D5E` | Enemy telegraphs / hurt flashes |
| Violet | `#8F6BFF` | Dull ink, Curator coat |

Rarity colors: Common cyan, Rare yellow, Epic magenta. Archetype colors: Fists orange, Flow green, Ink magenta, Grit yellow.

## Typography

- **Display:** Bungee (OFL) — logo, headings, buttons, HUD labels, big numbers, banners.
- **Body/UI:** Rajdhani 500/600/700 (OFL) — descriptions, stats, notes, controls.
- Both are bundled locally via `@fontsource` (latin subsets) and awaited before Canvas backdrop baking so signs render in Bungee.

## Characters (rigs)

Each fighter is a puppet of Canvas-baked vector part textures, rendered at 2× and displayed at 0.5 scale inside a Phaser Container. Global display scale is 1.16 for stronger silhouettes. Skeleton joints are computed in `GameScene.ActorView.applyPose`; poses come from `pose.ts`.

| Rig | Identity | Palette / signature | Notes |
|---|---|---|---|
| **Rin** | Hero; street artist | Cyan bomber jacket, yellow scarf/hem, magenta boots + hair streak, black spiky hair, tan skin | Scarf ribbon accessory; big yellow gloves; expressive roundhouse finisher |
| **Dull** | Grunt | Grey-blue hoodie/hood, magenta visor slits, heavy boots | Bulkier torso, slow hook |
| **Rusher** | Fast pressure | Magenta jacket, cyan visor + lightning bolt, spiky magenta hair, yellow boots | Lean, dash pose |
| **Spitter** | Ranged zoner | Teal hoodie, pale mask with green pupils, glowing goo tank backpack | Hood shape + tank |
| **Gilded Dull** | Elite brute | Ivory/gold hoodie, gold crest/halo, magenta visor, gold accents | Scale 1.14; halo accessory; armor on active attacks |
| **Neon Rusher** | Elite speedster | Charcoal jacket with neon green trim, green visor/hair, green boots | Scale 1.0, faster dash |
| **The Curator** | Final boss | Deep purple long coat with magenta lining, ivory mask + gold halo/crown, giant magenta paint roller | Scale 1.56, brush weapon, coat tails, 1.22× hands |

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
| **1 · Lantern Market** | Warm night market, shophouses, paper lantern strings, wet street | Tea house + vertical TEA sign, NOODLES shop with bowl icon, 24H tower, LANTERN hotel, big lantern cluster, crates, puddle reflections |
| **2 · Arcade Alley** | Denser neon, elevated rail bridge, CRT screens, arcade entrance, vending machines | ARCADE sign + entrance mosaic, giant CRT face with pixel invaders, VS tower, vending machines, arcade cabinet + cable spool foreground |
| **3 · Rooftop Marquee** | Open sky, huge moon, rooftop slab, water tower, giant billboard | Syndicate-eye billboard titled THE CURATOR, water tower, AC units, hazard strip, paint cans, satellite dish; billboard flips from “COLOR IS A PRIVILEGE” to “NEON NEVER DIES” when lit |

- Drained palettes keep a cool navy base with selectively dimmed magenta/cyan/yellow; lit palettes raise saturation, warmth, window lights, and moon glow.
- Floor/combat band is kept lower-contrast (y ≈ 500–640) so characters and telegraphs read clearly.
- All signs, windows, puddles, and props are code-drawn; no external images.

## In-world readability

- **Telegraphs** are drawn on the ground layer before actors: translucent red/magenta/yellow boxes, ellipses, shrinking inner rings for timed blasts, and chevrons/arrows for dashes. Every dangerous pattern is visible on the floor, not color-only.
- **Boss attacks:** slam = full-lane magenta box; sweep = orange box; charge = long magenta lane; rain = three circular markers with shrinking rings and falling paint drops.
- **Spitter globs:** circular marker from windup start; a green glob arcs from Spitter to target during the last 560 ms.
- **Player affordances:** cyan ring under Rin on the ground; enemy health bars only when damaged or elite; boss bar in HUD; marked enemies show a floating magenta diamond; Stain stacks show green/violet bubbles.
- **Projectiles:** Echo/Ricochet waves are cyan chevron blades with trails; Chromatic Echo bolts are green orbs with trails.

## Motion & juice

- Poses are keyframed: windup → strike → settle → guard, with ease-out snaps. Each character state (idle, walk, dash, jump, dive kick, landing, hurt, launched, down, getup, phase, dead) has a distinct pose.
- Hit feedback stack: global hitstop (55–120 ms), flash, tint flash (WebGL), impact ring/crescent on heavy hits, sparks, camera shake (directional feel via short duration), floating damage number, enemy knockback/launch, HUD combo pop.
- Camera: slight 1.015 zoom to hide shake edges; shake intensity 0.0016 + power × 0.0014 capped at power 4; can be disabled (smaller on screen shake toggle).
- Ambient: district-dependent rain density, background drift, lantern/neon flicker on the lit layer, falling-blast arcs, color-return flash on room clear.

## UI visual system

- Dark glass panels with 2 px indigo/cyan borders, 16 px radius, and hard offset shadows (`0 6px 0` ink) for an arcade poster feel.
- Primary buttons: cyan fill, ink text, 3 px ink border, hard bottom shadow, shift on press. Yellow for rewards/continue, magenta for start/next/pause emphasis, ghost for secondary actions.
- Title: oversized skew-italic logo with multi-layer offset shadows (magenta/ink/cyan), splat dots, yellow “INK”.
- Reward cards: rarity chip, archetype label color, glyph tile, name, rule text, stack indicator, TAKE footer; hover lifts 4 px.
- HUD: HP bar magenta→coral, Ink bar cyan with pulsing yellow highlight when full; right card shows Chroma + room type/wave; boss bar top-center; combo top-right in rotated yellow Bungee; hints bottom-left with key badges reflecting active bindings/device.
- Accessibility notes: high-contrast text, large button targets, focus-visible outlines, telegraphs use shapes + text banners as well as color, screen shake toggle, volume controls. No flashing faster than ~4 Hz.

## Do / Don’t

- **Do** keep signals (danger, reward, healing) consistent across telegraphs, cards, and UI.
- **Do** bake heavy visuals once; animate cheap transforms.
- **Do** review with screenshots at 1280×720 after visual changes.
- **Don’t** add external image/audio files or frame-by-frame sprite sheets.
- **Don’t** rely on tint for gameplay-critical information (Canvas fallback ignores tint).
- **Don’t** introduce gradients/noise into the combat band that hurt character silhouette readability.
