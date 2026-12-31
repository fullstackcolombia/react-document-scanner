/** Quadrilateral helpers. Coordinates grow to the right and downwards, as in images. */
import type { Point, Quad, Rotation } from './types';

export const distance = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y);

/** Sorts four points clockwise on screen, starting with the one nearest the top-left. */
export function orderCorners(points: Quad): Quad {
  const cx = points.reduce((sum, p) => sum + p.x, 0) / 4;
  const cy = points.reduce((sum, p) => sum + p.y, 0) / 4;
  const ring = [...points].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx),
  ) as Quad;
  const sums = ring.map((p) => p.x + p.y);
  const first = sums.indexOf(Math.min(...sums));
  return ring.map((_, i) => ring[(first + i) % 4]) as Quad;
}

/**
 * True when the points, taken in order, form a convex quadrilateral turning clockwise on screen.
 * Crossed, mirrored, collinear and non-finite corners are rejected.
 */
export function isValidQuad(quad: Quad): boolean {
  return quad.every((a, i) => {
    const b = quad[(i + 1) % 4]!;
    const c = quad[(i + 2) % 4]!;
    return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > 1e-6;
  });
}

export function quadArea(quad: Quad): number {
  const twice = quad.reduce((sum, a, i) => {
    const b = quad[(i + 1) % 4]!;
    return sum + a.x * b.y - b.x * a.y;
  }, 0);
  return Math.abs(twice) / 2;
}

/** The quad with every side moved `by` pixels towards its inside. */
export function insetQuad(quad: Quad, by: number): Quad {
  const sides = quad.map((a, i) => {
    const b = quad[(i + 1) % 4]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    return { x: a.x - (dy / length) * by, y: a.y + (dx / length) * by, dx, dy };
  });
  return sides.map((side, i) => {
    const before = sides[(i + 3) % 4]!;
    const t =
      ((before.x - side.x) * before.dy - (before.y - side.y) * before.dx) /
      (side.dx * before.dy - side.dy * before.dx);
    return { x: side.x + side.dx * t, y: side.y + side.dy * t };
  }) as Quad;
}

export const scaleQuad = (quad: Quad, sx: number, sy = sx): Quad =>
  quad.map((p) => ({ x: p.x * sx, y: p.y * sy })) as Quad;

export const fullQuad = (width: number, height: number): Quad => [
  { x: 0, y: 0 },
  { x: width, y: 0 },
  { x: width, y: height },
  { x: 0, y: height },
];

/**
 * Renames the corners so that mapping them to an upright rectangle yields the page turned
 * clockwise. Rotating costs nothing this way; the caller swaps width and height for 90 and 270.
 */
export function rotateQuad(quad: Quad, rotation: Rotation): Quad {
  const turns = rotation / 90;
  return quad.map((_, i) => quad[(i + 4 - turns) % 4]) as Quad;
}
