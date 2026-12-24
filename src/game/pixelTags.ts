/**
 * 27 hand-built Ink Tag pictograms as dark-fantasy reliquary seals (24×24 logical pixels).
 * Design system:
 *  - Every tag is a forged "reliquary plate": 1 px ink outline, a 1–2 px bevelled rarity frame
 *    (common = cool steel-cyan, rare = aged gold, epic = blood-violet/rose), a dark archetype
 *    plate with one engraved highlight edge, and corrosion chips/notches on the frame.
 *  - Outer plate shape identifies the archetype at a glance:
 *      FISTS = chamfered octagon, FLOW = slotted circle, INK = clipped tag plate with eyelet, GRIT = shield.
 *  - The pictogram is a bone / aged-gold / tarnished-ink glyph describing the rule (never letters),
 *    clipped inside the inner plate so the forged frame stays crisp. Flat colours only, no gradients.
 */
import { PixBuf, hex, type RGB } from './pixelCore';
import { TAG_BY_ID, type Archetype, type Rarity } from './data';

export const TAG_ICON_SIZE = 24;

const C = {
  ink: hex('#06060b'),
  // aged bone (primary glyph tone)
  paper: hex('#d6c9af'),
  paperDim: hex('#998c76'),
  boneDark: hex('#5b5245'),
  // tarnished cyan-steel / spectral ink
  cyan: hex('#79b4c0'),
  cyanHi: hex('#b2dbe2'),
  cyanMid: hex('#568d98'),
  cyanDark: hex('#2c515d'),
  // dried blood-rose (ink / epic accent)
  rose: hex('#c46c84'),
  roseHi: hex('#eda3b7'),
  roseDark: hex('#703245'),
  // aged reliquary gold (rare accent)
  gold: hex('#c39a4e'),
  goldHi: hex('#f1d68b'),
  goldDark: hex('#725427'),
  // ember copper (fists accent)
  orange: hex('#c57e56'),
  orangeDark: hex('#74412a'),
  // verdigris
  mint: hex('#82b39d'),
  mintHi: hex('#b9dcc8'),
  mintDark: hex('#426558'),
  // tarnished violet
  violet: hex('#9884b4'),
  violetDark: hex('#4c3a6a'),
  // tarnished green
  green: hex('#7da080'),
  greenDark: hex('#3c5745'),
  // blood red
  red: hex('#b9565c'),
};

const PLATE: Record<Archetype, { soil: RGB; inner: RGB; innerHi: RGB; innerLo: RGB; line: RGB }> = {
  fists: { soil: hex('#161017'), inner: hex('#31212a'), innerHi: hex('#4d3239'), innerLo: hex('#20141b'), line: C.orange },
  flow: { soil: hex('#0d161a'), inner: hex('#1a2d32'), innerHi: hex('#2c4749'), innerLo: hex('#122023'), line: C.mint },
  ink: { soil: hex('#130e1c'), inner: hex('#281b3a'), innerHi: hex('#3e2b58'), innerLo: hex('#1a1129'), line: C.rose },
  grit: { soil: hex('#16110d'), inner: hex('#2f2619'), innerHi: hex('#4b3b22'), innerLo: hex('#1e1810'), line: C.gold },
};

const RARITY: Record<Rarity, { main: RGB; hi: RGB; lo: RGB }> = {
  common: { main: hex('#6c95a4'), hi: hex('#afd5dc'), lo: hex('#38535f') },
  rare: { main: hex('#c39a4e'), hi: hex('#f0d387'), lo: hex('#6c5226') },
  epic: { main: hex('#a44a66'), hi: hex('#e08ca2'), lo: hex('#552338') },
};

type Pt = [number, number];

const R_OUT = 10;

// Outer silhouettes live in [2, 22] so the 1 px ink outline lands on pixels 1..22.
const SHAPES: Record<Exclude<Archetype, 'flow'>, Pt[]> = {
  fists: [[7.6, 2.0], [16.4, 2.0], [22.0, 7.6], [22.0, 16.4], [16.4, 22.0], [7.6, 22.0], [2.0, 16.4], [2.0, 7.6]],
  ink: [[4.4, 2.0], [15.2, 2.0], [22.0, 8.8], [22.0, 19.3], [19.3, 22.0], [4.4, 22.0], [2.0, 19.6], [2.0, 4.4]],
  grit: [[2.4, 2.0], [21.6, 2.0], [21.6, 11.4], [12, 22.0], [2.4, 11.4]],
};

