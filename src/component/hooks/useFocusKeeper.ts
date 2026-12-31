/**
 * The focus follows the step (DS-12). When the element that had it disappears, it moves to the
 * main control of what is now on screen (`data-rds-focus`) instead of falling to the page. A
 * focus the user took elsewhere is never stolen back.
 */
import { type FocusEvent, useCallback, useEffect, useRef, type RefObject } from 'react';

export function useFocusKeeper(root: RefObject<HTMLDivElement | null>) {
  const last = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const container = root.current;
    if (!container) return;
    const keep = () => {
      const element = last.current;
      if (!element || (element.isConnected && !element.closest('[hidden]'))) return;
      const active = document.activeElement;
      if (active && active !== document.body && active !== element) return;
      const next = container.querySelector<HTMLElement>('[data-rds-focus]') ?? container;
      next.focus();
    };
    const observer = new MutationObserver(keep);
    observer.observe(container, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['hidden'],
    });
    return () => observer.disconnect();
  }, [root]);

  return useCallback((event: FocusEvent) => {
    last.current = event.target as HTMLElement;
  }, []);
}
