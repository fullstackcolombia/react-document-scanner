/** The imperative handle given through `ref`. */
import { useImperativeHandle, type Ref } from 'react';
import { createPdf } from '../../core/create-pdf';
import { renderPage } from '../../core/render-page';
import type { DocumentScannerHandle } from '../types';

type Actions = Omit<DocumentScannerHandle, 'toBlobs' | 'toPdf'>;

export function useScannerHandle(ref: Ref<DocumentScannerHandle>, actions: Actions): void {
  // Rebuilt on every render: the actions close over the current props and step.
  useImperativeHandle(ref, () => ({
    ...actions,
    async toBlobs(options) {
      const blobs: Blob[] = [];
      for (const page of actions.getPages()) blobs.push(await renderPage(page, options));
      return blobs;
    },
    toPdf: (options) => createPdf(actions.getPages(), options),
  }));
}
