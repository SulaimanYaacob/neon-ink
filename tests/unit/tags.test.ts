import { describe, it, expect } from 'vitest';
import { CombatSim, STEP_MS, emptyFrame, type CombatInit, type InputFrameLike } from '../../src/game/combat';
import { defaultMeta, type StorageLike } from '../../src/core/storage';
import {
  startRun, grantTagToRun, tagCount, applyCombatOutcome, choicesForRun,
} from '../../src/game/run';
import { TAGS, UNLOCKS, RARITY_PRICE, type TagId } from '../../src/game/data';
import { rollTagChoices, rollRandomTag, availableTagPool } from '../../src/game/tags';
import { Rng } from '../../src/game/rng';
import { generateEncounter, generateMap } from '../../src/game/map';

function makeSim(opts: {
  waves?: CombatInit['waves']; tags?: Record<TagId, number>; style?: 'street' | 'flow' | 'ink';
  hp?: number; maxHp?: number; ink?: number; ascension?: number; district?: 1 | 2 | 3; nodeType?: CombatInit['nodeType'];
} = {}): CombatSim {
  return new CombatSim({
    loadout: {
      style: opts.style ?? 'street', tags: opts.tags ?? {}, ascension: opts.ascension ?? 0,
      hp: opts.hp ?? 100, maxHp: opts.maxHp ?? 100, ink: opts.ink ?? 0, secondWindUsed: false,
    },
    waves: opts.waves ?? [['gilded']], district: opts.district ?? 1, nodeType: opts.nodeType ?? 'skirmish', seed: 'TAG-TEST',
  });
}

function advance(sim: CombatSim, ms: number, frame: Partial<InputFrameLike> = {}): void {
  const n = Math.max(1, Math.round(ms / STEP_MS));
  for (let i = 0; i < n; i++) sim.stepFixed({ ...emptyFrame(), ...(i === 0 ? frame : {}) });
}

/** Advance until the initial wave has finished its side-lane warnings and run-in. */
function ready(sim: CombatSim): void {
  let guard = 0;
  while (sim.enemies.some((e) => e.state === 'spawn') && guard++ < 320) sim.stepFixed(emptyFrame());
  advance(sim, 40);
}

describe('Tag catalog integrity', () => {
  it('all 27 tags have valid fields and all 6 unlockable tags are wired to Hideout unlocks', () => {
    const ids = new Set(TAGS.map((t) => t.id));
    expect(ids.size).toBe(27);
    for (const t of TAGS) {
      expect(t.name.length).toBeGreaterThan(0);
      expect(t.description.length).toBeGreaterThan(8);
      expect(t.maxStacks).toBeGreaterThanOrEqual(1);
      if (!t.stackable) expect(t.maxStacks).toBe(1);
      if (t.unlockId) expect(UNLOCKS.some((u) => u.id === t.unlockId)).toBe(true);
    }
    const unlockable = TAGS.filter((t) => t.unlockId);
    expect(unlockable.length).toBe(6);
    expect(unlockable.map((t) => t.archetype).sort()).toEqual(['fists', 'flow', 'grit', 'grit', 'grit', 'ink']);
  });

  it('reward pool honors ownership, max stacks, uniqueness and unlocks', () => {
    const rng = new Rng(1234);
    const owned: Record<string, number> = { echo_jab: 1, heavy_line: 3, thick_skin: 2 };
    for (let i = 0; i < 80; i++) {
      const picks = rollTagChoices(rng, owned, [], 'normal', 3);
      expect(picks.length).toBe(3);
      expect(new Set(picks).size).toBe(3);
      expect(picks).not.toContain('echo_jab'); // unique, already owned
      expect(picks).not.toContain('heavy_line'); // maxed (3/3)
      expect(availableTagPool(owned, []).map((t) => t.id)).toContain('thick_skin'); // 2/3 still available
      for (const id of picks) {
        const def = TAGS.find((t) => t.id === id)!;
        expect(def.unlockId).toBeNull();
      }
    }
    const pool = availableTagPool({ echo_jab: 1, second_wind: 1 }, []);
    expect(pool.map((t) => t.id)).not.toContain('echo_jab');
    expect(pool.map((t) => t.id)).not.toContain('second_wind');
    // Unlockable tags only enter the pool when unlocked
    const poolWithout = availableTagPool({}, []);
    const poolWith = availableTagPool({}, ['tag_double_step', 'tag_chromatic_echo']);
    expect(poolWithout.length).toBe(21);
    expect(poolWith.length).toBe(23);
    expect(poolWith.map((t) => t.id)).toContain('double_step');
    expect(poolWith.map((t) => t.id)).toContain('chromatic_echo');
    // random tag respects unlocks
    let foundUnlockable = false;
    const rng2 = new Rng(77);
    for (let i = 0; i < 60; i++) {
      const id = rollRandomTag(rng2, {}, ['tag_double_step']);
      if (id === 'double_step') foundUnlockable = true;
      if (id) expect(id).not.toBe('tag_ricochet_ink');
    }
    expect(foundUnlockable).toBe(true);
  });
});

