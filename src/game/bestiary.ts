/**
 * Bestiary (enemy intel) data for the dark-fantasy re-theme.
 *
 * Move labels and attack classes are sourced from COMBAT_MOVES so the intel panel can never
 * drift from the simulation. Icons are resolved by the UI from each entry's `variant`.
 */
import { COMBAT_MOVES, type AttackClass } from './combat';
import type { SpriteVariant } from './pixelChars';

export type BestiaryTier = 'skirmish' | 'elite' | 'warden' | 'boss' | 'endless';

export interface BestiaryMove {
  id: string;
  label: string;
  attackClass: AttackClass;
}

export interface BestiaryEntry {
  id: string;
  name: string;
  tier: BestiaryTier;
  tierLabel: string;
  role: string;
  variant: SpriteVariant;
  lore: string;
  /** Short tactical read shown above the move list. */
  read: string;
  moveIds: string[];
  /** Extra note (Endless variant, Warden bounty, etc.). */
  note?: string;
}

export interface AttackClassInfo {
  cls: AttackClass;
  badge: string;
  /** How to answer this attack class in one sentence. */
  howTo: string;
  /** Compact legend text for the top rail. */
  legend: string;
}

export const ATTACK_CLASS_INFO: Record<AttackClass, AttackClassInfo> = {
  normal: {
    cls: 'normal',
    badge: 'NORMAL',
    howTo: 'Block, roll or parry.',
    legend: 'block · roll · parry',
  },
  purple: {
    cls: 'purple',
    badge: 'PURPLE · ROLL-BREAKER',
    howTo: 'Block, parry or jump. Roll fails.',
    legend: 'block · parry · jump (roll fails)',
  },
  red: {
    cls: 'red',
    badge: 'RED · GUARD-BREAKER',
    howTo: 'Perfect parry, roll, jump or outspace. Block fails.',
    legend: 'perfect parry · roll · jump · outspace (block fails)',
  },
  yellow: {
    cls: 'yellow',
    badge: 'YELLOW · JUMP-ONLY',
    howTo: 'Jump only. Block, roll and parry fail.',
    legend: 'jump only (block / roll / parry fail)',
  },
};

/** Order of the class legend at the top of the Bestiary. */
export const BESTIARY_CLASS_ORDER: AttackClass[] = ['normal', 'purple', 'red', 'yellow'];

export const GUARD_BADGE_NOTE = 'Guard Badge absorbs one hit of any class.';

/** Resolve an entry's move ids into live labels + attack classes from the combat sim. */
export function bestiaryMoves(entry: BestiaryEntry): BestiaryMove[] {
  return entry.moveIds.map((id) => {
    const def = COMBAT_MOVES[id];
    return {
      id,
      label: def?.label ?? id,
      attackClass: def?.attackClass ?? 'normal',
    };
  });
}

const CURATOR_MOVES = ['boss_sweep', 'boss_backhand', 'boss_charge', 'verdict', 'gallery_sweep', 'color_rain'];

