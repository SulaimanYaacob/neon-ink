/** Static game data: styles, tags, unlocks, ascension, palette. */

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const FLOOR_MIN_Y = 500;
export const FLOOR_MAX_Y = 640;
export const ARENA_MIN_X = 62;
export const ARENA_MAX_X = 1218;

export const PALETTE = {
  ink: 0x080c17,
  midnight: 0x0b1120,
  indigo: 0x1a2438,
  magenta: 0xe89ab0,
  cyan: 0x9ce6ff,
  yellow: 0xf2d79a,
  paper: 0xf1ece2,
  violet: 0xb3bfe6,
  green: 0xa8dcc4,
  orange: 0xf0b784,
  red: 0xe88a96,
  slate: 0x3b4460,
  steel: 0x8e99b6,
  white: 0xffffff,
} as const;

export type StyleId = 'street' | 'flow' | 'ink';
export type Archetype = 'fists' | 'flow' | 'ink' | 'grit';
export type Rarity = 'common' | 'rare' | 'epic';
export type TagId = string;

export interface TagDef {
  id: TagId;
  name: string;
  archetype: Archetype;
  rarity: Rarity;
  description: string;
  stackable: boolean;
  maxStacks: number;
  /** Hideout unlock required before it appears in the pool. null = base pool. */
  unlockId: string | null;
  glyph: string;
}

export interface StyleDef {
  id: StyleId;
  name: string;
  tagline: string;
  description: string;
  unlockId: string | null;
  color: string;
  glyph: string;
}

/** Restrained UI accent colors (keep in sync with CSS variables). */
export const UI_ACCENTS = {
  cyan: '#9ce6ff',
  rose: '#eb9cb5',
  gold: '#f2d79a',
  mint: '#a8dcc4',
  amber: '#f0b784',
  periwinkle: '#b3bfe6',
  paper: '#f6efe2',
  muted: '#97a1bd',
} as const;

export interface UnlockDef {
  id: string;
  name: string;
  description: string;
  cost: number;
  kind: 'style' | 'tag' | 'perk';
  glyph: string;
  /** Endless Depths gate: requires `meta.bestEndlessDepth >= minDepth` before it can be bought. */
  minDepth?: number;
}

export interface AscensionDef {
  level: number;
  name: string;
  description: string;
}

export const STYLES: StyleDef[] = [
  {
    id: 'street',
    name: 'Street',
    tagline: 'Balanced brawler',
    description: 'Finishers deal +15% damage. Standard MP economy and movement.',
    unlockId: null,
    color: '#9ce6ff',
    glyph: 'ST',
  },
  {
    id: 'flow',
    name: 'Flow',
    tagline: 'Fast and slippery',
    description: 'Run +10%, cheaper Rising Ink, longer roll i-frames, higher double jump. Max HP -10.',
    unlockId: 'style_flow',
    color: '#a8dcc4',
    glyph: 'FL',
  },
  {
    id: 'ink',
    name: 'Ink',
    tagline: 'Paint-fueled specials',
    description: 'Start rooms with +25 MP, MP gain +25%, stronger Ink Burst and Paint Slam.',
    unlockId: 'style_ink',
    color: '#eb9cb5',
    glyph: 'IN',
  },
];

export const STYLE_BY_ID: Record<StyleId, StyleDef> = Object.fromEntries(
  STYLES.map((s) => [s.id, s]),
) as Record<StyleId, StyleDef>;

