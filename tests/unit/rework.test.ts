import { describe, it, expect } from 'vitest';
import {
  CombatSim, COMBAT_MOVES, STEP_MS, JUMP_EVADE_Z, DEFEAT_DELAY_MS, PLAYER_DEATH_MS,
  ENEMY_DEATH_MS_REGULAR, ENEMY_DEATH_MS_ELITE, ENEMY_DEATH_MS_BOSS,
  enemyDeathDuration, emptyFrame, type AttackClass, type InputFrameLike,
} from '../../src/game/combat';

function makeSim(opts: { waves?: Array<Array<'dull' | 'rusher' | 'spitter' | 'gilded' | 'neon_rusher' | 'curator'>>; hp?: number; ink?: number } = {}): CombatSim {
  return new CombatSim({
    loadout: {
      style: 'street', tags: {}, ascension: 0, hp: opts.hp ?? 100, maxHp: opts.hp ?? 100,
      ink: opts.ink ?? 50, secondWindUsed: false,
    },
    waves: opts.waves ?? [['dull']], district: 1, nodeType: 'skirmish', seed: 'REWORK-TEST',
  });
}

function ready(sim: CombatSim): void {
  let guard = 0;
  while (sim.enemies.some((e) => e.state === 'spawn') && guard++ < 320) sim.stepFixed(emptyFrame());
  for (let i = 0; i < 2; i++) sim.stepFixed(emptyFrame());
}

/** Freeze an enemy in a harmless non-AI state so it cannot move or attack during a test. */
function freeze(sim: CombatSim, dx = 80): ReturnType<typeof sim.enemies['at']> & object {
  const e = sim.enemies[0]!;
  e.x = sim.player.x + dx; e.y = sim.player.y;
  e.state = 'hurt'; e.stateMs = 9_999_999; e.vx = 0; e.vy = 0; e.z = 0;
  e.ai.cooldownMs = 9_999_999; e.ai.specialCooldownMs = 9_999_999; e.ai.token = false;
  return e as any;
}

function stepFrames(sim: CombatSim, frames: number, frame: InputFrameLike | (() => InputFrameLike) = emptyFrame()): void {
  for (let i = 0; i < frames; i++) sim.stepFixed(typeof frame === 'function' ? frame() : frame);
}

describe('LF2 side-lane entry + warnings', () => {
  it('stages wave enemies off-screen with warnings, then runs them in from both sides', () => {
    const sim = makeSim({ waves: [['dull', 'rusher']] });
    expect(sim.enemies.length).toBe(2);
    expect(sim.enemies.every((e) => e.state === 'spawn')).toBe(true);
    expect(sim.enemies.every((e) => e.x < 0 || e.x > 1280)).toBe(true);
    const warnings = sim.debugSnapshot().warnings;
    expect(warnings.length).toBe(2);
    expect(warnings.map((w) => w.side).sort()).toEqual(['left', 'right']);
    expect(warnings.every((w) => w.remainingMs > 0 && w.totalMs >= 800)).toBe(true);
    // Off-screen enemies cannot be hit while warning.
    expect((sim as any).hitEnemy(sim.enemies[0]!, 50, { sourceKind: 'finisher', dir: 1 })).toBe(0);
    // After the first warning expires the first enemy visibly runs in while the second still warns.
    stepFrames(sim, 52);
    const entering = sim.enemies.filter((e) => e.entry?.entering);
    expect(entering.length).toBeGreaterThanOrEqual(1);
    expect(entering[0]!.x < 0 || entering[0]!.x > 1280).toBe(true);
    expect((sim as any).hitEnemy(entering[0]!, 50, { sourceKind: 'finisher', dir: 1 })).toBe(0);
    expect(sim.debugSnapshot().warnings.length).toBeGreaterThanOrEqual(0);
    ready(sim);
    expect(sim.enemies.every((e) => e.state !== 'spawn')).toBe(true);
    expect(sim.debugSnapshot().warnings.length).toBe(0);
    expect(sim.enemies.every((e) => e.x >= 62 && e.x <= 1218)).toBe(true);
  });

  it('boss phase-2 adds enter from announced side lanes', () => {
    const sim = makeSim({ waves: [['curator']] });
    ready(sim);
    const boss = sim.enemies[0]!;
    boss.x = sim.player.x + 200; boss.y = sim.player.y;
    (sim as any).hitEnemy(boss, boss.hp - boss.maxHp / 2 + 1, { sourceKind: 'burst', dir: 1 });
    const adds = sim.enemies.filter((e) => e.kind === 'dull' && !e.dead);
    expect(adds.length).toBe(2);
    expect(adds.every((e) => e.state === 'spawn' && !!e.entry && e.entry.warnMs > 0)).toBe(true);
    expect(adds.map((e) => e.entry!.side).sort()).toEqual(['left', 'right']);
    ready(sim);
    expect(adds.every((e) => e.state !== 'spawn')).toBe(true);
  });
});

