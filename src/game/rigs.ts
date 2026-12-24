/**
 * Code-drawn character rig textures — LF2-simple silhouettes for NEON INK.
 *
 * Every fighter is built from a small set of flat, iconic shapes:
 * head/hair, torso, two arms, two legs and at most one signature prop.
 * No gradients, no micro-detail, one consistent ink outline.
 */
import type Phaser from 'phaser';
import type { EntityKind } from './combat';

export type RigPartName = 'armUpper' | 'armLower' | 'legUpper' | 'legLower' | 'torso' | 'head' | 'accessory' | 'back' | 'weapon';

export interface RigMeta {
  armUpper: number;
  armLower: number;
  legUpper: number;
  legLower: number;
  torsoH: number;
  armW: number;
  legW: number;
  shoulderDrop: number;
  headSize: number;
}

export const RIG_META: Record<EntityKind, RigMeta> = {
  rin: { armUpper: 23, armLower: 24, legUpper: 24, legLower: 26, torsoH: 42, armW: 15, legW: 18, shoulderDrop: 7, headSize: 34 },
  dull: { armUpper: 24, armLower: 23, legUpper: 22, legLower: 24, torsoH: 44, armW: 19, legW: 21, shoulderDrop: 8, headSize: 36 },
  rusher: { armUpper: 22, armLower: 23, legUpper: 24, legLower: 27, torsoH: 39, armW: 14, legW: 16, shoulderDrop: 6, headSize: 31 },
  spitter: { armUpper: 26, armLower: 27, legUpper: 23, legLower: 25, torsoH: 42, armW: 14, legW: 16, shoulderDrop: 7, headSize: 33 },
  gilded: { armUpper: 25, armLower: 25, legUpper: 25, legLower: 26, torsoH: 47, armW: 22, legW: 23, shoulderDrop: 9, headSize: 38 },
  neon_rusher: { armUpper: 23, armLower: 24, legUpper: 25, legLower: 28, torsoH: 40, armW: 15, legW: 17, shoulderDrop: 6, headSize: 32 },
  curator: { armUpper: 35, armLower: 37, legUpper: 34, legLower: 34, torsoH: 62, armW: 25, legW: 28, shoulderDrop: 12, headSize: 46 },
};

export const RIG_PARTS: Record<EntityKind, RigPartName[]> = {
  rin: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head', 'accessory'],
  dull: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head'],
  rusher: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head'],
  spitter: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head', 'back'],
  gilded: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head', 'accessory'],
  neon_rusher: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head'],
  curator: ['armUpper', 'armLower', 'legUpper', 'legLower', 'torso', 'head', 'back', 'weapon'],
};

// ── colors ─────────────────────────────────────────────────────────────────

const OUT = '#080c17';
const PAPER = '#f1ece2';
const INK = '#11162a';

interface RigStyle {
  skin: string;        // visible skin on face / bare forearms
  faceDark: string;    // dark face opening inside a hood
  hair: string;        // hair or hood colour (head silhouette)
  jacket: string;      // main torso / upper sleeves
  jacketShade: string; // one flat shade tone
  forearm: string;     // forearm sleeve / skin
  hand: string;        // glove / fist colour
  pants: string;
  pantsDark: string;
  boots: string;
  sole: string;
  accent: string;      // the character's one neon accent
  visor: string;
}