export const TAGS: TagDef[] = [
  // ── FISTS ────────────────────────────────────────────────────────────────
  {
    id: 'heavy_line', name: 'Heavy Line', archetype: 'fists', rarity: 'common',
    description: 'Finisher damage +25% per stack.', stackable: true, maxStacks: 3,
    unlockId: null, glyph: 'HL',
  },
  {
    id: 'one_two', name: 'One-Two', archetype: 'fists', rarity: 'common',
    description: 'Jab and Cross damage +30% per stack.', stackable: true, maxStacks: 2,
    unlockId: null, glyph: '12',
  },
  {
    id: 'echo_jab', name: 'Echo Jab', archetype: 'fists', rarity: 'rare',
    description: 'Jab fires a piercing ink wave for 50% damage.', stackable: false, maxStacks: 1,
    unlockId: null, glyph: 'EJ',
  },
  {
    id: 'aftershock', name: 'Aftershock', archetype: 'fists', rarity: 'epic',
    description: 'Finisher releases a shockwave: 10 damage and strong knockback in a radius around you.', stackable: false, maxStacks: 1,
    unlockId: null, glyph: 'AS',
  },
  {
    id: 'stain', name: 'Stain', archetype: 'fists', rarity: 'rare',
    description: 'Hits apply Stain: each stack deals 2 damage every 0.5s for 3s (max 5 stacks). Extra copies add +2 max stacks.', stackable: true, maxStacks: 2,
    unlockId: null, glyph: 'ST',
  },
  {
    id: 'ricochet_ink', name: 'Ricochet Ink', archetype: 'fists', rarity: 'rare',
    description: 'Finisher fires a piercing ink wave for 60% damage.', stackable: false, maxStacks: 1,
    unlockId: 'tag_ricochet_ink', glyph: 'RI',
  },

  // ── FLOW ─────────────────────────────────────────────────────────────────
  {
    id: 'slick_steps', name: 'Slick Steps', archetype: 'flow', rarity: 'common',
    description: 'Evade Roll cooldown -20% per stack.', stackable: true, maxStacks: 2,
    unlockId: null, glyph: 'SS',
  },
  {
    id: 'ghost_step', name: 'Ghost Step', archetype: 'flow', rarity: 'common',
    description: 'Evade Roll invulnerability +40 ms per stack.', stackable: true, maxStacks: 2,
    unlockId: null, glyph: 'GS',
  },
  {
    id: 'splat_dash', name: 'Splat Dash', archetype: 'flow', rarity: 'rare',
    description: 'Evade Roll leaves an ink puddle that bursts after 0.45s for 8 damage per stack (radius 85, +15 per extra stack).', stackable: true, maxStacks: 2,
    unlockId: null, glyph: 'SD',
  },
  {
    id: 'skyline', name: 'Skyline', archetype: 'flow', rarity: 'rare',
    description: 'Dive kick hitbox +30% and damage +50% per stack.', stackable: true, maxStacks: 2,
    unlockId: null, glyph: 'SK',
  },
  {
    id: 'phantom_mark', name: 'Phantom Mark', archetype: 'flow', rarity: 'epic',
    description: 'Rolling through an enemy marks it. Your next hit on a marked enemy deals +50% damage and grants +10 MP.', stackable: false, maxStacks: 1,
    unlockId: null, glyph: 'PM',
  },
  {
    id: 'double_step', name: 'Double Step', archetype: 'flow', rarity: 'rare',
    description: 'Evade Roll cooldown removed.', stackable: false, maxStacks: 1,
    unlockId: 'tag_double_step', glyph: 'DS',
  },

  // ── INK ──────────────────────────────────────────────────────────────────
  {
    id: 'overflow', name: 'Overflow', archetype: 'ink', rarity: 'common',
    description: 'Start each room with +20 MP and gain +15% MP per stack.', stackable: true, maxStacks: 2,
    unlockId: null, glyph: 'OV',
  },
  {
    id: 'big_burst', name: 'Big Burst', archetype: 'ink', rarity: 'common',
    description: 'Ink Burst radius +20% per stack.', stackable: true, maxStacks: 2,
    unlockId: null, glyph: 'BB',
  },
  {
    id: 'quick_dry', name: 'Quick Dry', archetype: 'ink', rarity: 'common',
    description: 'MP gain +20% per stack.', stackable: true, maxStacks: 2,
    unlockId: null, glyph: 'QD',
  },
  {
    id: 'steady_drip', name: 'Steady Drip', archetype: 'ink', rarity: 'common',
    description: 'MP regeneration +40% per stack.', stackable: true, maxStacks: 2,
    unlockId: null, glyph: 'DR',
  },
  {
    id: 'vampiric_ink', name: 'Vampiric Ink', archetype: 'ink', rarity: 'rare',
    description: 'Ink Burst heals 5 HP per enemy hit (up to 20 per burst) per stack.', stackable: true, maxStacks: 2,
    unlockId: null, glyph: 'VI',
  },
  {
    id: 'lingering_color', name: 'Lingering Color', archetype: 'ink', rarity: 'epic',
    description: 'Ink Burst leaves a paint zone for 3s that deals 5 damage every 0.5s.', stackable: false, maxStacks: 1,
    unlockId: null, glyph: 'LC',
  },
  {
    id: 'chromatic_echo', name: 'Chromatic Echo', archetype: 'ink', rarity: 'rare',
    description: 'Ink Burst fires 8 ink bolts that deal 6 damage each.', stackable: false, maxStacks: 1,
    unlockId: 'tag_chromatic_echo', glyph: 'CE',
  },

  // ── GRIT ─────────────────────────────────────────────────────────────────
  {
    id: 'thick_skin', name: 'Thick Skin', archetype: 'grit', rarity: 'common',
    description: '+20 max HP and heal 20 HP per stack.', stackable: true, maxStacks: 3,
    unlockId: null, glyph: 'TS',
  },
  {
    id: 'fresh_coat', name: 'Fresh Coat', archetype: 'grit', rarity: 'common',
    description: 'Heal 5 HP after clearing each room per stack.', stackable: true, maxStacks: 2,
    unlockId: null, glyph: 'FC',
  },
  {
    id: 'paint_blood', name: 'Paint Blood', archetype: 'grit', rarity: 'rare',
    description: 'When an enemy hits you, it takes 6 damage per stack.', stackable: true, maxStacks: 2,
    unlockId: null, glyph: 'PB',
  },
  {
    id: 'second_wind', name: 'Second Wind', archetype: 'grit', rarity: 'epic',
    description: 'Once per run, survive a lethal hit at 30% max HP with 1.5s of invulnerability.', stackable: false, maxStacks: 1,
    unlockId: null, glyph: 'SW',
  },
  {
    id: 'last_stroke', name: 'Last Stroke', archetype: 'grit', rarity: 'rare',
    description: 'While below 35% HP, deal +30% damage.', stackable: false, maxStacks: 1,
    unlockId: null, glyph: 'LS',
  },
  {
    id: 'tough_hide', name: 'Tough Hide', archetype: 'grit', rarity: 'rare',
    description: 'Damage taken -10% per stack.', stackable: true, maxStacks: 2,
    unlockId: 'tag_tough_hide', glyph: 'TH',
  },

  // ── ENDLESS DEPTHS (depth-gated Hideout unlocks) ─────────────────────────
  {
    id: 'ember_ward', name: 'Ember Ward', archetype: 'grit', rarity: 'rare',
    description: 'Blocked hits store an Ember (cap 3, +1 per extra stack). Your next Crit Sweep spends every Ember in an ink nova: 14 damage and 16 poise per Ember.',
    stackable: true, maxStacks: 2, unlockId: 'tag_ember_ward', glyph: 'EW',
  },
  {
    id: 'grave_tithe', name: 'Grave Tithe', archetype: 'grit', rarity: 'rare',
    description: 'Finisher and Crit kills heal 2 HP per stack.', stackable: true, maxStacks: 2,
    unlockId: 'tag_grave_tithe', glyph: 'GT',
  },
];

