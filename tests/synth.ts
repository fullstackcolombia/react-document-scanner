/** Seeded synthetic photos of a sheet with known corners, rendered without a canvas. */
import { computeHomography } from '../src/core/homography';
import type { Point, Quad } from '../src/core/types';

export function random(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Rgb = [number, number, number];
/** Colour at a point of the scene (frame pixels) or of the sheet (0..1). */
export type Paint = (x: number, y: number) => Rgb;

export const flat =
  (r: number, g = r, b = r): Paint =>
  () => [r, g, b];

/** Smooth value noise, used for wood grain and fabric. */
export function valueNoise(seed: number, cellX: number, cellY: number) {
  const rnd = random(seed);
  const table = Array.from({ length: 4096 }, () => rnd());
  const at = (i: number, j: number) => table[(((i * 73) ^ (j * 179)) >>> 0) % 4096]!;
  return (x: number, y: number) => {
    const gx = x / cellX;
    const gy = y / cellY;
    const i = Math.floor(gx);
    const j = Math.floor(gy);
    const fx = gx - i;
    const fy = gy - j;
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * fx;
    const bottom = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
    return top + (bottom - top) * fy;
  };
}

/** Sheet with lines of "words", a title bar and margins. */
export function printed(paper: number, seed: number, lines = 18): Paint {
  const words = valueNoise(seed, 0.045, 1);
  return (u, v) => {
    const row = (v - 0.1) * (lines / 0.8);
    const inText = u > 0.1 && u < 0.9 && row >= 0 && row < lines && row % 1 < 0.45;
    const ink = inText && words(u, Math.floor(row)) > 0.3 && Math.floor(u * 90) % 3 !== 0;
    const title = v > 0.04 && v < 0.065 && u > 0.1 && u < 0.6;
    const value = ink || title ? 45 : paper;
    return [value, value, value];
  };
}

export interface Scene {
  width: number;
  height: number;
  background: Paint;
  sheet?: { corners: Quad; paint: Paint };
  /** Multiplier of the light at a frame point. */
  light?: (x: number, y: number) => number;
  noise?: number;
  seed?: number;
}

export function render(scene: Scene): ImageData {
  const { width, height, background, sheet, light, noise = 2, seed = 1 } = scene;
  const rnd = random(seed);
  const data = new Uint8ClampedArray(width * height * 4);
  const unit: Quad = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  const toSheet = sheet && computeHomography(sheet.corners, unit)!;
  const h = toSheet ?? null;
  const sample = (x: number, y: number): Rgb => {
    if (sheet && h) {
      const w = h[6] * x + h[7] * y + h[8];
      const u = (h[0] * x + h[1] * y + h[2]) / w;
      const v = (h[3] * x + h[4] * y + h[5]) / w;
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) return sheet.paint(u, v);
    }
    return background(x, y);
  };
  // Only pixels crossed by a border of the sheet need antialiasing; the rest take one sample.
  const borders = (sheet?.corners ?? []).map((p, i) => {
    const q = sheet!.corners[(i + 1) % 4]!;
    const length = Math.hypot(q.x - p.x, q.y - p.y);
    return [(p.y - q.y) / length, (q.x - p.x) / length, p] as const;
  });
  const onBorder = (x: number, y: number) =>
    borders.some(([nx, ny, p]) => Math.abs((x - p.x) * nx + (y - p.y) * ny) < 1);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gain = light ? light(x, y) : 1;
      const grain = (rnd() + rnd() - 1) * noise * 2;
      const taps = onBorder(x + 0.5, y + 0.5) ? 4 : 1;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let s = 0; s < taps; s++) {
        const c =
          taps === 1
            ? sample(x + 0.5, y + 0.5)
            : sample(x + 0.25 + (s % 2) / 2, y + 0.25 + (s >> 1) / 2);
        r += c[0];
        g += c[1];
        b += c[2];
      }
      const i = (y * width + x) * 4;
      data[i] = (r / taps) * gain + grain;
      data[i + 1] = (g / taps) * gain + grain;
      data[i + 2] = (b / taps) * gain + grain;
      data[i + 3] = 255;
    }
  }
  return { data, width, height, colorSpace: 'srgb' } as ImageData;
}

/** Pinhole photo of a `w` x `h` sheet tilted by the given angles (radians). */
export function project(
  w: number,
  h: number,
  { pitch = 0, yaw = 0, roll = 0, dist = 2 },
  frame: { width: number; height: number; focal: number; dx?: number; dy?: number },
): Quad {
  const corner = (x: number, y: number): Point => {
    const x1 = x * Math.cos(roll) - y * Math.sin(roll);
    const y1 = x * Math.sin(roll) + y * Math.cos(roll);
    const y2 = y1 * Math.cos(pitch);
    const z2 = y1 * Math.sin(pitch);
    const x3 = x1 * Math.cos(yaw) - z2 * Math.sin(yaw);
    const z3 = x1 * Math.sin(yaw) + z2 * Math.cos(yaw) + dist;
    return {
      x: frame.width / 2 + (frame.dx ?? 0) + (frame.focal * x3) / z3,
      y: frame.height / 2 + (frame.dy ?? 0) + (frame.focal * y2) / z3,
    };
  };
  return [
    corner(-w / 2, -h / 2),
    corner(w / 2, -h / 2),
    corner(w / 2, h / 2),
    corner(-w / 2, h / 2),
  ];
}

/** Intersection over union of two convex clockwise quadrilaterals. */
export function iou(a: Quad, b: Quad): number {
  let poly: Point[] = [...a];
  b.forEach((p, i) => {
    const q = b[(i + 1) % 4]!;
    const side = (r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    poly = poly.flatMap((r, j) => {
      const s = poly[(j + 1) % poly.length]!;
      const d = side(r);
      const e = side(s);
      const out = d >= 0 ? [r] : [];
      if (d * e < 0) {
        const t = d / (d - e);
        out.push({ x: r.x + (s.x - r.x) * t, y: r.y + (s.y - r.y) * t });
      }
      return out;
    });
  });
  const area = (pts: Point[]) =>
    Math.abs(
      pts.reduce((sum, p, i) => {
        const q = pts[(i + 1) % pts.length]!;
        return sum + p.x * q.y - q.x * p.y;
      }, 0),
    ) / 2;
  const common = area(poly);
  return common / (area(a) + area(b) - common);
}
