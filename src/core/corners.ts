/** Rules for editing corners by hand (DS-09): inside the photo and always a convex sheet. */
import { distance, fullQuad, isValidQuad } from './geometry';
import type { Point, Quad } from './types';

/** Sine of the flattest or sharpest corner accepted, so that a quad never becomes a triangle. */
const MIN_SINE = 0.06;

export function isUsableQuad(quad: Quad): boolean {
  return (
    isValidQuad(quad) &&
    quad.every((b, i) => {
      const a = quad[(i + 3) % 4]!;
      const c = quad[(i + 1) % 4]!;
      const turn = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      return turn > MIN_SINE * distance(a, b) * distance(b, c);
    })
  );
}

/**
 * Moves one corner, kept inside the photo. A move that would cross or flatten the outline is
 * refused and the same quad is returned.
 */
export function moveCorner(
  quad: Quad,
  index: number,
  to: Point,
  width: number,
  height: number,
): Quad {
  const point = {
    x: Math.min(width, Math.max(0, to.x)),
    y: Math.min(height, Math.max(0, to.y)),
  };
  const next = quad.map((corner, i) => (i === index ? point : corner)) as Quad;
  return isUsableQuad(next) ? next : quad;
}

export const isFullPhoto = (quad: Quad, width: number, height: number): boolean =>
  fullQuad(width, height).every((p, i) => distance(p, quad[i]!) < 0.5);
