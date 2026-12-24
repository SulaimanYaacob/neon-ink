/**
 * Endless Depths (Slice B): endless run helpers.
 * Depth structure, rotating affixes, starter draft and cash-out math.
 * No simulation code lives here — `CombatSim` receives depth + affixes via `CombatInit`.
 */
import type { DistrictId, MapNode, NodeType, RunMap, WardenKind } from './map';
import { NODE_META } from './map';
import { Rng, hashString } from './rng';

export type AffixId = 'blood_moon' | 'frenzy' | 'iron_hide' | 'swift' | 'grasp' | 'sunder';

export interface AffixState {
  id: AffixId;
  rank: 1 | 2;
}

export interface AffixDef {
  id: AffixId;
  name: string;
  glyph: string;
  color: string;
  /** [rank I description, rank II description]. */
  descriptions: [string, string];
}

export const AFFIXES: AffixDef[] = [
  {
    id: 'blood_moon', name: 'Blood Moon', glyph: 'BM', color: '#e0675e',
    descriptions: [
      'Enemy specials come back 15% faster.',
      'Enemy specials come back 25% faster.',
    ],
  },
  {
    id: 'frenzy', name: 'Frenzy', glyph: 'FR', color: '#f0b784',
    descriptions: [
      'Enemies recover between attacks 20% faster.',
      'Enemies recover between attacks 35% faster.',
    ],
  },
  {
    id: 'iron_hide', name: 'Iron Hide', glyph: 'IH', color: '#b3bfe6',
    descriptions: [
      'Strong enemies (and Wardens) gain +40% poise.',
      'Strong enemies (and Wardens) gain +80% poise.',
    ],
  },
  {
    id: 'swift', name: 'Swift', glyph: 'SW', color: '#a8dcc4',
    descriptions: [
      'Enemies move 12% faster.',
      'Enemies move 24% faster.',
    ],
  },
  {
    id: 'grasp', name: 'Grasp', glyph: 'GR', color: '#b9a7ff',
    descriptions: [
      'Evade Roll cooldown +25%.',
      'Evade Roll cooldown +50%.',
    ],
  },
  {
    id: 'sunder', name: 'Sunder', glyph: 'SU', color: '#eb9cb5',
    descriptions: [
      'RED enemy specials surface as PURPLE half the time (roll fails; parry/block still work).',
      'RED enemy specials always surface as PURPLE (roll fails; parry/block still work).',
    ],
  },
];

export const AFFIX_BY_ID: Record<AffixId, AffixDef> = Object.fromEntries(AFFIXES.map((a) => [a.id, a])) as Record<AffixId, AffixDef>;

export const AFFIX_ORDER: AffixId[] = AFFIXES.map((a) => a.id);
/** One new affix enters every 5 depths; the previous affix stays as the second slot. */
export const AFFIX_ROTATION_DEPTHS = 5;
export const MAX_ACTIVE_AFFIXES = 2;

/** Depths that force a Warden champion (5, 15, 25, ...). */
export function isWardenDepth(depth: number): boolean {
  const d = Math.floor(depth);
  return d > 0 && d % 10 === 5;
}

/** Depths that force the Ascendant Curator (10, 20, 30, ...). */
export function isAscendantDepth(depth: number): boolean {
  const d = Math.floor(depth);
  return d > 0 && d % 10 === 0;
}

/**
 * Active affixes for a depth. Band = floor((depth-1)/5), cycling through the 6 affixes.
 *  - Band 0: [affix0 I]
 *  - Band 1: [affix0 I, affix1 I]
 *  - Band 2+: [previous affix II, current affix I] (max 2 active; rank II from depth 11 on)
 */
export function affixesForDepth(depth: number): AffixState[] {
  const d = Math.max(1, Math.floor(depth));
  const band = Math.floor((d - 1) / AFFIX_ROTATION_DEPTHS);
  const current = AFFIX_ORDER[band % AFFIX_ORDER.length]!;
  if (band === 0) return [{ id: current, rank: 1 }];
  const previous = AFFIX_ORDER[(band - 1 + AFFIX_ORDER.length) % AFFIX_ORDER.length]!;
  const previousRank: 1 | 2 = band >= 2 ? 2 : 1;
  return [{ id: previous, rank: previousRank }, { id: current, rank: 1 }];
}

/** Backdrop district for a depth: cycles 1-4; Wardens sit under the Rooftop Marquee, bosses in The Reliquary. */
export function depthDistrict(depth: number): DistrictId {
  const d = Math.max(1, Math.floor(depth));
  if (isAscendantDepth(d)) return 4;
  if (isWardenDepth(d)) return 3;
  return (((d - 1) % 4) + 1) as DistrictId;
}

