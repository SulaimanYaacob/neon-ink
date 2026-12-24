import { describe, it, expect } from 'vitest';
import {
  CombatSim, STEP_MS, emptyFrame, ENEMY_DOWN_MS, ENEMY_GETUP_MS, WAKE_GRACE_MS, ROLL_MS,
  type CombatInit, type InputFrameLike,
} from '../../src/game/combat';

/** Local builder so every test starts from the real LF2 defaults: 50 MP, 100 HP, no tags. */
function makeSim(opts: {
  waves?: CombatInit['waves']; style?: 'street' | 'flow' | 'ink'; ink?: number; hp?: number; maxHp?: number;
  tags?: Record<string, number>;
} = {}): CombatSim {
  return new CombatSim({
    loadout: {
      style: opts.style ?? 'street', tags: opts.tags ?? {}, ascension: 0,
      hp: opts.hp ?? 100, maxHp: opts.maxHp ?? 100, ink: opts.ink ?? 50, secondWindUsed: false,
    },
    waves: opts.waves ?? [['gilded']],
    district: 1, nodeType: 'skirmish', seed: 'LF2-TEST',
  });
}

function step(sim: CombatSim, frames: number, frame: Partial<InputFrameLike> = {}, every?: (i: number) => void): void {
  for (let i = 0; i < frames; i++) {
    every?.(i);
    sim.stepFixed({ ...emptyFrame(), ...(i === 0 ? frame : frame.moveX !== undefined || frame.moveY !== undefined || frame.defend ? frame : {}), attack: i === 0 ? !!frame.attack : false, jump: i === 0 ? !!frame.jump : false });
  }
}

function ms(sim: CombatSim, n: number, frame: Partial<InputFrameLike> = {}, every?: (i: number) => void): void {
  const frames = Math.max(1, Math.round(n / STEP_MS));
  for (let i = 0; i < frames; i++) {
    every?.(i);
    const f: InputFrameLike = { ...emptyFrame(), ...(i === 0 ? frame : {}) };
    if (i > 0) {
      // movement + held defend persist; edges only fire once
      f.moveX = frame.moveX ?? 0; f.moveY = frame.moveY ?? 0; f.defend = frame.defend ?? false;
      f.attack = false; f.jump = false;
    }
    sim.stepFixed(f);
  }
}

function ready(sim: CombatSim): void {
  ms(sim, 1400);
}

/** Freeze the AI and park all living enemies next to the player (same depth). */
function park(sim: CombatSim, dxs: number[]): void {
  const enemies = sim.enemies.filter((e) => !e.dead);
  enemies.forEach((e, i) => {
    e.ai.cooldownMs = 99999;
    e.ai.token = false;
    e.armor = false;
    e.x = sim.player.x + (dxs[i] ?? dxs[dxs.length - 1] ?? 60);
    e.y = sim.player.y;
  });
}

function holdParked(sim: CombatSim, dxs: number[]): (i: number) => void {
  return () => {
    sim.enemies.filter((e) => !e.dead).forEach((e, i) => {
      e.ai.cooldownMs = 99999;
      e.ai.token = false;
      if (e.state === 'spawn' || e.state === 'idle' || e.state === 'move') {
        e.x = sim.player.x + (dxs[i] ?? dxs[0] ?? 60);
        e.y = sim.player.y;
      }
    });
  };
}