function paintShape(b: PixBuf, arch: Archetype, inset: number, color: RGB): void {
  if (arch === 'flow') { b.disc(12, 12, R_OUT - inset, color); return; }
  const k = (R_OUT - inset) / R_OUT;
  b.poly(SHAPES[arch].map(([x, y]) => [12 + (x - 12) * k, 12 + (y - 12) * k] as Pt), color);
}

function shapeMask(arch: Archetype, inset: number): Uint8Array {
  const t = new PixBuf(24, 24);
  paintShape(t, arch, inset, [255, 255, 255]);
  const m = new Uint8Array(24 * 24);
  for (let i = 0; i < m.length; i++) m[i] = t.d[i * 4 + 3]! > 0 ? 1 : 0;
  return m;
}

function inMask(m: Uint8Array, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < 24 && y < 24 && m[y * 24 + x] === 1;
}

function paintMask(b: PixBuf, m: Uint8Array, c: RGB): void {
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (m[y * 24 + x]) b.set(x, y, c);
}

const FRAME_IN = 1.5; // inner edge of the forged rarity border (px)
const PLATE_IN = 2.2; // inner edge of the dark bevel line around the plate

function drawPlate(b: PixBuf, arch: Archetype, rarity: Rarity): void {
  const P = PLATE[arch];
  const R = RARITY[rarity];
  const m0 = shapeMask(arch, 0);
  const m1 = shapeMask(arch, FRAME_IN);
  const m2 = shapeMask(arch, PLATE_IN);

  // forged rarity frame: flat main + bottom/right shade + top/left highlight
  paintMask(b, m0, R.main);
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    if (!m0[y * 24 + x] || m1[y * 24 + x]) continue;
    if (!inMask(m0, x, y + 1) || !inMask(m0, x + 1, y)) b.set(x, y, R.lo);
  }
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    if (!m0[y * 24 + x] || m1[y * 24 + x]) continue;
    if (!inMask(m0, x, y - 1) || !inMask(m0, x - 1, y)) b.set(x, y, R.hi);
  }
  // corrosion chips / notches eaten into the frame (deterministic, 3–5 single-pixel nicks)
  const seed = arch.charCodeAt(0) * 11 + rarity.charCodeAt(0) * 7 + arch.length * 5;
  let chips = 0;
  for (let y = 2; y < 22 && chips < 5; y++) for (let x = 2; x < 22 && chips < 5; x++) {
    const i = y * 24 + x;
    if (!m0[i] || m1[i]) continue;
    if (((x * 37 + y * 61 + seed) % 41) === 0) { b.set(x, y, P.soil); chips++; }
  }
  // dark bevel line, then the archetype plate with one engraved top highlight + bottom shade
  paintMask(b, m1, P.soil);
  paintMask(b, m2, P.inner);
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    if (!m2[y * 24 + x]) continue;
    if (!inMask(m2, x, y - 1)) b.set(x, y, P.innerHi);
  }
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    if (!m2[y * 24 + x]) continue;
    if (!inMask(m2, x, y + 1)) b.set(x, y, P.innerLo);
  }
  if (arch === 'flow') {
    // tactile speed notch clipped into the right rim so the circle reads as motion, not a coin
    b.rect(21, 10, 2, 4, null);
    b.rect(20, 11, 1, 2, P.soil);
    b.set(20, 11, P.innerLo);
  }
  if (arch === 'ink') {
    // punched tag eyelet near the clipped corner
    b.rect(15, 7, 2, 2, C.ink);
    b.set(15, 7, P.soil);
    b.set(16, 8, R.main);
  }
}

// ── pictogram building blocks ─────────────────────────────────────────────

function drop(b: PixBuf, cx: number, top: number, c: RGB, hi?: RGB): void {
  b.set(cx, top, c);
  b.rect(cx - 1, top + 1, 3, 1, c);
  b.rect(cx - 2, top + 2, 5, 1, c);
  b.rect(cx - 3, top + 3, 7, 2, c);
  b.rect(cx - 2, top + 5, 5, 2, c);
  b.rect(cx - 1, top + 6, 3, 1, c);
  if (hi) {
    b.set(cx - 1, top + 3, hi);
    b.set(cx - 2, top + 4, hi);
    b.set(cx + 1, top + 4, hi);
  }
}

