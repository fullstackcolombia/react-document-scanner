/**
 * Removes the sliver of table left around a sheet when the corners fall a couple of pixels
 * outside it, which the clean-up filters would turn into a broken black frame. The corners stored
 * in the page are never touched; this only affects the rendered image.
 */
import { isFullPhoto } from '../corners';
import { distance, insetQuad, isValidQuad } from '../geometry';
import type { Quad, Raster } from '../types';

/** Share of the longest side given up on each edge, in photo pixels, and its minimum. */
const INSET = 0.004;
const MIN_INSET = 2;
/** Deepest run of dark pixels, from the border, that counts as rim. */
const BAND = 0.008;
const DARK = 215;

/** Where to sample a cropped page. A page that is the whole photo is left as it is. */
export function samplingQuad(corners: Quad, width: number, height: number): Quad {
  if (isFullPhoto(corners, width, height)) return corners;
  const longest = Math.max(...corners.map((p, i) => distance(p, corners[(i + 1) % 4]!)));
  const inner = insetQuad(corners, Math.max(MIN_INSET, INSET * longest));
  return isValidQuad(inner) ? inner : corners;
}

/**
 * Whitens, on a filtered image, the dark pixels that are connected to the border within a thin
 * band. Ink that does not reach the very edge is never touched.
 */
export function cleanRim({ data, width, height }: Raster): void {
  const depth = Math.max(3, Math.round(BAND * Math.max(width, height)));
  // The green channel stands for the luminance: red ink and blue ink are both dark in it.
  const walk = (start: number, step: number) => {
    for (let k = 0; k < depth; k++) {
      const i = (start + k * step) * 4;
      if (data[i + 1]! >= DARK) return;
      data[i] = data[i + 1] = data[i + 2] = 255;
    }
  };
  for (let x = 0; x < width; x++) {
    walk(x, width);
    walk((height - 1) * width + x, -width);
  }
  for (let y = 0; y < height; y++) {
    walk(y * width, 1);
    walk(y * width + width - 1, -1);
  }
}
