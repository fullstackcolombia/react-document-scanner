/** Draws the detected sheet over the video, in the pixels of the video itself. */
import type { Quad } from '../../core/types';

export function paintOutline(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  quad: Quad | null,
): void {
  const { videoWidth: width, videoHeight: height } = video;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  // The host page may restyle the video; the overlay follows whatever it uses.
  const { objectFit, objectPosition } = getComputedStyle(video);
  canvas.style.objectFit = objectFit || 'contain';
  canvas.style.objectPosition = objectPosition;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.clearRect(0, 0, width, height);
  if (!quad) return;
  const accent = getComputedStyle(canvas).getPropertyValue('--rds-accent').trim() || '#2563eb';
  context.beginPath();
  quad.forEach(({ x, y }, i) => (i === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
  context.closePath();
  context.lineWidth = Math.max(2, Math.hypot(width, height) / 250);
  context.lineJoin = 'round';
  context.fillStyle = accent;
  context.globalAlpha = 0.18;
  context.fill();
  context.globalAlpha = 1;
  // A dark casing under the accent keeps the outline visible on any surface.
  const line = context.lineWidth;
  context.strokeStyle = 'rgb(0 0 0 / 70%)';
  context.lineWidth = line * 2;
  context.stroke();
  context.strokeStyle = accent;
  context.lineWidth = line;
  context.stroke();
}
