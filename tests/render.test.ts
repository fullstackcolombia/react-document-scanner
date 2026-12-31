import { describe, expect, it } from 'vitest';
import { fullQuad } from '../src/core/geometry';
import { flatten } from '../src/core/render/flatten';
import { outputSize } from '../src/core/render/output-size';
import type { Quad, Raster, ScanFilter } from '../src/core/types';
import { flat, type Paint, printed, render, type Rgb } from './synth';

const W = 400;
const H = 560;
const RED: Rgb = [200, 40, 45];
const BLUE: Rgb = [40, 60, 170];

/** Text page with a red stamp and a blue stroke, lit by a strong gradual shadow. */
const text = printed(232, 4);
const sheet: Paint = (u, v) => {
  if ((u - 0.75) ** 2 + (v - 0.86) ** 2 < 0.004) return RED;
  if (Math.abs(v - 0.93) < 0.008 && u > 0.1 && u < 0.45) return BLUE;
  return text(u, v);
};
const corners: Quad = [
  { x: 60, y: 50 },
  { x: 430, y: 70 },
  { x: 450, y: 610 },
  { x: 40, y: 590 },
];
const photo = render({
  width: 480,
  height: 640,
  background: flat(40),
  sheet: { corners, paint: sheet },
  light: (x, y) => 1 - 0.5 * ((x + y) / 1120),
});

async function run(filter: ScanFilter): Promise<Raster> {
  const target = { data: new Uint8ClampedArray(W * H * 4), width: W, height: H };
  await flatten(photo, target, corners, filter);
  return target;
}

const at = ({ data, width }: Raster, u: number, v: number): Rgb => {
  const i = (Math.floor(v * H) * width + Math.floor(u * W)) * 4;
  return [data[i]!, data[i + 1]!, data[i + 2]!];
};

/** Darkest channel over the margins, which hold only paper. */
function paperRange(image: Raster) {
  const values: number[] = [];
  for (let k = 0.02; k < 0.98; k += 0.02) {
    values.push(...at(image, 0.05, k), ...at(image, 0.95, k), ...at(image, k, 0.98));
  }
  return [Math.min(...values), Math.max(...values)] as const;
}

/** Darkest value along one line of text. */
const inkAt = (image: Raster, v: number) =>
  Math.min(...Array.from({ length: 300 }, (_, i) => at(image, 0.1 + (i / 300) * 0.8, v)[1]));

const FIRST_LINE = 0.11;
const LOW_LINE = 0.1 + (16.2 * 0.8) / 18;

describe('filters', () => {
  it('leaves the shadow in the original', async () => {
    const [low, high] = paperRange(await run('original'));
    expect(high - low).toBeGreaterThan(60);
  });

  it.each(['color', 'gray', 'bw'] as const)('%s: white paper and legible text', async (filter) => {
    const image = await run(filter);
    const [low] = paperRange(image);
    console.log(
      `${filter}: darkest paper ${low}, ink ${inkAt(image, FIRST_LINE)}/${inkAt(image, LOW_LINE)}`,
    );
    expect(low).toBeGreaterThanOrEqual(245);
    expect(inkAt(image, FIRST_LINE)).toBeLessThan(80);
    expect(inkAt(image, LOW_LINE)).toBeLessThan(80);
  });

  it('color keeps the red stamp and the blue ink', async () => {
    const image = await run('color');
    const [r, g, b] = at(image, 0.75, 0.86);
    expect(r - Math.max(g, b)).toBeGreaterThan(120);
    const stroke = at(image, 0.3, 0.93);
    expect(stroke[2] - Math.max(stroke[0], stroke[1])).toBeGreaterThan(80);
  });

  it('gray and bw have no colour', async () => {
    for (const filter of ['gray', 'bw'] as const) {
      const [r, g, b] = at(await run(filter), 0.75, 0.86);
      expect([g, b]).toEqual([r, r]);
    }
  });

  it('rejects crossed corners', async () => {
    const [a, b, c, d] = corners;
    const target = { data: new Uint8ClampedArray(64), width: 4, height: 4 };
    await expect(flatten(photo, target, [a, c, b, d], 'color')).rejects.toMatchObject({
      code: 'export-failed',
    });
  });

  it('copies the photo unchanged when it is not cropped', async () => {
    const target = { data: new Uint8ClampedArray(480 * 640 * 4), width: 480, height: 640 };
    await flatten(photo, target, fullQuad(480, 640), 'original');
    expect(target.data.every((value, i) => value === photo.data[i])).toBe(true);
  });
});

describe('outputSize', () => {
  it('keeps the photo size without corners, capped at maxSize', () => {
    const page = { width: 3000, height: 4000, corners: null };
    expect(outputSize(page, 2480)).toEqual({ width: 1860, height: 2480 });
    expect(outputSize(page, 8000)).toEqual({ width: 3000, height: 4000 });
  });

  it('never exceeds the longest edge photographed', () => {
    const size = outputSize({ width: 480, height: 640, corners }, 2480);
    expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(542);
  });
});
