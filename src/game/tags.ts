import type { Rarity, TagDef, TagId } from './data';
import { RARITY_WEIGHT, TAGS, TAG_BY_ID } from './data';
import { Rng } from './rng';

export type TagCounts = Record<TagId, number>;

export function isTagUnlocked(tag: TagDef, unlocks: readonly string[]): boolean {
  return tag.unlockId === null || unlocks.includes(tag.unlockId);
}

export function availableTagPool(owned: TagCounts, unlocks: readonly string[]): TagDef[] {
  return TAGS.filter((tag) => {
    if (!isTagUnlocked(tag, unlocks)) return false;
    const count = owned[tag.id] ?? 0;
    return count < tag.maxStacks;
  });
}

/** Roll `count` distinct tag choices, weighted by rarity and remaining stack space. */
export function rollTagChoices(
  rng: Rng,
  owned: TagCounts,
  unlocks: readonly string[],
  mode: 'normal' | 'elite',
  count = 3,
): TagId[] {
  const pool = availableTagPool(owned, unlocks);
  const weights = RARITY_WEIGHT[mode];
  const chosen: TagId[] = [];
  while (chosen.length < count && pool.length > 0) {
    const idx = rng.weighted(pool.map((tag) => ({ value: pool.indexOf(tag), weight: weights[tag.rarity] })));
    const [tag] = pool.splice(idx, 1);
    if (tag) chosen.push(tag.id);
  }
  return chosen;
}

export function rollRandomTag(
  rng: Rng,
  owned: TagCounts,
  unlocks: readonly string[],
  mode: 'normal' | 'elite' = 'normal',
): TagId | null {
  const choices = rollTagChoices(rng, owned, unlocks, mode, 1);
  return choices[0] ?? null;
}

export function tagDef(id: TagId): TagDef {
  const def = TAG_BY_ID[id];
  if (!def) throw new Error(`Unknown tag: ${id}`);
  return def;
}

export function rarityRank(r: Rarity): number {
  return r === 'epic' ? 2 : r === 'rare' ? 1 : 0;
}