const STYLES: Record<EntityKind, RigStyle> = {
  rin: {
    skin: '#efc5a4', faceDark: '#141a2c', hair: '#171b2a', jacket: '#69c9d1', jacketShade: '#357f8a',
    forearm: '#efc5a4', hand: '#ecd2a2', pants: '#1c2438', pantsDark: '#131a2b',
    boots: '#d9829d', sole: PAPER, accent: '#eb9cb5', visor: '#eb9cb5',
  },
  dull: {
    skin: '#b8c1d6', faceDark: '#111729', hair: '#4d5a79', jacket: '#4d5a79', jacketShade: '#303b56',
    forearm: '#3e4965', hand: '#2b344b', pants: '#323c56', pantsDark: '#222a40',
    boots: '#242c43', sole: '#e58fa8', accent: '#e58fa8', visor: '#e58fa8',
  },
  rusher: {
    skin: '#efc09f', faceDark: '#141a2c', hair: '#d8879f', jacket: '#d8879f', jacketShade: '#9b536a',
    forearm: '#d8879f', hand: '#ecd2a2', pants: '#1c2338', pantsDark: '#13182a',
    boots: '#ecd2a2', sole: '#9ce6ff', accent: '#9ce6ff', visor: '#9ce6ff',
  },
  spitter: {
    skin: '#d7dccd', faceDark: '#102026', hair: '#3d8782', jacket: '#3d8782', jacketShade: '#265a58',
    forearm: '#3d8782', hand: '#a8dcc4', pants: '#273247', pantsDark: '#1a2235',
    boots: '#37425a', sole: '#a8dcc4', accent: '#a8dcc4', visor: '#a8dcc4',
  },
  gilded: {
    skin: '#d9d3c4', faceDark: '#1a1830', hair: '#d6b26c', jacket: '#d6b26c', jacketShade: '#967641',
    forearm: '#d6b26c', hand: '#2b3449', pants: '#3d3550', pantsDark: '#272235',
    boots: '#2a2538', sole: '#f2d79a', accent: '#f2d79a', visor: '#eb9cb5',
  },
  neon_rusher: {
    skin: '#efc09f', faceDark: '#10162a', hair: '#9ce6ff', jacket: '#273352', jacketShade: '#151d33',
    forearm: '#273352', hand: '#9ce6ff', pants: '#1a2137', pantsDark: '#0e1424',
    boots: '#9ce6ff', sole: PAPER, accent: '#9ce6ff', visor: '#9ce6ff',
  },
  curator: {
    skin: PAPER, faceDark: '#1a132e', hair: '#4b3a6c', jacket: '#4b3a6c', jacketShade: '#2c2147',
    forearm: '#4b3a6c', hand: PAPER, pants: '#211a36', pantsDark: '#151023',
    boots: '#171126', sole: '#f2d79a', accent: '#eb9cb5', visor: '#eb9cb5',
  },
};

// ── canvas helpers ─────────────────────────────────────────────────────────

const RES = 2;
const PAD_Y = 6;
const LIMB_EXTRA = 20;
const LINE = 3.0;

type Ctx = CanvasRenderingContext2D;

function makePart(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx, w: number, h: number) => void): void {
  if (scene.textures.exists(key)) return;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * RES);
  canvas.height = Math.ceil(h * RES);
  const c = canvas.getContext('2d')!;
  c.scale(RES, RES);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  draw(c, w, h);
  scene.textures.addCanvas(key, canvas);
}

export function rigTex(kind: EntityKind, part: RigPartName): string {
  return `rig_${kind}_${part}`;
}

function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number | [number, number, number, number]): void {
  const rad = Array.isArray(r) ? r : [r, r, r, r];
  let [tl, tr, br, bl] = rad as [number, number, number, number];
  const k = Math.min(Math.abs(w) / 2, Math.abs(h) / 2);
  tl = Math.min(tl, k); tr = Math.min(tr, k); br = Math.min(br, k); bl = Math.min(bl, k);
  c.beginPath();
  c.moveTo(x + tl, y);
  c.lineTo(x + w - tr, y);
  c.quadraticCurveTo(x + w, y, x + w, y + tr);
  c.lineTo(x + w, y + h - br);
  c.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  c.lineTo(x + bl, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - bl);
  c.lineTo(x, y + tl);
  c.quadraticCurveTo(x, y, x + tl, y);
  c.closePath();
}

/** Fill the current path and give it the single shared ink outline. */
function paint(c: Ctx, fill: string): void {
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = OUT;
  c.lineWidth = LINE;
  c.stroke();
}

function circle(c: Ctx, x: number, y: number, r: number, fill: string): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  paint(c, fill);
}

