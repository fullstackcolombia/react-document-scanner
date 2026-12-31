/** Editing the list of pages (DS-10): filter, rotation, order, deletion and undo. */
import { useCallback, useState } from 'react';
import { type DocumentScannerError, pageLimitError } from '../../core/errors';
import { movePage, type Removal, removalOf, restorePage } from '../../core/page-list';
import type { Rotation, ScanFilter, ScanPage } from '../../core/types';
import type { usePages } from './usePages';

interface Options {
  store: ReturnType<typeof usePages>;
  maxPages: number;
  onSelect: (id: string | undefined) => void;
  onError: (error: DocumentScannerError) => void;
}

export function usePageActions({ store, maxPages, onSelect, onError }: Options) {
  const { commit, getPages } = store;
  const [removals, setRemovals] = useState<Removal[]>([]);

  const edit = useCallback(
    (id: string, change: (page: ScanPage) => Partial<ScanPage>) => {
      if (!getPages().some((page) => page.id === id)) return;
      commit((pages) => pages.map((p) => (p.id === id ? { ...p, ...change(p) } : p)));
    },
    [commit, getPages],
  );

  const setFilter = useCallback(
    (id: string, filter: ScanFilter) => edit(id, () => ({ filter })),
    [edit],
  );

  const rotate = useCallback(
    (id: string) => edit(id, (p) => ({ rotation: ((p.rotation + 90) % 360) as Rotation })),
    [edit],
  );

  const move = useCallback(
    (id: string, to: number) => {
      if (movePage(getPages(), id, to) === getPages()) return;
      // The selection follows the page, not the position.
      onSelect(id);
      commit((pages) => movePage(pages, id, to));
    },
    [commit, getPages, onSelect],
  );

  const remove = useCallback(
    (id: string) => {
      const removal = removalOf(getPages(), id);
      if (!removal) return;
      setRemovals((list) => [...list, removal]);
      commit((pages) => pages.filter((p) => p.id !== id));
      const rest = getPages();
      onSelect(rest[Math.min(removal.index, rest.length - 1)]?.id);
    },
    [commit, getPages, onSelect],
  );

  /** Brings back the last deleted page. */
  const undo = useCallback(() => {
    const removal = removals.at(-1);
    if (!removal) return;
    if (getPages().length >= maxPages) {
      onError(pageLimitError());
      return;
    }
    setRemovals((list) => list.slice(0, -1));
    commit((pages) => restorePage(pages, removal));
    onSelect(removal.page.id);
  }, [commit, getPages, maxPages, onError, onSelect, removals]);

  const forget = useCallback(() => setRemovals([]), []);

  return { setFilter, rotate, move, remove, undo, forget, canUndo: removals.length > 0 };
}
