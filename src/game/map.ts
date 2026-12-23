import { Rng, hashString } from './rng';
import { DISTRICT_NAMES } from './data';

export type DistrictId = 1 | 2 | 3;
export type NodeType = 'skirmish' | 'elite' | 'supply' | 'refuge' | 'boss';
export type EnemyType = 'dull' | 'rusher' | 'spitter' | 'gilded' | 'neon_rusher' | 'curator';

export interface MapNode {
  id: string;
  step: number; // 0..5 regular rooms, 6 = boss
  type: NodeType;
  district: DistrictId;
  label: string;
  subtitle: string;
  seed: number;
}

export interface RunMap {
  seed: string;
  /** steps[0..5]; step 0 and some others have 1 or 2 choices */
  steps: MapNode[][];
  boss: MapNode;
}

export interface Encounter {
  nodeId: string;
  type: NodeType;
  district: DistrictId;
  waves: EnemyType[][];
}

export const STEP_DISTRICTS: DistrictId[] = [1, 1, 2, 2, 3, 3];

export const NODE_META: Record<NodeType, { label: string; subtitle: string; glyph: string; color: string }> = {
  skirmish: { label: 'Skirmish', subtitle: 'Two waves. Pick an Ink Tag.', glyph: 'SK', color: '#22e6ff' },
  elite: { label: 'Elite', subtitle: 'Tough foe. Better rewards.', glyph: 'EL', color: '#ffe14a' },
  supply: { label: 'Supply', subtitle: 'Spend Chroma on gear.', glyph: 'SU', color: '#63ffb0' },
  refuge: { label: 'Refuge', subtitle: 'Rest or meditate.', glyph: 'RF', color: '#ff8a3d' },
  boss: { label: 'The Curator', subtitle: 'Final boss of the Night Run.', glyph: 'BO', color: '#ff2e88' },
};

function makeNode(seed: string, step: number, type: NodeType, district: DistrictId): MapNode {
  const id = `s${step}-${type}`;
  return {
    id,
    step,
    type,
    district,
    label: NODE_META[type].label,
    subtitle: NODE_META[type].subtitle,
    seed: hashString(`${seed}:node:${id}:${district}`),
  };
}

/**
 * Compact branching map:
 *  - Room 1: fixed opening Skirmish
 *  - Rooms 2 & 4: Skirmish OR a support room (Supply / Refuge)
 *  - Rooms 3 & 5: Skirmish OR Elite
 *  - Room 6: Elite OR a support room
 * Across the three support slots, at least one Supply and one Refuge are guaranteed.
 */
export function generateMap(seed: string): RunMap {
  const rng = new Rng(hashString(`${seed}:map`));
  const supportTypes: NodeType[] = ['supply', 'refuge', rng.pick(['supply', 'refuge'] as const)];
  const supports = rng.shuffle(supportTypes);

  const steps: MapNode[][] = [];
  // Step 0 — opening skirmish
  steps.push([makeNode(seed, 0, 'skirmish', 1)]);

  // Step 1 — skirmish vs support
  steps.push(rng.shuffle([makeNode(seed, 1, 'skirmish', 1), makeNode(seed, 1, supports[0]!, 1)]));

  // Step 2 — skirmish vs elite (Arcade Alley opens)
  steps.push(rng.shuffle([makeNode(seed, 2, 'skirmish', 2), makeNode(seed, 2, 'elite', 2)]));

  // Step 3 — skirmish vs support
  steps.push(rng.shuffle([makeNode(seed, 3, 'skirmish', 2), makeNode(seed, 3, supports[1]!, 2)]));

  // Step 4 — skirmish vs elite (Rooftop Marquee opens)
  steps.push(rng.shuffle([makeNode(seed, 4, 'skirmish', 3), makeNode(seed, 4, 'elite', 3)]));

  // Step 5 — elite vs support
  steps.push(rng.shuffle([makeNode(seed, 5, 'elite', 3), makeNode(seed, 5, supports[2]!, 3)]));

  const boss: MapNode = {
    id: 'boss-curator',
    step: 6,
    type: 'boss',
    district: 3,
    label: NODE_META.boss.label,
    subtitle: NODE_META.boss.subtitle,
    seed: hashString(`${seed}:boss:curator`),
  };

  return { seed, steps, boss };
}