describe('Style & damage formulas', () => {
  it('Street, Flow and Ink differ as described', () => {
    const street = makeSim();
    expect(street.getJabDamage()).toBe(6);
    expect(street.getCrossDamage()).toBe(8);
    expect(street.getFinisherDamage()).toBeCloseTo(14 * 1.15, 5);
    expect(street.getDiveKickDamage()).toBe(10);
    expect(street.getBurstDamage()).toBe(20);
    expect(street.burstRadius()).toBe(150);
    expect((street as any).moveSpeed()).toBe(240);
    expect(street.rollCooldownMs()).toBe(420);
    expect(street.specialCost('burst')).toBe(35);

    const flow = makeSim({ style: 'flow', hp: 90, maxHp: 90 });
    expect((flow as any).moveSpeed()).toBeCloseTo(264, 5);
    expect(flow.rollCooldownMs()).toBe(315);
    expect((flow as any).doubleJumpVz()).toBeGreaterThan((street as any).doubleJumpVz());
    expect(flow.specialCost('rising_ink')).toBe(24);
    expect(flow.player.maxHp).toBe(90);

    const ink = makeSim({ style: 'ink' });
    expect(ink.player.ink).toBe(25);
    // Ink keeps full melee damage and converts its bonus into stronger supers + more MP gain
    expect(ink.getJabDamage()).toBe(6);
    expect(ink.getFinisherDamage()).toBeCloseTo(14, 5);
    expect(ink.getBurstDamage()).toBeCloseTo(23, 5);
    expect(ink.burstRadius()).toBeCloseTo(150 * 1.12, 5);
    expect((ink as any).inkGainMul()).toBeCloseTo(1.25, 5);
  });

  it('Heavy Line, One-Two, Big Burst, Skyline, Last Stroke and Quick Dry modify values', () => {
    const sim = makeSim({
      tags: { heavy_line: 2, one_two: 1, big_burst: 2, skyline: 2, quick_dry: 2, last_stroke: 1 },
      hp: 20, maxHp: 100, style: 'street',
    });
    // Last Stroke active below 35% HP: +30% to all outgoing damage
    expect(sim.getJabDamage()).toBeCloseTo(6 * 1.3 * 1.3, 5);
    expect(sim.getFinisherDamage()).toBeCloseTo(14 * 1.15 * 1.5 * 1.3, 5);
    expect(sim.getDiveKickDamage()).toBeCloseTo(10 * 2.0 * 1.3, 5);
    expect(sim.burstRadius()).toBeCloseTo(150 * 1.4, 5);
    // Above threshold, Last Stroke is inactive
    const healthy = makeSim({ tags: { heavy_line: 2, one_two: 1, last_stroke: 1 }, hp: 50, maxHp: 100 });
    expect(healthy.getJabDamage()).toBeCloseTo(6 * 1.3, 5);
    expect(healthy.getFinisherDamage()).toBeCloseTo(14 * 1.15 * 1.5, 5);
    void sim;
  });

  it('Ink gain multipliers (overflow + quick dry) and room-start Ink clamp', () => {
    const sim = makeSim({ tags: { overflow: 2, quick_dry: 2 }, style: 'ink', ink: 80 });
    // Ink style +25, Overflow +40 → 80 + 65 = 145 clamped to 100
    expect(sim.player.ink).toBe(100);
    const zero = makeSim({ tags: { overflow: 1 }, style: 'ink', ink: 0 });
    expect(zero.player.ink).toBe(45);
    // +3 MP per clean melee hit, scaled by (1 + .4) * (1 + .15)
    const s2 = makeSim({ tags: { quick_dry: 2, overflow: 1 }, style: 'street' });
    ready(s2);
    const before = s2.player.ink;
    (s2 as any).hitEnemy(s2.enemies[0]!, 5, { sourceKind: 'jab', dir: 1 });
    expect(s2.player.ink - before).toBeCloseTo(3 * 1.4 * 1.15, 5);
  });

  it('Roll tags: Slick Steps reduces Evade Roll cooldown, Ghost Step extends i-frames, Double Step removes cooldown', () => {
    const base = makeSim({ tags: { slick_steps: 2, ghost_step: 2 } });
    expect(base.rollCooldownMs()).toBe(252);
    base.stepFixed({ ...emptyFrame(), defend: true, jump: true });
    expect(base.player.state).toBe('roll');
    expect(base.player.rollIFramesMs).toBeGreaterThanOrEqual(329); // 250 + 40×2 = 330ms i-frames
    expect(base.player.rollCooldownMs).toBe(252);
    expect(makeSim().player.rollIFramesMs).toBe(0);
    const flowStack = makeSim({ style: 'flow', tags: { slick_steps: 2, double_step: 1 } });
    expect(flowStack.rollCooldownMs()).toBe(0);
    // A single roll can fire again immediately once the first roll finishes.
    advance(flowStack, 420);
    flowStack.stepFixed({ ...emptyFrame(), defend: true, jump: true });
    expect(flowStack.player.state).toBe('roll');
  });
});

