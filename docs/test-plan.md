# NEON INK — Test Plan & QA Report (dark-fantasy rework + Endless Depths)

_Last verified: 2026-12-24, final quiet-workspace pass._

## Commands

```powershell
npm.cmd test                 # Vitest unit tests (11 files, 161 tests, ~3 s)
npx.cmd tsc --noEmit         # TypeScript strict type-check
npx.cmd playwright test      # Playwright E2E (28 tests / 6 specs, ~2.5-3 min quiet, dev server on :5173)
npm.cmd run build            # tsc + vite build -> dist/
npm.cmd run validate         # manifest / no-external-assets check
node tools/check-preview.mjs # built-dist smoke (needs `npm.cmd run preview` on :4173)
```

QA tools (need the dev server on http://127.0.0.1:5173; `?test=1` hooks; each writes captures under `test-results/`):

```powershell
node tools/rig-sheet.mjs test-results/rig-sheet            # 48 files: state sheets, silhouette, close-ups, champions
node tools/pixel-qa.mjs test-results/pixel-qa              # self-checking captures, prints `failures []`
node tools/visual-qa.mjs test-results/visual-qa            # story run screens: full 9-room run, Shrine/Forge/Warden/Curator
node tools/visual-qa-boss.mjs test-results/visual-boss     # boss map, boss fight, victory, refuge
node tools/visual-qa-endless.mjs test-results/visual-endless  # Endless: title, style, draft, hub, cash-out, death, Warden, Ascendant, Ember HUD, Hideout gates, Descend, Bestiary
node tools/bot-run.mjs --seed=QA-WIN-1 --style=street --asc=0 --unlockAll --shots
node tools/fps.mjs
```

> Playwright and the QA tools wipe `test-results/` on every run. Don't edit source files while an E2E run is in flight (Vite HMR reloads the page and breaks timing assertions).

## Verification snapshot (final, quiet workspace)

| Check | Result |
|---|---|
| `npm.cmd test` | **161/161 passed**, 11 files, ~3 s |
| `npx.cmd tsc --noEmit` | clean (0 errors) |
| `npx.cmd playwright test` | **28/28 passed**, 6 specs, 2.7 min quiet |
| `npm.cmd run build` | clean in 1.67 s; JS 2,205.40 kB raw / 607.98 kB gzip, CSS 132.74 kB / 23.95 kB gzip |
| `npm.cmd run validate` | **0 problems** — manifest v1.5.0 (12 entries: 8 code-generated groups + 4 external packages/fonts); no external asset refs |
| `check-preview.mjs` (built `dist/`) | title `NEON INK`, renderer 1, bot clears the first room → Next, zero errors |
| `bot-run.mjs` QA-WIN-1 street asc 0 | story victory, 9 rooms, 49 marks, zero console errors (57.9 s) |
| `pixel-qa.mjs` | 31 captures, `failures []`, `errors []` (self-check updated to 27 tag cards) |
| `rig-sheet.mjs` | 48 files, `errors []` |
| `visual-qa.mjs` / `visual-qa-boss.mjs` / `visual-qa-endless.mjs` | 26 + 6 + 19 captures, zero page/console errors |
| Sim Endless soak (`endless-soak.test.ts`) | 6 seeds: max depth 22, 23, 18, 13, 10, 12 → **mean 16.3**, all die in combat (no stalemates), all reach the Depth 10 Ascendant Curator |

## Unit coverage (`tests/unit`, 161 tests / 11 files)

### New in Slice B
- **`endless.test.ts` (23)**
  - Depth structure: forced Wardens at 5/15/25, Ascendant Curator at 10/20/30, deterministic 2–3 distinct regular rooms with ≥1 combat room, district mapping; `generateEncounter` returns the Ascendant flag only for Endless boss floors.
  - Affix rotation: 6 affixes, one enters every 5 depths, max 2 active, survivor upgrades to rank II from band 2, rank I on re-entry.
  - Cash-out math: `cashOutBonus` at depths 0/1/9/10/19/20 and Asc 1–3 (integer-safe rounding), death half (floored).
  - Ember Ward / Cinder Pact / Grave Tithe: Ember stored per blocked hit up to cap 3 (+1 per extra stack, +1 with Cinder Hoard); Crit Sweep spends all Embers for the ink nova (radius 150+22·(e−1), 14 dmg + 16 poise per Ember, `ember` hit event, Embers reset, second crit plain); Cinder Pact starts the room with +1 Ember when Ember Ward is held, bursts 18 dmg radius 132 on the first blocked hit only, works without Ember Ward too; Grave Tithe heals 2 HP/stack on Finisher/Crit/nova kills only (not jab/burst/plain ember), clamps at max HP.
  - Scaling & affixes: `depth` HP ×(1+0.07(d−1)) and damage ×(1+0.04(d−1)) with no district multiplier in Endless; Iron Hide poise ×1.4/×1.8 (strong + Wardens only); Grasp roll cooldown ×1.25/×1.5; Blood Moon special cooldown ×0.85/×0.75; Frenzy recovery ×0.8/×0.65; Swift faster movement (travel-distance comparison); Sunder II always converts RED casts to PURPLE (telegraph/snapshot class + stale guard blocks instead of shattering) and Sunder I mixes both; Ascendant Curator snapshot (flag, depth 10 HP, affixes Blood Moon I + Frenzy I, story boss unaffected).
  - Run flow & records: depth-gated `unlockWithMarks` (Cinder Pact / Ember Ward at Depth 5, Grave Tithe at Depth 10, base unlocks unaffected), unlocked tags enter both story and Endless pools; fresh `startEndlessRun` (style/ascension, 3-tag draft, Cinder Pact, perks, determinism, save blocked until draft pick, save/load roundtrip); clearing a depth advances depth/maxDepth, rolls elite-odds rewards at Warden/boss floors, +10 Chroma on Warden floors, boss floors don't end the run; cash-out finalize (full bonus + normal marks, records, wins/time untouched, once only) and death finalize (half bonus + normal marks, maxDepth records the death room); Descend keeps the build and resets the run; Forge only stocks Cinder Hoard with Ember Ward; `sanitizeRun` accepts valid Endless saves and rejects missing/invalid endless state, pending rewards, bad nextStep and v1 saves.
- **`endless-soak.test.ts` (1 test, 6 seeded runs, ~1.2 s)** — drives the real `CombatSim`, `botInputForSnapshot`, `generateEncounter`, `applyCombatOutcome`, reward/shop/refuge/shrine/forge helpers through a complete Endless run with all unlocks + Cinder Pact on; asserts every run reaches Depth 10, none clears Depth 28, every run truly dies, mean max depth 15–20 (actual 16.3).

### Updated / carried from Slice A
- **`data-run.test.ts` (20)** — tag catalog now 27 (21 base + 6 unlockable), 11 unlocks with the three depth gates (`boon_cinder_pact`/`tag_ember_ward` at 5, `tag_grave_tithe` at 10), unlockable pool test now passes all 6 tag unlock ids.
- **`tags.test.ts` (14)** — 27 tags, 6 unlockable, unlockable archetypes include the three grit additions.
- **`pixel-art.test.ts` (5)** — 27 unique 24×24 tag icons (new Ember Ward / Grave Tithe pictograms), 12 sprite variants, new anims, height ladder.
- **`sim-soak.test.ts` (1 test, 10 seeded story runs)** — baseline pool (depth-gated unlocks excluded; the Endless soak exercises them) → 10/10 wins, every signature special cast.
- Unchanged: `combat` (12), `dark` (13), `input` (9), `lf2` (43), `rework` (20).

## E2E coverage (`tests/e2e`, Playwright, 28 tests / 6 specs)

- **`endless.spec.ts` (5) — new**
  1. Title gates Endless behind the first Curator win (no button before, button + style select + opening draft after): draft has 3 cards, locked Depth 1 rooms, locked Cash Out, nothing saved; draft pick saves and unlocks; Depth 1 win → Depth 2 Next with reward + Cash Out preview (+2); two-step confirm cashes out → Results `CASHED OUT`, marks = 2 + bonus 2, records updated, saved run cleared.
  2. Hideout: 11 unlock cards; at Best Depth 4 the three Endless unlocks are disabled with `Reach Depth 5/10`; at Best Depth 10 all three are purchasable (marks 300 → 180); Cinder Pact toggle appears once owned, flips meta on, persists across reload, toggles off; records persist.
  3. Forced floors: jump to Depth 4 → clear → Depth 5 single WARDEN room (Blood Moon I), HUD depth/affix/warden strip, Warden win → Depth 6, elite odds, +10 Chroma, two affix pills (Blood Moon I + Frenzy I); jump to Depth 9 + `giveTag('ember_ward')` → combat HUD shows depth 9, `1/3` Embers, Cinder Pact badge, Blood Moon + Frenzy affixes; clear → Depth 10 single `Ascendant Curator` boss → combat snapshot `ascendantEncounter` + enemy `ascendant`, `ASCENDANT CURATOR` HUD; win → Depth 11, maxDepth 10, elite reward.
  4. Saves & death: fresh Endless draft not saved; saved at Depth 1 after draft; pending Depth 2 reward leaves the saved snapshot at Depth 1 until picked; after pick saved at Depth 2; reload → Continue → Endless hub on Next (unlocked rooms, Cash Out +2) → cash out 4 marks; second run clears Depth 1, enters Depth 2 combat, dies via real `hitPlayer` → Results, `maxDepth 2`, marks = 2 + half bonus 1 = 3, saved run cleared.
  5. Descend: full 9-room story auto-advance to victory Results → Descend button → Endless Depth 1 with tags/Chroma/HP/maxHP/ink/tempers/style/ascension preserved, path/stats/reward/result reset, saved as Endless, Blood Moon I pill, Cash Out locked (0 cleared).
- **`roguelike.spec.ts` (4)** — Hideout counts updated to 11 cards / 11 unlocks; bot full 9-room story run on QA-WIN-1 with all unlocks.
- **`dark.spec.ts` (3)**, **`smoke.spec.ts` (4)**, **`controls.spec.ts` (4)**, **`combat.spec.ts` (8)** — unchanged behaviour; all re-verified.

## Visual QA & docs artifacts

- `docs/screenshots/` — rebuilt with Slice B captures from `visual-qa-endless.mjs` + refreshed story/rig/pixel captures (see README).
- `tools/visual-qa-endless.mjs` captures: title locked/unlocked, Endless style select, opening draft, Depth 1 Next, Depth 11 Next (Frenzy II + Iron Hide I, Cash Out +45), Cash Out armed, cashed-out Results, Warden Next/combat (Depth 5), Ascendant Next/combat (Depth 10, Asc 3), Ember HUD (Depth 12, Ender Ward + Cinder Pact, 1/3 Embers), death Results, Hideout depth gates, Cinder Pact toggled ON, story victory + Descend, Endless after Descend, Bestiary Ascendant entry.

## Bot & balance notes

- **Story baseline unchanged:** `sim-soak` 10/10 wins with the baseline pool; `bot-run` story victory on QA-WIN-1 (all unlocks incl. the 2 new tags in the pool).
- **Endless pacing:** 6 seeded runs on all unlocks + Cinder Pact: depths 22 / 23 / 18 / 13 / 10 / 12 (mean 16.3). Depth-10 Ascendant Curator kills 1 of 6 runs; the rest fall in the Depth 11–13 skirmish/elite/forge stretch or the Depth 20–23 band. Token cap (2→3 at Depth 10→4 at Depth 20) + depth horde growth are what bring a full-build bot to the ~15–20 band while +4% damage linear stays as locked.
- **Bot fix:** delayed-blast escapes that clamp against an arena wall now steer toward the nearest distant enemy (fixes a guard-loop stalemate against two Spitters in deep Endless rooms). Story determinism was re-verified (10/10 wins).
- **Deep rooms are long:** rooms at Depth 16+ take 40–90 s of bot combat (many Gilded/Neon Rusher heavies with Iron Hide poise); this is intended pressure, not a stall (the soak fails if any run ends in a stalemate).

## Manual QA checklist (for a human pass)

1. **Story fresh profile → Title** has no Endless button; beat the Curator → victory Results shows **Descend** and the Title now lists **Endless Depths**.
2. **Endless fresh run:** style + ascension → opening draft (3 tags, reroll allowed) → pick → Depth 1 rooms; confirm Cash Out is locked at 0 cleared; clear Depth 1 → Cash Out preview; arm/confirm; results breakdown.
3. **Depth 5 Warden / Depth 10 Ascendant:** forced single room buttons, HUD depth + affix pills + WARDEN / ASCENDANT CURATOR titles, rank II affix at Depth 11, elite reward + Warden +10 Chroma.
4. **Ember Ward + Cinder Pact:** block a normal hit → Ember mote appears + HUD pip; block 3 times → cap; parry then Crit Sweep → EMBER NOVA ring + sparks, Embers reset; Cinder Pact first blocked hit → CINDER PACT burst only once; finish enemies with Finisher → +2 floaters (Grave Tithe).
5. **Hideout:** reach Depth 5 → Cinder Pact/Ember Ward buyable; toggle Cinder Pact ON → next run's gauntlet glows ember and rooms start with 1 Ember (with Ember Ward); reach Depth 10 → Grave Tithe buyable; records show Best Depth / Best Cash-Out.
6. **Death:** die in Endless → results show depth reached and half bonus; Best Depth records the room you died in; saved run cleared.
7. **Continue:** reload mid-Endless → Continue opens the hub on the current depth with unlocked rooms and Cash Out; toggling Cinder Pact only affects runs started afterwards.
8. **Accessibility / Bestiary:** unchanged plus Ascendant Curator entry mentions the every-10-depths boss.

## Known gaps

- No training room / input-history trainer.
- Audio: no dedicated cues yet for `emberGain`, `emberNova`, `cinderBurst`, `titheHeal` (scene FX + HUD only).
- Endless deep rooms vs multi-Spitter packs rely on the bot's new wall-escape steering; a human note is to bring anti-Spitter tools or close the gap.
- Real-hardware controller / GPU checks and extended human balance (Asc 3–5 Endless, Cinder Pact / Ember Ward tuning) remain.
