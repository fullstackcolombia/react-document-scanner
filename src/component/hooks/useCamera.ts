/** Binds a camera session to the life of the component (DS-06). */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { createCamera, type Facing, IDLE } from '../../core/camera/camera';
import type { DocumentScannerError } from '../../core/errors';
import { useLatest } from './useLatest';

interface Options {
  facingMode: Facing;
  autoStart: boolean;
  /** False while another step is on screen: the light goes off until the user comes back. */
  visible: boolean;
  onError: (error: DocumentScannerError) => void;
}

export function useCamera({ facingMode, autoStart, visible, onError }: Options) {
  const report = useLatest(onError);
  const [camera] = useState(() => createCamera((error) => report.current(error)));
  const state = useSyncExternalStore(camera.subscribe, camera.getState, () => IDLE);
  const auto = useLatest(autoStart);

  useEffect(() => camera.setFacing(facingMode), [camera, facingMode]);

  useEffect(() => {
    if (visible) camera.resume('step');
    else camera.suspend('step');
  }, [camera, visible]);

  useEffect(() => {
    const follow = () => {
      if (document.visibilityState === 'hidden') camera.suspend('hidden');
      else camera.resume('hidden');
    };
    follow();
    document.addEventListener('visibilitychange', follow);
    if (auto.current) camera.start().catch(() => {}); // Already reported.
    return () => {
      document.removeEventListener('visibilitychange', follow);
      camera.stop();
    };
  }, [camera, auto]);

  const attach = useCallback((video: HTMLVideoElement | null) => camera.attach(video), [camera]);
  return { camera, state, attach };
}
