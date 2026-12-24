import type { CurseId, StyleId, TagId, TemperId } from './data';
import {
  ASCENSIONS, BASE_HP, CURSES, RARITY_PRICE, STYLES, STYLE_BY_ID, TAG_BY_ID,
  TEMPERS, UNLOCK_BY_ID, UNLOCKS, WARDEN_BONUS_CHROMA,
} from './data';
import type { MetaState } from '../core/types';
import type { DistrictId, MapNode, NodeType, RunMap } from './map';
import { BOSS_STEP, generateMap, mapChoices, NODE_META, REGULAR_STEP_COUNT, RUN_COMPLETE_STEP } from './map';
import { cashOutBonus, emptyRunMap, generateEndlessChoices } from './endless';
import { Rng, hashString } from './rng';
import { availableTagPool, rollRandomTag, rollTagChoices } from './tags';
import type { StorageLike } from '../core/storage';
import { clearRunRaw, loadRunRaw, saveRunRaw } from '../core/storage';

export interface PathEntry {
  step: number;
  nodeId: string;
  type: NodeType;
  cleared: boolean;
}

export interface RewardState {
  nodeId: string;
  elite: boolean;
  choices: TagId[];
  rerollsUsed: number;
}

export interface ShopOffer {
  id: string;
  kind: 'tag' | 'heal' | 'utility';
  tagId?: TagId;
  name: string;
  description: string;
  price: number;
  sold: boolean;
}

export interface ShopState {
  nodeId: string;
  offers: ShopOffer[];
}

export interface RunStats {
  kills: number;
  roomsCleared: number;
  elitesCleared: number;
  maxCombo: number;
  damageTaken: number;
  damageDealt: number;
  timeMs: number;
  chromaEarned: number;
}

export type RunMode = 'story' | 'endless';

/** Pseudo-node id for the Endless opening draft (3 Ink Tags, pick 1 before Depth 1). */
export const ENDLESS_DRAFT_ID = 'endless-draft';

export interface EndlessState {
  /** Depth whose choices are currently on offer (starts at 1; +1 after every cleared room). */
  depth: number;
  /** The rooms on offer for `depth` (1 node on forced Warden/boss depths, 2-3 otherwise). */
  choices: MapNode[];
  /** Deepest depth reached this run (for records and depth-gated Hideout unlocks). */
  maxDepth: number;
}

export interface RunState {
  version: 2;
  mode: RunMode;
  seed: string;
  style: StyleId;
  ascension: number;
  map: RunMap;
  /** Story: next room step (0..8). Endless: always 0 (depth lives in `endless`). */
  nextStep: number;
  path: PathEntry[];
  hp: number;
  maxHp: number;
  ink: number;
  chroma: number;
  tags: Record<TagId, number>;
  /** Snapshot of Hideout unlocks at run start (controls which tags can appear). */
  unlocks: string[];
  rerolls: number;
  reward: RewardState | null;
  shop: ShopState | null;
  /** Shrine curses currently afflicting this run (each at most once). */
  curses: CurseId[];
  /** Gauntlet tempers bought at Forges for this run. */
  tempers: TemperId[];
  /** Endless Depths state (only when mode === 'endless'). */
  endless?: EndlessState;
  /** Cinder Pact boon active for this run (Endless unlock + meta toggle at run start). */
  cinderPact?: boolean;
  flags: { secondWindUsed?: boolean; cashedOut?: boolean };
  stats: RunStats;
  result: 'victory' | 'defeat' | null;
  marksAwarded?: number;
  startedAt: number;
  finishedAt?: number;
}

export interface CombatSummary {
  victory: boolean;
  hp: number;
  ink: number;
  chromaEarned: number;
  kills: number;
  elitesKilled: number;
  maxCombo: number;
  damageDealt: number;
  damageTaken: number;
  timeMs: number;
  secondWindUsed: boolean;
}

export const FIRST_NODE_HEAL_ON_CLEAR = 5;

export function getStyleDef(style: StyleId) {
  return STYLE_BY_ID[style];
}

export function isStyleUnlocked(style: StyleId, meta: MetaState): boolean {
  const def = STYLE_BY_ID[style];
  if (!def) return false;
  return def.unlockId === null || meta.unlocks.includes(def.unlockId);
}

