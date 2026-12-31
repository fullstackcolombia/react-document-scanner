/**
 * Turns changes of state into speech. Each one is said once, when it starts, and withdrawn when
 * it stops being true.
 */
import { useEffect, useState } from 'react';
import { format, type Labels } from '../labels';
import type { Scanner } from './useScanner';

/** Says `text` while it is not `null`. */
function useSaying(scanner: Pick<Scanner, 'announce' | 'retract'>, text: string | null): void {
  const { announce, retract } = scanner;
  useEffect(() => {
    if (text === null) return;
    announce(text);
    return () => retract(text);
  }, [announce, retract, text]);
}

export function useAnnouncements(scanner: Scanner, labels: Labels): void {
  const { cameraState, importer, live } = scanner;
  // The countdown is said as it starts, not on every second.
  const [startedAt, setStartedAt] = useState<number | null>(null);
  if ((live.countdown === null) !== (startedAt === null)) setStartedAt(live.countdown);

  useSaying(scanner, cameraState.status === 'starting' ? labels.starting : null);
  useSaying(scanner, importer.busy ? labels.processing : null);
  useSaying(scanner, live.detected ? labels.sheetDetected : null);
  useSaying(scanner, startedAt === null ? null : format(labels.countdown, startedAt));
}
