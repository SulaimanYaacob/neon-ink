import { describe, it, expect } from 'vitest';
import {
  CombatSim, STEP_MS, emptyFrame, ENEMY_DOWN_MS, ENEMY_GETUP_MS, WAKE_GRACE_MS, ROLL_MS,
  type CombatInit, type InputFrameLike,
} from '../../src/game/combat';
import { ARENA_MAX_X } from '../../src/game/data';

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

/** Advance until the initial wave has finished its side-lane warnings and run-in. */
function ready(sim: CombatSim): void {
  let guard = 0;
  while (sim.enemies.some((e) => e.state === 'spawn') && guard++ < 320) sim.stepFixed(emptyFrame());
  ms(sim, 40);
}

/** Press Attack for one frame (after Pickup / Crit detection); leaves the action running. */
function pressAttack(sim: CombatSim, frame: Partial<InputFrameLike> = {}): void {
  sim.stepFixed({ ...emptyFrame(), ...frame, attack: true });
}

/** Run right into the opened exit gate until the stage reports readyToFinish (or frame cap). */
function runToExit(sim: CombatSim, maxFrames = 420): void {
  for (let i = 0; i < maxFrames && !sim.readyToFinish; i++) {
    const dy = sim.player.y < 575 ? 0.7 : sim.player.y > 595 ? -0.7 : 0;
    sim.stepFixed({ ...emptyFrame(), moveX: 1, moveY: dy });
  }
}

/** Spend/select MP right before an action so regen drift doesn't blur cost assertions. */
function setInk(sim: CombatSim, n: number): void {
  sim.player.ink = n;
}

/** Freeze the AI and park all living enemies next to the player (same depth). */
function park(sim: CombatSim, dxs: number[]): void {
  const enemies = sim.enemies.filter((e) => !e.dead);
  enemies.forEach((e, i) => {
    e.ai.cooldownMs = 99999;
    e.ai.token = false;
    e.armor = false;
    e.state = 'idle';
    e.x = sim.player.x + (dxs[i] ?? dxs[dxs.length - 1] ?? 60);
    e.y = sim.player.y;
  });
  // Specials keep the current facing (unlike basic attacks), so face the first parked enemy.
  const first = dxs[0] ?? 60;
  if (first !== 0) sim.player.facing = first > 0 ? 1 : -1;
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
    // Hold guard past the 180 ms Perfect Parry window so this is a normal block.
    ms(sim, 260, { defend: true });
    expect(sim.player.state).toBe('guard');
    expect(sim.guardFreshMs).toBe(0);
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
    expect(sim.player.rollIFramesMs).toBeGreaterThanOrEqual(250);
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
    setInk(sim, 80);
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true });
    expect(sim.player.state).toBe('attack');
    expect(sim.debugSnapshot().player.attack).toBe('burst');
    expect(sim.player.ink).toBeCloseTo(45, 1);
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
    setInk(sim, 60);
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true, moveX: 1 });
    expect(sim.debugSnapshot().player.attack).toBe('chroma_wave');
    expect(sim.player.facing).toBe(1);
    expect(sim.player.ink).toBeCloseTo(35, 1);
    // keep both enemies in the lane as the wave passes through
    const ax = a!.x; const bx = b!.x; const py = sim.player.y;
    for (let i = 0; i < 45; i++) {
      a!.x = ax; b!.x = bx; a!.y = py; b!.y = py; a!.ai.cooldownMs = 99999; b!.ai.cooldownMs = 99999;
      sim.stepFixed(emptyFrame());
    }
    expect(a!.hp).toBe(hpa - sim.getChromaWaveDamage());
    expect(b!.hp).toBe(hpb - sim.getChromaWaveDamage());
    // No more MP is spent after the cost; passive regen only nudges it upward.
    expect(sim.player.ink).toBeGreaterThanOrEqual(35);
    expect(sim.player.ink).toBeLessThan(37);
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
    // Regular enemies launch on a clean hit; strong enemies need their poise broken first.
    const sim = makeSim({ waves: [['dull']], ink: 50 });
    ready(sim);
    park(sim, [70]);
    const e = sim.enemies[0]!;
    e.maxHp = 60; e.hp = 60;
    const hp = e.hp;
    setInk(sim, 50);
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true, moveY: -1 });
    expect(sim.debugSnapshot().player.attack).toBe('rising_ink');
    expect(sim.player.ink).toBeCloseTo(20, 1);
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
    setInk(flow, 30);
    flow.stepFixed({ ...emptyFrame(), defend: true, attack: true, moveY: -1 });
    expect(flow.debugSnapshot().player.attack).toBe('rising_ink');
    expect(flow.player.ink).toBeCloseTo(6, 1);
  });

  it('Defend + Down + Attack = Paint Slam (30 MP, ground AoE hits both sides)', () => {
    const sim = makeSim({ waves: [['gilded', 'gilded']], ink: 50 });
    ready(sim);
    park(sim, [85, -85]);
    const [a, b] = sim.enemies;
    const hpa = a!.hp; const hpb = b!.hp;
    setInk(sim, 50);
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true, moveY: 1 });
    expect(sim.debugSnapshot().player.attack).toBe('paint_slam');
    expect(sim.player.ink).toBeCloseTo(20, 1);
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
    setInk(sim, 50);
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true });
    expect(sim.debugSnapshot().player.attack).toBe('paint_slam');
    expect(sim.player.ink).toBeCloseTo(20, 1);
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
    setInk(sim, 100);
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true, moveX: 1 });
    expect(sim.debugSnapshot().player.attack).toBe('chroma_wave');
    ms(sim, 600);
    ms(sim, 80, { defend: true });
    setInk(sim, 100);
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true });
    expect(sim.debugSnapshot().player.attack).toBe('burst');
    expect(sim.player.ink).toBeCloseTo(65, 1);
  });

  it('insufficient MP flashes an error event and does not start the special', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 10 });
    ready(sim);
    park(sim, [80]);
    setInk(sim, 10);
    sim.takeEvents();
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true });
    const evs = sim.takeEvents();
    expect(evs.some((ev) => ev.type === 'noMp' && ev.amount === 35)).toBe(true);
    expect(sim.player.attack).toBeNull();
    expect(sim.player.ink).toBeCloseTo(10, 1);
    expect(sim.player.state).toBe('guard');
  });

  it('MP economy: clean melee hits grant +3 MP, room clear grants +20 MP', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 50 });
    ready(sim);
    park(sim, [58]);
    const e = sim.enemies[0]!;
    setInk(sim, 50);
    sim.stepFixed({ ...emptyFrame(), attack: true });
    for (let i = 0; i < 12; i++) {
      e.ai.cooldownMs = 99999; e.armor = false;
      if (e.state === 'idle' || e.state === 'move') { e.x = sim.player.x + 58; e.y = sim.player.y; }
      sim.stepFixed(emptyFrame());
    }
    // +3 hit + ~0.4 passive regen over 12 frames (2 MP/s)
    expect(sim.player.ink).toBeGreaterThan(53.2);
    expect(sim.player.ink).toBeLessThan(53.7);

    const clear = makeSim({ waves: [['dull']], ink: 50 });
    ready(clear);
    setInk(clear, 50);
    (clear as any).hitEnemy(clear.enemies[0]!, 999, { sourceKind: 'finisher', dir: 1 });
    clear.stepFixed(emptyFrame());
    expect(clear.phase).toBe('victory');
    // killing blow is a direct melee hit (+3) and room clear adds +20 → ~73 (+ one tick of regen)
    expect(clear.player.ink).toBeGreaterThan(73);
    expect(clear.player.ink).toBeLessThan(73.2);
  });
});

