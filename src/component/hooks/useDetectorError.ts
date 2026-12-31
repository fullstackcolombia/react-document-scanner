/** A failing custom detector is reported once, not on every frame or every picture. */
import { useCallback, useRef } from 'react';
import { DocumentScannerError } from '../../core/errors';
import type { Detector } from '../../core/types';

export function useDetectorError(
  detector: Detector | undefined,
  report: (error: DocumentScannerError) => void,
) {
  // The detector already reported; replacing it arms the warning again.
  const reported = useRef<Detector | undefined | null>(null);
  return useCallback(
    (error: unknown) => {
      if (reported.current === detector) return;
      reported.current = detector;
      report(
        error instanceof DocumentScannerError
          ? error
          : new DocumentScannerError('detector-failed', 'The sheet detector failed.', error),
      );
    },
    [detector, report],
  );
}
