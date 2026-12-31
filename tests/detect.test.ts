import { describe, expect, it } from 'vitest';
import { detectDocument } from '../src';
import { isValidQuad } from '../src/core/geometry';
import type { Quad } from '../src/core/types';
import {
  flat,
  iou,
  type Paint,
  printed,
  project,
  random,
  render,
  type Scene,
  valueNoise,
} from './synth';

const backgrounds: Record<string, (seed: number) => Paint> = {
  dark: () => flat(48, 42, 40),
  light: () => flat(182, 178, 170),
  wood: (seed) => {
    const grain = valueNoise(seed, 160, 5);
    const knots = valueNoise(seed + 1, 40, 25);
    return (x, y) => {
      const v = grain(x, y) * 45 + knots(x, y) * 20;
      return [105 + v, 70 + v * 0.8, 40 + v * 0.6];
    };
  },
  fabric: (seed) => {
    const weave = valueNoise(seed, 4, 4);
    return (x, y) => {
      const v = 60 + weave(x, y) * 70;
      return [v, v, v + 20];
    };
  },
  tiles: () => (x, y) => (x % 210 < 4 || y % 230 < 4 ? [70, 70, 70] : [150, 146, 140]),
};

/** Fixed bank: every kind of background, with shadow, roll, perspective and receipts. */
function buildCase(i: number): { name: string; scene: Scene; truth: Quad } {
  const rnd = random(1000 + i);
  const kind = Object.keys(backgrounds)[i % 5]!;
  const landscape = i % 7 === 3;
  const [width, height] = landscape ? [640, 480] : [480, 640];
  const receipt = i % 8 === 5;
  const [w, h] = receipt ? [0.27, 1] : landscape && i % 2 ? [1, 0.707] : [0.707, 1];
  const tilt = {
    pitch: (rnd() - 0.4) * 0.8,
    yaw: (rnd() - 0.5) * 0.6,
    roll: (rnd() - 0.5) * (i % 3 === 0 ? 1.2 : 0.3),
    dist: 2,
  };
  const focal = 800;
  const raw = project(w, h, tilt, { width, height, focal });
  const span = (k: 'x' | 'y') =>
    Math.max(...raw.map((p) => p[k])) - Math.min(...raw.map((p) => p[k]));
  const fill = 0.68 + rnd() * 0.22;
  const zoom = Math.min((width * fill) / span('x'), (height * fill) / span('y'));
  const centred = project(w, h, tilt, { width, height, focal: focal * zoom });
  const mid = (k: 'x' | 'y') =>
    (Math.max(...centred.map((p) => p[k])) + Math.min(...centred.map((p) => p[k]))) / 2;
  const shift = (k: 'x' | 'y', size: number) =>
    size / 2 - mid(k) + (rnd() - 0.5) * size * (1 - fill) * 0.6;
  const dx = shift('x', width);
  const dy = shift('y', height);
  const truth = centred.map((p) => ({ x: p.x + dx, y: p.y + dy })) as Quad;
  const shadow = i % 4 === 1;
  const angle = rnd() * Math.PI * 2;
  const light = (x: number, y: number) => {
    const t = ((x - width / 2) * Math.cos(angle) + (y - height / 2) * Math.sin(angle)) / height;
    return 0.8 + Math.max(-0.28, Math.min(0.2, t * 0.6));
  };
  const paper = 222 + Math.round(rnd() * 24);
  return {
    name: `#${i} ${kind}${receipt ? ' receipt' : ''}${shadow ? ' shadow' : ''}`,
    truth,
    scene: {
      width,
      height,
      background: backgrounds[kind]!(i),
      sheet: { corners: truth, paint: printed(paper, i, receipt ? 30 : 18) },
      light: shadow ? light : undefined,
      noise: i % 6 === 2 ? 9 : 2,
      seed: i,
    },
  };
}

describe('detectDocument', () => {
  it('finds the sheet with IoU >= 0.95 in at least 90 % of 60 scenes', () => {
    const failed: string[] = [];
    const scores: number[] = [];
    const times: number[] = [];
    for (let i = 0; i < 60; i++) {
      const { name, scene, truth } = buildCase(i);
      const image = render(scene);
      const start = performance.now();
      const found = detectDocument(image);
      times.push(performance.now() - start);
      const score = found && isValidQuad(found) ? iou(truth, found) : 0;
      scores.push(score);
      if (score < 0.95) failed.push(`${name}: ${found ? score.toFixed(3) : 'null'}`);
    }
    times.sort((a, b) => a - b);
    scores.sort((a, b) => a - b);
    console.log(
      `detector: ${60 - failed.length}/60, median IoU ${scores[30]!.toFixed(4)}, min ` +
        `${scores[0]!.toFixed(3)}, median ${times[30]!.toFixed(1)} ms, p95 ${times[56]!.toFixed(1)} ms\n` +
        failed.map((f) => `  ${f}\n`).join(''),
    );
    expect(failed.length).toBeLessThanOrEqual(6);
    // Loose on purpose: the test runner slows these loops several times over. The 30 ms budget
    // is measured on the built package.
    expect(times[30]).toBeLessThan(400);
  }, 60_000);

  it('returns null when there is no sheet', () => {
    const size = { width: 480, height: 640 };
    const found: string[] = [];
    const scenes: [string, Scene][] = [];
    for (let seed = 0; seed < 4; seed++) {
      for (const [name, paint] of Object.entries(backgrounds)) {
        scenes.push([`${name} ${seed}`, { ...size, background: paint(seed), seed }]);
      }
      scenes.push([`noise ${seed}`, { ...size, background: flat(128), noise: 30, seed }]);
      scenes.push([
        `gradient ${seed}`,
        { ...size, background: (x, y) => flat(60 + (x + y) / (6 + seed))(x, y), seed },
      ]);
    }
    for (const [name, scene] of scenes) {
      if (detectDocument(render(scene))) found.push(name);
    }
    console.log(`no sheet: ${scenes.length - found.length}/${scenes.length} null`);
    expect(found).toEqual([]);
  }, 60_000);

  it('answers in pixels of a large frame quickly', () => {
    const corners: Quad = [
      { x: 320, y: 140 },
      { x: 1500, y: 200 },
      { x: 1600, y: 960 },
      { x: 260, y: 900 },
    ];
    const image = render({
      width: 1920,
      height: 1080,
      background: flat(50),
      sheet: { corners, paint: printed(235, 9) },
    });
    const times = Array.from({ length: 5 }, () => {
      const start = performance.now();
      expect(iou(corners, detectDocument(image)!)).toBeGreaterThan(0.97);
      return performance.now() - start;
    }).sort((a, b) => a - b);
    console.log(`1920x1080 frame: ${times[2]!.toFixed(1)} ms `);
    expect(times[2]).toBeLessThan(300);
  });

  it('does not take a dark joint along the frame for a sheet border', () => {
    const background: Paint = (x, y) => (x < 4 || y < 4 ? [70, 70, 70] : [150, 146, 140]);
    expect(detectDocument(render({ width: 480, height: 640, background }))).toBeNull();
  });

  it('ignores tiny frames', () => {
    expect(detectDocument(render({ width: 20, height: 20, background: flat(0) }))).toBeNull();
  });
});
