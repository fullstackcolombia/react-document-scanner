/**
 * Sheet detector (DS-03): edges, straight lines, candidate quadrilaterals, then the candidate
 * whose whole outline is backed by edges. It never guesses: without four convincing sides the
 * answer is `null` and the user places the corners.
 */
import { quadArea } from '../geometry';
import { pause } from '../pause';
import type { Point, Quad } from '../types';
import { candidates } from './candidates';
import { buildField, edgeThreshold } from './gray';
import { findLines } from './lines';
import { refine } from './refine';
import { createScorer } from './support';

const WORK_SIZE = 320;
const MAX_LINES = 24;

/** The detection, pausable between its stages. */
function* stages(image: ImageData): Generator<void, Quad | null> {
  if (image.width < 40 || image.height < 40) return null;
  const field = buildField(image, WORK_SIZE);
  yield;
  const threshold = edgeThreshold(field);
  const score = createScorer(field, threshold);
  let best: { quad: Quad; value: number; polarity: number } | null = null;
  const lines = findLines(field, threshold, MAX_LINES);
  yield;
  let seen = 0;
  for (const quad of candidates(lines, field.width, field.height)) {
    if (++seen % 1000 === 0) yield;
    // Size breaks ties in favour of the outer border over boxes printed on the sheet.
    const size = Math.sqrt(quadArea(quad));
    if (best && size <= best.value) continue;
    const result = score(quad);
    if (!result) continue;
    const value = result.support ** 3 * size;
    if (!best || value > best.value) best = { quad, value, polarity: result.polarity };
  }
  if (!best) return null;
  yield;
  const toImage = ({ x, y }: Point): Point => ({
    x: Math.min(image.width, Math.max(0, (x + 0.5) * field.scaleX)),
    y: Math.min(image.height, Math.max(0, (y + 0.5) * field.scaleY)),
  });
  return refine(field, best.quad, best.polarity, threshold).map(toImage) as Quad;
}

/** Corners of the sheet in pixels of `image`, or `null` when none is clearly visible. */
export function detectDocument(image: ImageData): Quad | null {
  const run = stages(image);
  let step = run.next();
  while (!step.done) step = run.next();
  return step.value;
}

/**
 * Same result, giving the browser a turn between stages: the first run, before the engine has
 * optimised the code, can otherwise block the page for over 100 ms.
 */
export async function detectDocumentInSteps(image: ImageData): Promise<Quad | null> {
  const run = stages(image);
  let step = run.next();
  while (!step.done) {
    await pause();
    step = run.next();
  }
  return step.value;
}
