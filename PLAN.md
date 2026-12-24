# NEON INK — Game Plan v1.1 (Roguelike + Custom Controls) — DELIVERED

**Working title:** NEON INK  
**Platform:** Desktop browser, 16:9 (1280×720 design resolution), single-player, keyboard + gamepad + mouse menus  
**Stack:** Phaser 4.3.0 + TypeScript 7 + Vite 8; DOM/CSS UI; Web Audio synthesis; Playwright + Vitest  
**Location:** `D:\beat-em-up`  
**Status:** v1.0 complete — all milestones M0–M6 delivered and verified (see Delivery status below)

---

## 1. Vision

**Pitch:** A focused 2.5D neon-noir beat ’em up roguelike set in a drained night market. Rin, a street artist, fights through the Chroma Syndicate to bring color back to a city they drained grey.

**Design pillars**

1. **Feel first** — snappy 3-hit combos, hitstop, single-shape readable telegraphs, fair crowd control.
2. **Quiet, iconic look** — minimal neon-noir: LF2-simple flat-color fighters with one ink outline, sparse backdrops with one neon landmark per district, and a typography-led interface with negative space instead of panels.
3. **Small and finished** — a complete 6-room + boss roguelike run with real build variety, meta progression, and replayable Ascension levels.
4. **Testable from day one** — deterministic 60 Hz simulation, input-driven bot, Playwright browser QA, unit tests, and human-style playtesting.

**Story delivery:** three-panel comic intro and ending text on the results screen. No dialogue system or voice acting.

---

## 2. Final v1.0 scope (delivered)

### Roguelike

- **Run structure:** 3 districts × 2 rooms + final boss.
  - Room 1: fixed opening Skirmish.
  - Rooms 2 & 4: Skirmish OR Supply/Refuge.
  - Rooms 3 & 5: Skirmish OR Elite.
  - Room 6: Elite OR Supply/Refuge.
  - Final room: The Curator (Rooftop Marquee).
  - At least one Supply and one Refuge are guaranteed across rooms 2, 4, 6; odd rooms always offer combat choices.
- **Room types:** Skirmish (2 waves → Ink Tag + Chroma), Elite (2 waves with an elite → better rarity odds + Chroma), Supply (3 offers: tag, heal, reroll token or +10 max HP), Refuge (Rest: +30% max HP; Meditate: random Ink Tag), Boss.
- **Districts:** Lantern Market (D1, Dull/Rusher), Arcade Alley (D2, adds Spitter; Elites), Rooftop Marquee (D3, heavier waves; Curator).
- **Enemies:** Dull, Rusher, Spitter; elites Gilded Dull (armored slam) and Neon Rusher (fast double-pressure dash); boss **The Curator** with two phases (slam, sweep, charge; phase 2 at 50% HP adds Paint Rain and summons two Dulls, faster cooldowns).
- **Hero:** Rin. 3-hit combo (Jab → Cross → Finisher), jump + dive kick, dash with i-frames and charges, Ink Burst (100 Ink AoE with i-frames, knockback/launch).
- **24 Ink Tags:** 20 base + 4 Hideout-unlockable, across Fists / Flow / Ink / Grit; stackable and unique tags.
- **3 starting styles:** Street (default), Flow (unlock), Ink (unlock).
- **8 Hideout unlocks:** Flow, Ink, 4 tags (Ricochet Ink, Double Step, Chromatic Echo, Tough Hide), +1 reward reroll, start runs with 25 Ink.
- **Economy:** Chroma (in-run; kills + room clear bonuses; spent in Supply; scaled by Ascension), Ink Marks (permanent: 2/room, 4/elite, +15 win), reward reroll tokens (1/run + Hideout + shop).
- **Ascension 0–5:** unlocked after first win; +12% enemy HP, +8% enemy damage, +10% shop prices, −5% Chroma per level; elites gain extra backup at Ascension 3+.
- **Persistence:** run snapshot saved at map screens with Continue Run; meta and settings saved separately; all sanitized on load. Active combat and pending reward/shop aren't saved; the previous map snapshot remains intact.
- **Seeds:** deterministic; shown on map/results; optional custom seed input (sanitized uppercase A–Z/0–9/underscore/hyphen, max 20 chars).

