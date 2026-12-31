/** One error class for the whole library, so callers branch on a stable code. */

export type DocumentScannerErrorCode =
  | 'insecure-context'
  | 'unsupported'
  | 'permission-denied'
  | 'camera-not-found'
  | 'camera-in-use'
  | 'camera-failed'
  | 'camera-not-ready'
  | 'invalid-file'
  | 'max-pages'
  | 'detector-failed'
  | 'export-failed';

/** Every failure raised by the library; branch on `code`, not on the message. */
export class DocumentScannerError extends Error {
  readonly code: DocumentScannerErrorCode;
  readonly cause?: unknown;

  constructor(code: DocumentScannerErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'DocumentScannerError';
    this.code = code;
    this.cause = cause;
  }
}

export const pageLimitError = () =>
  new DocumentScannerError('max-pages', 'The page limit has been reached.');
