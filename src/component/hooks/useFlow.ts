/**
 * Which step is on screen and which page it is about.
 *
 * After a single shot or import by the user in `document` mode: a page without a detected sheet
 * opens the corner review; otherwise capture goes on (with the review one tap away) until
 * `maxPages` sends the user to the list. Importing several files never opens one review after
 * another: the list is shown with the pages without a sheet marked.
 */
import { useCallback, useState } from 'react';
import type { ScanPage } from '../../core/types';

export type Step = 'capture' | 'adjust' | 'pages';

interface Options {
  readOnly: boolean;
  full: boolean;
  detects: boolean;
  hasCamera: boolean;
  /** Where to begin: saved pages open the list. */
  initial: Step;
}

export function useFlow({ readOnly, full, detects, hasCamera, initial }: Options) {
  const [chosen, setStep] = useState<Step>(initial);
  const [activeId, setActive] = useState<string>();
  const [editing, setEditing] = useState<{ id: string; back: Step }>();
  /** Page being photographed again. */
  const [retakeId, setRetake] = useState<string>();

  let step: Step = chosen;
  if (readOnly) step = 'pages';
  else if (step === 'adjust' && !editing) step = 'pages';
  // Without a camera there is nothing to show for capturing; files are offered in every step.
  else if (step === 'capture' && !retakeId && (full || !hasCamera)) step = 'pages';

  const goTo = useCallback((next: Step) => {
    setStep(next);
    setEditing(undefined);
    setRetake(undefined);
  }, []);

  const openEditor = useCallback((id: string, back: Step) => {
    setActive(id);
    setEditing({ id, back });
    setStep('adjust');
    setRetake(undefined);
  }, []);

  const closeEditor = useCallback(() => {
    if (!editing) return;
    setStep(editing.back);
    setEditing(undefined);
  }, [editing]);

  /** Decides where to go once the pages of a user action are in the list. */
  const settle = useCallback(
    (added: ScanPage[], count: number, limit: number) => {
      const last = added.at(-1);
      if (!last) return;
      const done = count >= limit || !!retakeId;
      setActive(last.id);
      setRetake(undefined);
      if (added.length > 1) setStep('pages');
      else if (detects && !last.corners) openEditor(last.id, done ? 'pages' : chosen);
      else if (done) setStep('pages');
    },
    [chosen, detects, openEditor, retakeId],
  );

  const retake = useCallback((id: string) => {
    setRetake(id);
    setStep('capture');
  }, []);

  return {
    step,
    goTo,
    activeId,
    setActive,
    editingId: editing?.id,
    openEditor,
    closeEditor,
    retakeId,
    retake,
    settle,
  };
}