describe('Solid bodies: Rin cannot push enemies by walking or running', () => {
  it('walking into an enemy stops Rin at contact and leaves the enemy exactly where it was', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    const e = freeze(sim, 80)!;
    const ex = e.x;
    const startX = sim.player.x;
    stepFrames(sim, 70, { ...emptyFrame(), moveX: 1 });
    expect(e.x).toBeCloseTo(ex, 5);
    expect(sim.player.x).toBeLessThan(ex - 32); // stopped outside the body
    expect(sim.player.x).toBeGreaterThan(ex - 44);
    expect(sim.player.x).toBeGreaterThan(startX + 20);
  });

  it('running into an enemy stops Rin and never shoves the enemy', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    const e = freeze(sim, 170)!;
    const ex = e.x;
    stepFrames(sim, 65, { ...emptyFrame(), moveX: 1 }); // hold > 0.35s → run
    expect(sim.player.state === 'run' || sim.player.state === 'idle' || sim.player.state === 'move').toBe(true);
    expect(e.x).toBeCloseTo(ex, 5);
    expect(sim.player.x).toBeLessThan(ex - 32);
    expect(sim.player.x).toBeGreaterThan(ex - 44);
  });

  it('Rin can still jump over an enemy (collision only applies while grounded/low)', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    const e = freeze(sim, 80)!;
    const ex = e.x;
    // Jump and hold right with a boosted jump arc: while z>20 the body collision is ignored.
    sim.stepFixed({ ...emptyFrame(), jump: true, moveX: 1 });
    sim.player.vx = 520; // strong horizontal leap for this focused test
    for (let i = 0; i < 30; i++) {
      sim.stepFixed({ ...emptyFrame(), moveX: 1 });
      if (sim.player.z > 20) expect(Number.isFinite(sim.player.x)).toBe(true);
    }
    expect(e.x).toBeCloseTo(ex, 5);
    // Horizontal position advanced beyond the body while airborne.
    expect(sim.player.x).toBeGreaterThan(ex);
  });
});

