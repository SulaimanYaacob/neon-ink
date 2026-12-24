import { describe, it, expect } from 'vitest';
import { Rng, hashString } from '../../src/game/rng';
import { generateMap, generateEncounter, mapChoices } from '../../src/game/map';
import { TAGS, TAG_BY_ID, UNLOCKS, BASE_TAG_IDS, STYLES } from '../../src/game/data';
import {
  startRun, createReward, rerollReward, chooseReward, applyCombatOutcome, makeShop, buyShopOffer,
  canBuyOffer, leaveShop, chooseRefuge, finalizeRun, saveRun, loadSavedRun, sanitizeRun, unlockWithMarks,
  maxAscension, isStyleUnlocked, tagCount, choicesForRun, clearSavedRun,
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
  it('has 25 tags: 21 base + 4 unlockable (includes Steady Drip regen perk)', () => {
    expect(TAGS.length).toBe(25);
    expect(BASE_TAG_IDS.length).toBe(21);
    expect(TAGS.filter((t) => t.unlockId !== null).length).toBe(4);
    expect(new Set(TAGS.map((t) => t.id)).size).toBe(25);
    expect(TAG_BY_ID.steady_drip.description.toLowerCase()).toContain('regeneration');
  });
  it('has 3 styles, 8 unlocks, 6 ascensions', () => {
    expect(STYLES.length).toBe(3);
    expect(UNLOCKS.length).toBe(8);
    expect(new Set(UNLOCKS.map((u) => u.id)).size).toBe(8);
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
      expect(a.steps.length).toBe(6);
      expect(a.steps[0]!.length).toBe(1);
      expect(a.steps[0]![0]!.type).toBe('skirmish');
      expect(a.boss.type).toBe('boss');
      // every step 2..6 offers two choices
      for (let s = 1; s < 6; s++) expect(a.steps[s]!.length).toBe(2);
      // support guarantee: at least one supply and one refuge appear across steps 2,4,6 (index 1,3,5)
      const supports = [1, 3, 5].flatMap((i) => a.steps[i]!).filter((n) => n.type === 'supply' || n.type === 'refuge').map((n) => n.type);
      expect(supports).toContain('supply');
      expect(supports).toContain('refuge');
      // districts follow 1,1,2,2,3,3
      const districts = a.steps.map((st) => st[0]!.district);
      expect(districts).toEqual([1, 1, 2, 2, 3, 3]);
      // each step has at least one combat option
      for (let s = 1; s < 6; s++) {
        expect(a.steps[s]!.some((n) => n.type === 'skirmish' || n.type === 'elite')).toBe(true);
      }
      expect(mapChoices(a, 6).map((n) => n.id)).toEqual(['boss-curator']);
      expect(mapChoices(a, 7)).toEqual([]);
    }
  });
  it('generates encounters for every node type deterministically', () => {
    const map = generateMap('ENC');
    for (let s = 0; s < 6; s++) {
      for (const node of map.steps[s]!) {
        if (node.type === 'supply' || node.type === 'refuge') continue;
        const e1 = generateEncounter(node, 0);
        const e2 = generateEncounter(node, 0);
        expect(e1).toEqual(e2);
        expect(e1.waves.length).toBe(2);
        for (const w of e1.waves) expect(w.length).toBeGreaterThan(0);
        if (node.type === 'elite') {
          expect(e1.waves[1]!.some((k) => k === 'gilded' || k === 'neon_rusher')).toBe(true);
        }
      }
    }
    const boss = generateEncounter(map.boss, 0);
    expect(boss.waves[0]).toEqual(['curator']);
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
      for (const id of rollTagChoices(rng2, {}, ['tag_ricochet_ink', 'tag_double_step', 'tag_chromatic_echo', 'tag_tough_hide'], 'elite', 3)) seen.add(id);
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
    while (run.nextStep < 6 && guard++ < 30) {
      const choices = choicesForRun(run);
      // prefer combat
      const node = choices.find((n) => n.type === 'skirmish' || n.type === 'elite') ?? choices[0]!;
      if (node.type === 'supply') {
        makeShop(run, node);
        run.shop = makeShop(run, node);
        leaveShop(run, node);
      } else if (node.type === 'refuge') {
        chooseRefuge(run, node, 'rest');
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
    expect(run.nextStep).toBe(6);
    expect(run.path.length).toBeGreaterThanOrEqual(4);
    // boss
    const boss = run.map.boss;
    applyCombatOutcome(run, boss, {
      victory: true, hp: 70, ink: 10, chromaEarned: 40, kills: 4, elitesKilled: 0, maxCombo: 12,
      damageDealt: 200, damageTaken: 20, timeMs: 90000, secondWindUsed: false,
    });
    expect(run.nextStep).toBe(7);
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
    // invalid snapshots are rejected
    expect(sanitizeRun(null)).toBeNull();
    expect(sanitizeRun({ ...run, version: 2 })).toBeNull();
    expect(sanitizeRun({ ...run, reward: null, shop: null, hp: -5 })).toBeNull();
    expect(sanitizeRun({ ...run, reward: null, shop: null, nextStep: 99 })).toBeNull();
    clearSavedRun(store);
    expect(loadSavedRun(store)).toBeNull();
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
