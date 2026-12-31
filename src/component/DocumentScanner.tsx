/** Root component: composes the hooks and the interface. */
import { forwardRef, useRef, type ForwardedRef, type ReactElement } from 'react';
import { useAnnouncements } from './hooks/useAnnouncements';
import { useFileTargets } from './hooks/useFileTargets';
import { useFocusKeeper } from './hooks/useFocusKeeper';
import { useImageCache } from './hooks/useImageCache';
import { useScanner } from './hooks/useScanner';
import { resolveLabels } from './labels';
import type { DocumentScannerHandle, DocumentScannerProps } from './types';
import { ActionBar } from './ui/ActionBar';
import { CameraView } from './ui/CameraView';
import { CornerEditor } from './ui/CornerEditor';
import { ErrorNotice } from './ui/ErrorNotice';
import { PagesView } from './ui/PagesView';

function Scanner(props: DocumentScannerProps, ref: ForwardedRef<DocumentScannerHandle>) {
  const labels = resolveLabels(props.locale ?? 'en', props.labels);
  const scanner = useScanner(props, ref, labels);
  useAnnouncements(scanner, labels);
  const root = useRef<HTMLDivElement>(null);
  const onFocus = useFocusKeeper(root);
  const { flow, sources, error, importer, store } = scanner;
  const { step, retakeId, editingId } = flow;
  const imageOf = useImageCache(store.pages, scanner.activeId, step === 'pages', scanner.report);
  const files = sources.includes('file') && step !== 'adjust' && (!scanner.full || !!retakeId);
  const targets = useFileTargets(files, (list) => void scanner.importFiles(list));
  const retry = error?.code.startsWith('camera') || error?.code === 'permission-denied';
  const editing = step === 'adjust' && store.pages.find((page) => page.id === editingId);

  return (
    <div
      ref={root}
      className={['rds-root', props.className].filter(Boolean).join(' ')}
      style={props.style}
      data-theme={props.theme ?? 'light'}
      lang={props.locale ?? 'en'}
      role="group"
      aria-label={labels.region}
      // Focusable, so that pasting works after a click anywhere inside.
      tabIndex={-1}
      onFocus={onFocus}
      {...targets}
    >
      {error && (
        <ErrorNotice
          error={error}
          labels={labels}
          onRetry={
            retry && sources.includes('camera')
              ? () => void scanner.startCamera().catch(() => {})
              : undefined
          }
          onDismiss={() => scanner.setError(null)}
        />
      )}
      <div className="rds-body">
        {step === 'capture' && sources.includes('camera') && (
          <CameraView scanner={scanner} labels={labels} />
        )}
        {editing && (
          <CornerEditor
            key={editing.id}
            page={editing}
            labels={labels}
            detect={scanner.detectAgain}
            announce={scanner.announce}
            onConfirm={(corners) => scanner.confirmCorners(editing.id, corners)}
            onCancel={flow.closeEditor}
          />
        )}
        {/* Also the fallback if the page under review was removed from outside. */}
        {(step === 'pages' || (step === 'adjust' && !editing)) && (
          <PagesView scanner={scanner} labels={labels} imageOf={imageOf} />
        )}
      </div>
      {importer.busy && (
        <div className="rds-processing">
          <span className="rds-spinner" aria-hidden="true" />
          {labels.processing}
        </div>
      )}
      {files && step === 'pages' && <p className="rds-hint">{labels.dropHint}</p>}
      {step !== 'adjust' && (
        <ActionBar
          scanner={scanner}
          labels={labels}
          files={files}
          multiple={!retakeId && (props.maxPages ?? Infinity) > 1}
          onSave={props.onSave}
          onCancel={props.onCancel}
        />
      )}
      <div className="rds-visually-hidden" role="status">
        {scanner.message}
      </div>
    </div>
  );
}

// `forwardRef` keeps `ref` working in React 18.
export const DocumentScanner = forwardRef(Scanner) as (props: DocumentScannerProps) => ReactElement;
