/** Reduced, smoothed luminance and its gradient: the only input of the sheet detector. */
import type { Raster } from '../types';

export interface Field {
  width: number;
  height: number;
  /** Source pixels per field pixel. */
  scaleX: number;
  scaleY: number;
  gray: Float32Array;
  gx: Float32Array;
  gy: Float32Array;
  /** Length of the gradient. */
  mag: Float32Array;
}

/** Averages at most 3x3 samples per pixel, which bounds the cost for any frame size. */
function reduce({ data, width, height }: Raster, maxSide: number) {
  const scale = Math.max(1, Math.max(width, height) / maxSide);
  const w = Math.max(1, Math.round(width / scale));
  const h = Math.max(1, Math.round(height / scale));
  const sx = width / w;
  const sy = height / h;
  const n = Math.min(3, Math.ceil(Math.max(sx, sy)));
  // Byte offsets of the sampled columns, computed once for every row.
  const columns = new Int32Array(w * n);
  for (let i = 0; i < w * n; i++) columns[i] = Math.floor(((i + 0.5) / n) * sx) * 4;
  const gray = new Float32Array(w * h);
  const sums = new Int32Array(w);
  for (let y = 0; y < h; y++) {
    sums.fill(0);
    for (let j = 0; j < n; j++) {
      const row = Math.floor((y + (j + 0.5) / n) * sy) * width * 4;
      for (let x = 0, i = 0; x < w; x++) {
        let sum = 0;
        for (const end = i + n; i < end; i++) {
          const p = row + columns[i]!;
          sum += 77 * data[p]! + 150 * data[p + 1]! + 29 * data[p + 2]!;
        }
        sums[x]! += sum;
      }
    }
    for (let x = 0; x < w; x++) gray[y * w + x] = sums[x]! / (256 * n * n);
  }
  return { gray, width: w, height: h, scaleX: sx, scaleY: sy };
}

/** One pass of the [1 4 6 4 1] binomial filter along rows (`step` 1) or columns. */
function blur(src: Float32Array, width: number, height: number, step: number): Float32Array {
  const out = new Float32Array(src.length);
  const alongRows = step === 1;
  const last = (alongRows ? width : height) - 1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const pos = alongRows ? x : y;
      // Neighbours outside the picture repeat the border pixel.
      const back1 = pos > 0 ? i - step : i;
      const back2 = pos > 1 ? back1 - step : back1;
      const next1 = pos < last ? i + step : i;
      const next2 = pos < last - 1 ? next1 + step : next1;
      out[i] = (src[back2]! + src[next2]! + 4 * (src[back1]! + src[next1]!) + 6 * src[i]!) / 16;
    }
  }
  return out;
}

export function buildField(image: Raster, maxSide: number): Field {
  const reduced = reduce(image, maxSide);
  const { width, height } = reduced;
  const gray = blur(blur(reduced.gray, width, height, 1), width, height, width);
  const gx = new Float32Array(gray.length);
  const gy = new Float32Array(gray.length);
  const mag = new Float32Array(gray.length);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const nw = gray[i - width - 1]!;
      const ne = gray[i - width + 1]!;
      const sw = gray[i + width - 1]!;
      const se = gray[i + width + 1]!;
      gx[i] = (ne + 2 * gray[i + 1]! + se - nw - 2 * gray[i - 1]! - sw) / 8;
      gy[i] = (sw + 2 * gray[i + width]! + se - nw - 2 * gray[i - width]! - ne) / 8;
      // Math.hypot is several times slower and this runs for every frame.
      mag[i] = Math.sqrt(gx[i]! * gx[i]! + gy[i]! * gy[i]!);
    }
  }
  return { ...reduced, gray, gx, gy, mag };
}

/** Index of the pixel nearest to a point, clamped to the field. */
export function indexAt({ width, height }: Field, x: number, y: number): number {
  const col = x < 0 ? 0 : x > width - 1 ? width - 1 : (x + 0.5) | 0;
  const row = y < 0 ? 0 : y > height - 1 ? height - 1 : (y + 0.5) | 0;
  return row * width + col;
}

/** Gradient magnitude an edge must reach, raised for noisy or grainy frames. */
export function edgeThreshold({ mag }: Field): number {
  // Median from a histogram of tenths: sorting took as long as a whole detection stage.
  const counts = new Uint32Array(100);
  let total = 0;
  for (let i = 0; i < mag.length; i += 7, total++) counts[Math.min(99, (mag[i]! * 10) | 0)]!++;
  let median = 0;
  for (let seen = counts[0]!; seen * 2 < total; seen += counts[++median]!);
  return Math.min(9, Math.max(2.2, (2.5 * (median + 0.5)) / 10));
}

/** Distance, in field pixels, at which both sides of an edge are compared. */
export const STEP_REACH = 5;
/** Least luminance difference between both sides of a sheet border. */
export const MIN_STEP = 9;