export function maxAscension(meta: MetaState): number {
  return meta.wins > 0 ? 5 : 0;
}

export function styleMaxHp(style: StyleId): number {
  return BASE_HP + (style === 'flow' ? -10 : 0);
}

export function unlockWithMarks(meta: MetaState, unlockId: string): boolean {
  const def = UNLOCK_BY_ID[unlockId];
  if (!def) return false;
  if (meta.unlocks.includes(unlockId)) return false;
  // Endless Depths gates: some Hideout unlocks require reaching a depth first.
  if ((def.minDepth ?? 0) > 0 && meta.bestEndlessDepth < (def.minDepth ?? 0)) return false;
  if (meta.inkMarks < def.cost) return false;
  meta.inkMarks -= def.cost;
  meta.unlocks.push(unlockId);
  return true;
}

/** True once a story Curator has been beaten (unlocks Endless Depths on the Title screen). */
export function endlessUnlocked(meta: MetaState): boolean {
  return meta.wins > 0;
}

function cinderPactActive(meta: MetaState): boolean {
  return meta.unlocks.includes('boon_cinder_pact') && !!meta.cinderPact;
}

export function startRun(seed: string, style: StyleId, ascension: number, meta: MetaState): RunState {
  const maxHp = styleMaxHp(style);
  const startInk = meta.unlocks.includes('start_ink') ? 25 : 0;
  const rerolls = 1 + (meta.unlocks.includes('reroll_plus') ? 1 : 0);
  const asc = Math.min(Math.max(0, Math.round(ascension)), maxAscension(meta));
  return {
    version: 2,
    mode: 'story',
    seed,
    style,
    ascension: asc,
    map: generateMap(seed),
    nextStep: 0,
    path: [],
    hp: maxHp,
    maxHp,
    // Every fighter starts with 50 MP; the Fresh Can Hideout perk adds +25.
    ink: Math.min(100, 50 + startInk),
    chroma: 0,
    tags: {},
    unlocks: [...meta.unlocks],
    rerolls,
    reward: null,
    shop: null,
    curses: [],
    tempers: [],
    cinderPact: cinderPactActive(meta),
    flags: {},
    stats: {
      kills: 0, roomsCleared: 0, elitesCleared: 0, maxCombo: 0,
      damageTaken: 0, damageDealt: 0, timeMs: 0, chromaEarned: 0,
    },
    result: null,
    startedAt: Date.now(),
  };
}

/**
 * Start a fresh Endless Depths run at Depth 1.
 * Style + Ascension (applies and stacks with depth scaling), a 3-tag starter draft (pick 1),
 * and the Cinder Pact boon when unlocked + toggled on in the Hideout.
 */
export function startEndlessRun(seed: string, style: StyleId, ascension: number, meta: MetaState): RunState {
  const maxHp = styleMaxHp(style);
  const startInk = meta.unlocks.includes('start_ink') ? 25 : 0;
  const rerolls = 1 + (meta.unlocks.includes('reroll_plus') ? 1 : 0);
  const asc = Math.min(Math.max(0, Math.round(ascension)), maxAscension(meta));
  const draftRng = new Rng(hashString(`${seed}:endless:draft:${style}:${asc}`));
  const draftChoices = rollTagChoices(draftRng, {}, meta.unlocks, 'normal', 3);
  return {
    version: 2,
    mode: 'endless',
    seed,
    style,
    ascension: asc,
    map: emptyRunMap(seed),
    nextStep: 0,
    path: [],
    hp: maxHp,
    maxHp,
    ink: Math.min(100, 50 + startInk),
    chroma: 0,
    tags: {},
    unlocks: [...meta.unlocks],
    rerolls,
    reward: draftChoices.length > 0 ? { nodeId: ENDLESS_DRAFT_ID, elite: false, choices: draftChoices, rerollsUsed: 0 } : null,
    shop: null,
    curses: [],
    tempers: [],
    endless: { depth: 1, choices: generateEndlessChoices(seed, 1, asc), maxDepth: 1 },
    cinderPact: cinderPactActive(meta),
    flags: {},
    stats: {
      kills: 0, roomsCleared: 0, elitesCleared: 0, maxCombo: 0,
      damageTaken: 0, damageDealt: 0, timeMs: 0, chromaEarned: 0,
    },
    result: null,
    startedAt: Date.now(),
  };
}

