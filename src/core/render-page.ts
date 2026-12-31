/** Single rendering engine for previews and exports (DS-04); only the resolution changes. */
import {
  createSurface,
  decodeImage,
  drawRegion,
  encodeSurface,
  releaseSurface,
  type Surface,
} from './canvas';
import { isFullPhoto } from './corners';
import { DocumentScannerError } from './errors';
import { fullQuad, rotateQuad } from './geometry';
import { flatten } from './render/flatten';
import { pause } from './pause';
import { outputSize } from './render/output-size';
import { samplingQuad } from './render/rim';
import type { ImageOptions, Quad, ScanPage } from './types';

/**
 * Reads only the part of the photo around the sheet, reduced to the resolution that will be
 * used. It bounds memory and avoids the aliasing of sampling a much larger picture.
 */
async function readSheet(page: ScanPage, longSide: number) {
  const quad = page.corners ?? fullQuad(page.width, page.height);
  const xs = quad.map((p) => p.x);
  const ys = quad.map((p) => p.y);
  const x = Math.max(0, Math.floor(Math.min(...xs)));
  const y = Math.max(0, Math.floor(Math.min(...ys)));
  const region = {
    x,
    y,
    width: Math.max(1, Math.min(page.width, Math.ceil(Math.max(...xs))) - x),
    height: Math.max(1, Math.min(page.height, Math.ceil(Math.max(...ys))) - y),
  };
  const scale = Math.min(1, longSide / Math.max(region.width, region.height));
  const width = Math.max(1, Math.round(region.width * scale));
  const height = Math.max(1, Math.round(region.height * scale));
  const bitmap = await decodeImage(page.source, region, { width, height });
  await pause();
  try {
    const whole = { x: 0, y: 0, width: bitmap.width, height: bitmap.height };
    const surface = drawRegion(bitmap, whole, width, height);
    await pause();
    try {
      return {
        pixels: surface.context.getImageData(0, 0, width, height),
        corners: quad.map((p) => ({
          x: ((p.x - x) * width) / region.width,
          y: ((p.y - y) * height) / region.height,
        })) as Quad,
      };
    } finally {
      releaseSurface(surface);
    }
  } finally {
    bitmap.close();
  }
}

/** Draws the finished page on a new canvas, which the caller must release. */
export async function renderSurface(page: ScanPage, maxSize: number): Promise<Surface> {
  if (!(maxSize >= 1)) {
    throw new DocumentScannerError('export-failed', 'maxSize must be a positive number.');
  }
  const size = outputSize(page, maxSize);
  const turned = page.rotation % 180 !== 0;
  const width = turned ? size.height : size.width;
  const height = turned ? size.width : size.height;
  // The sheet may be foreshortened in the photo, hence the margin over the output size.
  const corners = page.corners && samplingQuad(page.corners, page.width, page.height);
  const cropped = !!corners && !isFullPhoto(corners, page.width, page.height);
  const sheet = await readSheet({ ...page, corners }, Math.ceil(Math.max(width, height) * 1.5));
  await pause();
  const surface = createSurface(width, height);
  try {
    const target = surface.context.createImageData(width, height);
    const turnedQuad = rotateQuad(sheet.corners, page.rotation);
    await flatten(sheet.pixels, target, turnedQuad, page.filter, cropped);
    surface.context.putImageData(target, 0, 0);
    return surface;
  } catch (error) {
    releaseSurface(surface);
    throw error;
  }
}

/**
 * Renders a page with its perspective corrected, rotation and filter applied.
 *
 * @throws {DocumentScannerError} `invalid-file`, `unsupported` or `export-failed`.
 */
export async function renderPage(page: ScanPage, options: ImageOptions = {}): Promise<Blob> {
  const { type = 'image/jpeg', quality = 0.9, maxSize = 2480 } = options;
  const surface = await renderSurface(page, maxSize);
  try {
    return await encodeSurface(surface, type, quality);
  } finally {
    releaseSurface(surface);
  }
}
