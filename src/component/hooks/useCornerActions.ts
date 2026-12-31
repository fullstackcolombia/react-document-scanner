/** What the corner review asks of the pages: detect again and apply the confirmed corners. */
import { useCallback } from 'react';
import type { DocumentScannerError } from '../../core/errors';
import { findCornersIn } from '../../core/find-corners';
import type { Detector, Quad, ScanPage } from '../../core/types';
import type { usePages } from './usePages';

interface Options {
  store: ReturnType<typeof usePages>;
  detector: Detector | undefined;
  onDone: () => void;
  onError: (error: DocumentScannerError) => void;
}

export function useCornerActions({ store, detector, onDone, onError }: Options) {
  const { commit, getPages } = store;

  const detectAgain = useCallback(
    async (page: ScanPage): Promise<Quad | null> => {
      try {
        return await findCornersIn(page, detector);
      } catch (error) {
        onError(error as DocumentScannerError);
        return null;
      }
    },
    [detector, onError],
  );

  const confirmCorners = useCallback(
    (id: string, corners: Quad) => {
      const page = getPages().find((p) => p.id === id);
      if (page && JSON.stringify(page.corners) !== JSON.stringify(corners)) {
        commit((pages) => pages.map((p) => (p.id === id ? { ...p, corners } : p)));
      }
      onDone();
    },
    [commit, getPages, onDone],
  );

  return { detectAgain, confirmCorners };
}