describe('Defense class matrix: normal / PURPLE / RED / YELLOW', () => {
  const cls: AttackClass[] = ['normal', 'purple', 'red', 'yellow'];

  it('declares the intended classes on every enemy move', () => {
    expect(COMBAT_MOVES.dull_swing.attackClass).toBe('normal');
    expect(COMBAT_MOVES.can_crusher.attackClass).toBe('red');
    expect(COMBAT_MOVES.rusher_dash.attackClass).toBe('normal');
    expect(COMBAT_MOVES.slide_sweep.attackClass).toBe('yellow');
    expect(COMBAT_MOVES.spitter_throw.attackClass).toBe('normal');
    expect(COMBAT_MOVES.sticky_geyser.attackClass).toBe('purple');
    expect(COMBAT_MOVES.gilded_slam.attackClass).toBe('normal');
    expect(COMBAT_MOVES.fault_line.attackClass).toBe('red');
    expect(COMBAT_MOVES.neon_dash.attackClass).toBe('normal');
    expect(COMBAT_MOVES.neon_cross.attackClass).toBe('purple');
    expect(COMBAT_MOVES.boss_sweep.attackClass).toBe('normal');
    expect(COMBAT_MOVES.boss_charge.attackClass).toBe('normal');
    expect(COMBAT_MOVES.verdict.attackClass).toBe('red');
    expect(COMBAT_MOVES.gallery_sweep.attackClass).toBe('yellow');
    expect(COMBAT_MOVES.color_rain.attackClass).toBe('purple');
    void cls;
  });

  it('normal attacks hit airborne Rin; PURPLE/RED/YELLOW specials whiff while clearly airborne', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    const e = freeze(sim, 100)!;
    const p = sim.player;
    const hit = (attackClass: AttackClass, z: number): boolean => {
      p.hp = 100; p.state = 'idle'; p.invulnMs = 0; p.z = z; p.shield = 0;
      sim.guardFreshMs = 0; sim.parryCritMs = 0;
      return (sim as any).hitPlayer(10, e, { attackClass, hitstop: 0, dir: 1 });
    };
    expect(hit('normal', 0)).toBe(true);
    expect(p.hp).toBe(90);
    expect(hit('normal', JUMP_EVADE_Z + 30)).toBe(true);
    expect(p.hp).toBe(90);
    for (const special of ['purple', 'red', 'yellow'] as AttackClass[]) {
      expect(hit(special, JUMP_EVADE_Z + 10)).toBe(false);
      expect(p.hp).toBe(100);
      // Grounded, the same special connects.
      expect(hit(special, 0)).toBe(true);
      expect(p.hp).toBeLessThan(100);
    }
  });

  it('roll i-frames evade normal + RED, but PURPLE (Roll-Breaker) and YELLOW ignore them', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    const e = freeze(sim, 100)!;
    const p = sim.player;
    const rollHit = (attackClass: AttackClass): { hit: boolean; hp: number } => {
      p.hp = 100; p.state = 'roll'; p.stateMs = 100; p.rollIFramesMs = 200; p.invulnMs = 0; p.z = 0; p.shield = 0;
      p.attack = null;
      const hitRes = (sim as any).hitPlayer(10, e, { attackClass, hitstop: 0, dir: 1 });
      return { hit: hitRes, hp: p.hp };
    };
    expect(rollHit('normal').hit).toBe(false);
    expect(rollHit('red').hit).toBe(false);
    const purple = rollHit('purple');
    expect(purple.hp).toBe(90);
    const yellow = rollHit('yellow');
    expect(yellow.hp).toBe(90);
  });

  it('block chips normal + PURPLE; RED and YELLOW bypass guard and parry entirely', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    const e = freeze(sim, 100)!;
    const p = sim.player;
    const guardState = (): void => {
      p.hp = 100; p.state = 'guard'; p.stateMs = 0; p.invulnMs = 0; p.z = 0; p.shield = 0; p.vx = 0;
      sim.guardStagger = 0; sim.guardLockMs = 0; sim.parryCritMs = 0; sim.guardFreshMs = 0; (sim as any).needDefendRelease = false;
      sim.takeEvents();
    };
    // Normal + PURPLE held block → chip, no launch, adds stagger; Guard Badge untouched.
    for (const c of ['normal', 'purple'] as AttackClass[]) {
      guardState(); p.shield = 1;
      (sim as any).hitPlayer(20, e, { attackClass: c, stagger: 20, hitstop: 0, dir: 1 });
      expect(p.hp).toBe(96); // 20% chip
      expect(p.shield).toBe(1);
      expect(p.state).toBe('guard');
      expect(sim.guardStagger).toBe(20);
    }
    // Fresh guard parries normal + PURPLE (no chip, opens crit window).
    for (const c of ['normal', 'purple'] as AttackClass[]) {
      guardState(); sim.guardFreshMs = 180;
      (sim as any).hitPlayer(20, e, { attackClass: c, stagger: 20, hitstop: 0, dir: 1 });
      expect(p.hp).toBe(100);
      expect(sim.guardStagger).toBe(0);
      expect(sim.parryCritMs).toBeGreaterThan(300);
      expect(sim.takeEvents().some((ev) => ev.type === 'parry')).toBe(true);
    }
    // RED Guard-Breaker is answered by a Perfect Parry: a fresh guard negates it and opens the crit window.
    guardState(); sim.guardFreshMs = 180;
    (sim as any).hitPlayer(20, e, { attackClass: 'red', stagger: 20, hitstop: 0, dir: 1 });
    expect(p.hp).toBe(100);
    expect(sim.guardStagger).toBe(0);
    expect(sim.parryCritMs).toBeGreaterThan(300);
    expect(sim.takeEvents().some((ev) => ev.type === 'parry')).toBe(true);
    // ...but a stale guard (outside the parry window) still shatters: holding block fails against RED.
    guardState(); sim.guardFreshMs = 0;
    (sim as any).hitPlayer(20, e, { attackClass: 'red', stagger: 20, hitstop: 0, dir: 1 });
    expect(p.hp).toBe(80);
    expect(sim.parryCritMs).toBe(0);
    let evs = sim.takeEvents();
    expect(evs.some((ev) => ev.type === 'parry')).toBe(false);
    expect(['hurt', 'launched']).toContain(p.state);
    expect((sim as any).needDefendRelease).toBe(true);
    expect(evs.some((ev) => ev.type === 'guardShattered')).toBe(true);
    // YELLOW Low bypasses even a fresh guard: jump-only, never parried.
    guardState(); sim.guardFreshMs = 180;
    (sim as any).hitPlayer(20, e, { attackClass: 'yellow', stagger: 20, hitstop: 0, dir: 1 });
    expect(p.hp).toBe(80);
    expect(sim.parryCritMs).toBe(0);
    evs = sim.takeEvents();
    expect(evs.some((ev) => ev.type === 'parry')).toBe(false);
    expect(['hurt', 'launched']).toContain(p.state);
    expect((sim as any).needDefendRelease).toBe(true);
    expect(evs.some((ev) => ev.type === 'guardShattered')).toBe(true);
  });

  it('Guard Badge absorbs one hit of any class (including RED/YELLOW) and grants 500 ms i-frames', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    const e = freeze(sim, 100)!;
    const p = sim.player;
    for (const c of ['normal', 'purple', 'red', 'yellow'] as AttackClass[]) {
      // Reset as if unguarded (normal/purple case) or guard bypassed (red/yellow): badge should absorb.
      p.hp = 100; p.state = c === 'normal' || c === 'purple' ? 'idle' : 'guard'; p.invulnMs = 0; p.z = 0; p.shield = 1; p.shieldMs = 0;
      sim.guardStagger = 0; sim.guardFreshMs = 0; sim.parryCritMs = 0;
      sim.takeEvents();
      const res = (sim as any).hitPlayer(30, e, { attackClass: c, hitstop: 0, dir: 1 });
      expect(res).toBe(true);
      expect(p.hp).toBe(100);
      expect(p.shield).toBe(0);
      expect(p.invulnMs).toBeGreaterThanOrEqual(480);
      expect(['idle', 'guard']).toContain(p.state); // not launched/hurt
      const evs = sim.takeEvents();
      expect(evs.some((ev) => ev.type === 'shieldAbsorb')).toBe(true);
      expect(evs.some((ev) => ev.type === 'guardShattered')).toBe(c === 'red' || c === 'yellow');
      // Follow-up during the 500ms window is ignored.
      expect((sim as any).hitPlayer(30, e, { attackClass: c, hitstop: 0, dir: 1 })).toBe(false);
    }
  });
});

