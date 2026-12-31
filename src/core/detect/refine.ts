/** Sub-pixel adjustment: the Hough bins are too coarse for exact corners. */
import { isValidQuad } from '../geometry';
import type { Point, Quad } from '../types';
import { intersect } from './candidates';
import { type Field, indexAt } from './gray';
import type { Line } from './lines';
import { inwardNormal } from './support';

/** Total least squares line through the points. */
function fit(points: Point[]): Line {
  const mx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
  const my = points.reduce((sum, p) => sum + p.y, 0) / points.length;
  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (const p of points) {
    xx += (p.x - mx) ** 2;
    xy += (p.x - mx) * (p.y - my);
    yy += (p.y - my) ** 2;
  }
  const theta = Math.atan2(2 * xy, xx - yy) / 2 + Math.PI / 2;
  const nx = Math.cos(theta);
  const ny = Math.sin(theta);
  return { theta, nx, ny, rho: mx * nx + my * ny };
}

/** Strongest edge position across the side at a number of places along it. */
function edgePoints(field: Field, a: Point, b: Point, polarity: number, threshold: number) {
  const n = inwardNormal(a, b);
  const points: Point[] = [];
  const strength = (x: number, y: number) => {
    const i = indexAt(field, x, y);
    return (field.gx[i]! * n.x + field.gy[i]! * n.y) * polarity;
  };
  for (let s = 0; s < 60; s++) {
    const t = 0.05 + (0.9 * s) / 59;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    let best = threshold;
    let offset = NaN;
    for (let d = -3; d <= 3; d += 0.5) {
      const value = strength(x + n.x * d, y + n.y * d);
      if (value > best) {
        best = value;
        offset = d;
      }
    }
    if (Number.isNaN(offset)) continue;
    const before = strength(x + n.x * (offset - 1), y + n.y * (offset - 1));
    const after = strength(x + n.x * (offset + 1), y + n.y * (offset + 1));
    const curve = before - 2 * best + after;
    const shift = curve < 0 ? Math.max(-0.5, Math.min(0.5, (before - after) / (2 * curve))) : 0;
    points.push({ x: x + n.x * (offset + shift), y: y + n.y * (offset + shift) });
  }
  return points;
}

/** Refits each side to its edge pixels, ignoring outliers, and intersects the new lines. */
export function refine(field: Field, quad: Quad, polarity: number, threshold: number): Quad {
  const sides = quad.map((a, i) => {
    const b = quad[(i + 1) % 4]!;
    const points = edgePoints(field, a, b, polarity, threshold);
    if (points.length < 6) return fit([a, b]);
    const rough = fit(points);
    const close = points.filter((p) => Math.abs(p.x * rough.nx + p.y * rough.ny - rough.rho) < 1.2);
    return close.length < 6 ? rough : fit(close);
  });
  const refined = quad.map((corner, i) => {
    const point = intersect(sides[(i + 3) % 4]!, sides[i]!);
    return point && Math.hypot(point.x - corner.x, point.y - corner.y) < 7 ? point : corner;
  }) as Quad;
  return isValidQuad(refined) ? refined : quad;
}
