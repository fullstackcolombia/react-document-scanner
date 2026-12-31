/** Previews of the pages for the list; see `core/image-cache`. */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createImageCache, slotOf } from '../../core/image-cache';
import { DocumentScannerError } from '../../core/errors';
import { renderPage } from '../../core/render-page';
import type { ScanPage } from '../../core/types';
import { useLatest } from './useLatest';

export const THUMBNAIL_SIZE = 240;
export const PREVIEW_SIZE = 1200;

const NONE: ReadonlyMap<string, string> = new Map();

export function useImageCache(
  pages: ScanPage[],
  activeId: string | undefined,
  /** False while the list is off screen: nothing new is rendered, deleted pages are freed. */
  visible: boolean,
  onError: (error: DocumentScannerError) => void,
) {
  const report = useLatest(onError);
  const [cache] = useState(() =>
    createImageCache({
      render: ({ page, size }) => renderPage(page, { maxSize: size }),
      onError: (error) =>
        report.current(
          error instanceof DocumentScannerError
            ? error
            : new DocumentScannerError('export-failed', 'The preview failed.', error),
        ),
    }),
  );
  const urls = useSyncExternalStore(cache.subscribe, cache.getUrls, () => NONE);

  useEffect(() => () => cache.clear(), [cache]);

  useEffect(() => {
    const active = pages.find((page) => page.id === activeId);
    const requests = [
      ...(active ? [{ page: active, size: PREVIEW_SIZE }] : []),
      ...pages.map((page) => ({ page, size: THUMBNAIL_SIZE })),
    ];
    cache.sync(visible ? requests : [], new Set(pages.map((page) => page.id)));
  }, [activeId, cache, pages, visible]);

  return (id: string, size: number) => urls.get(slotOf(id, size));
}
