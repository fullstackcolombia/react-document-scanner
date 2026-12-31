/** Plane-to-plane perspective mapping, the core of the page flattening. */
import type { Point, Quad } from './types';

/** Row-major 3x3 matrix with the last element fixed to 1. */
export type Homography = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

/** Gaussian elimination with partial pivoting over an augmented matrix. */
function solve(rows: number[][]): number[] | null {
  const n = rows.length;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(rows[r]![col]!) > Math.abs(rows[pivot]![col]!)) pivot = r;
    }
    const lead = rows[pivot]!;
    if (Math.abs(lead[col]!) < 1e-10) return null;
    rows[pivot] = rows[col]!;
    rows[col] = lead;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = rows[r]![col]! / lead[col]!;
      for (let k = col; k <= n; k++) rows[r]![k]! -= factor * lead[k]!;
    }
  }
  return rows.map((row, i) => row[n]! / row[i]!);
}

/** Matrix taking each corner of `from` to the matching corner of `to`; `null` if degenerate. */
export function computeHomography(from: Quad, to: Quad): Homography | null {
  const rows = from.flatMap(({ x, y }, i) => {
    const { x: u, y: v } = to[i]!;
    return [
      [x, y, 1, 0, 0, 0, -u * x, -u * y, u],
      [0, 0, 0, x, y, 1, -v * x, -v * y, v],
    ];
  });
  const h = solve(rows);
  return h && ([...h, 1] as unknown as Homography);
}

export function applyHomography(h: Homography, { x, y }: Point): Point {
  const w = h[6] * x + h[7] * y + h[8];
  return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w };
}
