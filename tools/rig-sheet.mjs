// Sprite contact sheet: all seven fighters across every rigLineup state (core + LF2-simple mechanics),
// a pure-silhouette readability test, and 3x close-ups for pixel detail review.
// Dev-only QA tool; uses the ?test=1 `rigLineup` hook.
// Usage: node tools/rig-sheet.mjs [outDir]   (requires a running Vite dev server on :5173)
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2] ?? 'test-results/rig-sheet';
fs.mkdirSync(out, { recursive: true });

const URL = process.env.RIG_SHEET_URL ?? 'http://127.0.0.1:5173/?test=1';
// Order must match GameScene LINEUP_ORDER; names match the shipped enemy/fighter labels.
const KINDS = [
  { id: 'rin', name: 'RIN' },
  { id: 'dull', name: 'DULL' },
  { id: 'rusher', name: 'RUSHER' },
  { id: 'spitter', name: 'SPITTER' },
  { id: 'gilded', name: 'GILDED' },
  { id: 'neon_rusher', name: 'NEON RUSHER' },
  { id: 'curator', name: 'CURATOR' },
];
// Same spacing formula as BattleScene.drawLineup(): step = min(170, 1060 / (n - 1)), centred on x = 640.
const STEP = Math.min(170, 1060 / (KINDS.length - 1));
const XS = KINDS.map((_, i) => 640 + (i - (KINDS.length - 1) / 2) * STEP);

// Every state accepted by `rigLineup({ state })`. File name = `${state}.png`.
const STATES = [
  ['idle', 'IDLE'],
  ['move', 'MOVE'],
  ['run', 'RUN'],
  ['attack', 'ATTACK'],
  ['burst', 'INK BURST'],
  ['jump', 'JUMP'],
  ['guardRaise', 'GUARD RAISE'],
  ['guard', 'GUARD'],
  ['guardHit', 'GUARD RECOIL'],
  ['roll', 'EVADE ROLL'],
  ['pickup', 'PICK UP'],
  ['parry', 'PERFECT PARRY'],
  ['crit', 'CRIT SWEEP'],
  ['guardBroken', 'GUARD BROKEN'],
  ['broken', 'POISE BROKEN'],
  ['throw', 'PAINT GLOB (NORMAL)'],
  ['ram', 'SHOULDER RAM (NORMAL)'],
  ['rip', 'RISING RIP (NORMAL)'],
  ['whip', 'HOSE WHIP (NORMAL)'],
  ['stomp', 'QUAKE STOMP (NORMAL)'],
  ['crescent', 'CRESCENT CAST (NORMAL)'],
  ['backhand', 'BACKHAND ROLLER (NORMAL)'],
  ['canCrusher', 'CAN CRUSHER (RED)'],
  ['slideSweep', 'SLIDE SWEEP (YELLOW)'],
  ['geyser', 'STICKY GEYSER (PURPLE)'],
  ['faultLine', 'FAULT LINE (RED)'],
  ['neonCross', 'NEON CROSS (PURPLE)'],
  ['bossCharge', 'BOSS CHARGE'],
  ['verdict', 'VERDICT (RED)'],
  ['gallerySweep', 'GALLERY SWEEP (YELLOW)'],
  ['colorRain', 'COLOR RAIN (PURPLE)'],
  ['wardenToll', 'IRON TOLL (YELLOW)'],
  ['sparkFlurry', 'SPARK FLURRY (RED)'],
  ['phase', 'PHASE 2 ROAR'],
  ['hurt', 'HURT'],
  ['death', 'DEATH'],
  ['down', 'DOWN'],
  ['getup', 'GET UP'],
];

const SHEET_SUB = 'NEON INK - 80x80 CELLS (79x79 ART + 1PX BORDER) - 2X NEAREST';
const SHEET_CSS = `
  #ui-root > .sheet-label { position:absolute; transform:translateX(-50%); bottom:44px; font-family:'Silkscreen','Courier New',monospace; font-weight:700; font-size:10px; letter-spacing:0.04em; white-space:nowrap; }
  #ui-root > .sheet-title { position:absolute; left:34px; top:24px; font-family:'Silkscreen','Courier New',monospace; font-weight:700; font-size:13px; letter-spacing:0.04em; white-space:nowrap; }
  #ui-root > .sheet-sub { position:absolute; right:34px; top:26px; font-family:'Silkscreen','Courier New',monospace; font-size:10px; letter-spacing:0.02em; white-space:nowrap; opacity:0.65; }
  #ui-root > .sheet-caption { position:absolute; left:34px; bottom:26px; font-family:'Silkscreen','Courier New',monospace; font-size:10px; letter-spacing:0.04em; opacity:0.65; }
  #ui-root > .sheet-img { position:absolute; inset:0; width:1280px; height:720px; display:block; }
`;