### Customizable controls

- **Keyboard:** all 9 actions rebindable (Left, Right, Up, Down, Attack, Jump, Dash, Ink Burst, Pause).
- **Controller:** Attack, Jump, Dash, Ink Burst, Pause rebindable to face buttons, shoulders, triggers, or stick clicks. Movement fixed to left stick + D-pad (per design).
- **3 input profiles** (A/B/C), independent keyboard + controller layouts, switchable at any time; per-device reset, whole-profile reset.
- **Conflict handling:** Swap / Replace (unbinds the other action) / Keep old.
- **Reserved system controls:** `Esc` and controller `Start` always pause/resume and cancel menus/capture; D-pad/Back/Guide are reserved and rejected with a clear message.
- **Analog deadzone** slider 0.10–0.40, **vibration** toggle (when supported), **screen-shake** toggle.
- **Audio:** master / music / SFX volume sliders.
- **Glyph hints:** four compact HUD hints (fading after 5 s) and the pause/options screens reflect active bindings and last-used device.
- **Persistence:** versioned localStorage with safe fallback and sanitization; changing bindings applies immediately without restart.
- **Rebinding UX:** capture overlay consumes next input; `Esc` cancels keyboard capture, `Start` cancels controller capture; game/menu input is blocked while capturing.

### Presentation & audio

- **Art:** 100% code-drawn, **minimal neon-noir** direction (structural minimalism + character readability passes after v1.0 feedback): 7 compact, silhouette-tested rigs across 5 proportion families (Rin medium hero; Dull squat brute; Rusher/Neon tall runners; Spitter hunched thrower; Gilded heavy brute; Curator tall boss). Flat fills, baked dark back limbs, one ink outline, separate shoulders (`shoulderX`), neck gaps, directional boots; per-character guard/idle stances; one signature prop each (Rin scarf, Spitter tank, Gilded pauldrons/gauntlet, Neon Rusher long scarf, Curator halo/coat/roller). 3×2 sparse backdrops (2–3 masses + 1 landmark + ≤6 lights each), no rain/puddles/seams/particles, fighters at 0.94× scale. Palette: stage `#060911`, ink `#0A0F1C`, paper `#F1ECE2`, muted `#97A2BA`, cyan `#9CE6FF`, rose `#EB9CB5` (scene `#E89AB0`), gold `#F2D79A`, mint `#A8DCC4`, amber `#F0B784`, red `#E88A96`, periwinkle `#B3BFE6`. See `docs/art-bible.md` and `docs/screenshots/roster.png`.
- **Typography:** Sora (display), Manrope (body), bundled locally. Titles are title-case Sora 600 with one cyan emphasis; labels are sparing small caps.
- **Interface:** editorial, typography-led. Title = wordmark + Start/Continue, Hideout, Options + one stats line. Map = three route columns + summary strip + hover detail line (no right rail). HUD = unframed top-left bars and top-right wave/Chroma, bare combo number, four hints that fade after 5 s. Reward/Supply/Refuge = hairline rows/columns with one action each. Options holds How to Play and the full controls list.
- **Audio:** 50+ synthesized SFX; two original procedural music loops (stage 108 BPM, boss 132 BPM); no audio files.
- **Juice (strict budget):** hitstop, soft hit flash (WebGL), directional shake, 3/6 sparks on light/heavy hits (cap 70), one clean slash arc, single-line rings only on heavy/player/burst/shockwave/boss/elite-KO/clear, one ground shape per telegraph, coalesced 18–22 px damage numbers (pool 12), bare combo number, single wave/boss banner, color-return crossfade. No rain, ambient drift, ground ring, scanlines or grain.

### Out of scope (post-launch backlog)