export function depthTitle(depth: number): string {
  const d = Math.max(1, Math.floor(depth));
  if (isAscendantDepth(d)) return `Depth ${d} - Ascendant Curator`;
  if (isWardenDepth(d)) return `Depth ${d} - Warden`;
  return `Depth ${d}`;
}

const ENDLESS_WEIGHTS: Array<{ type: NodeType; weight: number }> = [
  { type: 'skirmish', weight: 34 },
  { type: 'elite', weight: 22 },
  { type: 'shrine', weight: 11 },
  { type: 'forge', weight: 11 },
  { type: 'supply', weight: 11 },
  { type: 'refuge', weight: 11 },
];

function makeEndlessNode(seed: string, depth: number, type: NodeType, district: DistrictId): MapNode {
  const meta = NODE_META[type];
  const isBoss = type === 'boss';
  const isWarden = type === 'warden';
  const id = `e${depth}-${type}`;
  return {
    id,
    step: depth - 1,
    type,
    district,
    label: isBoss ? 'Ascendant Curator' : meta.label,
    subtitle: isBoss
      ? 'Endless boss · elite tag'
      : isWarden
        ? 'Champion of the Depths · elite tag'
        : meta.subtitle,
    seed: hashString(`${seed}:endless:node:${id}:${district}`),
    depth,
  };
}

/**
 * Deterministic choices for an Endless depth:
 *  - depths 5, 15, 25... : a single Warden node
 *  - depths 10, 20, 30... : a single Ascendant Curator boss node
 *  - every other depth: 2-3 distinct rooms from Skirmish / Elite / Shrine / Forge / Supply / Refuge,
 *    always including at least one combat room.
 */
export function generateEndlessChoices(seed: string, depth: number, _ascension = 0): MapNode[] {
  const d = Math.max(1, Math.floor(depth));
  const district = depthDistrict(d);
  if (isWardenDepth(d)) return [makeEndlessNode(seed, d, 'warden', district)];
  if (isAscendantDepth(d)) return [makeEndlessNode(seed, d, 'boss', 4)];
  const rng = new Rng(hashString(`${seed}:endless:choices:v1:${d}`));
  const count = rng.chance(d <= 2 ? 0.55 : 0.3) ? 2 : 3;
  const remaining = ENDLESS_WEIGHTS.map((x) => x.type);
  const chosen: NodeType[] = [];
  while (chosen.length < count && remaining.length > 0) {
    const idx = rng.weighted(ENDLESS_WEIGHTS.filter((x) => remaining.includes(x.type)).map((x) => ({ value: x.type, weight: x.weight })));
    chosen.push(idx);
    remaining.splice(remaining.indexOf(idx), 1);
  }
  if (!chosen.some((t) => t === 'skirmish' || t === 'elite')) {
    chosen[chosen.length - 1] = 'skirmish';
  }
  return chosen.map((type) => makeEndlessNode(seed, d, type, district));
}

/** The Curator's champion on Ascendant boss floors always appears as the `curator_ascendant` variant. */
export function endlessWardenSeedFor(node: MapNode): WardenKind {
  return node.seed % 2 === 0 ? 'iron' : 'sparks';
}

/**
 * Cash-out bonus (marks) after clearing `depth` depths in Endless:
 *   `2 x depth + 25 per 10-depth boss, all x (1 + 0.05 x ascension)`.
 * Death banks half (floored) of this value on top of normal marks.
 */
export function cashOutBonus(depth: number, ascension: number): number {
  const d = Math.max(0, Math.floor(depth));
  const asc = Math.max(0, Math.floor(ascension));
  const base = 2 * d + 25 * Math.floor(d / 10);
  // Integer percentage math avoids float drift on .5 boundaries (e.g. 45 x 1.10 = 49.5 -> 50).
  return Math.round((base * (100 + 5 * asc)) / 100);
}

export function deathCashOutBonus(depth: number, ascension: number): number {
  return Math.floor(cashOutBonus(depth, ascension) / 2);
}

/** Placeholder map so Endless `RunState` keeps the same shape as story runs (never used for routing). */
export function emptyRunMap(seed: string): RunMap {
  return {
    seed,
    steps: [],
    boss: {
      id: 'boss-endless',
      step: 0,
      type: 'boss',
      district: 4,
      label: 'Ascendant Curator',
      subtitle: 'Endless boss',
      seed: hashString(`${seed}:endless:empty`),
    },
  };
}
