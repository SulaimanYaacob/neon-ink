import { describe, it, expect } from 'vitest';
import { CombatSim, STEP_MS, emptyFrame, type CombatInit, type InputFrameLike } from '../../src/game/combat';
import type { EnemyType, NodeType } from '../../src/game/map';
import type { StyleId, TagId } from '../../src/game/data';

function makeSim(opts: {
  waves?: EnemyType[][];
  tags?: Record<TagId, number>;
  style?: StyleId;
  hp?: number;
  ink?: number;
  maxHp?: number;
  nodeType?: NodeType;
  district?: 1 | 2 | 3;
  ascension?: number;
  seed?: string;
  secondWindUsed?: boolean;
} = {}): CombatSim {
  const init: CombatInit = {
    loadout: {
      style: opts.style ?? 'street',
      tags: opts.tags ?? {},
      ascension: opts.ascension ?? 0,
      hp: opts.hp ?? 100,
      maxHp: opts.maxHp ?? 100,
      ink: opts.ink ?? 0,
      secondWindUsed: opts.secondWindUsed ?? false,
    },
    waves: opts.waves ?? [['dull']],
    district: opts.district ?? 1,
    nodeType: opts.nodeType ?? 'skirmish',
    seed: opts.seed ?? 'TEST-SEED',
  };
  return new CombatSim(init);
}

function run(sim: CombatSim, ms: number, input: Partial<InputFrameLike> = {}, every?: (step: number) => Partial<InputFrameLike> | void): void {
  const steps = Math.round(ms / STEP_MS);
  for (let i = 0; i < steps; i++) {
    const extra = every ? every(i) ?? {} : {};
    sim.stepFixed({ ...emptyFrame(), ...input, ...extra });
    if (sim.readyToFinish) break;
  }
}

/** Advance until every currently entering enemy has arrived and become active. */
function waitForSpawns(sim: CombatSim): void {
  let guard = 0;
  while (sim.enemies.some((e) => e.state === 'spawn') && guard++ < 320) sim.stepFixed(emptyFrame());
  run(sim, 40);
}

/** Put every living enemy next to the player so combat tests are not positioning tests. */
function stackEnemies(sim: CombatSim, dx = 52): void {
  let i = 0;
  for (const e of sim.enemies) {
    if (e.dead) continue;
    e.x = sim.player.x + dx + (i % 2) * 8;
    e.y = sim.player.y;
    e.facing = -1;
    i++;
  }
}

