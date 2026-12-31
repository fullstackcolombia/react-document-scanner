import { afterEach, describe, expect, it, vi } from 'vitest';
import { startDetectionLoop } from '../src/core/live/detection-loop';
import { smoothQuad } from '../src/core/live/smooth';
import { createStability } from '../src/core/live/stability';
import type { Quad } from '../src/core/types';

const sheet = (dx = 0, size = 300): Quad => [
  { x: 100 + dx, y: 60 },
  { x: 100 + dx + size, y: 60 },
  { x: 100 + dx + size, y: 420 },
  { x: 100 + dx, y: 420 },
];

/** Feeds one detection every 100 ms and returns the times at which it fired. */
function play(
  stability: ReturnType<typeof createStability>,
  from: number,
  to: number,
  quad: (t: number) => Quad | null,
) {
  const shots: number[] = [];
  for (let t = from; t < to; t += 100) {
    if (stability.update(quad(t), t, 640, 480).fire) shots.push(t);
  }
  return shots;
}

describe('stability', () => {
  it('fires once on a still sheet, with visible progress', () => {
    const stability = createStability({ holdMs: 1000 });
    stability.update(sheet(), 0, 640, 480);
    expect(stability.update(sheet(2), 500, 640, 480)).toMatchObject({
      phase: 'holding',
      progress: 0.5,
      remainingMs: 500,
      fire: false,
    });
    expect(play(stability, 600, 5000, (t) => sheet(t % 3))).toEqual([1000]);
  });

  it('does not fire while the sheet moves, even slowly', () => {
    expect(play(createStability(), 0, 8000, (t) => sheet(t / 30))).toEqual([]);
    expect(play(createStability(), 0, 8000, (t) => sheet((t % 200) / 4))).toEqual([]);
  });

  it('is not worth showing while the sheet keeps moving', () => {
    const stability = createStability();
    const steady = Array.from({ length: 80 }, (_, i) =>
      stability.update(sheet((i % 3) * 40), i * 100, 640, 480),
    ).filter((result) => result.steady);
    expect(steady).toEqual([]);
  });

  it('does not take the turning point of a swing for a still sheet', () => {
    const stability = createStability();
    const shown = Array.from({ length: 200 }, (_, i) => {
      const t = i / 10;
      const dy = 47 * Math.cos(t * 2.6);
      const swing = sheet(37 * Math.sin(t * 2)).map((p) => ({ x: p.x, y: p.y + dy })) as Quad;
      return stability.update(swing, t * 1000, 640, 480).steady;
    });
    expect(shown).not.toContain(true);
  });

  it('holds on through the tremble of a hand once the sheet has settled', () => {
    const tremble = (t: number) => sheet(t < 800 ? 0 : 14 * Math.sin(t / 200));
    expect(play(createStability(), 0, 2500, tremble)).toHaveLength(1);
  });

  it('needs the sheet to leave or change before shooting again', () => {
    const stability = createStability({ holdMs: 500 });
    expect(play(stability, 0, 2000, () => sheet())).toHaveLength(1);
    // A blink of the detector is not leaving.
    expect(play(stability, 2000, 3500, (t) => (t < 2300 ? null : sheet()))).toEqual([]);
    expect(play(stability, 3500, 6000, (t) => (t < 4500 ? null : sheet()))).toHaveLength(1);
    expect(play(stability, 6000, 8000, () => sheet(0, 120))).toHaveLength(1);
  });

  it('stays quiet after being cancelled, across interruptions', () => {
    const stability = createStability({ holdMs: 500 });
    play(stability, 0, 300, () => sheet());
    stability.lock();
    stability.pause();
    expect(play(stability, 9000, 12000, () => sheet())).toEqual([]);
  });
});

describe('smoothQuad', () => {
  it('steadies a still sheet and follows a moving one without lag', () => {
    expect(smoothQuad(sheet(), sheet(2), 800)[0].x).toBeCloseTo(100.6);
    expect(smoothQuad(sheet(), sheet(16), 800)[0].x).toBe(116);
    expect(smoothQuad(sheet(), sheet(200), 800)[0].x).toBe(300);
  });
});

describe('detection loop', () => {
  afterEach(() => vi.useRealTimers());
  const frame = {} as ImageData;

  it('never overlaps and rests in proportion to the cost', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    const starts: number[] = [];
    let running = 0;
    let most = 0;
    const stop = startDetectionLoop({
      grab: () => frame,
      detector: async () => {
        starts.push(performance.now());
        most = Math.max(most, ++running);
        await new Promise((resolve) => setTimeout(resolve, 200));
        running--;
        return null;
      },
      onResult: () => {},
      onError: () => {},
    });
    await vi.advanceTimersByTimeAsync(2000);
    stop();
    const count = starts.length;
    await vi.advanceTimersByTimeAsync(2000);
    expect(most).toBe(1);
    expect(starts).toHaveLength(count);
    expect(starts[1]! - starts[0]!).toBe(500);
  });

  it('reports a failing detector once and drops invalid quads', async () => {
    vi.useFakeTimers();
    const onError = vi.fn();
    const onResult = vi.fn();
    let calls = 0;
    const [a, b, c, d] = sheet();
    const stop = startDetectionLoop({
      grab: () => frame,
      detector: () => {
        if (calls++ < 3) throw new Error('boom');
        return [a, c, b, d];
      },
      onResult,
      onError,
    });
    await vi.advanceTimersByTimeAsync(1000);
    stop();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onResult).toHaveBeenCalledWith(null, frame);
  });
});