describe('LF2 movement: run and double jump', () => {
  it('holding a direction for 0.35s starts a faster run; releasing stops it', () => {
    const sim = makeSim({ waves: [['gilded']] });
    ready(sim);
    park(sim, [400]);
    const x0 = sim.player.x;
    ms(sim, 480, { moveX: 1 }, holdParked(sim, [400]));
    expect(sim.player.state).toBe('run');
    const walkDist = 240 * (480 / 1000);
    expect(sim.player.x - x0).toBeGreaterThan(walkDist * 1.08);
    ms(sim, 300, { moveX: 1 }, holdParked(sim, [400]));
    expect(sim.player.state).toBe('run');
    ms(sim, 60, {}, holdParked(sim, [400]));
    expect(['idle', 'move']).toContain(sim.player.state);
  });

  it('double-tap right starts a run immediately; running Attack becomes Streak', () => {
    const sim = makeSim({ waves: [['gilded']] });
    ready(sim);
    park(sim, [90]);
    let i = 0;
    // tap 1: 2 frames down, release 2 frames; tap 2: down again -> run
    for (; i < 2; i++) sim.stepFixed({ ...emptyFrame(), moveX: 1 });
    for (; i < 4; i++) sim.stepFixed(emptyFrame());
    sim.stepFixed({ ...emptyFrame(), moveX: 1 });
    expect(sim.player.state).toBe('run');
    // running attack = Streak
    sim.stepFixed({ ...emptyFrame(), moveX: 1, attack: true });
    expect(sim.debugSnapshot().player.attack).toBe('streak');
    const enemy = sim.enemies[0]!;
    enemy.x = sim.player.x + 64; enemy.y = sim.player.y;
    const hp = enemy.hp;
    for (let k = 0; k < 20; k++) {
      enemy.ai.cooldownMs = 99999; enemy.armor = false;
      if (enemy.state === 'spawn' || enemy.state === 'idle' || enemy.state === 'move') { enemy.x = sim.player.x + 64; enemy.y = sim.player.y; }
      sim.stepFixed(emptyFrame());
    }
    expect(enemy.hp).toBeLessThan(hp);
  });

  it('jump then jump again in mid-air performs one free double jump; landing resets it', () => {
    const sim = makeSim({ waves: [['gilded']] });
    ready(sim);
    park(sim, [400]);
    sim.stepFixed({ ...emptyFrame(), jump: true });
    expect(sim.player.state).toBe('jump');
    expect(sim.player.airJumpsLeft).toBe(1);
    ms(sim, 200);
    expect(sim.player.z).toBeGreaterThan(20);
    expect(sim.player.airJumpsLeft).toBe(1);
    const vzBefore = sim.player.vz;
    sim.stepFixed({ ...emptyFrame(), jump: true });
    expect(sim.player.airJumpsLeft).toBe(0);
    expect(sim.player.doubleJumped).toBe(true);
    expect(sim.player.vz).toBeGreaterThan(vzBefore); // second jump resets upward velocity (510 vs falling)
    // a third press in the same air time does nothing
    ms(sim, 60);
    const vzMid = sim.player.vz;
    sim.stepFixed({ ...emptyFrame(), jump: true });
    expect(sim.player.airJumpsLeft).toBe(0);
    expect(sim.player.vz).toBeLessThan(vzMid + 1);
    // land
    let guard = 0;
    while (sim.player.state === 'jump' && guard++ < 240) sim.stepFixed(emptyFrame());
    expect(sim.player.z).toBe(0);
    expect(sim.player.airJumpsLeft).toBe(1);
    expect(sim.player.doubleJumped).toBe(false);
  });

  it('Flow gets a higher double jump and faster run than Street', () => {
    const street = makeSim();
    const flow = makeSim({ style: 'flow', hp: 90, maxHp: 90 });
    expect((flow as any).doubleJumpVz()).toBeGreaterThan((street as any).doubleJumpVz());
    expect((flow as any).runSpeed()).toBeGreaterThan((street as any).runSpeed());
  });
});