- Additional districts/rooms, heroes, bosses, or tag sets beyond the 24
- Local co-op or online multiplayer
- Daily runs, leaderboards, cloud saves
- Touch controls / mobile layout
- Electron/Tauri/Steam wrapper
- Remappable menu navigation or analog axis remapping
- Multiple simultaneous controllers

---

## 3. Technical plan & delivery

| Area | Decision | Status |
|---|---|---|
| Engine | Phaser 4.3.0; custom pure-TypeScript simulation | Done |
| Build | Vite 8 + TypeScript strict (`tsc --noEmit`), static `dist/` | Done |
| Rendering | Code-drawn rig textures + baked backdrops + two Phaser Graphics FX layers; DOM HUD/UI | Done |
| Simulation | Fixed 60 Hz deterministic `CombatSim`; seeded `Rng`; events for renderer/audio | Done |
| Input | Action-based `InputManager`; 3 profiles; rebinding capture; reserved system pause | Done |
| Audio | Runtime Web Audio SFX + procedural music sequencer; zero audio files | Done |
| Performance | Adaptive WebGL ↔ Canvas fallback; `sdfShapes: false`; baked textures; lit-layer overdraw culling; pre-baked districts | Done — ~59 fps headless software |
| Tests | Vitest (unit) + Playwright (E2E, real-time + bot) + bot soak + asset validator | Done |
| Docs | README, PLAN, AGENTS, art bible, combat design, test plan, credits, manifest | Done |

### Project layout (top level)

```
index.html, src/main.ts, src/app.ts, src/styles.css
src/core/   types.ts, input.ts, storage.ts, audio.ts
src/game/   data.ts, rng.ts, map.ts, tags.ts, run.ts, combat.ts, bot.ts,
            rigs.ts, pose.ts, backgrounds.ts, GameScene.ts
tests/unit/ data-run, input, combat, tags
tests/e2e/  smoke, controls, combat, roguelike (+helpers)
tools/      bot-run.mjs, visual-qa.mjs, visual-qa-boss.mjs, validate-assets.mjs, fps checks
docs/       art-bible.md, combat-design.md, test-plan.md, screenshots/
public/assets/manifest.json
```

---

## 4. Milestones — status

| Milestone | Planned deliverables | Status / evidence |
|---|---|---|
| **M0 — Foundation** | Repo, docs, Vite + Phaser scaffold, action-based InputManager, debug hooks, test harness | **Done** — build + boot E2E pass; Playwright & Vitest configured |
| **M1 — Graybox Combat** | Movement, 3-hit combo, dive kick, dash, Ink Burst, hitboxes, hitstop, dummy Dull, HP/defeat/results | **Done** — combat + tag unit tests; real-time input E2E (move/attack/jump/dash/pause) |
| **M2 — Roguelike Core Graybox** | Seeded map, node types, waves, tags, Chroma, shop, refuge, run save/continue, boss & phase 2 | **Done** — map/run unit tests; support-path E2E; save/reload Continue E2E; boss unit test |
| **M3 — Controls & Settings** | Full rebinding UI, 3 profiles, conflicts, deadzone, rumble, shake, volumes, reserved pause, persistence | **Done** — 4 controls E2E tests incl. simulated gamepad, custom keys driving combat, persistence, reserved Start/Esc |
| **M4 — Neon Ink Art & Audio Pass** | Rin, 6 enemies + boss rigs, 3 districts × drained/lit, HUD/menus, VFX, SFX, 2 music loops, intro comic, results | **Done** — all code-drawn; visual QA screenshots; WebGL + Canvas paths verified error-free |
| **M5 — Full Roguelike Content & Meta** | 24 tags, 3 styles, 8 Hideout unlocks, Ink Marks, Ascension 0–5, final shop/refuge content, balance pass | **Done** — tag catalog tests; Hideout/Flow/Ascension E2E; bot soak all styles + Ascension |
| **M6 — Balance, QA & Release Candidate** | Bot soak, balance tuning, performance, cross-checks, manifest/credits, `dist/`, docs | **Done** — see final QA below; static build produced |

---

## 5. Acceptance & verification

### Automated gates (all green)

