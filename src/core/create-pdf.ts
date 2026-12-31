/** Renders the pages one by one, to keep a single canvas in memory, and assembles the PDF. */
import { encodeSurface, releaseSurface } from './canvas';
import { buildPdf, type PdfImage } from './pdf';
import { renderSurface } from './render-page';
import type { PdfOptions, ScanPage } from './types';

/**
 * Builds a PDF with one image per page.
 *
 * @throws {DocumentScannerError} `export-failed` for an empty list, or any error of `renderPage`.
 */
export async function createPdf(pages: ScanPage[], options: PdfOptions = {}): Promise<Blob> {
  const { quality = 0.9, maxSize = 2480 } = options;
  const images: PdfImage[] = [];
  for (const page of pages) {
    const surface = await renderSurface(page, maxSize);
    try {
      const { width, height } = surface.canvas;
      const blob = await encodeSurface(surface, 'image/jpeg', quality);
      images.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width, height });
    } finally {
      releaseSurface(surface);
    }
  }
  return new Blob([buildPdf(images, options)], { type: 'application/pdf' });
}