describe('LF2 defence: guard and Evade Roll', () => {
  it('holding Defend enters guard; blocked hits deal only chip damage and never launch', () => {
    const sim = makeSim({ waves: [['gilded']] });
    ready(sim);
    park(sim, [80]);
    const enemy = sim.enemies[0]!;
    ms(sim, 80, { defend: true });
    expect(sim.player.state).toBe('guard');
    sim.takeEvents();
    const hpBefore = sim.player.hp;
    const result = (sim as any).hitPlayer(20, enemy, { launch: true, dir: 1, hitstop: 90 });
    expect(result).toBe(true);
    expect(sim.player.state).toBe('guard');
    expect(sim.player.hp).toBe(hpBefore - 4); // 20% chip
    expect(sim.takeEvents().some((ev) => ev.type === 'guardHit')).toBe(true);
    // release -> idle
    ms(sim, 60);
    expect(sim.player.state).toBe('idle');
  });

  it('Defend + Jump rolls in the held direction with i-frames and a cooldown; neutral rolls backward', () => {
    const sim = makeSim({ waves: [['gilded']] });
    ready(sim);
    park(sim, [200]);
    const enemy = sim.enemies[0]!;
    const x0 = sim.player.x;
    sim.stepFixed({ ...emptyFrame(), defend: true, jump: true, moveX: 1 });
    expect(sim.player.state).toBe('roll');
    expect(sim.player.invulnMs).toBeGreaterThanOrEqual(250);
    expect(sim.player.rollCooldownMs).toBeGreaterThan(0);
    // i-frames: no damage during the roll
    expect((sim as any).hitPlayer(50, enemy, {})).toBe(false);
    ms(sim, 365, { moveX: 1 });
    expect(sim.player.state).not.toBe('roll');
    expect(sim.player.x).toBeGreaterThan(x0 + 60);
    // cooldown (~55ms left) blocks another roll for now
    sim.stepFixed({ ...emptyFrame(), defend: true, jump: true });
    expect(sim.player.state).not.toBe('roll');
    // after cooldown expires: neutral roll goes backward
    ms(sim, 500);
    sim.player.facing = 1;
    const xBefore = sim.player.x;
    sim.stepFixed({ ...emptyFrame(), defend: true, jump: true });
    expect(sim.player.state).toBe('roll');
    ms(sim, ROLL_MS + 30);
    expect(sim.player.x).toBeLessThan(xBefore - 40);
  });
});

