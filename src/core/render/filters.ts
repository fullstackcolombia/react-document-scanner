/** Clean-up filters, applied in place to a range of rows so the caller can pause between them. */
import type { Raster, ScanFilter } from '../types';
import type { Background } from './background';

/** Lookup from the pixel-to-paper ratio (scaled to 0..511) to the output level. */
function levels(black: number, white: number): Uint8ClampedArray {
  const table = new Uint8ClampedArray(512);
  for (let v = 0; v < 512; v++) table[v] = ((v - black) * 255) / (white - black);
  return table;
}

const TONE = levels(30, 232);
const INK = levels(150, 215);

/** Index and weight of the two grid cells around each coordinate. */
function axis(length: number, cell: number, count: number) {
  return Array.from({ length }, (_, i) => {
    const at = Math.min(count - 1, Math.max(0, (i + 0.5) / cell - 0.5));
    const low = Math.floor(at);
    return { low, high: Math.min(count - 1, low + 1), weight: at - low };
  });
}

/**
 * Flattens the illumination and then keeps the colour (`color`), drops it (`gray`) or pushes
 * the result to black and white (`bw`).
 */
export function filterRows(
  image: Raster,
  filter: Exclude<ScanFilter, 'original'>,
  { columns, rows, cell, color }: Background,
  from: number,
  to: number,
): void {
  const { data, width, height } = image;
  const xs = axis(width, cell, columns);
  const ys = axis(height, cell, rows);
  const pixel = [0, 0, 0];
  for (let y = from; y < to; y++) {
    const row = ys[y]!;
    let i = y * width * 4;
    for (let x = 0; x < width; x++, i += 4) {
      const col = xs[x]!;
      const a = (row.low * columns + col.low) * 3;
      const b = (row.low * columns + col.high) * 3;
      const c = (row.high * columns + col.low) * 3;
      const d = (row.high * columns + col.high) * 3;
      for (let k = 0; k < 3; k++) {
        const top = color[a + k]! + (color[b + k]! - color[a + k]!) * col.weight;
        const bottom = color[c + k]! + (color[d + k]! - color[c + k]!) * col.weight;
        pixel[k] = Math.min(511, (data[i + k]! * 255) / (top + (bottom - top) * row.weight)) | 0;
      }
      if (filter === 'color') {
        for (let k = 0; k < 3; k++) data[i + k] = TONE[pixel[k]!]!;
        continue;
      }
      const gray = (77 * pixel[0]! + 150 * pixel[1]! + 29 * pixel[2]!) >> 8;
      data[i] = data[i + 1] = data[i + 2] = (filter === 'bw' ? INK : TONE)[gray]!;
    }
  }
}
