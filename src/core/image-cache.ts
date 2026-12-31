/**
 * Rendered previews of pages (DS-10). Pages are rendered one at a time, each result is kept
 * until the page or its settings change, late results of old settings are dropped and every
 * object URL is revoked exactly once.
 */
import type { ScanPage } from './types';

export interface ImageRequest {
  page: ScanPage;
  /** Longest side in pixels. */
  size: number;
}

interface Options {
  render: (request: ImageRequest) => Promise<Blob>;
  onError: (error: unknown) => void;
}

interface Entry {
  id: string;
  key: string;
  url?: string;
}

const sources = new WeakMap<Blob, number>();
let nextSource = 0;

function keyOf({ page }: ImageRequest): string {
  if (!sources.has(page.source)) sources.set(page.source, nextSource++);
  return JSON.stringify([sources.get(page.source), page.corners, page.rotation, page.filter]);
}

export const slotOf = (id: string, size: number): string => `${size}:${id}`;

export function createImageCache({ render, onError }: Options) {
  const entries = new Map<string, Entry>();
  const listeners = new Set<() => void>();
  let wanted: ImageRequest[] = [];
  let urls: ReadonlyMap<string, string> = new Map();
  let generation = 0;
  let running = false;

  const publish = () => {
    urls = new Map(
      [...entries].flatMap(([slot, entry]) => (entry.url ? [[slot, entry.url] as const] : [])),
    );
    listeners.forEach((listener) => listener());
  };
  const revoke = (entry: Entry | undefined) => {
    if (entry?.url) URL.revokeObjectURL(entry.url);
  };
  const pending = () =>
    wanted.find((r) => entries.get(slotOf(r.page.id, r.size))?.key !== keyOf(r));

  async function run() {
    if (running) return;
    running = true;
    for (let request = pending(); request; request = pending()) {
      const { page, size } = request;
      const slot = slotOf(page.id, size);
      const key = keyOf(request);
      const started = generation;
      let blob: Blob | null = null;
      try {
        blob = await render(request);
      } catch (error) {
        if (started === generation) onError(error);
      }
      const current = wanted.find((r) => slotOf(r.page.id, r.size) === slot);
      if (started !== generation || !current || keyOf(current) !== key) continue;
      revoke(entries.get(slot));
      // A failure is remembered too, so that it is not retried forever.
      entries.set(slot, { id: page.id, key, url: blob ? URL.createObjectURL(blob) : undefined });
      publish();
    }
    running = false;
  }

  return {
    getUrls: () => urls,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /**
     * @param requests What to render, most urgent first.
     * @param existing Ids of the pages that still exist; the images of the others are freed.
     */
    sync(requests: ImageRequest[], existing: ReadonlySet<string>) {
      wanted = requests;
      let removed = false;
      for (const [slot, entry] of entries) {
        if (existing.has(entry.id)) continue;
        revoke(entry);
        entries.delete(slot);
        removed = true;
      }
      if (removed) publish();
      void run();
    },
    clear() {
      generation++;
      wanted = [];
      entries.forEach(revoke);
      entries.clear();
      publish();
    },
  };
}