/**
 * "Descend" after a story Curator victory: keep the build (HP, MP, Chroma, tags, curses, tempers,
 * rerolls) and convert the run into Endless Depths starting at Depth 1. Story marks were already
 * banked by finalizeRun; endless path/stats start fresh.
 */
export function descendIntoEndless(run: RunState, meta: MetaState): boolean {
  if (run.mode !== 'story' || run.result !== 'victory') return false;
  run.mode = 'endless';
  run.result = null;
  delete run.marksAwarded;
  delete run.finishedAt;
  run.map = emptyRunMap(run.seed);
  run.nextStep = 0;
  run.path = [];
  run.reward = null;
  run.shop = null;
  run.endless = { depth: 1, choices: generateEndlessChoices(run.seed, 1, run.ascension), maxDepth: 1 };
  run.cinderPact = cinderPactActive(meta);
  run.flags = {};
  run.stats = {
    kills: 0, roomsCleared: 0, elitesCleared: 0, maxCombo: 0,
    damageTaken: 0, damageDealt: 0, timeMs: 0, chromaEarned: 0,
  };
  run.startedAt = Date.now();
  return true;
}

export function choicesForRun(run: RunState): MapNode[] {
  if (run.mode === 'endless' && run.endless) return run.endless.choices;
  return mapChoices(run.map, run.nextStep);
}

export function tagCount(tags: Record<string, number>, id: string): number {
  return tags[id] ?? 0;
}

/** Adds a tag to the run, applying immediate effects like extra max HP. */
export function grantTagToRun(run: RunState, tagId: TagId): boolean {
  const def = TAG_BY_ID[tagId];
  if (!def) return false;
  const owned = tagCount(run.tags, tagId);
  if (owned >= def.maxStacks) return false;
  run.tags[tagId] = owned + 1;
  if (tagId === 'thick_skin') {
    run.maxHp += 20;
    run.hp = Math.min(run.maxHp, run.hp + 20);
  }
  return true;
}

function freshCoatHeal(run: RunState): void {
  const stacks = tagCount(run.tags, 'fresh_coat');
  if (stacks > 0) run.hp = Math.min(run.maxHp, run.hp + FIRST_NODE_HEAL_ON_CLEAR * stacks);
}

function recordClearedNode(run: RunState, node: MapNode): void {
  if (run.mode === 'endless' && run.endless) {
    const clearedDepth = node.depth ?? run.endless.depth;
    run.path.push({ step: clearedDepth, nodeId: node.id, type: node.type, cleared: true });
    run.stats.roomsCleared += 1;
    const nextDepth = clearedDepth + 1;
    run.endless.maxDepth = Math.max(run.endless.maxDepth, clearedDepth);
    run.endless.depth = nextDepth;
    run.endless.choices = generateEndlessChoices(run.seed, nextDepth, run.ascension);
    return;
  }
  run.path.push({ step: node.step, nodeId: node.id, type: node.type, cleared: true });
  run.stats.roomsCleared += 1;
  run.nextStep = node.step >= BOSS_STEP ? RUN_COMPLETE_STEP : node.step + 1;
}

/** Warden chambers, Elite rooms and Endless boss floors roll their tag rewards at elite rarity weights. */
export function isEliteRewardNode(node: MapNode): boolean {
  return node.type === 'elite' || node.type === 'warden' || (node.type === 'boss' && !!node.depth);
}

export function createReward(run: RunState, node: MapNode, rerollsUsed = 0): RewardState {
  const rng = new Rng(hashString(`${run.seed}:reward:${node.id}:${rerollsUsed}:${run.path.length}`));
  const elite = isEliteRewardNode(node);
  const choices = rollTagChoices(rng, run.tags, run.unlocks, elite ? 'elite' : 'normal', 3);
  return { nodeId: node.id, elite, choices, rerollsUsed };
}

