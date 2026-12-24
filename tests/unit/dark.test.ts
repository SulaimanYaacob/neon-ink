import { describe, it, expect } from 'vitest';
import {
  CombatSim, COMBAT_MOVES, STEP_MS, emptyFrame, PARRY_WINDOW_MS,
  type AttackClass, type CombatInit, type InputFrameLike,
} from '../../src/game/combat';
import type { CurseId, TemperId } from '../../src/game/data';

function makeDarkSim(opts: {
  waves?: CombatInit['waves']; asc?: number; nodeType?: CombatInit['nodeType']; warden?: CombatInit['warden'];
  curses?: CurseId[]; tempers?: TemperId[]; style?: 'street' | 'flow' | 'ink';
} = {}): CombatSim {
  return new CombatSim({
    loadout: {
      style: opts.style ?? 'street', tags: {}, ascension: opts.asc ?? 0, hp: 100, maxHp: 100, ink: 50,
      secondWindUsed: false, curses: opts.curses ?? [], tempers: opts.tempers ?? [],
    },
    waves: opts.waves ?? [['dull']], district: opts.nodeType === 'warden' ? 3 : 1,
    nodeType: opts.nodeType ?? 'skirmish', seed: 'DARK-TEST', warden: opts.warden,
  });
}

function ready(sim: CombatSim): void {
  let guard = 0;
  while (sim.enemies.some((e) => e.state === 'spawn') && guard++ < 320) sim.stepFixed(emptyFrame());
  for (let i = 0; i < 2; i++) sim.stepFixed(emptyFrame());
}

function stepFrames(sim: CombatSim, frames: number, frame: InputFrameLike | (() => InputFrameLike) = emptyFrame()): void {
  for (let i = 0; i < frames; i++) sim.stepFixed(typeof frame === 'function' ? frame() : frame);
}

/** Hold an enemy harmless while tests drive specific attacks. */
function freeze(sim: CombatSim, dx = 100): CombatSim['enemies'][number] {
  const e = sim.enemies[0]!;
  e.x = sim.player.x + dx; e.y = sim.player.y;
  e.state = 'hurt'; e.stateMs = 9_999_999; e.vx = 0; e.vy = 0; e.z = 0;
  e.ai.cooldownMs = 9_999_999; e.ai.specialCooldownMs = 9_999_999; e.ai.token = false;
  return e;
}

/** Run an enemy attack start-to-finish with Rin held in place (no AI actions). */
function runEnemyMove(sim: CombatSim, e: CombatSim['enemies'][number], moveId: string, playerZ = 0): void {
  const p = sim.player;
  p.state = 'idle'; p.stateMs = 0; p.hp = 100; p.invulnMs = 0; p.rollIFramesMs = 0; p.z = playerZ; p.vz = 0; p.shield = 0;
  sim.guardStagger = 0; sim.guardFreshMs = 0; sim.parryCritMs = 0; sim.takeEvents();
  e.state = 'idle'; e.attack = null;
  (sim as any).startEnemyAttack(e, moveId);
  const def = COMBAT_MOVES[moveId]!;
  const total = def.startup + def.active + 60;
  for (let t = 0; t < total; t += STEP_MS) {
    p.z = playerZ; p.vz = 0; // hold height for aerial tests
    sim.stepFixed(emptyFrame());
  }
}

