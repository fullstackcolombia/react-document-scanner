/** Reduced copies of the video for the live detector, always on the same canvas. */
import { createSurface, releaseSurface, type Surface } from '../../core/canvas';

const FRAME_SIZE = 480;

export function createFrameGrabber(video: () => HTMLVideoElement | null) {
  let surface: Surface | null = null;
  return {
    grab(): ImageData | null {
      const source = video();
      if (!source) return null;
      const scale = Math.min(1, FRAME_SIZE / Math.max(source.videoWidth, source.videoHeight));
      const width = Math.round(source.videoWidth * scale);
      const height = Math.round(source.videoHeight * scale);
      surface ??= createSurface(width, height);
      // Turning the phone swaps the sides of the video.
      if (surface.canvas.width !== width) surface.canvas.width = width;
      if (surface.canvas.height !== height) surface.canvas.height = height;
      surface.context.drawImage(source, 0, 0, width, height);
      return surface.context.getImageData(0, 0, width, height);
    },
    release() {
      if (surface) releaseSurface(surface);
      surface = null;
    },
  };
}