export function rerollReward(run: RunState): boolean {
  const reward = run.reward;
  if (!reward || run.rerolls <= 0) return false;
  const node = reward.nodeId;
  run.rerolls -= 1;
  const nextUsed = reward.rerollsUsed + 1;
  const rng = new Rng(hashString(`${run.seed}:reward:${node}:${nextUsed}:${run.nextStep}`));
  const elite = reward.elite;
  reward.choices = rollTagChoices(rng, run.tags, run.unlocks, elite ? 'elite' : 'normal', 3);
  reward.rerollsUsed = nextUsed;
  return true;
}

export function chooseReward(run: RunState, tagId: TagId): boolean {
  if (!run.reward) return false;
  if (!run.reward.choices.includes(tagId)) return false;
  if (!grantTagToRun(run, tagId)) return false;
  run.reward = null;
  return true;
}

/**
 * Apply a finished combat's summary to the run.
 * On victory, records the node, advances, heals Fresh Coat, and creates a reward for non-boss rooms.
 */
export function applyCombatOutcome(run: RunState, node: MapNode, summary: CombatSummary): { reward: RewardState | null } {
  run.hp = Math.max(0, Math.min(run.maxHp, summary.hp));
  run.ink = Math.max(0, Math.min(100, summary.ink));
  run.chroma += summary.chromaEarned;
  run.flags.secondWindUsed = summary.secondWindUsed;
  const s = run.stats;
  s.kills += summary.kills;
  s.elitesCleared += summary.elitesKilled;
  s.maxCombo = Math.max(s.maxCombo, summary.maxCombo);
  s.damageDealt += summary.damageDealt;
  s.damageTaken += summary.damageTaken;
  s.timeMs += summary.timeMs;
  s.chromaEarned += summary.chromaEarned;

  if (!summary.victory) {
    run.result = 'defeat';
    if (run.mode === 'endless') {
      if (run.endless) run.endless.maxDepth = Math.max(run.endless.maxDepth, node.depth ?? run.endless.depth);
    } else {
      run.nextStep = RUN_COMPLETE_STEP;
    }
    run.reward = null;
    run.shop = null;
    return { reward: null };
  }

  recordClearedNode(run, node);
  freshCoatHeal(run);

  // Warden chambers pay bonus Chroma on top of the room clear bonus and use elite tag odds.
  if (node.type === 'warden') {
    run.chroma += WARDEN_BONUS_CHROMA;
    run.stats.chromaEarned += WARDEN_BONUS_CHROMA;
  }

  // Endless Depths: every cleared depth (incl. Ascendant boss floors) opens Next with a tag reward.
  if (run.mode === 'endless') {
    const reward = createReward(run, node);
    run.reward = reward;
    return { reward };
  }

  if (node.type === 'boss' || run.nextStep >= RUN_COMPLETE_STEP) {
    run.reward = null;
    return { reward: null };
  }

  const reward = createReward(run, node);
  run.reward = reward;
  return { reward };
}

// ── Support rooms ──────────────────────────────────────────────────────────

function priceScale(run: RunState, district: DistrictId): number {
  return (1 + 0.1 * run.ascension) * (1 + 0.1 * (district - 1));
}

export function makeShop(run: RunState, node: MapNode): ShopState {
  const rng = new Rng(hashString(`${node.seed}:shop:${run.ascension}:${run.nextStep}`));
  const tagId = rollRandomTag(rng, run.tags, run.unlocks, node.district >= 3 ? 'elite' : 'normal');
  const scale = priceScale(run, node.district);
  const offers: ShopOffer[] = [];

  if (tagId) {
    const def = TAG_BY_ID[tagId]!;
    offers.push({
      id: 'tag-offer',
      kind: 'tag',
      tagId,
      name: def.name,
      description: def.description,
      price: Math.round(RARITY_PRICE[def.rarity] * scale),
      sold: false,
    });
  }

  offers.push({
    id: 'heal-offer',
    kind: 'heal',
    name: 'Repair Kit',
    description: 'Heal 30% of max HP.',
    price: Math.round((24 + 6 * (node.district - 1)) * scale),
    sold: false,
  });

  const utility = rng.pick(['reroll', 'maxhp'] as const);
  if (utility === 'reroll') {
    offers.push({
      id: 'utility-offer',
      kind: 'utility',
      name: 'Reward Reroll Token',
      description: 'Gain +1 reroll token for reward screens.',
      price: Math.round(18 * scale),
      sold: false,
    });
  } else {
    offers.push({
      id: 'utility-offer',
      kind: 'utility',
      name: 'Extra Layer',
      description: '+10 max HP and heal 10 HP.',
      price: Math.round(34 * scale),
      sold: false,
    });
  }

  return { nodeId: node.id, offers };
}

