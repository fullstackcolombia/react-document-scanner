/** Runs a detector over a reduced copy of a photo and returns corners in photo pixels. */
import { decodeImage, drawRegion, releaseSurface } from './canvas';
import { detectDocumentInSteps } from './detect/detect-document';
import { DocumentScannerError } from './errors';
import { isValidQuad, scaleQuad } from './geometry';
import { pause } from './pause';
import type { Detector, Quad } from './types';

const FRAME_SIZE = 640;

export function fit(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** @throws {DocumentScannerError} `detector-failed` when a custom detector throws. */
export async function findCorners(
  bitmap: ImageBitmap,
  detector: Detector,
  width: number,
  height: number,
): Promise<Quad | null> {
  const size = fit(width, height, FRAME_SIZE);
  await pause();
  // Shrinking through a bitmap spares the canvas from resampling millions of pixels at once.
  const small = await createImageBitmap(bitmap, {
    resizeWidth: size.width,
    resizeHeight: size.height,
    resizeQuality: 'high',
  });
  const region = { x: 0, y: 0, width: small.width, height: small.height };
  const surface = drawRegion(small, region, size.width, size.height);
  small.close();
  try {
    await pause();
    const frame = surface.context.getImageData(0, 0, size.width, size.height);
    await pause();
    let found: Quad | null;
    try {
      found = await detector(frame);
    } catch (error) {
      if (error instanceof DocumentScannerError) throw error;
      throw new DocumentScannerError('detector-failed', 'The sheet detector failed.', error);
    }
    if (!found || !isValidQuad(found)) return null;
    return scaleQuad(found, width / size.width, height / size.height);
  } finally {
    releaseSurface(surface);
  }
}

/** Detects the sheet again on the stored photo of a page. */
export async function findCornersIn(
  page: { source: Blob; width: number; height: number },
  detector: Detector = detectDocumentInSteps,
): Promise<Quad | null> {
  const bitmap = await decodeImage(page.source);
  try {
    return await findCorners(bitmap, detector, page.width, page.height);
  } finally {
    bitmap.close();
  }
}
