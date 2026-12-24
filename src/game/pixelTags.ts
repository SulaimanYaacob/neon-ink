/**
 * 25 hand-built Ink Tag pictograms (24×24 logical pixels, exported at integer scales).
 * Design system:
 *  - Every tag is a "paint seal": 2 px rarity border, dark archetype plate, 1 px ink outline.
 *  - Outer plate shape identifies the archetype at a glance:
 *      FISTS = chamfered octagon, FLOW = circle, INK = clipped tag plate, GRIT = shield.
 *  - The pictogram inside is unique to the tag and describes its rule, not its name letters.
 *  - Flat 3–5 colour palettes, no gradients, silhouette-first shapes readable at 1×.
 */
import { PixBuf, hex, type RGB } from './pixelCore';
import { TAG_BY_ID, type Archetype, type Rarity } from './data';

export const TAG_ICON_SIZE = 24;

const C = {
  ink: hex('#080c17'),
  paper: hex('#f1ece2'),
  paperDim: hex('#b8b3ad'),
  cyan: hex('#9ce6ff'),
  cyanHi: hex('#e4f8ff'),
  cyanMid: hex('#58d7ee'),
  cyanDark: hex('#2b6f86'),
  rose: hex('#eb9cb5'),
  roseHi: hex('#ffd2df'),
  roseDark: hex('#8b4560'),
  gold: hex('#f2d79a'),
  goldHi: hex('#fff2c6'),
  goldDark: hex('#8f6b34'),
  orange: hex('#f0b784'),
  orangeDark: hex('#99582f'),
  mint: hex('#a8dcc4'),
  mintHi: hex('#e0fff1'),
  mintDark: hex('#3a7d72'),
  violet: hex('#b3bfe6'),
  violetDark: hex('#5b4a88'),
  green: hex('#75d58d'),
  greenDark: hex('#2e6c50'),
  red: hex('#e88a96'),
};

const PLATE: Record<Archetype, { outer: RGB; inner: RGB; innerHi: RGB; line: RGB }> = {
  fists: { outer: hex('#1a1220'), inner: hex('#3b2438'), innerHi: hex('#573552'), line: C.orange },
  flow: { outer: hex('#0e1c22'), inner: hex('#183b40'), innerHi: hex('#2a5a5c'), line: C.mint },
  ink: { outer: hex('#10162a'), inner: hex('#222a52'), innerHi: hex('#343f73'), line: C.rose },
  grit: { outer: hex('#1c1a12'), inner: hex('#3b3524'), innerHi: hex('#5a5134'), line: C.gold },
};

const RARITY: Record<Rarity, RGB> = { common: C.cyan, rare: C.gold, epic: C.rose };

type Pt = [number, number];

const OUTER: Record<Archetype, (b: PixBuf, c: RGB) => void> = {
  fists: (b, c) => b.poly([[7.5, 1.8], [16.5, 1.8], [22.2, 7.2], [22.2, 16.8], [16.5, 22.2], [7.5, 22.2], [1.8, 16.8], [1.8, 7.2]], c),
  flow: (b, c) => b.disc(12, 12, 10.4, c),
  ink: (b, c) => b.poly([[4.2, 1.8], [15.2, 1.8], [22.2, 8.8], [22.2, 19.6], [18.6, 22.2], [4.2, 22.2], [1.8, 19.6], [1.8, 4.4]], c),
  grit: (b, c) => b.poly([[2.8, 1.8], [21.2, 1.8], [21.2, 11.6], [12, 22.4], [2.8, 11.6]], c),
};

function scale(pts: Pt[], k: number): Pt[] {
  return pts.map(([x, y]) => [12 + (x - 12) * k, 12 + (y - 12) * k]);
}

