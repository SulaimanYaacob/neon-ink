import { describe, it, expect } from 'vitest';
import { CombatSim, type InputFrameLike } from '../../src/game/combat';
import { botInputForSnapshot, makeBotState } from '../../src/game/bot';
import { generateEncounter, type MapNode } from '../../src/game/map';
import { affixesForDepth } from '../../src/game/endless';
import {
  applyCombatOutcome, buyShopOffer, buyTemper, canBuyTemper, chooseRefuge, chooseReward, choicesForRun, finalizeRun,
  leaveForge, leaveShop, makeForgeOffers, makeShrineOffer, openShop, resolveShrine, startEndlessRun, type RunState,
} from '../../src/game/run';
import { UNLOCKS } from '../../src/game/data';
import { defaultMeta } from '../../src/core/storage';
import type { MetaState } from '../../src/core/types';

const PREFERRED = [
  'thick_skin', 'second_wind', 'fresh_coat', 'vampiric_ink', 'tough_hide', 'heavy_line', 'one_two', 'quick_dry', 'echo_jab',
  'aftershock', 'big_burst', 'stain', 'phantom_mark', 'splat_dash', 'skyline', 'slick_steps', 'ghost_step',
  'lingering_color', 'paint_blood', 'last_stroke', 'chromatic_echo', 'ricochet_ink', 'double_step', 'overflow',
  'grave_tithe', 'ember_ward', 'steady_drip',
];
const DEFENSIVE = ['second_wind', 'thick_skin', 'vampiric_ink', 'tough_hide', 'fresh_coat', 'steady_drip', 'grave_tithe'];

function pickTag(choices: string[], hpRatio: number): string {
  const order = hpRatio < 0.6 ? [...DEFENSIVE, ...PREFERRED] : PREFERRED;
  for (const id of order) if (choices.includes(id)) return id;
  return choices[0]!;
}

function playNode(run: RunState, node: MapNode) {
  const enc = generateEncounter(node, run.ascension);
  const sim = new CombatSim({
    loadout: {
      style: run.style, tags: { ...run.tags }, ascension: run.ascension,
      hp: run.hp, maxHp: run.maxHp, ink: run.ink, secondWindUsed: !!run.flags.secondWindUsed,
      curses: [...run.curses], tempers: [...run.tempers], cinderPact: !!run.cinderPact,
    },
    waves: enc.waves, district: node.district, nodeType: node.type,
    warden: enc.warden, ascendant: enc.ascendant,
    depth: run.mode === 'endless' ? node.depth : undefined,
    affixes: run.mode === 'endless' && node.depth ? affixesForDepth(node.depth) : undefined,
    seed: `${run.seed}:${node.id}:${run.path.length}:${run.ascension}`,
  });
  const st = makeBotState();
  let frames = 0;
  const maxFrames = Math.ceil(360_000 / 16.667);
  while (!sim.readyToFinish && frames < maxFrames) {
    const snap = sim.debugSnapshot();
    const input: InputFrameLike = botInputForSnapshot(snap, st);
    sim.stepFixed(input);
    frames++;
  }
  if (!sim.readyToFinish) {
    const snap = sim.debugSnapshot();
    console.log('TIMEOUT DIAG', JSON.stringify({
      wave: snap.waveIndex, waves: snap.waveCount, phase: snap.phase,
      player: { x: snap.player.x, y: snap.player.y, hp: snap.player.hp, state: snap.player.state, attack: snap.player.attack },
      enemies: snap.enemies.map((e) => ({ k: e.kind, hp: Math.round(e.hp), max: e.maxHp, st: e.state, x: e.x, y: e.y, dead: e.dead, entry: e.entryEntering, warn: e.entryWarnMs })),
    }));
  }
  return sim;
}

interface EndlessResult { depth: number; maxDepth: number; rooms: number; outcome: 'cashed' | 'dead' | 'timeout'; hp: number; log: string[] }

