/** Straight lines of the frame, found by a Hough transform guided by the gradient direction. */
import { type Field, indexAt, MIN_STEP, STEP_REACH } from './gray';

/** The line `x * nx + y * ny = rho`. */
export interface Line {
  theta: number;
  nx: number;
  ny: number;
  rho: number;
}

const ANGLES = 180;
const SPREAD = 3;

/**
 * Thin edge pixels that separate two different tones. Requiring a step between both sides drops
 * printed text and grain, which would otherwise outvote a faint sheet border.
 */
function vote(field: Field, threshold: number, diagonal: number): Float32Array {
  const { width, height, gray, gx, gy, mag } = field;
  const bins = 2 * diagonal + 1;
  const votes = new Float32Array(ANGLES * bins);
  const cos = Array.from({ length: ANGLES }, (_, a) => Math.cos((a * Math.PI) / ANGLES));
  const sin = Array.from({ length: ANGLES }, (_, a) => Math.sin((a * Math.PI) / ANGLES));
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const i = y * width + x;
      const m = mag[i]!;
      if (m < threshold) continue;
      const ux = gx[i]! / m;
      const uy = gy[i]! / m;
      const ahead = indexAt(field, x + ux, y + uy);
      const behind = indexAt(field, x - ux, y - uy);
      if (mag[ahead]! > m || mag[behind]! >= m) continue;
      const step =
        gray[indexAt(field, x + ux * STEP_REACH, y + uy * STEP_REACH)]! -
        gray[indexAt(field, x - ux * STEP_REACH, y - uy * STEP_REACH)]!;
      if (step < MIN_STEP) continue;
      const angle = Math.round((Math.atan2(uy, ux) * ANGLES) / Math.PI);
      for (let d = -SPREAD; d <= SPREAD; d++) {
        let a = angle + d;
        if (a < 0) a += ANGLES;
        else if (a >= ANGLES) a -= ANGLES;
        const rho = Math.round(x * cos[a]! + y * sin[a]!) + diagonal;
        votes[a * bins + rho]! += 1 - Math.abs(d) / (SPREAD + 1);
      }
    }
  }
  return votes;
}

/** The strongest distinct lines, at most `limit`. */
export function findLines(field: Field, threshold: number, limit: number): Line[] {
  const diagonal = Math.ceil(Math.hypot(field.width, field.height));
  const bins = 2 * diagonal + 1;
  const votes = vote(field, threshold, diagonal);
  const peaks: { score: number; a: number; rho: number }[] = [];
  for (let a = 0; a < ANGLES; a++) {
    for (let r = 1; r < bins - 1; r++) {
      const i = a * bins + r;
      const score = votes[i - 1]! + votes[i]! + votes[i + 1]!;
      if (score >= 14) peaks.push({ score, a, rho: r - diagonal });
    }
  }
  peaks.sort((p, q) => q.score - p.score);
  const lines: Line[] = [];
  for (const { a, rho } of peaks) {
    if (lines.length === limit) break;
    const theta = (a * Math.PI) / ANGLES;
    const nx = Math.cos(theta);
    const ny = Math.sin(theta);
    const repeated = lines.some((line) => {
      const alignment = nx * line.nx + ny * line.ny;
      return Math.abs(alignment) > 0.99 && Math.abs(rho - Math.sign(alignment) * line.rho) < 7;
    });
    if (!repeated) lines.push({ theta, nx, ny, rho });
  }
  return lines;
}