describe('CombatSim core', () => {
  it('stages wave 0 off-screen, shows side-lane warnings, then runs enemies in to become active', () => {
    const sim = makeSim({ waves: [['dull', 'rusher']] });
    expect(sim.enemies.length).toBe(2);
    expect(sim.enemies.every((e) => e.state === 'spawn')).toBe(true);
    // Staged outside the 1280 stage on left/right lanes with countdown warnings.
    expect(sim.enemies.every((e) => e.x < 0 || e.x > 1280)).toBe(true);
    const sides = new Set(sim.enemies.map((e) => e.entry!.side));
    expect(sides.has('left')).toBe(true);
    expect(sides.has('right')).toBe(true);
    expect(sim.debugSnapshot().warnings.length).toBe(2);
    run(sim, 500);
    // First warning is still counting down (800 ms) so nothing is active/hittable yet.
    expect(sim.debugSnapshot().warnings.length).toBeGreaterThanOrEqual(1);
    expect(sim.enemies.every((e) => e.state === 'spawn')).toBe(true);
    // First enemy starts its visible run-in while the second is still warning.
    run(sim, 500);
    expect(sim.enemies.some((e) => e.entry?.entering)).toBe(true);
    waitForSpawns(sim);
    expect(sim.enemies.every((e) => e.state !== 'spawn')).toBe(true);
    expect(sim.debugSnapshot().warnings.length).toBe(0);
    expect(sim.enemies.every((e) => e.x >= 62 && e.x <= 1218)).toBe(true);
  });

  it('3-hit combo chains, deals expected damage, awards Ink and launches on finisher', () => {
    // Regular enemies keep responsive hitstun; give this Dull extra HP so it survives the full combo.
    const sim = makeSim({ waves: [['dull']] });
    waitForSpawns(sim);
    const enemy = sim.enemies[0]!;
    enemy.maxHp = 200; enemy.hp = 200;
    // prevent enemy from acting / moving away
    enemy.ai.cooldownMs = 99999;
    enemy.x = sim.player.x + 58;
    enemy.y = sim.player.y;
    enemy.state = 'idle';
    enemy.armor = false;
    // remove token and stop AI movement from drifting too far: refresh position before each hit
    const inputFrame = (attack: boolean): InputFrameLike => ({ ...emptyFrame(), attack });
    let hpBefore = enemy.hp;
    // Jab
    enemy.x = sim.player.x + 58; enemy.y = sim.player.y;
    sim.stepFixed(inputFrame(true));
    // wait through startup+active
    for (let i = 0; i < 14; i++) sim.stepFixed(inputFrame(false));
    expect(sim.debugSnapshot().player.attack).toBe('jab');
    expect(enemy.hp).toBeLessThan(hpBefore);
    const afterJab = enemy.hp;
    expect(Math.round(hpBefore - afterJab)).toBe(6);
    expect(sim.comboCount).toBe(1);

    // Chain into cross: press during recovery
    enemy.x = sim.player.x + 58; enemy.y = sim.player.y; enemy.armor = false; enemy.state = 'idle'; enemy.ai.cooldownMs = 99999;
    sim.stepFixed(inputFrame(true));
    for (let i = 0; i < 22; i++) {
      // keep enemy in range (hitstun knockback would otherwise move it)
      enemy.x = sim.player.x + 58; enemy.y = sim.player.y;
      sim.stepFixed(inputFrame(false));
      if (sim.debugSnapshot().player.attack === 'cross') break;
    }
    expect(sim.debugSnapshot().player.attack).toBe('cross');
    // Wait until cross active lands
    for (let i = 0; i < 20; i++) {
      enemy.x = sim.player.x + 58; enemy.y = sim.player.y; enemy.armor = false; enemy.state = 'idle'; enemy.ai.cooldownMs = 99999;
      sim.stepFixed(inputFrame(false));
    }
    const afterCross = enemy.hp;
    expect(Math.round(afterJab - afterCross)).toBe(8);

    // Chain into finisher
    enemy.x = sim.player.x + 58; enemy.y = sim.player.y; enemy.armor = false; enemy.state = 'idle'; enemy.ai.cooldownMs = 99999;
    sim.stepFixed(inputFrame(true));
    for (let i = 0; i < 30; i++) {
      enemy.x = sim.player.x + 58; enemy.y = sim.player.y; enemy.armor = false; enemy.ai.cooldownMs = 99999;
      if (sim.debugSnapshot().player.attack === 'finisher') break;
      sim.stepFixed(inputFrame(false));
    }
    expect(sim.debugSnapshot().player.attack).toBe('finisher');
    for (let i = 0; i < 22; i++) {
      enemy.x = sim.player.x + 58; enemy.y = sim.player.y; enemy.armor = false; enemy.ai.cooldownMs = 99999;
      sim.stepFixed(inputFrame(false));
    }
    // finisher launches and applies damage
    expect(enemy.hp).toBeLessThan(afterCross);
    expect(['launched', 'down']).toContain(enemy.state);
    expect(sim.debugSnapshot().player.ink).toBeGreaterThan(0);
    expect(sim.maxComboReached).toBeGreaterThanOrEqual(3);
  });

  it('enemy AI attacks the player and player can lose all HP', () => {
    const sim2 = makeSim({ waves: [['dull']], hp: 9 });
    waitForSpawns(sim2);
    const e = sim2.enemies[0]!;
    e.x = sim2.player.x + 60; e.y = sim2.player.y;
    let sawAttack = false;
    for (let i = 0; i < 700; i++) {
      sim2.stepFixed(emptyFrame());
      if (e.attack) sawAttack = true;
      if (sim2.readyToFinish) break;
    }
    expect(sawAttack).toBe(true);
    expect(sim2.phase).toBe('defeat');
    expect(sim2.readyToFinish).toBe(true);
    const out = sim2.getOutcome();
    expect(out.victory).toBe(false);
    expect(out.hp).toBe(0);
  });

  it('kills a Dull and transitions to victory with correct Chroma bonus', () => {
    const sim = makeSim({ waves: [['dull']] });
    waitForSpawns(sim);
    const e = sim.enemies[0]!;
    e.x = sim.player.x + 52;
    e.y = sim.player.y;
    // 5 jabs worth of damage via direct sim calls is not "real play"; use repeated real attacks.
    // After the room clears, run right through the opened exit gate to finish the stage.
    for (let i = 0; i < 900 && !sim.readyToFinish; i++) {
      const snap = sim.debugSnapshot();
      if (sim.phase === 'victory') {
        sim.stepFixed({ ...emptyFrame(), moveX: 1, moveY: sim.player.y < 580 ? 0.6 : sim.player.y > 600 ? -0.6 : 0 });
        continue;
      }
      let atk = false;
      if (snap.player.state === 'idle' || snap.player.state === 'move') atk = true;
      else if (snap.player.attack === 'jab' && snap.player.attackT > 180) atk = true;
      else if (snap.player.attack === 'cross' && snap.player.attackT > 210) atk = true;
      if (e && !e.dead) {
        // stay close (test focuses on attack resolution, not positioning AI)
        e.x = sim.player.x + Math.min(70, Math.max(48, e.x - sim.player.x));
        e.y = sim.player.y;
      }
      sim.stepFixed({ ...emptyFrame(), attack: atk });
      // if enemy is about to attack and kill us, don't let AI act: keep it stunned by hits naturally
      if (e && !e.dead && e.hp > 0) e.ai.cooldownMs = Math.max(e.ai.cooldownMs, 20000);
    }
    expect(sim.phase).toBe('victory');
    expect(sim.readyToFinish).toBe(true);
    const out = sim.getOutcome();
    expect(out.victory).toBe(true);
    expect(out.kills).toBe(1);
    expect(out.chromaEarned).toBe(10); // 2 kill + 8 clear bonus
    expect(out.maxCombo).toBeGreaterThanOrEqual(3);
    expect(sim.takeEvents().some((ev) => ev.type === 'roomClear')).toBe(true);
  });

  it('two-wave encounter spawns the second wave after the first is cleared', () => {
    const sim = makeSim({ waves: [['dull'], ['rusher']] });
    waitForSpawns(sim);
    const e = sim.enemies[0]!;
    (sim as any).hitEnemy(e, 999, { sourceKind: 'burst', dir: 1 });
    expect(e.dead).toBe(true);
    run(sim, 1000);
    const alive = sim.enemies.filter((x) => !x.dead);
    expect(alive.length).toBe(1);
    expect(alive[0]!.kind).toBe('rusher');
    expect(sim.waveIndex).toBe(1);
    // second wave starts in side-lane warning state, then runs in
    expect(alive[0]!.state).toBe('spawn');
    waitForSpawns(sim);
    expect(alive[0]!.state).not.toBe('spawn');
  });

  it('LF2 command: Defend + Attack (neutral) fires Ink Burst for 35 MP, is invulnerable during startup, hits all nearby enemies', () => {
    const sim = makeSim({ waves: [['gilded', 'dull']], ink: 100 });
    waitForSpawns(sim);
    const [g1, g2] = sim.enemies;
    g1!.x = sim.player.x + 70; g1!.y = sim.player.y;
    g2!.x = sim.player.x - 80; g2!.y = sim.player.y;
    g1!.ai.cooldownMs = 9999; g2!.ai.cooldownMs = 9999;
    const hp1 = g1!.hp, hp2 = g2!.hp;
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true });
    expect(sim.debugSnapshot().player.ink).toBe(65);
    expect(sim.debugSnapshot().player.attack).toBe('burst');
    // invulnerable while winding up / active
    expect((sim as any).hitPlayer(50, g1, {})).toBe(false);
    run(sim, 700);
    expect(g1!.hp).toBeLessThan(hp1);
    expect(g2!.hp).toBeLessThan(hp2);
    // MP slowly regenerates after the 35 MP cost (no melee hit MP from a burst).
    expect(sim.debugSnapshot().player.ink).toBeGreaterThan(65);
    expect(sim.debugSnapshot().player.ink).toBeLessThan(70);
  });

  it('Second Wind survives one lethal hit and sets the used flag', () => {
    const sim = makeSim({ tags: { second_wind: 1 }, hp: 100 });
    waitForSpawns(sim);
    const e = sim.enemies[0]!;
    (sim as any).hitPlayer(999, e, {});
    expect(sim.player.dead).toBe(false);
    expect(sim.player.hp).toBe(30);
    expect(sim.player.invulnMs).toBeGreaterThan(1000);
    expect(sim.secondWindUsed).toBe(true);
    // invulnerable right now
    expect((sim as any).hitPlayer(999, e, {})).toBe(false);
    // after invulnerability expires, next lethal kills
    run(sim, 1600);
    const alive = sim.enemies[0]!;
    alive.armor = false;
    (sim as any).hitPlayer(999, alive, {});
    expect(sim.player.dead).toBe(true);
    expect(sim.phase).toBe('defeat');
  });

  it('Tough Hide reduces damage, Paint Blood retaliates', () => {
    const sim = makeSim({ tags: { tough_hide: 2, paint_blood: 2 }, waves: [['gilded']] });
    waitForSpawns(sim);
    const e = sim.enemies[0]!;
    e.armor = false;
    const before = e.hp;
    (sim as any).hitPlayer(20, e, {});
    // 20 * (1 - 0.2) = 16
    expect(sim.player.hp).toBe(84);
    // paint blood 6 * 2 = 12
    expect(e.hp).toBe(before - 12);
  });

  it('rolls out tag effects: Echo Jab, Aftershock, Splat Dash, Phantom Mark', () => {
    // Echo Jab
    const sim = makeSim({ waves: [['gilded']], tags: { echo_jab: 1 } });
    waitForSpawns(sim);
    const e = sim.enemies[0]!;
    e.ai.cooldownMs = 99999; e.armor = false;
    // Out of melee reach, in the path of the Echo Jab wave
    e.x = sim.player.x + 225; e.y = sim.player.y;
    const hpBefore = e.hp;
    sim.stepFixed({ ...emptyFrame(), attack: true });
    for (let i = 0; i < 14; i++) { e.ai.cooldownMs = 99999; sim.stepFixed(emptyFrame()); }
    expect(sim.projectiles.length).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < 40; i++) {
      e.ai.cooldownMs = 99999; e.x = sim.player.x + 225; e.y = sim.player.y;
      sim.stepFixed(emptyFrame());
    }
    // jab whiffed; wave hit for 50% of jab (3 damage)
    expect(e.hp).toBe(hpBefore - 3);

    // Aftershock: finisher shockwave hits an enemy behind the player
    const sim2 = makeSim({ waves: [['gilded', 'gilded']], tags: { aftershock: 1 } });
    waitForSpawns(sim2);
    const [a, b] = sim2.enemies;
    a!.x = sim2.player.x + 58; a!.y = sim2.player.y; a!.ai.cooldownMs = 99999; a!.armor = false;
    b!.x = sim2.player.x - 90; b!.y = sim2.player.y; b!.ai.cooldownMs = 99999; b!.armor = false;
    const bHp = b!.hp;
    sim2.takeEvents();
    (sim2 as any).startPlayerAttack('finisher', 2, emptyFrame());
    for (let i = 0; i < 14; i++) {
      a!.ai.cooldownMs = 99999; b!.ai.cooldownMs = 99999;
      sim2.stepFixed(emptyFrame());
    }
    expect(b!.hp).toBeLessThan(bHp);
    expect(sim2.takeEvents().some((ev) => ev.type === 'shockwave')).toBe(true);

    // Splat Dash (now triggers from Evade Roll: Defend + Jump)
    const sim3 = makeSim({ waves: [['gilded']], tags: { splat_dash: 2 } });
    waitForSpawns(sim3);
    const c = sim3.enemies[0]!;
    c.ai.cooldownMs = 99999; c.x = sim3.player.x + 80; c.y = sim3.player.y;
    sim3.stepFixed({ ...emptyFrame(), defend: true, jump: true });
    expect(sim3.blasts.length).toBe(1);
    // move enemy onto the puddle and wait for explosion
    c.x = sim3.player.x + 5; c.y = sim3.player.y; c.armor = false; c.ai.cooldownMs = 99999;
    const before = c.hp;
    for (let i = 0; i < 40; i++) { c.ai.cooldownMs = 99999; sim3.stepFixed(emptyFrame()); }
    expect(c.hp).toBeLessThan(before);

    // Phantom Mark: rolling through an enemy marks it; next hit deals 1.5x and grants MP
    const sim4 = makeSim({ waves: [['gilded']], tags: { phantom_mark: 1 } });
    waitForSpawns(sim4);
    const d = sim4.enemies[0]!;
    d.ai.cooldownMs = 99999; d.x = sim4.player.x + 90; d.y = sim4.player.y;
    sim4.stepFixed({ ...emptyFrame(), defend: true, jump: true, moveX: 1 });
    run(sim4, 220);
    expect(d.markedMs).toBeGreaterThan(0);
    d.armor = false; d.ai.cooldownMs = 99999;
    const inkBefore = sim4.player.ink;
    (sim4 as any).hitEnemy(d, 10, { sourceKind: 'jab', dir: 1 });
    // 10 * 1.5 = 15 and +10 Ink (plus base ink)
    expect(d.maxHp - d.hp).toBe(15);
    expect(sim4.player.ink - inkBefore).toBeGreaterThanOrEqual(10);
  });

  it('derived style stats: Flow runs faster and jumps higher; Ink starts rooms with more MP and bigger Burst; roll tags', () => {
    const street = makeSim();
    const flow = makeSim({ style: 'flow', hp: 90, maxHp: 90 });
    const ink = makeSim({ style: 'ink' });
    expect(flow.rollCooldownMs()).toBe(315);
    expect((flow as any).runSpeed()).toBeGreaterThan((street as any).runSpeed());
    expect((flow as any).doubleJumpVz()).toBeGreaterThan((street as any).doubleJumpVz());
    expect(flow.specialCost('rising_ink')).toBe(24);
    expect(ink.player.ink).toBe(25);
    expect(ink.getBurstDamage()).toBeCloseTo(20 * 1.15, 5);
    expect(ink.burstRadius()).toBeCloseTo(150 * 1.12, 5);
    expect(street.player.ink).toBe(0);
    expect(street.getBurstDamage()).toBe(20);
    expect(street.burstRadius()).toBe(150);
    // Double Step removes the Evade Roll cooldown; Slick Steps reduces it.
    const rollTags = makeSim({ tags: { double_step: 1, slick_steps: 2 } });
    expect(rollTags.rollCooldownMs()).toBe(0);
    expect(makeSim({ tags: { slick_steps: 2 } }).rollCooldownMs()).toBe(252);
  });

  it('Ink Burst tag hooks: Lingering Color zone, Chromatic Echo bolts, Vampiric Ink heal', () => {
    const sim = makeSim({
      waves: [['gilded', 'gilded']], tags: { lingering_color: 1, chromatic_echo: 1, vampiric_ink: 1 },
      style: 'ink', ink: 100, hp: 60,
    });
    waitForSpawns(sim);
    const [a, b] = sim.enemies;
    a!.x = sim.player.x + 70; a!.y = sim.player.y; b!.x = sim.player.x - 70; b!.y = sim.player.y;
    a!.armor = false; b!.armor = false;
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true });
    run(sim, 330); // burst executes at 130ms; result observed after hitstop
    expect(sim.zones.length).toBe(1);
    expect(sim.projectiles.filter((p) => p.kind === 'bolt').length).toBe(8);
    expect(sim.player.hp).toBeGreaterThan(60);
  });

  it('boss enters phase 2 at half HP, becomes briefly invulnerable, summons adds and eventually can be defeated', () => {
    const sim = makeSim({ waves: [['curator']], district: 3, nodeType: 'boss', seed: 'BOSS-TEST' });
    waitForSpawns(sim);
    const boss = sim.enemies[0]!;
    expect(boss.isBoss).toBe(true);
    const half = boss.maxHp / 2;
    // deal just enough to cross half
    (sim as any).hitEnemy(boss, boss.hp - half + 1, { sourceKind: 'burst', dir: 1 });
    expect(boss.ai.boss!.phase).toBe(2);
    expect(boss.state).toBe('phase');
    const adds = sim.enemies.filter((e) => e.kind === 'dull' && !e.dead);
    expect(adds.length).toBe(2);
    // invulnerable during roar
    const hpNow = boss.hp;
    expect((sim as any).hitEnemy(boss, 50, { sourceKind: 'finisher', dir: 1 })).toBe(0);
    expect(boss.hp).toBe(hpNow);
    // finish boss
    run(sim, 1000);
    (sim as any).hitEnemy(boss, 99999, { sourceKind: 'burst', dir: 1 });
    expect(boss.dead).toBe(true);
    expect(sim.phase).toBe('victory');
    expect(sim.enemies.filter((e) => e.kind === 'dull' && !e.dead).length).toBe(0);
    run(sim, 1500);
    expect(sim.phase).toBe('victory');
    // Victory no longer auto-finishes: run through the right-hand exit gate.
    expect(sim.readyToFinish).toBe(false);
    for (let i = 0; i < 400 && !sim.readyToFinish; i++) {
      sim.stepFixed({ ...emptyFrame(), moveX: 1, moveY: sim.player.y < 580 ? 0.6 : sim.player.y > 600 ? -0.6 : 0 });
    }
    expect(sim.exitReached).toBe(true);
    expect(sim.readyToFinish).toBe(true);
    const out = sim.getOutcome();
    expect(out.victory).toBe(true);
    expect(out.kills).toBe(3); // boss + 2 adds
    expect(out.chromaEarned).toBeGreaterThan(0);
  });
});