describe('LF2 supers: Defend + direction + Attack', () => {
  it('neutral Defend + Attack = Ink Burst (35 MP, radial, i-frame startup)', () => {
    const sim = makeSim({ waves: [['gilded', 'gilded']], ink: 80 });
    ready(sim);
    park(sim, [80, -85]);
    const [a, b] = sim.enemies;
    const hpa = a!.hp; const hpb = b!.hp;
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true });
    expect(sim.player.state).toBe('attack');
    expect(sim.debugSnapshot().player.attack).toBe('burst');
    expect(sim.player.ink).toBe(45);
    expect((sim as any).hitPlayer(99, a, {})).toBe(false);
    ms(sim, 750, { defend: true }, holdParked(sim, [80, -85]));
    expect(a!.hp).toBeLessThan(hpa);
    expect(b!.hp).toBeLessThan(hpb);
  });

  it('Defend + Right + Attack = Chroma Wave (25 MP, piercing projectile)', () => {
    const sim = makeSim({ waves: [['gilded', 'gilded']], ink: 60 });
    ready(sim);
    const [a, b] = sim.enemies;
    park(sim, [260, 340]);
    a!.x = sim.player.x + 260; b!.x = sim.player.x + 340;
    const hpa = a!.hp; const hpb = b!.hp;
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true, moveX: 1 });
    expect(sim.debugSnapshot().player.attack).toBe('chroma_wave');
    expect(sim.player.facing).toBe(1);
    expect(sim.player.ink).toBe(35);
    // keep both enemies in the lane as the wave passes through
    const ax = a!.x; const bx = b!.x; const py = sim.player.y;
    for (let i = 0; i < 45; i++) {
      a!.x = ax; b!.x = bx; a!.y = py; b!.y = py; a!.ai.cooldownMs = 99999; b!.ai.cooldownMs = 99999;
      sim.stepFixed(emptyFrame());
    }
    expect(a!.hp).toBe(hpa - sim.getChromaWaveDamage());
    expect(b!.hp).toBe(hpb - sim.getChromaWaveDamage());
    expect(sim.player.ink).toBe(35);
  });

  it('Defend + Left + Attack turns and fires Chroma Wave to the left even when auto-facing right', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 60 });
    ready(sim);
    park(sim, [120]);
    sim.player.facing = 1;
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true, moveX: -1 });
    expect(sim.player.facing).toBe(-1);
    expect(sim.debugSnapshot().player.attack).toBe('chroma_wave');
    ms(sim, 160);
    expect(sim.projectiles.some((p) => p.vx < 0)).toBe(true);
  });

  it('Defend + Up + Attack = Rising Ink (30 MP, leaping launcher; Flow pays 24)', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 50 });
    ready(sim);
    park(sim, [70]);
    const e = sim.enemies[0]!;
    const hp = e.hp;
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true, moveY: -1 });
    expect(sim.debugSnapshot().player.attack).toBe('rising_ink');
    expect(sim.player.ink).toBe(20);
    for (let i = 0; i < 14; i++) {
      e.ai.cooldownMs = 99999;
      if (e.state === 'idle' || e.state === 'move') { e.x = sim.player.x + 66; e.y = sim.player.y; }
      sim.stepFixed(emptyFrame());
    }
    expect(e.hp).toBeLessThan(hp);
    expect(['launched', 'down']).toContain(e.state);
    expect(sim.player.z).toBeGreaterThan(0);

    const flow = makeSim({ waves: [['gilded']], ink: 30, style: 'flow', hp: 90, maxHp: 90 });
    ready(flow);
    park(flow, [400]);
    flow.stepFixed({ ...emptyFrame(), defend: true, attack: true, moveY: -1 });
    expect(flow.debugSnapshot().player.attack).toBe('rising_ink');
    expect(flow.player.ink).toBe(6);
  });

  it('Defend + Down + Attack = Paint Slam (30 MP, ground AoE hits both sides)', () => {
    const sim = makeSim({ waves: [['gilded', 'gilded']], ink: 50 });
    ready(sim);
    park(sim, [85, -85]);
    const [a, b] = sim.enemies;
    const hpa = a!.hp; const hpb = b!.hp;
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true, moveY: 1 });
    expect(sim.debugSnapshot().player.attack).toBe('paint_slam');
    expect(sim.player.ink).toBe(20);
    ms(sim, 600, {}, holdParked(sim, [85, -85]));
    expect(a!.hp).toBeLessThan(hpa);
    expect(b!.hp).toBeLessThan(hpb);
  });

  it('airborne Defend + Attack = Paint Slam dive', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 50 });
    ready(sim);
    park(sim, [80]);
    const e = sim.enemies[0]!;
    const hp = e.hp;
    sim.stepFixed({ ...emptyFrame(), jump: true });
    ms(sim, 180);
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true });
    expect(sim.debugSnapshot().player.attack).toBe('paint_slam');
    expect(sim.player.ink).toBe(20);
    for (let i = 0; i < 50; i++) {
      e.ai.cooldownMs = 99999; e.armor = false;
      if (e.state === 'idle' || e.state === 'move') { e.x = sim.player.x + 70; e.y = sim.player.y; }
      sim.stepFixed(emptyFrame());
    }
    expect(e.hp).toBeLessThan(hp);
    expect(sim.player.z).toBe(0);
  });

  it('a fresh Defend press clears the stored command direction (no stale Chroma Wave on a neutral Defend + Attack)', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 100 });
    ready(sim);
    park(sim, [400]);
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true, moveX: 1 });
    expect(sim.debugSnapshot().player.attack).toBe('chroma_wave');
    ms(sim, 600);
    ms(sim, 80, { defend: true });
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true });
    expect(sim.debugSnapshot().player.attack).toBe('burst');
    expect(sim.player.ink).toBe(100 - 25 - 35);
  });

  it('insufficient MP flashes an error event and does not start the special', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 10 });
    ready(sim);
    park(sim, [80]);
    sim.takeEvents();
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true });
    const evs = sim.takeEvents();
    expect(evs.some((ev) => ev.type === 'noMp' && ev.amount === 35)).toBe(true);
    expect(sim.player.attack).toBeNull();
    expect(sim.player.ink).toBe(10);
    expect(sim.player.state).toBe('guard');
  });

  it('MP economy: clean melee hits grant +3 MP, room clear grants +20 MP', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 50 });
    ready(sim);
    park(sim, [58]);
    const e = sim.enemies[0]!;
    sim.stepFixed({ ...emptyFrame(), attack: true });
    for (let i = 0; i < 12; i++) {
      e.ai.cooldownMs = 99999; e.armor = false;
      if (e.state === 'idle' || e.state === 'move') { e.x = sim.player.x + 58; e.y = sim.player.y; }
      sim.stepFixed(emptyFrame());
    }
    expect(sim.player.ink).toBeCloseTo(53, 1);

    const clear = makeSim({ waves: [['dull']], ink: 50 });
    ready(clear);
    (clear as any).hitEnemy(clear.enemies[0]!, 999, { sourceKind: 'finisher', dir: 1 });
    clear.stepFixed(emptyFrame());
    expect(clear.phase).toBe('victory');
    // killing blow is a direct melee hit (+3) and room clear adds +20 → 73
    expect(clear.player.ink).toBe(73);
  });
});

