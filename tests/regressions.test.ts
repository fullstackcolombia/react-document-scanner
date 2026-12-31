/** Failures found in the browser, as far as they can be checked without one. */
import { describe, expect, it, vi } from 'vitest';
import { detectDocument } from '../src';
import editor from '../src/styles/editor.css?raw';
import pages from '../src/styles/pages.css?raw';
import theme from '../src/styles/theme.css?raw';
import { detectDocumentInSteps } from '../src/core/detect/detect-document';
import { fullQuad, insetQuad } from '../src/core/geometry';
import { flatten } from '../src/core/render/flatten';
import { samplingQuad } from '../src/core/render/rim';
import type { Quad, ScanFilter } from '../src/core/types';
import { flat, type Paint, printed, render } from './synth';

/** Declarations of the first rule with exactly this selector. */
const rule = (sheet: string, selector: string) =>
  sheet.split(`\n${selector} {`)[1]?.split('}')[0] ?? '';

describe('layout rules', () => {
  it('counts padding and border inside the width of the root (F2)', () => {
    expect(rule(theme, ':where(.rds-root)')).toContain('box-sizing: border-box');
  });

  it('fits the photo under review by the height available, not the window (F1)', () => {
    const sheet = editor;
    expect(rule(sheet, '.rds-editor-fit')).toContain('container-type: size');
    expect(rule(sheet, '.rds-editor-stage')).toContain('100cqh');
  });

  it('gives the preview a size of its own, which yields in a low box (F1, F3)', () => {
    const frame = rule(pages, '.rds-preview-frame');
    expect(frame).toMatch(/\n {2}height: /);
    expect(frame).toContain('flex: 0 1 auto');
    expect(rule(pages, '.rds-preview')).toContain('position: absolute');
  });

  it('shows every filter at once instead of a scrolling row (F1)', () => {
    expect(rule(pages, '.rds-filters')).toContain('display: grid');
  });
});

describe('rim of table around the sheet (F4)', () => {
  const corners: Quad = [
    { x: 60, y: 50 },
    { x: 420, y: 62 },
    { x: 436, y: 590 },
    { x: 48, y: 578 },
  ];
  const text = printed(236, 4);
  /** A black bar starting at 1 % of the left edge, as text close to the margin. */
  const sheet: Paint = (u, v) =>
    u > 0.01 && u < 0.05 && v > 0.45 && v < 0.55 ? [30, 30, 30] : text(u, v);
  const photo = render({
    width: 480,
    height: 640,
    background: flat(52, 40, 32),
    sheet: { corners, paint: sheet },
  });
  const outside = insetQuad(corners, -2);

  async function page(filter: ScanFilter, quad: Quad) {
    const target = { data: new Uint8ClampedArray(372 * 528 * 4), width: 372, height: 528 };
    await flatten(photo, target, samplingQuad(quad, 480, 640), filter, true);
    const at = (x: number, y: number) => target.data[(y * 372 + x) * 4 + 1]!;
    const border = [
      ...Array.from({ length: 372 }, (_, x) => [at(x, 0), at(x, 527)]).flat(),
      ...Array.from({ length: 528 }, (_, y) => [at(0, y), at(371, y)]).flat(),
    ];
    const bar = Math.min(...Array.from({ length: 24 }, (_, x) => at(x, 264)));
    return { darkest: Math.min(...border), bar };
  }

  it.each(['color', 'gray', 'bw'] as const)('%s: white border, text kept', async (filter) => {
    for (const quad of [outside, corners]) {
      const { darkest, bar } = await page(filter, quad);
      expect(darkest).toBeGreaterThanOrEqual(215);
      expect(bar).toBeLessThan(80);
    }
  });

  it('leaves a whole photo and the stored corners alone', () => {
    const full = fullQuad(480, 640);
    expect(samplingQuad(full, 480, 640)).toBe(full);
    const before = JSON.stringify(outside);
    expect(samplingQuad(outside, 480, 640)).not.toBe(outside);
    expect(JSON.stringify(outside)).toBe(before);
  });
});

describe('long tasks (F8)', () => {
  it('detects the same in steps, yielding in between', async () => {
    const image = render({
      width: 480,
      height: 640,
      background: flat(50),
      sheet: {
        corners: insetQuad(fullQuad(480, 640), 60),
        paint: printed(235, 9),
      },
    });
    const turn = vi.fn(() => Promise.resolve());
    vi.stubGlobal('scheduler', { yield: turn });
    expect(await detectDocumentInSteps(image)).toEqual(detectDocument(image));
    expect(turn.mock.calls.length).toBeGreaterThanOrEqual(3);
    vi.unstubAllGlobals();
  });
});

describe('long tasks (F8)', () => {
  it('yields by elapsed time, so a slow device is not blocked for longer', async () => {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (now += 30));
    const turn = vi.fn(() => Promise.resolve());
    vi.stubGlobal('scheduler', { yield: turn });
    const raster = (side: number) => ({
      data: new Uint8ClampedArray(side * side * 4),
      width: side,
      height: side,
    });
    await flatten(raster(64), raster(320), fullQuad(64, 64), 'original');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    // Ten strips of 32 rows, each over the budget, plus the final turn.
    expect(turn).toHaveBeenCalledTimes(11);
  });
});
