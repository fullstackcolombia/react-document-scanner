/**
 * Drop and paste on the component. A paste event only reaches it when the focused element is
 * inside, so the clipboard of the rest of the page is never touched.
 */
import type { ClipboardEvent, DragEvent } from 'react';
import { carriesFiles, transferredFiles } from '../../core/files';

export function useFileTargets(enabled: boolean, add: (files: File[]) => void) {
  if (!enabled) return {};
  return {
    onDragOver(event: DragEvent) {
      if (carriesFiles(event.dataTransfer)) event.preventDefault();
    },
    onDrop(event: DragEvent) {
      const files = transferredFiles(event.dataTransfer);
      if (files.length === 0) return;
      event.preventDefault();
      add(files);
    },
    onPaste(event: ClipboardEvent) {
      const files = transferredFiles(event.clipboardData);
      if (files.length === 0) return;
      event.preventDefault();
      add(files);
    },
  };
}
