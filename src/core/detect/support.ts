/** How much of the outline of a candidate is backed by real edges of the frame. */
import type { Point, Quad } from '../types';
import { type Field, indexAt, MIN_STEP, STEP_REACH } from './gray';

/** Share of a side lying on an edge with a brighter inside (`light`) or outside (`dark`). */
export interface Support {
  light: number;
  dark: number;
}

/** Unit normal of the side `a`-`b` pointing into a clockwise quadrilateral. */
export function inwardNormal(a: Point, b: Point): Point {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: (a.y - b.y) / length, y: (b.x - a.x) / length };
}

function measure(field: Field, threshold: number, a: Point, b: Point): Support {
  const { width, height, gray, gx, gy, mag } = field;
  const n = inwardNormal(a, b);
  const samples = Math.max(8, Math.min(48, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 3)));
  let light = 0;
  let dark = 0;
  for (let s = 0; s < samples; s++) {
    const t = 0.04 + (0.92 * (s + 0.5)) / samples;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    // With the outer probe off the picture there is no background to compare with, and a dark
    // line along the frame (a tile joint) would pass for the border of a sheet.
    const outerX = x - n.x * STEP_REACH;
    const outerY = y - n.y * STEP_REACH;
    if (outerX < -0.5 || outerY < -0.5 || outerX > width - 0.5 || outerY > height - 0.5) continue;
    const step =
      gray[indexAt(field, x + n.x * STEP_REACH, y + n.y * STEP_REACH)]! -
      gray[indexAt(field, outerX, outerY)]!;
    if (Math.abs(step) < MIN_STEP) continue;
    for (let offset = -1.5; offset <= 1.5; offset++) {
      const i = indexAt(field, x + n.x * offset, y + n.y * offset);
      const across = gx[i]! * n.x + gy[i]! * n.y;
      const aligned = Math.abs(across) > 0.88 * mag[i]!;
      if (aligned && across * Math.sign(step) >= threshold) {
        if (step > 0) light++;
        else dark++;
        break;
      }
    }
  }
  return { light: light / samples, dark: dark / samples };
}

/** Rates candidates; sides shared between candidates are measured once. */
export function createScorer(field: Field, threshold: number) {
  const cache = new Map<string, Support>();
  const side = (a: Point, b: Point): Support => {
    const key = `${Math.round(a.x)},${Math.round(a.y)},${Math.round(b.x)},${Math.round(b.y)}`;
    let value = cache.get(key);
    if (!value) cache.set(key, (value = measure(field, threshold, a, b)));
    return value;
  };
  /** `null` unless the four sides are edges with the same polarity. */
  return (quad: Quad): { support: number; polarity: 1 | -1 } | null => {
    let best: { support: number; polarity: 1 | -1 } | null = null;
    for (const polarity of [1, -1] as const) {
      let total = 0;
      let perimeter = 0;
      let complete = true;
      for (let i = 0; i < 4 && complete; i++) {
        const a = quad[i]!;
        const b = quad[(i + 1) % 4]!;
        const value = side(a, b)[polarity === 1 ? 'light' : 'dark'];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        complete = value >= 0.55;
        total += value * length;
        perimeter += length;
      }
      const support = total / perimeter;
      if (complete && support >= 0.75 && (!best || support > best.support)) {
        best = { support, polarity };
      }
    }
    return best;
  };
}
