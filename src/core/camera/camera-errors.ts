/** Turns the failures of `getUserMedia` into the stable codes of the library. */
import { DocumentScannerError, type DocumentScannerErrorCode } from '../errors';

const CODES: Record<string, DocumentScannerErrorCode> = {
  NotAllowedError: 'permission-denied',
  PermissionDeniedError: 'permission-denied',
  SecurityError: 'permission-denied',
  NotFoundError: 'camera-not-found',
  DevicesNotFoundError: 'camera-not-found',
  OverconstrainedError: 'camera-not-found',
  NotReadableError: 'camera-in-use',
  TrackStartError: 'camera-in-use',
};

export function cameraError(error: unknown): DocumentScannerError {
  if (error instanceof DocumentScannerError) return error;
  const name = (error as { name?: string } | null)?.name ?? '';
  return new DocumentScannerError(
    CODES[name] ?? 'camera-failed',
    `The camera could not be started${name ? ` (${name})` : ''}.`,
    error,
  );
}

/**
 * The media devices of the browser.
 *
 * @throws {DocumentScannerError} `insecure-context` or `unsupported`.
 */
export function mediaDevices(): MediaDevices {
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    throw new DocumentScannerError('insecure-context', 'The camera needs HTTPS or localhost.');
  }
  const devices = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
  if (!devices?.getUserMedia) {
    throw new DocumentScannerError('unsupported', 'This browser cannot open the camera.');
  }
  return devices;
}
