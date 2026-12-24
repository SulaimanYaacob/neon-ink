// Pixel build visual QA pass: title, move list (compact layout with attack-class rules), debug
// item/tag icon sheets, map, combat side-lane warnings + movement + Defend commands, pause, manual
// pickup prompts/states, exit gate flow (locked -> cleared/open gate -> run through -> compact Next
// screen), diegetic guard ring -> Guard Break, perfect parry + crit sweep, and a poise-broken rig
// lineup sheet.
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
  // Keep enemies passive: entryDone/attack-end overwrite cooldowns, so re-apply calm until all
  // enemies have entered, nothing is attacking, and Rin is standing again.
  const calmAll = async () => {
    const calm = () => N('calmEnemies', 120000);
    for (let i = 0; i < 60; i++) {
      await calm();
      const settled = await page.evaluate(() => {
        const s = window.__NEONINK__.getState().sim;
        return !!s && s.enemies.length > 0 && s.enemies.every((e) => e.state !== 'spawn' && e.state !== 'attack');
      });
      if (settled) break;
      await wait(80);
    }
    for (let i = 0; i < 8; i++) { await calm(); await wait(55); }
    await page.waitForFunction(() => {
      const s = window.__NEONINK__.getState().sim;
      return !!s && ['idle', 'move'].includes(s.player.state) && s.enemies.every((e) => !e.dead && e.state !== 'attack');
    }, null, { timeout: 8000 }).catch(() => {});
    await calm();
  };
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
    districts: document.querySelectorAll('.district-col').length,
    nodes: document.querySelectorAll('.map-node').length,
    warden: document.querySelectorAll('.map-node.node--warden').length,
    shrine: document.querySelectorAll('.map-node.node--shrine').length,
    forge: document.querySelectorAll('.map-node.node--forge').length,
    overflow: [...document.querySelectorAll('.map-node')].some((el) => { const r = el.getBoundingClientRect(); return r.right > 1281 || r.bottom > 721 || r.left < -1 || r.top < -1; }),
  }));
  console.log('map', JSON.stringify(mapInfo));
  check(mapInfo.districts === 4, `map should show 4 district columns, got ${mapInfo.districts}`);
  check(mapInfo.nodes === 15, `9-room map should show 15 nodes, got ${mapInfo.nodes}`);
  check(mapInfo.warden === 1 && mapInfo.shrine === 1 && mapInfo.forge === 1, `map should show warden/shrine/forge nodes once each: ${JSON.stringify(mapInfo)}`);
  check(!mapInfo.overflow, 'map nodes overflow 1280x720');
  await shot('04-map');
  await page.locator('.map-node.is-available').first().click();
  await page.waitForFunction(() => {
    const g = window.__NEONINK__.getState();
    return g.screen === 'combat' && !!g.sim && g.sim.phase === 'fighting';
  }, null, { timeout: 10000 });
  // Side-lane entry: warnings count down at the screen edges, then enemies run in.
  await wait(260);
  const warnInfo = await page.evaluate(() => {
    const g = window.__NEONINK__.getState();
    return {
      warnings: g.sim?.warnings ?? [],
      enemies: g.sim?.enemies?.map((e) => ({ kind: e.kind, x: e.x, entrySide: e.entrySide, entryWarnMs: e.entryWarnMs, entryEntering: e.entryEntering })),
    };
  });
  console.log('warnings', JSON.stringify(warnInfo));
  check((warnInfo.warnings?.length ?? 0) >= 1, `expected side-lane entry warnings at wave start, got ${JSON.stringify(warnInfo)}`);
  check(warnInfo.enemies.every((e) => e.entrySide === 'left' || e.entrySide === 'right'), 'enemies not staged on side lanes');
  await shot('04b-combat-warnings');
  // Hold enemies off so movement/defend states can be captured cleanly (they still walk in, but do not swing).
  await calmAll();
  await wait(120);
  const idleInfo = await page.evaluate(() => {
    const g = window.__NEONINK__.getState();
    return {
      node: g.activeNode, phase: g.sim?.phase,
      player: { x: g.sim?.player.x, y: g.sim?.player.y, state: g.sim?.player.state, hp: g.sim?.player.hp, ink: g.sim?.player.ink },
      enemies: g.sim?.enemies?.map((e) => ({ kind: e.kind, x: e.x, state: e.state })),
      hints: document.getElementById('hud-hints')?.innerText ?? '',
      staggerBar: !!document.getElementById('hud-stagger-bar'),
      bossPoiseBar: !!document.getElementById('hud-boss-poise'),
    };
  });
  console.log('combat', JSON.stringify(idleInfo));
  const idleHints = idleInfo.hints.replace(/\s+/g, ' ').toUpperCase();
  check(idleInfo.phase === 'fighting' && idleInfo.node?.type === 'skirmish', `unexpected first room: ${idleInfo.node?.type}/${idleInfo.phase}`);
  check(idleHints.includes('ATTACK') && idleHints.includes('JUMP X2') && idleHints.includes('DEFEND'), `combat hints incomplete: ${idleHints}`);
  check(!idleInfo.staggerBar && !idleInfo.bossPoiseBar, 'HUD stagger/poise bars should be gone (diegetic indicators only)');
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
    const dom = await page.evaluate(() => ({
      hints: document.getElementById('hud-hints')?.innerText ?? '',
      staggerBar: !!document.getElementById('hud-stagger-bar'),
    }));
    await shot('08-combat-guard');
    console.log('guard', JSON.stringify({ state: p?.state, guardFreshMs: p?.guardFreshMs, dom }));
    check(p?.state === 'guard', `expected guard state, got ${p?.state}`);
    check(p?.guardFreshMs === 0, `parry window still fresh after 300ms (${p?.guardFreshMs})`);
    check(!dom.staggerBar, 'HUD stagger bar should not exist (guard state is shown diegetically on Rin)');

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

  // ── 4. LOCKED exit gate -> clear room -> open gate -> run right -> compact Next screen ──
  await step('exit gate + next', async () => {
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
    const exited = await page.waitForFunction(() => window.__NEONINK__.getState().screen === 'next', null, { timeout: 6000 }).then(() => true).catch(() => false);
    await page.keyboard.up('ArrowRight');
    const afterExit = await state();
    console.log('ran right through open gate', JSON.stringify({ exited, screen: afterExit.screen, node: afterExit.activeNode?.id }));
    check(exited, `running right through the open gate did not reach the Next screen (screen=${afterExit.screen})`);
    await wait(820); // let the 0.44s exit stage-wipe finish so the Next screen is fully readable
    const nextInfo = await page.evaluate(() => {
      const g = window.__NEONINK__.getState();
      return {
        screen: g.screen, choices: g.run?.reward?.choices, nextStep: g.run?.nextStep, need: g.run?.nextStep,
        cards: document.querySelectorAll('.next-reward-grid .tag-card').length,
        lockedNodes: document.querySelectorAll('.next-node.is-locked').length,
        lockedDisabled: [...document.querySelectorAll('.next-node.is-locked')].every((b) => b.disabled),
        availableNodes: document.querySelectorAll('.next-node.is-available').length,
        nodes: document.querySelectorAll('.next-node[data-node]').length,
      };
    });
    console.log('next screen', JSON.stringify(nextInfo));
    check(nextInfo.screen === 'next' && nextInfo.cards === 3 && nextInfo.choices?.length === 3, `Next screen reward cards unexpected: ${JSON.stringify(nextInfo)}`);
    check(nextInfo.lockedNodes === nextInfo.nodes && nextInfo.availableNodes === 0 && nextInfo.lockedDisabled, `Next room buttons should be locked before picking a tag: ${JSON.stringify(nextInfo)}`);
    await shot('15-next-locked');
    await page.evaluate(() => { const b = document.querySelector('.next-route-panel'); if (b) b.scrollIntoView(); });
    const tagPick = await page.locator('.next-reward-grid .tag-card').first().getAttribute('data-tag');
    await page.locator('.next-reward-grid .tag-card').first().click();
    await page.waitForFunction(() => !window.__NEONINK__.getState().run?.reward, null, { timeout: 3000 });
    const afterPick = await page.evaluate(() => {
      const g = window.__NEONINK__.getState();
      return {
        screen: g.screen, tag: g.run?.tags?.['__'] ?? null, tags: g.run?.tags, nextStep: g.run?.nextStep,
        cards: document.querySelectorAll('.next-reward-grid .tag-card').length,
        availableNodes: document.querySelectorAll('.next-node.is-available[data-node]').length,
        emptyPanel: !!document.querySelector('.next-empty-panel'),
      };
    });
    console.log('next after pick', JSON.stringify({ ...afterPick, tags: undefined, picked: tagPick }));
    check(afterPick.screen === 'next' && afterPick.cards === 0 && afterPick.availableNodes > 0, `picking a tag should unlock rooms on the Next screen: ${JSON.stringify(afterPick)}`);
    check((afterPick.tags?.[tagPick] ?? 0) >= 1, 'picked tag not applied to run');
    await shot('15b-next-unlocked');
    await page.locator('[data-act="toggle-route"]').click();
    await wait(200);
    const routeOpen = await page.evaluate(() => ({
      panel: !!document.querySelector('.next-route-panel'),
      screen: window.__NEONINK__.getState().screen,
      chooseActs: document.querySelectorAll('.next-route-panel [data-act="choose-node"]').length,
    }));
    console.log('next route overlay', JSON.stringify(routeOpen));
    check(routeOpen.panel && routeOpen.screen === 'next' && routeOpen.chooseActs === 0, `View Route overlay unexpected: ${JSON.stringify(routeOpen)}`);
    await shot('15c-next-route');
    await page.locator('[data-act="toggle-route"]').click();
    await wait(160);
  });

  // ── 5. Diegetic guard ring -> Guard Break (deterministic blocked hits via the test strike hook) ──
  await step('guard break', async () => {
    await startFreshCombat();
    await calmAll();
    // Hold real Defend so the guard stays raised between the deterministic single-step drives below.
    await page.keyboard.down('l');
    await wait(280); // let the 180ms parry window expire: plain held guard
    const drive = async (blocks) => page.evaluate((count) => {
      const N = window.__NEONINK__;
      for (let i = 0; i < count; i++) {
        if (N.getState().sim?.player.state !== 'guard') break;
        N.enemyStrike(9, { stagger: 22 });
        N.advanceTime(140, { defend: true });
      }
      const p = N.getState().sim?.player;
      return { state: p?.state, stagger: Math.round(p?.guardStagger ?? 0), hp: p?.hp, hints: document.getElementById('hud-hints')?.innerText ?? '' };
    }, blocks);
    // Three blocked hits (66 stagger): ring visibly cracked, guard still holding, 20% chip only.
    const mid = await drive(3);
    console.log('guard stagger', JSON.stringify(mid));
    check(mid.state === 'guard' && mid.stagger >= 60 && mid.stagger < 100, `expected cracked guard ring, got ${JSON.stringify(mid)}`);
    check(mid.hp > 85, `guarded chip too high: ${mid.hp}`);
    await shot('16-guard-ring');
    // Fourth block (88 stagger): ring flashes red near break.
    const near = await drive(1);
    console.log('guard near break', JSON.stringify(near));
    check(near.state === 'guard' && near.stagger >= 80, `expected near-break guard ring, got ${JSON.stringify(near)}`);
    await shot('16b-guard-ring-critical');
    // Fifth block breaks the guard: ring shatters, GUARD BROKEN hint, recover state.
    const br = await drive(2);
    console.log('guard broken', JSON.stringify(br));
    check(br.state === 'guardBroken', `expected guardBroken, got ${JSON.stringify(br)}`);
    check(/GUARD BROKEN/i.test(br.hints), `GUARD BROKEN hint missing: ${br.hints}`);
    await shot('16c-guard-break');
    await page.keyboard.up('l');
  });

  // ── 6. Perfect Parry (fresh Defend press vs normal-class hit) -> free Crit Sweep ──
  await step('parry + crit', async () => {
    await startFreshCombat();
    await calmAll();
    await page.keyboard.down('l'); // fresh Defend press arms the 180 ms parry window
    await page.waitForFunction(() => {
      const p = window.__NEONINK__.getState().sim?.player;
      return !!p && p.state === 'guard' && p.guardFreshMs > 60;
    }, null, { timeout: 1500 });
    const parryRes = await page.evaluate(() => {
      const N = window.__NEONINK__;
      const ok = N.enemyStrike(12, { stagger: 22 });
      N.advanceTime(40, { defend: true }); // let the parry pose / FX register
      const p = N.getState().sim?.player;
      return {
        ok, state: p?.state, parryCritMs: Math.round(p?.parryCritMs ?? 0), hp: p?.hp, stagger: Math.round(p?.guardStagger ?? 0),
        hints: document.getElementById('hud-hints')?.innerText ?? '',
      };
    });
    console.log('parry', JSON.stringify(parryRes));
    check(parryRes.ok === true && parryRes.parryCritMs > 0 && parryRes.state === 'guard', `parry did not arm: ${JSON.stringify(parryRes)}`);
    check(parryRes.stagger === 0, `parry should add no stagger: ${JSON.stringify(parryRes)}`);
    check(/CRIT SWEEP READY/i.test(parryRes.hints), `CRIT SWEEP READY hint missing: ${parryRes.hints}`);
    await wait(40);
    await shot('17-parry');
    // Attack while still holding Defend inside the crit window = free Crit Sweep (0 MP).
    const crit = await page.evaluate(() => {
      const N = window.__NEONINK__;
      const STEP = 1000 / 60;
      N.advanceTime(STEP, { attack: true });
      N.advanceTime(190, {}); // through startup (110 ms) into the active pose
      const p = N.getState().sim?.player;
      return { ok: p?.attack === 'crit_sweep', state: p?.state, attack: p?.attack, attackT: Math.round(p?.attackT ?? 0), parryCritMs: Math.round(p?.parryCritMs ?? 0) };
    });
    console.log('crit', JSON.stringify(crit));
    check(crit.ok === true, `expected crit_sweep, got ${JSON.stringify(crit)}`);
    await wait(34);
    await shot('17b-crit-sweep');
    await page.keyboard.up('l');
    await page.waitForFunction(() => {
      const p = window.__NEONINK__.getState().sim?.player;
      return !p || ['idle', 'move'].includes(p.state);
    }, null, { timeout: 4000 }).catch(() => {});
    await wait(120);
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