function heart(b: PixBuf, x: number, y: number, c: RGB, hi?: RGB): void {
  const rows = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'];
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      if (row[rx] === '1') b.set(x + rx, y + ry, ry === 0 && rx === 1 && hi ? hi : c);
    }
  });
}

function plus(b: PixBuf, cx: number, cy: number, c: RGB, arm = 2): void {
  b.rect(cx - arm, cy, arm * 2 + 1, 1, c);
  b.rect(cx, cy - arm, 1, arm * 2 + 1, c);
  if (arm >= 2) b.set(cx, cy, C.paper);
}

function sparkle(b: PixBuf, cx: number, cy: number, c: RGB, r = 2): void {
  b.rect(cx - 1, cy - 1, 3, 3, c);
  b.rect(cx, cy - r, 1, r * 2 + 1, c);
  b.rect(cx - r, cy, r * 2 + 1, 1, c);
  b.set(cx, cy, C.paper);
}

function footprint(b: PixBuf, x: number, y: number, c: RGB, hi?: RGB): void {
  // sole + heel; 6×9 blocky boot print
  b.rect(x + 1, y, 4, 1, c);
  b.rect(x, y + 1, 5, 3, c);
  b.rect(x + 1, y + 4, 4, 1, c);
  b.rect(x + 1, y + 6, 4, 3, c);
  if (hi) {
    b.set(x + 1, y + 1, hi);
    b.set(x + 2, y + 1, hi);
    b.set(x + 2, y + 7, hi);
  }
}

// ── the 27 pictograms ─────────────────────────────────────────────────────