const errors = [];
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
let page;
let exitCode = 0;
try {
  page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

  async function waitReady() {
    await page.waitForFunction(() => window.__NEONINK__?.getState().ready === true, null, { timeout: 30000 });
    await page.waitForTimeout(250);
  }

  async function lineup(opts) {
    await page.evaluate((o) => window.__NEONINK__.rigLineup(o), opts);
    await page.waitForTimeout(160);
  }

  async function injectSheetCss() {
    await page.evaluate((css) => {
      let style = document.getElementById('sheet-style');
      if (!style) { style = document.createElement('style'); style.id = 'sheet-style'; document.head.appendChild(style); }
      style.textContent = css;
    }, SHEET_CSS);
  }

  async function labelSheet(title, sub, color) {
    await page.evaluate(({ labels, xs, title, sub, color, css }) => {
      const root = document.getElementById('ui-root');
      let style = document.getElementById('sheet-style');
      if (!style) { style = document.createElement('style'); style.id = 'sheet-style'; document.head.appendChild(style); }
      style.textContent = css;
      root.innerHTML =
        `<div class="sheet-title" style="color:${color}">${title}</div>` +
        `<div class="sheet-sub" style="color:${color}">${sub}</div>` +
        labels.map((name, i) => `<div class="sheet-label" style="left:${xs[i]}px; color:${color}">${name}</div>`).join('');
    }, { labels: KINDS.map((k) => k.name), xs: XS, title, sub, color, css: SHEET_CSS });
  }

  async function capture(file) {
    await page.screenshot({ path: path.join(out, file), timeout: 20000 });
    console.log('saved', file);
  }

  async function captureSheet(file, state, label) {
    await lineup({ state, backdrop: 'ink' });
    await labelSheet(`SPRITE SHEET - ${label}`, SHEET_SUB, '#97a2ba');
    await page.waitForTimeout(80);
    await capture(file);
  }

  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await waitReady();

  for (const [state, label] of STATES) {
    await captureSheet(`${state}.png`, state, label);
  }

  // Silhouette sheet: render on a pure-magenta chroma backdrop, convert every non-chroma pixel
  // to ink (so paper masks, halos and bright accents are included), then overlay labels.
  await lineup({ state: 'idle', backdrop: 'mask' });
  const silhouette = await page.evaluate(() => {
    const src = window.__NEONINK_GAME__.canvas;
    const w = src.width, h = src.height;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(src, 0, 0);
    const img = x.getImageData(0, 0, w, h);
    const d = img.data;
    const bg = [241, 236, 226];
    for (let i = 0; i < d.length; i += 4) {
      const isChroma = d[i] > 170 && d[i + 1] < 110 && d[i + 2] > 170;
      if (!isChroma) { d[i] = 10; d[i + 1] = 15; d[i + 2] = 28; }
      else { d[i] = bg[0]; d[i + 1] = bg[1]; d[i + 2] = bg[2]; }
      d[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  });
  fs.writeFileSync(path.join(out, 'idle-silhouette-raw.png'), Buffer.from(silhouette.split(',')[1], 'base64'));
  await labelSheet('SILHOUETTE TEST - IDLE', 'BLACKED OUT - NO COLOUR - NO LABELS IN IMAGE', '#0a0f1c');
  await page.evaluate((dataUrl) => {
    // labelSheet cleared the root; put the silhouette image underneath the labels.
    const root = document.getElementById('ui-root');
    const img = document.createElement('img');
    img.className = 'sheet-img';
    img.src = dataUrl;
    root.prepend(img);
  }, silhouette);
  await page.waitForTimeout(120);
  await capture('idle-silhouette.png');

  // Close-ups for detail review.
  for (const k of KINDS) {
    await lineup({ state: 'idle', backdrop: 'ink', only: [k.id], scale: 3 });
    await injectSheetCss();
    await page.evaluate(({ name }) => {
      const root = document.getElementById('ui-root');
      root.innerHTML = `<div class="sheet-caption" style="color:#97a2ba">${name} - IDLE - 3x PIXEL CLOSE-UP</div>`;
    }, { name: k.name });
    await page.waitForTimeout(80);
    await capture(`closeup-${k.id}.png`);
  }

  // Champion / Ascendant variants sheet (Warden of Iron, Warden of Sparks, Ascendant Curator).
  const CHAMPS = [
    { id: 'warden_iron', name: 'WARDEN OF IRON' },
    { id: 'warden_sparks', name: 'WARDEN OF SPARKS' },
    { id: 'curator_ascendant', name: 'ASCENDANT CURATOR' },
  ];
  await lineup({ state: 'idle', backdrop: 'ink', variants: CHAMPS.map((c) => c.id) });
  await page.evaluate(({ labels, css }) => {
    const root = document.getElementById('ui-root');
    let style = document.getElementById('sheet-style');
    if (!style) { style = document.createElement('style'); style.id = 'sheet-style'; document.head.appendChild(style); }
    style.textContent = css;
    root.innerHTML =
      `<div class="sheet-title" style="color:#97a2ba">CHAMPIONS &amp; ASCENDANT - IDLE</div>` +
      `<div class="sheet-sub" style="color:#97a2ba">NEON INK - 80x80 CELLS (79x79 ART + 1PX BORDER) - 2X NEAREST</div>` +
      labels.map((name, i) => `<div class="sheet-label" style="left:${640 + (i - (labels.length - 1) / 2) * 190}px; color:#97a2ba">${name}</div>`).join('');
  }, { labels: CHAMPS.map((c) => c.name), css: SHEET_CSS });
  await page.waitForTimeout(80);
  await capture('champions.png');
} catch (e) {
  errors.push(`tool error: ${e?.message ?? e}`);
  exitCode = 1;
  console.error('FATAL', e);
} finally {
  await browser.close().catch(() => {});
}

console.log('errors', JSON.stringify(errors.slice(0, 12)));
if (errors.length) exitCode = 1;
process.exit(exitCode);