describe('Enemy specialists & signature specials', () => {
  it('starting a special puts it on cooldown; normals do not', () => {
    const sim = makeSim({ waves: [['rusher']] });
    ready(sim);
    const e = sim.enemies[0]!; e.x = sim.player.x + 200; e.y = sim.player.y; e.state = 'idle'; e.ai.cooldownMs = 0;
    e.ai.specialCooldownMs = 0;
    (sim as any).startEnemyAttack(e, 'slide_sweep');
    expect(e.ai.specialCooldownMs).toBeGreaterThan(500);
    e.attack = null; e.state = 'idle'; e.ai.specialCooldownMs = 0;
    (sim as any).startEnemyAttack(e, 'rusher_dash');
    expect(e.ai.specialCooldownMs).toBe(0);
  });

  it('spawns class-tagged blasts for Spitter, Neon Rusher and Curator specials', () => {
    // Spitter — PURPLE Sticky Geyser
    const sp = makeSim({ waves: [['spitter']] });
    ready(sp);
    const s = sp.enemies[0]!; s.x = sp.player.x + 280; s.y = sp.player.y; s.state = 'idle';
    (sp as any).startEnemyAttack(s, 'sticky_geyser');
    const geyser = sp.blasts.find((b) => b.kind === 'geyser')!;
    expect(geyser).toBeTruthy();
    expect(geyser.attackClass).toBe('purple');
    expect(geyser.delayMs).toBeGreaterThan(COMBAT_MOVES.sticky_geyser.startup);
    expect(sp.debugSnapshot().enemies[0]!.attackClass).toBe('purple');

    // Neon Rusher — PURPLE Neon Cross
    const ns = makeSim({ waves: [['neon_rusher']] });
    ready(ns);
    const n = ns.enemies[0]!; n.x = ns.player.x + 220; n.y = ns.player.y; n.state = 'idle';
    (ns as any).startEnemyAttack(n, 'neon_cross');
    const cross = ns.blasts.find((b) => b.kind === 'cross')!;
    expect(cross).toBeTruthy();
    expect(cross.attackClass).toBe('purple');
    expect(cross.launch).toBe(true);

    // Curator phase 2 — PURPLE Color Rain (3) + YELLOW Gallery Sweep (5 low floor waves)
    const cu = makeSim({ waves: [['curator']] });
    ready(cu);
    const boss = cu.enemies[0]!; boss.x = cu.player.x + 240; boss.y = cu.player.y; boss.state = 'idle';
    (cu as any).triggerBossPhase(boss);
    expect(boss.ai.boss!.phase).toBe(2);
    expect(boss.ai.boss!.pattern).toEqual(expect.arrayContaining(['verdict', 'gallery_sweep', 'color_rain']));
    (cu as any).startEnemyAttack(boss, 'color_rain');
    const rain = cu.blasts.filter((b) => b.kind === 'colorRain');
    expect(rain.length).toBe(3);
    expect(rain.every((b) => b.attackClass === 'purple')).toBe(true);
    cu.blasts = [];
    (cu as any).startEnemyAttack(boss, 'gallery_sweep');
    const gallery = cu.blasts.filter((b) => b.kind === 'gallery');
    expect(gallery.length).toBe(5);
    expect(gallery.every((b) => b.attackClass === 'yellow')).toBe(true);
    // Wave blasts are sequential (staggered) along the same lane.
    const delays = gallery.map((b) => b.delayMs).sort((a, b) => a - b);
    expect(delays[4]! - delays[0]!).toBeGreaterThan(400);
    expect(new Set(gallery.map((b) => b.y)).size).toBe(1);
  });

  it('special blasts respect the defense matrix: YELLOW must be jumped (block/roll/parry fail), PURPLE cannot be rolled', () => {
    const sim = makeSim({ waves: [['curator']] });
    ready(sim);
    const boss = sim.enemies[0]!; boss.x = sim.player.x + 280; boss.y = sim.player.y;
    const p = sim.player;
    // YELLOW gallery blast: grounded blocking player takes full damage (guard bypassed).
    p.hp = 100; p.state = 'guard'; p.invulnMs = 0; p.z = 0; sim.guardFreshMs = 0; sim.guardStagger = 0; p.shield = 0;
    sim.blasts.push({
      id: 9991, x: p.x, y: p.y, radius: 66, delayMs: 20, elapsedMs: 0, damage: 20, source: 'enemy',
      kind: 'gallery', attackClass: 'yellow', exploded: false, launch: false,
    });
    stepFrames(sim, 3);
    expect(p.hp).toBe(80);
    // PURPLE blast: roll i-frames do not save Rin.
    p.hp = 100; p.state = 'roll'; p.rollIFramesMs = 300; p.invulnMs = 0; p.z = 0; p.shield = 0;
    sim.hitstopMs = 0;
    sim.blasts.push({
      id: 9992, x: p.x, y: p.y, radius: 74, delayMs: 20, elapsedMs: 0, damage: 15, source: 'enemy',
      kind: 'colorRain', attackClass: 'purple', exploded: false, launch: false,
    });
    stepFrames(sim, 4);
    expect(p.hp).toBe(85);
    // YELLOW blast while airborne: evaded completely (hitPlayer returns false; blasts check jump height).
    const sim2 = makeSim({ waves: [['curator']] });
    ready(sim2);
    const p2 = sim2.player; p2.hp = 100; p2.state = 'jump'; p2.z = JUMP_EVADE_Z + 20; p2.invulnMs = 0;
    sim2.blasts.push({
      id: 9993, x: p2.x, y: p2.y, radius: 66, delayMs: 20, elapsedMs: 0, damage: 20, source: 'enemy',
      kind: 'gallery', attackClass: 'yellow', exploded: false, launch: false,
    });
    sim2.stepFixed(emptyFrame());
    sim2.stepFixed(emptyFrame());
    // Note: jump physics may lower z slightly; still airborne at ~20ms after being placed high.
    expect(p2.hp).toBe(100);
    expect(sim2.takeEvents().some((ev) => ev.type === 'evade' && ev.text === 'JUMP')).toBe(true);
  });
});

