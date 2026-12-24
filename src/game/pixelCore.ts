/**
 * Tiny software pixel rasteriser used for every sprite, icon and backdrop.
 * One logical pixel = 2 screen pixels inside the 1280×720 stage (a 640×360 art grid).
 * Nothing here uses gradients, anti-aliasing or sub-pixel coordinates.
 */
import type Phaser from 'phaser';

export type RGB = [number, number, number];

/** Screen pixels per logical pixel. The game "native" grid is 640×360. */
export const PX = 2;

export function hex(h: string): RGB {
  const s = h.replace('#', '');
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}

/** Flat shade: mix a colour toward ink. Used only for far limbs and baked shade facets. */
export function shade(c: RGB, t: number, toward: RGB = [8, 12, 23]): RGB {
  return [
    Math.round(c[0] + (toward[0] - c[0]) * t),
    Math.round(c[1] + (toward[1] - c[1]) * t),
    Math.round(c[2] + (toward[2] - c[2]) * t),
  ];
}

export const TRANSPARENT: RGB | null = null;

/** Logical-pixel bitmap with hard-edged primitives and a 1 px auto outline pass. */
export class PixBuf {
  readonly w: number;
  readonly h: number;
  readonly d: Uint8ClampedArray;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.d = new Uint8ClampedArray(w * h * 4);
  }

  clear(): void {
    this.d.fill(0);
  }

  set(x: number, y: number, c: RGB | null): void {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= this.w || yi >= this.h) return;
    const i = (yi * this.w + xi) * 4;
    if (!c) {
      this.d[i] = 0; this.d[i + 1] = 0; this.d[i + 2] = 0; this.d[i + 3] = 0;
      return;
    }
    this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = 255;
  }

  alphaAt(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.d[(y * this.w + x) * 4 + 3] ?? 0;
  }

  rect(x: number, y: number, w: number, h: number, c: RGB | null): void {
    const x0 = Math.round(x); const y0 = Math.round(y);
    for (let yy = y0; yy < y0 + h; yy++) for (let xx = x0; xx < x0 + w; xx++) this.set(xx, yy, c);
  }

  /** Filled pixel disc. Pixel centres are sampled so edges stay crisp at 1 px. */
  disc(cx: number, cy: number, r: number, c: RGB | null): void {
    const x0 = Math.floor(cx - r); const x1 = Math.ceil(cx + r);
    const y0 = Math.floor(cy - r); const y1 = Math.ceil(cy + r);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx; const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r + 0.01) this.set(x, y, c);
      }
    }
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB | null): void {
    const x0 = Math.floor(cx - rx); const x1 = Math.ceil(cx + rx);
    const y0 = Math.floor(cy - ry); const y1 = Math.ceil(cy + ry);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) / rx; const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1.01) this.set(x, y, c);
      }
    }
  }

  /** Thick pixel line (round brush). Width is in logical pixels. */
  line(x0: number, y0: number, x1: number, y1: number, w: number, c: RGB | null): void {
    const dx = x1 - x0; const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(len * 2));
    const r = Math.max(0.5, w / 2) - 0.08;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.disc(x0 + dx * t, y0 + dy * t, r, c);
    }
  }

  /** Filled polygon via scanline sampling (pixel centres). */
  poly(pts: Array<[number, number]>, c: RGB | null): void {
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    for (const [px, py] of pts) {
      minX = Math.min(minX, px); maxX = Math.max(maxX, px);
      minY = Math.min(minY, py); maxY = Math.max(maxY, py);
    }
    const x0 = Math.floor(minX); const x1 = Math.ceil(maxX);
    const y0 = Math.floor(minY); const y1 = Math.ceil(maxY);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5; const py = y + 0.5;
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const xi = pts[i]![0]; const yi = pts[i]![1];
          const xj = pts[j]![0]; const yj = pts[j]![1];
          if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) this.set(x, y, c);
      }
    }
  }

  /** Adds a hard 1 px outline around every opaque region (4-neighbour). Call once at the end. */
  outline(c: RGB): void {
    const solid = new Uint8Array(this.w * this.h);
    for (let i = 0; i < solid.length; i++) solid[i] = this.d[i * 4 + 3]! > 0 ? 1 : 0;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = y * this.w + x;
        if (solid[i]) continue;
        const n = (x > 0 && solid[i - 1]) || (x < this.w - 1 && solid[i + 1]) || (y > 0 && solid[i - this.w]) || (y < this.h - 1 && solid[i + this.w]);
        if (n) this.set(x, y, c);
      }
    }
  }

  /** Rotate the whole bitmap by 90° clockwise steps around an integer pivot. */
  rotate90(steps: number, px: number, py: number): PixBuf {
    const out = new PixBuf(this.w, this.h);
    const n = ((steps % 4) + 4) % 4;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.alphaAt(x, y) === 0) continue;
        const dx = x - px; const dy = y - py;
        let nx = px; let ny = py;
        if (n === 1) { nx = px - dy; ny = py + dx; }
        else if (n === 2) { nx = px - dx; ny = py - dy; }
        else if (n === 3) { nx = px + dy; ny = py - dx; }
        else { nx = x; ny = y; }
        out.set(nx, ny, [this.d[(y * this.w + x) * 4]!, this.d[(y * this.w + x) * 4 + 1]!, this.d[(y * this.w + x) * 4 + 2]!]);
      }
    }
    return out;
  }

  /** Mirrored copy (left/right). */
  mirrorX(): PixBuf {
    const out = new PixBuf(this.w, this.h);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = (y * this.w + x) * 4;
        if (this.d[i + 3] === 0) continue;
        out.set(this.w - 1 - x, y, [this.d[i]!, this.d[i + 1]!, this.d[i + 2]!]);
      }
    }
    return out;
  }

  /** Upscale to a display canvas (each logical pixel becomes PX×PX screen pixels). */
  toCanvas(scale = PX): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.w * scale; c.height = this.h * scale;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(c.width, c.height);
    const out = img.data;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const si = (y * this.w + x) * 4;
        if (this.d[si + 3] === 0) continue;
        const r = this.d[si]!; const g = this.d[si + 1]!; const b = this.d[si + 2]!;
        for (let dy = 0; dy < scale; dy++) {
          let di = ((y * scale + dy) * c.width + x * scale) * 4;
          for (let dx = 0; dx < scale; dx++) {
            out[di] = r; out[di + 1] = g; out[di + 2] = b; out[di + 3] = 255;
            di += 4;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }
}

export function registerCanvasTexture(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): void {
  if (scene.textures.exists(key)) return;
  scene.textures.addCanvas(key, canvas);
}

/** Small helper for contact-sheet tooling: data URL from a logical bitmap. */
export function bufToDataUrl(buf: PixBuf, scale = PX): string {
  return buf.toCanvas(scale).toDataURL('image/png');
}