function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, outline = false): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (outline) {
    c.strokeStyle = OUT;
    c.lineWidth = LINE;
    c.stroke();
  }
}

function poly(c: Ctx, pts: Array<[number, number]>, fill: string): void {
  c.beginPath();
  c.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i]![0], pts[i]![1]);
  c.closePath();
  paint(c, fill);
}

function bar(c: Ctx, x: number, y: number, w: number, h: number, fill: string): void {
  rr(c, x, y, w, h, Math.min(w, h) / 2);
  c.fillStyle = fill;
  c.fill();
}

// ── limbs ──────────────────────────────────────────────────────────────────

function drawArmUpper(scene: Phaser.Scene, kind: EntityKind, s: RigStyle, w: number, len: number): void {
  makePart(scene, rigTex(kind, 'armUpper'), w + 12, len + LIMB_EXTRA, (c, W) => {
    rr(c, W / 2 - w / 2, PAD_Y, w, len + 2, w * 0.48);
    paint(c, s.jacket);
  });
}

function drawArmLower(scene: Phaser.Scene, kind: EntityKind, s: RigStyle, w: number, len: number, fistScale = 1): void {
  const H = len + LIMB_EXTRA + 4;
  makePart(scene, rigTex(kind, 'armLower'), w + 16, H, (c, W) => {
    const cx = W / 2;
    // one simple forearm capsule + one round fist
    rr(c, cx - w / 2 + 2, PAD_Y, w - 4, len - 2, w * 0.46);
    paint(c, s.forearm);
    const fr = w * 0.56 * fistScale;
    circle(c, cx + 1, H - 12, fr, s.hand);
  });
}

function drawLegUpper(scene: Phaser.Scene, kind: EntityKind, s: RigStyle, w: number, len: number): void {
  makePart(scene, rigTex(kind, 'legUpper'), w + 12, len + LIMB_EXTRA, (c, W) => {
    rr(c, W / 2 - w / 2, PAD_Y, w, len + 4, w * 0.44);
    paint(c, s.pants);
  });
}

function drawLegLower(scene: Phaser.Scene, kind: EntityKind, s: RigStyle, w: number, len: number, bootBoost = 1): void {
  const H = len + LIMB_EXTRA + 2;
  makePart(scene, rigTex(kind, 'legLower'), w + 16, H, (c, W) => {
    const cx = W / 2;
    // shin
    rr(c, cx - w / 2 + 1, PAD_Y, w - 2, len * 0.52, w * 0.42);
    paint(c, s.pantsDark);
    // one chunky boot shape; sole is a flat colour block, not a second object
    const by = PAD_Y + len * 0.44;
    const bw = w + 4 + Math.max(0, bootBoost - 1) * 18;
    rr(c, cx - w / 2 - 2, by, bw, H - by - 4, [4, 9, 6, 6]);
    c.fillStyle = s.boots;
    c.fill();
    c.save();
    rr(c, cx - w / 2 - 2, by, bw, H - by - 4, [4, 9, 6, 6]);
    c.clip();
    c.fillStyle = s.sole;
    c.fillRect(cx - w / 2 - 2, H - 11, bw, 8);
    c.restore();
    rr(c, cx - w / 2 - 2, by, bw, H - by - 4, [4, 9, 6, 6]);
    c.strokeStyle = OUT;
    c.lineWidth = LINE;
    c.stroke();
  });
}

// ── torso ──────────────────────────────────────────────────────────────────