describe('Knockdown invulnerability (down → getup → 150 ms wake grace)', () => {
  it('an enemy cannot be damaged, launched or status-hit until fully standing plus grace; then hits connect again', () => {
    const sim = makeSim({ waves: [['dull']], tags: { stain: 1 } });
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
    const sim = makeSim({ waves: [['dull']], ink: 60 });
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

describe('Utility pickups: manual pickup only', () => {
  it('items are NOT collected on contact; standing on them does nothing until Attack is pressed', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 50, hp: 40 });
    ready(sim);
    park(sim, [350]);
    setInk(sim, 50);
    sim.spawnPickup('ink_soda', sim.player.x + 8, sim.player.y, { z: 0, vz: 0 });
    sim.spawnPickup('paint_carton', sim.player.x + 8, sim.player.y, { z: 0, vz: 0 });
    sim.takeEvents();
    // Standing right on top of both items for 120 ms: nothing is collected (only passive MP regen).
    ms(sim, 120);
    expect(sim.player.hp).toBe(40);
    expect(sim.player.ink).toBeGreaterThan(50);
    expect(sim.player.ink).toBeLessThan(50.5);
    expect(sim.pickups.length).toBe(2);
    expect(sim.takeEvents().some((ev) => ev.type === 'pickup')).toBe(false);
    const prompt = sim.pickupPrompt();
    expect(prompt).not.toBeNull();
    expect(prompt!.usable).toBe(true);

    // Attack picks up the nearest item instead of swinging; a pickup pose plays briefly.
    pressAttack(sim);
    expect(sim.player.state).toBe('pickup');
    expect(sim.pickups.length).toBe(1);
    expect(sim.player.ink).toBeGreaterThan(84.5);
    expect(sim.player.hp).toBe(40);
    const first = sim.takeEvents().filter((ev) => ev.type === 'pickup');
    expect(first.length).toBe(1);
    expect(['ink_soda', 'paint_carton']).toContain(first[0]!.kind);

    // After the short pickup lock, Attack picks up the remaining item and does not swing.
    ms(sim, 220);
    expect(sim.player.state).toBe('idle');
    pressAttack(sim);
    expect(sim.player.state).toBe('pickup');
    expect(sim.pickups.length).toBe(0);
    expect(sim.player.hp === 70 || sim.player.ink > 99).toBe(true);
    // MP never exceeds 100.
    sim.player.ink = 90;
    sim.spawnPickup('ink_soda', sim.player.x + 4, sim.player.y, { z: 0, vz: 0 });
    ms(sim, 220);
    pressAttack(sim);
    expect(sim.player.ink).toBe(100);
  });

  it('blocked items stay on the floor with a reason; Attack falls back to a normal jab', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 50, hp: 100 });
    ready(sim);
    park(sim, [400]);
    setInk(sim, 100);
    sim.spawnPickup('ink_soda', sim.player.x + 4, sim.player.y, { z: 0, vz: 0 });
    sim.spawnPickup('paint_carton', sim.player.x - 20, sim.player.y + 10, { z: 0, vz: 0 });
    sim.spawnPickup('guard_badge', sim.player.x + 20, sim.player.y + 10, { z: 0, vz: 0 });
    ms(sim, 40);
    const prompt = sim.pickupPrompt();
    expect(prompt).toMatchObject({ kind: 'ink_soda', usable: false, reason: 'MP FULL' });
    pressAttack(sim);
    expect(sim.debugSnapshot().player.attack).toBe('jab');
    expect(sim.pickups.length).toBe(3);
    expect(sim.player.ink).toBe(100);
    // Badge already active blocks another badge; hp full blocks a carton.
    ms(sim, 400);
    sim.player.ink = 20; sim.player.shield = 1;
    // move the soda away so the badge/carton are the nearest candidates
    sim.pickups.find((p) => p.kind === 'ink_soda')!.x = 1100;
    sim.takeEvents();
    pressAttack(sim);
    expect(sim.player.ink).toBeLessThan(21); // no item taken → normal jab, no soda applied
    expect(sim.pickups.some((p) => p.kind === 'guard_badge')).toBe(true);
    expect(sim.pickups.some((p) => p.kind === 'paint_carton')).toBe(true);
  });

  it('Guard Badge is picked up with Attack, then absorbs the next hit + grants 0.5s invulnerability', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 50 });
    ready(sim);
    park(sim, [70]);
    const e = sim.enemies[0]!;
    sim.spawnPickup('guard_badge', sim.player.x + 8, sim.player.y, { z: 0, vz: 0 });
    ms(sim, 40);
    expect(sim.player.shield).toBe(0);
    pressAttack(sim);
    expect(sim.heldItem).toBeNull();
    expect(sim.player.shield).toBe(1);
    ms(sim, 220);
    sim.takeEvents();
    const hp = sim.player.hp;
    expect((sim as any).hitPlayer(40, e, { launch: true, dir: 1 })).toBe(true);
    expect(sim.player.hp).toBe(hp);
    expect(sim.player.shield).toBe(0);
    expect(sim.player.state).not.toBe('launched');
    expect(sim.player.invulnMs).toBeGreaterThanOrEqual(480);
    expect(sim.takeEvents().some((ev) => ev.type === 'shieldAbsorb')).toBe(true);
    expect((sim as any).hitPlayer(40, e, {})).toBe(false);
    ms(sim, 520);
    expect((sim as any).hitPlayer(5, e, {})).toBe(true);
    expect(sim.player.hp).toBe(hp - 5);
  });

  it('Chroma Bomb lives in one slot; second bomb is blocked with SLOT FULL; next Attack throws for 20 damage + knockdown', () => {
    const sim = makeSim({ waves: [['dull']], ink: 50 });
    ready(sim);
    const e = sim.enemies[0]!;
    e.ai.cooldownMs = 99999; e.armor = false; e.maxHp = 200; e.hp = 200;
    e.x = sim.player.x + 300; e.y = sim.player.y;
    sim.spawnPickup('chroma_bomb', sim.player.x + 8, sim.player.y, { z: 0, vz: 0 });
    ms(sim, 40);
    expect(sim.heldItem).toBeNull(); // no touch pickup
    pressAttack(sim);
    expect(sim.heldItem).toBe('chroma_bomb');
    expect(sim.debugSnapshot().player.heldItem).toBe('chroma_bomb');
    ms(sim, 220);
    // A second bomb stays on the floor and cannot be picked while the slot is full.
    sim.spawnPickup('chroma_bomb', sim.player.x + 8, sim.player.y, { z: 0, vz: 0 });
    ms(sim, 40);
    expect(sim.pickups.length).toBe(1);
    expect(sim.pickupPrompt()).toMatchObject({ kind: 'chroma_bomb', usable: false, reason: 'SLOT FULL' });
    // Move that spare bomb away; it stays there.
    sim.pickups[0]!.x = 1100; sim.pickups[0]!.y = 640;
    // Next Attack (not near a usable pickup) = throw, not a jab.
    sim.player.facing = 1;
    pressAttack(sim);
    expect(sim.debugSnapshot().player.attack).toBe('item_throw');
    expect(sim.heldItem).toBeNull();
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
    // The spare bomb was not vacuumed up later either.
    expect(sim.pickups.length).toBe(1);
  });

  it('leftover items stay on the floor after room clear (no auto-collect) and can still be picked up manually', () => {
    const sim = makeSim({ waves: [['dull']], ink: 50, hp: 40 });
    ready(sim);
    sim.spawnPickup('paint_carton', 1100, 600, { z: 0, vz: 0 });
    setInk(sim, 50);
    sim.takeEvents();
    (sim as any).hitEnemy(sim.enemies[0]!, 999, { sourceKind: 'finisher', dir: 1 });
    sim.stepFixed(emptyFrame());
    expect(sim.phase).toBe('victory');
    expect(sim.player.hp).toBe(40); // not auto-collected
    expect(sim.pickups.length).toBe(1);
    expect(sim.player.ink).toBeGreaterThan(73); // +3 hit, +20 clear, one regen tick
    expect(sim.player.ink).toBeLessThan(73.2);
    expect(sim.takeEvents().some((ev) => ev.type === 'pickup')).toBe(false);

    // Walk up to the carton, then Attack to pick it up during the cleared state.
    sim.player.x = 1080; sim.player.y = 600;
    ms(sim, 20);
    expect(sim.pickupPrompt()).toMatchObject({ kind: 'paint_carton', usable: true });
    pressAttack(sim);
    expect(sim.player.hp).toBe(70);
    expect(sim.pickups.length).toBe(0);
  });
});