function runEndless(seed: string, style: 'street' | 'flow' | 'ink' = 'street', asc = 0, capDepth = 60): EndlessResult {
  const meta: MetaState = {
    ...defaultMeta(),
    unlocks: UNLOCKS.map((u) => u.id),
    wins: 2,
    cinderPact: true,
    bestEndlessDepth: 10,
  };
  const run = startEndlessRun(seed, style, asc, meta);
  const log: string[] = [];
  // Opening draft
  if (run.reward) {
    const pick = pickTag(run.reward.choices, 1);
    chooseReward(run, pick);
    log.push(`draft:${pick}`);
  }
  let outcome: EndlessResult['outcome'] = 'timeout';
  let guard = 0;
  while (run.result === null && guard++ < capDepth + 5) {
    if (run.endless!.depth > capDepth) break;
    const choices = choicesForRun(run);
    if (!choices.length) break;
    const hpRatio = run.hp / run.maxHp;
    const forced = choices.find((c) => c.type === 'warden' || c.type === 'boss');
    let pick: MapNode;
    if (forced) pick = forced;
    else {
      const by = (t: string) => choices.find((c) => c.type === t);
      const has = (t: string) => choices.some((c) => c.type === t);
      // Heal up at refuge/supply when hurt; otherwise prefer elite → skirmish, and visit forge/shrine when they are free value.
      if (hpRatio < 0.55 && has('refuge')) pick = by('refuge')!;
      else if (hpRatio < 0.55 && has('supply') && run.chroma >= 30) pick = by('supply')!;
      else if (has('forge') && run.chroma >= 35 && run.tempers.length < 4) pick = by('forge')!;
      else if (has('shrine') && run.curses.length < 2 && hpRatio > 0.6) pick = by('shrine')!;
      else if (has('elite') && hpRatio > 0.65) pick = by('elite')!;
      else if (has('skirmish')) pick = by('skirmish')!;
      else if (has('refuge')) pick = by('refuge')!;
      else if (has('supply')) pick = by('supply')!;
      else pick = choices[0]!;
    }
    const depth = run.endless!.depth;
    if (pick.type === 'skirmish' || pick.type === 'elite' || pick.type === 'boss' || pick.type === 'warden') {
      const sim = playNode(run, pick);
      const summary = sim.getOutcome();
      applyCombatOutcome(run, pick, summary);
      log.push(`d${depth}:${pick.type}:${summary.victory ? 'W' : 'L'}@${Math.round(summary.hp)}hp/${Math.round(summary.timeMs / 1000)}s`);
      if (!summary.victory) {
        outcome = 'dead';
        finalizeRun(run, meta, 'defeat');
        break;
      }
      if (run.reward) {
        const choice = run.reward.choices.length ? pickTag(run.reward.choices, run.hp / run.maxHp) : null;
        if (choice) {
          chooseReward(run, choice);
          log[log.length - 1] += `(+${choice})`;
        }
      }
    } else if (pick.type === 'supply') {
      openShop(run, pick);
      for (let k = 0; k < 4; k++) {
        const offers = (run.shop?.offers ?? []).filter((o) => !o.sold);
        const scored = offers.map((o) => {
          let score = 0;
          if (o.kind === 'heal') score = run.hp < run.maxHp * 0.7 ? 100 : 5;
          else if (o.kind === 'tag') score = 70;
          else score = o.name.includes('Reroll') ? 25 : run.hp < run.maxHp * 0.8 ? 45 : 15;
          return { o, score: o.price <= run.chroma ? score : -1 };
        }).sort((a, b) => b.score - a.score);
        if (!scored[0] || scored[0].score < 0) break;
        buyShopOffer(run, scored[0].o.id);
      }
      leaveShop(run, pick);
      log.push(`d${depth}:supply`);
    } else if (pick.type === 'refuge') {
      chooseRefuge(run, pick, run.hp < run.maxHp * 0.7 ? 'rest' : 'meditate');
      log.push(`d${depth}:refuge`);
    } else if (pick.type === 'shrine') {
      const offer = makeShrineOffer(run, pick);
      // Accept when healthy and the curse is tolerable for a gun-and-dodge bot (never Frail / Blood Price / Hunted).
      const accept = !!offer.tagId && offer.curse !== null && offer.curse !== 'frail' && offer.curse !== 'blood_price'
        && offer.curse !== 'hunted' && hpRatio > 0.65 && run.curses.length < 2;
      resolveShrine(run, pick, accept);
      log.push(`d${depth}:shrine:${accept ? `take(${offer.curse})` : 'leave'}`);
    } else if (pick.type === 'forge') {
      for (const offer of makeForgeOffers(run, pick)) {
        if (canBuyTemper(run, offer).ok && run.chroma - offer.price >= 20) buyTemper(run, offer);
      }
      leaveForge(run, pick);
      log.push(`d${depth}:forge:${run.tempers.join('+')}`);
    }
  }
  const maxDepth = run.endless!.maxDepth;
  return { depth: run.path.length, maxDepth, rooms: run.path.length, outcome, hp: Math.round(run.hp), log };
}

describe('Endless Depths bot soak', () => {
  it('a story-built bot descends to around Depth 15-20 before the depth scaling ends the run', () => {
    const cases: Array<{ seed: string; style?: 'street' | 'flow' | 'ink'; asc?: number }> = [
      { seed: 'ENDLESS-SOAK-1' },
      { seed: 'ENDLESS-SOAK-2', style: 'flow' },
      { seed: 'ENDLESS-SOAK-3', style: 'ink' },
      { seed: 'ENDLESS-SOAK-4' },
      { seed: 'ENDLESS-SOAK-5', style: 'flow' },
      { seed: 'ENDLESS-SOAK-6', style: 'ink' },
    ];
    const results: EndlessResult[] = [];
    for (const c of cases) {
      const res = runEndless(c.seed, c.style ?? 'street', c.asc ?? 0);
      results.push(res);
      console.log(`\n${c.seed} ${c.style ?? 'street'} a${c.asc ?? 0}: rooms=${res.rooms} maxDepth=${res.maxDepth} outcome=${res.outcome} hp=${res.hp}`);
      console.log(res.log.join(' | '));
    }
    // Budget target: every run reaches the Depth 10 Ascendant Curator and the bot settles in the ~15-20 band
    // (deterministic seeds: street 22, flow 23, ink 18, street 13, flow 10, ink 12 -> mean 16.3).
    for (const r of results) {
      expect(r.maxDepth, 'reached the Ascendant Curator (Depth 10)').toBeGreaterThanOrEqual(10);
      expect(r.maxDepth, 'did not trivially clear Depth 28').toBeLessThan(28);
      expect(r.outcome, 'run ended in combat, not a stalemate').toBe('dead');
    }
    const avg = results.reduce((a, r) => a + r.maxDepth, 0) / results.length;
    console.log(`mean max depth: ${avg.toFixed(1)}`);
    expect(avg).toBeGreaterThanOrEqual(15);
    expect(avg).toBeLessThanOrEqual(20);
  }, 600_000);
});