- `npm test` — **54 unit tests** across 4 files.
- `npm run test:e2e` — **14 Playwright tests** across 4 specs (smoke, controls, combat, roguelike), including a full bot run victory on seed `QA-WIN-1`.
- `npm run build` — TypeScript strict check + Vite production build (`dist/`).
- `npm run validate` — asset manifest: 7 code-generated asset groups, 3 external packages/fonts, no hidden external image/audio asset references.

### Bot soak results (UI flow + real InputFrames via deterministic sim)

| Seed / case | Style | Ascension | Unlocks | Result | Notes |
|---|---|---|---|---|---|
| QA-WIN-1 (E2E) | Street | 0 | All | Victory | 7/7 rooms, boss defeated, 41 marks |
| SOAK-1 | Street | 0 | Base | Victory | 41 marks |
| SOAK-2 | Street | 0 | Base | Victory | 41 marks |
| SOAK-3 | Street | 0 | Base | Victory | 41 marks |
| SOAK-4 | Street | 0 | Base | Victory | 41 marks |
| SOAK-FLOW | Flow | 0 | Base | Victory | Flow stats (90 max HP) verified |
| SOAK-INK | Ink | 0 | Base | Victory | Ink style verified |
| SOAK-ASC5 | Street | 5 | All | Victory | Ascension scaling verified |
| SOAK-ASC3 | Flow | 3 | All | Victory | Ascension + Flow verified |

All soak runs: zero page/console errors, zero unhandled rejections. The bot uses a careful kiting/dash/jump policy and may outperform casual human play; treat these as stability and completion checks, not difficulty proof for humans.

### Performance

- Headless Chromium + software GL: rendered title and 3-enemy combat at **~59.9 fps** after auto-selecting Canvas (previously ~10 fps with software WebGL). p95 frame interval ~23 ms in the short telemetry window.
- WebGL path (`FORCE_WEBGL=1`) verified with zero errors; software WebGL is slower, which is expected without GPU hardware. Real-GPU target is 60 fps.
- No runtime downloads; JS bundle ~1.74 MB raw (470 kB gzip) including Phaser; CSS ~35 kB (7.2 kB gzip); 12 Sora/Manrope font files.

### Manual / human checks

- Full visual pass of all screens via Playwright screenshots (title, intro, style, hideout, map steps 0/2/boss, combat in all three districts drained + lit, telegraph, pause, reward, shop, refuge, boss, results, controls keyboard/gamepad, settings, How to Play inside Options).
- Character readability pass: `node tools/rig-sheet.mjs` contact sheets (idle, move, attack, hurt, pure silhouettes, 7 close-ups) reviewed at gameplay scale and 2× zoom; forced-WebGL roster rendered error-free to confirm baked back-limb shading matches Canvas.
- Real-time keyboard input, pause freeze, remapped keys, and gamepad (simulated) verified in browser.
- Real physical controller hardware test remains a user-side check (see `docs/test-plan.md`).

---

## 6. Known limitations & post-launch ideas

- Compact branching map (no random multi-path graph beyond the six-room template).
- One boss, one hero rig, 3 enemy archetypes (plus 2 elite variants).
- Physical controller rumble/connection behavior depends on browser/OS; no headless hardware test.
- Music is original procedural synth; a composed/CC0 track could replace/extend it in the future (asset manifest supports adding entries).
- Touch/mobile controls are not implemented; game targets keyboard/controller on desktop browsers.
- Post-launch backlog: extra districts/heroes/bosses/tags, daily seed runs, local co-op, desktop wrapper, controller glyph skin packs, accessibility options (colorblind palettes, remappable menu navigation).

---

## 7. Next steps (post-v1.0)

1. Human playtest pass for difficulty tuning (heal rates, enemy damage, boss HP, Ascension curves).
2. Optional second district set or additional hero using the existing rig/pose pipeline.
3. Optional extra music tracks or a licensed/composed soundtrack.
4. Packaging: itch.io HTML5 zip from `dist/`; optional Tauri wrapper for desktop.
