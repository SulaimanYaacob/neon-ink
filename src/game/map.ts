import { Rng, hashString } from './rng';
import { DISTRICT_NAMES } from './data';

export type DistrictId = 1 | 2 | 3 | 4;
export type NodeType = 'skirmish' | 'elite' | 'supply' | 'refuge' | 'boss' | 'warden' | 'shrine' | 'forge';
export type EnemyType = 'dull' | 'rusher' | 'spitter' | 'gilded' | 'neon_rusher' | 'curator';
export type WardenKind = 'iron' | 'sparks';

export interface MapNode {
  id: string;
  step: number; // story: 0..7 regular rooms, 8 = boss; endless: depth - 1
  type: NodeType;
  district: DistrictId;
  label: string;
  subtitle: string;
  seed: number;
  /** Endless Depths rooms only: the 1-based depth this room belongs to. */
  depth?: number;
}

export interface RunMap {
  seed: string;
  /** steps[0..7]; the boss lives in `boss` at step 8 */
  steps: MapNode[][];
  boss: MapNode;
}

export interface Encounter {
  nodeId: string;
  type: NodeType;
  district: DistrictId;
  waves: EnemyType[][];
  /** Present on warden nodes: which champion guards the room. */
  warden?: WardenKind;
  /** Endless Depths boss floors: the Curator appears as the Ascendant Curator. */
  ascendant?: boolean;
}

/** Room count and indices for the 9-room story run (8 steps + boss at step 8, done at 9). */
export const REGULAR_STEP_COUNT = 8;
export const BOSS_STEP = 8;
export const RUN_COMPLETE_STEP = 9;

/** District per room step 0..7 (boss is district 4). */
export const STEP_DISTRICTS: DistrictId[] = [1, 1, 2, 2, 3, 3, 4, 4];