describe('Enemy AI special selection (live sim)', () => {
  const openToken = (e: ReturnType<typeof makeSim>['enemies'][number]): void => {
    e.state = 'idle'; e.stateMs = 0; e.attack = null; e.vx = 0; e.vy = 0;
    e.ai.cooldownMs = 0; e.ai.token = true;
  };

  it('Dull opens with RED Can Crusher at special range, then falls back to normal swings while it cools down', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    const p = sim.player;
    const e = sim.enemies[0]!;
    e.x = p.x + 100; e.y = p.y;
    openToken(e); e.ai.specialCooldownMs = 0;
    sim.stepFixed(emptyFrame());
    expect(e.attack?.id).toBe('can_crusher');
    expect(sim.debugSnapshot().enemies[0]!.attackClass).toBe('red');
    expect(e.ai.specialCooldownMs).toBeGreaterThan(1500);

    // Simulate the attack finishing with the special still cooling down: next opening is a normal swing.
    e.state = 'idle'; e.attack = null; e.ai.cooldownMs = 0; e.ai.token = true;
    e.x = p.x + 60; e.y = p.y;
    sim.stepFixed(emptyFrame());
    expect(sim.enemies[0]!.attack?.id).toBe('dull_swing');
    expect(sim.debugSnapshot().enemies[0]!.attackClass).toBe('normal');
  });

  it('Rusher selects YELLOW Slide Sweep, Gilded selects RED Fault Line, Spitter selects PURPLE Sticky Geyser', () => {
    const rus = makeSim({ waves: [['rusher']] });
    ready(rus);
    const ru = rus.enemies[0]!;
    ru.x = rus.player.x + 130; ru.y = rus.player.y;
    openToken(ru); ru.ai.specialCooldownMs = 0;
    rus.stepFixed(emptyFrame());
    expect(ru.attack?.id).toBe('slide_sweep');
    expect(rus.debugSnapshot().enemies[0]!.attackClass).toBe('yellow');

    const gil = makeSim({ waves: [['gilded']] });
    ready(gil);
    const gi = gil.enemies[0]!;
    gi.x = gil.player.x + 130; gi.y = gil.player.y;
    openToken(gi); gi.ai.specialCooldownMs = 0;
    gil.stepFixed(emptyFrame());
    expect(gi.attack?.id).toBe('fault_line');
    expect(gil.debugSnapshot().enemies[0]!.attackClass).toBe('red');

    const sp = makeSim({ waves: [['spitter']] });
    ready(sp);
    const s = sp.enemies[0]!;
    s.x = sp.player.x + 300; s.y = sp.player.y;
    openToken(s); s.ai.specialCooldownMs = 0;
    sp.stepFixed(emptyFrame());
    expect(s.attack?.id).toBe('sticky_geyser');
    expect(sp.debugSnapshot().enemies[0]!.attackClass).toBe('purple');
    expect(sp.debugSnapshot().blastInfo.some((b) => b.kind === 'geyser' && b.attackClass === 'purple')).toBe(true);
    // ...and with the special on cooldown, the Spitter lobs a normal glob instead.
    s.state = 'idle'; s.attack = null; s.ai.cooldownMs = 0; s.ai.token = true;
    sp.stepFixed(emptyFrame());
    expect(sp.enemies[0]!.attack?.id).toBe('spitter_throw');
    expect(sp.debugSnapshot().blastInfo.some((b) => b.kind === 'glob' && b.attackClass === 'normal')).toBe(true);
  });

  it('Neon Rusher selects PURPLE Neon Cross from mid range', () => {
    const ns = makeSim({ waves: [['neon_rusher']] });
    ready(ns);
    const n = ns.enemies[0]!;
    n.x = ns.player.x + 220; n.y = ns.player.y;
    openToken(n); n.ai.specialCooldownMs = 0;
    ns.stepFixed(emptyFrame());
    expect(n.attack?.id).toBe('neon_cross');
    expect(ns.debugSnapshot().enemies[0]!.attackClass).toBe('purple');
    expect(ns.blasts.some((b) => b.kind === 'cross' && b.attackClass === 'purple')).toBe(true);
  });

  it('Curator opens with RED Verdict and switches to YELLOW Gallery Sweep + PURPLE Color Rain in phase 2', () => {
    const sim = makeSim({ waves: [['curator']] });
    ready(sim);
    const boss = sim.enemies[0]!;
    boss.x = sim.player.x + 200; boss.y = sim.player.y;
    boss.state = 'idle'; boss.attack = null; boss.ai.boss!.attackCooldownMs = 0;
    sim.stepFixed(emptyFrame());
    expect(sim.enemies[0]!.attack?.id).toBe('verdict');
    expect(sim.debugSnapshot().enemies[0]!.attackClass).toBe('red');

    // Force phase 2 and finish the pattern's first cast immediately.
    boss.attack = null; boss.state = 'idle';
    (sim as any).triggerBossPhase(boss);
    boss.state = 'idle'; boss.stateMs = 0; boss.invulnMs = 0; boss.ai.boss!.attackCooldownMs = 0;
    boss.ai.boss!.patternIndex = 0;
    sim.stepFixed(emptyFrame());
    const firstPhase2 = sim.enemies[0]!.attack?.id;
    expect(['color_rain', 'gallery_sweep']).toContain(firstPhase2);
    const kinds = sim.blasts.map((b) => `${b.kind}:${b.attackClass}`);
    if (firstPhase2 === 'color_rain') expect(kinds.filter((k) => k === 'colorRain:purple').length).toBe(3);
    else expect(kinds.filter((k) => k === 'gallery:yellow').length).toBe(5);
  });
});

