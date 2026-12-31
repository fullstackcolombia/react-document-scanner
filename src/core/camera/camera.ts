/**
 * Camera session (DS-06), outside React so that its lifecycle can be reasoned about and tested.
 * Two independent things decide whether a stream is open: whether the camera was asked for
 * (`start`/`stop`) and whether something holds it back (`suspend`/`resume`, for a hidden tab or
 * another step). Every request carries a generation number, so a stream that arrives late is
 * closed at once and there is never more than one.
 */
import { DocumentScannerError } from '../errors';
import { cameraError, mediaDevices } from './camera-errors';
import { takeStill } from './still';
import { waitForPicture } from './wait-for-picture';

export type Facing = 'environment' | 'user';

export interface CameraState {
  status: 'idle' | 'starting' | 'live';
  facing: Facing;
  canSwitch: boolean;
  torchAvailable: boolean;
  torch: boolean;
}

export const IDLE: CameraState = {
  status: 'idle',
  facing: 'environment',
  canSwitch: false,
  torchAvailable: false,
  torch: false,
};

type TorchCapabilities = MediaTrackCapabilities & { torch?: boolean };

export function createCamera(onError: (error: DocumentScannerError) => void) {
  let state = IDLE;
  let facing: Facing = 'environment';
  let deviceId: string | undefined;
  let devices: MediaDeviceInfo[] = [];
  let stream: MediaStream | null = null;
  let video: HTMLVideoElement | null = null;
  let generation = 0;
  let wanted = false;
  let pending: Promise<void> | null = null;
  const holds = new Set<string>();
  const listeners = new Set<() => void>();

  const update = (patch: Partial<CameraState>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };
  const show = () => {
    if (!video || video.srcObject === stream) return;
    video.srcObject = stream;
    // Autoplay can be refused; the muted inline video then starts with the next gesture.
    if (stream) video.play()?.catch(() => {});
  };
  const close = (media: MediaStream) => media.getTracks().forEach((track) => track.stop());
  const release = () => {
    generation++;
    pending = null;
    if (stream) close(stream);
    stream = null;
    show();
    update({ status: 'idle', torch: false, torchAvailable: false });
  };
  const fail = (error: unknown) => {
    const failure = cameraError(error);
    wanted = false;
    // The chosen camera may be the one that failed; a retry must be free to pick another.
    deviceId = undefined;
    release();
    onError(failure);
    return failure;
  };

  async function open(request: number): Promise<void> {
    try {
      const api = mediaDevices();
      const media = await api.getUserMedia({
        audio: false,
        video: {
          ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: facing } }),
          width: { ideal: 4096 },
          height: { ideal: 2160 },
        },
      });
      if (request !== generation) return close(media);
      stream = media;
      const track = media.getVideoTracks()[0]!;
      // The device can be unplugged or taken by the system at any time.
      track.addEventListener('ended', () => {
        if (request === generation) {
          fail(new DocumentScannerError('camera-failed', 'The camera was disconnected.'));
        }
      });
      show();
      if (video) await waitForPicture(video);
      // Only the camera switch depends on this list: the camera already works without it.
      const all = await Promise.resolve(api.enumerateDevices?.()).catch(() => undefined);
      devices = all?.filter((d) => d.kind === 'videoinput') ?? [];
      if (request !== generation) return;
      const settings = track.getSettings?.() ?? {};
      const capabilities = track.getCapabilities?.() as TorchCapabilities | undefined;
      update({
        status: 'live',
        facing:
          settings.facingMode === 'user' ? 'user' : settings.facingMode ? 'environment' : facing,
        canSwitch: devices.length > 1,
        torchAvailable: !!capabilities?.torch,
      });
    } catch (error) {
      if (request === generation) throw fail(error);
    }
  }

  /** Opens the stream if it is wanted, nothing holds it and none is open or on its way. */
  function reconcile(): Promise<void> {
    if (!wanted || holds.size > 0 || state.status === 'live') return Promise.resolve();
    if (pending) return pending;
    update({ status: 'starting' });
    pending = open(++generation).finally(() => {
      if (state.status !== 'starting') pending = null;
    });
    return pending;
  }

  const restart = () => {
    release();
    reconcile().catch(() => {}); // Already delivered to `onError`.
  };

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    attach(element: HTMLVideoElement | null) {
      video = element;
      show();
    },
    /** @throws {DocumentScannerError} Also reported to `onError`. */
    start() {
      wanted = true;
      return reconcile();
    },
    stop() {
      wanted = false;
      release();
    },
    suspend(reason: string) {
      holds.add(reason);
      if (wanted) release();
    },
    resume(reason: string) {
      holds.delete(reason);
      reconcile().catch(() => {}); // Already delivered to `onError`.
    },
    setFacing(next: Facing) {
      if (next === facing) return;
      facing = next;
      deviceId = undefined;
      if (wanted) restart();
      else update({ facing });
    },
    switchCamera() {
      if (devices.length < 2) return;
      const current = stream?.getVideoTracks()[0]?.getSettings?.().deviceId;
      const index = devices.findIndex((d) => d.deviceId === (current ?? deviceId));
      deviceId = devices[(index + 1) % devices.length]!.deviceId;
      restart();
    },
    async setTorch(on: boolean) {
      const track = stream?.getVideoTracks()[0];
      if (!track || !state.torchAvailable) return;
      try {
        await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
        update({ torch: on });
      } catch (error) {
        onError(
          new DocumentScannerError('camera-failed', 'The light could not be changed.', error),
        );
      }
    },
    /** @throws {DocumentScannerError} `camera-not-ready` or `export-failed`. */
    capture(): Promise<Blob> {
      const track = stream?.getVideoTracks()[0];
      if (!video || !track || state.status !== 'live') {
        return Promise.reject(
          new DocumentScannerError('camera-not-ready', 'The camera is not running.'),
        );
      }
      return takeStill(video, track);
    },
    /** The video element while it has a picture. */
    frame: () => (state.status === 'live' && video?.videoWidth ? video : null),
  };
}

export type Camera = ReturnType<typeof createCamera>;