describe('Gradual MP regeneration + Steady Drip perk', () => {
  it('regenerates about 2 MP/s in a live fight; stops once the room is cleared; caps at 100', () => {
    const sim = makeSim({ waves: [['gilded']] });
    ready(sim);
    park(sim, [400]);
    expect(sim.player.ink).toBeGreaterThan(52.5); // regen ticked during the 1.4s spawn wait
    setInk(sim, 50);
    ms(sim, 1000);
    expect(sim.player.ink).toBeCloseTo(52, 1);
    setInk(sim, 50);
    ms(sim, 500);
    expect(sim.player.ink).toBeCloseTo(51, 1);
    // Cap
    setInk(sim, 99);
    ms(sim, 1000);
    expect(sim.player.ink).toBe(100);
    // No regen in hitstop
    setInk(sim, 40);
    sim.hitstopMs = 120;
    ms(sim, 100);
    expect(sim.player.ink).toBe(40);
    sim.hitstopMs = 0;
    // No regen after victory
    sim.player.ink = 40;
    (sim as any).hitEnemy(sim.enemies[0]!, 99999, { sourceKind: 'finisher', dir: 1 });
    sim.stepFixed(emptyFrame());
    const afterClear = sim.player.ink;
    expect(afterClear).toBeGreaterThan(60);
    ms(sim, 1000);
    expect(sim.player.ink).toBe(afterClear);
  });

  it('Steady Drip raises only regeneration; MP-gain tags also scale it; all stack correctly', () => {
    const base = makeSim({ waves: [['gilded']] });
    expect(base.mpRegenRate()).toBeCloseTo(2, 3);
    ready(base);
    park(base, [400]);
    base.player.ink = 50;
    ms(base, 1000);
    const baseGain = base.player.ink - 50;
    expect(baseGain).toBeCloseTo(2, 2);

    const drip1 = makeSim({ waves: [['gilded']], tags: { steady_drip: 1 } });
    expect(drip1.mpRegenRate()).toBeCloseTo(2.8, 3);
    const drip2 = makeSim({ waves: [['gilded']], tags: { steady_drip: 2 } });
    expect(drip2.mpRegenRate()).toBeCloseTo(3.6, 3);
    ready(drip2);
    park(drip2, [400]);
    drip2.player.ink = 50;
    ms(drip2, 1000);
    expect(drip2.player.ink - 50).toBeCloseTo(baseGain * 1.8, 1);

    // Existing "MP gain" effects (Ink style, Quick Dry, Overflow) also multiply regen.
    expect(makeSim({ waves: [['gilded']], style: 'ink' }).mpRegenRate()).toBeCloseTo(2.5, 3);
    expect(makeSim({ waves: [['gilded']], tags: { quick_dry: 1 } }).mpRegenRate()).toBeCloseTo(2.4, 3);
    expect(makeSim({ waves: [['gilded']], tags: { overflow: 2 } }).mpRegenRate()).toBeCloseTo(2.6, 3);
    expect(makeSim({ waves: [['gilded']], style: 'ink', tags: { quick_dry: 2, overflow: 2, steady_drip: 2 } }).mpRegenRate())
      .toBeCloseTo(2 * 1.25 * 1.4 * 1.3 * 1.8, 2);

    // Steady Drip is not a discrete gain booster: hit MP still x1.0 (no Quick Dry / Overflow / Ink).
    const hit = makeSim({ waves: [['dull']], tags: { steady_drip: 2 } });
    ready(hit);
    park(hit, [58]);
    hit.player.ink = 50;
    (hit as any).hitEnemy(hit.enemies[0]!, 1, { sourceKind: 'jab', dir: 1, noStain: true });
    expect(hit.player.ink).toBeCloseTo(53, 1);
  });
});