export function openShop(run: RunState, node: MapNode): ShopState {
  run.shop = makeShop(run, node);
  return run.shop;
}

export function canBuyOffer(run: RunState, offer: ShopOffer): { ok: boolean; reason: string } {
  if (offer.sold) return { ok: false, reason: 'Sold' };
  if (run.chroma < offer.price) return { ok: false, reason: 'Not enough Chroma' };
  if (offer.kind === 'heal' && run.hp >= run.maxHp) return { ok: false, reason: 'HP is full' };
  return { ok: true, reason: '' };
}

export function buyShopOffer(run: RunState, offerId: string): { ok: boolean; reason?: string } {
  if (!run.shop) return { ok: false, reason: 'No shop open' };
  const offer = run.shop.offers.find((o) => o.id === offerId);
  if (!offer) return { ok: false, reason: 'Offer not found' };
  const check = canBuyOffer(run, offer);
  if (!check.ok) return { ok: false, reason: check.reason };

  run.chroma -= offer.price;
  offer.sold = true;

  if (offer.kind === 'tag' && offer.tagId) {
    grantTagToRun(run, offer.tagId);
  } else if (offer.kind === 'heal') {
    run.hp = Math.min(run.maxHp, run.hp + Math.ceil(run.maxHp * 0.3));
  } else if (offer.id === 'utility-offer') {
    if (offer.name.includes('Reroll')) run.rerolls += 1;
    else {
      run.maxHp += 10;
      run.hp = Math.min(run.maxHp, run.hp + 10);
    }
  }
  return { ok: true };
}

export function leaveShop(run: RunState, node: MapNode): void {
  if (!run.shop) return;
  run.shop = null;
  recordClearedNode(run, node);
  freshCoatHeal(run);
}

export function chooseRefuge(run: RunState, node: MapNode, choice: 'rest' | 'meditate'): { tagId: TagId | null } {
  let tagId: TagId | null = null;
  if (choice === 'rest') {
    run.hp = Math.min(run.maxHp, run.hp + Math.ceil(run.maxHp * 0.3));
  } else {
    const rng = new Rng(hashString(`${node.seed}:meditate:${run.path.length}:${run.ascension}`));
    tagId = rollRandomTag(rng, run.tags, run.unlocks, node.district >= 3 ? 'elite' : 'normal');
    if (tagId) grantTagToRun(run, tagId);
  }
  recordClearedNode(run, node);
  freshCoatHeal(run);
  return { tagId };
}

// ── Event rooms: Shrine & Forge ──────────────────────────────────────────

export interface ShrineOffer { nodeId: string; curse: CurseId | null; tagId: TagId | null; }

/** Deterministic Shrine bargain: one unheld curse paired with an offered rare/epic tag. */
export function makeShrineOffer(run: RunState, node: MapNode): ShrineOffer {
  const rng = new Rng(hashString(`${node.seed}:shrine:${run.ascension}:${run.path.length}:${run.curses.join(',')}`));
  const availableCurses = CURSES.filter((c) => !run.curses.includes(c.id));
  if (availableCurses.length === 0) return { nodeId: node.id, curse: null, tagId: null };
  const curse = rng.pick(availableCurses).id;
  // The bargain always offers a rare or epic tag when one is left in the pool.
  const rarePool = availableTagPool(run.tags, run.unlocks).filter((t) => t.rarity === 'rare' || t.rarity === 'epic');
  let tagId: TagId | null = null;
  if (rarePool.length > 0) {
    const idx = rng.weighted(rarePool.map((t, i) => ({ value: i, weight: t.rarity === 'epic' ? 35 : 65 })));
    tagId = rarePool[idx]!.id;
  } else {
    tagId = rollTagChoices(rng, run.tags, run.unlocks, 'elite', 1)[0] ?? null;
  }
  return { nodeId: node.id, curse, tagId };
}