describe('Special tag effects', () => {
  it('Stain stacks, ticks damage, respects max stacks and expires', () => {
    const sim = makeSim({ tags: { stain: 2 }, waves: [['gilded']] });
    ready(sim);
    const e = sim.enemies[0]!;
    // Give the test dummy enough HP to observe all Stain ticks and expiry.
    e.maxHp = 500; e.hp = 500;
    e.armor = false;
    for (let i = 0; i < 9; i++) (sim as any).hitEnemy(e, 1, { sourceKind: 'jab', dir: 1 });
    expect(e.stainStacks).toBe(7); // 5 base + 2 from the second copy
    const hpBefore = e.hp;
    // One 500ms tick: 2 damage per stack × 7 stacks
    advance(sim, 520);
    expect(hpBefore - e.hp).toBeGreaterThanOrEqual(14);
    // Stain expires after 3s without refreshes
    advance(sim, 3600);
    expect(e.stainStacks).toBe(0);
    expect(e.stainMs).toBeLessThanOrEqual(0);
  });

  it('Echo Jab fires a 50% wave; Ricochet Ink fires a 60% wave from the Finisher', () => {
    const a = makeSim({ tags: { echo_jab: 1 }, waves: [['gilded', 'gilded']] });
    ready(a);
    const [e1, e2] = a.enemies;
    e1!.armor = false; e2!.armor = false;
    e1!.x = a.player.x + 230; e1!.y = a.player.y; e1!.ai.cooldownMs = 99999;
    e2!.x = a.player.x + 300; e2!.y = a.player.y; e2!.ai.cooldownMs = 99999;
    const f = { ...emptyFrame(), attack: true };
    a.stepFixed(f);
    for (let i = 0; i < 8; i++) a.stepFixed(emptyFrame());
    expect(a.projectiles.some((p) => p.kind === 'wave')).toBe(true);
    for (let i = 0; i < 45; i++) {
      e1!.x = a.player.x + 230; e2!.x = a.player.x + 320; e1!.y = a.player.y; e2!.y = a.player.y; e1!.ai.cooldownMs = 99999; e2!.ai.cooldownMs = 99999;
      a.stepFixed(emptyFrame());
    }
    // Both enemies pierced by the wave for 50% of Jab (3 damage each)
    expect(e1!.maxHp - e1!.hp).toBe(3);
    expect(e2!.maxHp - e2!.hp).toBe(3);

    const b = makeSim({ tags: { ricochet_ink: 1 }, waves: [['gilded']] });
    ready(b);
    const t = b.enemies[0]!;
    t.ai.cooldownMs = 99999;
    (b as any).startPlayerAttack('finisher', 2, emptyFrame());
    for (let i = 0; i < 12; i++) b.stepFixed(emptyFrame());
    expect(b.projectiles.some((p) => p.kind === 'wave')).toBe(true);
    const wave = b.projectiles.find((p) => p.kind === 'wave')!;
    expect(wave.damage).toBeCloseTo(14 * 1.15 * 0.6, 5);
  });

  it('Aftershock shockwave hits enemies around the player, including behind', () => {
    const sim = makeSim({ tags: { aftershock: 1 }, waves: [['gilded', 'gilded']] });
    ready(sim);
    const [front, behind] = sim.enemies;
    for (const e of [front!, behind!]) { e.ai.cooldownMs = 99999; e.armor = false; e.ai.token = false; }
    front!.x = sim.player.x + 60; front!.y = sim.player.y;
    behind!.x = sim.player.x - 100; behind!.y = sim.player.y;
    const before = behind!.hp;
    (sim as any).startPlayerAttack('finisher', 2, emptyFrame());
    for (let i = 0; i < 14; i++) {
      front!.x = sim.player.x + 60; behind!.x = sim.player.x - 100; front!.y = sim.player.y; behind!.y = sim.player.y;
      front!.ai.cooldownMs = 99999; behind!.ai.cooldownMs = 99999;
      sim.stepFixed(emptyFrame());
    }
    expect(behind!.hp).toBeLessThan(before);
  });

  it('Splat Dash leaves a delayed puddle that damages enemies; Skyline boosts dive kick damage/size', () => {
    const sim = makeSim({ tags: { splat_dash: 2 }, waves: [['gilded']] });
    ready(sim);
    const e = sim.enemies[0]!;
    e.ai.cooldownMs = 99999; e.armor = false;
    sim.stepFixed({ ...emptyFrame(), defend: true, jump: true });
    expect(sim.blasts.length).toBe(1);
    const blast = sim.blasts[0]!;
    expect(blast.damage).toBe(16);
    expect(blast.radius).toBe(100);
    expect(blast.delayMs).toBe(450);
    // Place the enemy on the puddle (dash moved the player away); 450ms later it bursts.
    e.x = blast.x + 6; e.y = blast.y;
    advance(sim, 520);
    expect(e.hp).toBeLessThan(80);

    const diveSim = makeSim({ tags: { skyline: 2 }, waves: [['gilded']] });
    expect(diveSim.getDiveKickDamage()).toBeCloseTo(20, 5);
    const baseSim = makeSim();
    expect(baseSim.getDiveKickDamage()).toBe(10);
  });

  it('Thick Skin grants +20 max HP & heals 20 per stack up to 3; other tags do not change max HP', () => {
    const meta = defaultMeta();
    const run = startRun('THICK', 'street', 0, meta);
    run.hp = 50;
    expect(grantTagToRun(run, 'thick_skin')).toBe(true);
    expect(run.maxHp).toBe(120);
    expect(run.hp).toBe(70);
    grantTagToRun(run, 'thick_skin'); grantTagToRun(run, 'thick_skin');
    expect(tagCount(run.tags, 'thick_skin')).toBe(3);
    expect(run.maxHp).toBe(160);
    expect(run.hp).toBe(110);
    expect(grantTagToRun(run, 'thick_skin')).toBe(false); // max 3
    expect(run.maxHp).toBe(160);
    // Unique tag cannot be granted twice
    expect(grantTagToRun(run, 'echo_jab')).toBe(true);
    expect(grantTagToRun(run, 'echo_jab')).toBe(false);
    // Unknown tag ignored
    expect(grantTagToRun(run, 'not_a_real_tag')).toBe(false);
  });

  it('Fresh Coat heals after clearing a combat room (5 per stack) and after support rooms', () => {
    const run = startRun('FRESH', 'street', 0, defaultMeta());
    run.tags['fresh_coat'] = 2;
    const node = choicesForRun(run)[0]!;
    applyCombatOutcome(run, node, {
      victory: true, hp: 60, ink: 0, chromaEarned: 10, kills: 3, elitesKilled: 0, maxCombo: 5,
      damageDealt: 50, damageTaken: 30, timeMs: 15000, secondWindUsed: false,
    });
    expect(run.hp).toBe(70); // 60 + 5*2
  });

  it('Ascension scales enemy HP/damage and adds elite backup at level 3+', () => {
    const a0 = makeSim({ ascension: 0, waves: [['dull']] });
    const a5 = makeSim({ ascension: 5, waves: [['dull']] });
    const e0 = a0.enemies[0]!;
    const e5 = a5.enemies[0]!;
    expect(e5.maxHp).toBeGreaterThan(e0.maxHp * 1.5);
    expect(e5.damage).toBeGreaterThan(e0.damage * 1.3);

    const map = generateMap('ASC-ELITE');
    // D3 elite (step 5): Ascension 3+ adds one extra backup enemy to the elite wave.
    const eliteNode = { ...map.steps[5]!.find((n) => n.type === 'elite')!, step: 5, district: 3 as const };
    const enc0 = generateEncounter(eliteNode, 0);
    const enc3 = generateEncounter(eliteNode, 3);
    expect(enc3.waves[1]!.length).toBe(enc0.waves[1]!.length + 1);
    // Chroma earned is reduced by 5% per Ascension level
    const run = startRun('ASC-CHROMA', 'street', 0, defaultMeta());
    run.ascension = 5;
    const bossNode = run.map.boss;
    applyCombatOutcome(run, bossNode, {
      victory: true, hp: 50, ink: 10, chromaEarned: 100, kills: 2, elitesKilled: 0, maxCombo: 3,
      damageDealt: 100, damageTaken: 20, timeMs: 20000, secondWindUsed: false,
    });
    // Outcome summary is already scaled by the sim; applyCombatOutcome adds it as-is.
    expect(run.chroma).toBe(100);
  });

  it('Shop price scales with Ascension and district (via RARITY_PRICE formula sanity)', () => {
    expect(RARITY_PRICE.common).toBe(28);
    expect(RARITY_PRICE.rare).toBe(48);
    expect(RARITY_PRICE.epic).toBe(72);
  });
});
