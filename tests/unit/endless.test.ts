import { describe, it, expect } from 'vitest';
import {
  CombatSim, COMBAT_MOVES, ROLL_COOLDOWN_MS, STEP_MS, emptyFrame,
  type AttackClass, type CombatInit, type DamageSource,
} from '../../src/game/combat';
import type { TemperId } from '../../src/game/data';
import {
  AFFIXES, AFFIX_ORDER, affixesForDepth, cashOutBonus, deathCashOutBonus, depthDistrict, generateEndlessChoices,
  isAscendantDepth, isWardenDepth, type AffixId, type AffixState,
} from '../../src/game/endless';
import { generateEncounter, type MapNode } from '../../src/game/map';
import {
  ENDLESS_DRAFT_ID, applyCombatOutcome, canSaveRun, chooseReward, choicesForRun, descendIntoEndless,
  endlessUnlocked, finalizeRun, grantTagToRun, isCashedOut, loadSavedRun, makeForgeOffers, buyTemper,
  sanitizeRun, saveRun, startEndlessRun, startRun, unlockWithMarks, type CombatSummary, type RunState,
} from '../../src/game/run';
import { UNLOCKS } from '../../src/game/data';
import { availableTagPool } from '../../src/game/tags';
import type { MetaState } from '../../src/core/types';
import { defaultMeta, type StorageLike } from '../../src/core/storage';

// ── helpers ────────────────────────────────────────────────────────────────

function makeSim(opts: {
  tags?: Record<string, number>; waves?: CombatInit['waves']; depth?: number; affixes?: AffixState[];
  tempers?: TemperId[]; cinderPact?: boolean; ascendant?: boolean; nodeType?: CombatInit['nodeType'];
  warden?: CombatInit['warden']; asc?: number; district?: CombatInit['district']; hp?: number; maxHp?: number;
} = {}): CombatSim {
  return new CombatSim({
    loadout: {
      style: 'street', tags: opts.tags ?? {}, ascension: opts.asc ?? 0, hp: opts.hp ?? 100, maxHp: opts.maxHp ?? 100,
      ink: 50, secondWindUsed: false, curses: [], tempers: opts.tempers ?? [], cinderPact: opts.cinderPact,
    },
    waves: opts.waves ?? [['dull']],
    district: opts.district ?? 1,
    nodeType: opts.nodeType ?? 'skirmish',
    seed: 'ENDLESS-TEST',
    depth: opts.depth,
    affixes: opts.affixes,
    ascendant: opts.ascendant,
    warden: opts.warden,
  });
}

function ready(sim: CombatSim): void {
  let guard = 0;
  while (sim.enemies.some((e) => e.state === 'spawn') && guard++ < 320) sim.stepFixed(emptyFrame());
  for (let i = 0; i < 2; i++) sim.stepFixed(emptyFrame());
}

function freeze(sim: CombatSim, dx = 100): CombatSim['enemies'][number] {
  const e = sim.enemies[0]!;
  e.x = Math.min(1160, sim.player.x + dx); e.y = sim.player.y;
  e.state = 'hurt'; e.stateMs = 9_999_999; e.vx = 0; e.vy = 0; e.z = 0;
  e.ai.cooldownMs = 9_999_999; e.ai.specialCooldownMs = 9_999_999; e.ai.token = false;
  return e;
}

/** Put Rin in a stale guard (no fresh-press parry window) and clear events. */
function holdGuard(sim: CombatSim): void {
  const p = sim.player;
  p.state = 'guard'; p.stateMs = 0; p.z = 0; p.vz = 0; p.invulnMs = 0; p.shield = 0; p.rollIFramesMs = 0;
  sim.guardFreshMs = 0; sim.guardStagger = 0; sim.guardLockMs = 0;
  (sim as any).needDefendRelease = false;
  sim.takeEvents();
}

/** Resolve one blocked normal hit directly through hitPlayer (chip + stagger + blocked-hit hooks). */
function blockedHit(sim: CombatSim, e: CombatSim['enemies'][number], raw = 10): void {
  (sim as any).hitPlayer(raw, e, { attackClass: 'normal', stagger: 8, hitstop: 0, dir: 1 });
}

/** Execute a Crit Sweep and collect events emitted while it starts up / lands. */
function performCrit(sim: CombatSim): ReturnType<CombatSim['takeEvents']> {
  const p = sim.player;
  p.state = 'guard'; p.stateMs = 0; p.z = 0; p.vz = 0; p.invulnMs = 0;
  sim.guardFreshMs = 0; sim.guardStagger = 0;
  (sim as any).needDefendRelease = false;
  sim.takeEvents();
  (sim as any).startCritSweep({ moveX: 0, moveY: 0, attack: true, jump: false, defend: false });
  const events: ReturnType<CombatSim['takeEvents']> = [];
  for (let t = 0; t < 520; t += STEP_MS) {
    sim.stepFixed(emptyFrame());
    events.push(...sim.takeEvents());
  }
  return events;
}

