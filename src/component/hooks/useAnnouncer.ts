/** The text of the only polite live region of the component. */
import { useCallback, useState } from 'react';

export function useAnnouncer() {
  const [message, setMessage] = useState('');
  // A trailing space makes a screen reader say again a text identical to the last one.
  const announce = useCallback(
    (text: string) => setMessage((old) => (old === text ? `${text}\u00a0` : text)),
    [],
  );
  /** Empties the region if it still says something that is no longer true. */
  const retract = useCallback(
    (text: string) => setMessage((old) => (old.trimEnd() === text ? '' : old)),
    [],
  );
  return { message, announce, retract };
}