function drawSymbol(b: PixBuf, id: string): void {
  const P = C.paper; const D = C.paperDim;
  switch (id) {
    // ── FISTS ────────────────────────────────────────────────────────────
    case 'heavy_line': {
      // forged barbell: heavy bone-iron weights on a straight bar
      const c = C.orange; const hi = C.goldHi;
      b.rect(5, 11, 14, 3, P);
      b.rect(5, 11, 14, 1, hi);
      b.rect(5, 13, 14, 1, C.boneDark);
      b.rect(4, 7, 4, 11, c); b.rect(3, 9, 1, 7, C.orangeDark); b.rect(4, 7, 2, 1, hi); b.rect(7, 8, 1, 9, C.orangeDark);
      b.rect(16, 7, 4, 11, c); b.rect(19, 9, 1, 7, C.orangeDark); b.rect(16, 7, 2, 1, hi); b.rect(16, 8, 1, 9, C.orangeDark);
      b.rect(8, 9, 1, 7, hi); b.rect(18, 8, 1, 2, hi);
      b.rect(11, 12, 2, 1, C.ink);
      break;
    }
    case 'one_two': {
      // two punch bursts, 1 then 2
      const c = C.rose; const h = C.roseHi;
      b.rect(5, 12, 6, 5, P); b.rect(6, 11, 4, 1, P); b.rect(5, 12, 2, 2, h);
      b.rect(3, 13, 2, 3, D); b.rect(2, 14, 1, 1, D);
      b.rect(12, 7, 7, 6, c); b.rect(13, 6, 5, 1, c); b.rect(12, 7, 2, 2, h);
      b.rect(19, 8, 1, 4, C.roseDark); b.rect(20, 9, 1, 2, C.roseDark);
      b.rect(14, 12, 4, 1, C.roseDark);
      sparkle(b, 8, 9, h, 1); sparkle(b, 16, 5, C.gold, 1);
      break;
    }
    case 'echo_jab': {
      // gauntlet fist with two concentric afterimage arcs travelling right
      const c = C.orange; const h = C.goldHi;
      b.disc(7.5, 12.5, 3.2, P); b.rect(5, 11, 2, 2, h); b.rect(9, 12, 3, 2, c); b.rect(8, 15, 3, 1, D);
      const arc = (cx: number, col: RGB): void => {
        b.rect(cx, 7, 2, 2, col); b.rect(cx + 2, 9, 1, 7, col); b.rect(cx, 16, 2, 2, col);
      };
      arc(13, c); arc(17, h);
      b.rect(14, 12, 1, 2, c); b.rect(18, 12, 1, 2, h);
      break;
    }
    case 'aftershock': {
      // ground slab cracked by a shockwave ring
      const c = C.rose; const h = C.roseHi;
      b.rect(4, 17, 16, 2, P); b.rect(5, 19, 14, 1, D);
      b.set(11, 17, C.ink); b.rect(12, 18, 1, 2, C.ink); b.rect(13, 17, 1, 1, C.ink); b.set(10, 19, C.ink); b.set(15, 19, C.ink);
      b.rect(5, 12, 2, 2, c); b.rect(8, 9, 2, 2, c); b.rect(11, 8, 1, 1, c); b.rect(13, 8, 2, 2, c); b.rect(17, 11, 2, 2, c);
      b.rect(3, 14, 1, 2, h); b.rect(19, 13, 1, 2, h); b.rect(10, 6, 2, 1, h); b.rect(14, 5, 2, 1, h);
      plus(b, 8, 14, h, 1);
      break;
    }
    case 'stain': {
      // dripping stain splat with slow tick dots
      const c = C.green; const h = C.mintHi;
      b.rect(8, 13, 9, 5, c); b.rect(7, 14, 11, 3, c); b.rect(10, 12, 5, 7, c);
      b.rect(6, 15, 1, 2, c); b.rect(18, 14, 1, 2, c); b.rect(9, 11, 2, 1, c); b.rect(14, 11, 2, 1, c);
      b.rect(9, 13, 2, 2, h); b.set(14, 16, h); b.rect(11, 17, 2, 1, C.greenDark);
      b.rect(10, 7, 2, 3, P); b.rect(9, 8, 1, 1, P); b.rect(15, 5, 2, 2, P); b.set(14, 6, P);
      b.rect(7, 8, 1, 1, D); b.rect(17, 9, 1, 1, D);
      break;
    }
    case 'ricochet_ink': {
      // zig-zag bounce path ending in an ink drop
      const c = C.cyanMid; const h = C.cyan;
      b.rect(5, 15, 3, 2, P); b.rect(8, 13, 2, 2, P); b.rect(10, 10, 2, 2, P); b.rect(12, 8, 2, 2, P); b.rect(14, 10, 2, 2, P); b.rect(16, 12, 2, 2, P);
      b.rect(4, 17, 3, 1, D); b.rect(18, 14, 2, 1, D);
      drop(b, 16, 7, c, h);
      b.rect(15, 14, 4, 2, c); b.set(16, 14, h); b.set(18, 15, C.cyanDark);
      b.rect(5, 13, 2, 1, C.gold); b.rect(5, 17, 2, 1, C.gold);
      break;
    }

    // ── FLOW ─────────────────────────────────────────────────────────────
    case 'slick_steps': {
      // boot print gliding on a verdigris slick streak
      footprint(b, 7, 6, P, C.mintHi);
      const c = C.cyan;
      b.rect(14, 8, 4, 1, c); b.rect(16, 10, 4, 1, c); b.rect(13, 12, 5, 1, c);
      b.rect(5, 17, 13, 2, c); b.rect(3, 19, 8, 1, C.mint); b.rect(15, 18, 4, 1, C.mintHi);
      b.rect(5, 18, 2, 1, P); sparkle(b, 16, 6, C.mint, 1);
      break;
    }
    case 'ghost_step': {
      // hollow after-image ghost with fading tail
      const c = C.mint; const h = C.mintHi;
      b.disc(14.5, 9.5, 3.2, c);
      b.poly([[10, 12], [19, 12], [20, 18], [17, 17], [16, 20], [13, 17], [10, 18]], c);
      b.disc(14.5, 9.5, 1.7, PLATE.flow.inner);
      b.rect(14, 9, 2, 2, h); b.rect(15, 13, 2, 3, h);
      b.rect(7, 9, 2, 2, C.mintDark); b.rect(6, 13, 2, 4, C.mintDark); b.rect(4, 16, 2, 2, C.mintDark); b.rect(4, 10, 1, 2, C.cyanDark);
      break;
    }
    case 'splat_dash': {
      // circular roll arrow over a bursting paint puddle
      const c = C.cyanMid; const h = C.cyan;
      b.rect(6, 11, 3, 2, c); b.rect(8, 8, 3, 2, c); b.rect(11, 6, 4, 2, c); b.rect(15, 8, 2, 2, c);
      b.rect(15, 10, 2, 3, c); b.rect(13, 11, 2, 2, C.gold); b.rect(17, 11, 2, 2, C.gold);
      b.rect(7, 16, 10, 3, C.mint); b.rect(5, 17, 14, 1, C.mint); b.rect(9, 15, 6, 1, C.mint);
      b.rect(8, 16, 3, 1, C.mintHi); b.set(15, 18, C.mintDark); b.set(6, 18, C.mintDark);
      b.set(5, 14, P); b.rect(18, 15, 2, 2, c); b.set(4, 16, h);
      break;
    }
    case 'skyline': {
      // high jump arc over a spire skyline with a star
      const c = C.cyan; const h = C.mint;
      b.rect(4, 18, 4, 2, P); b.rect(9, 15, 4, 5, D); b.rect(14, 17, 5, 3, P);
      b.rect(10, 14, 2, 1, D); b.rect(16, 16, 1, 1, D); // little spire tips
      b.rect(7, 18, 1, 1, C.gold); b.rect(10, 17, 1, 1, C.gold); b.rect(16, 18, 1, 1, C.gold);
      b.rect(5, 11, 2, 2, h); b.rect(7, 8, 2, 2, h); b.rect(10, 6, 4, 2, h); b.rect(14, 8, 2, 2, h); b.rect(16, 11, 2, 2, h);
      b.rect(16, 12, 2, 2, C.gold); b.rect(18, 13, 1, 2, C.gold);
      sparkle(b, 12, 4, C.goldHi, 1); b.rect(5, 14, 1, 1, h);
      break;
    }
    case 'phantom_mark': {
      // reticle + ghost tail hook
      const c = C.mint; const h = C.roseHi;
      b.disc(12, 11.5, 5.4, c); b.disc(12, 11.5, 3.4, PLATE.flow.inner);
      b.disc(12, 11.5, 1.4, h);
      b.rect(11, 4, 2, 2, c); b.rect(11, 17, 2, 2, c); b.rect(5, 11, 2, 2, c); b.rect(17, 11, 2, 2, c);
      b.rect(9, 8, 2, 1, C.rose); b.rect(14, 14, 2, 1, C.rose);
      b.rect(6, 18, 4, 1, C.mintDark); b.rect(9, 19, 6, 1, C.mintDark);
      break;
    }
    case 'double_step': {
      // two footprints connected by a cycle arrow
      const c = C.mint; const h = C.mintHi;
      footprint(b, 5, 7, P, h); footprint(b, 13, 10, P, h);
      b.rect(5, 17, 2, 1, c); b.rect(7, 18, 2, 1, c); b.rect(9, 19, 4, 1, c); b.rect(13, 18, 2, 1, c); b.rect(15, 17, 2, 1, c);
      b.rect(15, 15, 2, 2, C.gold); b.rect(17, 16, 1, 2, C.gold);
      b.rect(4, 10, 1, 2, c); b.rect(3, 8, 2, 2, C.gold);
      break;
    }

    // ── INK ──────────────────────────────────────────────────────────────
    case 'overflow': {
      // tilted reliquary vial spilling rose ink, marked with a plus
      const c = C.rose; const h = C.roseHi;
      b.poly([[6, 8], [15, 6], [16, 15], [7, 17]], C.cyanMid);
      b.rect(6, 8, 9, 2, C.cyan); b.rect(7, 16, 9, 1, C.cyanDark); b.rect(8, 10, 3, 4, P);
      b.rect(15, 7, 3, 2, h); b.rect(16, 9, 3, 2, c); b.rect(17, 11, 3, 4, c); b.rect(16, 15, 3, 2, c);
      b.rect(8, 18, 11, 2, c); b.rect(6, 19, 3, 1, c);
      plus(b, 12, 12, C.ink, 1); b.set(11, 12, P); b.set(12, 11, P);
      drop(b, 5, 12, C.cyan, C.cyanHi);
      break;
    }
    case 'big_burst': {
      // expanding radial burst
      const c = C.rose; const h = C.goldHi;
      const ring: Pt[] = [[12, 4], [6, 6], [4, 12], [6, 18], [12, 20], [18, 18], [20, 12], [18, 6]];
      for (const [x, y] of ring) b.rect(x - 1, y - 1, 2, 2, C.cyan);
      b.rect(10, 9, 4, 6, h); b.rect(9, 10, 6, 4, h); b.rect(11, 8, 2, 8, c); b.rect(8, 11, 8, 2, c);
      b.rect(11, 11, 2, 2, P); b.set(11, 11, C.gold);
      break;
    }
    case 'quick_dry': {
      // wind lines drying a droplet, with clock ticks
      const c = C.cyan; const h = C.cyanHi;
      drop(b, 13, 6, c, h);
      b.rect(5, 10, 6, 2, P); b.rect(6, 14, 5, 2, P); b.rect(8, 18, 4, 2, D);
      b.rect(4, 9, 2, 1, C.mint); b.rect(5, 13, 2, 1, C.mint);
      b.rect(16, 15, 2, 2, C.gold); b.rect(17, 17, 2, 2, C.gold); b.rect(15, 18, 2, 2, C.gold);
      sparkle(b, 7, 6, C.gold, 1);
      break;
    }
    case 'steady_drip': {
      // bone hourglass with a slow, steady drip through the waist
      const c = C.cyan; const h = C.cyanHi; const r = C.rose;
      b.rect(6, 4, 12, 2, P); b.rect(6, 18, 12, 2, P);
      b.rect(7, 6, 2, 2, D); b.rect(9, 8, 2, 2, D); b.rect(11, 9, 2, 2, h);
      b.rect(13, 8, 2, 2, D); b.rect(15, 6, 2, 2, D);
      b.rect(13, 10, 2, 2, D); b.rect(12, 10, 1, 2, h); b.rect(9, 12, 2, 2, D);
      b.rect(7, 16, 2, 2, D); b.rect(15, 16, 2, 2, D);
      b.rect(8, 7, 8, 1, c); b.rect(9, 8, 6, 1, c);
      b.rect(8, 17, 8, 1, c); b.rect(10, 16, 4, 1, c);
      drop(b, 12, 11, r, C.roseHi);
      b.rect(4, 9, 2, 2, c); b.rect(4, 13, 2, 2, c); b.rect(18, 11, 2, 2, c);
      break;
    }
    case 'vampiric_ink': {
      // fanged rose ink drop with a small bone plus
      const c = C.rose; const h = C.roseHi;
      drop(b, 11, 5, c, h);
      b.rect(11, 7, 1, 5, C.roseDark);
      b.rect(8, 10, 2, 2, P); b.rect(8, 12, 1, 1, P); b.rect(13, 10, 2, 2, P); b.rect(14, 12, 1, 1, P);
      b.rect(10, 12, 3, 1, C.ink);
      plus(b, 16, 9, C.cyan, 2); b.set(16, 9, P);
      b.rect(6, 17, 4, 1, C.cyanDark); b.rect(14, 17, 4, 1, C.cyanDark);
      break;
    }
    case 'lingering_color': {
      // rose paint pool with rising colour droplets
      const c = C.cyanMid; const h = C.cyan; const r = C.rose;
      b.rect(8, 15, 9, 4, r); b.rect(6, 16, 13, 2, r); b.rect(7, 17, 13, 1, C.roseDark);
      b.rect(9, 14, 5, 1, r); b.rect(8, 16, 3, 1, C.roseHi); b.rect(16, 17, 2, 1, C.roseDark);
      b.rect(6, 9, 2, 2, h); b.rect(9, 11, 2, 2, c); b.rect(12, 7, 2, 2, C.gold); b.rect(15, 10, 2, 2, c); b.rect(18, 8, 2, 2, h);
      b.rect(8, 6, 1, 2, D); b.rect(16, 5, 1, 2, D);
      break;
    }
    case 'chromatic_echo': {
      // bone prism splitting a gold beam into three coloured bolts
      const tri: Pt[] = [[8, 7], [13, 17], [4, 17]];
      b.poly(tri, P);
      b.line(8, 9, 6, 16, 1.0, D); b.line(11, 16, 7, 16, 1.0, C.cyan); b.line(9, 12, 7, 16, 1.0, C.rose);
      // incoming gold beam
      b.rect(4, 10, 2, 1, C.goldDark); b.rect(4, 11, 4, 2, C.gold); b.rect(6, 11, 2, 1, C.goldHi);
      // prism glint
      b.set(8, 11, C.paper); b.set(9, 13, D);
      // three outgoing bolts (rose / gold / cyan) kept inside the frame
      b.rect(13, 8, 4, 2, C.rose); b.set(16, 8, C.roseHi); b.set(17, 9, C.roseHi);
      b.rect(14, 12, 4, 2, C.gold); b.set(17, 12, C.goldHi); b.set(18, 13, C.goldHi);
      b.rect(13, 15, 4, 2, C.cyan); b.set(16, 15, C.cyanHi); b.set(17, 16, C.cyanHi);
      break;
    }

    // ── GRIT ─────────────────────────────────────────────────────────────
    case 'thick_skin': {
      // armoured heart: bone-rimmed heart with a gold plate band
      heart(b, 5, 7, C.ink);
      heart(b, 6, 8, C.red, C.roseHi);
      b.rect(8, 11, 8, 2, C.gold); b.rect(11, 10, 2, 2, C.goldHi); b.set(9, 12, C.goldHi);
      b.rect(6, 8, 2, 2, C.roseHi); b.rect(12, 8, 2, 1, C.roseHi);
      plus(b, 16, 6, P, 1); b.set(16, 6, C.gold);
      break;
    }
    case 'fresh_coat': {
      // bone-handled paint roller laying a fresh verdigris stripe, with a rose heal plus
      const c = C.cyan; const h = C.cyanHi;
      b.rect(5, 6, 11, 5, P); b.rect(6, 7, 9, 3, c); b.rect(6, 7, 3, 1, h);
      b.rect(14, 8, 3, 2, D); b.rect(16, 9, 2, 4, D); b.rect(15, 13, 3, 2, P);
      b.rect(4, 17, 15, 2, c); b.rect(6, 19, 11, 1, C.cyanDark); b.rect(7, 17, 4, 1, h);
      plus(b, 17, 7, C.rose, 2); b.set(17, 7, C.roseHi);
      break;
    }
    case 'paint_blood': {
      // thorned blood drop: retaliation
      const c = C.red; const h = C.roseHi;
      // bone thorn arms (kept inside the shield taper)
      b.rect(5, 9, 4, 2, P); b.rect(4, 8, 2, 1, P); b.rect(5, 11, 2, 1, P); b.set(4, 10, D);
      b.rect(15, 9, 4, 2, P); b.rect(18, 8, 2, 1, P); b.rect(17, 11, 2, 1, P); b.set(19, 10, D);
      // droplet
      drop(b, 12, 5, c, h);
      b.rect(12, 7, 1, 4, C.roseDark); b.set(13, 11, C.roseDark); b.rect(11, 13, 2, 1, C.roseDark);
      b.set(11, 6, h); b.rect(10, 8, 2, 1, h);
      // small barbs
      b.rect(8, 13, 2, 1, P); b.rect(14, 13, 2, 1, P);
      break;
    }
    case 'second_wind': {
      // rising verdigris wind spiral holding a small rose heart
      const c = C.mint; const h = C.mintHi;
      b.rect(5, 16, 10, 2, c); b.rect(7, 18, 9, 1, D); b.rect(8, 13, 8, 2, P);
      b.rect(14, 11, 3, 2, P); b.rect(16, 8, 2, 3, P); b.rect(15, 6, 2, 2, h);
      b.rect(4, 15, 2, 2, c); b.rect(19, 7, 2, 2, C.cyan);
      heart(b, 12, 13, C.rose, C.roseHi);
      sparkle(b, 6, 8, C.gold, 1); sparkle(b, 20, 14, C.goldHi, 1);
      break;
    }
    case 'last_stroke': {
      // bone-and-ember paintbrush with a last spark, over a nearly-empty blood HP bar
      b.rect(6, 5, 11, 2, C.ink); b.rect(7, 5, 3, 2, C.red); b.rect(7, 5, 1, 1, C.roseHi); b.set(9, 6, C.ink);
      b.set(16, 5, D); b.set(17, 5, D);
      b.line(16, 9, 12, 13, 2.2, C.cyanMid); // handle
      b.rect(16, 8, 2, 2, P); // end cap
      b.line(12, 13, 10, 15, 2.6, C.gold); // ferrule
      b.line(10, 15, 9, 17, 3.0, C.rose); // bristles
      b.set(10, 16, C.roseHi); b.set(12, 13, C.goldHi);
      sparkle(b, 6, 10, C.goldHi, 1); b.set(5, 9, C.gold);
      break;
    }
    case 'tough_hide': {
      // heavy bone-and-gold plated shield with rivets and a central ridge
      const c = C.gold; const h = C.goldHi;
      b.poly([[6, 6], [12, 4], [18, 6], [18, 12], [12, 19], [6, 12]], P);
      b.poly([[7.5, 8], [12, 6.5], [16.5, 8], [16.5, 11.8], [12, 17], [7.5, 11.8]], c);
      b.rect(11, 7, 2, 9, C.goldDark); b.rect(11, 8, 1, 7, h);
      b.rect(8, 9, 2, 2, C.ink); b.rect(14, 9, 2, 2, C.ink);
      b.rect(8, 12, 2, 2, C.ink); b.rect(14, 12, 2, 2, C.ink);
      b.rect(6, 6, 12, 1, D); b.set(18, 12, P);
      break;
    }
    case 'ember_ward': {
      // ember flame held inside a warded ring with rising sparks
      const c = C.orange; const h = C.goldHi;
      b.rect(5, 8, 2, 2, C.gold); b.rect(4, 10, 1, 4, C.gold); b.rect(5, 15, 2, 2, C.gold);
      b.rect(17, 8, 2, 2, C.gold); b.rect(19, 10, 1, 4, C.gold); b.rect(17, 15, 2, 2, C.gold);
      b.rect(11, 6, 2, 3, c); b.rect(10, 8, 4, 4, c); b.rect(9, 11, 6, 5, c); b.rect(10, 16, 4, 2, c);
      b.rect(8, 13, 8, 3, c); b.rect(9, 11, 2, 3, h); b.rect(11, 9, 1, 3, h);
      b.rect(11, 13, 2, 3, P); b.rect(12, 12, 1, 1, P);
      b.rect(13, 16, 2, 1, C.orangeDark);
      sparkle(b, 16, 6, h, 1); b.set(7, 7, C.goldHi); b.set(18, 16, C.gold);
      break;
    }
    case 'grave_tithe': {
      // arched tombstone with an engraved cross beneath a blood-rose tithe drop
      const c = C.paper; const h = C.goldHi;
      b.rect(8, 8, 8, 2, c); b.rect(7, 10, 10, 8, c); b.rect(6, 16, 12, 2, C.paperDim);
      b.rect(7, 10, 1, 6, P); b.rect(15, 10, 2, 8, C.paperDim);
      b.rect(11, 10, 2, 6, C.ink); b.rect(9, 12, 6, 2, C.ink);
      b.rect(11, 4, 2, 2, C.rose); b.rect(10, 6, 4, 2, C.roseHi); b.set(11, 5, C.roseHi);
      b.rect(4, 18, 4, 1, h); b.rect(16, 18, 4, 1, h); b.rect(5, 17, 2, 1, C.gold);
      b.set(18, 17, C.gold);
      break;
    }
    default:
      // Unknown id fallback: a plain question-mark diamond of bone
      b.rect(10, 8, 4, 2, P); b.rect(13, 10, 2, 2, P); b.rect(11, 12, 3, 2, P); b.rect(11, 16, 2, 2, P);
      break;
  }
}

