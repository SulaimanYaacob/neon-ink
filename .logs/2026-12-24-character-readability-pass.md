# Build log — 2026-12-24 — character readability pass (rigs, shoulders, per-character stances, contact sheets)

User feedback: the previous Rin rig looked messy/undefinable; **all** characters and enemies must be readable and definable. This pass redesigns the rig system and every character, with a repeatable silhouette/contact-sheet check.

## Root causes found

- Shoulders were placed only ±4 px from the spine (`ActorView.applyPose`), so arms on wide characters were buried inside the torso; only one fist or neither arm appeared outside the silhouette.
- The shared guard pose (`armB [18,102], armF [42,116]`) put both arms on the same side in front of the chest, producing a single beige mass over the face/chest.
- Back limbs relied on WebGL tint, so Canvas fallback showed no separation between front and back arms.
- Every character shared the same capsule head/torso/limb shape; only colour and tiny visor details changed. Elites were colour swaps.
- Rin's old scarf was a horizontal ribbon pointing sideways (read as wings), the face/eye was tiny, boots were mirrored rounded rectangles with no toe direction, and the outfit had an arbitrary waist band.

## What changed

### Rig system
- Added `RIG_META.shoulderX` per character; arms now attach at torso edges.
- Added baked darker back-limb textures (`rigTexBack`) for armUpper/armLower/legUpper/legLower; `ActorView` uses them for `*B` parts. Removed manual WebGL back-limb tint, so Canvas and WebGL readability match.
- Added per-character head lift `NECK` (4–8 px) to expose collar / separate head from torso.
- `guardPose` in `pose.ts` rewritten with a separate idle stance per character (arms separated, staggered legs, lead/rear limbs readable). Base Rin guard: `armB [-46,-20]`, `armF [33,126]`, `legB [-18,10]`, `legF [25,-4]`.
- New proportion families in `RIG_META`:
  - Rin medium athletic (head 32, torso 42, legs 24/26)
  - Dull short & wide (19/20, torso 40, armW 21, legW 22, head 37)
  - Rusher tall & lean (27/30, torso 42, armW 13, legW 15, head 30)
  - Spitter hunched medium (22/24, torso 41, legW 16, head 33)
  - Gilded Dull heavy (22/23, torso 45, armW 24, legW 24, head 39)
  - Neon Rusher tall & sharp (28/31, torso 42, head 31)
  - Curator boss (34/34, torso 62, head 46 + 26 px halo pad)
- Directional boot path (`bootPath`): shaft + forward toe + sole block; feet no longer mirrored bricks.
- Limb sleeves, forearms, fists and gauntlets drawn as distinct flat shapes; cuffs/wristbands where they reinforce identity (Rusher cyan, Curator gold).
- Outline `LINE = 3.2`; colours remain flat. `shade()` is used only to bake dark back limbs / flat facets.

### Character identities (`src/game/rigs.ts` rewritten)
- **Rin:** top-knot/bun + swept-back short ponytail, ink hair with bob fringe, clear eye + brow, teal cropped jacket with cream collar/ribbed hem, skin forearm + cream wrapped fist, rear hand trailing behind hip, sand scarf hanging from the back shoulder (two tails, anchored top at the back; rotates with `pose.scarf`), ink trousers, rose directional boots with paper soles. Proportions athletic; no random belt.
- **Dull:** square slate hood with a small back peak, dark face opening, rose visor bar, barrel jacket with flat back shade, huge round fists (dark gloves), short thick legs, chunky slate boots with rose soles. Heavy hanging-arm guard.
- **Rusher:** rose two-point swept-back crest, framed cyan visor on skin face, slim tapered jacket with cyan zip line, cyan wristbands, cream wrapped fists, long ink legs, ink boots with cyan soles. Wide forward-leaning sprinter guard with rear arm swept back.
- **Spitter:** pointed teal hood, large paper mask with two mint eye circles + dark mouth slit, deep-teal hoodie with diagonal mint tank strap, **big rounded mint canister tank on back** (56×64 texture, top cap, shaded band, offset far enough to protrude), mint gloves, slate pants/boots with mint soles. Guard: hunched, lead hand raised holding a mint fist, tank bulging behind.
- **Gilded Dull:** Dull family silhouette with gold hood + raised gold helmet crest placed behind the hood, rose visor, ochre gold barrel torso, **angular flared gold pauldrons** drawn over the shoulder joins, oversized gold **gauntlet blocks** with large ink fists, plum trousers, dark boots with gold soles. No halo (reserved for Curator). Wide arms-out guard.
- **Neon Rusher:** charcoal jacket, brighter mint two-point crest, framed mint visor, **mint lightning chevron** across the chest, mint gloves, tall long legs, mint directional boots with paper soles; **long mint scarf/two tails** anchored behind the shoulder (`accessory`), streaming on move/dash via `pose.scarf`. Guard: tight diagonal sprinter stance.
- **The Curator:** exclusive **full gold halo ring**, tall plum hood, tall ivory mask with one rose eye slit, narrow tall coat torso with dark opening + rose lapel line + gold hem, **long split coat tails** with rose lining flash (`back` 106×94), paper hands with gold cuffs, slim dark legs/boots with gold soles, **paint roller** (`weapon` 64×132: dark handle, gold ferrule, big flat rose roller). Upright guard holding the roller like a staff, opposite hand visible behind.

