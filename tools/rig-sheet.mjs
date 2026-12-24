// Pixel sprite contact sheet: all seven fighters across core states, silhouettes and 3× close-ups.
// Dev-only QA tool; uses the ?test=1 `rigLineup` hook. Usage: node tools/rig-sheet.mjs [outDir]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2] ?? 'test-results/rig-sheet';
fs.mkdirSync(out, { recursive: true });

const URL = process.env.RIG_SHEET_URL ?? 'http://127.0.0.1:5173/?test=1';
const KINDS = [
  { id: 'rin', name: 'RIN' },
  { id: 'dull', name: 'DULL' },
  { id: 'rusher', name: 'RUSHER' },
  { id: 'spitter', name: 'SPITTER' },
  { id: 'gilded', name: 'GILDED DULL' },
  { id: 'neon_rusher', name: 'NEON RUSHER' },
  { id: 'curator', name: 'CURATOR' },
];
const XS = KINDS.map((_, i) => 130 + i * 170);

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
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

const SHEET_CSS = `
  #ui-root > .sheet-label { position:absolute; transform:translateX(-50%); bottom:44px; font-family:'Silkscreen','Courier New',monospace; font-weight:700; font-size:10px; letter-spacing:0.04em; white-space:nowrap; }
  #ui-root > .sheet-title { position:absolute; left:34px; top:24px; font-family:'Silkscreen','Courier New',monospace; font-weight:700; font-size:13px; letter-spacing:0.04em; white-space:nowrap; }
  #ui-root > .sheet-sub { position:absolute; right:34px; top:26px; font-family:'Silkscreen','Courier New',monospace; font-size:10px; letter-spacing:0.02em; white-space:nowrap; opacity:0.65; }
  #ui-root > .sheet-caption { position:absolute; left:34px; bottom:26px; font-family:'Silkscreen','Courier New',monospace; font-size:10px; letter-spacing:0.04em; opacity:0.65; }
  #ui-root > .sheet-img { position:absolute; inset:0; width:1280px; height:720px; display:block; }
`;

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

async function captureSheet(file, state) {
  await lineup({ state, backdrop: 'ink' });
  await labelSheet(`PIXEL SHEET - ${state.toUpperCase()}`, 'NEON INK - 640x360 GRID x2 - NEAREST NEIGHBOUR', '#97a2ba');
  await page.waitForTimeout(80);
  await page.screenshot({ path: path.join(out, file), timeout: 20000 });
  console.log('saved', file);
}

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await waitReady();

for (const [file, state] of [
  ['idle.png', 'idle'], ['move.png', 'move'], ['run.png', 'run'], ['attack.png', 'attack'],
  ['burst.png', 'burst'], ['jump.png', 'jump'], ['guard.png', 'guard'], ['roll.png', 'roll'],
  ['down.png', 'down'], ['hurt.png', 'hurt'],
]) {
  await captureSheet(file, state);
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
await page.screenshot({ path: path.join(out, 'idle-silhouette.png'), timeout: 20000 });
console.log('saved', 'idle-silhouette.png');

// Close-ups for detail review.
for (const k of KINDS) {
  await lineup({ state: 'idle', backdrop: 'ink', only: [k.id], scale: 3 });
  await page.evaluate(({ name, css }) => {
    const root = document.getElementById('ui-root');
    let style = document.getElementById('sheet-style');
    if (!style) { style = document.createElement('style'); style.id = 'sheet-style'; document.head.appendChild(style); }
    style.textContent = css;
    root.innerHTML = `<div class="sheet-caption" style="color:#97a2ba">${name} - IDLE - 3x PIXEL CLOSE-UP</div>`;
  }, { name: k.name, css: SHEET_CSS });
  await page.waitForTimeout(80);
  await page.screenshot({ path: path.join(out, `closeup-${k.id}.png`), timeout: 20000 });
  console.log('saved', `closeup-${k.id}.png`);
}

console.log('errors', JSON.stringify(errors.slice(0, 5)));
await browser.close();
