/**
 * Decides when a live sheet is still enough to be photographed (DS-07). It fires once per sheet:
 * after a shot, or after the user cancels, the sheet has to leave the picture or clearly change
 * before the countdown can start again. Pure: time and detections come from the caller.
 */
import { distance } from '../geometry';
import type { Quad } from '../types';

export interface Stability {
  /** `holding` while the countdown runs, `locked` once this sheet has been taken or refused. */
  phase: 'searching' | 'holding' | 'locked';
  /** Share of the countdown already completed. */
  progress: number;
  remainingMs: number;
  /** The sheet has been still long enough for the countdown to be worth showing. */
  steady: boolean;
  /** True exactly once, when the shot must be taken. */
  fire: boolean;
}

export interface StabilityOptions {
  holdMs?: number;
}

/**
 * Fractions of the frame diagonal. Settling is stricter than holding: a moving sheet slows down
 * when it changes direction, while the hand that holds the phone always trembles a little.
 */
const SETTLE = 0.01;
const STILL = 0.025;
const NEW_SHEET = 0.15;
/** Missed detections shorter than this are flicker. */
const FLICKER_MS = 350;
const GONE_MS = 800;
const MIN_SIGHTINGS = 3;
/** A sheet in movement restarts the countdown all the time; none of that is shown. */
const STEADY_MS = 700;

const drift = (a: Quad, b: Quad) => Math.max(...a.map((p, i) => distance(p, b[i]!)));

export function createStability({ holdMs = 2000 }: StabilityOptions = {}) {
  let anchor: Quad | null = null;
  let last: Quad | null = null;
  let taken: Quad | null = null;
  let since = 0;
  let sightings = 0;
  let missingSince: number | null = null;

  const result = (phase: Stability['phase'], held = 0, fire = false): Stability => ({
    phase,
    progress: Math.min(1, held / holdMs),
    remainingMs: Math.max(0, holdMs - held),
    steady: held >= Math.min(STEADY_MS, holdMs),
    fire,
  });
  const lock = () => {
    taken = last;
    anchor = null;
  };

  return {
    /** Forgets the sheet already taken, to photograph it again on purpose. */
    rearm() {
      taken = last = anchor = null;
    },
    /** Marks the sheet in view as done: after a manual shot or a cancelled countdown. */
    lock,
    /** Forgets the countdown, not the sheet already taken: the camera was interrupted. */
    pause() {
      anchor = null;
      missingSince = null;
    },
    update(quad: Quad | null, now: number, width: number, height: number): Stability {
      const diagonal = Math.hypot(width, height);
      if (!quad) {
        missingSince ??= now;
        if (now - missingSince >= FLICKER_MS) anchor = null;
        if (now - missingSince >= GONE_MS) taken = last = null;
        return result(taken ? 'locked' : 'searching');
      }
      missingSince = null;
      last = quad;
      if (taken) {
        if (drift(quad, taken) <= NEW_SHEET * diagonal) return result('locked');
        taken = null;
      }
      // Compared with where the countdown began, so that a slow slide also restarts it.
      const tolerance = now - since < STEADY_MS ? SETTLE : STILL;
      if (!anchor || drift(quad, anchor) > tolerance * diagonal) {
        anchor = quad;
        since = now;
        sightings = 1;
        return result('holding');
      }
      sightings++;
      const held = now - since;
      if (held < holdMs || sightings < MIN_SIGHTINGS) return result('holding', held);
      lock();
      return result('locked', held, true);
    },
  };
}