/** Apply a curse's immediate run-state effect (ongoing effects are read from run.curses by the sim). */
export function applyCurseToRun(run: RunState, curse: CurseId): void {
  if (run.curses.includes(curse)) return;
  run.curses.push(curse);
  if (curse === 'frail') {
    run.maxHp = Math.max(1, Math.round(run.maxHp * 0.85));
    run.hp = Math.min(run.hp, run.maxHp);
  }
}

/** Accept or decline the Shrine bargain. Accepting applies the curse then grants the tag. */
export function resolveShrine(run: RunState, node: MapNode, accept: boolean): { accepted: boolean; curse: CurseId | null; tagId: TagId | null } {
  if (accept) {
    const offer = makeShrineOffer(run, node);
    if (offer.curse && offer.tagId && !run.curses.includes(offer.curse)) {
      applyCurseToRun(run, offer.curse);
      const granted = grantTagToRun(run, offer.tagId);
      recordClearedNode(run, node);
      freshCoatHeal(run);
      return { accepted: granted, curse: offer.curse, tagId: granted ? offer.tagId : null };
    }
  }
  recordClearedNode(run, node);
  freshCoatHeal(run);
  return { accepted: false, curse: null, tagId: null };
}

export interface ForgeOffer { id: TemperId; name: string; description: string; glyph: string; price: number; sold: boolean; }

/** Deterministic Forge stock: up to three unowned gauntlet tempers priced by district/ascension. */
export function makeForgeOffers(run: RunState, node: MapNode): ForgeOffer[] {
  const rng = new Rng(hashString(`${node.seed}:forge:${run.ascension}:${run.path.length}`));
  const scale = priceScale(run, node.district);
  // Cinder Hoard only enters the stock once the run holds Ember Ward (it raises the Ember cap).
  const hasEmberWard = tagCount(run.tags, 'ember_ward') > 0;
  const pool = TEMPERS.filter((t) => !run.tempers.includes(t.id) && (t.id !== 'cinder_hoard' || hasEmberWard));
  const picked = rng.shuffle(pool.slice()).slice(0, 3);
  return picked.map((t) => ({
    id: t.id, name: t.name, description: t.description, glyph: t.glyph,
    price: Math.round(t.basePrice * scale), sold: false,
  }));
}

export function canBuyTemper(run: RunState, offer: ForgeOffer): { ok: boolean; reason: string } {
  if (offer.sold || run.tempers.includes(offer.id)) return { ok: false, reason: 'Forged already' };
  if (run.chroma < offer.price) return { ok: false, reason: 'Not enough Chroma' };
  return { ok: true, reason: '' };
}

export function buyTemper(run: RunState, offer: ForgeOffer): { ok: boolean; reason?: string } {
  const check = canBuyTemper(run, offer);
  if (!check.ok) return { ok: false, reason: check.reason };
  run.chroma -= offer.price;
  run.tempers.push(offer.id);
  return { ok: true };
}

export function leaveForge(run: RunState, node: MapNode): void {
  recordClearedNode(run, node);
  freshCoatHeal(run);
}

// ── Run finalization / meta rewards ────────────────────────────────────────

export function calculateMarks(run: RunState): number {
  const winBonus = run.result === 'victory' && run.mode === 'story' ? 15 : 0;
  return Math.max(0, run.stats.roomsCleared * 2 + run.stats.elitesCleared * 4 + winBonus);
}

/** True when this run was ended by cashing out (Endless Next screen) rather than dying. */
export function isCashedOut(run: RunState): boolean {
  return run.mode === 'endless' && run.result === 'victory' && run.flags.cashedOut === true;
}

/**
 * Finalize a run exactly once, awarding Ink Marks and updating meta stats.
 * Story: victory unlocks Ascension + banks the win bonus. Endless: cash-out banks the full
 * `cashOutBonus`; death banks half of it; both add normal marks and update the Endless records.
 * Mutates run and meta; returns earned marks (0 if already finalized).
 */