describe('Knockdown invulnerability (down → getup → 150 ms wake grace)', () => {
  it('an enemy cannot be damaged, launched or status-hit until fully standing plus grace; then hits connect again', () => {
    const sim = makeSim({ waves: [['gilded']], tags: { stain: 1 } });
    ready(sim);
    park(sim, [60]);
    const e = sim.enemies[0]!;
    e.maxHp = 400; e.hp = 400; e.armor = false;
    // Launch it with Rising Ink so we exercise the real knockdown path.
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true, moveY: -1 });
    let guard = 0;
    while (e.state !== 'down' && guard++ < 120) {
      e.ai.cooldownMs = 99999; e.ai.token = false;
      if (e.state === 'launched' && e.z > 40) e.x = sim.player.x + 70;
      sim.stepFixed(emptyFrame());
    }
    expect(e.state).toBe('down');
    const hpDown = e.hp;
    expect(e.invulnMs).toBeGreaterThanOrEqual(ENEMY_DOWN_MS + ENEMY_GETUP_MS + WAKE_GRACE_MS - 30);
    sim.takeEvents();

    // While down: direct hits fail; no events, no HP change, no state change.
    expect((sim as any).hitEnemy(e, 999, { sourceKind: 'jab', dir: 1, launch: true })).toBe(0);
    expect(e.hp).toBe(hpDown);
    expect(e.state).toBe('down');

    // Walk through down + getup without hitting; every attempt during down/getup must fail.
    let sawGetup = false;
    while (e.state !== 'idle' && guard++ < 400) {
      if (e.state === 'getup') {
        sawGetup = true;
        expect(e.invulnMs).toBeGreaterThan(WAKE_GRACE_MS - 10);
        expect((sim as any).hitEnemy(e, 99, { sourceKind: 'finisher', dir: 1 })).toBe(0);
      } else if (e.state === 'down') {
        expect((sim as any).hitEnemy(e, 99, { sourceKind: 'jab', dir: 1 })).toBe(0);
      }
      e.ai.cooldownMs = 99999; e.ai.token = false;
      sim.stepFixed(emptyFrame());
    }
    expect(sawGetup).toBe(true);
    expect(e.state).toBe('idle');
    expect(e.hp).toBe(hpDown);

    // The moment it stands, at least ~150 ms of grace remains; hits are still ignored.
    let graceFrames = 0;
    while (e.invulnMs > 0 && graceFrames < 40) {
      expect((sim as any).hitEnemy(e, 99, { sourceKind: 'jab', dir: 1 })).toBe(0);
      e.ai.cooldownMs = 99999; e.ai.token = false;
      sim.stepFixed(emptyFrame());
      graceFrames++;
    }
    expect(graceFrames * STEP_MS).toBeGreaterThanOrEqual(WAKE_GRACE_MS - 20);
    expect(e.hp).toBe(hpDown);
    // ...and now hits connect again.
    const dealt = (sim as any).hitEnemy(e, 9, { sourceKind: 'jab', dir: 1 });
    expect(dealt).toBe(9);
    expect(e.hp).toBe(hpDown - 9);
  });

  it('a Chroma Wave passes through a downed enemy without being consumed or dealing damage', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 60 });
    ready(sim);
    const e = sim.enemies[0]!;
    e.maxHp = 300; e.hp = 300; e.armor = false;
    park(sim, [220]);
    (sim as any).hitEnemy(e, 5, { sourceKind: 'jab', launch: true, dir: 1, launchVz: 300 });
    let guard = 0;
    while (e.state !== 'down' && guard++ < 120) { e.ai.cooldownMs = 99999; sim.stepFixed(emptyFrame()); }
    expect(e.state).toBe('down');
    const hp = e.hp; const ex = e.x; const ey = e.y;
    // Fire a wave straight through its position.
    sim.player.facing = 1; sim.player.x = ex - 260; sim.player.y = ey;
    sim.projectiles.push({
      id: 999, kind: 'wave', x: ex - 60, y: ey, z: 0.55, vx: 720, vy: 0, radius: 34,
      damage: 12, lifeMs: 900, ageMs: 0, hit: new Set(),
    });
    for (let i = 0; i < 30; i++) {
      e.ai.cooldownMs = 99999;
      if (e.state === 'down' || e.state === 'getup') { e.x = ex; e.y = ey; }
      sim.stepFixed(emptyFrame());
    }
    expect(e.hp).toBe(hp);
    // The projectile was not consumed on the invulnerable target.
    const pr = sim.projectiles.find((p) => p.id === 999);
    if (pr) expect(pr.hit.has(e.id)).toBe(false);
  });

  it('the player also gets knockdown immunity from ground impact through getup + wake grace', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 50 });
    ready(sim);
    park(sim, [70]);
    const e = sim.enemies[0]!;
    (sim as any).hitPlayer(20, e, { launch: true, dir: 1, hitstun: 400 });
    expect(sim.player.state).toBe('launched');
    expect(sim.player.hp).toBe(80);
    let guard = 0;
    while (sim.player.state === 'launched' && guard++ < 120) { e.ai.cooldownMs = 99999; sim.stepFixed(emptyFrame()); }
    expect(sim.player.state).toBe('down');
    expect(sim.player.invulnMs).toBeGreaterThanOrEqual(700);
    expect((sim as any).hitPlayer(50, e, {})).toBe(false);
    while (sim.player.state !== 'idle' && guard++ < 300) {
      e.ai.cooldownMs = 99999; sim.stepFixed(emptyFrame());
      expect(sim.player.hp).toBe(80);
    }
    expect(sim.player.invulnMs).toBeGreaterThan(0);
    expect((sim as any).hitPlayer(50, e, {})).toBe(false);
  });
});