describe('Second basic attacks (2 basics + special per enemy)', () => {
  it('declares the second basics as normal-class moves with distinct poses/roles', () => {
    const second: Record<string, string> = {
      dull_ram: 'normal', rusher_rip: 'normal', spitter_whip: 'normal',
      gilded_stomp: 'normal', neon_crescent: 'normal', boss_backhand: 'normal',
    };
    for (const [id, cls] of Object.entries(second)) {
      const def = COMBAT_MOVES[id];
      expect(def, `${id} missing`).toBeTruthy();
      expect(def!.attackClass ?? 'normal').toBe(cls);
      expect(def!.label).toBeTruthy();
    }
    // Radial stomp/backhand are wider than a normal forward swing and cover both sides.
    expect(COMBAT_MOVES.gilded_stomp!.offset).toBe(0);
    expect(COMBAT_MOVES.gilded_stomp!.width).toBeGreaterThanOrEqual(200);
    expect(COMBAT_MOVES.boss_backhand!.offset).toBe(0);
    expect(COMBAT_MOVES.boss_backhand!.width).toBeGreaterThanOrEqual(200);
    // Curator has 3 basics + specials; every enemy has at least 2 normal basics.
    const basicsByKind: Record<string, string[]> = {
      dull: ['dull_swing', 'dull_ram'],
      rusher: ['rusher_dash', 'rusher_rip'],
      spitter: ['spitter_throw', 'spitter_whip'],
      gilded: ['gilded_slam', 'gilded_stomp'],
      neon_rusher: ['neon_dash', 'neon_crescent'],
      curator: ['boss_sweep', 'boss_charge', 'boss_backhand'],
    };
    for (const [kind, ids] of Object.entries(basicsByKind)) {
      expect(ids.length, kind).toBeGreaterThanOrEqual(2);
      for (const id of ids) expect(COMBAT_MOVES[id]!.attackClass ?? 'normal').toBe('normal');
    }
  });

  it('Dull Shoulder Ram connects up close but whiffs at mallet range', () => {
    const hitSim = makeDarkSim({ waves: [['dull']] });
    ready(hitSim);
    const eh = freeze(hitSim, 50);
    runEnemyMove(hitSim, eh, 'dull_ram');
    expect(hitSim.player.hp).toBeLessThan(100);

    const missSim = makeDarkSim({ waves: [['dull']] });
    ready(missSim);
    const em = freeze(missSim, 96);
    runEnemyMove(missSim, em, 'dull_ram');
    expect(missSim.player.hp).toBe(100);
  });

  it('Gilded Quake Stomp is radial and hits Rin even when hugging the far side; Curator Backhand hits behind', () => {
    const sim = makeDarkSim({ waves: [['gilded']] });
    ready(sim);
    const e = freeze(sim, 0);
    const p = sim.player;
    p.x = e.x - 70; p.y = e.y;
    runEnemyMove(sim, e, 'gilded_stomp');
    expect(sim.player.hp).toBeLessThan(100);

    const sim2 = makeDarkSim({ waves: [['curator']], nodeType: 'boss' });
    ready(sim2);
    const b = freeze(sim2, 0);
    const p2 = sim2.player;
    p2.x = b.x - 80; p2.y = b.y;
    runEnemyMove(sim2, b, 'boss_backhand');
    expect(sim2.player.hp).toBeLessThan(100);
  });

  it('Neon Rusher Crescent Cast launches a normal-class blast ahead; jumping does not evade it but rolling does', () => {
    const air = makeDarkSim({ waves: [['neon_rusher']] });
    ready(air);
    const e = freeze(air, 160);
    runEnemyMove(air, e, 'neon_crescent', 45);
    expect(air.player.hp).toBeLessThan(100); // normal class still hits airborne Rin
    expect(air.takeEvents().some((ev) => ev.type === 'blast' && ev.kind === 'crescent')).toBe(true);

    const roll = makeDarkSim({ waves: [['neon_rusher']] });
    ready(roll);
    const e2 = freeze(roll, 160);
    const p = roll.player;
    p.hp = 100; p.state = 'roll'; p.rollIFramesMs = 500; p.invulnMs = 0; p.z = 0; p.shield = 0;
    roll.takeEvents();
    (roll as any).startEnemyAttack(e2, 'neon_crescent');
    for (let t = 0; t < 700; t += STEP_MS) {
      p.state = 'roll'; p.rollIFramesMs = 500; // hold the roll-i-frame state through the blast
      roll.stepFixed(emptyFrame());
    }
    expect(p.hp).toBe(100);
  });
});

