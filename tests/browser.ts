/** jsdom stand-ins for the camera, the canvas and image decoding. */
import { fireEvent } from '@testing-library/react';
import { vi } from 'vitest';

export class FakeTrack extends EventTarget {
  stopped = false;
  torch: boolean | undefined;
  constructor(
    readonly deviceId: string,
    readonly hasTorch = false,
  ) {
    super();
  }
  stop() {
    this.stopped = true;
  }
  getSettings() {
    return { deviceId: this.deviceId, facingMode: 'environment' };
  }
  getCapabilities() {
    return { torch: this.hasTorch };
  }
  applyConstraints(constraints: { advanced: { torch: boolean }[] }) {
    this.torch = constraints.advanced[0]!.torch;
    return Promise.resolve();
  }
}

/** A camera whose requests can be answered at once or held until the test says so. */
export function fakeCamera({ cameras = 1, torch = false, hold = false } = {}) {
  const tracks: FakeTrack[] = [];
  const waiting: (() => void)[] = [];
  const getUserMedia = vi.fn((constraints: { video: { deviceId?: { exact: string } } }) => {
    const id = constraints.video.deviceId?.exact ?? 'cam-0';
    return new Promise<MediaStream>((resolve) => {
      const answer = () => {
        const track = new FakeTrack(id, torch);
        tracks.push(track);
        resolve({
          getTracks: () => [track],
          getVideoTracks: () => [track],
        } as unknown as MediaStream);
      };
      if (hold) waiting.push(answer);
      else answer();
    });
  });
  const enumerateDevices = () =>
    Promise.resolve(
      Array.from({ length: cameras }, (_, i) => ({ kind: 'videoinput', deviceId: `cam-${i}` })),
    );
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia, enumerateDevices } });
  return {
    getUserMedia,
    tracks,
    live: () => tracks.filter((t) => !t.stopped),
    answer: () => waiting.splice(0).forEach((run) => run()),
  };
}

/** Canvas, video and `createImageBitmap`. Files of type `text/plain` cannot be decoded. */
export function fakeImaging() {
  // Yielding between heavy steps resolves at once, so that `act` sees actions finish.
  vi.stubGlobal('scheduler', { yield: () => Promise.resolve() });
  const context = {
    fillRect: () => {},
    clearRect: () => {},
    drawImage: () => {},
    putImageData: () => {},
    getImageData: (_x: number, _y: number, w: number, h: number) => blank(w, h),
    createImageData: blank,
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    closePath: () => {},
    fill: () => {},
    stroke: () => {},
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) =>
    done(new Blob(['jpeg'], { type: 'image/jpeg' })),
  );
  vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(640);
  vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(480);
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn((blob: Blob) =>
      blob.type === 'text/plain'
        ? Promise.reject(new Error('not an image'))
        : Promise.resolve({ width: 640, height: 480, close: () => {} }),
    ),
  );
  let count = 0;
  URL.createObjectURL = vi.fn(() => `blob:${count++}`);
  URL.revokeObjectURL = vi.fn();
}

const blank = (width: number, height: number) => ({
  data: new Uint8ClampedArray(width * height * 4),
  width,
  height,
});

export function setVisibility(state: 'visible' | 'hidden') {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  fireEvent(document, new Event('visibilitychange'));
}

export const image = (name: string) => new File(['x'], name, { type: 'image/jpeg' });
export const notImage = () => new File(['x'], 'notes.txt', { type: 'text/plain' });
