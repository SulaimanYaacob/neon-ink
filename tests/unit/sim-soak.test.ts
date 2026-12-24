import { describe, it, expect } from 'vitest';
import { CombatSim, COMBAT_MOVES, type InputFrameLike } from '../../src/game/combat';
import { botInputForSnapshot, makeBotState } from '../../src/game/bot';
import { generateEncounter, type MapNode } from '../../src/game/map';
import {
  startRun, choicesForRun, applyCombatOutcome, chooseReward, rerollReward,
  openShop, buyShopOffer, leaveShop, chooseRefuge, finalizeRun, type RunState,
  makeShrineOffer, resolveShrine, makeForgeOffers, canBuyTemper, buyTemper, leaveForge,
} from '../../src/game/run';
import { UNLOCKS } from '../../src/game/data';
import { defaultMeta } from '../../src/core/storage';

const PREFERRED = [
  'thick_skin', 'second_wind', 'fresh_coat', 'vampiric_ink', 'heavy_line', 'one_two', 'quick_dry', 'echo_jab',
  'aftershock', 'big_burst', 'stain', 'phantom_mark', 'splat_dash', 'skyline', 'slick_steps', 'ghost_step',
  'lingering_color', 'paint_blood', 'last_stroke', 'tough_hide', 'chromatic_echo', 'ricochet_ink', 'double_step', 'overflow',
  'grave_tithe', 'ember_ward', 'steady_drip',
];

function pickTag(choices: string[], hpRatio: number): string {
  const defensive = ['thick_skin', 'second_wind', 'fresh_coat', 'vampiric_ink', 'tough_hide', 'steady_drip'];
  const order = hpRatio < 0.55 ? [...defensive, ...PREFERRED] : PREFERRED;
  for (const id of order) if (choices.includes(id)) return id;
  return choices[0]!;
}

function playNode(run: RunState, node: MapNode): { sim: CombatSim; frames: number; specials: Record<string, number> } {
  const enc = generateEncounter(node, run.ascension);
  const sim = new CombatSim({
    loadout: {
      style: run.style, tags: { ...run.tags }, ascension: run.ascension,
      hp: run.hp, maxHp: run.maxHp, ink: run.ink, secondWindUsed: !!run.flags.secondWindUsed,
      curses: [...run.curses], tempers: [...run.tempers],
    },
    waves: enc.waves, district: node.district, nodeType: node.type,
    warden: enc.warden,
    seed: `${run.seed}:${node.id}:${run.path.length}:${run.ascension}`,
  });
  const st = makeBotState();
  const specials: Record<string, number> = {};
  let frames = 0;
  const maxFrames = Math.ceil(150_000 / 16.667);
  let victoryAt = -1;
  while (!sim.readyToFinish && frames < maxFrames) {
    const snap = sim.debugSnapshot();
    if (snap.phase === 'victory' && victoryAt < 0) victoryAt = snap.timeMs;
    for (const e of snap.enemies) {
      if (e.attack && e.attackClass && e.attackClass !== 'normal' && e.attackT < 20) specials[e.attack] = (specials[e.attack] ?? 0) + 1;
      if (e.warden) specials[`warden:${e.warden}`] = (specials[`warden:${e.warden}`] ?? 0) + 1;
    }
    const input: InputFrameLike = botInputForSnapshot(snap, st);
    sim.stepFixed(input);
    frames++;
  }
  (sim as any).__victoryAt = victoryAt;
  return { sim, frames, specials };
}

interface RoomLog { node: string; victory: boolean; hp: number; timeS: number; victoryAtS: number }