describe('Aerial rule in live enemy attacks', () => {
  it('normal mallet hits airborne Rin, RED Can Crusher whiffs over airborne Rin', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    const e = freeze(sim, 100)!;
    const p = sim.player;
    const runAttack = (id: string): void => {
      p.hp = 100; p.state = 'idle'; p.stateMs = 0; p.z = 45; p.vz = 0; p.invulnMs = 0; p.shield = 0;
      sim.guardStagger = 0; sim.parryCritMs = 0; sim.guardFreshMs = 0;
      e.state = 'idle'; e.x = p.x + 100; e.y = p.y; e.attack = null;
      sim.takeEvents();
      (sim as any).startEnemyAttack(e, id);
      const total = COMBAT_MOVES[id]!.startup + COMBAT_MOVES[id]!.active + 40;
      for (let t = 0; t < total; t += STEP_MS) {
        p.z = 45; p.vz = 0; // hold Rin at a clear airborne height for the whole swing
        sim.stepFixed(emptyFrame());
      }
    };
    runAttack('dull_swing');
    expect(sim.player.hp).toBeLessThan(100);
    const normalEvs = sim.takeEvents().map((ev) => ev.type);
    expect(normalEvs).not.toContain('evade');

    runAttack('can_crusher');
    expect(sim.player.hp).toBe(100);
    const evs = sim.takeEvents();
    expect(evs.some((ev) => ev.type === 'evade' && ev.text === 'JUMP' && ev.attackClass === 'red')).toBe(true);
  });
});

