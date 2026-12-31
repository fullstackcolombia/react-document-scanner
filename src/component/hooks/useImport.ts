/**
 * Adds pages from photos and files (DS-08). Work is queued so that only one picture is decoded
 * at a time, the order of arrival is kept and the page limit holds between overlapping actions.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPage } from '../../core/create-page';
import { detectDocumentInSteps } from '../../core/detect/detect-document';
import { type DocumentScannerError, pageLimitError } from '../../core/errors';
import type { Detector, ScanFilter, ScanPage } from '../../core/types';
import { useLatest } from './useLatest';
import type { usePages } from './usePages';

interface Options {
  store: ReturnType<typeof usePages>;
  maxPages: number;
  detect: boolean;
  filter: ScanFilter;
  detector: Detector | undefined;
  onDetectorError: (error: unknown) => void;
  onError: (error: DocumentScannerError) => void;
}

export function useImport(options: Options) {
  const latest = useLatest(options);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const alive = useRef(true);
  const [busy, setBusy] = useState(0);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const enqueue = useCallback(<T>(task: () => Promise<T>): Promise<T> => {
    setBusy((n) => n + 1);
    const result = queue.current.then(task).finally(() => setBusy((n) => n - 1));
    queue.current = result.catch(() => {});
    return result;
  }, []);

  /** A sheet the custom detector fails on is kept whole; the failure is reported. */
  const build = useCallback(
    (source: Blob) => {
      const { detect, filter, detector = detectDocumentInSteps, onDetectorError } = latest.current;
      const safe: Detector = async (frame) => {
        try {
          return await detector(frame);
        } catch (error) {
          onDetectorError(error);
          return null;
        }
      };
      return createPage(source, { detect, filter, detector: safe });
    },
    [latest],
  );

  const append = useCallback(
    (pages: ScanPage[]) => {
      if (alive.current && pages.length > 0) {
        latest.current.store.commit((current) => [...current, ...pages]);
      }
    },
    [latest],
  );

  const room = useCallback(
    () => latest.current.maxPages - latest.current.store.getPages().length,
    [latest],
  );

  /** Puts a retaken picture where the old one was, keeping its filter. */
  const place = useCallback(
    (page: ScanPage, replaceId: string | undefined): ScanPage => {
      const { store } = latest.current;
      const old = store.getPages().find((p) => p.id === replaceId);
      if (!old) {
        if (room() <= 0) throw pageLimitError();
        append([page]);
        return page;
      }
      const next = { ...page, filter: old.filter };
      if (alive.current) {
        store.commit((current) => current.map((p) => (p.id === old.id ? next : p)));
      }
      return next;
    },
    [append, latest, room],
  );

  /** `photo` is taken now; turning it into a page waits for its turn. */
  const addPhoto = useCallback(
    (photo: () => Promise<Blob>, replaceId?: string): Promise<ScanPage> => {
      const full = !replaceId && room() <= 0;
      const taken = full ? Promise.reject<Blob>(pageLimitError()) : photo();
      taken.catch(() => {}); // Observed again inside the queue.
      return enqueue(async () => {
        try {
          const blob = await taken;
          if (!replaceId && room() <= 0) throw pageLimitError();
          return place(await build(blob), replaceId);
        } catch (error) {
          latest.current.onError(error as DocumentScannerError);
          throw error;
        }
      });
    },
    [build, enqueue, latest, place, room],
  );

  /** Unreadable files are reported and skipped; the rest are added. */
  const addFiles = useCallback(
    (files: Iterable<Blob>): Promise<ScanPage[]> => {
      const list = Array.from(files);
      return enqueue(async () => {
        const added: ScanPage[] = [];
        const available = room();
        for (const file of list) {
          if (!alive.current) break;
          if (added.length >= available) {
            latest.current.onError(pageLimitError());
            break;
          }
          try {
            added.push(await build(file));
          } catch (error) {
            latest.current.onError(error as DocumentScannerError);
          }
        }
        append(added);
        return added;
      });
    },
    [append, build, enqueue, latest, room],
  );

  /** Replaces a page with the first of the files; an unreadable one changes nothing. */
  const replaceWithFile = useCallback(
    (file: Blob, replaceId: string): Promise<ScanPage> =>
      enqueue(async () => {
        try {
          return place(await build(file), replaceId);
        } catch (error) {
          latest.current.onError(error as DocumentScannerError);
          throw error;
        }
      }),
    [build, enqueue, latest, place],
  );

  return { addPhoto, addFiles, replaceWithFile, busy: busy > 0 };
}
