/**
 * Pages, controlled or not. Changes are applied to the newest list known, not to the one of the
 * last render, so shots that finish before the parent has answered are never lost.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ScanPage } from '../../core/types';
import { useLatest } from './useLatest';

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function usePages(
  value: ScanPage[] | undefined,
  defaultValue: ScanPage[] | undefined,
  onChange: ((pages: ScanPage[]) => void) | undefined,
) {
  const [inner, setInner] = useState<ScanPage[]>(() => defaultValue ?? []);
  const pages = value ?? inner;
  const newest = useRef(pages);
  const changed = useLatest(onChange);
  // Only a new `value` replaces what is pending: an unrelated render must not roll it back.
  useIsomorphicLayoutEffect(() => {
    if (value) newest.current = value;
  }, [value]);

  const getPages = useCallback(() => newest.current, []);
  const commit = useCallback(
    (update: (current: ScanPage[]) => ScanPage[]) => {
      newest.current = update(newest.current);
      setInner(newest.current);
      changed.current?.(newest.current);
    },
    [changed],
  );
  return { pages, getPages, commit };
}
