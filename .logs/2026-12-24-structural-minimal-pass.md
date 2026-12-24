# Build log — 2026-12-24 — NEON INK structural minimal pass (LF2-simple rigs + quiet UI)

Second pass on user feedback (`feedback.txt`): still arcade/noisy, assets too detailed (use LF2 as a simplicity reference), HUD/UI/menu too much, target a professional neon-minimal beat 'em up roguelike.

The earlier `d916859` pass changed palette/typography but kept the information density and detailed character art. This pass removes structure instead of reskinning it.

## What changed

### Characters (`src/game/rigs.ts` rewritten)
- Rebuilt all 7 rigs as LF2-simple flat shapes: head/hair, torso, two arms, two legs and at most one signature prop.
- One flat main tone + one flat shade + one neon accent per fighter; single ink outline (`LINE = 3.0`); no gradients, highlights, knuckles, laces, pockets, zippers, straps or trims.
- Minimal faces: Rin one eye dot; hooded enemies dark opening + one visor bar; Spitter paper mask + two mint eyes; Curator ivory mask + rose slit.
- Signatures only: Rin sand scarf ribbon; Gilded Dull gold halo arc; Spitter single tank; Curator gold arc, coat tail and simplified paint roller.
- Global fighter scale reduced from 1.16 to 0.94 (~110–130 px tall). Title showcase uses a larger 1.46 pose for presence. Player ground rings removed.

### Backdrops (`src/game/backgrounds.ts` rewritten)
- Three sparse compositions baked drained + lit:
  - Lantern Market: three building masses, central hall `LANTERN` sign, five flat bulbs on one line.
  - Arcade Alley: two alley walls + low back wall, `ARCADE` sign, big screen with concentric cyan/rose ring emblem and two side strips.
  - Rooftop Marquee: water tower silhouette, billboard with ring + dot + `THE CURATOR` / `NEON NEVER DIES`, one pale moon disc.
- Removed stars, clouds, moon halo, far skylines packed with windows, window grids, puddles, floor seams, perspective lines, lantern halos and neon glow. Floor is one gradient + horizon hairline (+ optional soft reflection when lit).
- Billboard wording is identical in drained/lit canvases so the color-return cross-fade never ghosts.

### Combat FX & HUD overlays (`src/game/GameScene.ts`)
- Removed rain system, background flicker and background drift.
- Floaters: pool 12, Sora 600 18 px (22 px heavy), 3 px stroke; coalesce rapid hits on one target; removed +Chroma, MARK, CRIT, GUARD, stain tick, PHASE 2 and PAINT RAIN text floaters.
- Hits: 3/6 sparks light/heavy (cap 70); rings only for heavy, player hit, burst, shockwave, boss slam/phase, elite/boss KO, room clear, second wind and mark burst. Single-outline rings; slash is one clean arc without a paper inner stroke.
- Telegraphs: one fill + progress + 2.5 px outline (direction arrow removed). Timed blasts: fill + outline + one shrinking inner ring, no crosshair ticks. Zones: fill + one outline, no rotating pools.
- Enemy bars: 30×3 px (40×3 elite), shown only after HP loss; no bars on full-health elites. Phantom Mark is a single rose pip; Stain is up to five static pips.
- Flashes reduced to alpha 0.035–0.1; shakes shortened/reduced; combo label removed from HUD.