describe('Warden champions', () => {
  it('Warden of Iron is an empowered Gilded with its own poise and pattern (incl. YELLOW Iron Toll)', () => {
    const sim = makeDarkSim({ waves: [['gilded']], nodeType: 'warden', warden: 'iron' });
    ready(sim);
    const w = sim.enemies[0]!;
    expect(w.warden).toBe('iron');
    expect(w.kind).toBe('gilded');
    expect(w.elite).toBe(true);
    const baseline = makeDarkSim({ waves: [['gilded']], nodeType: 'elite' });
    ready(baseline);
    const plain = baseline.enemies[0]!;
    expect(w.maxHp).toBeGreaterThan(plain.maxHp * 1.4);
    expect(w.damage).toBeGreaterThan(plain.damage);
    expect(w.poiseMax).toBe(100);
    const snap = sim.debugSnapshot().enemies[0]!;
    expect(snap.warden).toBe('iron');
    expect(snap.ascendant).toBe(false);
    // It acts on its pattern without needing tokens: hold still and watch it attack.
    const seen = new Set<string>();
    for (let i = 0; i < 600 && seen.size < 4; i++) {
      sim.player.hp = 100; sim.player.invulnMs = 200; sim.player.state = 'idle';
      sim.player.x = 640; sim.player.y = 590;
      sim.stepFixed(emptyFrame());
      if (w.attack) seen.add(w.attack.id);
    }
    expect(seen.size).toBeGreaterThanOrEqual(2);
    expect([...seen].every((id) => ['gilded_slam', 'gilded_stomp', 'fault_line', 'warden_toll'].includes(id))).toBe(true);
  });

  it('Warden of Sparks is an empowered Neon Rusher whose spark_flurry is RED (parryable, not blockable)', () => {
    const sim = makeDarkSim({ waves: [['neon_rusher']], nodeType: 'warden', warden: 'sparks' });
    ready(sim);
    const w = sim.enemies[0]!;
    expect(w.warden).toBe('sparks');
    expect(w.poiseMax).toBe(65);
    expect(COMBAT_MOVES.spark_flurry!.attackClass).toBe('red');
    expect(COMBAT_MOVES.warden_toll!.attackClass).toBe('yellow');
    // Live parry of Spark Flurry: fresh guard negates RED and opens the crit window.
    const p = sim.player;
    freeze(sim, 100);
    const s = sim.enemies[0]!;
    s.x = p.x + 150; s.y = p.y;
    (sim as any).startEnemyAttack(s, 'spark_flurry');
    s.attack!.t = COMBAT_MOVES.spark_flurry!.startup - 1; // about to go active
    // Step until just before the active frame, then guard fresh.
    p.hp = 100; p.state = 'guard'; p.z = 0; sim.guardFreshMs = 180; sim.guardStagger = 0; sim.parryCritMs = 0; sim.takeEvents();
    let sawParry = false;
    for (let i = 0; i < 60; i++) {
      s.x = p.x + 70; s.y = p.y; // keep the dash lane overlapping Rin
      sim.stepFixed({ ...emptyFrame(), defend: true });
      if (sim.takeEvents().some((ev) => ev.type === 'parry')) sawParry = true;
      if (sawParry) break;
    }
    expect(sawParry).toBe(true);
    expect(p.hp).toBe(100);
  });
});

