/** Public API of @fullstackcolombia/react-document-scanner. */
export { DocumentScanner } from './component/DocumentScanner';
export type { Labels } from './component/labels';
export type { DocumentScannerHandle, DocumentScannerProps, ScanSource } from './component/types';
export { createPage } from './core/create-page';
export { createPdf } from './core/create-pdf';
export { detectDocument } from './core/detect/detect-document';
export { DocumentScannerError, type DocumentScannerErrorCode } from './core/errors';
export { renderPage } from './core/render-page';
export type {
  Detector,
  ImageOptions,
  PdfOptions,
  Point,
  Quad,
  Rotation,
  ScanFilter,
  ScanPage,
} from './core/types';