describe('Perfect Parry -> Crit Sweep', () => {
  it('a fresh Defend tap inside 0.18s negates a hit with no chip and no stagger, recoils the attacker, and opens the crit window', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    park(sim, [70]);
    const e = sim.enemies[0]!;
    e.maxHp = 100; e.hp = 100; e.ai.cooldownMs = 99999;
    sim.takeEvents();
    sim.stepFixed({ ...emptyFrame(), defend: true });
    expect(sim.player.state).toBe('guard');
    expect(sim.guardFreshMs).toBeGreaterThan(150);
    const hp = sim.player.hp;
    const parried = (sim as any).hitPlayer(20, e, { launch: true, dir: 1, hitstop: 70, stagger: 24 });
    expect(parried).toBe(true);
    expect(sim.player.hp).toBe(hp);
    expect(sim.player.state).toBe('guard');
    expect(sim.guardStagger).toBe(0);
    expect(sim.parryCritMs).toBeGreaterThan(560);
    expect(sim.guardFreshMs).toBe(0);
    // Attacker recoils instead of following through.
    expect(e.state).toBe('hurt');
    expect(e.attack).toBeNull();
    expect(e.stateMs).toBeGreaterThan(350);
    const evs = sim.takeEvents();
    expect(evs.some((ev) => ev.type === 'parry')).toBe(true);
    expect(evs.some((ev) => ev.type === 'guardHit')).toBe(false);
    // The 250 ms safety window blocks follow-up multi-hits without spending the crit window.
    expect((sim as any).hitPlayer(20, e, {})).toBe(false);
    expect(sim.parryCritMs).toBeGreaterThan(500);
  });

  it('holding guard past the window is a normal block, not a parry', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    park(sim, [70]);
    const e = sim.enemies[0]!; e.ai.cooldownMs = 99999;
    ms(sim, 260, { defend: true });
    expect(sim.player.state).toBe('guard');
    expect(sim.guardFreshMs).toBe(0);
    const hp = sim.player.hp;
    sim.takeEvents();
    (sim as any).hitPlayer(20, e, { launch: true, dir: 1, stagger: 22 });
    expect(sim.player.hp).toBe(hp - 4); // 20% chip
    expect(sim.guardStagger).toBe(22);
    expect(sim.parryCritMs).toBe(0);
    const evs = sim.takeEvents();
    expect(evs.some((ev) => ev.type === 'guardHit')).toBe(true);
    expect(evs.some((ev) => ev.type === 'parry')).toBe(false);
  });

  it('holding Defend through a landing or recovery starts guard without arming Perfect Parry', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    park(sim, [300]);
    const e = sim.enemies[0]!; e.ai.cooldownMs = 99999;
    // Jump, hold Defend in the air, and keep holding it through the landing.
    sim.stepFixed({ ...emptyFrame(), jump: true });
    let guard = 0;
    for (let i = 0; i < 120 && sim.player.state !== 'guard'; i++) {
      sim.stepFixed({ ...emptyFrame(), defend: true });
      guard++;
    }
    expect(guard).toBeGreaterThan(3);
    expect(sim.player.state).toBe('guard');
    expect(sim.guardFreshMs).toBe(0); // held Defend never arms the parry window
    const hp = sim.player.hp;
    sim.takeEvents();
    (sim as any).hitPlayer(20, e, { dir: 1, stagger: 22, hitstop: 0 });
    expect(sim.player.hp).toBe(hp - 4); // normal chip block
    expect(sim.guardStagger).toBe(22);
    expect(sim.parryCritMs).toBe(0);
    expect(sim.takeEvents().some((ev) => ev.type === 'parry')).toBe(false);
  });

  it('Attack during the crit window performs Crit Sweep: 0 MP, 360° AoE, launches, uses one window', () => {
    const sim = makeSim({ waves: [['dull', 'dull', 'dull']], ink: 50 });
    ready(sim);
    park(sim, [60, -70, 300]);
    const [a, b, far] = sim.enemies;
    for (const e of [a!, b!, far!]) { e.maxHp = 80; e.hp = 80; e.ai.cooldownMs = 99999; e.ai.token = false; }
    setInk(sim, 50);
    // Fresh guard + parry a hit from the first Dull.
    sim.stepFixed({ ...emptyFrame(), defend: true });
    (sim as any).hitPlayer(20, a, { launch: true, dir: 1, stagger: 22 });
    expect(sim.parryCritMs).toBeGreaterThan(500);
    // Press Attack while still holding Defend: crit wins over the neutral super.
    // The parry's 55 ms hitstop delays action resolution for a few frames; the input buffer carries it through.
    setInk(sim, 50);
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true });
    for (let i = 0; i < 4; i++) {
      a!.x = sim.player.x + 60; a!.y = sim.player.y; a!.ai.cooldownMs = 99999;
      b!.x = sim.player.x - 70; b!.y = sim.player.y; b!.ai.cooldownMs = 99999;
      far!.x = sim.player.x + 300; far!.y = sim.player.y; far!.ai.cooldownMs = 99999;
      sim.stepFixed({ ...emptyFrame(), defend: true });
    }
    expect(sim.debugSnapshot().player.attack).toBe('crit_sweep');
    expect(sim.player.ink).toBeCloseTo(50, 1); // no MP was spent (within one regen tick)
    expect(sim.parryCritMs).toBe(0);
    sim.takeEvents();
    for (let i = 0; i < 22; i++) {
      a!.x = sim.player.x + 60; a!.y = sim.player.y; a!.ai.cooldownMs = 99999;
      b!.x = sim.player.x - 70; b!.y = sim.player.y; b!.ai.cooldownMs = 99999;
      far!.x = sim.player.x + 300; far!.y = sim.player.y; far!.ai.cooldownMs = 99999;
      sim.stepFixed(emptyFrame());
    }
    expect(a!.hp).toBe(80 - Math.round(sim.getCritDamage()));
    expect(b!.hp).toBe(80 - Math.round(sim.getCritDamage()));
    expect(far!.hp).toBe(80); // outside 160 px radius
    expect(['launched', 'down', 'hurt']).toContain(a!.state);
    expect(sim.takeEvents().some((ev) => ev.type === 'crit')).toBe(true);
    // The window is consumed: a second buffered Attack is not another crit.
    sim.debugSnapshot();
    expect(sim.parryCritMs).toBe(0);
  });

  it('crit window expires after 0.6s; the next Defend + Attack is a normal super', () => {
    const sim = makeSim({ waves: [['dull']], ink: 80 });
    ready(sim);
    park(sim, [300]);
    const e = sim.enemies[0]!; e.ai.cooldownMs = 99999; e.maxHp = 200; e.hp = 200;
    sim.stepFixed({ ...emptyFrame(), defend: true });
    (sim as any).hitPlayer(20, e, { dir: 1 });
    expect(sim.parryCritMs).toBeGreaterThan(500);
    ms(sim, 720, { defend: true }, holdParked(sim, [300]));
    expect(sim.player.state).toBe('guard');
    expect(sim.parryCritMs).toBe(0);
    setInk(sim, 80);
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true });
    expect(sim.debugSnapshot().player.attack).toBe('burst');
    expect(sim.player.ink).toBeCloseTo(45, 1);
  });

  it('Crit Sweep takes priority over a held Chroma Bomb (the bomb is not thrown)', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 50 });
    ready(sim);
    park(sim, [400]);
    const e = sim.enemies[0]!; e.ai.cooldownMs = 99999;
    // Manually pick up a bomb first (Attack near the item).
    sim.spawnPickup('chroma_bomb', sim.player.x + 6, sim.player.y, { z: 0, vz: 0 });
    ms(sim, 240);
    pressAttack(sim);
    expect(sim.heldItem).toBe('chroma_bomb');
    ms(sim, 220);
    // Parry, then Attack: crit, not bomb throw. (Step past the parry hitstop while holding Defend.)
    sim.stepFixed({ ...emptyFrame(), defend: true });
    (sim as any).hitPlayer(20, e, { dir: 1 });
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true });
    for (let i = 0; i < 4; i++) sim.stepFixed({ ...emptyFrame(), defend: true });
    expect(sim.debugSnapshot().player.attack).toBe('crit_sweep');
    expect(sim.heldItem).toBe('chroma_bomb');
  });
});