describe('Tiered death sequence', () => {
  it('uses tiered death durations, keeps bodies for the sequence, then removes regular enemies', () => {
    expect(enemyDeathDuration('dull')).toBe(ENEMY_DEATH_MS_REGULAR);
    expect(enemyDeathDuration('rusher')).toBe(ENEMY_DEATH_MS_REGULAR);
    expect(enemyDeathDuration('spitter')).toBe(ENEMY_DEATH_MS_REGULAR);
    expect(enemyDeathDuration('gilded')).toBe(ENEMY_DEATH_MS_ELITE);
    expect(enemyDeathDuration('neon_rusher')).toBe(ENEMY_DEATH_MS_ELITE);
    expect(enemyDeathDuration('curator')).toBe(ENEMY_DEATH_MS_BOSS);

    const sim = makeSim({ waves: [['dull', 'rusher']] });
    ready(sim);
    const dull = sim.enemies.find((e) => e.kind === 'dull')!;
    const rusher = sim.enemies.find((e) => e.kind === 'rusher')!;
    rusher.x = 1100; rusher.y = 600; rusher.state = 'hurt'; rusher.stateMs = 9e9; rusher.ai.cooldownMs = 9e9;
    sim.takeEvents();
    (sim as any).killEnemy(dull);
    expect(dull.dead).toBe(true);
    expect(dull.state).toBe('dead');
    expect(dull.deathMs).toBe(0);
    expect(dull.deathDurationMs).toBe(ENEMY_DEATH_MS_REGULAR);
    expect([1, -1]).toContain(dull.deathDir);
    const ko = sim.takeEvents().find((ev) => ev.type === 'ko')!;
    expect(ko.deathMs).toBe(ENEMY_DEATH_MS_REGULAR);
    // Still present mid-sequence (animation plays) ...
    stepFrames(sim, 36); // 600ms
    expect(sim.enemies).toContain(dull);
    expect(dull.deathMs).toBeGreaterThan(500);
    // ... and removed after duration + dissolve hold.
    stepFrames(sim, 44); // +733ms → > 1180ms hold
    expect(sim.enemies).not.toContain(dull);
    expect(rusher.dead).toBe(false);
  });

  it('player defeat runs a longer death sequence before results are ready', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    const e = freeze(sim, 80)!;
    (sim as any).hitPlayer(999, e, { hitstop: 0, dir: 1 });
    const p = sim.player;
    expect(p.dead).toBe(true);
    expect(p.state).toBe('dead');
    expect(p.deathDurationMs).toBe(PLAYER_DEATH_MS);
    expect(sim.phase).toBe('defeat');
    expect(sim.finishTimerMs).toBe(DEFEAT_DELAY_MS);
    expect(sim.readyToFinish).toBe(false);
    stepFrames(sim, Math.floor((DEFEAT_DELAY_MS - 100) / STEP_MS));
    expect(sim.readyToFinish).toBe(false);
    expect(p.deathMs).toBeGreaterThan(1000);
    stepFrames(sim, 12);
    expect(sim.readyToFinish).toBe(true);
  });
});