export const NODE_META: Record<NodeType, { label: string; subtitle: string; glyph: string; color: string }> = {
  skirmish: { label: 'Skirmish', subtitle: 'Two waves · one Ink Tag', glyph: 'SK', color: '#9ce6ff' },
  elite: { label: 'Elite', subtitle: 'Harder fight · elite tag odds', glyph: 'EL', color: '#f2d79a' },
  supply: { label: 'Supply', subtitle: 'Spend Chroma on gear', glyph: 'SU', color: '#a8dcc4' },
  refuge: { label: 'Refuge', subtitle: 'Rest or meditate', glyph: 'RF', color: '#f0b784' },
  warden: { label: 'Warden', subtitle: 'Champion of the Depths · elite tag', glyph: 'WN', color: '#e0675e' },
  shrine: { label: 'Shrine', subtitle: 'A curse for a rare tag', glyph: 'SH', color: '#b9a7ff' },
  forge: { label: 'Forge', subtitle: 'Temper the gauntlet', glyph: 'FG', color: '#f0a35e' },
  boss: { label: 'The Curator', subtitle: 'Final boss', glyph: 'BO', color: '#eb9cb5' },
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
 * 9-room branching Night Run:
 *  - Room 1 (step 0): fixed opening Skirmish
 *  - Room 2 (step 1): Skirmish OR Support (Supply/Refuge)
 *  - Room 3 (step 2): Skirmish OR Elite
 *  - Room 4 (step 3): Skirmish OR Shrine/Forge (one event type)
 *  - Room 5 (step 4): fixed Warden champion
 *  - Room 6 (step 5): Skirmish OR Elite
 *  - Room 7 (step 6): the other event type OR the other Support (both events and both supports are offered once per run)
 *  - Room 8 (step 7): Skirmish OR Elite
 *  - Room 9 (step 8): The Curator
 */
export function generateMap(seed: string): RunMap {
  const rng = new Rng(hashString(`${seed}:map:v2`));
  // Both support types are always offered once (one at step 1, the other at step 6); seed decides which is first.
  const firstSupport: NodeType = rng.chance(0.5) ? 'supply' : 'refuge';
  const secondSupport: NodeType = firstSupport === 'supply' ? 'refuge' : 'supply';
  // Both event types are always offered once across steps 3 and 6; seed decides which comes first.
  const firstEvent: NodeType = rng.chance(0.5) ? 'shrine' : 'forge';
  const secondEvent: NodeType = firstEvent === 'shrine' ? 'forge' : 'shrine';

  const steps: MapNode[][] = [];
  // Step 0 — opening skirmish (Lantern Market)
  steps.push([makeNode(seed, 0, 'skirmish', 1)]);
  // Step 1 — skirmish vs first support (Lantern Market)
  steps.push(rng.shuffle([makeNode(seed, 1, 'skirmish', 1), makeNode(seed, 1, firstSupport, 1)]));
  // Step 2 — skirmish vs elite (Arcade Alley)
  steps.push(rng.shuffle([makeNode(seed, 2, 'skirmish', 2), makeNode(seed, 2, 'elite', 2)]));
  // Step 3 — skirmish vs first event room (Arcade Alley)
  steps.push(rng.shuffle([makeNode(seed, 3, 'skirmish', 2), makeNode(seed, 3, firstEvent, 2)]));
  // Step 4 — Warden chamber (Rooftop Marquee)
  steps.push([makeNode(seed, 4, 'warden', 3)]);
  // Step 5 — skirmish vs elite (Rooftop Marquee)
  steps.push(rng.shuffle([makeNode(seed, 5, 'skirmish', 3), makeNode(seed, 5, 'elite', 3)]));
  // Step 6 — second event vs second support (The Reliquary)
  steps.push(rng.shuffle([makeNode(seed, 6, secondEvent, 4), makeNode(seed, 6, secondSupport, 4)]));
  // Step 7 — skirmish vs elite (The Reliquary)
  steps.push(rng.shuffle([makeNode(seed, 7, 'skirmish', 4), makeNode(seed, 7, 'elite', 4)]));

  const boss: MapNode = {
    id: 'boss-curator',
    step: BOSS_STEP,
    type: 'boss',
    district: 4,
    label: NODE_META.boss.label,
    subtitle: NODE_META.boss.subtitle,
    seed: hashString(`${seed}:boss:curator`),
  };

  return { seed, steps, boss };
}

export function nodeForStep(map: RunMap, step: number, id: string): MapNode | undefined {
  if (step >= BOSS_STEP) return map.boss.id === id ? map.boss : undefined;
  return map.steps[step]?.find((n) => n.id === id);
}

export function districtName(d: DistrictId): string {
  return DISTRICT_NAMES[d];
}

export function mapChoices(map: RunMap, nextStep: number): MapNode[] {
  if (nextStep >= RUN_COMPLETE_STEP) return [];
  if (nextStep >= BOSS_STEP) return nextStep === BOSS_STEP ? [map.boss] : [];
  return map.steps[nextStep] ?? [];
}

/** Generate a deterministic encounter for a node. */
export function generateEncounter(node: MapNode, ascension = 0): Encounter {
  // Endless Depths rooms use depth-driven hordes instead of story district layouts.
  if (node.depth) return generateEndlessEncounter(node, ascension);
  const rng = new Rng(hashString(`${node.seed}:encounter:${ascension}`));
  const d = node.district;

  if (node.type === 'boss') {
    return { nodeId: node.id, type: node.type, district: d, waves: [['curator']], ascendant: !!node.depth };
  }

  if (node.type === 'warden') {
    const warden: WardenKind = rng.chance(0.5) ? 'iron' : 'sparks';
    const enemy: EnemyType = warden === 'iron' ? 'gilded' : 'neon_rusher';
    return { nodeId: node.id, type: node.type, district: d, waves: [[enemy]], warden };
  }

  if (node.type === 'shrine' || node.type === 'forge') {
    return { nodeId: node.id, type: node.type, district: d, waves: [] };
  }

  if (node.type === 'elite') {
    const wave1 = generateSkirmishWave(d, rng, 0);
    const eliteChance = d >= 4 ? 0.6 : d >= 3 ? 0.55 : 0.35;
    const eliteType: EnemyType = rng.chance(eliteChance) ? 'neon_rusher' : 'gilded';
    const eliteWave: EnemyType[] = [eliteType];
    if (d === 2) {
      eliteWave.push(rng.pick(['dull', 'dull', 'rusher'] as const));
    } else if (d === 4) {
      eliteWave.push(rng.pick(['dull', 'rusher', 'spitter', 'dull'] as const));
      eliteWave.push(rng.pick(['rusher', 'dull', 'rusher'] as const));
      if (ascension >= 2) eliteWave.push(rng.pick(['spitter', 'rusher'] as const));
      if (ascension >= 4) eliteWave.push('dull');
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

/**
 * Endless Depths encounter. Depth drives the horde: waves grow every few depths and elite heavies
 * (Gilded / Neon Rusher) join from Depth 8 on. Wardens and the Ascendant Curator stay singular
 * champions (deeper Wardens bring a retainer). Ascension adds the same backups as story runs.
 */
function generateEndlessEncounter(node: MapNode, ascension: number): Encounter {
  const depth = Math.max(1, node.depth ?? 1);
  const rng = new Rng(hashString(`${node.seed}:encounter:endless:${ascension}:${depth}`));
  const d = node.district;

  if (node.type === 'boss') {
    return { nodeId: node.id, type: node.type, district: 4, waves: [['curator']], ascendant: true };
  }
  if (node.type === 'warden') {
    const warden: WardenKind = rng.chance(0.5) ? 'iron' : 'sparks';
    const enemy: EnemyType = warden === 'iron' ? 'gilded' : 'neon_rusher';
    const wave: EnemyType[] = [enemy];
    // Retainers arrive on the deeper Warden floors (15+, 25+).
    if (depth >= 15) wave.push(rng.pick(['dull', 'rusher'] as const));
    if (depth >= 25) wave.push(rng.pick(['dull', 'rusher', 'spitter'] as const));
    return { nodeId: node.id, type: node.type, district: d, waves: [wave], warden };
  }
  if (node.type === 'shrine' || node.type === 'forge') {
    return { nodeId: node.id, type: node.type, district: d, waves: [] };
  }

  const isEliteRoom = node.type === 'elite';
  const goonPool: EnemyType[] = ['dull', 'rusher', 'spitter'];
  const w1Count = Math.min(7, 2 + Math.floor(depth / 5) + (isEliteRoom ? 1 : 0));
  const w2Count = Math.min(10, 3 + Math.floor(depth / 3) + (isEliteRoom ? 1 : 0));
  // Heavy budget: how many Gilded / Neon Rusher bodyguards appear across the two waves.
  // Depths 1-4 stay light (elite rooms only); from Depth 6 on the horde grows with depth.
  const heavyBudget = Math.min(12, depth >= 5 ? Math.floor((depth + (isEliteRoom ? 2 : 0)) / 3) : isEliteRoom ? 1 : 0);
  const w1Heavy = Math.min(w1Count - 1, Math.floor(heavyBudget * 0.45));
  const w2Heavy = Math.min(w2Count - 1, heavyBudget - w1Heavy + (isEliteRoom ? 1 : 0));
  const heavy = (): EnemyType => (rng.chance(depth >= 14 ? 0.55 : 0.42) ? 'gilded' : 'neon_rusher');

  const wave1: EnemyType[] = [];
  for (let i = 0; i < w1Heavy; i++) wave1.push(heavy());
  for (let i = w1Heavy; i < w1Count; i++) wave1.push(rng.pick(goonPool));
  const wave2: EnemyType[] = [];
  for (let i = 0; i < w2Heavy; i++) wave2.push(heavy());
  for (let i = w2Heavy; i < w2Count; i++) wave2.push(rng.pick(goonPool));
  // Ascension stacks on top of depth scaling, same backup rules as story rooms.
  if (ascension >= 2) wave2.push(rng.pick(['dull', 'rusher', 'spitter'] as const));
  if (ascension >= 4) wave2.push('dull');
  // Cap each wave at two Spitters: three staggered hose-zoners can lock a guard-only response forever.
  const capSpitters = (w: EnemyType[]): EnemyType[] => {
    let n = 0;
    return w.map((k) => {
      if (k !== 'spitter') return k;
      n += 1;
      return n <= 2 ? k : rng.chance(0.5) ? 'dull' : 'rusher';
    });
  };
  return { nodeId: node.id, type: node.type, district: d, waves: [capSpitters(rng.shuffle(wave1)), capSpitters(rng.shuffle(wave2))] };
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

  if (district === 3) {
    if (waveIndex === 0) {
      const base: EnemyType[] = ['dull', 'rusher', 'spitter'];
      base.push(rng.chance(0.55) ? 'dull' : 'rusher');
      return rng.shuffle(base);
    }
    const base: EnemyType[] = ['dull', 'dull', 'rusher', 'rusher', 'spitter'];
    if (rng.chance(0.4)) base.push('spitter');
    return rng.shuffle(base);
  }

  // District 4 — The Reliquary: dense mixed waves.
  if (waveIndex === 0) {
    const base: EnemyType[] = ['dull', 'rusher', 'spitter', 'dull'];
    base.push(rng.pick(['rusher', 'spitter', 'dull'] as const));
    return rng.shuffle(base);
  }
  const base: EnemyType[] = ['dull', 'rusher', 'rusher', 'spitter', 'dull'];
  base.push(rng.pick(['spitter', 'rusher', 'dull'] as const));
  if (rng.chance(0.5)) base.push(rng.pick(['rusher', 'spitter'] as const));
  return rng.shuffle(base);
}

/** Human-readable summary of a map path, used on results screens. */
export function pathSummary(map: RunMap, path: { step: number; nodeId: string; type: NodeType }[]): string[] {
  return path.map((p) => {
    const node = nodeForStep(map, p.step, p.nodeId);
    const dist = node ? DISTRICT_NAMES[node.district] : '';
    const label = node ? node.label : NODE_META[p.type].label;
    return `${dist} — ${label}`;
  });
}