function drawTorso(scene: Phaser.Scene, kind: EntityKind, meta: RigMeta, s: RigStyle, opts: { belly?: number } = {}): void {
  const W = meta.legW * 2 + 62;
  const H = meta.torsoH + 26;
  makePart(scene, rigTex(kind, 'torso'), W, H, (c) => {
    const cx = W / 2;
    const top = 10;
    const bottom = H - 8;
    const torsoW = meta.legW * 2 + 14;
    const shW = torsoW * 0.56 + (opts.belly ?? 0);
    const waistW = torsoW * 0.39 + (opts.belly ?? 0) * 0.8;

    const body = (): void => {
      c.beginPath();
      c.moveTo(cx - shW + 10, top);
      c.lineTo(cx + shW - 10, top);
      c.quadraticCurveTo(cx + shW, top, cx + shW, top + 10);
      c.lineTo(cx + waistW, bottom - 6);
      c.quadraticCurveTo(cx + waistW - 4, bottom, cx + waistW - 12, bottom);
      c.lineTo(cx - waistW + 12, bottom);
      c.quadraticCurveTo(cx - waistW + 4, bottom, cx - waistW, bottom - 6);
      c.lineTo(cx - shW, top + 10);
      c.quadraticCurveTo(cx - shW, top, cx - shW + 10, top);
      c.closePath();
    };

    // flat fill
    body();
    c.fillStyle = s.jacket;
    c.fill();

    // one flat shade shape, clipped inside the torso
    c.save();
    body();
    c.clip();
    c.fillStyle = s.jacketShade;
    c.beginPath();
    c.moveTo(cx + shW * 0.28, top);
    c.lineTo(cx + shW + 4, top);
    c.lineTo(cx + shW + 4, bottom - 4);
    c.lineTo(cx + waistW * 0.18, bottom - 4);
    c.closePath();
    c.fill();
    // neon waist band
    c.fillStyle = s.accent;
    c.fillRect(cx - shW, bottom - 14, shW * 2, 6);
    c.restore();

    // shared outline
    body();
    c.strokeStyle = OUT;
    c.lineWidth = LINE;
    c.stroke();
  });
}

// ── heads ──────────────────────────────────────────────────────────────────

function drawHead(scene: Phaser.Scene, kind: EntityKind, meta: RigMeta, draw: (c: Ctx, W: number, H: number, cx: number, cy: number, r: number) => void): void {
  const W = meta.headSize + 34;
  const H = meta.headSize + 36;
  makePart(scene, rigTex(kind, 'head'), W, H, (c) => {
    draw(c, W, H, W / 2, H / 2 + 2, meta.headSize / 2);
  });
}

/** Hero / skin-faced head: hair cap + face patch + fringe + one eye. */
function heroHead(c: Ctx, cx: number, cy: number, r: number, s: RigStyle, opts: { spikes?: boolean; visor?: boolean } = {}): void {
  if (opts.spikes) {
    // two simple hair spikes behind the cap
    poly(c, [[cx - r * 0.72, cy - r * 0.58], [cx - r * 1.18, cy - r * 1.02], [cx - r * 0.24, cy - r * 0.96]], s.hair);
  }
  circle(c, cx - 1, cy - 1, r * 1.02, s.hair);
  // face patch
  ellipse(c, cx + r * 0.14, cy + r * 0.17, r * 0.78, r * 0.82, s.skin);
  // fringe
  ellipse(c, cx - r * 0.14, cy - r * 0.54, r * 0.86, r * 0.36, s.hair);
  if (opts.visor) {
    bar(c, cx + r * 0.02, cy - r * 0.1, r * 0.92, Math.max(5, r * 0.3), s.visor);
  } else {
    // single dark eye
    c.beginPath();
    c.arc(cx + r * 0.46, cy + r * 0.12, Math.max(2.2, r * 0.14), 0, Math.PI * 2);
    c.fillStyle = INK;
    c.fill();
  }
}

function hoodHead(c: Ctx, cx: number, cy: number, r: number, s: RigStyle, opts: { mask?: boolean; visor?: boolean; faceDark?: boolean } = {}): void {
  circle(c, cx - 1, cy - 1, r * 1.04, s.hair);
  if (opts.mask) {
    // pale mask with two simple eyes
    ellipse(c, cx + r * 0.1, cy + r * 0.12, r * 0.68, r * 0.8, PAPER);
    c.fillStyle = s.visor;
    c.beginPath();
    c.arc(cx + r * 0.14, cy + r * 0.02, Math.max(2.2, r * 0.14), 0, Math.PI * 2);
    c.arc(cx + r * 0.6, cy + r * 0.02, Math.max(2.2, r * 0.14), 0.35, Math.PI * 2 - 1.2);
    c.fill();
  } else {
    ellipse(c, cx + r * 0.1, cy + r * 0.12, r * 0.68, r * 0.76, opts.faceDark ? s.faceDark : s.faceDark);
    if (opts.visor !== false) {
      bar(c, cx - r * 0.02, cy - r * 0.08, r * 0.96, Math.max(5, r * 0.3), s.visor);
    }
  }
}