export const BESTIARY_ENTRIES: BestiaryEntry[] = [
  {
    id: 'dull',
    name: 'Dull',
    tier: 'skirmish',
    tierLabel: 'SKIRMISH',
    role: 'Lantern Market thug',
    variant: 'dull',
    lore: 'A lantern-market brawler with a heavy mallet, a heavier shoulder and very little patience.',
    read: 'Slow windups. Block or parry the swings, then punish the recovery with a full Jab > Cross > Finisher chain.',
    moveIds: ['dull_swing', 'dull_ram', 'can_crusher'],
  },
  {
    id: 'rusher',
    name: 'Rusher',
    tier: 'skirmish',
    tierLabel: 'SKIRMISH',
    role: 'Alley blade',
    variant: 'rusher',
    lore: 'A dashing blade who closes the lane in a blink and sweeps low when you try to stand your ground.',
    read: 'Dash Slash and Rising Rip are normal hits — block or parry. Slide Sweep is a YELLOW low: jump it, never block or roll.',
    moveIds: ['rusher_dash', 'rusher_rip', 'slide_sweep'],
  },
  {
    id: 'spitter',
    name: 'Spitter',
    tier: 'skirmish',
    tierLabel: 'SKIRMISH',
    role: 'Backline paint-hurler',
    variant: 'spitter',
    lore: 'A hunched caster who keeps his distance behind a looping hose and a tank of bad paint.',
    read: 'Paint Glob is a lobbed normal hit — block, roll or parry. Sticky Geyser is PURPLE: jump it, rolling fails.',
    moveIds: ['spitter_throw', 'spitter_whip', 'sticky_geyser'],
  },
  {
    id: 'gilded',
    name: 'Gilded',
    tier: 'elite',
    tierLabel: 'ELITE',
    role: 'Armoured heavy',
    variant: 'gilded',
    lore: 'A gold-plated hulk plated in precious metal and stubborn poise. Slow, armoured and utterly convinced of its own worth.',
    read: 'Piston Slam and Quake Stomp are normal. Fault Line is RED: perfect parry, roll, jump or outspace — blocking fails. Break its poise with Crit Sweeps and heavy hits.',
    moveIds: ['gilded_slam', 'gilded_stomp', 'fault_line'],
  },
  {
    id: 'neon_rusher',
    name: 'Neon Rusher',
    tier: 'elite',
    tierLabel: 'ELITE',
    role: 'Neon duelist',
    variant: 'neon_rusher',
    lore: 'A sleek showman duelist who paints the arena with crescent arcs and a blinding cross of light.',
    read: 'Neon Slash and Crescent Cast are normal. Neon Cross is PURPLE: block, parry or jump — rolling through it fails.',
    moveIds: ['neon_dash', 'neon_crescent', 'neon_cross'],
  },
  {
    id: 'curator',
    name: 'The Curator',
    tier: 'boss',
    tierLabel: 'BOSS',
    role: 'Keeper of The Reliquary',
    variant: 'curator',
    lore: 'Keeper of The Reliquary and of every shade the Syndicate stole. He waits in the final room with a roller the size of a streetlamp.',
    read: 'Roller Sweep and Paint Charge are normal. Curator\'s Verdict is RED. In phase two, Gallery Sweep is YELLOW (jump only) and Color Rain is PURPLE. Read the tell, not the size.',
    moveIds: CURATOR_MOVES,
    note: 'Boss · Room 9 · Phase 2 at 50% HP summons two Dull adds and adds Gallery Sweep and Color Rain.',
  },
  {
    id: 'warden_iron',
    name: 'Warden of Iron',
    tier: 'warden',
    tierLabel: 'WARDEN',
    role: 'Champion of the Depths',
    variant: 'warden_iron',
    lore: 'A Gilded champion bound in iron plate. One of the two Wardens that guard Room 5 in the Rooftop Marquee.',
    read: 'Piston Slam and Quake Stomp are normal. Fault Line is RED; Iron Toll is YELLOW — jump it. Breaking a Warden pays +10 Chroma and rolls its tag reward at elite odds.',
    moveIds: ['gilded_slam', 'gilded_stomp', 'fault_line', 'warden_toll'],
    note: 'Warden chamber · Room 5 · +10 Chroma and elite tag odds on victory.',
  },
  {
    id: 'warden_sparks',
    name: 'Warden of Sparks',
    tier: 'warden',
    tierLabel: 'WARDEN',
    role: 'Champion of the Depths',
    variant: 'warden_sparks',
    lore: 'A Neon champion wreathed in crackling colour. The other Warden that guards Room 5 in the Rooftop Marquee.',
    read: 'Neon Slash and Crescent Cast are normal. Neon Cross is PURPLE; Spark Flurry is RED — perfect parry, roll, jump or outspace. Slaying a Warden pays +10 Chroma and elite tag odds.',
    moveIds: ['neon_dash', 'neon_crescent', 'neon_cross', 'spark_flurry'],
    note: 'Warden chamber · Room 5 · +10 Chroma and elite tag odds on victory.',
  },
  {
    id: 'curator_ascendant',
    name: 'Ascendant Curator',
    tier: 'endless',
    tierLabel: 'ENDLESS · ASCENDANT',
    role: 'Endless boss · every 10th depth (10/20/30…)',
    variant: 'curator_ascendant',
    lore: 'The Curator reforged for the Endless depths, every stolen color burning brighter and far less patient.',
    read: 'Uses the Curator\'s full pattern — Roller Sweep, Backhand Roller and Paint Charge are normal; Curator\'s Verdict is RED; Gallery Sweep is YELLOW; Color Rain is PURPLE. Appears every 10th depth (10, 20, 30…) under that depth\'s rotating affixes; expect less breathing room between tells.',
    moveIds: CURATOR_MOVES,
    note: 'Endless boss · depths 10, 20, 30… · fights under the depth\'s active affixes (e.g. Blood Moon, Iron Hide) · rewards an elite-odds Ink Tag on victory.',
  },
];
