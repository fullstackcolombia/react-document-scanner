/**
 * Takes the picture. `ImageCapture.takePhoto` can use the whole sensor, but it is missing in
 * several browsers and on some phones hangs, fails or returns less than the preview, so the
 * current video frame is always the fallback.
 */
import { createSurface, encodeSurface, releaseSurface } from '../canvas';
import { DocumentScannerError } from '../errors';

type ImageCaptureClass = new (track: MediaStreamTrack) => { takePhoto(): Promise<Blob> };

const PHOTO_TIMEOUT = 4000;

async function sensorPhoto(track: MediaStreamTrack, pixels: number): Promise<Blob | null> {
  const Capture = (globalThis as { ImageCapture?: ImageCaptureClass }).ImageCapture;
  if (!Capture) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), PHOTO_TIMEOUT);
    });
    const photo = await Promise.race([new Capture(track).takePhoto(), timeout]);
    if (!photo) return null;
    const bitmap = await createImageBitmap(photo);
    const enough = bitmap.width * bitmap.height >= pixels;
    bitmap.close();
    return enough ? photo : null;
  } catch {
    // Unreliable implementations are expected; the video frame replaces the photo.
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** @throws {DocumentScannerError} `camera-not-ready` before the first frame, `export-failed`. */
export async function takeStill(video: HTMLVideoElement, track: MediaStreamTrack): Promise<Blob> {
  const { videoWidth: width, videoHeight: height } = video;
  if (!width || !height) {
    throw new DocumentScannerError('camera-not-ready', 'The camera has no picture yet.');
  }
  // The frame is drawn first: it is the moment the user asked for.
  const surface = createSurface(width, height);
  try {
    surface.context.drawImage(video, 0, 0, width, height);
    return (
      (await sensorPhoto(track, width * height)) ??
      (await encodeSurface(surface, 'image/jpeg', 0.95))
    );
  } finally {
    releaseSurface(surface);
  }
}