const cache = new Map<string, PixBuf>();

/** Render one 24×24 logical-pixel Ink Tag reliquary seal. */
export function drawTagIcon(id: string): PixBuf {
  const hit = cache.get(id);
  if (hit) return hit;
  const def = TAG_BY_ID[id];
  const b = new PixBuf(TAG_ICON_SIZE, TAG_ICON_SIZE);
  const arch: Archetype = def?.archetype ?? 'ink';
  const rarity: Rarity = def?.rarity ?? 'common';
  drawPlate(b, arch, rarity);
  const plate = new Uint8ClampedArray(b.d);
  const inner = shapeMask(arch, PLATE_IN);
  drawSymbol(b, id);
  // keep the forged rarity frame pristine: pictograms are engraved inside the inner plate only
  for (let y = 0; y < TAG_ICON_SIZE; y++) {
    for (let x = 0; x < TAG_ICON_SIZE; x++) {
      if (inner[y * TAG_ICON_SIZE + x]) continue;
      const i = (y * TAG_ICON_SIZE + x) * 4;
      b.d[i] = plate[i]!; b.d[i + 1] = plate[i + 1]!; b.d[i + 2] = plate[i + 2]!; b.d[i + 3] = plate[i + 3]!;
    }
  }
  b.outline(C.ink);
  cache.set(id, b);
  return b;
}

const urlCache = new Map<string, string>();

/** Crisp PNG data URL at integer scale (2× = 48 px for cards, 1× = 24 px for chips). */
export function tagIconDataUrl(id: string, scale = 2): string {
  const key = `${id}@${scale}`;
  const hit = urlCache.get(key);
  if (hit) return hit;
  const url = drawTagIcon(id).toCanvas(scale).toDataURL('image/png');
  urlCache.set(key, url);
  return url;
}

/** Contact-sheet helper. */
export function allTagIconIds(): string[] {
  return Object.keys(TAG_BY_ID);
}
