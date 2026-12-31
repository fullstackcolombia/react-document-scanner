/** Turns a photo into a page (DS-04): upright copy of the picture plus the detected corners. */
import { decodeImage, drawRegion, encodeSurface, releaseSurface } from './canvas';
import { detectDocumentInSteps } from './detect/detect-document';
import { findCorners, fit } from './find-corners';
import { pause } from './pause';
import { isPlainJpeg } from './plain-jpeg';
import type { Detector, ScanFilter, ScanPage } from './types';

/** Longest side kept of the original; larger canvases fail on some phones. */
const MAX_SOURCE = 4096;

let counter = 0;
/** `crypto.randomUUID` needs HTTPS, which picking files does not. */
const createId = () =>
  `page-${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

async function copy(bitmap: ImageBitmap, width: number, height: number): Promise<Blob> {
  const region = { x: 0, y: 0, width: bitmap.width, height: bitmap.height };
  await pause();
  const surface = drawRegion(bitmap, region, width, height);
  try {
    await pause();
    return await encodeSurface(surface, 'image/jpeg', 0.95);
  } finally {
    releaseSurface(surface);
  }
}

/**
 * Creates a page from a photo. The stored `source` is a JPEG already turned according to the
 * EXIF data, so its pixels match `width`, `height` and `corners`. It carries no EXIF data, hence
 * no location either.
 *
 * @param options.detect Set it to `false` to keep the whole photo.
 * @param options.filter Default `color`.
 * @param options.detector Replaces the built-in sheet detector.
 * @throws {DocumentScannerError} `invalid-file`, `unsupported`, `export-failed` or, for a
 * failing custom detector, `detector-failed`.
 */
export async function createPage(
  source: Blob,
  options: { detect?: boolean; filter?: ScanFilter; detector?: Detector } = {},
): Promise<ScanPage> {
  const { detect = true, filter = 'color', detector = detectDocumentInSteps } = options;
  const bitmap = await decodeImage(source);
  try {
    const { width, height } = fit(bitmap.width, bitmap.height, MAX_SOURCE);
    const fits = width === bitmap.width && height === bitmap.height;
    const upright =
      fits && (await isPlainJpeg(source)) ? source : await copy(bitmap, width, height);
    const corners = detect ? await findCorners(bitmap, detector, width, height) : null;
    return { id: createId(), source: upright, width, height, corners, rotation: 0, filter };
  } finally {
    bitmap.close();
  }
}
