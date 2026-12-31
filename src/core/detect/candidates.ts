/** Quadrilaterals that can be built from the lines and could plausibly be a sheet of paper. */
import { distance, isValidQuad, orderCorners, quadArea } from '../geometry';
import type { Point, Quad } from '../types';
import type { Line } from './lines';

export function intersect(a: Line, b: Line): Point | null {
  const det = a.nx * b.ny - a.ny * b.nx;
  if (Math.abs(det) < 1e-6) return null;
  return { x: (a.rho * b.ny - b.rho * a.ny) / det, y: (a.nx * b.rho - b.nx * a.rho) / det };
}

interface Pair {
  first: Line;
  second: Line;
  /** Mean direction of the normals. */
  nx: number;
  ny: number;
}

/** Lines that may be opposite borders: similar direction and clearly apart. */
function oppositePairs(lines: Line[], minGap: number): Pair[] {
  const pairs: Pair[] = [];
  lines.forEach((first, i) => {
    for (const second of lines.slice(i + 1)) {
      const alignment = first.nx * second.nx + first.ny * second.ny;
      const sign = Math.sign(alignment);
      if (Math.abs(alignment) < 0.75 || Math.abs(first.rho - sign * second.rho) < minGap) continue;
      const nx = first.nx + sign * second.nx;
      const ny = first.ny + sign * second.ny;
      const length = Math.hypot(nx, ny);
      pairs.push({ first, second, nx: nx / length, ny: ny / length });
    }
  });
  return pairs;
}

const hasSheetShape = (quad: Quad): boolean =>
  quad.every((corner, i) => {
    const next = quad[(i + 1) % 4]!;
    const previous = quad[(i + 3) % 4]!;
    const a = distance(corner, next);
    const b = distance(corner, previous);
    const cos =
      ((next.x - corner.x) * (previous.x - corner.x) +
        (next.y - corner.y) * (previous.y - corner.y)) /
      (a * b);
    return a >= 22 && Math.abs(cos) < 0.72;
  });

export function* candidates(lines: Line[], width: number, height: number): Generator<Quad> {
  const pairs = oppositePairs(lines, 0.1 * Math.min(width, height));
  const inside = (p: Point | null): p is Point =>
    !!p && p.x > -4 && p.y > -4 && p.x < width + 3 && p.y < height + 3;
  for (let i = 0; i < pairs.length; i++) {
    const a = pairs[i]!;
    for (let j = i + 1; j < pairs.length; j++) {
      const b = pairs[j]!;
      if (Math.abs(a.nx * b.nx + a.ny * b.ny) > 0.65) continue;
      const corners = [
        intersect(a.first, b.first),
        intersect(a.first, b.second),
        intersect(a.second, b.second),
        intersect(a.second, b.first),
      ];
      if (!corners.every(inside)) continue;
      const quad = orderCorners(corners as Quad);
      if (isValidQuad(quad) && quadArea(quad) > 0.06 * width * height && hasSheetShape(quad)) {
        yield quad;
      }
    }
  }
}
