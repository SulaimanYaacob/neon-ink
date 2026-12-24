// Pixel build visual QA pass: title, move list (new compact layout), debug item/tag icon sheets, map,
// combat movement + Defend commands, pause, manual pickup prompts/states, exit gate flow (locked ->
// cleared/open gate -> run through -> reward), and real-gameplay mechanics (guard stagger/break,
// perfect parry + crit sweep) plus a poise-broken rig lineup sheet.
// Usage: node tools/pixel-qa.mjs [outDir]   (requires a running Vite dev server on :5173)
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2] ?? 'test-results/pixel-qa';
const URL = process.env.GAME_URL ?? 'http://127.0.0.1:5173/?test=1';
fs.mkdirSync(out, { recursive: true });

const errors = [];
const failures = [];
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
let page;
let exitCode = 0;

try {
  page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

  const wait = (ms) => page.waitForTimeout(ms);
  const shot = async (name) => {
    await page.screenshot({ path: path.join(out, `${name}.png`), timeout: 20000 });
    console.log('saved', name);
  };
  const state = () => page.evaluate(() => window.__NEONINK__.getState());
  const N = (fn, ...args) => page.evaluate(([f, a]) => window.__NEONINK__[f](...a), [fn, args]);
  const hintsText = () => page.evaluate(() => document.getElementById('hud-hints')?.innerText ?? '');
  const check = (cond, msg) => { if (!cond) { failures.push(msg); console.log('CHECK FAIL', msg); } return !!cond; };
  const step = async (label, fn) => {
    try { return await fn(); }
    catch (e) { failures.push(`${label}: ${e?.message ?? e}`); console.log('STEP FAIL', label, e?.message ?? e); return undefined; }
  };

  async function gotoTests() {
    await page.goto(URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__NEONINK__?.getState().ready === true, null, { timeout: 30000 });
    await page.evaluate(() => document.fonts?.ready ?? true);
    await wait(240);
  }

  async function startFreshCombat(seed = 'PIXEL-QA-1') {
    await gotoTests();
    await N('startRun', { seed, style: 'street', skipIntro: true });
    await page.waitForFunction(() => window.__NEONINK__.getState().screen === 'map', null, { timeout: 10000 });
    await page.locator('.map-node.is-available').first().click();
    await page.waitForFunction(() => {
      const g = window.__NEONINK__.getState();
      return g.screen === 'combat' && !!g.sim && g.sim.phase === 'fighting';
    }, null, { timeout: 10000 });
  }

  // ── 1. Title, Move List overlay, debug icon sheets ───────────────────────
  await gotoTests();
  await wait(320);
  await shot('01-title');

  await step('movelist', async () => {
    await page.locator('[data-act="open-movelist"]').click();
    await wait(240);
    const ml = await page.evaluate(() => {
      const panel = document.querySelector('.howto-panel');
      const pr = panel.getBoundingClientRect();
      const rows = [...document.querySelectorAll('.howto-panel .move-row')];
      const rowInfo = rows.map((r) => {
        const b = r.getBoundingClientRect();
        const small = r.querySelector('small');
        const keys = r.querySelector('.move-keys');
        const sb = small?.getBoundingClientRect();
        return {
          name: r.querySelector('b')?.textContent ?? '',
          h: Math.round(b.height),
          clippedX: r.scrollWidth > r.clientWidth + 1 || (keys ? keys.scrollWidth > keys.clientWidth + 1 : false),
          clippedText: !!small && (small.scrollHeight > small.clientHeight + 1 || (!!sb && sb.right > b.right + 1)),
        };
      });
      let overlaps = 0;
      for (let i = 1; i < rows.length; i++) {
        if (rows[i].getBoundingClientRect().top < rows[i - 1].getBoundingClientRect().bottom - 1) overlaps++;
      }
      const items = [...document.querySelectorAll('.howto-panel .howto-item')];
      const itemRects = items.map((el) => el.getBoundingClientRect());
      return {
        panel: { w: Math.round(pr.width), h: Math.round(pr.height), scrollH: panel.scrollHeight, clientH: panel.clientHeight, scrollW: panel.scrollWidth, clientW: panel.clientWidth },
        rowCount: rows.length, rows: rowInfo, overlaps,
        itemCount: items.length,
        itemClip: items.filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1).length,
        itemCols: new Set(itemRects.map((r) => Math.round(r.left))).size,
        itemBlocksInMoveColumn: document.querySelectorAll('.howto-panel .howto-grid .move-item, .howto-panel .move-items').length,
        cols: getComputedStyle(document.querySelector('.howto-grid')).gridTemplateColumns,
        lastRowBottom: Math.round(rows.length ? rows[rows.length - 1].getBoundingClientRect().bottom : 0),
        noteBottom: Math.round(document.querySelector('.howto-note')?.getBoundingClientRect().bottom ?? 0),
      };
    });
    console.log('movelist', JSON.stringify(ml));
    check(ml.rowCount === 10, `movelist rows expected 10, got ${ml.rowCount}`);
    check(ml.itemCount === 4, `movelist item cards expected 4, got ${ml.itemCount}`);
    check(ml.itemCols === 2, `movelist items should sit in a 2-column side block, got ${ml.itemCols} columns`);
    check(ml.itemBlocksInMoveColumn === 0, 'movelist still renders item cards in the move column');
    check(ml.overlaps === 0, `movelist rows overlap (${ml.overlaps})`);
    const clipped = ml.rows.filter((r) => r.clippedX || r.clippedText);
    check(clipped.length === 0, `movelist rows clipped: ${JSON.stringify(clipped)}`);
    await shot('02-movelist');
    if (ml.panel.scrollH > ml.panel.clientH + 2) {
      await page.evaluate(() => { const p = document.querySelector('.howto-panel'); p.scrollTop = p.scrollHeight; });
      await wait(140);
      await shot('02b-movelist-bottom');
      await page.evaluate(() => { const p = document.querySelector('.howto-panel'); p.scrollTop = 0; });
      await wait(80);
    }
    await page.locator('[data-act="close-howto"]').click();
    await wait(180);
  });

  await step('icon sheets', async () => {
    await N('showItemSheet');
    await wait(280);
    const itemSheet = await page.evaluate(() => {
      const sheet = document.querySelector('.pixel-sheet');
      return {
        rows: document.querySelectorAll('.pixel-sheet-row').length,
        names: [...document.querySelectorAll('.px-info b')].map((el) => el.textContent),
        clientH: sheet?.clientHeight, scrollH: sheet?.scrollHeight,
      };
    });
    console.log('item sheet', JSON.stringify(itemSheet));
    check(itemSheet.rows === 4, `item sheet rows expected 4, got ${itemSheet.rows}`);
    await shot('03-item-sheet');

    await N('showTagSheet');
    await wait(320);
    const tagSheet = await page.evaluate(() => {
      const sheet = document.querySelector('.tag-sheet');
      const cards = [...document.querySelectorAll('.tag-sheet-card')];
      return {
        cards: cards.length,
        names: cards.map((c) => c.querySelector('b')?.textContent ?? ''),
        clientH: sheet?.clientHeight, scrollH: sheet?.scrollHeight, top: sheet?.scrollTop,
      };
    });
    console.log('tag sheet', JSON.stringify({ cards: tagSheet.cards, clientH: tagSheet.clientH, scrollH: tagSheet.scrollH, first: tagSheet.names.slice(0, 4) }));
    check(tagSheet.cards === 25, `tag sheet cards expected 25, got ${tagSheet.cards}`);
    check(!!tagSheet.scrollH && tagSheet.scrollH > (tagSheet.clientH ?? 0), 'tag sheet is not scrollable at 720p');
    await shot('03b-tag-sheet');
    await page.evaluate(() => { const s = document.querySelector('.tag-sheet'); if (s) s.scrollTop = Math.round(s.scrollHeight * 0.45); });
    await wait(160);
    await shot('03c-tag-sheet-mid');
    await page.evaluate(() => { const s = document.querySelector('.tag-sheet'); if (s) s.scrollTop = s.scrollHeight; });
    await wait(160);
    await shot('03d-tag-sheet-bottom');
  });

  // ── 2. Run start, map, combat basics ─────────────────────────────────────
  await gotoTests();
  await N('startRun', { seed: 'PIXEL-QA-1', style: 'street', skipIntro: true });
  await page.waitForFunction(() => window.__NEONINK__.getState().screen === 'map', null, { timeout: 10000 });
  await wait(320);
  const mapInfo = await page.evaluate(() => ({
    screen: window.__NEONINK__.getState().screen,
    available: [...document.querySelectorAll('.map-node.is-available')].map((el) => el.getAttribute('data-node')),
  }));
  console.log('map', JSON.stringify(mapInfo));
  await shot('04-map');
  await page.locator('.map-node.is-available').first().click();
  await page.waitForFunction(() => {
    const g = window.__NEONINK__.getState();
    return g.screen === 'combat' && !!g.sim && g.sim.phase === 'fighting';
  }, null, { timeout: 10000 });
  // Hold enemies off so movement/defend states can be captured cleanly (they still walk in, but do not swing).
  await N('calmEnemies', 120000);
  await wait(760);
  await N('calmEnemies', 120000);
  await wait(80);
  const idleInfo = await page.evaluate(() => {
    const g = window.__NEONINK__.getState();
    const bar = document.getElementById('hud-stagger-bar');
    return {
      node: g.activeNode, phase: g.sim?.phase,
      player: { x: g.sim?.player.x, y: g.sim?.player.y, state: g.sim?.player.state, hp: g.sim?.player.hp, ink: g.sim?.player.ink },
      enemies: g.sim?.enemies?.map((e) => ({ kind: e.kind, x: e.x, state: e.state })),
      hints: document.getElementById('hud-hints')?.innerText ?? '',
      staggerHidden: bar?.classList.contains('is-idle'),
    };
  });
  console.log('combat', JSON.stringify(idleInfo));
  const idleHints = idleInfo.hints.replace(/\s+/g, ' ').toUpperCase();
  check(idleInfo.phase === 'fighting' && idleInfo.node?.type === 'skirmish', `unexpected first room: ${idleInfo.node?.type}/${idleInfo.phase}`);
  check(idleHints.includes('ATTACK') && idleHints.includes('JUMP X2') && idleHints.includes('DEFEND'), `combat hints incomplete: ${idleHints}`);
  await shot('05-combat-idle');

  await step('run', async () => {
    await page.keyboard.down('ArrowRight');
    await wait(560);
    const p = (await state()).sim?.player;
    await shot('06-combat-run');
    await page.keyboard.up('ArrowRight');
    await wait(90);
    console.log('run', JSON.stringify({ state: p?.state, x: p?.x, facing: p?.facing }));
    check(p?.state === 'run', `expected run state, got ${p?.state}`);
  });

  await step('double jump', async () => {
    await page.keyboard.press('k');
    await wait(140);
    await page.keyboard.press('k');
    await page.waitForFunction(() => {
      const p = window.__NEONINK__.getState().sim?.player;
      return !!p && p.doubleJumped === true && p.z > 30;
    }, null, { timeout: 1500 }).catch(() => {});
    const p = (await state()).sim?.player;
    await shot('07-combat-doublejump');
    console.log('double jump', JSON.stringify({ state: p?.state, z: p?.z, doubleJumped: p?.doubleJumped, airJumpsLeft: p?.airJumpsLeft }));
    check(p?.doubleJumped === true || p?.airJumpsLeft === 0, 'double jump did not register');
    await page.waitForFunction(() => {
      const p = window.__NEONINK__.getState().sim?.player;
      return !p || (p.z <= 0 && p.state !== 'jump' && p.state !== 'landing');
    }, null, { timeout: 4000 }).catch(() => {});
    await wait(90);
  });

  await step('guard + burst', async () => {
    await page.keyboard.down('l');
    await wait(300); // > 180ms parry window: plain held guard, stagger bar visible
    const p = (await state()).sim?.player;
    const dom = await page.evaluate(() => {
      const bar = document.getElementById('hud-stagger-bar');
      return { hints: document.getElementById('hud-hints')?.innerText ?? '', staggerClass: bar?.className ?? '', staggerText: bar?.innerText ?? '' };
    });
    await shot('08-combat-guard');
    console.log('guard', JSON.stringify({ state: p?.state, guardFreshMs: p?.guardFreshMs, dom }));
    check(p?.state === 'guard', `expected guard state, got ${p?.state}`);
    check(p?.guardFreshMs === 0, `parry window still fresh after 300ms (${p?.guardFreshMs})`);
    check(!/\bis-idle\b/.test(dom.staggerClass), 'stagger bar hidden while guarding');
    check(/STAGGER \d+ \/ 100/.test(dom.staggerText), `stagger label unexpected: ${dom.staggerText}`);

    await page.keyboard.press('j'); // held Defend + Attack, neutral = Ink Burst
    await wait(240);
    const b = (await state()).sim?.player;
    const hints = await hintsText();
    await shot('09-combat-burst');
    console.log('burst', JSON.stringify({ state: b?.state, attack: b?.attack, ink: b?.ink, hints }));
    check(b?.state === 'attack' && b?.attack === 'burst', `expected burst, got ${b?.state}/${b?.attack}`);
    await page.keyboard.up('l');
    await page.waitForFunction(() => {
      const p = window.__NEONINK__.getState().sim?.player;
      return !p || p.state === 'idle' || p.state === 'move';
    }, null, { timeout: 3000 }).catch(() => {});
    await wait(140);
  });

  await step('roll', async () => {
    await page.keyboard.down('l');
    await page.keyboard.down('ArrowLeft');
    await wait(60);
    await page.keyboard.press('k');
    await page.waitForFunction(() => window.__NEONINK__.getState().sim?.player.state === 'roll', null, { timeout: 1000 }).catch(() => {});
    const p = (await state()).sim?.player;
    await shot('10-combat-roll');
    await page.keyboard.up('l');
    await page.keyboard.up('ArrowLeft');
    console.log('roll', JSON.stringify({ state: p?.state, x: p?.x, facing: p?.facing }));
    check(p?.state === 'roll', `expected roll state, got ${p?.state}`);
    await page.waitForFunction(() => {
      const p = window.__NEONINK__.getState().sim?.player;
      return !p || p.state === 'idle' || p.state === 'move';
    }, null, { timeout: 3000 }).catch(() => {});
    await wait(140);
  });

  await step('pause', async () => {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__NEONINK__.getState().paused === true, null, { timeout: 2000 });
    await wait(180);
    const info = await page.evaluate(() => {
      const panel = document.querySelector('.pause-panel');
      const pr = panel?.getBoundingClientRect();
      const rows = [...document.querySelectorAll('.pause-moves .move-row')];
      return {
        rows: rows.length,
        compact: !!document.querySelector('.pause-moves .move-list--compact'),
        panelH: panel?.clientHeight, panelScrollH: panel?.scrollHeight,
        panelScrollW: panel?.scrollWidth, panelClientW: panel?.clientWidth,
        clippedRows: rows.filter((r) => r.scrollWidth > r.clientWidth + 1 || r.getBoundingClientRect().right > (pr?.right ?? 0) + 1).length,
        notes: document.querySelector('.pause-moves-title')?.textContent ?? '',
      };
    });
    console.log('pause', JSON.stringify(info));
    check(info.rows === 10, `pause rows expected 10, got ${info.rows}`);
    check(info.compact, 'pause move list missing .move-list--compact');
    check(info.clippedRows === 0, `pause rows clipped: ${info.clippedRows}`);
    await shot('10b-pause');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__NEONINK__.getState().paused === false, null, { timeout: 2000 });
    await wait(200);
    check(!!(await state()).sim, 'sim missing after resume');
  });

  // ── 3. Manual pickups: prompt -> pickup state, bomb slot/throw, blocked prompt ──
  await step('manual pickup', async () => {
    const p0 = (await state()).sim?.player;
    if (!p0) throw new Error('no combat player');
    await N('spawnPickup', 'ink_soda', p0.x + 18, p0.y);
    await wait(260);
    const info = await page.evaluate(() => {
      const sim = window.__NEONINK__.getState().sim;
      return { prompt: sim?.pickupPrompt, pickups: sim?.pickups, hints: document.getElementById('hud-hints')?.innerText ?? '', ink: sim?.player.ink };
    });
    console.log('pickup prompt', JSON.stringify(info));
    check(info.prompt?.kind === 'ink_soda' && info.prompt?.usable === true, `ink soda prompt not usable: ${JSON.stringify(info.prompt)}`);
    check(/PICK UP - INK SODA/i.test(info.hints), `PICK UP hint missing: ${info.hints}`);
    await shot('11-pickup-prompt');

    await page.keyboard.press('j');
    await page.waitForFunction(() => window.__NEONINK__.getState().sim?.player.state === 'pickup', null, { timeout: 1000 }).catch(() => {});
    const during = (await state()).sim?.player;
    const duringHints = await hintsText();
    await shot('11b-pickup-state');
    console.log('pickup state', JSON.stringify({ state: during?.state, ink: during?.ink, hints: duringHints }));
    check(during?.state === 'pickup', `expected pickup state, got ${during?.state}`);
    await page.waitForFunction(() => {
      const p = window.__NEONINK__.getState().sim?.player;
      return !p || p.state !== 'pickup';
    }, null, { timeout: 1500 }).catch(() => {});
    await wait(160);
    const after = (await state()).sim?.player;
    console.log('after pickup', JSON.stringify({ state: after?.state, ink: after?.ink }));
    check((after?.ink ?? 0) > (p0.ink ?? 0), 'ink did not increase after drinking soda');
  });

  await step('bomb slot + throw', async () => {
    const p0 = (await state()).sim?.player;
    await N('spawnPickup', 'chroma_bomb', p0.x + 18, p0.y);
    await wait(260);
    const before = await page.evaluate(() => {
      const sim = window.__NEONINK__.getState().sim;
      return { prompt: sim?.pickupPrompt, hints: document.getElementById('hud-hints')?.innerText ?? '' };
    });
    console.log('bomb prompt', JSON.stringify(before));
    check(before.prompt?.kind === 'chroma_bomb' && before.prompt?.usable === true, `chroma bomb prompt not usable: ${JSON.stringify(before.prompt)}`);
    await page.keyboard.press('j');
    await page.waitForFunction(() => window.__NEONINK__.getState().sim?.player.state === 'pickup', null, { timeout: 1000 }).catch(() => {});
    await page.waitForFunction(() => {
      const p = window.__NEONINK__.getState().sim?.player;
      return !p || p.state !== 'pickup';
    }, null, { timeout: 1500 }).catch(() => {});
    await wait(220);
    const held = await page.evaluate(() => {
      const g = window.__NEONINK__.getState();
      return {
        heldItem: g.sim?.player.heldItem,
        itemText: document.getElementById('hud-item-text')?.textContent,
        itemOn: document.getElementById('hud-item')?.classList.contains('is-on'),
        hints: document.getElementById('hud-hints')?.innerText ?? '', state: g.sim?.player.state,
      };
    });
    console.log('bomb held', JSON.stringify(held));
    check(held.heldItem === 'chroma_bomb' && held.itemText === 'CHROMA BOMB' && held.itemOn, `bomb not in HUD slot: ${JSON.stringify(held)}`);
    await shot('12-bomb-held');

    await page.keyboard.press('j');
    await page.waitForFunction(() => window.__NEONINK__.getState().sim?.player.attack === 'item_throw', null, { timeout: 1000 }).catch(() => {});
    await wait(175); // past item_throw startup (110ms) so the bomb is airborne and the throw pose reads
    const th = (await state()).sim?.player;
    await shot('12b-bomb-throw');
    console.log('bomb throw', JSON.stringify({ state: th?.state, attack: th?.attack, attackT: th?.attackT, heldItem: th?.heldItem }));
    check(th?.attack === 'item_throw' || th?.heldItem === null, 'bomb throw did not start');
    await page.waitForFunction(() => {
      const p = window.__NEONINK__.getState().sim?.player;
      return !p || p.state === 'idle' || p.state === 'move';
    }, null, { timeout: 3000 }).catch(() => {});
    await wait(420);
  });

  await step('blocked pickup', async () => {
    const s = (await state()).sim;
    const p = s.player;
    // Pick a refusal that is true right now; fresh runs are usually still at full HP (HP FULL).
    let kind = 'paint_carton';
    if (!(p.hp >= p.maxHp - 0.5)) {
      if (p.shield > 0) {
        kind = 'guard_badge';
      } else {
        // Top off MP with sodas so the next one is refused with MP FULL.
        for (let n = 0; n < 5; n++) {
          const cur = (await state()).sim?.player;
          if (!cur || cur.ink >= 99.5) break;
          await N('spawnPickup', 'ink_soda', cur.x + 18, cur.y);
          await wait(260);
          await page.keyboard.press('j');
          await page.waitForFunction(() => window.__NEONINK__.getState().sim?.player.state === 'pickup', null, { timeout: 1000 }).catch(() => {});
          await wait(280);
        }
        kind = 'ink_soda';
      }
    }
    const pNow = (await state()).sim?.player ?? p;
    await N('spawnPickup', kind, pNow.x + 18, pNow.y);
    await wait(260);
    const info = await page.evaluate(() => {
      const sim = window.__NEONINK__.getState().sim;
      return {
        prompt: sim?.pickupPrompt,
        hints: document.getElementById('hud-hints')?.innerText ?? '',
        blockedHint: !!document.querySelector('#hud-hints .hint--blocked'),
        hp: sim?.player.hp, maxHp: sim?.player.maxHp, shield: sim?.player.shield, pickups: sim?.pickups?.length,
      };
    });
    console.log('blocked pickup', JSON.stringify(info));
    check(!!info.prompt && info.prompt.usable === false, `blocked prompt missing: ${JSON.stringify(info.prompt)}`);
    check(info.blockedHint && !!info.prompt?.reason && info.hints.toUpperCase().includes(info.prompt.reason), `blocked hint missing/styled wrong: ${info.hints}`);
    await shot('12c-pickup-blocked');
    // Attack near a blocked item must NOT consume it (falls through to a normal jab instead).
    const before = info.pickups ?? 0;
    await page.keyboard.press('j');
    await wait(280);
    const after = await state();
    console.log('blocked attack', JSON.stringify({ state: after.sim?.player.state, attack: after.sim?.player.attack, pickupsBefore: before, pickupsAfter: after.sim?.pickups?.length }));
    check((after.sim?.pickups?.length ?? 0) >= before, 'blocked pickup was consumed');
    await page.waitForFunction(() => {
      const p = window.__NEONINK__.getState().sim?.player;
      return !p || p.state === 'idle' || p.state === 'move';
    }, null, { timeout: 2500 }).catch(() => {});
    await wait(140);
  });

  // ── 4. LOCKED exit gate -> clear room -> open gate -> run right -> reward ──
  await step('exit gate + reward', async () => {
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => {
      const g = window.__NEONINK__.getState();
      return !g.sim || g.sim.player.x >= 1000;
    }, null, { timeout: 6000 }).catch(() => {});
    await page.keyboard.up('ArrowRight');
    await wait(180);
    const s = await state();
    const lockedHints = await hintsText();
    console.log('gate locked', JSON.stringify({ x: s.sim?.player.x, state: s.sim?.player.state, phase: s.sim?.phase, exitOpen: s.sim?.exitOpen, hints: lockedHints }));
    check(s.screen === 'combat' && s.sim?.phase === 'fighting' && s.sim?.exitOpen === false, `gate should be locked: ${s.screen}/${s.sim?.phase}/${s.sim?.exitOpen}`);
    check(/ATTACK/i.test(lockedHints) && !/RUN TO EXIT/i.test(lockedHints), `unexpected hints while locked: ${lockedHints}`);
    await shot('13-exit-locked');

    await N('clearRoom');
    await wait(140);
    const cleared = await state();
    const clearedHints = await hintsText();
    console.log('cleared', JSON.stringify({ screen: cleared.screen, phase: cleared.sim?.phase, exitOpen: cleared.sim?.exitOpen, exitOpenMs: cleared.sim?.exitOpenMs, readyToFinish: cleared.sim?.readyToFinish, x: cleared.sim?.player.x, hints: clearedHints }));
    check(cleared.screen === 'combat' && cleared.sim?.phase === 'victory', 'clearRoom did not stay on the cleared combat screen');
    check(cleared.sim?.readyToFinish !== true, 'cleared room auto-finished without reaching the exit');
    await wait(420);
    const open = await page.evaluate(() => {
      const g = window.__NEONINK__.getState();
      return { screen: g.screen, x: g.sim?.player.x, exitOpen: g.sim?.exitOpen, exitOpenMs: g.sim?.exitOpenMs, hints: document.getElementById('hud-hints')?.innerText ?? '' };
    });
    console.log('gate open', JSON.stringify(open));
    check(open.screen === 'combat' && open.exitOpen === true, 'exit gate did not open after clear');
    check(/RUN TO EXIT/i.test(open.hints), `RUN TO EXIT hint missing: ${open.hints}`);
    await shot('14-stage-clear-open-gate');

    await page.keyboard.down('ArrowRight');
    const exited = await page.waitForFunction(() => window.__NEONINK__.getState().screen === 'reward', null, { timeout: 6000 }).then(() => true).catch(() => false);
    await page.keyboard.up('ArrowRight');
    const afterExit = await state();
    console.log('ran right through open gate', JSON.stringify({ exited, screen: afterExit.screen, node: afterExit.activeNode?.id }));
    check(exited, `running right through the open gate did not reach reward (screen=${afterExit.screen})`);
    await wait(820); // let the 0.44s exit stage-wipe finish so the reward screen is fully readable
    const rw = await state();
    console.log('reward', JSON.stringify({ screen: rw.screen, choices: rw.run?.reward?.choices, hp: rw.run?.hp, chroma: rw.run?.chroma }));
    await shot('15-reward');
  });

  // ── 5. Real-gameplay mechanics: guard stagger -> guard break (enemies uncalmed) ──
  await step('guard break', async () => {
    await startFreshCombat();
    // Hold real Defend so the guard survives between the deterministic single-step drives below.
    await page.keyboard.down('l');
    await wait(280); // let the 180ms parry window expire: plain held guard
    const gotStagger = await page.evaluate(() => {
      const N = window.__NEONINK__;
      const STEP = 1000 / 60;
      for (let i = 0; i < 2400; i++) {
        const s = N.getState();
        if (!s.sim || s.screen !== 'combat') return { ok: false, why: 'left combat' };
        const p = s.sim.player;
        if (p.state === 'guard' && p.guardStagger >= 60 && p.guardStagger < 100) return { ok: true, stagger: p.guardStagger, hp: p.hp, i };
        if (p.state === 'guardBroken') return { ok: false, why: 'guard broke before stagger capture' };
        N.advanceTime(STEP, { defend: true });
      }
      return { ok: false, why: 'timeout' };
    });
    console.log('guard stagger drive', JSON.stringify(gotStagger));
    if (gotStagger?.ok) {
      await wait(40);
      const mid = await page.evaluate(() => {
        const g = window.__NEONINK__.getState();
        const bar = document.getElementById('hud-stagger-bar');
        return { stagger: g.sim?.player.guardStagger, state: g.sim?.player.state, hp: g.sim?.player.hp, text: bar?.innerText, cls: bar?.className, hints: document.getElementById('hud-hints')?.innerText ?? '' };
      });
      console.log('guard stagger', JSON.stringify(mid));
      await shot('16-guard-stagger');
    }
    const gotBreak = await page.evaluate(() => {
      const N = window.__NEONINK__;
      const STEP = 1000 / 60;
      for (let i = 0; i < 2400; i++) {
        const s = N.getState();
        if (!s.sim || s.screen !== 'combat') return { ok: false, why: 'left combat' };
        const p = s.sim.player;
        if (p.state === 'guardBroken') return { ok: true, hp: p.hp, i };
        N.advanceTime(STEP, { defend: true });
      }
      return { ok: false, why: 'timeout' };
    });
    console.log('guard break drive', JSON.stringify(gotBreak));
    if (gotBreak?.ok) {
      await wait(40);
      const br = await page.evaluate(() => {
        const g = window.__NEONINK__.getState();
        const bar = document.getElementById('hud-stagger-bar');
        return { state: g.sim?.player.state, hp: g.sim?.player.hp, text: bar?.innerText, cls: bar?.className, hints: document.getElementById('hud-hints')?.innerText ?? '' };
      });
      console.log('guard broken', JSON.stringify(br));
      await shot('16b-guard-break');
    }
    await page.keyboard.up('l');
    check(!!gotStagger?.ok, 'guard stagger meter did not reach 60 in real gameplay');
    check(!!gotBreak?.ok, 'guard break did not trigger in real gameplay');
  });

  // ── 6. Real-gameplay mechanics: perfect parry -> free crit sweep ──────────
  await step('parry + crit', async () => {
    let parried = false, critDone = false;
    for (let attempt = 0; attempt < 3 && !critDone; attempt++) {
      await startFreshCombat();
      // Deterministic single-step driving through the public ?test=1 hooks only.
      const res = await page.evaluate(() => {
        const N = window.__NEONINK__;
        const STEP = 1000 / 60;
        const STARTUP = { dull_swing: 440, gilded_slam: 620, rusher_dash: 360, neon_dash: 270 };
        const REACH = { dull_swing: 120, gilded_slam: 150, rusher_dash: 150, neon_dash: 160 };
        for (let i = 0; i < 2400; i++) {
          const s = N.getState();
          if (!s.sim || s.screen !== 'combat') return { ok: false, why: 'combat ended' };
          const p = s.sim.player;
          if (p.hp <= 0) return { ok: false, why: 'player died' };
          if (p.parryCritMs > 0) return { ok: true, parryCritMs: p.parryCritMs, state: p.state, hp: p.hp, x: p.x, step: i };
          let imminent = false; // about to connect: press Defend now so the fresh 180ms window covers the hit
          let inProgress = false; // melee attack still swinging: keep the guard up, never release early
          for (const e of s.sim.enemies) {
            if (e.dead || e.state !== 'attack' || !e.attack || !(e.attack in STARTUP)) continue;
            const t = STARTUP[e.attack];
            const close = Math.abs(e.x - p.x) <= REACH[e.attack] && Math.abs(e.y - p.y) <= 56;
            if (!close) continue;
            if (e.attackT >= t - 110 && e.attackT <= t - 30) imminent = true;
            if (e.attackT >= t - 110 && e.attackT <= t + 130) inProgress = true;
          }
          if (p.state === 'guard') {
            // Hold a raised guard until the swing finishes, then release so the next press is fresh again.
            N.advanceTime(STEP, inProgress || imminent ? { defend: true } : {});
          } else if (imminent && (p.state === 'idle' || p.state === 'move')) {
            N.advanceTime(STEP, { defend: true }); // fresh Defend press opens the 180ms parry window
          } else {
            N.advanceTime(STEP, {});
          }
        }
        return { ok: false, why: 'timeout' };
      });
      console.log('parry attempt', attempt, JSON.stringify(res));
      if (!res?.ok) continue;
      parried = true;
      await shot('17-parry');
      // Follow up with Attack while the 0.6s CRIT SWEEP window is open.
      const crit = await page.evaluate(() => {
        const N = window.__NEONINK__;
        const STEP = 1000 / 60;
        const pre = N.getState();
        if (!pre.sim || pre.screen !== 'combat') return { ok: false, why: 'no combat' };
        if (pre.sim.player.parryCritMs <= 0) return { ok: false, why: 'crit window expired' };
        if (!['idle', 'move', 'run', 'guard'].includes(pre.sim.player.state)) return { ok: false, why: `player busy: ${pre.sim.player.state}` };
        N.advanceTime(STEP, { attack: true });
        N.advanceTime(STEP, {});
        N.advanceTime(190, {}); // into crit_sweep active pose (startup 110ms, active 130ms)
        const s = N.getState();
        return { ok: true, state: s.sim?.player.state, attack: s.sim?.player.attack, attackT: s.sim?.player.attackT, parryCritMs: s.sim?.parryCritMs };
      });
      console.log('crit trigger', attempt, JSON.stringify(crit));
      if (crit?.ok && crit.attack === 'crit_sweep') {
        await wait(34);
        await shot('17b-crit-sweep');
        const after = await page.evaluate(() => {
          const g = window.__NEONINK__.getState();
          return { state: g.sim?.player.state, attack: g.sim?.player.attack, hp: g.sim?.player.hp };
        });
        console.log('crit sweep', JSON.stringify(after));
        critDone = true;
      }
    }
    check(parried, 'perfect parry was not captured in real gameplay');
    check(critDone, 'crit sweep was not captured in real gameplay');
  });

  // ── 7. Poise-broken rig lineup sheet (strong enemies only) ────────────────
  await step('poise-broken sheet', async () => {
    await gotoTests();
    const only = ['gilded', 'neon_rusher', 'curator'];
    const labels = ['GILDED', 'NEON RUSHER', 'CURATOR'];
    await page.evaluate((o) => window.__NEONINK__.rigLineup(o), { state: 'broken', backdrop: 'ink', only, scale: 2 });
    await wait(200);
    await page.evaluate(({ labels, xs }) => {
      const css = `
        #ui-root > .sheet-label { position:absolute; transform:translateX(-50%); bottom:44px; font-family:'Silkscreen','Courier New',monospace; font-weight:700; font-size:10px; letter-spacing:0.04em; white-space:nowrap; color:#97a2ba; }
        #ui-root > .sheet-title { position:absolute; left:34px; top:24px; font-family:'Silkscreen','Courier New',monospace; font-weight:700; font-size:13px; letter-spacing:0.04em; white-space:nowrap; color:#97a2ba; }
        #ui-root > .sheet-sub { position:absolute; right:34px; top:26px; font-family:'Silkscreen','Courier New',monospace; font-size:10px; letter-spacing:0.02em; white-space:nowrap; color:#97a2ba; opacity:0.65; }
      `;
      const style = document.createElement('style');
      style.textContent = css;
      document.head.appendChild(style);
      const root = document.getElementById('ui-root');
      root.innerHTML =
        `<div class="sheet-title">RIG LINEUP - POISE BROKEN</div>` +
        `<div class="sheet-sub">STRONG ENEMIES - 80x80 CELLS - 2X NEAREST</div>` +
        labels.map((name, i) => `<div class="sheet-label" style="left:${xs[i]}px">${name}</div>`).join('');
    }, { labels, xs: only.map((_, i) => 640 + (i - 1) * 170) });
    await wait(100);
    await shot('18-poise-broken-sheet');
  });
} catch (e) {
  failures.push(`fatal: ${e?.message ?? e}`);
  console.error('FATAL', e);
  exitCode = 1;
} finally {
  await browser.close().catch(() => {});
}

console.log('failures', JSON.stringify(failures));
console.log('errors', JSON.stringify(errors.slice(0, 12)));
if (failures.length || errors.length) exitCode = 1;
process.exit(exitCode);