describe('Shrine curses in combat', () => {
  it('Blood Price increases damage taken by 20%, Frail is run-level, and Hunted boosts elite/warden HP', () => {
    const sim = makeDarkSim({ waves: [['dull']], curses: ['blood_price'] });
    ready(sim);
    const e = freeze(sim, 100);
    sim.player.hp = 100; sim.player.state = 'idle'; sim.player.z = 0; sim.player.invulnMs = 0; sim.player.shield = 0;
    (sim as any).hitPlayer(20, e, { dir: 1, hitstop: 0 });
    expect(sim.player.hp).toBe(76); // 20 * 1.2

    const plain = makeDarkSim({ waves: [['gilded']] });
    ready(plain);
    const hunted = makeDarkSim({ waves: [['gilded']], curses: ['hunted'] });
    ready(hunted);
    expect(hunted.enemies[0]!.maxHp).toBeGreaterThanOrEqual(Math.round(plain.enemies[0]!.maxHp * 1.15) - 1);
    // Hunted does not touch regular goons.
    const hd = makeDarkSim({ waves: [['dull']], curses: ['hunted'] });
    ready(hd);
    const pd = makeDarkSim({ waves: [['dull']] });
    ready(pd);
    expect(hd.enemies[0]!.maxHp).toBe(pd.enemies[0]!.maxHp);
  });

  it('Leaden Arms adds 20% roll cooldown and Empty Vessel cuts MP gain by 20%', () => {
    const base = makeDarkSim({ waves: [['dull']] });
    const leaden = makeDarkSim({ waves: [['dull']], curses: ['leaden_arms'] });
    expect(leaden.rollCooldownMs()).toBe(Math.round(base.rollCooldownMs() * 1.2));
    const empty = makeDarkSim({ waves: [['dull']], curses: ['empty_vessel'] });
    expect(empty.mpRegenRate()).toBeCloseTo(base.mpRegenRate() * 0.8, 5);
    // Empty Vessel also reduces discrete Ink gain (hit MP on a clean melee hit is 3 * mul).
    ready(base); ready(empty);
    const b = freeze(base, 52);
    const m = freeze(empty, 52);
    b.maxHp = 999; m.maxHp = 999;
    base.stepFixed({ ...emptyFrame(), attack: true });
    empty.stepFixed({ ...emptyFrame(), attack: true });
    stepFrames(base, 8); stepFrames(empty, 8);
    const baseGain = base.player.ink - 55.5; // starts at 50 + regen-ish
    const emptyGain = empty.player.ink - 55.5;
    expect(emptyGain).toBeLessThan(baseGain);
  });
});

describe('Forge gauntlet tempers in combat', () => {
  it('Whet Ink raises gauntlet strikes by 12% but leaves Ink Burst untouched', () => {
    const plain = makeDarkSim({ waves: [['dull']] });
    const whet = makeDarkSim({ waves: [['dull']], tempers: ['whet_ink'] });
    expect(whet.getJabDamage()).toBeCloseTo(plain.getJabDamage() * 1.12, 5);
    expect(whet.getFinisherDamage()).toBeCloseTo(plain.getFinisherDamage() * 1.12, 5);
    expect(whet.getCritDamage()).toBeCloseTo(plain.getCritDamage() * 1.12, 5);
    expect(whet.getBurstDamage()).toBeCloseTo(plain.getBurstDamage(), 5);
  });

  it('Deep Breath widens the fresh guard window by 30 ms', () => {
    const plain = makeDarkSim({ waves: [['dull']] });
    const deep = makeDarkSim({ waves: [['dull']], tempers: ['deep_breath'] });
    ready(plain); ready(deep);
    freeze(plain, 260); freeze(deep, 260);
    plain.stepFixed({ ...emptyFrame(), defend: true });
    deep.stepFixed({ ...emptyFrame(), defend: true });
    expect(plain.debugSnapshot().player.guardFreshMs).toBeGreaterThan(PARRY_WINDOW_MS - STEP_MS - 1);
    expect(deep.debugSnapshot().player.guardFreshMs).toBeGreaterThan(PARRY_WINDOW_MS + 30 - STEP_MS - 1);
  });

  it('Wide Arc extends Crit Sweep reach by 15% (hits at 180 px only with the temper)', () => {
    const attempt = (tempers: TemperId[]): number => {
      const sim = makeDarkSim({ waves: [['dull']], tempers });
      ready(sim);
      const e = sim.enemies[0]!;
      sim.player.x = 400; sim.player.y = 585;
      e.x = sim.player.x + 180; e.y = sim.player.y;
      e.state = 'idle'; e.stateMs = 0; e.ai.cooldownMs = 9e9; e.hp = 500; e.maxHp = 500; e.armor = false;
      e.invulnMs = 0; e.z = 0;
      (sim as any).executeCritSweep({ id: 'crit_sweep', def: COMBAT_MOVES.crit_sweep, t: 0, hit: new Set(), effectDone: false, advanced: false, connected: false });
      return 500 - e.hp;
    };
    expect(attempt([])).toBe(0);
    expect(attempt(['wide_arc'])).toBeGreaterThan(0);
  });
});

