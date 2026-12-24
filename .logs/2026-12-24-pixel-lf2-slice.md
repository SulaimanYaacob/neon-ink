# Build log — 2026-12-24 — pixel / LF2-simple vertical slice

User direction: the game did not feel like LF2; make it simpler, revise art & animation completely (pixel art allowed), LF2-like controls where `Defend + arrow + Attack` produces supers, running animations, double jump, mana, utility pickups with recognizable researched icons, wake-up invulnerability after knockdown, high replayability with a roguelike system, sensible/easy UI navigation. Then: **“Proceed. (Keep it simple we'll get into more complicated stuff soon but not now).”**

This pass delivers the requested slice end-to-end and leaves deeper systems (training room, tag pictograms, inventory persistence, retro audio pass, optimisation) for later.

## Root causes / design problems found

- Presentation was vector puppets with smooth limb tweens and editorial DOM typography — not pixel art and not LF2-simple.
- Combat used dedicated Dash and Special buttons instead of three action buttons + directions.
- No run state/animation (walk only, no momentum), no double jump, no resource economy beyond a 0–100 Ink bar only usable at full, no block/roll, only one super.
- Launched enemies could be hit again the instant they touched the ground / while standing up; hitEnemy only checked `invulnMs`, which was not set on landing, and non-direct sources could still interact.
- No utility pickups or item HUD.
- HUD hints faded after 5 s, commands were only in options, and buttons couldn't be reached with arrows/gamepad in menus.

## What changed

### Pixel pipeline (new)
- `src/game/pixelCore.ts`: `PixBuf` software rasteriser (hard rect/disc/ellipse/line/poly, 1 px auto 4-neighbour outline, 90° rotation, mirror, nearest-neighbour ×2 canvas export). Logical art grid = 640×360 inside 1280×720.
- `src/game/pixelChars.ts`: all 7 fighters + 2 Rin style variants rebuilt as pixel sprites on a 72×80 grid with leg IK/FK arm skeleton, per-character head/prop details and flat palettes. Discrete frame tables (`PIXEL_ANIM_FRAMES`): idle 4, walk 6, run 6, jump/fall/land, double-jump flip 4, jab/cross/finisher 3, Streak 3, Dive 2, Guard 2, Roll 4, Burst 3, Wave 3, Rising 2, Slam 3, Item Throw 2, enemy swing/throw/streak, Curator bossSlam/Charge/Rain/Phase, hurt/launched/down 2/getup 2/KO. Rim (pale-blue outline) variants baked for down/getup. HUD portrait crop.
- `src/game/pixelItems.ts`: Ink Soda, Paint Carton, Chroma Bomb, Guard Badge definitions + 16×16 icons, world textures and DOM data URLs.
- `src/game/backgrounds.ts`: rewritten to 640×360 pixel arenas ×2 for 3 districts × drained/lit, with 5×7 bitmap `LANTERN`/`ARCADE`/`INK` signage, lantern row, cabinets, marquee bulbs, pixel moon.
- `src/game/GameScene.ts`: rewritten around pixel frame selection (`pickFrame`, attack phase timings from `COMBAT_MOVES`), variant idle fallback, 2× Rin showcase, pixel FX (square sparks, dotted block rings, blocky slash arcs, bar projectiles, pixel bomb/glob/rain), pickup sprites, pixel Silkscreen floaters, stage-bottom hints. Old `rigs.ts` / `pose.ts` removed.
- `src/main.ts`: `pixelArt: true`, `antialias: false`, `roundPixels: true`; waits for Silkscreen before boot.
- Package: added `@fontsource/silkscreen@5.3.1` (SIL OFL); Sora/Manrope kept as fallback.

### Controls & combat (`src/game/combat.ts`, `src/core/input.ts`, `src/core/types.ts`, `src/core/storage.ts`)
- Actions: `left/right/up/down/attack/jump/defend/pause`. Defaults: Arrow keys + J/K/L/Esc; pad X/A/B + Start. `InputFrame = {moveX, moveY, attack, jump, defend}`; Defend is held. Added `pollMenu()` for D-pad/stick/A/B menu edges.
- States added: `run`, `guard`, `roll`. Air jump flags (`airJumpsLeft`, `doubleJumped`, `airAttackUsed`) moved onto Fighter.
- **Run:** hold 0.35 s or double-tap (300 ms release window); 360 px/s (Flow 422); dust events; run Attack = Streak; run jump keeps momentum; cancels on release/reverse/guard.
- **Double jump:** one free air jump (`vz 510`, Flow 570), flip animation timer in ActorView; resets on landing/roll.
- **Guard:** hold Defend → chip 20% (Tough Hide applies), no launch/flinch, immediate release; Guard Badge integrates before HP.
- **Evade Roll:** Defend + Jump; 340 ms, 560/430 px/s, i-frames 250 ms (+40/Ghost Step, +30 Flow), cooldown 420 ms × Flow 0.75 × Slick Steps, 0 with Double Step; neutral = backstep; replaces dash tags.
- **Specials:** Ink Burst 35 MP (invuln 340 ms, radius 150 × Ink 1.12 × Big Burst), Chroma Wave 25 MP (turns facing, projectile speed 720, radius 34, 950 ms, pierces), Rising Ink 30 MP/Flow 24 (leap, launcher, launchVz 640), Paint Slam 30 MP (radius 128 × Big Burst; air dive version). Fresh Defend edge clears stored direction; 200 ms Defend buffer; no MP → `noMp` event and no attack.
- **MP:** starts 50 (run +25 Fresh Can +25 Ink style + Overflow), no passive regen, +3 × inkGainMul per clean direct melee hit, +20 room clear, +35 soda, cap 100. Ink style = ×1.25 gain + stronger supers, full melee.
- **Knockdown i-frames:** `updateLaunchPhysics` sets `invulnMs = down + getup + 150 ms` (enemy 430+240+150; player 500+250+150); getup re-asserts and standing clamps ≥150 ms. `hittable()` filters dead/spawn/down/getup/invuln and gates hitEnemy, melee loops, wave projectile (not consumed), blasts, Rising/Slam, Shockwave, Echo. HitPlayer already rejected invuln/down/getup + roll i-frames.
- **Pickups:** `Pickup` entities with pop physics; drop on KO (boss 100% Carton, elite 70%, normal 32%, pity after 3 normal/2 elite kills), weighted by need; Ink Soda +35 MP, Paint Carton +30 HP, Guard Badge `shield=1` full absorb + 500 ms invuln, Chroma Bomb fills one `heldItem` slot and replaces next Attack with `item_throw` (bomb lands 200 px ahead after 440 ms, radius 70, 20 dmg launch). Leftovers auto-collected on room clear with the +20 MP bonus.
- Enemy opening cooldown 600/700 ms so room starts can be read.
- Old dash/special references removed from tags, bot and defaults. Tag descriptions for Slick Steps/Ghost Step/Splat Dash/Phantom Mark/Double Step/Overflow/Quick Dry updated.

### Bot (`src/game/bot.ts`)
- Emits new InputFrames. No dash logic. Uses neutral `defend+attack` bursts when MP ≥35 near vulnerable enemies / in emergencies; combo chain unchanged. Deterministic full run victory retained.

### UI / UX (`src/app.ts`, `src/pixel.css`, `src/styles.css`)
- New `src/pixel.css` loaded after base stylesheet: Silkscreen everywhere, dark square panels, 2–3 px borders, hard offset shadows, square buttons with press feedback, scanline stage overlay, pixel HUD cards, pixel map/reward/shop/refuge/results/settings/hideout.
- Title: kicker + pixel wordmark + Start/Continue + Move List + Hideout + Options + stats; 2× pixel Rin showcase on Lantern Market.
- HUD: portrait, RIN/style, HP bar, MP bar (`MP n / 100`), item slot (`CHROMA BOMB` highlighted + hint `J: THROW BOMB`), Guard Badge pip, stage/wave/Chroma card, persistent live-binding hints (`Attack`, `Jump x2`, `Defend`, supers/roll combo).
- Move List & How to Play overlay rewritten with the new commands + four utility items, opened from Title and Options; all keycaps use live bindings and ASCII labels (`LEFT`, `RIGHT`, `UP`, `DOWN`).
- Pause overlay redesigned to two columns: Resume/Options/Abandon + command reference sheet; Chroma Wave key row simplified to `LEFT/RIGHT`.
- Arrow-key focus navigation for menus/overlays/pause; gamepad menu edges via `pollMenu()` + shared `moveFocus/activateFocused/handleEscape`.
- NoMp HUD flash + sound, block/pickup SFX added to `audio.ts`; new `handleSimEvents` cases for guard, pickup, drop, throw, slam, doubleJump, roll, specialStart, noMp.
- Settings/action lists updated to Defend; keyboard hints updated. ASCII-only arrows/dashes where Silkscreen lacks glyphs.
- Debug hooks: `spawnPickup(kind,x?,y?)`, `calmEnemies(ms)`, `showItemSheet()`, lineup states extended; `rigLineup` states `run/burst/jump/guard/roll/down/getup`.

### Tooling / docs
- `tools/rig-sheet.mjs` updated to pixel sheets (10 states), 3× close-ups, Silkscreen labels.
- New `tools/pixel-qa.mjs` (15-screenshot pixel pass) and `tools/pixel-shot.mjs`.
- Regenerated docs screenshots: title, combat, combat-doublejump, combat-burst, movelist, items, pause, map, reward, boss, controls, victory, refuge, roster, roster-silhouette, run, attack-sheet, closeup-rin, closeup-curator.
- Rewrote `docs/art-bible.md`, `docs/combat-design.md`, `docs/test-plan.md`, `README.md`, `PLAN.md`; updated `AGENTS.md`, `CREDITS.md`, `public/assets/manifest.json`, `index.html`.
- Deleted obsolete `src/game/rigs.ts` and `src/game/pose.ts`.

## Verification

- Unit: **76/76** pass across 5 files (`data-run` 19, `input` 9, `combat` 12, `tags` 14, `lf2` 22). New tests cover run/double jump, guard, roll, four supers + costs + no-MP/no-stale-direction, air slam, MP economy, enemy and player wake-up immunity, wave pass-through, all four pickups + slot + auto-collect.
- E2E: **16/16** pass (Playwright headless Chromium, ~1.3 min): smoke 4 (incl. arrow-key menu nav + Move List), controls 4, combat 4 (real-time arrows/J/K/L, double jump, guard, roll, pause, >45 fps; real-time Chroma Wave + pickups + bomb + Burst; remapped keys; HUD), roguelike 4 (incl. full bot run on `QA-WIN-1`).
- Build: clean (`tsc --noEmit` + Vite). JS ~1,789 kB raw / ~484 kB gzip; CSS ~62 kB / ~11 kB gzip (includes Silkscreen).
- Validate: 0 problems — 7 code-generated groups, 4 external packages/fonts (Phaser, Silkscreen, Sora, Manrope), 20 source files with no external asset references.
- Bot soak: `node tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll --verbose` → victory, 7/7 rooms incl. boss, zero console errors.
- Visual QA: rig-sheet (all state sheets + silhouette + closeups), pixel-qa (15 shots) and visual-qa (full UI flow through boss/results) all ran with zero errors; inspected title, move list, item sheet, map, run, double-jump flip, burst, roll + blue-rim downed enemy, pause sheet, pickup/HUD slot, bomb throw, style select, settings, reward, supply, refuge, boss fight, results, hideout.
- Preview smoke (`tools/check-preview.mjs` against `dist/` served on :4173): title + live bot-win combat, renderer 1 (Canvas auto-fallback), zero errors.
- Headless FPS (`node tools/fps.mjs`): title 60.0 fps (p95 18 ms), 3-enemy combat 60.0 fps (p95 18.8 ms). Performance remains out of focus per direction.

## Still manual / gaps for next slice

- Real physical controller menu nav/rebinding/rumble/deadzone, real-GPU WebGL visual check, human difficulty/fun pass (now with new supers/MP/economy).
- Training dummy room + input history (not built yet).
- 24 Ink Tag pictograms + deeper tag re-theme (still letter stamp tiles; dash tags only migrated to roll/MP).
- Run-level utility inventory / Supply item rows (bombs currently per room).
- Dedicated retro audio pass; intentional performance optimisation deferred until design lock.
- `tools/bot-run.mjs` and E2E rely on `calmEnemies`/stable UI selectors; keep hooks in sync when flows change.