// ── per-character generation ───────────────────────────────────────────────

function genRin(scene: Phaser.Scene): void {
  const s = STYLES.rin; const m = RIG_META.rin;
  drawArmUpper(scene, 'rin', s, m.armW, m.armUpper);
  drawArmLower(scene, 'rin', s, m.armW, m.armLower, 1.05);
  drawLegUpper(scene, 'rin', s, m.legW, m.legUpper);
  drawLegLower(scene, 'rin', s, m.legW, m.legLower, 1.04);
  drawTorso(scene, 'rin', m, s);
  drawHead(scene, 'rin', m, (c, _W, _H, cx, cy, r) => {
    // compact bob: hair cap, face, single swept fringe, one eye
    circle(c, cx - 1, cy - 1, r * 1.02, s.hair);
    ellipse(c, cx + r * 0.16, cy + r * 0.18, r * 0.78, r * 0.82, s.skin);
    poly(c, [[cx - r * 0.9, cy - r * 0.22], [cx - r * 0.32, cy - r * 1.04], [cx + r * 0.86, cy - r * 0.56], [cx + r * 0.22, cy - r * 0.36]], s.hair);
    c.beginPath();
    c.arc(cx + r * 0.46, cy + r * 0.12, Math.max(2.4, r * 0.14), 0, Math.PI * 2);
    c.fillStyle = INK;
    c.fill();
  });
  // sand scarf ribbon (the one signature prop)
  makePart(scene, rigTex('rin', 'accessory'), 54, 26, (c) => {
    poly(c, [[48, 7], [27, 4], [4, 11], [26, 13], [11, 22], [48, 19]], '#ecd2a2');
  });
}

function genDullShared(scene: Phaser.Scene, kind: 'dull' | 'gilded', gilded: boolean): void {
  const s = STYLES[kind]; const m = RIG_META[kind];
  drawArmUpper(scene, kind, s, m.armW, m.armUpper);
  drawArmLower(scene, kind, s, m.armW, m.armLower, gilded ? 1.16 : 1.06);
  drawLegUpper(scene, kind, s, m.legW, m.legUpper);
  drawLegLower(scene, kind, s, m.legW, m.legLower, gilded ? 1.14 : 1.04);
  drawTorso(scene, kind, m, s, { belly: gilded ? 3 : 1 });
  drawHead(scene, kind, m, (c, _W, _H, cx, cy, r) => {
    hoodHead(c, cx, cy, r, s, { visor: true });
  });
  if (gilded) {
    // single gold halo arc behind the head: the only elite marker
    makePart(scene, rigTex('gilded', 'accessory'), 80, 48, (c) => {
      c.beginPath();
      c.arc(40, 30, 30, Math.PI * 1.08, Math.PI * 1.92);
      c.strokeStyle = s.accent;
      c.lineWidth = 5;
      c.lineCap = 'round';
      c.stroke();
    });
  }
}

function genRusherShared(scene: Phaser.Scene, kind: 'rusher' | 'neon_rusher', neon: boolean): void {
  const s = STYLES[kind]; const m = RIG_META[kind];
  drawArmUpper(scene, kind, s, m.armW, m.armUpper);
  drawArmLower(scene, kind, s, m.armW, m.armLower, 1.0);
  drawLegUpper(scene, kind, s, m.legW, m.legUpper);
  drawLegLower(scene, kind, s, m.legW, m.legLower, 1.02);
  drawTorso(scene, kind, m, s);
  drawHead(scene, kind, m, (c, _W, _H, cx, cy, r) => {
    heroHead(c, cx, cy, r, s, { spikes: true, visor: true });
  });
  void neon;
}

