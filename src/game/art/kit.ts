/**
 * Shared helpers for the chibi-brawler character art modules.
 * Colours are flat RGB triples; all drawing goes through PixBuf so every shape stays hard-edged.
 */
import { PixBuf, hex, shade, type RGB } from '../pixelCore';

export { PixBuf, hex, shade };
export type { RGB };

export const INK_RGB: RGB = [8, 12, 23];

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Point on a rotated limb frame: `along` in the facing direction, `up` opposite gravity. */
export function local(
  origin: { x: number; y: number },
  fw: { x: number; y: number },
  up: { x: number; y: number },
  along: number,
  upAmount: number,
): { x: number; y: number } {
  return { x: origin.x + fw.x * along + up.x * upAmount, y: origin.y + fw.y * along + up.y * upAmount };
}

/**
 * Analytic two-bone IK. Returns the joint position and the reachable endpoint.
 * `bend` = +1/-1 picks which side the knee/elbow pops toward.
 */
export function twoBoneIK(
  origin: { x: number; y: number },
  target: { x: number; y: number },
  l1: number,
  l2: number,
  bend: 1 | -1 = 1,
): { joint: { x: number; y: number }; end: { x: number; y: number } } {
  let dx = target.x - origin.x; let dy = target.y - origin.y;
  let d = Math.hypot(dx, dy);
  if (d < 0.001) { dx = 0.001; dy = 0.001; d = 0.001; }
  const maxD = l1 + l2 - 0.05;
  const ux = dx / d; const uy = dy / d;
  const dc = Math.min(d, maxD);
  const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const bx = origin.x + ux * a; const by = origin.y + uy * a;
  const px = -uy * bend; const py = ux * bend;
  return { joint: { x: bx + px * h, y: by + py * h }, end: { x: origin.x + ux * dc, y: origin.y + uy * dc } };
}

/** Big expressive anime eye: 2–3 px ink block with a bright glint, optional brow. */
export function drawEye(buf: PixBuf, x: number, y: number, color: RGB, opts: { w?: number; h?: number; glint?: RGB; angry?: boolean } = {}): void {
  const w = opts.w ?? 2; const h = opts.h ?? 3;
  buf.rect(Math.round(x), Math.round(y), w, h, color);
  if (opts.glint) buf.set(Math.round(x), Math.round(y), opts.glint);
  if (opts.angry) {
    const brow = shade(color, 0.25);
    buf.line(x - 1, y - 2, x + w + 1, y - 1, 1.0, brow);
  }
}

/** Chunky chibi boot pointing in the facing (+x) direction. */
export function drawBoot(buf: PixBuf, footX: number, footY: number, color: RGB, sole: RGB, width = 4.2, length = 9): void {
  const x0 = Math.round(footX - length * 0.42);
  const y0 = Math.round(footY - width * 0.55);
  buf.rect(x0, y0, Math.round(length), Math.round(width), color);
  buf.rect(x0 - 1, y0 + 1, 2, Math.round(width), color);
  buf.rect(x0 + 1, y0 + Math.round(width) - 1, Math.round(length) - 1, 2, sole);
  buf.set(x0 + 2, y0 + 1, shade(color, -0.18, [255, 255, 255]));
}

/** Oversized chibi fist / glove with a knuckle highlight. */
export function drawFist(buf: PixBuf, x: number, y: number, r: number, color: RGB, hi?: RGB): void {
  buf.disc(x, y, r, color);
  if (hi) {
    buf.disc(x - r * 0.25, y - r * 0.25, Math.max(0.8, r * 0.35), hi);
  }
}

/** Draw an outlined pixel-art label/stripe aligned with a vector (helper for props and rim stripes). */
export function strokeLocal(
  buf: PixBuf,
  origin: { x: number; y: number },
  dir: { x: number; y: number },
  from: number,
  to: number,
  width: number,
  color: RGB,
): void {
  buf.line(origin.x + dir.x * from, origin.y + dir.y * from, origin.x + dir.x * to, origin.y + dir.y * to, width, color);
}

export { hex as colour };
