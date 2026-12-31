/**
 * Real proportion of a rectangle seen in perspective (Zhang and He, "Whiteboard scanning").
 * Measuring the edges of the photo is not enough: a tilted sheet looks shorter than it is.
 * The camera is assumed to have square pixels and its optical axis at the centre of the photo.
 */
import { distance } from './geometry';
import type { Point, Quad } from './types';

type Vec = [number, number, number];

const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Focal length of a typical phone camera, as a fraction of the longest side of the photo. */
const TYPICAL_FOCAL = 0.85;

/**
 * Width divided by height of the sheet whose corners appear at `quad`.
 *
 * When one pair of edges stays parallel (frontal view, or tilt around a single axis) the focal
 * length cannot be recovered from the corners, so a typical phone value is used instead. In a
 * frontal view the focal length has no influence on the result.
 */
export function estimateAspectRatio(quad: Quad, width: number, height: number): number {
  const naive =
    (distance(quad[0], quad[1]) + distance(quad[3], quad[2])) /
    (distance(quad[0], quad[3]) + distance(quad[1], quad[2]));
  const long = Math.max(width, height);
  const center = ({ x, y }: Point): Vec => [(x - width / 2) / long, (y - height / 2) / long, 1];
  const m1 = center(quad[0]);
  const m2 = center(quad[1]);
  const m3 = center(quad[3]);
  const m4 = center(quad[2]);
  const k2 = dot(cross(m1, m4), m3) / dot(cross(m2, m4), m3);
  const k3 = dot(cross(m1, m4), m2) / dot(cross(m3, m4), m2);
  const n2: Vec = [k2 * m2[0] - m1[0], k2 * m2[1] - m1[1], k2 - 1];
  const n3: Vec = [k3 * m3[0] - m1[0], k3 * m3[1] - m1[1], k3 - 1];

  let focal2 = TYPICAL_FOCAL ** 2;
  if (Math.abs(n2[2]) > 0.01 && Math.abs(n3[2]) > 0.01) {
    const solved = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]);
    // Outside this range the value comes from corner noise, not from the lens.
    if (solved > 0.4 ** 2 && solved < 3 ** 2) focal2 = solved;
  }
  const length2 = (n: Vec) => (n[0] ** 2 + n[1] ** 2) / focal2 + n[2] ** 2;
  const ratio = Math.sqrt(length2(n2) / length2(n3));
  return Number.isFinite(ratio) && ratio > naive / 2 && ratio < naive * 2 ? ratio : naive;
}