### UI / menus (`src/styles.css` rewritten; `src/app.ts` markup simplified)
- Global: near-opaque ink screens (no ghost scenery behind menus), typography-led layout, no nested panels/kickers/chips/footers. Borders mark only clickable rows or section tops.
- **Title:** wordmark + Start/Continue Night Run (paper button), Hideout (marks · unlocks), Options + one stats line. Removed kicker, tagline, blurb, button hints, stat pills, footer microcopy, version badge and logo splat references. How to Play moved into Options.
- **Options / How to Play:** plain header meta + quiet How to Play button; profile pills, tabs, hairline binding rows, audio/deadzone/toggles in two borderless sections. How to Play overlay has four text sections and closes under Escape without leaving Options.
- **Style select:** borderless list rows with glyph, name, tagline, description and Selected/Choose state; side column holds stats line, seed, Ascension pills/description and bottom-pinned Start. Removed stat boxes, helper panels and rules note.
- **Hideout:** two-column list of 8 hairline rows with icon, kind/name/description and quiet cost button/Owned. Removed cards, title chips and footer economy text.
- **Intro:** three poster columns with flat bar/eye/ray art and shorter captions; hairline footer with run meta + primary button.
- **Map:** single route view. Header holds route title + style/seed and plain HP/Ink/Chroma/Rerolls/Cleared summary. Removed right rail/loadout card/tag card/abandon card, district subtitles and per-node descriptions. Nodes show glyph + label + state mark; hover/focus updates one detail line at bottom. Tags sit in one strip; Abandon Run is a quiet two-step text action.
- **Reward:** three hairline tag columns (rarity-tinted top border, glyph, name, meta, effect, stack, Take); quiet reroll + token line; owned tags in one strip. Removed repeated header chips/sub copy.
- **Supply:** three full-width hairline rows (icon, name/meta/description, price, quiet gold-outline Buy); footer note + paper Leave supply button.
- **Refuge:** two large choice rows with glyph, title, one-line effect and accent action; removed kicker/helper paragraphs.
- **Results:** centred 1080 px report with 46 px banner, 3×2 borderless stat grid, meta line, tag strip, vertical route list and 3 actions. Removed result panel box, stat cells, chips, note boxes and extra labels.
- **Combat HUD:** unframed top-left RIN/style + 14/12 px bars (values inside), top-right wave/room type + Chroma, bare gold combo number, boss bar only during boss. Hints cut to 4 items (Attack, Jump, Dash, Ink Burst) and fade after 5 s. Banners shortened to title + optional one-line sub; wave-clear banner removed.
- **Pause:** blurred overlay, 36 px `PAUSED`, Resume / Options / Abandon Run, one keybind line.
- Tests/tools: `tests/e2e/smoke.spec.ts` updated for the new title and How to Play under Options; `tools/shot-extra.mjs` updated likewise.

### Docs & screenshots
- Rewrote `docs/art-bible.md` with concrete shape/stage/FX/interface budgets.
- Updated README, PLAN, `docs/test-plan.md`, manifest descriptions and credits unchanged (Sora/Manrope).
- Refreshed all 9 screenshots in `docs/screenshots/`.

## Verification

- Unit: **54/54** passing.
- E2E: **14/14** passing (Playwright headless Chromium, 1.7 min).
- Build: clean (`tsc --noEmit` + Vite): JS 1,743.95 kB raw / 470.42 kB gzip; CSS 34.69 kB / 7.16 kB gzip; 12 Sora/Manrope font files.
- Validate: 0 problems (7 code-generated groups + 3 external packages/fonts).
- Production preview smoke on :4173: title + live bot-win combat, zero errors, Canvas auto-fallback.
- Soak: `QA-WIN-1` Street A0 all unlocks — full victory, zero page/console errors.
- Perf (headless software Chromium, Canvas auto-fallback): title **59.9 fps** (p95 23.2 ms), 3-enemy combat **59.9 fps** (p95 23.7 ms).
- Visual QA: full flow `01-title` … `17-victory` plus settings/How to Play/intro; extra manual pass covered Telegraph, Pause, Arcade Alley map/combat drained + lit, Rooftop Marquee lit boss. Zero errors.

## Still manual / unchanged gaps

- Physical gamepad connection/rebinding/rumble/deadzone/Start.
- Real-GPU WebGL visual/perf confirmation (expected 60 fps).
- Human difficulty/fun pass (Room 6 elites + Curator phase 2, Ascension curve, healing frequency).