export function finalizeRun(run: RunState, meta: MetaState, result: 'victory' | 'defeat'): number {
  if (run.marksAwarded !== undefined) return 0;
  run.result = result;
  if (run.mode === 'story') run.nextStep = RUN_COMPLETE_STEP;
  run.reward = null;
  run.shop = null;
  run.finishedAt = Date.now();
  const baseMarks = calculateMarks(run);

  if (run.mode === 'endless') {
    const depthCleared = run.path.length;
    const cashed = result === 'victory';
    let bonus: number;
    if (cashed) {
      run.flags.cashedOut = true;
      bonus = cashOutBonus(depthCleared, run.ascension);
    } else {
      // Death banks half the cash-out bonus for depths cleared (normal marks are added on top).
      bonus = Math.floor(cashOutBonus(depthCleared, run.ascension) / 2);
    }
    const marks = baseMarks + bonus;
    run.marksAwarded = marks;
    meta.inkMarks += marks;
    meta.runs += 1;
    if (run.endless) meta.bestEndlessDepth = Math.max(meta.bestEndlessDepth, run.endless.maxDepth);
    meta.bestEndlessCashOut = Math.max(meta.bestEndlessCashOut, marks);
    meta.bestCombo = Math.max(meta.bestCombo, run.stats.maxCombo);
    return marks;
  }

  const marks = baseMarks;
  run.marksAwarded = marks;
  meta.inkMarks += marks;
  meta.runs += 1;
  if (result === 'victory') {
    meta.wins += 1;
    if (meta.bestTimeMs === null || run.stats.timeMs < meta.bestTimeMs) {
      meta.bestTimeMs = run.stats.timeMs;
    }
  }
  meta.bestCombo = Math.max(meta.bestCombo, run.stats.maxCombo);
  return marks;
}

// ── Persistence ────────────────────────────────────────────────────────────

export function canSaveRun(run: RunState): boolean {
  if (run.result !== null || run.reward !== null || run.shop !== null) return false;
  if (run.mode === 'endless') return !!run.endless && run.endless.depth >= 1 && run.endless.choices.length > 0;
  return run.nextStep <= BOSS_STEP;
}

export function saveRun(run: RunState, store?: StorageLike): void {
  if (!canSaveRun(run)) return;
  const snapshot: RunState = { ...run, reward: null, shop: null };
  saveRunRaw(snapshot, store);
}

export function clearSavedRun(store?: StorageLike): void {
  clearRunRaw(store);
}

