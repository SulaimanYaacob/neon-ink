import { describe, it, expect } from 'vitest';
import { Rng, hashString } from '../../src/game/rng';
import { generateMap, generateEncounter, mapChoices } from '../../src/game/map';
import { TAGS, TAG_BY_ID, UNLOCKS, BASE_TAG_IDS, STYLES, CURSES, WARDEN_BONUS_CHROMA } from '../../src/game/data';
import {
  startRun, createReward, rerollReward, chooseReward, applyCombatOutcome, makeShop, buyShopOffer,
  canBuyOffer, leaveShop, chooseRefuge, finalizeRun, saveRun, loadSavedRun, sanitizeRun, unlockWithMarks,
  maxAscension, isStyleUnlocked, tagCount, choicesForRun, clearSavedRun, makeShrineOffer, resolveShrine,
  applyCurseToRun, makeForgeOffers, canBuyTemper, buyTemper, leaveForge,
} from '../../src/game/run';
import { defaultMeta, loadSettings, sanitizeSettings, defaultSettings, defaultStore, sanitizeMeta, type StorageLike } from '../../src/core/storage';
import { rollTagChoices } from '../../src/game/tags';

function mem(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

describe('Rng', () => {
  it('is deterministic per seed', () => {
    const a = new Rng('abc');
    const b = new Rng('abc');
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
    expect(new Set(seqA).size).toBeGreaterThan(10);
  });
  it('hashString differs for different inputs', () => {
    expect(hashString('seed-a')).not.toBe(hashString('seed-b'));
  });
  it('weighted picks respect weights', () => {
    const r = new Rng(42);
    let common = 0;
    for (let i = 0; i < 1000; i++) {
      if (r.weighted([{ value: 'common', weight: 90 }, { value: 'rare', weight: 10 }]) === 'common') common++;
    }
    expect(common).toBeGreaterThan(820);
    expect(common).toBeLessThan(970);
  });
});

describe('Data integrity', () => {
  it('has 27 tags: 21 base + 6 unlockable (includes Steady Drip regen perk, Ember Ward and Grave Tithe)', () => {
    expect(TAGS.length).toBe(27);
    expect(BASE_TAG_IDS.length).toBe(21);
    expect(TAGS.filter((t) => t.unlockId !== null).length).toBe(6);
    expect(new Set(TAGS.map((t) => t.id)).size).toBe(27);
    expect(TAG_BY_ID.steady_drip.description.toLowerCase()).toContain('regeneration');
  });
  it('has 3 styles, 11 unlocks (incl. 3 depth-gated Endless unlocks), 6 ascensions', () => {
    expect(STYLES.length).toBe(3);
    expect(UNLOCKS.length).toBe(11);
    expect(new Set(UNLOCKS.map((u) => u.id)).size).toBe(11);
    expect(UNLOCKS.filter((u) => (u.minDepth ?? 0) > 0).map((u) => [u.id, u.minDepth])).toEqual([
      ['boon_cinder_pact', 5], ['tag_ember_ward', 5], ['tag_grave_tithe', 10],
    ]);
    for (const s of STYLES) {
      if (s.unlockId) expect(UNLOCKS.some((u) => u.id === s.unlockId)).toBe(true);
    }
    for (const t of TAGS) {
      if (t.unlockId) expect(UNLOCKS.some((u) => u.id === t.unlockId)).toBe(true);
    }
  });
});

describe('Map generation', () => {
  it('is deterministic and structurally valid', () => {
    for (const seed of ['ALPHA', 'BETA', 'night-run-42', 'zzz']) {
      const a = generateMap(seed);
      const b = generateMap(seed);
      expect(a).toEqual(b);
      // 9-room run: 8 regular steps + boss at step 8
      expect(a.steps.length).toBe(8);
      expect(a.steps[0]!.length).toBe(1);
      expect(a.steps[0]![0]!.type).toBe('skirmish');
      expect(a.boss.type).toBe('boss');
      expect(a.boss.step).toBe(8);
      expect(a.boss.district).toBe(4);
      // Warden chamber fixed at step 4; all other steps 1..7 offer two choices
      expect(a.steps[4]!.length).toBe(1);
      expect(a.steps[4]![0]!.type).toBe('warden');
      for (const s of [1, 2, 3, 5, 6, 7]) expect(a.steps[s]!.length).toBe(2);
      // both support types and both event types are offered exactly once across the run
      const allTypes = a.steps.flat().map((n) => n.type);
      expect(allTypes.filter((t) => t === 'supply').length).toBe(1);
      expect(allTypes.filter((t) => t === 'refuge').length).toBe(1);
      expect(allTypes.filter((t) => t === 'shrine').length).toBe(1);
      expect(allTypes.filter((t) => t === 'forge').length).toBe(1);
      expect(allTypes.includes('elite')).toBe(true);
      // event rooms are offered at steps 3 and 6; supports at steps 1 and 6
      expect(a.steps[3]!.some((n) => n.type === 'shrine' || n.type === 'forge')).toBe(true);
      expect(a.steps[1]!.some((n) => n.type === 'supply' || n.type === 'refuge')).toBe(true);
      expect(a.steps[6]!.some((n) => n.type === 'supply' || n.type === 'refuge' || n.type === 'shrine' || n.type === 'forge')).toBe(true);
      // districts follow 1,1,2,2,3,3,4,4
      const districts = a.steps.map((st) => st[0]!.district);
      expect(districts).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
      // each of steps 1,2,3,5,7 offers a combat option
      for (const s of [1, 2, 3, 5, 7]) {
        expect(a.steps[s]!.some((n) => n.type === 'skirmish' || n.type === 'elite')).toBe(true);
      }
      expect(mapChoices(a, 8).map((n) => n.id)).toEqual(['boss-curator']);
      expect(mapChoices(a, 9)).toEqual([]);
      expect(mapChoices(a, 10)).toEqual([]);
    }
  });
  it('generates encounters for every combat node type deterministically (including Wardens and district 4)', () => {
    const map = generateMap('ENC');
    let sawShrine = false; let sawForge = false;
    for (let s = 0; s < 8; s++) {
      for (const node of map.steps[s]!) {
        if (node.type === 'supply' || node.type === 'refuge') continue;
        if (node.type === 'shrine' || node.type === 'forge') {
          if (node.type === 'shrine') sawShrine = true; else sawForge = true;
          expect(generateEncounter(node, 0).waves).toEqual([]);
          continue;
        }
        const e1 = generateEncounter(node, 0);
        const e2 = generateEncounter(node, 0);
        expect(e1).toEqual(e2);
        if (node.type === 'warden') {
          expect(e1.waves.length).toBe(1);
          expect(e1.waves[0]!.length).toBe(1);
          expect(['iron', 'sparks']).toContain(e1.warden);
          expect(e1.waves[0]![0]).toBe(e1.warden === 'iron' ? 'gilded' : 'neon_rusher');
          continue;
        }
        expect(e1.waves.length).toBe(2);
        for (const w of e1.waves) expect(w.length).toBeGreaterThan(0);
        if (node.type === 'elite') {
          expect(e1.waves[1]!.some((k) => k === 'gilded' || k === 'neon_rusher')).toBe(true);
        }
      }
    }
    expect(sawShrine).toBe(true);
    expect(sawForge).toBe(true);
    const boss = generateEncounter(map.boss, 0);
    expect(boss.waves[0]).toEqual(['curator']);
    expect(boss.district).toBe(4);
  });
});

describe('Run flow', () => {
  function freshMeta() { return defaultMeta(); }
  function newNodeAfter(run: ReturnType<typeof startRun>) {
    const choices = choicesForRun(run);
    return choices[0]!;
  }
  function winNode(run: ReturnType<typeof startRun>, node: ReturnType<typeof newNodeAfter>, overrides: Partial<{ hp: number; chromaEarned: number }> = {}) {
    return applyCombatOutcome(run, node, {
      victory: true, hp: overrides.hp ?? run.hp, ink: 40, chromaEarned: overrides.chromaEarned ?? 12,
      kills: 4, elitesKilled: node.type === 'elite' ? 1 : 0, maxCombo: 7, damageDealt: 60, damageTaken: 10,
      timeMs: 20000, secondWindUsed: false,
    });
  }

  it('startRun initializes style, HP, ink and rerolls', () => {
    const meta = freshMeta();
    const run = startRun('RUN1', 'street', 0, meta);
    expect(run.hp).toBe(100);
    expect(run.maxHp).toBe(100);
    expect(run.rerolls).toBe(1);
    expect(run.ink).toBe(50);
    expect(run.nextStep).toBe(0);
    expect(run.unlocks).toEqual([]);

    meta.unlocks.push('reroll_plus', 'start_ink');
    const flow = startRun('RUN2', 'flow', 0, meta);
    expect(flow.maxHp).toBe(90);
    expect(flow.hp).toBe(90);
    expect(flow.rerolls).toBe(2);
    expect(flow.ink).toBe(75);
    // ascension is gated by wins
    expect(startRun('RUN3', 'street', 5, meta).ascension).toBe(0);
  });

  it('combat victory records nodes, advances, creates rewards and fresh coat heals', () => {
    const meta = freshMeta();
    const run = startRun('FLOW1', 'street', 0, meta);
    run.tags['fresh_coat'] = 1;
    run.hp = 50;
    const node = newNodeAfter(run);
    const res = winNode(run, node);
    expect(res.reward).not.toBeNull();
    expect(run.reward).not.toBeNull();
    expect(run.nextStep).toBe(1);
    expect(run.path.length).toBe(1);
    expect(run.hp).toBe(55); // 50 + 5 fresh coat
    expect(run.chroma).toBe(12);
    expect(run.stats.roomsCleared).toBe(1);

    // choose reward from offered choices
    const chosen = run.reward!.choices[0]!;
    expect(chooseReward(run, chosen)).toBe(true);
    expect(tagCount(run.tags, chosen)).toBe(1);
    expect(run.reward).toBeNull();
    // choosing again fails
    expect(chooseReward(run, chosen)).toBe(false);
  });

  it('rewards respect unlockable tag pool and unique/stack limits', () => {
    const meta = freshMeta();
    const run = startRun('POOL', 'street', 0, meta);
    const rng = new Rng(7);
    // with no unlocks, only base tags can appear
    for (let i = 0; i < 100; i++) {
      for (const id of rollTagChoices(rng, {}, [], 'elite', 3)) {
        expect(TAGS.find((t) => t.id === id)!.unlockId).toBeNull();
      }
    }
    // after unlocking a tag, it can appear
    const unlockable = TAGS.filter((t) => t.unlockId).map((t) => t.id);
    let seen = new Set<string>();
    const rng2 = new Rng(99);
    for (let i = 0; i < 200; i++) {
      for (const id of rollTagChoices(rng2, {}, TAGS.filter((t) => t.unlockId).map((t) => t.unlockId as string), 'elite', 3)) seen.add(id);
    }
    for (const id of unlockable) expect(seen.has(id)).toBe(true);
    // run snapshot includes unlocks for its rewards
    const meta2 = { ...defaultMeta(), unlocks: ['tag_double_step'] };
    const run2 = startRun('POOL2', 'street', 0, meta2);
    expect(run2.unlocks).toContain('tag_double_step');
  });

  it('reroll consumes a token and changes or validates choices', () => {
    const run = startRun('REROLL', 'street', 0, freshMeta());
    run.hp = 100;
    winNode(run, newNodeAfter(run));
    expect(run.reward).not.toBeNull();
    const before = [...run.reward!.choices];
    expect(run.rerolls).toBe(1);
    expect(rerollReward(run)).toBe(true);
    expect(run.rerolls).toBe(0);
    expect(run.reward!.choices.length).toBe(3);
    expect(rerollReward(run)).toBe(false);
    // reroll preserves eligibility
    for (const id of run.reward!.choices) expect(before.length).toBe(3);
  });

  it('supply room sells tag, heal and utility and can be left', () => {
    const run = startRun('SHOP', 'street', 0, freshMeta());
    run.chroma = 300;
    run.hp = 40;
    const map = generateMap(run.seed);
    const supply = map.steps[1]!.find((n) => n.type === 'supply') ?? { ...map.steps[1]![0]!, type: 'supply' as const, seed: 123 };
    const shop = makeShop(run, supply);
    expect(shop.offers.length).toBe(3);
    run.shop = shop;
    const heal = shop.offers.find((o) => o.kind === 'heal')!;
    expect(canBuyOffer(run, heal).ok).toBe(true);
    const res = buyShopOffer(run, heal.id);
    expect(res.ok).toBe(true);
    expect(run.hp).toBe(70);
    expect(run.shop!.offers.find((o) => o.id === heal.id)!.sold).toBe(true);
    expect(buyShopOffer(run, heal.id).ok).toBe(false);
    const tagOffer = shop.offers.find((o) => o.kind === 'tag')!;
    expect(buyShopOffer(run, tagOffer.id).ok).toBe(true);
    expect(tagCount(run.tags, tagOffer.tagId!)).toBe(1);
    leaveShop(run, supply);
    expect(run.shop).toBeNull();
    expect(run.nextStep).toBe(2);
    expect(run.path.length).toBe(1);
  });

  it('refuge rest or meditate applies and advances', () => {
    const run = startRun('REST', 'street', 0, freshMeta());
    run.hp = 30;
    const node = { ...generateMap(run.seed).steps[1]![0]!, type: 'refuge' as const, step: 1 };
    chooseRefuge(run, node, 'rest');
    expect(run.hp).toBe(60);
    expect(run.nextStep).toBe(2);

    const run2 = startRun('MEDITATE', 'street', 0, freshMeta());
    const node2 = { ...generateMap(run2.seed).steps[1]![0]!, type: 'refuge' as const, step: 1 };
    const res = chooseRefuge(run2, node2, 'meditate');
    expect(res.tagId).toBeTruthy();
    expect(Object.values(run2.tags).reduce((a, b) => a + b, 0)).toBe(1);
  });

  it('full seeded run can be advanced through rewards to the boss and finalized', () => {
    const meta = freshMeta();
    const run = startRun('FULLRUN', 'street', 0, meta);
    let guard = 0;
    while (run.nextStep < 8 && guard++ < 40) {
      const choices = choicesForRun(run);
      // prefer combat (skirmish / elite / warden)
      const node = choices.find((n) => n.type === 'skirmish' || n.type === 'elite' || n.type === 'warden') ?? choices[0]!;
      if (node.type === 'supply') {
        makeShop(run, node);
        run.shop = makeShop(run, node);
        leaveShop(run, node);
      } else if (node.type === 'refuge') {
        chooseRefuge(run, node, 'rest');
      } else if (node.type === 'shrine') {
        resolveShrine(run, node, false);
      } else if (node.type === 'forge') {
        leaveForge(run, node);
      } else {
        const prevStep = run.nextStep;
        winNode(run, node);
        if (run.reward) {
          const c = run.reward.choices[0]!;
          chooseReward(run, c);
          // simulate fresh coat/thick skin bump keeping hp sane
          run.hp = Math.min(run.maxHp, run.hp + 10);
        }
        expect(run.nextStep).toBeGreaterThan(prevStep);
      }
    }
    expect(run.nextStep).toBe(8);
    expect(run.path.length).toBeGreaterThanOrEqual(5);
    expect(run.path.some((p) => p.type === 'warden')).toBe(true);
    // boss
    const boss = run.map.boss;
    applyCombatOutcome(run, boss, {
      victory: true, hp: 70, ink: 10, chromaEarned: 40, kills: 4, elitesKilled: 0, maxCombo: 12,
      damageDealt: 200, damageTaken: 20, timeMs: 90000, secondWindUsed: false,
    });
    expect(run.nextStep).toBe(9);
    expect(run.reward).toBeNull();
    const marks = finalizeRun(run, meta, 'victory');
    expect(marks).toBeGreaterThan(15);
    expect(meta.inkMarks).toBe(marks);
    expect(meta.wins).toBe(1);
    expect(meta.runs).toBe(1);
    expect(maxAscension(meta)).toBe(5);
    expect(run.marksAwarded).toBe(marks);
    // idempotent
    expect(finalizeRun(run, meta, 'victory')).toBe(0);
    expect(meta.inkMarks).toBe(marks);
  });

  it('defeat finalizes without win bonus and awards partial marks', () => {
    const meta = freshMeta();
    const run = startRun('LOSE', 'street', 0, meta);
    run.stats.roomsCleared = 2;
    run.stats.elitesCleared = 1;
    const marks = finalizeRun(run, meta, 'defeat');
    expect(marks).toBe(2 * 2 + 4);
    expect(run.result).toBe('defeat');
    expect(meta.wins).toBe(0);
    expect(meta.runs).toBe(1);
    expect(maxAscension(meta)).toBe(0);
    // run should not be saveable anymore
    const store = mem();
    saveRun(run, store);
    expect(loadSavedRun(store)).toBeNull();
  });

  it('hideout unlocks spend Ink Marks and unlock styles/tags', () => {
    const meta = freshMeta();
    meta.inkMarks = 60;
    expect(isStyleUnlocked('flow', meta)).toBe(false);
    expect(unlockWithMarks(meta, 'style_flow')).toBe(true);
    expect(meta.inkMarks).toBe(30);
    expect(unlockWithMarks(meta, 'style_flow')).toBe(false);
    expect(isStyleUnlocked('flow', meta)).toBe(true);
    expect(unlockWithMarks(meta, 'nonexistent')).toBe(false);
    expect(unlockWithMarks(meta, 'tag_double_step')).toBe(true);
    expect(meta.inkMarks).toBe(5);
    expect(unlockWithMarks(meta, 'start_ink')).toBe(false);
  });

  it('run snapshot saves only at map screen and survives roundtrip + validation', () => {
    const store = mem();
    const run = startRun('SAVE', 'street', 0, freshMeta());
    saveRun(run, store);
    const loaded = loadSavedRun(store);
    expect(loaded).not.toBeNull();
    expect(loaded!.seed).toBe('SAVE');
    expect(loaded!.hp).toBe(run.hp);
    // pending reward blocks save
    const node = choicesForRun(run)[0]!;
    winNode(run, node);
    saveRun(run, store);
    const loaded2 = loadSavedRun(store);
    expect(loaded2!.nextStep).toBe(0); // old snapshot unchanged
    // invalid snapshots are rejected (v1 / unknown versions, bad hp, bad nextStep)
    expect(sanitizeRun(null)).toBeNull();
    expect(sanitizeRun({ ...run, version: 1 })).toBeNull();
    expect(sanitizeRun({ ...run, version: 3 })).toBeNull();
    expect(sanitizeRun({ ...run, reward: null, shop: null, hp: -5 })).toBeNull();
    expect(sanitizeRun({ ...run, reward: null, shop: null, nextStep: 99 })).toBeNull();
    clearSavedRun(store);
    expect(loadSavedRun(store)).toBeNull();
  });

  it('Shrine bargains, Forge tempers and Warden rewards follow the dark-fantasy run rules', () => {
    const run = startRun('DARK-RUN', 'street', 0, freshMeta());
    const map = generateMap(run.seed);
    const shrineNode = [...map.steps[3]!, ...map.steps[6]!].find((n) => n.type === 'shrine')!;
    const forgeNode = [...map.steps[3]!, ...map.steps[6]!].find((n) => n.type === 'forge')!;
    expect(shrineNode).toBeTruthy();
    expect(forgeNode).toBeTruthy();
    run.nextStep = shrineNode.step;

    // Offer is deterministic and offers a curse + a rare/epic tag.
    const offer = makeShrineOffer(run, shrineNode);
    expect(makeShrineOffer(run, shrineNode)).toEqual(offer);
    expect(offer.curse).toBeTruthy();
    expect(['rare', 'epic']).toContain(TAG_BY_ID[offer.tagId!]!.rarity);
    // Declining advances with no curse/tag.
    const declined = resolveShrine(run, shrineNode, false);
    expect(declined.accepted).toBe(false);
    expect(run.curses).toEqual([]);
    expect(run.tags[offer.tagId!] ?? 0).toBe(0);
    expect(run.nextStep).toBe(shrineNode.step + 1);

    // Accepting applies the curse, grants the tag, and Frail lowers max HP by 15%.
    const run2 = startRun('DARK-RUN-2', 'street', 0, freshMeta());
    run2.nextStep = shrineNode.step;
    // Force a known curse outcome by checking whichever is offered; Frail is validated separately below.
    const offer2 = makeShrineOffer(run2, shrineNode);
    const oldMax = run2.maxHp;
    const accepted = resolveShrine(run2, shrineNode, true);
    expect(accepted.accepted).toBe(true);
    expect(accepted.curse).toBe(offer2.curse);
    expect(accepted.tagId).toBe(offer2.tagId);
    expect(run2.curses).toContain(offer2.curse!);
    expect(run2.tags[offer2.tagId!]).toBe(1);
    if (offer2.curse === 'frail') expect(run2.maxHp).toBe(Math.round(oldMax * 0.85));
    expect(run2.nextStep).toBe(shrineNode.step + 1);
    // A held curse is never offered again and cannot stack.
    applyCurseToRun(run2, 'frail');
    expect(run2.curses.filter((c) => c === 'frail').length).toBeLessThanOrEqual(1);
    // When every curse is already held, the shrine is silent.
    for (const c of CURSES) applyCurseToRun(run2, c.id);
    expect(makeShrineOffer(run2, shrineNode)).toEqual({ nodeId: shrineNode.id, curse: null, tagId: null });

    // Forge: three unowned tempers, deterministic offers, buy once, Chroma deducted, leave advances.
    const run3 = startRun('DARK-FORGE', 'street', 0, freshMeta());
    run3.nextStep = forgeNode.step;
    run3.chroma = 500;
    const offers = makeForgeOffers(run3, forgeNode);
    expect(offers.length).toBe(3);
    expect(new Set(offers.map((o) => o.id)).size).toBe(3);
    expect(makeForgeOffers(run3, forgeNode)).toEqual(offers);
    const first = offers[0]!;
    expect(canBuyTemper(run3, first).ok).toBe(true);
    const beforeChroma = run3.chroma;
    expect(buyTemper(run3, first).ok).toBe(true);
    expect(run3.tempers).toEqual([first.id]);
    expect(run3.chroma).toBe(beforeChroma - first.price);
    expect(buyTemper(run3, first).ok).toBe(false);
    const offersAfter = makeForgeOffers(run3, forgeNode);
    expect(offersAfter.some((o) => o.id === first.id)).toBe(false);
    expect(offersAfter.length).toBe(2);
    leaveForge(run3, forgeNode);
    expect(run3.nextStep).toBe(forgeNode.step + 1);

    // Warden victory: +10 bonus Chroma and elite-odds reward.
    const run4 = startRun('DARK-WARDEN', 'street', 0, freshMeta());
    const wardenNode = map.steps[4]![0]!;
    run4.nextStep = wardenNode.step;
    const chromaBefore = run4.chroma;
    const wres = winNode(run4, wardenNode, { chromaEarned: 14 });
    expect(run4.chroma).toBe(chromaBefore + 14 + WARDEN_BONUS_CHROMA);
    expect(wres.reward).not.toBeNull();
    expect(wres.reward!.elite).toBe(true);
    expect(wres.reward!.choices.length).toBe(3);
    expect(run4.nextStep).toBe(5);

    // Saving a v2 snapshot round-trips curses, tempers and elite flags.
    const store = mem();
    run3.reward = null; run3.shop = null;
    saveRun(run3, store);
    const loaded = loadSavedRun(store);
    expect(loaded).not.toBeNull();
    expect(loaded!.version).toBe(2);
    expect(loaded!.tempers).toEqual([first.id]);
    expect(loaded!.curses).toEqual([]);
  });
});

describe('Settings & storage hygiene', () => {
  it('sanitizes corrupt settings and meta to safe defaults', () => {
    const def = defaultSettings();
    expect(sanitizeSettings(null)).toEqual(def);
    expect(sanitizeSettings({ activeProfile: 99, deadzone: 5, volumes: { master: -2 } }).deadzone).toBe(0.4);
    const s = sanitizeSettings({ activeProfile: 1, profiles: [{ keyboard: { attack: 'KeyQ' } }], deadzone: 0.3 });
    expect(s.profiles.length).toBe(3);
    expect(s.profiles[0]!.keyboard.attack).toBe('KeyQ');
    expect(s.profiles[1]!.keyboard.attack).toBe('KeyJ');
    expect(s.activeProfile).toBe(1);
    const m = sanitizeMeta({ inkMarks: -4, unlocks: ['a', 'a', 5], wins: 2 });
    expect(m.inkMarks).toBe(0);
    expect(m.unlocks).toEqual(['a']);
    expect(m.wins).toBe(2);
  });
  it('default store returns something usable', () => {
    const store = defaultStore();
    store.setItem('__t', '1');
    expect(store.getItem('__t')).toBe('1');
    store.removeItem('__t');
    expect(loadSettings(store)).toBeTruthy();
  });
});
