/** The only module that touches the browser: decoding photos and encoding canvases. */
import { DocumentScannerError } from './errors';

export interface Surface {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
}

/**
 * An `OffscreenCanvas` where there is one, because it encodes away from the main thread.
 *
 * Always in main memory (`willReadFrequently`): encoding a 12 megapixel canvas kept by the GPU
 * blocks the page for more than 150 ms while it is read back, against some 25 ms.
 */
export function createSurface(width: number, height: number): Surface {
  let canvas: Surface['canvas'];
  if (typeof OffscreenCanvas !== 'undefined') {
    canvas = new OffscreenCanvas(width, height);
  } else if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
  } else {
    throw new DocumentScannerError('unsupported', 'Images can only be processed in a browser.');
  }
  const context = canvas.getContext('2d', {
    willReadFrequently: true,
  }) as Surface['context'] | null;
  if (!context) throw new DocumentScannerError('unsupported', 'A 2D canvas is not available.');
  return { canvas, context };
}

/** Frees the pixel memory without waiting for the garbage collector. */
export function releaseSurface({ canvas }: Surface): void {
  canvas.width = canvas.height = 0;
}

/**
 * Decodes a photo upright, following its EXIF orientation, optionally cropping and resizing it
 * while decoding, which browsers do away from the main thread. The caller must `close()` it.
 *
 * @throws {DocumentScannerError} `invalid-file` or `unsupported`.
 */
export async function decodeImage(
  blob: Blob,
  crop?: { x: number; y: number; width: number; height: number },
  size?: { width: number; height: number },
): Promise<ImageBitmap> {
  if (typeof createImageBitmap === 'undefined') {
    throw new DocumentScannerError('unsupported', 'Images can only be processed in a browser.');
  }
  const options: ImageBitmapOptions = {
    imageOrientation: 'from-image',
    ...(size && { resizeWidth: size.width, resizeHeight: size.height, resizeQuality: 'high' }),
  };
  try {
    return await (crop
      ? createImageBitmap(blob, crop.x, crop.y, crop.width, crop.height, options)
      : createImageBitmap(blob, options));
  } catch (error) {
    throw new DocumentScannerError('invalid-file', 'The file is not a readable image.', error);
  }
}

/** Draws a region of the photo, resized, over white so that transparency does not turn black. */
export function drawRegion(
  bitmap: ImageBitmap,
  region: { x: number; y: number; width: number; height: number },
  width: number,
  height: number,
): Surface {
  const surface = createSurface(width, height);
  const { context } = surface;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, region.x, region.y, region.width, region.height, 0, 0, width, height);
  return surface;
}

export async function encodeSurface(
  { canvas }: Surface,
  type: string,
  quality: number,
): Promise<Blob> {
  const fail = (error?: unknown) =>
    new DocumentScannerError('export-failed', 'The image could not be encoded.', error);
  try {
    if ('convertToBlob' in canvas) return await canvas.convertToBlob({ type, quality });
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
    if (blob) return blob;
  } catch (error) {
    throw fail(error);
  }
  throw fail();
}
