/**
 * Live outline and automatic shot (DS-07). The outline is painted straight on a canvas laid over
 * the video, with the same intrinsic size and `object-fit`, so both line up in any box and
 * orientation without measuring the layout. React only renders when the countdown changes.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Camera } from '../../core/camera/camera';
import { detectDocument } from '../../core/detect/detect-document';
import { scaleQuad } from '../../core/geometry';
import { startDetectionLoop } from '../../core/live/detection-loop';
import { smoothQuad } from '../../core/live/smooth';
import { createStability, type Stability } from '../../core/live/stability';
import type { Detector, Quad } from '../../core/types';
import { createFrameGrabber } from './frame-grabber';
import { paintOutline } from './paint-outline';
import { useLatest } from './useLatest';

interface Options {
  camera: Camera;
  /** The camera is live and sheets are being looked for. */
  active: boolean;
  autoCapture: boolean;
  detector: Detector | undefined;
  onShot: () => void;
  onDetectorError: (error: unknown) => void;
}

export function useLiveDetection({ camera, active, autoCapture, ...options }: Options) {
  const overlay = useRef<HTMLCanvasElement | null>(null);
  const [stability] = useState(() => createStability());
  const [countdown, setCountdown] = useState<number | null>(null);
  const [detected, setDetected] = useState(false);
  const latest = useLatest({ ...options, autoCapture });

  useEffect(() => {
    if (!active) return;
    const canvas = overlay.current;
    const grabber = createFrameGrabber(() => camera.frame());
    let outline: Quad | null = null;
    let misses = 0;
    const show = (result: Stability) => {
      const running = latest.current.autoCapture && result.phase === 'holding' && result.steady;
      setCountdown(running ? Math.max(1, Math.ceil(result.remainingMs / 1000)) : null);
    };
    const stop = startDetectionLoop({
      grab: grabber.grab,
      detector: (frame) => (latest.current.detector ?? detectDocument)(frame),
      onError: (error) => latest.current.onDetectorError(error),
      onResult: (quad, frame) => {
        const video = camera.frame();
        if (!video || !canvas) return;
        const sx = video.videoWidth / frame.width;
        const sy = video.videoHeight / frame.height;
        const found = quad && scaleQuad(quad, sx, sy);
        const diagonal = Math.hypot(video.videoWidth, video.videoHeight);
        outline = found && smoothQuad(outline, found, diagonal);
        paintOutline(canvas, video, outline);
        // A few misses in a row, so that a flickering detection is not announced again.
        misses = quad ? 0 : misses + 1;
        if (quad) setDetected(true);
        else if (misses >= 5) setDetected(false);
        const result = stability.update(quad, performance.now(), frame.width, frame.height);
        show(result);
        if (result.fire && latest.current.autoCapture) latest.current.onShot();
      },
    });
    return () => {
      stop();
      grabber.release();
      stability.pause();
      setCountdown(null);
      setDetected(false);
      canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [active, camera, latest, stability]);

  /** Also used after a manual shot, so the same sheet is not taken again. */
  const dismiss = useCallback(() => {
    stability.lock();
    setCountdown(null);
  }, [stability]);

  const attachOverlay = useCallback((canvas: HTMLCanvasElement | null) => {
    overlay.current = canvas;
  }, []);

  const rearm = useCallback(() => stability.rearm(), [stability]);

  return {
    attachOverlay,
    rearm,
    detected,
    countdown: autoCapture ? countdown : null,
    dismiss,
  };
}
