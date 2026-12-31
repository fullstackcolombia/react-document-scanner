/**
 * Smoothing of the live outline that depends on how much it moves: a still sheet is steadied
 * strongly, so it does not tremble, and a moving one is followed without lag.
 */
import { distance } from '../geometry';
import type { Quad } from '../types';

/** Movement, as a fraction of the frame diagonal, from which there is no smoothing. */
const FOLLOW_AT = 0.01;
const STILL_WEIGHT = 0.3;

export function smoothQuad(previous: Quad | null, next: Quad, diagonal: number): Quad {
  if (!previous) return next;
  const moved = Math.max(...next.map((p, i) => distance(p, previous[i]!)));
  const weight = Math.min(1, Math.max(STILL_WEIGHT, moved / (FOLLOW_AT * diagonal)));
  return next.map((p, i) => ({
    x: previous[i]!.x + (p.x - previous[i]!.x) * weight,
    y: previous[i]!.y + (p.y - previous[i]!.y) * weight,
  })) as Quad;
}