describe('RED parry in live melee', () => {
  it('a fresh guard parries Can Crusher; a stale guard is shattered', () => {
    const sim = makeDarkSim({ waves: [['dull']] });
    ready(sim);
    const e = freeze(sim, 100);
    (sim as any).startEnemyAttack(e, 'can_crusher');
    e.attack!.t = COMBAT_MOVES.can_crusher.startup - STEP_MS;
    const p = sim.player;
    p.state = 'guard'; p.z = 0; p.hp = 100; sim.guardFreshMs = 140; sim.guardStagger = 0; sim.parryCritMs = 0; sim.takeEvents();
    let parried = false;
    for (let i = 0; i < 30; i++) {
      sim.stepFixed({ ...emptyFrame(), defend: true });
      if (sim.takeEvents().some((ev) => ev.type === 'parry')) parried = true;
      if (parried) break;
    }
    expect(parried).toBe(true);
    expect(p.hp).toBe(100);

    const sim2 = makeDarkSim({ waves: [['dull']] });
    ready(sim2);
    const e2 = freeze(sim2, 100);
    (sim2 as any).startEnemyAttack(e2, 'can_crusher');
    e2.attack!.t = COMBAT_MOVES.can_crusher.startup - STEP_MS;
    const p2 = sim2.player;
    p2.state = 'guard'; p2.z = 0; p2.hp = 100; sim2.guardFreshMs = 0; sim2.guardStagger = 0; sim2.parryCritMs = 0; sim2.takeEvents();
    let shattered = false;
    for (let i = 0; i < 30; i++) {
      sim2.stepFixed({ ...emptyFrame(), defend: true });
      const evs = sim2.takeEvents();
      if (evs.some((ev) => ev.type === 'guardShattered')) shattered = true;
      if (evs.some((ev) => ev.type === 'parry')) throw new Error('stale guard should never parry RED');
      if (shattered) break;
    }
    expect(shattered).toBe(true);
    expect(p2.hp).toBeLessThan(100);
    expect((sim2 as any).needDefendRelease).toBe(true);
  });
});

describe('Attack class integrity', () => {
  it('keeps YELLOW un-parryable and RED parryable at hitPlayer level', () => {
    const sim = makeDarkSim({ waves: [['dull']] });
    ready(sim);
    const e = freeze(sim, 100);
    const p = sim.player;
    const attempt = (c: AttackClass): { parried: boolean; hp: number } => {
      p.hp = 100; p.state = 'guard'; p.z = 0; p.vz = 0; p.invulnMs = 0; p.shield = 0; p.rollIFramesMs = 0;
      sim.guardFreshMs = 180; sim.guardStagger = 0; sim.parryCritMs = 0; sim.guardLockMs = 0; (sim as any).needDefendRelease = false;
      sim.takeEvents();
      (sim as any).hitPlayer(20, e, { attackClass: c, stagger: 20, hitstop: 0, dir: 1 });
      return { parried: sim.takeEvents().some((ev) => ev.type === 'parry'), hp: p.hp };
    };
    expect(attempt('red')).toEqual({ parried: true, hp: 100 });
    expect(attempt('yellow')).toEqual({ parried: false, hp: 80 });
    expect(attempt('purple')).toEqual({ parried: true, hp: 100 });
  });
});