function runSeed(seed: string, style: 'street' | 'flow' | 'ink' = 'street', asc = 0) {
  // Baseline story soak: the depth-gated Endless unlocks are excluded, so the tag pool matches the
  // pre-Endless catalog (the Endless soak below exercises them).
  const meta = {
    ...defaultMeta(),
    unlocks: UNLOCKS.filter((u) => !(u.minDepth && u.minDepth > 0)).map((u) => u.id),
    wins: 1,
    bestEndlessDepth: 10,
  };
  const run = startRun(seed, style, asc, meta);
  const specials: Record<string, number> = {};
  const rooms: RoomLog[] = [];
  let guard = 0;
  while (run.result === null && guard++ < 30) {
    const choices = choicesForRun(run);
    if (!choices.length) break;
    const hpRatio = run.hp / run.maxHp;
    const tagCount = Object.values(run.tags).reduce((a, b) => a + (b ?? 0), 0);
    const boss = choices.find((c) => c.type === 'boss');
    const elite = choices.find((c) => c.type === 'elite');
    const skirmish = choices.find((c) => c.type === 'skirmish');
    const support = choices.find((c) => c.type === 'refuge') ?? choices.find((c) => c.type === 'supply');
    let pick: MapNode;
    if (boss) pick = boss;
    else if (support && hpRatio < 0.62 && (support.type === 'refuge' || run.chroma >= 30)) pick = support;
    else if (elite && hpRatio > 0.72 && tagCount >= 2) pick = elite;
    else if (skirmish) pick = skirmish;
    else if (elite) pick = elite;
    else pick = support ?? choices[0]!;

    if (pick.type === 'skirmish' || pick.type === 'elite' || pick.type === 'boss' || pick.type === 'warden') {
      const { sim, specials: seen } = playNode(run, pick);
      for (const [k, v] of Object.entries(seen)) specials[k] = (specials[k] ?? 0) + v;
      const summary = sim.getOutcome();
      rooms.push({
        node: pick.id, victory: summary.victory, hp: Math.round(summary.hp),
        timeS: +(summary.timeMs / 1000).toFixed(1),
        victoryAtS: +(((sim as any).__victoryAt as number) / 1000).toFixed(1),
      });
      applyCombatOutcome(run, pick, summary);
      if (!summary.victory) {
        run.result = 'defeat';
        finalizeRun(run, meta, 'defeat');
        break;
      }
      if (pick.type === 'boss') {
        run.result = 'victory';
        finalizeRun(run, meta, 'victory');
        break;
      }
      if (run.reward) {
        if (run.rerolls > 0 && run.reward.choices.length > 1) rerollReward(run);
        const choice = pickTag(run.reward!.choices, run.hp / run.maxHp);
        if (!chooseReward(run, choice as any)) break;
      }
    } else if (pick.type === 'supply') {
      openShop(run, pick);
      for (let k = 0; k < 4; k++) {
        const offers = (run.shop?.offers ?? []).filter((o) => !o.sold);
        const sorted = [...offers].sort((a, b) => {
          const sc = (kind: string) => (kind === 'heal' ? (run.hp < run.maxHp * 0.65 ? 100 : 10) : kind === 'tag' ? 60 : 30);
          return sc(b.kind) - sc(a.kind);
        });
        const target = sorted.find((o) => o.price <= run.chroma && (o.kind !== 'heal' || run.hp < run.maxHp));
        if (!target) break;
        buyShopOffer(run, target.id);
      }
      leaveShop(run, pick);
    } else if (pick.type === 'refuge') {
      chooseRefuge(run, pick, run.hp < run.maxHp * 0.65 ? 'rest' : 'meditate');
    } else if (pick.type === 'shrine') {
      const offer = makeShrineOffer(run, pick);
      // The bot only accepts bargains whose curse it can stomach.
      const accept = !!offer.tagId && offer.curse !== 'frail' && offer.curse !== 'blood_price';
      resolveShrine(run, pick, accept);
    } else if (pick.type === 'forge') {
      for (const offer of makeForgeOffers(run, pick)) {
        if (canBuyTemper(run, offer).ok && run.chroma - offer.price >= 15) buyTemper(run, offer);
      }
      leaveForge(run, pick);
    }
  }
  return { run, rooms, specials };
}

describe('Sim-level bot soak with the new rework mechanics', () => {
  it('bot clears full runs across seeds, styles and ascension, and every signature special shows up', () => {
    const cases: Array<{ seed: string; style?: 'street' | 'flow' | 'ink'; asc?: number; mustWin: boolean }> = [
      { seed: 'QA-WIN-1', mustWin: true },
      { seed: 'SOAK-A', mustWin: true },
      { seed: 'SOAK-B', mustWin: true },
      { seed: 'SOAK-C', mustWin: true },
      { seed: 'SOAK-D', mustWin: true },
      { seed: 'SOAK-E', style: 'flow', mustWin: true },
      { seed: 'SOAK-F', style: 'ink', mustWin: true },
      { seed: 'SOAK-G', asc: 1, mustWin: true },
      { seed: 'SOAK-H', asc: 2, mustWin: true },
      { seed: 'SOAK-I', style: 'flow', asc: 3, mustWin: false },
    ];
    const lines: string[] = [];
    const specialsSeen: Record<string, number> = {};
    let requiredWins = 0;
    let totalCombatMs = 0;
    let totalRooms = 0;
    for (const c of cases) {
      const res = runSeed(c.seed, c.style ?? 'street', c.asc ?? 0);
      for (const [k, v] of Object.entries(res.specials)) specialsSeen[k] = (specialsSeen[k] ?? 0) + v;
      const won = res.run.result === 'victory';
      if (won && c.mustWin) requiredWins++;
      totalCombatMs += res.rooms.reduce((a, r) => a + r.timeS * 1000, 0);
      totalRooms += res.rooms.length;
      lines.push(`${c.seed} ${c.style ?? 'street'} a${c.asc ?? 0}: ${won ? 'victory' : 'defeat'} rooms=${res.run.path.length} hp=${Math.round(res.run.hp)}/${res.run.maxHp} | ${res.rooms.map((r) => `${r.node}:${r.victory ? 'W' : 'L'} ${r.hp}hp ${r.timeS}s(vic@${r.victoryAtS}s)`).join(' | ')}`);
    }
    lines.push(`mean combat time: ${(totalCombatMs / Math.max(1, totalRooms) / 1000).toFixed(1)}s across ${totalRooms} rooms`);
    lines.push(`special casts: ${JSON.stringify(specialsSeen)}`);
    console.log(lines.join('\n'));
    expect(requiredWins).toBe(cases.filter((c) => c.mustWin).length);
    for (const move of ['can_crusher', 'slide_sweep', 'sticky_geyser', 'fault_line', 'neon_cross', 'verdict', 'color_rain', 'gallery_sweep']) {
      expect(specialsSeen[move] ?? 0, `${move} never cast`).toBeGreaterThan(0);
    }
    expect(Object.keys(COMBAT_MOVES).length).toBeGreaterThan(10);
  }, 120_000);
});
