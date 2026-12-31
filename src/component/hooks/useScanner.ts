/** Composes pages, camera, live detection, imports and flow, and exposes the handle. */
import { useCallback, useState, type Ref } from 'react';
import { type DocumentScannerError, pageLimitError } from '../../core/errors';
import type { ScanFilter } from '../../core/types';
import type { DocumentScannerHandle, DocumentScannerProps, ScanSource } from '../types';
import { format, type Labels } from '../labels';
import { useAnnouncer } from './useAnnouncer';
import { useCamera } from './useCamera';
import { useCornerActions } from './useCornerActions';
import { useDetectorError } from './useDetectorError';
import { useFlow } from './useFlow';
import { useImport } from './useImport';
import { useLatest } from './useLatest';
import { useLiveDetection } from './useLiveDetection';
import { usePageActions } from './usePageActions';
import { usePages } from './usePages';
import { useScannerHandle } from './useScannerHandle';

const ALL_FILTERS: ScanFilter[] = ['original', 'color', 'gray', 'bw'];

export function useScanner(
  props: DocumentScannerProps,
  ref: Ref<DocumentScannerHandle>,
  labels: Labels,
) {
  const { message, announce, retract } = useAnnouncer();
  const { mode = 'document', readOnly = false, maxPages = Infinity, detector } = props;
  const photo = mode === 'photo';
  const sources: ScanSource[] = readOnly ? [] : (props.sources ?? ['camera', 'file']);
  const offersCamera = sources.includes('camera');
  const filters = props.filters?.length ? [...new Set(props.filters)] : ALL_FILTERS;
  const preferred = props.defaultFilter ?? (photo ? 'original' : 'color');
  const filter = filters.includes(preferred) ? preferred : filters[0]!;

  const [error, setError] = useState<DocumentScannerError | null>(null);
  const onError = useLatest(props.onError);
  const report = useCallback(
    (failure: DocumentScannerError) => {
      setError(failure);
      onError.current?.(failure);
    },
    [onError],
  );
  const onDetectorError = useDetectorError(detector, report);

  const store = usePages(props.value, props.defaultValue, props.onChange);
  const { getPages } = store;
  const full = store.pages.length >= maxPages;
  const flow = useFlow({
    readOnly,
    full,
    detects: !photo,
    hasCamera: offersCamera,
    initial: store.pages.length > 0 && !props.autoStart ? 'pages' : 'capture',
  });
  const { step, retakeId, settle } = flow;
  const activeId = store.pages.some((p) => p.id === flow.activeId)
    ? flow.activeId
    : store.pages[0]?.id;
  const actions = usePageActions({ store, maxPages, onSelect: flow.setActive, onError: report });

  const { camera, state, attach } = useCamera({
    facingMode: props.facingMode ?? 'environment',
    autoStart: (props.autoStart ?? false) && offersCamera,
    visible: step === 'capture',
    onError: report,
  });

  const importer = useImport({
    store,
    maxPages,
    detect: !photo,
    filter,
    detector,
    onDetectorError,
    onError: report,
  });
  const { addPhoto, addFiles, replaceWithFile } = importer;

  /** A shot by the user: it replaces the page being retaken and moves the interface on. */
  const shoot = useCallback(() => {
    setError(null);
    return addPhoto(() => camera.capture(), retakeId).then((page) => {
      announce(format(labels.pageAdded, getPages().findIndex((p) => p.id === page.id) + 1));
      settle([page], getPages().length, maxPages);
      return page;
    });
  }, [addPhoto, announce, camera, getPages, labels, maxPages, retakeId, settle]);

  const importFiles = useCallback(
    async (files: File[]) => {
      setError(null);
      try {
        const added = retakeId
          ? [await replaceWithFile(files[0]!, retakeId)]
          : await addFiles(files);
        const first = getPages().findIndex((p) => p.id === added[0]?.id);
        if (added.length > 1) announce(format(labels.pagesAdded, added.length));
        else if (added.length === 1) announce(format(labels.pageAdded, first + 1));
        settle(added, getPages().length, maxPages);
      } catch {
        // Already reported; the page being retaken stays as it was.
      }
    },
    [addFiles, announce, getPages, labels, maxPages, replaceWithFile, retakeId, settle],
  );

  const live = useLiveDetection({
    camera,
    active: !photo && step === 'capture' && state.status === 'live',
    autoCapture: props.autoCapture ?? false,
    detector,
    onShot: () => void shoot().catch(() => {}), // Already reported.
    onDetectorError,
  });

  const startCamera = useCallback(async () => {
    if (readOnly) return;
    if (!retakeId && getPages().length >= maxPages) {
      const failure = pageLimitError();
      report(failure);
      throw failure;
    }
    setError(null);
    if (!retakeId) flow.goTo('capture');
    camera.resume('step');
    await camera.start();
  }, [camera, flow, getPages, maxPages, readOnly, report, retakeId]);

  const retake = useCallback(
    (id: string) => {
      setError(null);
      live.rearm();
      flow.retake(id);
      if (!offersCamera) return;
      camera.resume('step');
      camera.start().catch(() => {}); // Already reported.
    },
    [camera, flow, live, offersCamera],
  );

  const corners = useCornerActions({ store, detector, onDone: flow.closeEditor, onError: report });

  useScannerHandle(ref, {
    startCamera,
    stopCamera: camera.stop,
    capture: () => {
      live.dismiss();
      return addPhoto(() => camera.capture());
    },
    addFiles,
    getPages,
    clear: () => {
      actions.forget();
      store.commit(() => []);
    },
  });

  return {
    message,
    announce,
    retract,
    photo,
    readOnly,
    sources,
    filters,
    full,
    error,
    setError,
    report,
    store,
    flow,
    activeId,
    actions,
    camera,
    cameraState: state,
    attach,
    live,
    importer,
    importFiles,
    startCamera,
    retake,
    ...corners,
    capture: () => {
      live.dismiss();
      return shoot();
    },
  };
}

export type Scanner = ReturnType<typeof useScanner>;
