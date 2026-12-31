/** Pixel size of the flattened page: true proportion, never beyond the photographed detail. */
import { estimateAspectRatio } from '../aspect-ratio';
import { distance, fullQuad } from '../geometry';
import type { ScanPage } from '../types';

/**
 * The longest side matches the longest edge of the sheet in the photo, capped at `maxSize`,
 * before rotation is applied.
 */
export function outputSize(
  { width, height, corners }: Pick<ScanPage, 'width' | 'height' | 'corners'>,
  maxSize: number,
): { width: number; height: number } {
  const quad = corners ?? fullQuad(width, height);
  const ratio = corners ? estimateAspectRatio(corners, width, height) : width / height;
  const longest = Math.max(...quad.map((p, i) => distance(p, quad[(i + 1) % 4]!)));
  const long = Math.min(maxSize, longest);
  return {
    width: Math.max(1, Math.round(ratio >= 1 ? long : long * ratio)),
    height: Math.max(1, Math.round(ratio >= 1 ? long / ratio : long)),
  };
}