export const TAG_BY_ID: Record<TagId, TagDef> = Object.fromEntries(TAGS.map((t) => [t.id, t]));

export const BASE_TAG_IDS = TAGS.filter((t) => t.unlockId === null).map((t) => t.id);

export const RARITY_WEIGHT: Record<'normal' | 'elite', Record<Rarity, number>> = {
  normal: { common: 62, rare: 30, epic: 8 },
  elite: { common: 32, rare: 43, epic: 25 },
};

export const RARITY_COLOR: Record<Rarity, string> = {
  common: '#9ce6ff',
  rare: '#f2d79a',
  epic: '#eb9cb5',
};

export const RARITY_PRICE: Record<Rarity, number> = {
  common: 28,
  rare: 48,
  epic: 72,
};

export const ARCHETYPE_COLOR: Record<Archetype, string> = {
  fists: '#f0b784',
  flow: '#a8dcc4',
  ink: '#eb9cb5',
  grit: '#f2d79a',
};

export const ARCHETYPE_LABEL: Record<Archetype, string> = {
  fists: 'FISTS',
  flow: 'FLOW',
  ink: 'INK',
  grit: 'GRIT',
};

export const UNLOCKS: UnlockDef[] = [
  {
    id: 'style_flow', name: 'Fighting Style: Flow', kind: 'style',
    description: 'Unlock Flow: faster run, cheaper Rising Ink, longer roll i-frames and a higher double jump. Slightly lower HP.',
    cost: 30, glyph: 'FL',
  },
  {
    id: 'style_ink', name: 'Fighting Style: Ink', kind: 'style',
    description: 'Unlock Ink: rooms begin with +25 MP, MP gain is higher and Ink Burst / Paint Slam hit harder.',
    cost: 30, glyph: 'IN',
  },
  {
    id: 'tag_ricochet_ink', name: 'Ink Tag: Ricochet Ink', kind: 'tag',
    description: 'Adds Ricochet Ink to the reward pool: Finishers fire a piercing ink wave.',
    cost: 25, glyph: 'RI',
  },
  {
    id: 'tag_double_step', name: 'Ink Tag: Double Step', kind: 'tag',
    description: 'Adds Double Step to the reward pool: Evade Roll cooldown removed.',
    cost: 25, glyph: 'DS',
  },
  {
    id: 'tag_chromatic_echo', name: 'Ink Tag: Chromatic Echo', kind: 'tag',
    description: 'Adds Chromatic Echo to the reward pool: Ink Burst fires 8 ink bolts.',
    cost: 25, glyph: 'CE',
  },
  {
    id: 'tag_tough_hide', name: 'Ink Tag: Tough Hide', kind: 'tag',
    description: 'Adds Tough Hide to the reward pool: take less damage.',
    cost: 25, glyph: 'TH',
  },
  {
    id: 'reroll_plus', name: 'Extra Reroll', kind: 'perk',
    description: 'Start every run with +1 reward reroll token.',
    cost: 20, glyph: 'RR',
  },
  {
    id: 'start_ink', name: 'Fresh Can', kind: 'perk',
    description: 'Start every run with 25 Ink.',
    cost: 20, glyph: 'FC',
  },
  {
    id: 'boon_cinder_pact', name: 'Cinder Pact', kind: 'perk',
    description: 'Boon: ember-lit gauntlet; the first blocked hit each room bursts for 18 fire damage around you; rooms start with +1 Ember when Ember Ward is held. Toggle in Hideout.',
    cost: 30, glyph: 'CP', minDepth: 5,
  },
  {
    id: 'tag_ember_ward', name: 'Ink Tag: Ember Ward', kind: 'tag',
    description: 'Adds Ember Ward to the reward pool: blocked hits store Embers; your next Crit Sweep spends them in an ink nova.',
    cost: 40, glyph: 'EW', minDepth: 5,
  },
  {
    id: 'tag_grave_tithe', name: 'Ink Tag: Grave Tithe', kind: 'tag',
    description: 'Adds Grave Tithe to the reward pool: Finisher and Crit kills heal 2 HP per stack.',
    cost: 50, glyph: 'GT', minDepth: 10,
  },
];