function memStore(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

function endlessMeta(over: Partial<MetaState> = {}): MetaState {
  return {
    ...defaultMeta(),
    wins: 2,
    inkMarks: 0,
    unlocks: UNLOCKS.filter((u) => !(u.minDepth && u.minDepth > 0)).map((u) => u.id),
    ...over,
  };
}

function victorySummary(run: RunState, extra: Partial<CombatSummary> = {}): CombatSummary {
  return {
    victory: true, hp: run.hp, ink: run.ink, chromaEarned: 10, kills: 2, elitesKilled: 0, maxCombo: 4,
    damageDealt: 40, damageTaken: 0, timeMs: 6000, secondWindUsed: false, ...extra,
  };
}

/** Clear one combat/event room on the run and pick the first tag reward when one appears. */
function clearRoom(run: RunState, node: MapNode, extra: Partial<CombatSummary> = {}): void {
  applyCombatOutcome(run, node, victorySummary(run, extra));
  if (run.reward) chooseReward(run, run.reward.choices[0]!);
}

/** Walk an endless run forward from its current depth by clearing the first available room each depth. */
function walkEndless(run: RunState, rooms: number): void {
  for (let i = 0; i < rooms; i++) {
    const choices = choicesForRun(run);
    expect(choices.length, `no choices at depth ${run.endless?.depth}`).toBeGreaterThan(0);
    const node = choices.find((c) => c.type === 'skirmish' || c.type === 'elite') ?? choices[0]!;
    const extra: Partial<CombatSummary> = node.type === 'warden' || node.type === 'boss' || node.type === 'elite' ? { elitesKilled: 1 } : {};
    clearRoom(run, node, extra);
  }
}

// ── depth helpers, affix rotation, choice generation ──────────────────────

describe('Endless Depths structure', () => {
  it('forces Wardens at 5/15/25 and the Ascendant Curator at 10/20/30', () => {
    for (let d = 1; d <= 40; d++) {
      expect(isWardenDepth(d)).toBe(d % 10 === 5);
      expect(isAscendantDepth(d)).toBe(d % 10 === 0);
    }
    expect(depthDistrict(5)).toBe(3);
    expect(depthDistrict(10)).toBe(4);
    expect(depthDistrict(20)).toBe(4);
    expect(depthDistrict(1)).toBe(1);
    expect(depthDistrict(2)).toBe(2);
    expect(depthDistrict(3)).toBe(3);
    expect(depthDistrict(4)).toBe(4);
  });

  it('generates deterministic 2-3 room choices on regular depths and a single forced boss on 5/10/15/20', () => {
    for (const depth of [1, 2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14, 16]) {
      const a = generateEndlessChoices('CHOICES', depth, 0);
      const b = generateEndlessChoices('CHOICES', depth, 0);
      expect(a).toEqual(b);
      expect(a.length === 2 || a.length === 3).toBe(true);
      expect(new Set(a.map((n) => n.type)).size).toBe(a.length);
      expect(a.some((n) => n.type === 'skirmish' || n.type === 'elite')).toBe(true);
      for (const n of a) {
        expect(n.depth).toBe(depth);
        expect(n.district).toBe(depthDistrict(depth));
        expect(n.id).toContain(`e${depth}-`);
        expect(n.step).toBe(depth - 1);
      }
    }
    for (const depth of [5, 15, 25, 35]) {
      const choices = generateEndlessChoices('CHOICES', depth, 0);
      expect(choices.length).toBe(1);
      expect(choices[0]!.type).toBe('warden');
      expect(choices[0]!.district).toBe(3);
      expect(choices[0]!.depth).toBe(depth);
    }
    for (const depth of [10, 20, 30]) {
      const choices = generateEndlessChoices('CHOICES', depth, 0);
      expect(choices.length).toBe(1);
      expect(choices[0]!.type).toBe('boss');
      expect(choices[0]!.label).toBe('Ascendant Curator');
      expect(choices[0]!.district).toBe(4);
      expect(choices[0]!.depth).toBe(depth);
    }
  });

  it('rotates the 6 affixes every 5 depths, keeps at most 2 active and upgrades the survivor to rank II', () => {
    expect(AFFIXES.length).toBe(6);
    expect(AFFIX_ORDER).toEqual(['blood_moon', 'frenzy', 'iron_hide', 'swift', 'grasp', 'sunder']);
    expect(affixesForDepth(1)).toEqual([{ id: 'blood_moon', rank: 1 }]);
    expect(affixesForDepth(5)).toEqual([{ id: 'blood_moon', rank: 1 }]);
    expect(affixesForDepth(6)).toEqual([{ id: 'blood_moon', rank: 1 }, { id: 'frenzy', rank: 1 }]);
    expect(affixesForDepth(10)).toEqual([{ id: 'blood_moon', rank: 1 }, { id: 'frenzy', rank: 1 }]);
    expect(affixesForDepth(11)).toEqual([{ id: 'frenzy', rank: 2 }, { id: 'iron_hide', rank: 1 }]);
    expect(affixesForDepth(15)).toEqual([{ id: 'frenzy', rank: 2 }, { id: 'iron_hide', rank: 1 }]);
    expect(affixesForDepth(16)).toEqual([{ id: 'iron_hide', rank: 2 }, { id: 'swift', rank: 1 }]);
    expect(affixesForDepth(21)).toEqual([{ id: 'swift', rank: 2 }, { id: 'grasp', rank: 1 }]);
    expect(affixesForDepth(26)).toEqual([{ id: 'grasp', rank: 2 }, { id: 'sunder', rank: 1 }]);
    expect(affixesForDepth(31)).toEqual([{ id: 'sunder', rank: 2 }, { id: 'blood_moon', rank: 1 }]);
    expect(affixesForDepth(36)).toEqual([{ id: 'blood_moon', rank: 2 }, { id: 'frenzy', rank: 1 }]);
    for (let d = 1; d <= 80; d++) {
      const a = affixesForDepth(d);
      expect(a.length).toBeLessThanOrEqual(2);
      expect(a.every((x) => x.rank === 1 || x.rank === 2)).toBe(true);
    }
  });

  it('cash-out bonus follows 2 x depth + 25 per 10-depth boss, scaled by ascension; death banks half', () => {
    expect(cashOutBonus(0, 0)).toBe(0);
    expect(cashOutBonus(1, 0)).toBe(2);
    expect(cashOutBonus(9, 0)).toBe(18);
    expect(cashOutBonus(10, 0)).toBe(45);
    expect(cashOutBonus(19, 0)).toBe(63);
    expect(cashOutBonus(20, 0)).toBe(90);
    expect(cashOutBonus(10, 2)).toBe(50); // 45 x 1.10 = 49.5 -> 50
    expect(cashOutBonus(20, 3)).toBe(104); // 90 x 1.15 = 103.5 -> 104
    expect(deathCashOutBonus(19, 0)).toBe(31);
    expect(deathCashOutBonus(10, 2)).toBe(25);
  });

  it('endless encounters use Wardens and the Ascendant Curator flag', () => {
    const w5 = generateEndlessChoices('ENC', 5, 0)[0]!;
    const encW = generateEncounter(w5, 0);
    expect(encW.warden === 'iron' || encW.warden === 'sparks').toBe(true);
    expect(encW.waves).toEqual([[encW.warden === 'iron' ? 'gilded' : 'neon_rusher']]);
    const b10 = generateEndlessChoices('ENC', 10, 0)[0]!;
    const encB = generateEncounter(b10, 0);
    expect(encB.ascendant).toBe(true);
    expect(encB.waves).toEqual([['curator']]);
    // Story Curator is never the Ascendant variant.
    const storyBoss: MapNode = { id: 'boss-curator', step: 8, type: 'boss', district: 4, label: 'The Curator', subtitle: '', seed: 1 };
    expect(generateEncounter(storyBoss, 0).ascendant).toBe(false);
  });
});

// ── sim: ember, cinder pact, grave tithe ───────────────────────────────────

describe('Ember Ward, Cinder Pact & Grave Tithe', () => {
  it('Ember Ward stores an Ember per blocked hit (cap 3, +1 per extra stack, +1 with Cinder Hoard)', () => {
    const sim = makeSim({ tags: { ember_ward: 1 }, waves: [['gilded']] });
    ready(sim);
    const e = freeze(sim, 100);
    expect(sim.emberCap()).toBe(3);
    expect(sim.ember).toBe(0);
    for (let i = 0; i < 4; i++) {
      holdGuard(sim);
      blockedHit(sim, e);
      expect(sim.takeEvents().some((ev) => ev.type === 'emberGain')).toBe(i < 3);
    }
    expect(sim.ember).toBe(3);
    expect(sim.debugSnapshot().ember).toBe(3);
    expect(sim.debugSnapshot().emberCap).toBe(3);

    expect(makeSim({ tags: { ember_ward: 2 } }).emberCap()).toBe(4);
    expect(makeSim({ tags: { ember_ward: 2 }, tempers: ['cinder_hoard'] }).emberCap()).toBe(5);
    expect(makeSim({ tags: { ember_ward: 1 }, tempers: ['cinder_hoard'] }).emberCap()).toBe(4);
    expect(makeSim({ tags: {} }).emberCap()).toBe(0);
  });

  it('the next Crit Sweep spends every Ember on an ink nova (14 damage + 16 poise per Ember)', () => {
    const sim = makeSim({ tags: { ember_ward: 1 }, waves: [['gilded']] });
    ready(sim);
    const e = freeze(sim, 100);
    for (let i = 0; i < 3; i++) { holdGuard(sim); blockedHit(sim, e); sim.takeEvents(); }
    expect(sim.ember).toBe(3);
    const hpBefore = e.hp;
    const poiseBefore = e.poise;
    const events = performCrit(sim);
    const nova = events.find((ev) => ev.type === 'emberNova');
    expect(nova).toBeTruthy();
    expect(nova!.embers).toBe(3);
    expect(nova!.amount).toBe(42);
    expect(nova!.radius).toBe(194);
    expect(sim.ember).toBe(0);
    // Crit 24 + Nova 42 = 66 total; poise 38 (crit) + 48 (nova) = 86 -> breaks from 70.
    const emberHit = events.find((ev) => ev.type === 'hit' && ev.kind === 'ember');
    expect(emberHit?.amount).toBe(42);
    expect(hpBefore - e.hp).toBe(66);
    expect(e.poise).toBeLessThan(poiseBefore);
    // A second Crit Sweep without Embers releases no nova.
    const again = performCrit(sim);
    expect(again.some((ev) => ev.type === 'emberNova')).toBe(false);
  });

  it('Cinder Pact starts rooms with +1 Ember (with Ember Ward) and bursts for 18 on the first blocked hit only', () => {
    const sim = makeSim({ tags: { ember_ward: 1 }, cinderPact: true, waves: [['gilded']] });
    ready(sim);
    expect(sim.cinderPact).toBe(true);
    expect(sim.ember).toBe(1);
    const e = freeze(sim, 100);
    const hp0 = e.hp;
    holdGuard(sim);
    blockedHit(sim, e, 10);
    let evs = sim.takeEvents();
    expect(evs.some((ev) => ev.type === 'emberGain')).toBe(true);
    const burst = evs.find((ev) => ev.type === 'cinderBurst');
    expect(burst).toBeTruthy();
    expect(burst!.amount).toBe(18);
    expect(burst!.radius).toBe(132);
    expect(hp0 - e.hp).toBe(18);
    expect(sim.ember).toBe(2);
    expect(sim.cinderPactUsed).toBe(true);
    expect(sim.debugSnapshot().cinderPactUsed).toBe(true);
    // Second blocked hit stores an Ember but never bursts again in the same room.
    holdGuard(sim);
    blockedHit(sim, e, 10);
    evs = sim.takeEvents();
    expect(evs.some((ev) => ev.type === 'emberGain')).toBe(true);
    expect(evs.some((ev) => ev.type === 'cinderBurst')).toBe(false);
    expect(sim.ember).toBe(3);
    expect(hp0 - e.hp).toBe(18);

    // No Cinder Pact: starts at 0 Embers and first block does not burst.
    const plain = makeSim({ tags: { ember_ward: 1 }, waves: [['gilded']] });
    ready(plain);
    expect(plain.ember).toBe(0);
    const e2 = freeze(plain, 100);
    holdGuard(plain);
    blockedHit(plain, e2, 10);
    const evs2 = plain.takeEvents();
    expect(evs2.some((ev) => ev.type === 'cinderBurst')).toBe(false);
    expect(plain.ember).toBe(1);

    // Cinder Pact without Ember Ward: no starting Ember, still bursts once.
    const noWard = makeSim({ tags: {}, cinderPact: true, waves: [['gilded']] });
    ready(noWard);
    expect(noWard.ember).toBe(0);
    const e3 = freeze(noWard, 100);
    holdGuard(noWard);
    blockedHit(noWard, e3, 10);
    expect(noWard.takeEvents().some((ev) => ev.type === 'cinderBurst')).toBe(true);
    expect(noWard.ember).toBe(0);
  });

  it('Grave Tithe heals 2 HP per stack on Finisher and Crit kills only', () => {
    const kill = (source: DamageSource, stacks: number, hp = 50, extra: Record<string, unknown> = {}, maxHp = 100): number => {
      const sim = makeSim({ tags: stacks > 0 ? { grave_tithe: stacks } : {}, hp, maxHp, waves: [['gilded']] });
      ready(sim);
      const e = freeze(sim, 100);
      (sim as any).hitEnemy(e, 9999, { sourceKind: source, ...extra });
      return sim.player.hp;
    };
    expect(kill('finisher', 1)).toBe(52);
    expect(kill('crit', 1)).toBe(52);
    expect(kill('finisher', 2)).toBe(54);
    expect(kill('jab', 2)).toBe(50);
    expect(kill('burst', 2)).toBe(50);
    expect(kill('ember', 2)).toBe(50);
    expect(kill('ember', 2, 50, { fromCrit: true })).toBe(54);
    expect(kill('finisher', 2, 99, {}, 100)).toBe(100);
    expect(kill('finisher', 0)).toBe(50);
  });
});

// ── sim: depth scaling + affixes + Ascendant ───────────────────────────────

describe('Endless scaling, affixes and Ascendant Curator', () => {
  it('scales enemy HP +7% and damage +4% linearly per depth, replacing district scaling', () => {
    const s1 = makeSim({ depth: 1, waves: [['dull']], district: 1 }); ready(s1);
    const s11 = makeSim({ depth: 11, waves: [['dull']], district: 4, affixes: affixesForDepth(11) }); ready(s11);
    const s1e = s1.enemies[0]!;
    const s11e = s11.enemies[0]!;
    expect(s1e.maxHp).toBe(30); // 30 x 1
    expect(s11e.maxHp).toBe(Math.round(30 * (1 + 0.07 * 10))); // 51 — no district multiplier in endless
    expect(s1e.damage).toBeCloseTo(8, 5);
    expect(s11e.damage).toBeCloseTo(8 * (1 + 0.04 * 10), 5);
    expect(s11.debugSnapshot().depth).toBe(11);
    expect(s11.debugSnapshot().affixes).toEqual(affixesForDepth(11));
  });

  it('Iron Hide raises strong-enemy and Warden poise (+40% / +80%)', () => {
    const poiseOf = (rank: 1 | 2, opts: Parameters<typeof makeSim>[0] = {}): number => {
      const sim = makeSim({ depth: 11, affixes: [{ id: 'iron_hide', rank }], ...opts });
      ready(sim);
      return sim.enemies[0]!.poiseMax;
    };
    const ironHide = (rank: 1 | 2): AffixState[] => [{ id: 'iron_hide', rank }];
    expect(poiseOf(1, { waves: [['gilded']], affixes: ironHide(1) })).toBe(Math.round(70 * 1.4));
    expect(poiseOf(2, { waves: [['gilded']], affixes: ironHide(2) })).toBe(Math.round(70 * 1.8));
    // Regular enemies without poise stay at 0.
    expect(makeSim({ affixes: ironHide(2), waves: [['dull']] }).enemies[0]!.poiseMax).toBe(0);
  });

  it('Grasp raises Evade Roll cooldown by 25% / 50%', () => {
    expect(makeSim({ affixes: [{ id: 'grasp', rank: 1 }] }).rollCooldownMs()).toBe(Math.round(ROLL_COOLDOWN_MS * 1.25));
    expect(makeSim({ affixes: [{ id: 'grasp', rank: 2 }] }).rollCooldownMs()).toBe(Math.round(ROLL_COOLDOWN_MS * 1.5));
    expect(makeSim().rollCooldownMs()).toBe(ROLL_COOLDOWN_MS);
  });

  it('Blood Moon shortens special cooldowns and Frenzy shortens attack recovery (rank I/II)', () => {
    const cd = (rank: 1 | 2): number => {
      const sim = makeSim({ affixes: [{ id: 'blood_moon', rank }], waves: [['dull']] });
      ready(sim);
      const e = freeze(sim, 100);
      (sim as any).startEnemyAttack(e, 'can_crusher');
      return e.ai.specialCooldownMs;
    };
    expect(cd(1)).toBe(Math.round(3000 * 0.85));
    expect(cd(2)).toBe(Math.round(3000 * 0.75));
    const recover = (rank: 1 | 2): number => {
      const sim = makeSim({ affixes: [{ id: 'frenzy', rank }], waves: [['dull']] });
      ready(sim);
      return (sim as any).enemyRecoverCooldown(sim.enemies[0]);
    };
    expect(recover(1)).toBe(Math.round(620 * 0.8));
    expect(recover(2)).toBe(Math.round(620 * 0.65));
    expect((makeSim().debugSnapshot() as any).affixes).toEqual([]);
  });

  it('Swift moves enemies 12% / 24% faster', () => {
    const travel = (affixes: AffixState[]): number => {
      const sim = makeSim({ affixes, waves: [['dull']] });
      ready(sim);
      const e = sim.enemies[0]!;
      sim.player.x = 180; sim.player.y = 590;
      e.x = 900; e.y = 590; e.vx = 0; e.vy = 0; e.z = 0;
      e.ai.cooldownMs = 0; e.ai.specialCooldownMs = 9_999_999; e.ai.token = false;
      (sim as any).tokenGrantCooldownMs = 0;
      const start = Math.hypot(e.x - 900, e.y - 590);
      for (let i = 0; i < 40; i++) sim.stepFixed({ ...emptyFrame(), moveX: 0 });
      return Math.hypot(e.x - 900, e.y - 590) - start + 0;
    };
    const base = travel([]);
    const fast1 = travel([{ id: 'swift', rank: 1 }]);
    const fast2 = travel([{ id: 'swift', rank: 2 }]);
    expect(base).toBeGreaterThan(20);
    expect(fast1).toBeGreaterThan(base * 1.08);
    expect(fast2).toBeGreaterThan(fast1 * 1.05);
  });

  it('Sunder surfaces RED casts as PURPLE (50% rank I, always rank II) so stale block works', () => {
    // Rank II: always PURPLE.
    const sim = makeSim({ affixes: [{ id: 'sunder', rank: 2 }], waves: [['dull']] });
    ready(sim);
    const e = freeze(sim, 100);
    sim.takeEvents();
    (sim as any).startEnemyAttack(e, 'can_crusher');
    expect(e.attack!.attackClass).toBe('purple');
    expect(sim.debugSnapshot().enemies[0]!.attackClass).toBe('purple');
    const tele = sim.takeEvents().find((ev) => ev.type === 'telegraph');
    expect(tele?.attackClass).toBe('purple');
    // A stale guard now BLOCKS the converted purple cast instead of shattering.
    e.attack!.t = COMBAT_MOVES.can_crusher.startup - STEP_MS;
    holdGuard(sim);
    const evs: ReturnType<CombatSim['takeEvents']> = [];
    for (let i = 0; i < 30; i++) {
      sim.stepFixed({ ...emptyFrame(), defend: true });
      evs.push(...sim.takeEvents());
    }
    expect(evs.some((ev) => ev.type === 'guardHit')).toBe(true);
    expect(evs.some((ev) => ev.type === 'guardShattered')).toBe(false);
    expect(sim.player.hp).toBeLessThan(100);
    expect(sim.player.hp).toBeGreaterThan(80);

    // Control: without Sunder the same stale guard shatters on RED.
    const ctl = makeSim({ waves: [['dull']] });
    ready(ctl);
    const ce = freeze(ctl, 100);
    (ctl as any).startEnemyAttack(ce, 'can_crusher');
    ce.attack!.t = COMBAT_MOVES.can_crusher.startup - STEP_MS;
    holdGuard(ctl);
    const cevs: ReturnType<CombatSim['takeEvents']> = [];
    for (let i = 0; i < 30; i++) {
      ctl.stepFixed({ ...emptyFrame(), defend: true });
      cevs.push(...ctl.takeEvents());
    }
    expect(cevs.some((ev) => ev.type === 'guardShattered')).toBe(true);

    // Rank I: 50% mix of RED and PURPLE across casts.
    const r1 = makeSim({ affixes: [{ id: 'sunder', rank: 1 }], waves: [['dull']] });
    ready(r1);
    const e1 = freeze(r1, 100);
    const seen = new Set<AttackClass>();
    for (let i = 0; i < 24; i++) {
      e1.state = 'idle'; e1.attack = null; e1.stateMs = 0;
      (r1 as any).startEnemyAttack(e1, 'can_crusher');
      seen.add(e1.attack!.attackClass!);
    }
    expect(seen.has('red')).toBe(true);
    expect(seen.has('purple')).toBe(true);
  });

  it('Ascendant Curator boss floors carry the ascendant flag, depth and active affixes', () => {
    const boss = generateEndlessChoices('ASC', 10, 0)[0]!;
    const enc = generateEncounter(boss, 0);
    const sim = makeSim({
      waves: enc.waves, nodeType: 'boss', district: 4, depth: 10, affixes: affixesForDepth(10), ascendant: enc.ascendant,
    });
    ready(sim);
    const snap = sim.debugSnapshot();
    expect(snap.ascendantEncounter).toBe(true);
    expect(snap.depth).toBe(10);
    expect(snap.affixes).toEqual([{ id: 'blood_moon', rank: 1 }, { id: 'frenzy', rank: 1 }]);
    expect(snap.enemies.length).toBe(1);
    const b = snap.enemies[0]!;
    expect(b.kind).toBe('curator');
    expect(b.isBoss).toBe(true);
    expect(b.ascendant).toBe(true);
    expect(b.maxHp).toBe(Math.round(260 * (1 + 0.07 * 9)));
    // Story boss has the flag off.
    const story = makeSim({ waves: [['curator']], nodeType: 'boss', district: 4 });
    ready(story);
    expect(story.debugSnapshot().ascendantEncounter).toBe(false);
    expect(story.debugSnapshot().enemies[0]!.ascendant).toBe(false);
  });
});

// ── run-level: unlocks, start, flow, finalize, descend, saves ──────────────

describe('Endless run flow & records', () => {
  it('depth-gates Cinder Pact / Ember Ward (Depth 5) and Grave Tithe (Depth 10) in the Hideout', () => {
    const meta = endlessMeta({ inkMarks: 300, unlocks: [] });
    expect(unlockWithMarks(meta, 'boon_cinder_pact')).toBe(false);
    expect(unlockWithMarks(meta, 'tag_ember_ward')).toBe(false);
    meta.bestEndlessDepth = 4;
    expect(unlockWithMarks(meta, 'tag_ember_ward')).toBe(false);
    expect(meta.inkMarks).toBe(300);
    // Base unlocks are never depth-gated.
    expect(unlockWithMarks(meta, 'reroll_plus')).toBe(true);
    expect(meta.inkMarks).toBe(280);
    meta.bestEndlessDepth = 5;
    expect(unlockWithMarks(meta, 'tag_ember_ward')).toBe(true); // 40
    expect(unlockWithMarks(meta, 'boon_cinder_pact')).toBe(true); // 30
    expect(meta.inkMarks).toBe(210);
    expect(unlockWithMarks(meta, 'tag_grave_tithe')).toBe(false); // needs Depth 10
    expect(meta.inkMarks).toBe(210);
    meta.bestEndlessDepth = 10;
    expect(unlockWithMarks(meta, 'tag_grave_tithe')).toBe(true); // 50
    expect(meta.inkMarks).toBe(160);
    expect(meta.unlocks).toEqual(expect.arrayContaining(['tag_ember_ward', 'boon_cinder_pact', 'tag_grave_tithe']));
    // Unlocked tags enter the reward pool of both modes.
    for (const run of [startRun('POOL-S', 'street', 0, meta), startEndlessRun('POOL-E', 'street', 0, meta)]) {
      const pool = availableTagPool({}, run.unlocks).map((t) => t.id);
      expect(pool).toContain('ember_ward');
      expect(pool).toContain('grave_tithe');
    }
    expect(endlessUnlocked(endlessMeta({ wins: 0 }))).toBe(false);
    expect(endlessUnlocked(meta)).toBe(true);
  });

  it('fresh Endless starts at Depth 1 with style/ascension, a 3-tag opening draft and Cinder Pact if enabled', () => {
    const meta = endlessMeta({
      unlocks: ['start_ink', 'reroll_plus', 'boon_cinder_pact'],
      cinderPact: true,
    });
    const run = startEndlessRun('FRESH-1', 'flow', 2, meta);
    expect(run.mode).toBe('endless');
    expect(run.seed).toBe('FRESH-1');
    expect(run.style).toBe('flow');
    expect(run.ascension).toBe(2);
    expect(run.hp).toBe(90); expect(run.maxHp).toBe(90); // flow -10 max HP
    expect(run.ink).toBe(75); // 50 + Fresh Can 25
    expect(run.rerolls).toBe(2);
    expect(run.cinderPact).toBe(true);
    expect(run.endless).toBeDefined();
    expect(run.endless!.depth).toBe(1);
    expect(run.endless!.maxDepth).toBe(1);
    expect(run.endless!.choices.length).toBeGreaterThanOrEqual(2);
    expect(run.endless!.choices.every((n) => n.depth === 1)).toBe(true);
    expect(run.reward).toBeTruthy();
    expect(run.reward!.nodeId).toBe(ENDLESS_DRAFT_ID);
    expect(run.reward!.choices.length).toBe(3);
    expect(new Set(run.reward!.choices).size).toBe(3);
    // Same seed → same draft and depth-1 choices (only the wall-clock start stamp differs).
    expect({ ...startEndlessRun('FRESH-1', 'flow', 2, meta), startedAt: 0 }).toEqual({ ...run, startedAt: 0 });
    // Cinder Pact toggle off / boon not owned → inactive.
    expect(startEndlessRun('FRESH-1', 'flow', 2, { ...meta, cinderPact: false }).cinderPact).toBe(false);
    expect(startEndlessRun('FRESH-1', 'flow', 2, { ...meta, unlocks: ['start_ink'] }).cinderPact).toBe(false);
    // Saving is blocked while the draft is pending; the draft pick unlocks rooms + saving.
    expect(canSaveRun(run)).toBe(false);
    expect(chooseReward(run, run.reward!.choices[0]!)).toBe(true);
    expect(run.reward).toBeNull();
    expect(Object.values(run.tags).reduce((a, b) => a + b, 0)).toBe(1);
    expect(canSaveRun(run)).toBe(true);
    // Save → load roundtrip keeps endless state.
    const savedStore = memStore();
    const fresh = startEndlessRun('SAVE-E', 'ink', 1, meta);
    chooseReward(fresh, fresh.reward!.choices[0]!);
    expect(canSaveRun(fresh)).toBe(true);
    saveRun(fresh, savedStore);
    const loaded = loadSavedRun(savedStore);
    expect(loaded).toBeTruthy();
    expect(loaded!.mode).toBe('endless');
    expect(loaded!.endless).toEqual(fresh.endless);
    expect(loaded!.tags).toEqual(fresh.tags);
    expect(loaded!.cinderPact).toBe(true);
    expect(loaded!.reward).toBeNull();
    expect(loaded!.result).toBeNull();
  });

  it('clearing a depth advances depth, rolls a tag reward and is blocked from saving until the tag is picked', () => {
    const meta = endlessMeta();
    const run = startEndlessRun('FLOW-1', 'street', 0, meta);
    chooseReward(run, run.reward!.choices[0]!);
    // Depth 1
    expect(run.endless!.depth).toBe(1);
    const d1 = choicesForRun(run);
    const node1 = d1.find((n) => n.type === 'skirmish') ?? d1[0]!;
    applyCombatOutcome(run, node1, victorySummary(run));
    expect(run.endless!.depth).toBe(2);
    expect(run.endless!.maxDepth).toBe(1);
    expect(run.path.length).toBe(1);
    expect(run.path[0]).toMatchObject({ step: 1, nodeId: node1.id, cleared: true });
    expect(run.reward).toBeTruthy();
    expect(run.reward!.nodeId).toBe(node1.id);
    expect(run.reward!.choices.length).toBeGreaterThan(0);
    expect(choicesForRun(run).every((n) => n.depth === 2)).toBe(true);
    expect(canSaveRun(run)).toBe(false);
    expect(chooseReward(run, run.reward!.choices[0]!)).toBe(true);
    expect(canSaveRun(run)).toBe(true);
    // Walk through Depth 5 (forced Warden) and Depth 10 (forced Ascendant Curator).
    walkEndless(run, 3); // depths 2, 3, 4
    expect(run.endless!.depth).toBe(5);
    const d5 = choicesForRun(run);
    expect(d5.length).toBe(1);
    expect(d5[0]!.type).toBe('warden');
    const chromaBefore = run.chroma;
    const elitesBefore = run.stats.elitesCleared;
    applyCombatOutcome(run, d5[0]!, victorySummary(run, { chromaEarned: 0, elitesKilled: 1 }));
    expect(run.chroma).toBe(chromaBefore + 10); // Warden bonus Chroma on top
    expect(run.stats.elitesCleared).toBe(elitesBefore + 1);
    expect(run.reward!.elite).toBe(true);
    expect(run.endless!.depth).toBe(6);
    expect(run.endless!.maxDepth).toBe(5);
    chooseReward(run, run.reward!.choices[0]!);
    walkEndless(run, 4); // depths 6, 7, 8, 9
    expect(run.endless!.depth).toBe(10);
    const d10 = choicesForRun(run);
    expect(d10.length).toBe(1);
    expect(d10[0]!.type).toBe('boss');
    expect(d10[0]!.label).toBe('Ascendant Curator');
    applyCombatOutcome(run, d10[0]!, victorySummary(run, { chromaEarned: 0, elitesKilled: 1 }));
    // Boss floors are not run-ending in Endless: Next still appears with a reward.
    expect(run.result).toBeNull();
    expect(run.endless!.depth).toBe(11);
    expect(run.endless!.maxDepth).toBe(10);
    expect(run.reward).toBeTruthy();
    expect(run.reward!.elite).toBe(true);
    expect(run.endless!.choices.every((n) => n.depth === 11)).toBe(true);
  });

  it('cash out banks the full bonus; death banks half plus normal marks; records update and wins are untouched', () => {
    const meta = endlessMeta();
    const run = startEndlessRun('CASH-1', 'street', 2, meta);
    chooseReward(run, run.reward!.choices[0]!);
    walkEndless(run, 10); // clear depths 1..10 incl. Warden + Ascendant
    const cleared = run.path.length;
    expect(cleared).toBe(10);
    const baseMarks = run.stats.roomsCleared * 2 + run.stats.elitesCleared * 4;
    const bonus = cashOutBonus(10, 2); // 50
    expect(bonus).toBe(50);
    const winsBefore = meta.wins;
    run.flags.cashedOut = true;
    const marks = finalizeRun(run, meta, 'victory');
    expect(isCashedOut(run)).toBe(true);
    expect(marks).toBe(baseMarks + bonus);
    expect(run.marksAwarded).toBe(marks);
    expect(meta.inkMarks).toBe(marks);
    expect(meta.wins).toBe(winsBefore); // endless never counts as a story win
    expect(meta.bestEndlessDepth).toBe(10);
    expect(meta.bestEndlessCashOut).toBe(marks);
    expect(meta.bestTimeMs).toBeNull();
    expect(finalizeRun(run, meta, 'victory')).toBe(0); // once only

    // Death at depth 7 after clearing 6 rooms: half bonus (floor) + normal marks, best depth = 7.
    const meta2 = endlessMeta();
    const dead = startEndlessRun('DEAD-1', 'street', 1, meta2);
    chooseReward(dead, dead.reward!.choices[0]!);
    walkEndless(dead, 6); // clears depths 1..6 -> next depth 7
    const d7 = choicesForRun(dead)[0]!;
    expect(d7.depth).toBe(7);
    const cans = dead.chroma;
    applyCombatOutcome(dead, d7, { ...victorySummary(dead), victory: false, hp: 0 });
    expect(dead.result).toBe('defeat');
    expect(dead.endless!.maxDepth).toBe(7);
    const base2 = dead.stats.roomsCleared * 2 + dead.stats.elitesCleared * 4;
    const deathMarks = finalizeRun(dead, meta2, 'defeat');
    expect(deathMarks).toBe(base2 + deathCashOutBonus(6, 1));
    expect(meta2.bestEndlessDepth).toBe(7);
    expect(meta2.bestEndlessCashOut).toBe(deathMarks);
    expect(meta2.wins).toBe(2);
    void cans;
  });

  it('Descend converts a story victory into an Endless run that keeps the build but starts fresh at Depth 1', () => {
    const meta = endlessMeta({ inkMarks: 0, cinderPact: true });
    meta.unlocks.push('boon_cinder_pact');
    const run = startRun('DESCEND-1', 'ink', 1, meta);
    grantTagToRun(run, 'thick_skin');
    grantTagToRun(run, 'ember_ward');
    run.tempers.push('whet_ink');
    run.curses.push('leaden_arms');
    run.chroma = 77;
    run.hp = 84;
    run.maxHp = 120;
    run.ink = 44;
    run.rerolls = 2;
    run.path.push({ step: 0, nodeId: 's0-skirmish', type: 'skirmish', cleared: true });
    run.stats.roomsCleared = 9;
    run.stats.elitesCleared = 2;
    const winMarks = finalizeRun(run, meta, 'victory');
    expect(winMarks).toBeGreaterThan(0);
    expect(meta.bestEndlessDepth).toBe(0);
    expect(descendIntoEndless(run, meta)).toBe(true);
    expect(run.mode).toBe('endless');
    expect(run.result).toBeNull();
    expect(run.marksAwarded).toBeUndefined();
    expect(run.path).toEqual([]);
    expect(run.stats.roomsCleared).toBe(0);
    expect(run.nextStep).toBe(0);
    expect(run.endless!.depth).toBe(1);
    expect(run.endless!.maxDepth).toBe(1);
    expect(run.endless!.choices.length).toBeGreaterThanOrEqual(2);
    expect(run.reward).toBeNull();
    expect(run.hp).toBe(84); expect(run.maxHp).toBe(120); expect(run.ink).toBe(44);
    expect(run.chroma).toBe(77);
    expect(run.tags).toMatchObject({ thick_skin: 1, ember_ward: 1 });
    expect(run.tempers).toEqual(['whet_ink']);
    expect(run.curses).toEqual(['leaden_arms']);
    expect(run.rerolls).toBe(2);
    expect(run.cinderPact).toBe(true);
    expect(canSaveRun(run)).toBe(true);
    // Cannot descend twice or from a non-victory story run.
    expect(descendIntoEndless(run, meta)).toBe(false);
    const lost = startRun('LOSE-1', 'street', 0, meta);
    lost.result = 'defeat';
    expect(descendIntoEndless(lost, meta)).toBe(false);
  });

  it('Forge only stocks Cinder Hoard once Ember Ward is held, and it stacks with the Ember cap', () => {
    const meta = endlessMeta();
    const run = startEndlessRun('FORGE-1', 'street', 0, meta);
    const node = (seed: number): MapNode => ({ id: `forge-${seed}`, step: 0, type: 'forge', district: 1, label: 'Forge', subtitle: '', seed, depth: 3 });
    const noWard = new Set<string>();
    for (let s = 1; s <= 20; s++) for (const o of makeForgeOffers(run, node(s * 7919))) noWard.add(o.id);
    expect(noWard.has('cinder_hoard')).toBe(false);
    expect(noWard.has('whet_ink')).toBe(true);
    grantTagToRun(run, 'ember_ward');
    let sawHoard = false;
    for (let s = 1; s <= 20 && !sawHoard; s++) {
      for (const o of makeForgeOffers(run, node(s * 7919 + 13))) {
        if (o.id === 'cinder_hoard') {
          sawHoard = true;
          run.chroma = 999;
          expect(buyTemper(run, o).ok).toBe(true);
          expect(run.tempers).toContain('cinder_hoard');
        }
      }
    }
    expect(sawHoard).toBe(true);
    const sim = makeSim({ tags: { ember_ward: 1 }, tempers: run.tempers });
    expect(sim.emberCap()).toBe(4);
  });

  it('sanitizeRun accepts endless saves only with valid depth/choices and rejects tampered ones', () => {
    const store = memStore();
    const meta = endlessMeta();
    const run = startEndlessRun('SAN-1', 'street', 0, meta);
    chooseReward(run, run.reward!.choices[0]!);
    saveRun(run, store);
    const raw = JSON.parse(store.getItem('neonink.run.v1')!);
    expect(loadSavedRun(store)?.endless?.depth).toBe(1);

    const bad = (mutate: (r: any) => void): unknown => {
      const copy = JSON.parse(JSON.stringify(raw));
      mutate(copy);
      return copy;
    };
    expect(sanitizeRun(bad((r) => { r.endless = undefined; }))).toBeNull();
    expect(sanitizeRun(bad((r) => { r.endless.choices = []; }))).toBeNull();
    expect(sanitizeRun(bad((r) => { r.endless.choices[0].type = 'dragon'; }))).toBeNull();
    expect(sanitizeRun(bad((r) => { r.endless.depth = 0; }))).toBeNull();
    expect(sanitizeRun(bad((r) => { r.nextStep = 3; }))).toBeNull();
    expect(sanitizeRun(bad((r) => { r.reward = { nodeId: 'x', elite: false, choices: [], rerollsUsed: 0 }; }))).toBeNull();
    expect(sanitizeRun(bad((r) => { r.mode = 'story'; }))).toBeNull();
    // v1 saves from the previous pass are still rejected.
    expect(sanitizeRun({ ...raw, version: 1 })).toBeNull();
    // Sanitized copy keeps the choices and cinderPact flag.
    const ok = sanitizeRun(bad((r) => { r.cinderPact = true; r.endless.maxDepth = 99; }));
    expect(ok).toBeTruthy();
    expect(ok!.endless!.maxDepth).toBe(99);
    expect(ok!.cinderPact).toBe(true);
  });
});
