/**
 * Heuristic input bot used for automated playtests and balance soak runs.
 * It only reads the same debug snapshot a player could see and emits ordinary InputFrames —
 * it never mutates simulation state.
 */
import { COMBAT_MOVES, type CombatDebugSnapshot, type InputFrameLike } from './combat';
import { ARENA_MAX_X, ARENA_MIN_X, FLOOR_MAX_Y, FLOOR_MIN_Y } from './data';

export interface BotState {
  frames: number;
  lastAttackFrame: number;
  lastDashFrame: number;
  lastJumpFrame: number;
  preferredSide: number;
}

interface Danger {
  safeX: number;
  safeY: number;
  urgency: number;
  kind: 'melee' | 'slam' | 'sweep' | 'lane' | 'blast';
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function makeBotState(): BotState {
  return { frames: 0, lastAttackFrame: -100, lastDashFrame: -100, lastJumpFrame: -100, preferredSide: 1 };
}

/** Compute one InputFrame for the given simulation snapshot. */
export function botInputForSnapshot(snap: CombatDebugSnapshot, st: BotState): InputFrameLike {
  st.frames++;
  const frame = st.frames;
  const out: InputFrameLike = { moveX: 0, moveY: 0, attack: false, jump: false, defend: false };
  const p = snap.player;
  // Cleared room: run right into the open exit gate (leftover items are optional).
  if (snap.phase === 'victory') {
    if (p.state === 'guardBroken' || p.state === 'pickup' || p.state === 'down' || p.state === 'getup') return out;
    out.moveX = p.x < 1240 ? 1 : 0;
    out.moveY = p.y < 580 ? 0.6 : p.y > 640 ? -0.6 : 0;
    return out;
  }
  if (snap.phase !== 'fighting' || p.hp <= 0) return out;

  const live = snap.enemies.filter((e) => !e.dead);
  const active = live.filter((e) => e.state !== 'spawn');
  const bossEntity = live.find((e) => e.kind === 'curator');
  const bossPhasing = !!bossEntity && bossEntity.state === 'phase';
  const grounded = p.z <= 10;
  const minX = ARENA_MIN_X + 8;
  const maxX = ARENA_MAX_X - 8;
  const minY = FLOOR_MIN_Y + 12;
  const maxY = FLOOR_MAX_Y - 8;

  // ── 1. Danger assessment (telegraphs + timed blasts) ───────────────────
  const candidates: Danger[] = [];
  if (p.z <= 44 && p.state !== 'down' && p.state !== 'getup') {
    for (const e of snap.enemies) {
      if (e.dead || !e.attack) continue;
      const def = COMBAT_MOVES[e.attack];
      if (!def) continue;
      const t = e.attackT;
      if (t >= def.startup + def.active) continue;
      const fuse = Math.max(0, def.startup - t);
      if (fuse > 900) continue;
      const dir = e.facing;
      const kind = e.attack;
      const fusePulse = 0.35 + 0.65 * (1 - Math.min(1, fuse / Math.max(1, def.startup)));

      if (kind === 'dull_swing' || kind === 'gilded_slam') {
        const cx = e.x + dir * def.offset;
        const halfW = def.width / 2;
        const halfD = def.depth / 2;
        if (Math.abs(p.x - cx) < halfW + 30 && Math.abs(p.y - e.y) < halfD + 22) {
          let side = p.x >= cx ? 1 : -1;
          let safeX = cx + side * (halfW + 52);
          if (safeX < minX || safeX > maxX) {
            side *= -1;
            safeX = cx + side * (halfW + 52);
          }
          candidates.push({ safeX: clamp(safeX, minX, maxX), safeY: clamp(p.y + (p.y >= e.y ? 1 : -1) * 44, minY, maxY), urgency: Math.max(0, fuse * fusePulse), kind: 'melee' });
        }
      } else if (kind === 'rusher_dash' || kind === 'neon_dash' || kind === 'boss_charge') {
        const speed = def.moveSpeed ?? 600;
        const band = def.depth / 2 + 22;
        if (Math.abs(p.y - e.y) < band) {
          // While winding up, the lane runs from the enemy forward across its full active travel.
          const x0 = e.x;
          const x1 = e.x + dir * (speed * (def.active / 1000) + 80);
          const lo = Math.min(x0, x1) - 42;
          const hi = Math.max(x0, x1) + 42;
          if (p.x > lo && p.x < hi) {
            const side = p.y >= e.y ? 1 : -1;
            const safeY = clamp(e.y + side * (band + 30), minY, maxY);
            candidates.push({ safeX: p.x, safeY, urgency: Math.max(0, fuse), kind: 'lane' });
          }
        }
      } else if (kind === 'boss_sweep') {
        const cx = e.x + dir * def.offset;
        const halfW = def.width / 2;
        const halfD = def.depth / 2;
        if (Math.abs(p.x - cx) < halfW + 30 && Math.abs(p.y - e.y) < halfD + 22) {
          let side = p.x >= cx ? 1 : -1;
          let safeX = cx + side * (halfW + 52);
          if (safeX < minX || safeX > maxX) {
            side *= -1;
            safeX = cx + side * (halfW + 52);
          }
          candidates.push({ safeX: clamp(safeX, minX, maxX), safeY: p.y, urgency: Math.max(0, fuse * fusePulse), kind: 'sweep' });
        }
      } else if (kind === 'boss_slam') {
        const cx = e.x + dir * def.offset;
        const halfW = def.width / 2;
        if (Math.abs(p.x - cx) < halfW + 28) {
          let side = p.x >= cx ? 1 : -1;
          let safeX = cx + side * (halfW + 58);
          if (safeX < minX || safeX > maxX) {
            side *= -1;
            safeX = cx + side * (halfW + 58);
          }
          candidates.push({ safeX: clamp(safeX, minX, maxX), safeY: p.y, urgency: Math.max(0, fuse * (0.55 + 0.45 * (1 - fuse / Math.max(1, def.startup)))), kind: 'slam' });
        }
      }
    }

    for (const b of snap.blastInfo) {
      if (b.source !== 'enemy') continue;
      if (b.remainingMs <= 0 || b.remainingMs > 1000) continue;
      const rx = b.radius + 28;
      const ry = b.radius * 0.43 + 16;
      const ex = (p.x - b.x) / rx;
      const ey = (p.y - b.y) / ry;
      if (ex * ex + ey * ey < 1) {
        let ux = ex;
        let uy = ey;
        let len = Math.hypot(ux, uy);
        if (len < 0.08) {
          ux = p.x >= b.x ? 1 : -1;
          uy = 0.3;
          len = Math.hypot(ux, uy);
        }
        ux /= len;
        uy /= len;
        candidates.push({
          safeX: clamp(b.x + ux * (rx + 16), minX, maxX),
          safeY: clamp(b.y + uy * (ry + 10), minY, maxY),
          urgency: b.remainingMs,
          kind: 'blast',
        });
      }
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => a.urgency - b.urgency);
    const d = candidates[0]!;
    const dx = d.safeX - p.x;
    const dy = d.safeY - p.y;
    const needMs = Math.max(Math.abs(dx) / 0.27, Math.abs(dy) / 0.17);
    out.moveX = Math.abs(dx) > 6 ? clamp(dx / 42, -1, 1) : 0;
    out.moveY = Math.abs(dy) > 5 ? clamp(dy / 20, -1, 1) : 0;
    const actionable = p.state === 'idle' || p.state === 'move';
    const canJump = grounded && p.state !== 'attack' && p.state !== 'dash' && st.frames - st.lastJumpFrame > 6;

    if (d.urgency <= 165 && p.z <= 12) {
      if (d.kind === 'lane') {
        // Jump over charges/dashes if still in the lane when the hit is about to become active.
        if (canJump && actionable) {
          out.jump = true;
          st.lastJumpFrame = frame;
          return out;
        }
        // Panic super as a last resort: neutral Defend + Attack = Ink Burst with invulnerable startup.
        if (p.ink >= 35 && actionable && d.urgency <= 70) {
          out.defend = true;
          out.attack = true;
          out.jump = false;
          out.moveX = 0;
          out.moveY = 0;
          return out;
        }
      } else if (needMs > d.urgency - 70 || d.urgency <= 105 || (d.kind === 'blast' && needMs > d.urgency - 40)) {
        if (canJump) {
          out.jump = true;
          st.lastJumpFrame = frame;
          return out;
        }
        if (p.ink >= 35 && actionable && d.urgency <= 80) {
          out.defend = true;
          out.attack = true;
          out.moveX = 0;
          out.moveY = 0;
          return out;
        }
      }
      if (!actionable && p.state !== 'dash' && p.state !== 'jump') return out;
      return out;
    }

    if (d.kind === 'blast' && d.urgency <= 330 && grounded && actionable && needMs > d.urgency - 55) {
      if (canJump) {
        out.jump = true;
        st.lastJumpFrame = frame;
        return out;
      }
      if (p.ink >= 35) {
        out.defend = true;
        out.attack = true;
        out.moveX = 0;
        out.moveY = 0;
        return out;
      }
    }
    if (p.state === 'attack') return { ...out, attack: false };
    return out;
  }

  // ── 2. Non-actionable states ─────────────────────────────────────────────
  if (p.state === 'hurt' || p.state === 'launched' || p.state === 'down' || p.state === 'getup' || p.state === 'dead') return out;
  if (p.state === 'jump' || p.state === 'dash' || p.state === 'divekick' || p.state === 'landing') return out;
  if (p.state === 'attack' && ['burst', 'chroma_wave', 'rising_ink', 'paint_slam', 'item_throw', 'crit_sweep'].includes(p.attack ?? '')) return out;
  if (p.state === 'roll' || p.state === 'guard' || p.state === 'guardBroken' || p.state === 'pickup' || p.state === 'spawn') return out;

  // ── 3. Target selection ──────────────────────────────────────────────────
  let target: CombatDebugSnapshot['enemies'][number] | null = null;
  if (bossPhasing) {
    // During the boss phase transition, fight adds if any, otherwise retreat.
    let best = Infinity;
    for (const e of active) {
      if (e.kind === 'curator') continue;
      const d = Math.hypot(e.x - p.x, (e.y - p.y) * 1.5);
      if (d < best) { best = d; target = e; }
    }
    if (!target && bossEntity) {
      const side = p.x >= bossEntity.x ? 1 : -1;
      const safeX = clamp(bossEntity.x + side * 260, minX, maxX);
      const ddx = safeX - p.x;
      const ddy = 600 - p.y;
      out.moveX = Math.abs(ddx) > 10 ? clamp(ddx / 50, -1, 1) : 0;
      out.moveY = Math.abs(ddy) > 8 ? clamp(ddy / 30, -1, 1) : 0;
      return out;
    }
  }
  if (!target) {
    let best = Infinity;
    for (const e of active) {
      if (e.state === 'spawn') continue;
      // Slight priority for ranged spitters.
      const d = Math.hypot(e.x - p.x, (e.y - p.y) * 1.5) - (e.kind === 'spitter' ? 30 : 0);
      if (d < best) { best = d; target = e; }
    }
  }
  if (!target) {
    // Between waves: drift toward the middle of the arena.
    const dx = 640 - p.x;
    const dy = 590 - p.y;
    out.moveX = Math.abs(dx) > 60 ? Math.sign(dx) : 0;
    out.moveY = Math.abs(dy) > 24 ? Math.sign(dy) : 0;
    return out;
  }
  st.preferredSide = target.x >= p.x ? 1 : -1;

  // Keep a healthy distance from a spawning boss (spawn windup).
  const dx = target.x - p.x;
  const dy = target.y - p.y;

  // ── 4. Ink Burst when in range and MP allows (Defend + Attack, neutral) ───
  const actionable = p.state === 'idle' || p.state === 'move';
  if (p.ink >= 35 && actionable) {
    const linedUp = active.some((e) => e.state !== 'down' && e.state !== 'getup' && e.invulnMs <= 0 && Math.hypot(e.x - p.x, (e.y - p.y) * 1.12) <= 150);
    if (linedUp) {
      out.defend = true;
      out.attack = true;
      out.moveX = 0;
      out.moveY = 0;
      return out;
    }
  }

  const inRange = Math.abs(dx) <= 68 && Math.abs(dy) <= 17;

  // ── 5. Committed melee chain: keep pulsing to chain & steer facing ───────
  if (p.state === 'attack') {
    if (inRange) {
      out.moveX = clamp(dx / 30, -1, 1);
      if (Math.abs(dx) < 8) out.moveX = 0;
      out.moveY = clamp(dy / 18, -1, 1) * 0.4;
      if (frame - st.lastAttackFrame >= 3) {
        out.attack = true;
        st.lastAttackFrame = frame;
      }
    }
    return out;
  }

  // ── 6. Offensive special / dash / attack from neutral ───────────────────
  if (inRange) {
    // Make sure we face the target before pressing attack.
    out.moveX = Math.abs(dx) > 6 ? clamp(dx / 26, -1, 1) : 0;
    if (out.moveX !== 0 && Math.abs(out.moveX) < 0.35) out.moveX = 0.35 * Math.sign(out.moveX);
    out.moveY = Math.abs(dy) > 6 ? clamp(dy / 30, -1, 1) * 0.35 : 0;
    if (frame - st.lastAttackFrame >= 4) {
      out.attack = true;
      // If we were facing away (e.g. after a dash), don't attack this frame; let the move input flip facing.
      if (p.facing * Math.sign(dx || p.facing) < 0 && Math.abs(dx) > 8) out.attack = false;
      else st.lastAttackFrame = frame;
    }
    return out;
  }

  // Approach an attack position on the target
  const side = dx >= 0 ? 1 : -1;
  const desiredX = clamp(target.x - side * 52, minX, maxX);
  const desiredY = clamp(target.y, minY, maxY);
  const ddx = desiredX - p.x;
  const ddy = desiredY - p.y;
  out.moveX = Math.abs(ddx) > 5 ? clamp(ddx / 26, -1, 1) : 0;
  out.moveY = Math.abs(ddy) > 4 ? clamp(ddy / 16, -1, 1) : 0;

  return out;
}