export const UNLOCK_BY_ID: Record<string, UnlockDef> = Object.fromEntries(UNLOCKS.map((u) => [u.id, u]));

export const ASCENSIONS: AscensionDef[] = [
  { level: 0, name: 'Fresh Paint', description: 'The standard Night Run.' },
  { level: 1, name: 'Ink Pressure I', description: 'Enemies: +12% HP, +8% damage. Shops: +10% prices. Chroma: -5%.' },
  { level: 2, name: 'Ink Pressure II', description: 'Enemies: +24% HP, +16% damage. Shops: +20% prices. Chroma: -10%.' },
  { level: 3, name: 'Ink Pressure III', description: 'Enemies: +36% HP, +24% damage. Shops: +30% prices. Chroma: -15%. Elites bring extra backup.' },
  { level: 4, name: 'Ink Pressure IV', description: 'Enemies: +48% HP, +32% damage. Shops: +40% prices. Chroma: -20%. Elites bring extra backup.' },
  { level: 5, name: 'Ink Pressure V', description: 'Enemies: +60% HP, +40% damage. Shops: +50% prices. Chroma: -25%. Elites bring extra backup.' },
];

export const DISTRICT_NAMES: Record<1 | 2 | 3 | 4, string> = {
  1: 'Lantern Market',
  2: 'Arcade Alley',
  3: 'Rooftop Marquee',
  4: 'The Reliquary',
};