export function nodeForStep(map: RunMap, step: number, id: string): MapNode | undefined {
  if (step >= 6) return map.boss.id === id ? map.boss : undefined;
  return map.steps[step]?.find((n) => n.id === id);
}

export function districtName(d: DistrictId): string {
  return DISTRICT_NAMES[d];
}

export function mapChoices(map: RunMap, nextStep: number): MapNode[] {
  if (nextStep >= 6) return nextStep === 6 ? [map.boss] : [];
  return map.steps[nextStep] ?? [];
}

/** Generate a deterministic two-wave (or boss) encounter for a node. */
export function generateEncounter(node: MapNode, ascension = 0): Encounter {
  const rng = new Rng(hashString(`${node.seed}:encounter:${ascension}`));
  const d = node.district;

  if (node.type === 'boss') {
    return { nodeId: node.id, type: node.type, district: 3, waves: [['curator']] };
  }

  if (node.type === 'elite') {
    const wave1 = generateSkirmishWave(d, rng, 0);
    const eliteType: EnemyType = rng.chance(d >= 3 ? 0.55 : 0.35) ? 'neon_rusher' : 'gilded';
    const eliteWave: EnemyType[] = [eliteType];
    if (d === 2) {
      eliteWave.push(rng.pick(['dull', 'dull', 'rusher'] as const));
    } else {
      eliteWave.push(rng.pick(['dull', 'rusher', 'rusher', 'spitter'] as const));
      eliteWave.push(rng.pick(['dull', 'dull', 'rusher'] as const));
      if (ascension >= 3) eliteWave.push('dull');
    }
    return { nodeId: node.id, type: node.type, district: d, waves: [wave1, eliteWave] };
  }

  // Skirmish
  const wave1 = generateSkirmishWave(d, rng, 0);
  const wave2 = generateSkirmishWave(d, rng, 1);
  return { nodeId: node.id, type: node.type, district: d, waves: [wave1, wave2] };
}

function generateSkirmishWave(district: DistrictId, rng: Rng, waveIndex: number): EnemyType[] {
  if (district === 1) {
    if (waveIndex === 0) {
      const out: EnemyType[] = ['dull', 'dull'];
      if (rng.chance(0.55)) out.push('dull');
      else out.push('rusher');
      return out;
    }
    return rng.chance(0.5) ? ['dull', 'dull', 'rusher'] : ['dull', 'rusher', 'rusher'];
  }

  if (district === 2) {
    if (waveIndex === 0) {
      return rng.pick([
        ['dull', 'dull', 'rusher'],
        ['dull', 'rusher', 'spitter'],
        ['dull', 'dull', 'spitter'],
      ] as const).slice();
    }
    const base: EnemyType[] = ['dull', 'dull', 'rusher'];
    base.push(rng.chance(0.6) ? 'spitter' : 'rusher');
    return rng.shuffle(base);
  }

  // District 3
  if (waveIndex === 0) {
    const base: EnemyType[] = ['dull', 'rusher', 'spitter'];
    base.push(rng.chance(0.55) ? 'dull' : 'rusher');
    return rng.shuffle(base);
  }
  const base: EnemyType[] = ['dull', 'dull', 'rusher', 'rusher', 'spitter'];
  if (rng.chance(0.4)) base.push('spitter');
  return rng.shuffle(base);
}

/** Human-readable summary of a map path, used on results screens. */
export function pathSummary(map: RunMap, path: { step: number; nodeId: string; type: NodeType }[]): string[] {
  return path.map((p) => {
    const node = nodeForStep(map, p.step, p.nodeId);
    const dist = node ? DISTRICT_NAMES[node.district] : '';
    const label = node ? node.label : NODE_META[p.type].label;
    return p.step >= 6 ? `${DISTRICT_NAMES[3]} — ${label}` : `${dist} — ${label}`;
  });
}