export function sanitizeRun(raw: unknown): RunState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  // v1 saves (old 7-room maps) are intentionally discarded; the loader returns null so the app clears them.
  if (r.version !== 2) return null;
  if (typeof r.seed !== 'string' || r.seed.length === 0) return null;
  if (!STYLES.some((s) => s.id === r.style)) return null;
  if (r.mode !== 'story' && r.mode !== 'endless') return null;
  if (r.result !== null && r.result !== undefined) return null;
  if (r.reward || r.shop) return null;
  if (typeof r.hp !== 'number' || typeof r.maxHp !== 'number' || !Number.isFinite(r.hp) || !Number.isFinite(r.maxHp)) return null;
  if (r.hp <= 0 || r.maxHp <= 0) return null;
  if (!r.stats || typeof r.stats !== 'object') return null;
  if (!Array.isArray(r.path)) return null;

  const mode = r.mode as RunMode;
  let map: RunMap;
  let nextStep = 0;
  let endless: EndlessState | undefined;
  if (mode === 'story') {
    const m = r.map as RunMap | undefined;
    if (!m || !Array.isArray(m.steps) || m.steps.length !== REGULAR_STEP_COUNT || !m.boss) return null;
    if (!m.steps.every((st) => Array.isArray(st) && st.length > 0)) return null;
    const ns = r.nextStep;
    if (typeof ns !== 'number' || !Number.isInteger(ns) || ns < 0 || ns > BOSS_STEP) return null;
    map = m;
    nextStep = ns;
  } else {
    // Endless Depths: validate depth + current choices, rebuild the placeholder map.
    const e = r.endless as Record<string, unknown> | undefined;
    if (!e || typeof e !== 'object') return null;
    const depth = e.depth;
    const maxDepth = e.maxDepth;
    const choicesRaw = e.choices;
    if (typeof depth !== 'number' || !Number.isInteger(depth) || depth < 1 || depth > 9999) return null;
    if (typeof maxDepth !== 'number' || !Number.isInteger(maxDepth) || maxDepth < 1) return null;
    if (!Array.isArray(choicesRaw) || choicesRaw.length < 1 || choicesRaw.length > 3) return null;
    const validTypes = new Set(Object.keys(NODE_META));
    const choices: MapNode[] = [];
    for (const c of choicesRaw) {
      if (!c || typeof c !== 'object') return null;
      const n = c as Record<string, unknown>;
      if (typeof n.id !== 'string' || !n.id) return null;
      if (typeof n.type !== 'string' || !validTypes.has(n.type)) return null;
      const nd = n.depth;
      if (typeof nd !== 'number' || !Number.isInteger(nd) || nd < 1) return null;
      const dist = n.district;
      if (dist !== 1 && dist !== 2 && dist !== 3 && dist !== 4) return null;
      if (typeof n.seed !== 'number' || !Number.isFinite(n.seed)) return null;
      choices.push({
        id: n.id, step: typeof n.step === 'number' ? n.step : nd - 1, type: n.type as NodeType, district: dist,
        label: typeof n.label === 'string' ? n.label : n.id, subtitle: typeof n.subtitle === 'string' ? n.subtitle : '',
        seed: n.seed, depth: nd,
      });
    }
    if (r.nextStep !== 0) return null;
    map = emptyRunMap(r.seed);
    nextStep = 0;
    endless = { depth, maxDepth: Math.max(maxDepth, depth), choices };
  }

  const tags = r.tags && typeof r.tags === 'object' ? (r.tags as Record<string, number>) : {};
  const asc = typeof r.ascension === 'number' && ASCENSIONS.some((a) => a.level === r.ascension) ? r.ascension : 0;
  const statsIn = r.stats as Record<string, unknown>;
  const num = (v: unknown, f = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : f);
  const style = r.style as StyleId;
  const curseIds = new Set<string>(CURSES.map((c) => c.id));
  const temperIds = new Set<string>(TEMPERS.map((t) => t.id));
  const curses = Array.isArray(r.curses)
    ? Array.from(new Set(r.curses.filter((c): c is CurseId => typeof c === 'string' && curseIds.has(c))))
    : [];
  const tempers = Array.isArray(r.tempers)
    ? Array.from(new Set(r.tempers.filter((t): t is TemperId => typeof t === 'string' && temperIds.has(t))))
    : [];
  const run: RunState = {
    version: 2,
    mode,
    seed: r.seed,
    style,
    ascension: asc,
    map,
    nextStep,
    path: r.path as PathEntry[],
    hp: Math.min(num(r.maxHp, styleMaxHp(style)), num(r.hp, styleMaxHp(style))),
    maxHp: num(r.maxHp, styleMaxHp(style)),
    ink: Math.max(0, Math.min(100, num(r.ink, 0))),
    chroma: Math.max(0, num(r.chroma, 0)),
    tags,
    unlocks: Array.isArray(r.unlocks) ? r.unlocks.filter((u): u is string => typeof u === 'string') : [],
    rerolls: Math.max(0, Math.floor(num(r.rerolls, 1))),
    reward: null,
    shop: null,
    curses,
    tempers,
    ...(endless ? { endless } : {}),
    cinderPact: !!r.cinderPact,
    flags: r.flags && typeof r.flags === 'object' ? (r.flags as { secondWindUsed?: boolean; cashedOut?: boolean }) : {},
    stats: {
      kills: num(statsIn.kills), roomsCleared: num(statsIn.roomsCleared), elitesCleared: num(statsIn.elitesCleared),
      maxCombo: num(statsIn.maxCombo), damageTaken: num(statsIn.damageTaken), damageDealt: num(statsIn.damageDealt),
      timeMs: num(statsIn.timeMs), chromaEarned: num(statsIn.chromaEarned),
    },
    result: null,
    startedAt: num(r.startedAt, Date.now()),
  };
  // Ensure the story snapshot is internally consistent with the map.
  if (run.mode === 'story' && run.nextStep < REGULAR_STEP_COUNT && map.steps[run.nextStep]!.length === 0) return null;
  return run;
}

export function loadSavedRun(store?: StorageLike): RunState | null {
  const raw = loadRunRaw(store);
  if (!raw) return null;
  try {
    return sanitizeRun(raw);
  } catch {
    return null;
  }
}

export function listUnlocks() {
  return UNLOCKS;
}
