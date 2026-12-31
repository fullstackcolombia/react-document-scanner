/**
 * Colour of the bare paper across the page. Dividing by it removes shadows, uneven light and
 * the colour cast of the lamp while ink keeps its hue.
 */
import type { Raster } from '../types';

export interface Background {
  columns: number;
  rows: number;
  cell: number;
  /** RGB triplets, row by row. */
  color: Float32Array;
}

const CELLS = 32;
const luma = (rgb: ArrayLike<number>, i: number) =>
  0.299 * rgb[i]! + 0.587 * rgb[i + 1]! + 0.114 * rgb[i + 2]!;

/**
 * Mean colour of the brightest quarter of one cell. A histogram finds the cut: sorting the
 * pixels of every cell blocked the page for almost a second.
 */
function paperColor({ data, width, height }: Raster, x0: number, y0: number, cell: number) {
  const x1 = Math.min(width, x0 + cell);
  const y1 = Math.min(height, y0 + cell);
  const counts = new Uint32Array(256);
  const sums = new Float64Array(256 * 3);
  let total = 0;
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2, total++) {
      const p = (y * width + x) * 4;
      const level = (77 * data[p]! + 150 * data[p + 1]! + 29 * data[p + 2]!) >> 8;
      counts[level]!++;
      for (let c = 0; c < 3; c++) sums[level * 3 + c]! += data[p + c]!;
    }
  }
  const color = [0, 0, 0];
  let taken = 0;
  for (let level = 255; level >= 0 && taken * 4 < total; level--) {
    taken += counts[level]!;
    for (let c = 0; c < 3; c++) color[c]! += sums[level * 3 + c]!;
  }
  return color.map((sum) => sum / taken);
}

/** Applies `pick` to every 3x3 neighbourhood of the grid. */
function neighbourhood(
  { columns, rows, color }: Background,
  pick: (source: Float32Array, cells: number[], out: Float32Array, at: number) => void,
): Float32Array {
  const out = new Float32Array(color.length);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const cells: number[] = [];
      for (let j = Math.max(0, y - 1); j <= Math.min(rows - 1, y + 1); j++) {
        for (let i = Math.max(0, x - 1); i <= Math.min(columns - 1, x + 1); i++) {
          cells.push((j * columns + i) * 3);
        }
      }
      pick(color, cells, out, (y * columns + x) * 3);
    }
  }
  return out;
}

export function estimateBackground(image: Raster): Background {
  const cell = Math.max(8, Math.ceil(Math.max(image.width, image.height) / CELLS));
  const columns = Math.ceil(image.width / cell);
  const rows = Math.ceil(image.height / cell);
  const color = new Float32Array(columns * rows * 3);
  for (let i = 0; i < columns * rows; i++) {
    const x = (i % columns) * cell;
    const y = Math.floor(i / columns) * cell;
    color.set(paperColor(image, x, y, cell), i * 3);
  }
  const grid: Background = { columns, rows, cell, color };
  // Cells covered by a stamp, a title or a photo borrow the paper of their neighbours.
  grid.color = neighbourhood(grid, (source, cells, out, at) => {
    const best = cells.reduce((a, b) => (luma(source, b) > luma(source, a) ? b : a));
    out.set(source.subarray(best, best + 3), at);
  });
  grid.color = neighbourhood(grid, (source, cells, out, at) => {
    for (let c = 0; c < 3; c++) {
      out[at + c] = cells.reduce((sum, i) => sum + source[i + c]!, 0) / cells.length;
    }
  });
  // Large dark areas must stay dark instead of being taken for paper in shadow.
  let brightest = 0;
  for (let i = 0; i < grid.color.length; i += 3)
    brightest = Math.max(brightest, luma(grid.color, i));
  for (let i = 0; i < grid.color.length; i += 3) {
    const lift = Math.max(1, (0.4 * brightest) / Math.max(1, luma(grid.color, i)));
    for (let c = 0; c < 3; c++) grid.color[i + c] = Math.max(1, grid.color[i + c]! * lift);
  }
  return grid;
}