### Tooling & UI
- Added dev-only `rigLineup` debug hook (`?test=1`) and `BattleScene.showLineup()` mode: blank stage, 7 rigs in chosen state (`idle`/`move`/`attack`/`hurt`), optional single-character close-up, `scale`, `facing`, and `ink`/`paper`/`mask` backdrop. Never used by normal flow.
- Added `tools/rig-sheet.mjs`: saves `idle.png`, `move.png`, `attack.png`, `hurt.png`, `idle-silhouette.png` (chroma-backdrop extraction so paper masks, halos and bright accents are included in the silhouette) and `closeup-<kind>.png`.
- Boss wave-start banner suppressed (the boss bar already names The Curator); avoids duplicate title text colliding with the boss HUD bar.

### Docs & screenshots
- `docs/art-bible.md` character section rewritten with readability rules, one-line definitions, detail budget, proportion table, pose conventions and rig QA workflow. Includes roster + silhouette images.
- README/PLAN/AGENTS/manifest/test-plan updated; `docs/screenshots/` refreshed with new rigs, plus `roster.png` and `roster-silhouette.png`.

## Verification

- Rig sheet: all 7 rigs reviewed in idle/move/attack/hurt, pure silhouette and 2.4–2.7× close-ups. Silhouette check: Rin (bun, lead fist, trailing rear arm/scarf), Dull (squat square hood + two heavy fists), Rusher (tall lean, upward crest, two arms, long stride), Spitter (huge back tank + raised throwing hand + hood peak), Gilded Dull (Dull family + spiked pauldrons + oversized gauntlet), Neon Rusher (Rusher family + long scarf tails + chevron), Curator (halo, coat base, roller) are all distinguishable without colour or labels.
- In-game visual QA through title, D1, Arcade Alley and Rooftop/boss: all enemy types readable in action; no console/page errors.
- Forced-WebGL roster (`window.FORCE_WEBGL = true`): renderer type 2, clean, colours match Canvas (baked back-limb textures, no double tint).
- Unit: **54/54** passing.
- E2E: **14/14** passing (Playwright headless Chromium, ~1.5 min), including the real-time software-Canvas FPS gate (>45 fps).
- Build: clean (`tsc --noEmit` + Vite): JS ~1,751 kB raw / 473 kB gzip, CSS 34.7 kB / 7.2 kB gzip. Validate: 0 problems.
- Headless perf on a quiet host (`node tools/fps.mjs`, Canvas auto-fallback): title **60.0 fps** (p95 17.6 ms), 3-enemy combat **59.7 fps** (p95 21.0 ms) — matches the pre-pass baseline. (During a period of heavy host load, the unchanged baseline commit `7bac238` measured the same degraded numbers, confirming no render regression.)
- Production preview smoke on final build (`tools/check-preview.mjs` on :4173): title + live bot-win combat, zero errors, Canvas auto-fallback.

## Still manual / unchanged gaps

- Physical gamepad connection/rebinding/rumble/deadzone/Start.
- Real-GPU WebGL visual/perf confirmation (forced software WebGL roster is error-free; real GPU targets 60 fps).
- Human difficulty/fun pass (Room 6 elites + Curator phase 2, Ascension curve, healing frequency).
