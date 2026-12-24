# Build log — 2026-12-24 — NEON INK minimal neo-noir polish pass

Addresses user feedback (`feedback.txt`): “Currently it looks arcady. Need to focus on polishing the game more. It's currently feels too noisy. It needs to be much more minimalistic.”

## What changed

- **Typography:** replaced Bungee + Rajdhani with **Sora** (600/700/800, display) and **Manrope** (500/600/700, body) via Fontsource; updated `main.ts` font preload, README, CREDITS, manifest, PLAN, art bible.
- **Backdrops (`backgrounds.ts`):** rewritten as sparse neo-noir compositions — large calm building masses, few ribbon windows, one string of 7 muted lanterns kept clear of the moon, clean concentric-ring screen emblem in Arcade Alley, calm water tower + billboard in Rooftop Marquee, soft un-outlined puddles. Removed the moon’s hard cut-out disc.
- **Rigs (`rigs.ts`):** matte palettes for all 7 characters, finer ink line weights (~0.74×), less busy Rin/Curator detail. Canvas-baked textures unchanged in structure.
- **GameScene:** restrained effect palette matching CSS tokens; Sora floaters with thinner outline and smaller pool (20); sparks cut to 8 heavy / 4 light (cap 150); thin rings/slashes; soft full-screen flashes (0.06–0.14 alpha); sparse slow rain (18/26/34 drops, 1.2 px lines); slim 36×4 enemy health bars; simpler zones and blast markers; firm 2.5 px telegraph outlines for readability; boss HUD no longer used for enemy bars.
- **UI (`styles.css` rewrite):** deep ink surfaces, hairline borders, 1 px focus outlines, no 3D shadows/glows/scanlines/skew/splats. Sora display + Manrope body scale; paper primary buttons with rose/gold variants and quiet ghost buttons; editorial title; aligned map header grid; compact reward cards; quiet shop Buy buttons; HUD with 16 px HP / 14 px Ink bars, no pulse animations, clean banners; minimal intro panels; fixed `.pill.is-active:hover` contrast bug; removed clipped `path-list` scroll; fixed `.hud-run` wrapping.
- **App/tools:** removed logo splat markup, dark-on-accent glyph colors for contrast, lighter map district subtitle width, fixed `tools/visual-qa.mjs` node-type check (`skirmish`/`elite` instead of nonexistent `combat`) so full visual QA reaches the boss and victory.
- **Docs/screenshots:** refreshed all 9 images in `docs/screenshots/`; rewrote `docs/art-bible.md`; updated README/PLAN/manifest/CREDITS.

## Verification

- Unit: **54/54** passing.
- E2E: **14/14** passing (1.9 min, headless Chromium).
- Build: clean (`tsc --noEmit` + Vite); JS ~1.78 MB raw / 480.5 kB gzip; CSS 34.8 kB (7.2 kB gzip); 12 Sora/Manrope woff/woff2 files.
- Validate: 0 problems (7 code-generated groups + 3 external packages/fonts).
- Production preview smoke: title + live bot-win combat, zero errors; Canvas auto-selected in software GL.
- Soak: `QA-WIN-1` Street A0 full run victory, zero console/page errors.
- Perf (headless software Chromium, Canvas auto-fallback): title 60.0 fps (p95 20.8 ms), 3-enemy combat 60.1 fps (p95 21.7 ms).
- Visual QA: full flow captured (`01-title` … `17-victory`), plus how-to, intro, pause, telegraph, Arcade Alley map/combat, shop, refuge, settings/gamepad.

## Remaining manual checks (unchanged)

- Physical gamepad connection/rebinding/rumble/deadzone/Start.
- Real-GPU WebGL visual/perf confirmation (expected 60 fps).
- Human difficulty/fun pass on Room 6 elites + Curator phase 2, Ascension curve, healing frequency.
