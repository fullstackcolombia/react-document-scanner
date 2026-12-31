/** Perspective correction with bilinear sampling, one horizontal strip at a time. */
import type { Homography } from '../homography';
import type { Raster } from '../types';

/**
 * Fills rows `from` to `to` of `target`. `h` maps target coordinates to source coordinates,
 * both measured from the outer corner of the first pixel.
 */
export function warpRows(
  source: Raster,
  target: Raster,
  h: Homography,
  from: number,
  to: number,
): void {
  const { data: src, width: sw, height: sh } = source;
  const { data: out, width } = target;
  const maxX = sw - 1;
  const maxY = sh - 1;
  for (let y = from; y < to; y++) {
    const cy = y + 0.5;
    let i = y * width * 4;
    for (let x = 0; x < width; x++, i += 4) {
      const cx = x + 0.5;
      const w = h[6] * cx + h[7] * cy + h[8];
      let u = (h[0] * cx + h[1] * cy + h[2]) / w - 0.5;
      let v = (h[3] * cx + h[4] * cy + h[5]) / w - 0.5;
      u = u < 0 ? 0 : u > maxX ? maxX : u;
      v = v < 0 ? 0 : v > maxY ? maxY : v;
      const x0 = u | 0;
      const y0 = v | 0;
      const fx = u - x0;
      const fy = v - y0;
      const p = (y0 * sw + x0) * 4;
      const right = x0 < maxX ? 4 : 0;
      const down = y0 < maxY ? sw * 4 : 0;
      for (let c = 0; c < 3; c++) {
        const top = src[p + c]! + (src[p + right + c]! - src[p + c]!) * fx;
        const low = src[p + down + c]!;
        const bottom = low + (src[p + down + right + c]! - low) * fx;
        out[i + c] = top + (bottom - top) * fy;
      }
      out[i + 3] = 255;
    }
  }
}