describe('Guard stagger and Guard Break', () => {
  it('blocked hits fill stagger; at 100 the guard breaks, Rin is stunned/vulnerable, and the meter resets', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    park(sim, [90]);
    const e = sim.enemies[0]!; e.ai.cooldownMs = 99999;
    ms(sim, 250, { defend: true }); // past parry window
    const hp0 = sim.player.hp;
    (sim as any).hitPlayer(20, e, { dir: 1, stagger: 60, hitstop: 0 });
    expect(sim.player.state).toBe('guard');
    expect(sim.guardStagger).toBe(60);
    expect(hp0 - sim.player.hp).toBe(4); // chip only
    // Releasing guard does not wipe accumulated stagger.
    ms(sim, 80);
    expect(sim.player.state).not.toBe('guard');
    expect(sim.guardStagger).toBeGreaterThan(59);
    sim.stepFixed({ ...emptyFrame(), defend: true });
    expect(sim.player.state).toBe('guard');
    ms(sim, 240, { defend: true }, holdParked(sim, [90])); // past parry window again
    sim.takeEvents();
    const hp1 = sim.player.hp;
    (sim as any).hitPlayer(20, e, { dir: 1, stagger: 50, hitstop: 0 });
    expect(sim.player.state).toBe('guardBroken');
    expect(sim.guardStagger).toBe(0);
    expect(hp1 - sim.player.hp).toBe(4); // breaking hit is still chip-only
    const evs = sim.takeEvents();
    expect(evs.some((ev) => ev.type === 'guardBreak')).toBe(true);
    expect(sim.player.stateMs).toBeGreaterThan(1100);
    // While guard-broken, inputs do not act (no guard, roll, attack, jump).
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true, jump: true, moveX: 1 });
    expect(sim.player.state).toBe('guardBroken');
    // Hits during the break are NOT chipped: full damage and normal hitstun/knockback.
    const hp2 = sim.player.hp;
    (sim as any).hitPlayer(20, e, { dir: 1, hitstop: 0, stagger: 50 });
    expect(sim.player.hp).toBe(hp2 - 20);
    expect(['hurt', 'launched']).toContain(sim.player.state);
  });

  it('after Guard Break recovery, holding Defend does not auto-guard; a fresh press does', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    park(sim, [90]);
    const e = sim.enemies[0]!; e.ai.cooldownMs = 99999;
    ms(sim, 250, { defend: true });
    (sim as any).hitPlayer(10, e, { dir: 1, stagger: 100, hitstop: 0 });
    expect(sim.player.state).toBe('guardBroken');
    // Keep Defend held all the way through the 1.2s break and beyond.
    ms(sim, 1600, { defend: true }, holdParked(sim, [90]));
    expect(sim.player.state).not.toBe('guard');
    expect(sim.guardLockMs).toBe(0);
    expect((sim as any).needDefendRelease).toBe(true);
    ms(sim, 400, { defend: true }, holdParked(sim, [90]));
    expect(sim.player.state).not.toBe('guard');
    // Release and press again: fresh guard works.
    ms(sim, 40);
    sim.stepFixed({ ...emptyFrame(), defend: true });
    expect(sim.player.state).toBe('guard');
    expect(sim.guardFreshMs).toBeGreaterThan(150); // fresh window re-armed
  });

  it('stagger decays slowly only after 1.2s without blocking, while guarding or not', () => {
    const sim = makeSim({ waves: [['dull']] });
    ready(sim);
    park(sim, [300]);
    const e = sim.enemies[0]!; e.ai.cooldownMs = 99999;
    ms(sim, 250, { defend: true }, holdParked(sim, [300]));
    (sim as any).hitPlayer(20, e, { dir: 1, stagger: 40, hitstop: 0 });
    expect(sim.guardStagger).toBe(40);
    ms(sim, 1100, { defend: true }, holdParked(sim, [300]));
    expect(sim.guardStagger).toBeCloseTo(40, 0); // still in the quiet window
    ms(sim, 1000, { defend: true }, holdParked(sim, [300]));
    // 1.0s of decay at 15/s after the remaining quiet time → ~25 left
    expect(sim.guardStagger).toBeGreaterThan(22);
    expect(sim.guardStagger).toBeLessThan(29);
  });
});

