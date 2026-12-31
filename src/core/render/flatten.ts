/** The whole pixel pipeline of a page, split into strips that yield to the event loop. */
import { DocumentScannerError } from '../errors';
import { fullQuad, isValidQuad } from '../geometry';
import { computeHomography } from '../homography';
import type { Quad, Raster, ScanFilter } from '../types';
import { pause } from '../pause';
import { estimateBackground } from './background';
import { filterRows } from './filters';
import { cleanRim } from './rim';
import { warpRows } from './warp';

const STRIP = 32;
/** Longest stretch without yielding. Measured, because a phone can be ten times slower. */
const BUDGET_MS = 24;

async function inStrips(height: number, work: (from: number, to: number) => void) {
  let resumed = performance.now();
  for (let y = 0; y < height; y += STRIP) {
    work(y, Math.min(height, y + STRIP));
    if (performance.now() - resumed < BUDGET_MS) continue;
    await pause();
    resumed = performance.now();
  }
  await pause();
}

/**
 * Fills `target` with the area of `source` delimited by `corners`, then applies `filter`.
 *
 * @throws {DocumentScannerError} `export-failed` for crossed or collapsed corners.
 */
export async function flatten(
  source: Raster,
  target: Raster,
  corners: Quad,
  filter: ScanFilter,
  /** The corners crop the photo, so dark slivers along the border are table, not content. */
  cropped = false,
): Promise<void> {
  const matrix = isValidQuad(corners)
    ? computeHomography(fullQuad(target.width, target.height), corners)
    : null;
  if (!matrix) {
    throw new DocumentScannerError('export-failed', 'The page corners are crossed or collapsed.');
  }
  await inStrips(target.height, (from, to) => warpRows(source, target, matrix, from, to));
  if (filter === 'original') return;
  const background = estimateBackground(target);
  await pause();
  await inStrips(target.height, (from, to) => filterRows(target, filter, background, from, to));
  if (cropped) cleanRim(target);
}
