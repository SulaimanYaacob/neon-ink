/** Procedural keyframe poses for code-drawn puppet rigs. All angles in degrees, forward-positive from "down". */
import { COMBAT_MOVES, type EntityKind, type FighterState } from './combat';

export interface Pose {
  hipDrop: number;
  hipX: number;
  lean: number;
  headTilt: number;
  armB: [number, number];
  armF: [number, number];
  legB: [number, number];
  legF: [number, number];
  bodyRot: number;
  weaponAngle: number;
  weaponVisible: boolean;
  scarf: number;
  squash: number;
}

export interface PoseInput {
  kind: EntityKind;
  state: FighterState;
  timeMs: number;
  attackId?: string | null;
  attackT?: number;
  stateMs?: number;
  moving: boolean;
  z: number;
  vx?: number;
  dead?: boolean;
  deathMs?: number;
  isBoss?: boolean;
}

type Override = Partial<Omit<Pose, 'armB' | 'armF' | 'legB' | 'legF'>> & {
  armB?: [number, number]; armF?: [number, number]; legB?: [number, number]; legF?: [number, number];
};

function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

function pair(a: [number, number], b: [number, number], k: number): [number, number] {
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
}

export function applyOverride(base: Pose, o: Override): Pose {
  return {
    hipDrop: o.hipDrop ?? base.hipDrop,
    hipX: o.hipX ?? base.hipX,
    lean: o.lean ?? base.lean,
    headTilt: o.headTilt ?? base.headTilt,
    armB: o.armB ?? base.armB,
    armF: o.armF ?? base.armF,
    legB: o.legB ?? base.legB,
    legF: o.legF ?? base.legF,
    bodyRot: o.bodyRot ?? base.bodyRot,
    weaponAngle: o.weaponAngle ?? base.weaponAngle,
    weaponVisible: o.weaponVisible ?? base.weaponVisible,
    scarf: o.scarf ?? base.scarf,
    squash: o.squash ?? base.squash,
  };
}