describe('Defend command direction is live-only (stale super regression)', () => {
  it('holding Defend after a directional super and releasing the arrow makes the next Attack a neutral Burst', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 100 });
    ready(sim);
    park(sim, [1000]);
    setInk(sim, 100);
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true, moveX: 1 });
    expect(sim.debugSnapshot().player.attack).toBe('chroma_wave');
    // Keep Defend held, wait out the wave; the arrow is no longer held.
    ms(sim, 600, { defend: true }, holdParked(sim, [1000]));
    expect(sim.player.state).toBe('guard');
    setInk(sim, 100);
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true });
    expect(sim.debugSnapshot().player.attack).toBe('burst');
    expect(sim.player.ink).toBeCloseTo(65, 1);
  });

  it('all three directional supers fall back to Burst with Defend held and no arrow; direction held still picks the super', () => {
    for (const [dirInput, expected] of [
      [{ moveX: 1 }, 'chroma_wave'],
      [{ moveX: -1 }, 'chroma_wave'],
      [{ moveY: -1 }, 'rising_ink'],
      [{ moveY: 1 }, 'paint_slam'],
    ] as Array<[Partial<InputFrameLike>, string]>) {
      const sim = makeSim({ waves: [['gilded']], ink: 100 });
      ready(sim);
      park(sim, [1000]);
      setInk(sim, 100);
      sim.stepFixed({ ...emptyFrame(), defend: true, attack: true, ...dirInput });
      expect(sim.debugSnapshot().player.attack).toBe(expected);
      ms(sim, 750, { defend: true }, holdParked(sim, [1000]));
      if (sim.player.state !== 'guard') ms(sim, 100, { defend: true }, holdParked(sim, [1000]));
      setInk(sim, 100);
      // No arrow currently held, Defend still down → must be Ink Burst, never the previous direction.
      sim.stepFixed({ ...emptyFrame(), defend: true, attack: true });
      expect(sim.debugSnapshot().player.attack).toBe('burst');
    }
  });

  it('a half-released analog stick (0.4) is neutral for super selection', () => {
    const sim = makeSim({ waves: [['gilded']], ink: 100 });
    ready(sim);
    park(sim, [500]);
    setInk(sim, 100);
    sim.stepFixed({ ...emptyFrame(), defend: true, attack: true, moveX: 0.4 });
    expect(sim.debugSnapshot().player.attack).toBe('burst');
  });
});

