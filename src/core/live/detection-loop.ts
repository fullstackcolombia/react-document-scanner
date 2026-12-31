/**
 * Runs the detector over and over without piling up work: the next pass is scheduled only when
 * the previous one has finished, after a rest proportional to what it cost, so slow phones keep
 * most of the main thread free.
 */
import { isValidQuad } from '../geometry';
import type { Detector, Quad } from '../types';

const MIN_REST = 40;
const REST_FACTOR = 1.5;

export interface DetectionLoopOptions {
  /** The current frame, or `null` while there is none. */
  grab: () => ImageData | null;
  detector: Detector;
  onResult: (quad: Quad | null, frame: ImageData) => void;
  /** Called for the first failure only. */
  onError: (error: unknown) => void;
}

/** Starts the loop and returns the function that stops it. */
export function startDetectionLoop(options: DetectionLoopOptions): () => void {
  const { grab, detector, onResult, onError } = options;
  let stopped = false;
  let failed = false;
  let timer: ReturnType<typeof setTimeout>;

  async function pass() {
    const start = performance.now();
    try {
      const frame = grab();
      if (frame) {
        const quad = await detector(frame);
        if (stopped) return;
        onResult(quad && isValidQuad(quad) ? quad : null, frame);
      }
    } catch (error) {
      if (stopped) return;
      if (!failed) onError(error);
      failed = true;
    }
    const cost = performance.now() - start;
    timer = setTimeout(pass, Math.max(MIN_REST, cost * REST_FACTOR));
  }

  timer = setTimeout(pass, MIN_REST);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
