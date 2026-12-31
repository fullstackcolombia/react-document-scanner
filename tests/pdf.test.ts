import { describe, expect, it } from 'vitest';
import { createPdf } from '../src';
import { buildPdf, type PdfImage } from '../src/core/pdf';

const image = (width: number, height: number): PdfImage => ({
  jpeg: new Uint8Array([0xff, 0xd8, 0, 10, 13, 255, 0xff, 0xd9]),
  width,
  height,
});

const latin1 = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join('');
const boxes = (text: string) =>
  [...text.matchAll(/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => [+m[1]!, +m[2]!]);
const placements = (text: string) =>
  [...text.matchAll(/q ([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm/g)].map((m) =>
    m.slice(1).map(Number),
  );

describe('buildPdf', () => {
  it('writes a cross-reference table with exact offsets and the JPEG untouched', () => {
    const images = [image(1754, 2480), image(2480, 900)];
    const text = latin1(buildPdf(images));
    const start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe('xref');
    const entries = [...text.slice(start).matchAll(/(\d{10}) 00000 n \n/g)];
    expect(entries).toHaveLength(9);
    entries.forEach((entry, i) => {
      expect(text.slice(Number(entry[1])).startsWith(`${i + 1} 0 obj\n`)).toBe(true);
    });
    expect(text).toContain('/Count 2');
    expect(text.split(latin1(images[0]!.jpeg))).toHaveLength(3);
    expect(text).toContain('/Filter /DCTDecode /Length 8');
  });

  it('follows the proportion of each page in auto size, adding the margin', () => {
    const text = latin1(buildPdf([image(1754, 2480), image(2480, 900)], { margin: 10 }));
    const [first, second] = boxes(text);
    expect((first![0]! - 20) / (first![1]! - 20)).toBeCloseTo(1754 / 2480, 3);
    expect((second![0]! - 20) / (second![1]! - 20)).toBeCloseTo(2480 / 900, 3);
  });

  it.each([
    ['a4', [595.28, 841.89]],
    ['letter', [612, 792]],
  ] as const)('%s turns with the page and never distorts it', (pageSize, [short, long]) => {
    const text = latin1(buildPdf([image(1000, 1500), image(1500, 500)], { pageSize, margin: 20 }));
    expect(boxes(text)).toEqual([
      [short, long],
      [long, short],
    ]);
    placements(text).forEach(([w, h, x, y], i) => {
      expect(w! / h!).toBeCloseTo(i === 0 ? 1000 / 1500 : 3, 3);
      expect(Math.min(x!, y!)).toBeCloseTo(20, 1);
    });
  });

  it('encodes the title as UTF-16BE with byte order mark', () => {
    const text = latin1(buildPdf([image(10, 10)], { title: 'Cédula ñ' }));
    expect(text).toContain('/Title <FEFF004300E900640075006C0061002000F1>');
  });

  it('refuses an empty list and an impossible margin', async () => {
    expect(() => buildPdf([])).toThrow('at least one page');
    expect(() => buildPdf([image(10, 10)], { pageSize: 'a4', margin: 400 })).toThrow('margin');
    await expect(createPdf([])).rejects.toMatchObject({ code: 'export-failed' });
  });
});