function drawPlate(b: PixBuf, arch: Archetype, rarity: Rarity): void {
  const p = PLATE[arch];
  const r = RARITY[rarity];
  // outer ink edge first, then rarity border, then dark inner plate
  if (arch === 'fists') {
    b.poly(scale([[7.5, 1.8], [16.5, 1.8], [22.2, 7.2], [22.2, 16.8], [16.5, 22.2], [7.5, 22.2], [1.8, 16.8], [1.8, 7.2]], 1.0), p.outer);
    b.poly(scale([[7.5, 1.8], [16.5, 1.8], [22.2, 7.2], [22.2, 16.8], [16.5, 22.2], [7.5, 22.2], [1.8, 16.8], [1.8, 7.2]], 0.93), r);
    b.poly(scale([[7.5, 1.8], [16.5, 1.8], [22.2, 7.2], [22.2, 16.8], [16.5, 22.2], [7.5, 22.2], [1.8, 16.8], [1.8, 7.2]], 0.82), p.inner);
    b.line(6, 5, 14, 5, 1.0, p.innerHi);
  } else if (arch === 'flow') {
    b.disc(12, 12, 10.5, r);
    b.disc(12, 12, 9.3, p.inner);
    // small speed notch makes the circular seal read as motion, not a badge
    b.rect(21, 11, 2, 3, p.inner);
    b.rect(21, 11, 2, 1, p.innerHi);
  } else if (arch === 'ink') {
    b.poly([[4.2, 1.8], [15.2, 1.8], [22.2, 8.8], [22.2, 19.6], [18.6, 22.2], [4.2, 22.2], [1.8, 19.6], [1.8, 4.4]], r);
    b.poly([[4.8, 2.9], [14.8, 2.9], [21.1, 9.1], [21.1, 19.2], [18.1, 21.1], [4.7, 21.1], [2.9, 18.9], [2.9, 4.8]], p.inner);
    b.line(5, 5, 12, 5, 1.0, p.innerHi);
    // punched tag eyelet near the clipped corner
    b.rect(17, 6, 2, 2, p.outer);
    b.set(17, 6, r);
  } else {
    b.poly([[2.8, 1.8], [21.2, 1.8], [21.2, 11.6], [12, 22.4], [2.8, 11.6]], r);
    b.poly([[4.3, 3.3], [19.7, 3.3], [19.7, 11.2], [12, 20.0], [4.3, 11.2]], p.inner);
    b.line(6, 5, 14, 5, 1.0, p.innerHi);
  }
  // rivets at the shoulders for a crisp, tactile seal
  const rv = rarity === 'common' ? p.line : r;
  void rv;
  void OUTER;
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

// ── the 25 pictograms ─────────────────────────────────────────────────────

function drawSymbol(b: PixBuf, id: string): void {
  const P = C.paper; const D = C.paperDim;
  switch (id) {
    // ── FISTS ────────────────────────────────────────────────────────────
    case 'heavy_line': {
      // barbell: heavy weight on a straight line
      const c = C.orange; const hi = C.goldHi;
      b.rect(5, 11, 14, 3, P);
      b.rect(5, 11, 14, 1, hi);
      b.rect(4, 7, 4, 11, c); b.rect(3, 9, 1, 7, c); b.rect(4, 7, 2, 1, hi); b.rect(8, 9, 1, 7, C.orangeDark);
      b.rect(16, 7, 4, 11, c); b.rect(20, 9, 1, 7, c); b.rect(16, 7, 2, 1, hi); b.rect(15, 9, 1, 7, C.orangeDark);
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
      // fist with two concentric afterimage arcs travelling right
      const c = C.orange; const h = C.goldHi;
      b.disc(7.5, 12.5, 3.2, P); b.rect(5, 11, 2, 2, h); b.rect(9, 12, 3, 2, c);
      // echo arcs
      const arc = (cx: number, r: number, col: RGB): void => {
        b.rect(cx, 7, 2, 2, col); b.rect(cx + 2, 9, 1, 7, col); b.rect(cx, 16, 2, 2, col);
      };
      arc(13, 1, c); arc(17, 1, h);
      // echo inner dots
      b.rect(14, 12, 1, 2, c); b.rect(18, 12, 1, 2, h);
      break;
    }
    case 'aftershock': {
      // ground slab cracked by a shockwave ring
      const c = C.rose; const h = C.roseHi;
      b.rect(4, 17, 16, 2, P); b.rect(5, 19, 14, 1, D);
      b.set(11, 17, C.ink); b.rect(12, 18, 1, 2, C.ink); b.rect(13, 17, 1, 1, C.ink); b.set(10, 19, C.ink); b.set(15, 19, C.ink);
      // rising shock arcs
      b.rect(5, 12, 2, 2, c); b.rect(8, 9, 2, 2, c); b.rect(11, 8, 1, 1, c); b.rect(13, 8, 2, 2, c); b.rect(17, 11, 2, 2, c);
      b.rect(3, 14, 1, 2, h); b.rect(19, 13, 1, 2, h); b.rect(10, 6, 2, 1, h); b.rect(14, 5, 2, 1, h);
      plus(b, 8, 14, h, 1);
      break;
    }
    case 'stain': {
      // dripping splat with a slow tick clock dot
      const c = C.green; const h = C.mintHi;
      b.rect(8, 13, 9, 5, c); b.rect(7, 14, 11, 3, c); b.rect(10, 12, 5, 7, c);
      b.rect(6, 15, 1, 2, c); b.rect(18, 14, 1, 2, c); b.rect(9, 11, 2, 1, c); b.rect(14, 11, 2, 1, c);
      b.rect(9, 13, 2, 2, h); b.set(14, 16, h); b.rect(11, 17, 2, 1, C.greenDark);
      // falling drops
      b.rect(10, 7, 2, 3, P); b.rect(9, 8, 1, 1, P); b.rect(15, 5, 2, 2, P); b.set(14, 6, P);
      b.rect(7, 8, 1, 1, D); b.rect(17, 9, 1, 1, D);
      break;
    }
    case 'ricochet_ink': {
      // zig-zag bounce path ending in an ink drop
      const c = C.cyanMid; const h = C.cyan;
      b.rect(5, 15, 3, 2, P); b.rect(8, 13, 2, 2, P); b.rect(10, 10, 2, 2, P); b.rect(12, 8, 2, 2, P); b.rect(14, 10, 2, 2, P); b.rect(16, 12, 2, 2, P);
      b.rect(4, 17, 3, 1, D); b.rect(18, 14, 2, 1, D);
      drop(b, 17, 7, c, h); // drop hanging above the last bounce? moved down for clarity
      b.rect(15, 14, 4, 2, c); b.set(16, 14, h); b.set(18, 15, C.cyanDark);
      // arrow head
      b.rect(5, 13, 2, 1, C.gold); b.rect(5, 17, 2, 1, C.gold);
      break;
    }

    // ── FLOW ─────────────────────────────────────────────────────────────
    case 'slick_steps': {
      // boot print gliding on a slick streak
      footprint(b, 7, 6, P, C.mintHi);
      const c = C.cyan;
      b.rect(14, 8, 4, 1, c); b.rect(16, 10, 4, 1, c); b.rect(13, 12, 5, 1, c);
      b.rect(5, 17, 13, 2, c); b.rect(3, 19, 8, 1, C.mint); b.rect(15, 18, 4, 1, C.mintHi);
      b.rect(4, 18, 2, 1, P); sparkle(b, 16, 6, C.mint, 1);
      break;
    }
    case 'ghost_step': {
      // hollow after-image ghost with fading tail
      const c = C.mint; const h = C.mintHi;
      b.disc(14.5, 9.5, 3.2, c);
      b.poly([[10, 12], [19, 12], [20, 18], [17, 17], [16, 20], [13, 17], [10, 18]], c);
      b.disc(14.5, 9.5, 1.7, PLATE.flow.inner);
      b.rect(14, 9, 2, 2, h); b.rect(15, 13, 2, 3, h);
      // fading left echoes
      b.rect(7, 9, 2, 2, C.mintDark); b.rect(6, 13, 2, 4, C.mintDark); b.rect(4, 16, 2, 2, C.mintDark); b.rect(3, 10, 1, 2, C.cyanDark);
      break;
    }
    case 'splat_dash': {
      // circular roll arrow over a bursting paint puddle
      const c = C.cyanMid; const h = C.cyan;
      b.rect(6, 11, 3, 2, c); b.rect(8, 8, 3, 2, c); b.rect(11, 6, 4, 2, c); b.rect(15, 8, 2, 2, c);
      // arrow head pointing back down
      b.rect(15, 10, 2, 3, c); b.rect(13, 11, 2, 2, C.gold); b.rect(17, 11, 2, 2, C.gold);
      // puddle
      b.rect(7, 16, 10, 3, C.mint); b.rect(5, 17, 14, 1, C.mint); b.rect(9, 15, 6, 1, C.mint);
      b.rect(8, 16, 3, 1, C.mintHi); b.set(15, 18, C.mintDark); b.set(6, 18, C.mintDark);
      // splat droplets
      b.set(5, 14, P); b.rect(18, 15, 2, 2, c); b.set(4, 16, h);
      break;
    }
    case 'skyline': {
      // high jump arc over a peak with a star
      const c = C.cyan; const h = C.mint;
      b.rect(4, 18, 4, 2, P); b.rect(9, 15, 4, 5, D); b.rect(14, 17, 5, 3, P); // skyline blocks
      b.rect(7, 18, 1, 1, C.gold); b.rect(10, 17, 1, 1, C.gold); b.rect(16, 18, 1, 1, C.gold);
      // jump arc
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
      // ghost trail
      b.rect(6, 18, 4, 1, C.mintDark); b.rect(9, 19, 6, 1, C.mintDark);
      break;
    }
    case 'double_step': {
      // two footprints connected by an infinity/cycle arrow
      const c = C.mint; const h = C.mintHi;
      footprint(b, 5, 7, P, h); footprint(b, 13, 10, P, h);
      b.rect(5, 17, 2, 1, c); b.rect(7, 18, 2, 1, c); b.rect(9, 19, 4, 1, c); b.rect(13, 18, 2, 1, c); b.rect(15, 17, 2, 1, c);
      b.rect(15, 15, 2, 2, C.gold); b.rect(17, 16, 1, 2, C.gold);
      b.rect(4, 10, 1, 2, c); b.rect(3, 8, 2, 2, C.gold);
      break;
    }

    // ── INK ──────────────────────────────────────────────────────────────
    case 'overflow': {
      // tilted paint can spilling over with a plus sign
      const c = C.rose; const h = C.roseHi;
      b.poly([[6, 8], [15, 6], [16, 15], [7, 17]], C.cyanMid);
      b.rect(6, 8, 9, 2, C.cyan); b.rect(7, 16, 9, 1, C.cyanDark); b.rect(8, 10, 3, 4, C.paper);
      // rim highlight + overflow
      b.rect(15, 7, 3, 2, h); b.rect(16, 9, 3, 2, c); b.rect(17, 11, 3, 4, c); b.rect(16, 15, 3, 2, c);
      b.rect(8, 18, 11, 2, c); b.rect(6, 20, 8, 1, c);
      plus(b, 12, 12, C.ink, 1); b.set(11, 12, C.paper); b.set(12, 11, C.paper);
      drop(b, 5, 12, C.cyan, C.cyanHi);
      break;
    }
    case 'big_burst': {
      // expanding radial burst
      const c = C.rose; const h = C.goldHi;
      // ring dots
      const ring: Pt[] = [[12, 4], [6, 6], [4, 12], [6, 18], [12, 20], [18, 18], [20, 12], [18, 6]];
      for (const [x, y] of ring) b.rect(x - 1, y - 1, 2, 2, C.cyan);
      // star burst
      b.rect(10, 9, 4, 6, h); b.rect(9, 10, 6, 4, h); b.rect(11, 8, 2, 8, c); b.rect(8, 11, 8, 2, c);
      b.rect(11, 11, 2, 2, C.paper); b.set(11, 11, C.gold);
      break;
    }
    case 'quick_dry': {
      // fan/wind lines drying a droplet, with clock ticks
      const c = C.cyan; const h = C.cyanHi;
      drop(b, 13, 6, c, h);
      b.rect(4, 10, 6, 2, P); b.rect(5, 14, 5, 2, P); b.rect(7, 18, 4, 2, C.paperDim);
      b.rect(3, 9, 2, 1, C.mint); b.rect(4, 13, 2, 1, C.mint);
      // clock hand ticks
      b.rect(17, 15, 2, 2, C.gold); b.rect(18, 17, 2, 2, C.gold); b.rect(15, 18, 2, 2, C.gold);
      sparkle(b, 7, 6, C.gold, 1);
      break;
    }
    case 'steady_drip': {
      // hourglass with a slow, steady drip through the waist
      const c = C.cyan; const h = C.cyanHi; const r = C.rose;
      b.rect(6, 4, 12, 2, P); b.rect(6, 18, 12, 2, P);
      b.rect(7, 6, 2, 2, C.paperDim); b.rect(9, 8, 2, 2, C.paperDim); b.rect(11, 9, 2, 2, h);
      b.rect(13, 8, 2, 2, C.paperDim); b.rect(15, 6, 2, 2, C.paperDim);
      b.rect(13, 10, 2, 2, C.paperDim); b.rect(11, 10, 2, 2, h); b.rect(9, 12, 2, 2, C.paperDim);
      b.rect(7, 16, 2, 2, C.paperDim); b.rect(15, 16, 2, 2, C.paperDim);
      // sand / paint levels
      b.rect(8, 7, 8, 1, c); b.rect(9, 8, 6, 1, c);
      b.rect(8, 17, 8, 1, c); b.rect(10, 16, 4, 1, c);
      // central falling drip (rose) + slow pulse dots
      drop(b, 12, 11, r, C.roseHi);
      b.rect(4, 9, 2, 2, c); b.rect(4, 13, 2, 2, c); b.rect(18, 11, 2, 2, c);
      break;
    }
    case 'vampiric_ink': {
      // fanged ink drop with a small blood-red plus
      const c = C.rose; const h = C.roseHi;
      drop(b, 11, 5, c, h);
      b.rect(11, 7, 1, 5, C.roseDark);
      // fangs
      b.rect(8, 10, 2, 2, P); b.rect(8, 12, 1, 1, P); b.rect(13, 10, 2, 2, P); b.rect(14, 12, 1, 1, P);
      // little mouth
      b.rect(10, 12, 3, 1, C.ink);
      // plus / gain
      plus(b, 17, 8, C.cyan, 2); b.set(17, 8, C.paper);
      b.rect(6, 17, 4, 1, C.cyanDark); b.rect(14, 17, 4, 1, C.cyanDark);
      break;
    }
    case 'lingering_color': {
      // paint puddle with bubbles and a 3-tick timer above
      const c = C.cyanMid; const h = C.cyan; const r = C.rose;
      b.rect(8, 15, 9, 4, r); b.rect(6, 16, 13, 2, r); b.rect(5, 17, 15, 1, C.roseDark);
      b.rect(9, 14, 5, 1, r); b.rect(8, 16, 3, 1, C.roseHi); b.rect(15, 17, 2, 1, C.roseDark);
      // rising droplets / ticking gems
      b.rect(6, 9, 2, 2, h); b.rect(9, 11, 2, 2, c); b.rect(12, 7, 2, 2, C.gold); b.rect(15, 10, 2, 2, c); b.rect(18, 8, 2, 2, h);
      b.rect(8, 6, 1, 2, D); b.rect(16, 5, 1, 2, D);
      break;
    }
    case 'chromatic_echo': {
      // prism firing three coloured bolts
      const tri: Pt[] = [[8, 7], [14, 17], [3, 17]];
      b.poly(tri, P);
      b.line(8, 9, 4, 15, 1.0, C.paperDim); b.line(12, 16, 5, 16, 1.0, C.cyan); b.line(10, 12, 7, 16, 1.0, C.rose);
      // incoming beam
      b.rect(2, 11, 4, 2, C.gold); b.rect(5, 10, 2, 2, C.gold); b.rect(7, 12, 2, 2, C.goldHi);
      // three outgoing bolts
      b.rect(15, 5, 4, 2, C.rose); b.rect(19, 4, 1, 1, C.roseHi); b.rect(15, 9, 5, 2, C.gold); b.rect(15, 13, 4, 2, C.cyan); b.rect(19, 14, 1, 1, C.cyan);
      b.rect(12, 10, 2, 2, C.paper); b.set(15, 8, C.goldHi);
      break;
    }

    // ── GRIT ─────────────────────────────────────────────────────────────
    case 'thick_skin': {
      // armoured heart: thick outline + plate band
      heart(b, 5, 7, C.ink);
      heart(b, 6, 8, C.red, C.roseHi);
      b.rect(8, 11, 8, 2, C.gold); b.rect(11, 10, 2, 2, C.goldHi); b.set(9, 12, C.goldHi);
      b.rect(6, 8, 2, 2, C.roseHi); b.rect(12, 8, 2, 1, C.roseHi);
      plus(b, 16, 6, C.paper, 1); b.set(16, 6, C.gold);
      break;
    }
    case 'fresh_coat': {
      // paint roller laying a fresh stripe, with a heal plus
      const c = C.cyan; const h = C.cyanHi;
      b.rect(5, 6, 11, 5, P); b.rect(6, 7, 9, 3, c); b.rect(6, 7, 3, 1, h);
      b.rect(14, 8, 3, 2, D); b.rect(16, 9, 2, 5, D); b.rect(15, 14, 3, 2, C.paper);
      // fresh paint stroke below
      b.rect(4, 18, 15, 2, c); b.rect(6, 20, 11, 1, C.cyanDark); b.rect(7, 18, 4, 1, h);
      plus(b, 17, 7, C.rose, 2); b.set(17, 7, C.roseHi);
      break;
    }
    case 'paint_blood': {
      // thorny blood drop: retaliation
      const c = C.red; const h = C.roseHi;
      drop(b, 12, 8, c, h);
      // thorns
      b.rect(6, 10, 4, 2, C.paper); b.rect(4, 10, 2, 1, P); b.rect(3, 9, 1, 3, C.paper); b.rect(12, 9, 2, 1, P);
      b.rect(14, 11, 4, 2, P); b.rect(18, 10, 1, 3, P); b.rect(19, 11, 1, 1, P);
      b.rect(7, 14, 3, 2, P); b.rect(5, 15, 2, 1, P); b.rect(15, 15, 3, 2, P); b.rect(18, 16, 1, 1, P);
      b.rect(10, 16, 4, 1, C.roseDark); b.rect(11, 9, 2, 2, C.paper);
      break;
    }
    case 'second_wind': {
      // rising wind spiral holding a small heart
      const c = C.mint; const h = C.mintHi;
      b.rect(5, 16, 10, 2, c); b.rect(7, 18, 9, 1, C.paperDim); b.rect(8, 13, 8, 2, P);
      b.rect(14, 11, 3, 2, P); b.rect(16, 8, 2, 3, P); b.rect(15, 6, 2, 2, h);
      b.rect(4, 15, 2, 2, c); b.rect(19, 7, 2, 2, C.cyan);
      heart(b, 12, 13, C.rose, C.roseHi);
      sparkle(b, 6, 8, C.gold, 1); sparkle(b, 20, 14, C.goldHi, 1);
      break;
    }
    case 'last_stroke': {
      // paintbrush with one last spark at the tip, over a nearly-empty HP bar
      const c = C.gold; const h = C.paper;
      b.line(16, 6, 10, 12, 2.4, C.cyanMid); // handle
      b.rect(16, 5, 3, 3, C.paper); // end cap
      b.line(10, 12, 7, 15, 3.2, C.gold); // ferrule
      b.line(7, 15, 4, 17, 3.6, C.rose); // bristles
      b.set(4, 17, C.roseHi); b.set(6, 16, C.goldDark);
      // last spark
      sparkle(b, 5, 9, C.goldHi, 1); b.set(3, 8, C.gold);
      // nearly-empty HP bar
      b.rect(7, 20, 12, 2, C.ink); b.rect(8, 20, 3, 2, C.red); b.rect(8, 20, 1, 1, C.roseHi);
      break;
    }
    case 'tough_hide': {
      // heavy plated shield with rivets and a central ridge
      const c = C.gold; const h = C.goldHi;
      b.poly([[6, 6], [12, 4], [18, 6], [18, 12], [12, 19], [6, 12]], C.paper);
      b.poly([[7.5, 8], [12, 6.5], [16.5, 8], [16.5, 11.8], [12, 17], [7.5, 11.8]], c);
      b.rect(11, 7, 2, 9, C.goldDark); b.rect(11, 8, 1, 7, h);
      b.rect(8, 9, 2, 2, C.ink); b.rect(14, 9, 2, 2, C.ink);
      b.rect(8, 12, 2, 2, C.ink); b.rect(14, 12, 2, 2, C.ink);
      // inner thick border
      b.rect(6, 6, 12, 1, C.paperDim); b.set(18, 12, C.paper);
      break;
    }
    default:
      // Unknown id fallback: a plain question-mark diamond
      b.rect(10, 8, 4, 2, P); b.rect(13, 10, 2, 2, P); b.rect(11, 12, 3, 2, P); b.rect(11, 16, 2, 2, P);
      break;
  }
}

const cache = new Map<string, PixBuf>();

/** Render one 24×24 logical-pixel Ink Tag seal. */
export function drawTagIcon(id: string): PixBuf {
  const hit = cache.get(id);
  if (hit) return hit;
  const def = TAG_BY_ID[id];
  const b = new PixBuf(TAG_ICON_SIZE, TAG_ICON_SIZE);
  const arch: Archetype = def?.archetype ?? 'ink';
  const rarity: Rarity = def?.rarity ?? 'common';
  drawPlate(b, arch, rarity);
  drawSymbol(b, id);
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