export const DISTRICT_SUBTITLES: Record<1 | 2 | 3 | 4, string> = {
  1: 'Where the night begins.',
  2: 'Bone vaults and bad intentions.',
  3: 'Under a bleeding moon.',
  4: 'The Curator is waiting.',
};

export const BASE_HP = 100;
export const BASE_INK_CAP = 100;

// ── Shrine curses & Forge gauntlet tempers (dark-fantasy event rooms) ────────

export type CurseId = 'frail' | 'blood_price' | 'leaden_arms' | 'empty_vessel' | 'hunted';

export interface CurseDef {
  id: CurseId;
  name: string;
  description: string;
  glyph: string;
}

export const CURSES: CurseDef[] = [
  { id: 'frail', name: 'Frail', description: 'Max HP reduced by 15%.', glyph: 'FR' },
  { id: 'blood_price', name: 'Blood Price', description: 'Damage taken from hits +20%.', glyph: 'BP' },
  { id: 'leaden_arms', name: 'Leaden Arms', description: 'Evade Roll cooldown +20%.', glyph: 'LA' },
  { id: 'empty_vessel', name: 'Empty Vessel', description: 'MP gain -20% (regen and hits).', glyph: 'EV' },
  { id: 'hunted', name: 'Hunted', description: 'Wardens and elite enemies gain +15% HP.', glyph: 'HU' },
];

export const CURSE_BY_ID: Record<CurseId, CurseDef> = Object.fromEntries(CURSES.map((c) => [c.id, c])) as Record<CurseId, CurseDef>;

export type TemperId = 'whet_ink' | 'deep_breath' | 'wide_arc' | 'cinder_hoard';

export interface TemperDef {
  id: TemperId;
  name: string;
  description: string;
  glyph: string;
  basePrice: number;
}

/**
 * Gauntlet tempers sold at a Forge for Chroma. `cinder_hoard` raises the Ember cap and is only
 * stocked once the run holds Ember Ward (Slice B — Endless Depths).
 */
export const TEMPERS: TemperDef[] = [
  { id: 'whet_ink', name: 'Whet Ink', description: 'Gauntlet strikes deal +12% damage for the run.', glyph: 'WI', basePrice: 28 },
  { id: 'deep_breath', name: 'Deep Breath', description: 'Perfect Parry window +30 ms for the run.', glyph: 'DB', basePrice: 26 },
  { id: 'wide_arc', name: 'Wide Arc', description: 'Crit Sweep radius +15% for the run.', glyph: 'WA', basePrice: 26 },
  { id: 'cinder_hoard', name: 'Cinder Hoard', description: 'Ember cap +1 (needs Ember Ward).', glyph: 'CH', basePrice: 30 },
];

export const TEMPER_BY_ID: Record<string, TemperDef> = Object.fromEntries(TEMPERS.map((t) => [t.id, t]));

/** Extra Chroma granted for clearing a Warden chamber (on top of its room clear bonus). */
export const WARDEN_BONUS_CHROMA = 10;