export function mixPose(a: Pose, b: Pose, k: number): Pose {
  return {
    hipDrop: lerp(a.hipDrop, b.hipDrop, k),
    hipX: lerp(a.hipX, b.hipX, k),
    lean: lerp(a.lean, b.lean, k),
    headTilt: lerp(a.headTilt, b.headTilt, k),
    armB: pair(a.armB, b.armB, k),
    armF: pair(a.armF, b.armF, k),
    legB: pair(a.legB, b.legB, k),
    legF: pair(a.legF, b.legF, k),
    bodyRot: lerp(a.bodyRot, b.bodyRot, k),
    weaponAngle: lerp(a.weaponAngle, b.weaponAngle, k),
    weaponVisible: k < 0.5 ? a.weaponVisible : b.weaponVisible,
    scarf: lerp(a.scarf, b.scarf, k),
    squash: lerp(a.squash, b.squash, k),
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOut(k: number): number {
  return 1 - Math.pow(1 - clamp01(k), 3);
}

function easeIn(k: number): number {
  return clamp01(k) * clamp01(k);
}

function easeInOut(k: number): number {
  const x = clamp01(k);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

export function guardPose(kind: EntityKind): Pose {
  // Base: medium hero fighting stance — lead hand guards the chest, rear arm is cocked
  // back at the hip so the two arms never merge into one mass in front of the torso.
  const base: Pose = {
    hipDrop: 5, hipX: 0, lean: 7, headTilt: -2,
    armB: [-46, -20], armF: [33, 126],
    legB: [-18, 10], legF: [25, -4],
    bodyRot: 0, weaponAngle: 200, weaponVisible: false, scarf: 0, squash: 1,
  };
  switch (kind) {
    case 'dull':
      // squat hooded thug: wide legs, heavy arms hanging out from the body
      return applyOverride(base, {
        hipDrop: 6, lean: 9, headTilt: 0,
        armB: [-38, 10], armF: [30, 72],
        legB: [-24, 12], legF: [26, -6],
      });
    case 'gilded':
      // armored brute: widest stance, massive gauntlets held clear of the torso
      return applyOverride(base, {
        hipDrop: 8, lean: 7, headTilt: 0,
        armB: [-46, -2], armF: [34, 82],
        legB: [-26, 12], legF: [28, -8],
      });
    case 'rusher':
      // lanky runner: forward lean, lead arm low, rear arm swept back
      return applyOverride(base, {
        hipDrop: 6, lean: 16, headTilt: -4,
        armB: [-62, -30], armF: [42, 98],
        legB: [-28, -14], legF: [34, 8],
      });
    case 'neon_rusher':
      return applyOverride(base, {
        hipDrop: 6, lean: 14, headTilt: -4,
        armB: [-60, -26], armF: [36, 86],
        legB: [-30, -12], legF: [34, 4],
      });
    case 'spitter':
      // hunched thrower: lead hand raised with a glob, tank bulging behind
      return applyOverride(base, {
        hipDrop: 7, lean: 14, headTilt: 0,
        armB: [-30, 8], armF: [66, 150],
        legB: [-18, 8], legF: [20, 2],
      });
    case 'curator':
      // upright, elongated boss; roller held like a staff in front
      return applyOverride(base, {
        hipDrop: 2, lean: 3, headTilt: 0,
        armB: [-34, 18], armF: [36, 96],
        legB: [-10, 4], legF: [12, -2],
        weaponAngle: 198, weaponVisible: true,
      });
    default:
      return base;
  }
}

function idlePose(kind: EntityKind, g: Pose, timeMs: number): Pose {
  const speed = kind === 'curator' ? 1.6 : 2.6;
  const t = (timeMs / 1000) * speed;
  const breathe = Math.sin(t);
  const g2 = applyOverride(g, {
    hipDrop: g.hipDrop + breathe * 1.1,
    lean: g.lean + Math.sin(t * 0.5) * 1.2,
    headTilt: g.headTilt + Math.sin(t * 0.5 + 0.8) * 1.5,
    armF: [g.armF[0] + breathe * 3, g.armF[1] + breathe * 3.5],
    armB: [g.armB[0] - breathe * 2, g.armB[1] + breathe * 2.5],
    scarf: Math.sin(t * 0.9) * 9 - 4,
    weaponAngle: g.weaponAngle + Math.sin(t * 0.5) * 2,
  });
  return g2;
}

function walkPose(kind: EntityKind, g: Pose, timeMs: number, speedMul = 1): Pose {
  const rate = (kind === 'curator' ? 0.0075 : kind === 'dull' || kind === 'gilded' ? 0.0105 : 0.0135) * speedMul;
  const w = (timeMs / 1000) * rate * 60;
  const s = Math.sin(w);
  const c = Math.cos(w);
  const frontThigh = 27 * s + g.legF[0] * 0.35;
  const frontShin = frontThigh - (10 + 20 * Math.max(0, s));
  const backThigh = -27 * s + g.legB[0] * 0.35;
  const backShin = backThigh - (10 + 20 * Math.max(0, -s));
  const bob = -Math.abs(c) * 2.5 + 1.5;
  const isBoss = kind === 'curator';
  return applyOverride(g, {
    hipDrop: g.hipDrop + bob,
    lean: g.lean + 4 + 2 * s,
    headTilt: g.headTilt - 2,
    legF: [frontThigh, frontShin],
    legB: [backThigh, backShin],
    armF: isBoss ? [g.armF[0] + 4 * s, g.armF[1] + 3 * s] : [g.armF[0] + 20 * s, g.armF[1] - 8 * s],
    armB: isBoss ? [g.armB[0] - 5 * s, g.armB[1] + 4 * s] : [g.armB[0] - 26 * s, g.armB[1] - 10 * s],
    scarf: -18 + Math.sin(w * 2) * 12 + 8 * Math.abs(s),
  });
}

interface KeySet {
  windup: Override;
  strike: Override;
  settle?: Override;
}

const ATTACK_KEYS: Record<string, KeySet> = {
  jab: {
    windup: { armF: [22, 132], armB: [18, 112], lean: 2, hipX: -2, hipDrop: 5 },
    strike: { armF: [97, 93], armB: [16, 124], lean: 13, hipX: 7, hipDrop: 2, legF: [27, 6], legB: [-19, 2], headTilt: 2 },
  },
  cross: {
    windup: { armB: [10, 138], armF: [66, 120], lean: 2, hipX: -3, hipDrop: 6 },
    strike: { armB: [97, 93], armF: [44, 122], lean: 17, hipX: 9, hipDrop: 3, legF: [31, 8], legB: [-22, -4], headTilt: 0 },
  },
  finisher: {
    windup: { hipDrop: 11, lean: 2, hipX: -4, armB: [-24, 52], armF: [66, 104], legF: [12, 24], legB: [-12, 10], headTilt: 4 },
    strike: { hipDrop: 1, lean: -11, hipX: 9, armB: [-66, -28], armF: [32, 8], legF: [99, 102], legB: [-13, -2], headTilt: 8 },
    settle: { hipDrop: 6, lean: 4, hipX: 3, armB: [-10, 70], armF: [45, 100], legF: [34, 10], legB: [-12, 2] },
  },
  divekick: {
    windup: { lean: 24, hipDrop: 5, armB: [-42, 16], armF: [-18, 58], legF: [64, 48], legB: [42, 18], headTilt: -10 },
    strike: { lean: 24, hipDrop: 5, armB: [-42, 16], armF: [-18, 58], legF: [64, 48], legB: [42, 18], headTilt: -10 },
  },
  burst: {
    windup: { hipDrop: 13, lean: -3, hipX: -2, armB: [16, 142], armF: [52, 146], legF: [20, 24], legB: [-10, 18], headTilt: 9 },
    strike: { hipDrop: 0, lean: -7, hipX: 2, armB: [126, 158], armF: [136, 172], legF: [25, 4], legB: [-25, -8], headTilt: -12, scarf: -40 },
    settle: { hipDrop: 5, lean: 3, armB: [24, 108], armF: [48, 122], legF: [22, 8], legB: [-18, 0] },
  },
  dull_swing: {
    windup: { armF: [166, 190], armB: [28, 112], lean: -8, hipDrop: 6, hipX: -4, headTilt: -4 },
    strike: { armF: [82, 68], armB: [8, 92], lean: 24, hipDrop: 9, hipX: 8, legF: [30, 6], legB: [-22, -6], headTilt: 4 },
  },
  rusher_dash: {
    windup: { hipDrop: 11, lean: -12, hipX: -4, armB: [-40, -8], armF: [22, 122], legF: [18, 26], legB: [-14, 10], headTilt: 4 },
    strike: { hipDrop: 8, lean: 33, hipX: 6, armB: [-56, -26], armF: [99, 94], legF: [45, 16], legB: [-47, -30], headTilt: -8, scarf: -40 },
  },
  neon_dash: {
    windup: { hipDrop: 10, lean: -14, hipX: -4, armB: [-45, -14], armF: [18, 128], legF: [16, 28], legB: [-14, 10], headTilt: 4 },
    strike: { hipDrop: 8, lean: 37, hipX: 7, armB: [-60, -30], armF: [101, 92], legF: [48, 18], legB: [-50, -32], headTilt: -10, scarf: -40 },
  },
  spitter_throw: {
    windup: { armF: [152, 186], armB: [142, 176], lean: -7, hipDrop: 3, hipX: -3, headTilt: -8, legF: [14, 8], legB: [-16, 2] },
    strike: { armF: [96, 86], armB: [86, 76], lean: 15, hipX: 6, hipDrop: 5, headTilt: 4 },
  },
  gilded_slam: {
    windup: { armF: [171, 191], armB: [160, 184], lean: -11, hipDrop: 4, hipX: -4, headTilt: -6 },
    strike: { armF: [72, 46], armB: [61, 40], lean: 25, hipDrop: 11, hipX: 7, headTilt: 5, legF: [30, 8], legB: [-24, -8] },
  },
  boss_slam: {
    windup: { armF: [164, 180], armB: [88, 126], weaponAngle: 212, lean: -9, hipDrop: 4, hipX: -6, headTilt: -4 },
    strike: { armF: [76, 56], armB: [-8, 64], weaponAngle: 74, lean: 27, hipDrop: 10, hipX: 10, headTilt: 6, legF: [28, 8], legB: [-24, -8] },
    settle: { armF: [70, 76], armB: [4, 86], weaponAngle: 98, lean: 16, hipDrop: 8, hipX: 4 },
  },
  boss_sweep: {
    windup: { armF: [14, 38], armB: [44, 110], weaponAngle: 168, lean: 0, hipX: -6, hipDrop: 5, headTilt: 2 },
    strike: { armF: [92, 96], armB: [-32, 42], weaponAngle: 94, lean: 18, hipX: 9, hipDrop: 3, headTilt: -2, legF: [28, 8], legB: [-22, -4] },
    settle: { armF: [86, 110], armB: [-8, 76], weaponAngle: 128, lean: 10, hipDrop: 4 },
  },
  boss_charge: {
    windup: { hipDrop: 13, lean: -11, hipX: -5, armF: [52, 66], armB: [-24, 22], weaponAngle: 118, legF: [20, 28], legB: [-16, 12], headTilt: 4 },
    strike: { hipDrop: 8, lean: 36, hipX: 8, armF: [92, 96], armB: [-56, -22], weaponAngle: 88, legF: [48, 18], legB: [-46, -28], headTilt: -8, scarf: -45 },
  },
  boss_rain: {
    windup: { armF: [160, 180], armB: [110, 140], weaponAngle: 184, lean: -8, hipDrop: 2, headTilt: -10 },
    strike: { armF: [134, 168], armB: [126, 164], weaponAngle: 192, lean: -4, hipDrop: 0, headTilt: -14 },
  },
};

function attackPose(kind: EntityKind, g: Pose, attackId: string, t: number): Pose {
  const def = COMBAT_MOVES[attackId];
  const keys = ATTACK_KEYS[attackId];
  if (!def || !keys) return g;
  const startup = def.startup;
  const active = def.active;
  const recovery = def.recovery;
  const poseWindup = applyOverride(g, keys.windup);
  const poseStrike = applyOverride(g, keys.strike);
  const poseSettle = applyOverride(g, keys.settle ?? {});

  // Dive kick holds its aerial shape for the whole move.
  if (attackId === 'divekick') return poseStrike;

  if (t < startup) {
    return mixPose(g, poseWindup, easeOut(t / startup));
  }
  if (t < startup + active) {
    const k = (t - startup) / active;
    return mixPose(poseWindup, poseStrike, easeOut(Math.min(1, k * 3.2)));
  }
  const r = (t - startup - active) / recovery;
  // Snap back from strike toward guard/settle with a slight overshoot.
  const settle = mixPose(poseStrike, poseSettle, easeOut(clamp01(r * 2.2)));
  return mixPose(settle, g, easeInOut(clamp01((r - 0.25) / 0.75)));
}

export function computePose(input: PoseInput): Pose {
  const { kind, state, timeMs } = input;
  const g = guardPose(kind);
  const boss = kind === 'curator';
  const fallback = idlePose(kind, g, timeMs);

  switch (state) {
    case 'idle':
    case 'spawn':
      return fallback;
    case 'move':
      return walkPose(kind, g, timeMs, 1);
    case 'attack':
      if (input.attackId) return attackPose(kind, g, input.attackId, input.attackT ?? 0);
      return fallback;
    case 'dash': {
      const strike = applyOverride(g, {
        hipDrop: 8, lean: 30, hipX: 6, headTilt: -12,
        armB: [-58, -26], armF: [24, 52], legF: [44, 16], legB: [-46, -28], scarf: -44,
      });
      return strike;
    }
    case 'jump':
      return applyOverride(g, {
        hipDrop: 2, lean: 7, headTilt: -4, armB: [72, 30], armF: [96, 52], legF: [38, 4], legB: [-12, -58], scarf: -22,
      });
    case 'divekick':
      return applyOverride(g, ATTACK_KEYS.divekick!.strike);
    case 'landing':
      return applyOverride(g, {
        hipDrop: 13, lean: 12, hipX: 0, armB: [-6, 72], armF: [52, 98], legF: [34, 4], legB: [-24, -10], headTilt: 2,
      });
    case 'hurt': {
      const k = clamp01((input.stateMs ?? 300) / 360);
      return applyOverride(g, {
        hipDrop: 6, lean: -18, hipX: -6, headTilt: -14, armB: [62, 118], armF: [100, 82], legF: [12, 4], legB: [-22, -8], scarf: -10,
      });
    }
    case 'launched':
      return applyOverride(g, {
        hipDrop: 4, lean: -24, hipX: -2, headTilt: -14, armB: [104, 144], armF: [122, 72], legF: [54, 12], legB: [-34, -22], scarf: -26,
      });
    case 'down':
      return applyOverride(g, {
        hipDrop: 4, lean: -6, headTilt: -8, armB: [70, 110], armF: [95, 80], legF: [28, 8], legB: [-20, -18],
      });
    case 'getup': {
      const k = clamp01((input.stateMs ?? 200) / 250);
      const crouch = applyOverride(g, {
        hipDrop: 19, lean: 22, hipX: 2, headTilt: 4, armB: [8, 32], armF: [34, 56], legF: [58, 24], legB: [8, -42],
      });
      return mixPose(crouch, fallback, 1 - k);
    }
    case 'phase': {
      // Boss roars skyward as the arena shifts to phase 2
      return applyOverride(g, {
        hipDrop: 2, lean: -12, hipX: 0, headTilt: -16, armB: [118, 150], armF: [142, 168], legF: [22, 4], legB: [-22, -4], weaponAngle: 188,
      });
    }
    case 'dead':
      return applyOverride(g, {
        hipDrop: 3, lean: -8, hipX: 0, headTilt: -16, armB: [96, 120], armF: [112, 70], legF: [36, 6], legB: [-28, -16],
      });
    default:
      return boss ? fallback : fallback;
  }
}

/** Whole-body tilt (degrees, negative = falling backward) for launched/down/dead states. */
export function computeBodyRot(input: PoseInput): number {
  if (input.state === 'launched') {
    return -Math.min(48, 14 + (input.z ?? 0) * 0.34);
  }
  if (input.state === 'down') {
    return -78;
  }
  if (input.state === 'getup') {
    const k = clamp01((input.stateMs ?? 200) / 250);
    return -78 * k;
  }
  if (input.state === 'dead') {
    const k = clamp01((input.deathMs ?? 0) / 320);
    return -82 * easeOut(k);
  }
  if (input.state === 'phase') {
    return Math.sin(input.timeMs * 0.03) * 2;
  }
  return 0;
}
