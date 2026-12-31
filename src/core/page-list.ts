/** Changes to the order and content of the page list. None of them mutates its input. */
import type { ScanPage } from './types';

/** A deleted page with its surroundings, enough to put it back after other changes. */
export interface Removal {
  page: ScanPage;
  index: number;
  previousId: string | undefined;
  nextId: string | undefined;
}

export function removalOf(pages: ScanPage[], id: string): Removal | null {
  const index = pages.findIndex((page) => page.id === id);
  if (index < 0) return null;
  return {
    page: pages[index]!,
    index,
    previousId: pages[index - 1]?.id,
    nextId: pages[index + 1]?.id,
  };
}

/** Puts a page back after its old neighbour, else before the other, else at its old index. */
export function restorePage(pages: ScanPage[], removal: Removal): ScanPage[] {
  if (pages.some((page) => page.id === removal.page.id)) return pages;
  const previous = pages.findIndex((page) => page.id === removal.previousId);
  const next = pages.findIndex((page) => page.id === removal.nextId);
  const at =
    previous >= 0 ? previous + 1 : next >= 0 ? next : Math.min(removal.index, pages.length);
  return [...pages.slice(0, at), removal.page, ...pages.slice(at)];
}

/** Moves a page to another position; out of range positions stop at the ends. */
export function movePage(pages: ScanPage[], id: string, to: number): ScanPage[] {
  const from = pages.findIndex((page) => page.id === id);
  const target = Math.min(pages.length - 1, Math.max(0, to));
  if (from < 0 || from === target) return pages;
  const next = pages.filter((page) => page.id !== id);
  next.splice(target, 0, pages[from]!);
  return next;
}