function genSpitter(scene: Phaser.Scene): void {
  const s = STYLES.spitter; const m = RIG_META.spitter;
  drawArmUpper(scene, 'spitter', s, m.armW, m.armUpper);
  drawArmLower(scene, 'spitter', s, m.armW, m.armLower, 0.98);
  drawLegUpper(scene, 'spitter', s, m.legW, m.legUpper);
  drawLegLower(scene, 'spitter', s, m.legW, m.legLower, 0.98);
  drawTorso(scene, 'spitter', m, s);
  drawHead(scene, 'spitter', m, (c, _W, _H, cx, cy, r) => {
    hoodHead(c, cx, cy, r, s, { mask: true });
  });
  // one simple tank shape
  makePart(scene, rigTex('spitter', 'back'), 38, 44, (c, W, H) => {
    rr(c, W / 2 - 10, 5, 20, H - 12, 8);
    paint(c, s.accent);
    rr(c, W / 2 - 5, 2, 10, 6, 3);
    paint(c, s.faceDark);
  });
}

function genCurator(scene: Phaser.Scene): void {
  const s = STYLES.curator; const m = RIG_META.curator;
  drawArmUpper(scene, 'curator', s, m.armW, m.armUpper);
  drawArmLower(scene, 'curator', s, m.armW, m.armLower, 1.18);
  drawLegUpper(scene, 'curator', s, m.legW, m.legUpper);
  drawLegLower(scene, 'curator', s, m.legW, m.legLower, 1.12);
  drawTorso(scene, 'curator', m, s, { belly: 2 });
  drawHead(scene, 'curator', m, (c, _W, _H, cx, cy, r) => {
    // thin gold arc behind the hood
    c.beginPath();
    c.arc(cx - 1, cy - 1, r * 1.12, Math.PI * 1.1, Math.PI * 1.9);
    c.strokeStyle = '#f2d79a';
    c.lineWidth = 4.5;
    c.lineCap = 'round';
    c.stroke();
    circle(c, cx - 1, cy - 1, r * 1.04, s.hair);
    // long ivory mask with one rose eye slit
    ellipse(c, cx + r * 0.12, cy + r * 0.1, r * 0.66, r * 0.86, PAPER);
    bar(c, cx - r * 0.18, cy - r * 0.2, r * 0.86, Math.max(5, r * 0.2), s.visor);
  });
  // long coat tail (one flat silhouette)
  makePart(scene, rigTex('curator', 'back'), 82, 82, (c) => {
    poly(c, [[36, 5], [51, 9], [57, 54], [43, 78], [17, 73], [29, 38]], s.jacketShade);
  });
  // paint roller: a long handle and one simple roller head
  makePart(scene, rigTex('curator', 'weapon'), 56, 118, (c, W) => {
    rr(c, W / 2 - 3, 6, 6, 88, 3);
    paint(c, s.faceDark);
    rr(c, 6, 88, W - 12, 22, 8);
    paint(c, s.accent);
  });
}

// ── public API ─────────────────────────────────────────────────────────────

let generated = false;

export function ensureRigTextures(scene: Phaser.Scene): void {
  if (generated) return;
  generated = true;
  genRin(scene);
  genDullShared(scene, 'dull', false);
  genDullShared(scene, 'gilded', true);
  genRusherShared(scene, 'rusher', false);
  genRusherShared(scene, 'neon_rusher', true);
  genSpitter(scene);
  genCurator(scene);

  // Shared soft shadow
  makePart(scene, 'fx_shadow', 96, 36, (c, W, H) => {
    const g = c.createRadialGradient(W / 2, H / 2, 2, W / 2, H / 2, W / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.55)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(W / 2, H / 2, W / 2, H / 2, 0, 0, Math.PI * 2); c.fill();
  });
}

export function resetRigTextureCache(): void {
  generated = false;
}