describe('Strong-enemy poise (no easy stunlocks)', () => {
  it('Gilded and Neo Rusher absorb hits until poise breaks; weak enemies still flinch normally', () => {
    const sim = makeSim({ waves: [['gilded']] });
    ready(sim);
    park(sim, [60]);
    const e = sim.enemies[0]!;
    e.maxHp = 300; e.hp = 300; e.ai.cooldownMs = 99999; e.state = 'idle';
    expect(e.poiseMax).toBe(70);
    sim.takeEvents();
    // A jab deals 4 poise: damage lands, but Gilded does not flinch or stop.
    const dealt = (sim as any).hitEnemy(e, 6, { sourceKind: 'jab', dir: 1, hitstop: 0 });
    expect(dealt).toBe(6);
    expect(e.poise).toBe(66);
    expect(e.state).not.toBe('hurt');
    expect((sim as any).hitEnemy(e, 10, { sourceKind: 'finisher', dir: 1, launch: true, hitstop: 0 })).toBe(10);
    expect(e.poise).toBe(54);
    expect(e.state).not.toBe('launched');
    // A normal hit stance persists (Gilded standing still).
    expect(['idle', 'move', 'attack']).toContain(e.state);

    // Weak enemy: any clean hit flinches immediately.
    const weak = makeSim({ waves: [['dull']] });
    ready(weak);
    park(weak, [60]);
    const d = weak.enemies[0]!; d.maxHp = 200; d.hp = 200; d.ai.cooldownMs = 99999; d.state = 'idle';
    (weak as any).hitEnemy(d, 6, { sourceKind: 'jab', dir: 1, hitstop: 0 });
    expect(d.state).toBe('hurt');
  });

  it('breaking poise cancels the attack and staggers; further hits cannot extend it; recovery refills and fortifies', () => {
    const sim = makeSim({ waves: [['neon_rusher']] });
    ready(sim);
    park(sim, [70]);
    const e = sim.enemies[0]!;
    e.maxHp = 200; e.hp = 200; e.ai.cooldownMs = 99999; e.state = 'idle'; e.ai.token = true;
    // Start its attack so we can prove a poise break cancels windups.
    (sim as any).startEnemyAttack(e, 'neon_dash');
    expect(e.state).toBe('attack');
    sim.takeEvents();
    // Neon Rusher poise is 50; a Crit Sweep (38) + finisher (12) breaks it.
    (sim as any).hitEnemy(e, 1, { sourceKind: 'crit', dir: 1, hitstop: 0, poiseDamage: 38 });
    expect(e.poise).toBe(12);
    expect(e.state).toBe('attack');
    const hpBeforeBreak = e.hp;
    (sim as any).hitEnemy(e, 14, { sourceKind: 'finisher', dir: 1, hitstop: 0, poiseDamage: 12, launch: false });
    expect(e.attack).toBeNull();
    expect(e.poise).toBe(0);
    expect(e.state).toBe('hurt');
    expect(e.stateMs).toBeGreaterThan(600); // break window ~700ms
    expect(e.hp).toBe(hpBeforeBreak - 14);
    const breakEvents = sim.takeEvents();
    expect(breakEvents.some((ev) => ev.type === 'poiseBreak')).toBe(true);
    const stateMsAfterBreak = e.stateMs;
    const hpAfterBreak = e.hp;

    // Extra hits during the break deal damage but never refresh/extend the stagger.
    sim.stepFixed(emptyFrame());
    const beforeExtra = e.stateMs;
    (sim as any).hitEnemy(e, 5, { sourceKind: 'jab', dir: 1, hitstop: 0 });
    expect(e.hp).toBe(hpAfterBreak - 5);
    expect(e.state).toBe('hurt');
    expect(e.stateMs).toBeLessThanOrEqual(beforeExtra);
    expect(e.stateMs).toBeLessThan(stateMsAfterBreak + 1);
    expect(sim.takeEvents().some((ev) => ev.type === 'poiseBreak')).toBe(false);

    // Wait out the break + hitstop; on recovery poise refills, fortifies, and cannot be re-broken.
    ms(sim, 800, {}, () => { e.ai.cooldownMs = 99999; e.ai.token = false; });
    expect(['idle', 'move']).toContain(e.state);
    expect(e.poise).toBe(e.poiseMax);
    expect(e.poiseFortifyMs).toBeGreaterThan(1000);
    sim.takeEvents();
    (sim as any).hitEnemy(e, 6, { sourceKind: 'heavy_dummy' as any, dir: 1, hitstop: 0, poiseDamage: 999 });
    expect(e.poise).toBe(e.poiseMax);
    expect(e.poiseFortifyMs).toBeGreaterThan(900);
    expect(e.state).not.toBe('hurt');
    expect(sim.takeEvents().some((ev) => ev.type === 'poiseBreak')).toBe(false);

    // After fortification expires, poise can be damaged again.
    ms(sim, 1700, {}, () => { e.ai.cooldownMs = 99999; e.ai.token = false; });
    expect(e.poiseFortifyMs).toBe(0);
    (sim as any).hitEnemy(e, 2, { sourceKind: 'finisher', dir: 1, hitstop: 0, poiseDamage: 12 });
    expect(e.poise).toBeLessThan(e.poiseMax);
  });

  it('the boss has a large poise pool; phase 2 refills and fortifies it', () => {
    const sim = makeSim({ waves: [['curator']], ink: 50 });
    // makeSim nodeType is skirmish; spawn with boss wave still works (victory handled by boss death).
    ready(sim);
    const boss = sim.enemies[0]!;
    expect(boss.poiseMax).toBe(140);
    expect(boss.poise).toBe(140);
    boss.ai.cooldownMs = 99999;
    // Repeated light hits do not stunlock the Curator.
    for (let i = 0; i < 5; i++) {
      boss.armor = true;
      (sim as any).hitEnemy(boss, 6, { sourceKind: 'jab', dir: 1, hitstop: 0, poiseDamage: 4 });
    }
    expect(boss.poise).toBe(120);
    expect(boss.state).not.toBe('hurt');
    // Phase transition at half HP refills and fortifies poise.
    (sim as any).hitEnemy(boss, boss.hp - boss.maxHp / 2 + 1, { sourceKind: 'burst', dir: 1, poiseDamage: 0 });
    expect(boss.ai.boss!.phase).toBe(2);
    expect(boss.state).toBe('phase');
    expect(boss.poise).toBe(boss.poiseMax);
    expect(boss.poiseFortifyMs).toBeGreaterThan(3000);
  });
});

