import { describe, expect, it } from 'vitest';
import { estimateAspectRatio } from '../src/core/aspect-ratio';
import { isValidQuad, orderCorners, rotateQuad } from '../src/core/geometry';
import { applyHomography, computeHomography } from '../src/core/homography';
import type { Point, Quad } from '../src/core/types';
import { project, random } from './synth';

const quad: Quad = [
  { x: 120, y: 80 },
  { x: 2300, y: 210 },
  { x: 2100, y: 3200 },
  { x: 60, y: 3000 },
];

describe('corners', () => {
  it('orders any permutation clockwise from the top-left', () => {
    const [a, b, c, d] = quad;
    expect(orderCorners([c, a, d, b])).toEqual(quad);
  });

  it('rejects crossed, mirrored and collinear corners', () => {
    const [a, b, c, d] = quad;
    expect(isValidQuad(quad)).toBe(true);
    expect(isValidQuad([a, c, b, d])).toBe(false);
    expect(isValidQuad([a, d, c, b])).toBe(false);
    expect(isValidQuad([a, b, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, d])).toBe(false);
  });

  it('renames corners to rotate clockwise', () => {
    expect(rotateQuad(quad, 90)[0]).toBe(quad[3]);
    expect(rotateQuad(quad, 180)[0]).toBe(quad[2]);
    expect(rotateQuad(quad, 270)[0]).toBe(quad[1]);
  });
});

describe('homography', () => {
  it('goes there and back within 0.01 px', () => {
    const rect: Quad = [
      { x: 0, y: 0 },
      { x: 1754, y: 0 },
      { x: 1754, y: 2480 },
      { x: 0, y: 2480 },
    ];
    const forward = computeHomography(rect, quad)!;
    const back = computeHomography(quad, rect)!;
    const rnd = random(3);
    for (let i = 0; i < 200; i++) {
      const p = { x: rnd() * 1754, y: rnd() * 2480 };
      const q = applyHomography(back, applyHomography(forward, p));
      expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThan(0.01);
    }
    rect.forEach((p, i) => {
      const q = applyHomography(forward, p);
      expect(Math.hypot(q.x - quad[i]!.x, q.y - quad[i]!.y)).toBeLessThan(0.01);
    });
  });

  it('returns null for collapsed corners', () => {
    const [a, b] = quad;
    expect(computeHomography([a, a, b, b], quad)).toBeNull();
  });
});

describe('aspect ratio', () => {
  const A4 = 210 / 297;
  const errorFor = (tilt: Parameters<typeof project>[2], focal: number) => {
    const frame = { width: 3000, height: 4000, focal };
    const seen = project(A4, 1, tilt, frame);
    return Math.abs(estimateAspectRatio(seen, frame.width, frame.height) / A4 - 1);
  };

  /** Smallest angle, in degrees, between opposite edges: near 0 the focal length is unknowable. */
  const convergence = ([a, b, c, d]: Quad) => {
    const angle = (p: Point, q: Point) => Math.atan2(q.y - p.y, q.x - p.x);
    const between = (x: number, y: number) =>
      (Math.abs(Math.asin(Math.sin(x - y))) * 180) / Math.PI;
    return Math.min(between(angle(a, b), angle(d, c)), between(angle(a, d), angle(b, c)));
  };

  it('recovers A4 within 3 % when both pairs of edges converge', () => {
    const rnd = random(11);
    const errors: { error: number; degrees: number }[] = [];
    for (let i = 0; i < 1000; i++) {
      const sign = () => (rnd() < 0.5 ? -1 : 1);
      const tilt = {
        pitch: sign() * (0.15 + rnd() * 0.55),
        yaw: sign() * (0.15 + rnd() * 0.45),
        roll: (rnd() - 0.5) * 0.8,
        dist: 1.5 + rnd(),
      };
      const frame = { width: 3000, height: 4000, focal: 3000 + rnd() * 1600 };
      const seen = project(A4, 1, tilt, frame);
      errors.push({ error: errorFor(tilt, frame.focal), degrees: convergence(seen) });
    }
    const worst = (list: typeof errors) => Math.max(...list.map((e) => e.error));
    expect(worst(errors.filter((e) => e.degrees >= 2))).toBeLessThan(0.03);
    // Roll can cancel the convergence of one pair; then the focal length is assumed.
    expect(worst(errors)).toBeLessThan(0.09);
    expect(errors.filter((e) => e.error > 0.03).length).toBeLessThan(15);
  });

  it('stays within 3 % in frontal and nearly frontal views', () => {
    for (const focal of [2800, 3400, 4600]) {
      expect(errorFor({ dist: 1.6 }, focal)).toBeLessThan(0.001);
      expect(errorFor({ pitch: 0.01, yaw: -0.008, dist: 1.6 }, focal)).toBeLessThan(0.01);
    }
  });

  it('stays close when tilted around one axis only, with an assumed focal length', () => {
    expect(errorFor({ pitch: 0.5, dist: 1.8 }, 3400)).toBeLessThan(0.03);
    expect(errorFor({ yaw: 0.4, dist: 1.8 }, 3400)).toBeLessThan(0.03);
  });

  it('tolerates a couple of pixels of corner noise', () => {
    const frame = { width: 3000, height: 4000, focal: 3300 };
    const rnd = random(5);
    for (let i = 0; i < 50; i++) {
      const seen = project(A4, 1, { pitch: 0.02, yaw: 0.01, dist: 1.6 }, frame).map((p) => ({
        x: p.x + (rnd() - 0.5) * 6,
        y: p.y + (rnd() - 0.5) * 6,
      })) as Quad;
      expect(Math.abs(estimateAspectRatio(seen, 3000, 4000) / A4 - 1)).toBeLessThan(0.03);
    }
  });
});