describe('Utility pickups and item slot', () => {
  it('Ink Soda (+35 MP) and Paint Carton (+30 HP) apply on touch and emit pickup events', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 50, hp: 40 });
    ready(sim);
    park(sim, [350]);
    sim.spawnPickup('ink_soda', sim.player.x + 8, sim.player.y, { z: 0, vz: 0 });
    sim.spawnPickup('paint_carton', sim.player.x + 8, sim.player.y, { z: 0, vz: 0 });
    sim.takeEvents();
    ms(sim, 60);
    expect(sim.player.ink).toBe(85);
    expect(sim.player.hp).toBe(70);
    const evs = sim.takeEvents().filter((ev) => ev.type === 'pickup');
    expect(evs.map((ev) => ev.kind).sort()).toEqual(['ink_soda', 'paint_carton']);
    // MP never exceeds 100
    sim.player.ink = 90;
    sim.spawnPickup('ink_soda', sim.player.x + 8, sim.player.y, { z: 0, vz: 0 });
    ms(sim, 40);
    expect(sim.player.ink).toBe(100);
  });

  it('Guard Badge absorbs the next hit completely and grants 0.5s of invulnerability', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 50 });
    ready(sim);
    park(sim, [70]);
    const e = sim.enemies[0]!;
    sim.spawnPickup('guard_badge', sim.player.x + 8, sim.player.y, { z: 0, vz: 0 });
    ms(sim, 40);
    expect(sim.player.shield).toBe(1);
    sim.takeEvents();
    const hp = sim.player.hp;
    expect((sim as any).hitPlayer(40, e, { launch: true, dir: 1 })).toBe(true);
    expect(sim.player.hp).toBe(hp);
    expect(sim.player.shield).toBe(0);
    expect(sim.player.state).not.toBe('launched');
    expect(sim.player.invulnMs).toBeGreaterThanOrEqual(480);
    expect(sim.takeEvents().some((ev) => ev.type === 'shieldAbsorb')).toBe(true);
    // still invulnerable right after
    expect((sim as any).hitPlayer(40, e, {})).toBe(false);
    ms(sim, 520);
    expect((sim as any).hitPlayer(5, e, {})).toBe(true);
    expect(sim.player.hp).toBe(hp - 5);
  });

  it('Chroma Bomb is stored in one item slot; the next Attack throws it for 20 damage + knockdown', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 50 });
    ready(sim);
    const e = sim.enemies[0]!;
    e.ai.cooldownMs = 99999; e.armor = false; e.maxHp = 200; e.hp = 200;
    e.x = sim.player.x + 300; e.y = sim.player.y;
    sim.spawnPickup('chroma_bomb', sim.player.x + 8, sim.player.y, { z: 0, vz: 0 });
    ms(sim, 40);
    expect(sim.heldItem).toBe('chroma_bomb');
    expect(sim.debugSnapshot().player.heldItem).toBe('chroma_bomb');
    // A second bomb stays on the floor while the slot is full.
    sim.spawnPickup('chroma_bomb', sim.player.x + 8, sim.player.y, { z: 0, vz: 0 });
    ms(sim, 30);
    expect(sim.pickups.length).toBe(1);
    // Move that spare bomb out of reach so it is not auto-collected when the slot empties.
    sim.pickups[0]!.x = 1100; sim.pickups[0]!.y = 640;
    // Next Attack = throw, not a jab.
    sim.player.facing = 1;
    sim.stepFixed({ ...emptyFrame(), attack: true });
    expect(sim.debugSnapshot().player.attack).toBe('item_throw');
    expect(sim.heldItem).toBeNull();
    // let the throw release and the bomb land near x + 200
    for (let i = 0; i < 30; i++) { e.ai.cooldownMs = 99999; sim.stepFixed(emptyFrame()); }
    expect(sim.blasts.some((b) => b.kind === 'bomb' && b.source === 'player')).toBe(true);
    const blast = sim.blasts.find((b) => b.kind === 'bomb' && b.source === 'player')!;
    const bx = blast.x; const by = blast.y;
    e.x = bx; e.y = by; e.armor = false;
    const hp = e.hp;
    for (let i = 0; i < 40; i++) {
      e.ai.cooldownMs = 99999;
      if (e.state === 'spawn' || e.state === 'idle' || e.state === 'move') { e.x = bx; e.y = by; }
      sim.stepFixed(emptyFrame());
    }
    expect(e.hp).toBe(hp - 20);
    expect(['launched', 'down', 'hurt']).toContain(e.state);
  });

  it('leftover pickups are auto-collected on room clear, and leftover room-clear MP is awarded', () => {
    const sim = makeSim({ waves: [['dull']], ink: 50, hp: 40 });
    ready(sim);
    sim.spawnPickup('paint_carton', 1100, 600, { z: 0, vz: 0 });
    sim.takeEvents();
    (sim as any).hitEnemy(sim.enemies[0]!, 999, { sourceKind: 'finisher', dir: 1 });
    sim.stepFixed(emptyFrame());
    expect(sim.phase).toBe('victory');
    expect(sim.player.hp).toBe(70);
    expect(sim.player.ink).toBe(73); // +3 finisher hit, +20 room clear
    expect(sim.pickups.length).toBe(0);
    expect(sim.takeEvents().some((ev) => ev.type === 'pickup' && ev.kind === 'paint_carton')).toBe(true);
  });
});