describe('Cleared-room exit flow (LF2 stage end)', () => {
  it('victory does not auto-finish: the exit opens, running to the far right gate finishes the stage', () => {
    const sim = makeSim({ waves: [['dull']], ink: 50, hp: 40 });
    ready(sim);
    park(sim, [400]);
    sim.spawnPickup('paint_carton', 900, 600, { z: 0, vz: 0 });
    sim.takeEvents();
    (sim as any).hitEnemy(sim.enemies[0]!, 999, { sourceKind: 'finisher', dir: 1 });
    sim.stepFixed(emptyFrame());
    expect(sim.phase).toBe('victory');
    expect(sim.exitOpen).toBe(true);
    expect(sim.exitReached).toBe(false);
    const evs = sim.takeEvents();
    expect(evs.some((ev) => ev.type === 'roomClear')).toBe(true);
    expect(evs.some((ev) => ev.type === 'exitOpen')).toBe(true);
    // Waiting in place never finishes the stage, no matter how long.
    ms(sim, 2500);
    expect(sim.phase).toBe('victory');
    expect(sim.readyToFinish).toBe(false);
    expect(sim.exitReached).toBe(false);
    // Leftover item stays on the floor and is not auto-collected.
    expect(sim.pickups.length).toBe(1);
    expect(sim.player.hp).toBe(40);
    // Combat inputs are disabled in the cleared room: Attack alone does nothing near no item.
    sim.player.x = 400; sim.player.y = 585;
    pressAttack(sim);
    expect(sim.player.attack).toBeNull();
    // Running right into the gate finishes the stage.
    sim.takeEvents();
    runToExit(sim);
    expect(sim.exitReached).toBe(true);
    expect(sim.readyToFinish).toBe(true);
    expect(sim.takeEvents().some((ev) => ev.type === 'stageExit')).toBe(true);
  });

  it('running to the right edge while enemies are alive does nothing (gate is locked)', () => {
    const sim = makeSim({ waves: [['gilded']] });
    ready(sim);
    park(sim, [400]);
    sim.player.x = ARENA_MAX_X - 2; // teleport to the gate while the enemy lives
    sim.player.y = 585;
    ms(sim, 800, { moveX: 1 }, holdParked(sim, [400]));
    expect(sim.phase).toBe('fighting');
    expect(sim.exitOpen).toBe(false);
    expect(sim.exitReached).toBe(false);
    expect(sim.readyToFinish).toBe(false);
  });

  it('the player can still run, double jump, roll and pick up items after clearing, but earns no MP regen', () => {
    const sim = makeSim({ waves: [['dull']], ink: 50 });
    ready(sim);
    park(sim, [400]);
    (sim as any).hitEnemy(sim.enemies[0]!, 999, { sourceKind: 'finisher', dir: 1 });
    sim.stepFixed(emptyFrame());
    expect(sim.phase).toBe('victory');
    sim.player.x = 300; sim.player.y = 585;
    const inkBefore = sim.player.ink;
    ms(sim, 900, { moveX: 1 });
    expect(sim.player.state).toBe('run');
    expect(sim.player.x).toBeGreaterThan(300 + 250);
    // roll works with Defend + Jump
    sim.stepFixed({ ...emptyFrame(), defend: true, jump: true, moveX: 1 });
    expect(sim.player.state).toBe('roll');
    ms(sim, 360);
    // double jump works (Jump, then Jump again in the air)
    sim.stepFixed({ ...emptyFrame(), jump: true });
    ms(sim, 120);
    const vzBefore = sim.player.vz;
    sim.stepFixed({ ...emptyFrame(), jump: true });
    expect(sim.player.doubleJumped).toBe(true);
    expect(sim.player.vz).toBeGreaterThan(vzBefore);
    expect(sim.player.ink).toBe(inkBefore); // no regen after clear
  });
});
