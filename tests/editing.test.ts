import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isFullPhoto, moveCorner } from '../src/core/corners';
import { fullQuad } from '../src/core/geometry';
import { createImageCache, slotOf } from '../src/core/image-cache';
import { movePage, removalOf, restorePage } from '../src/core/page-list';
import type { ScanPage } from '../src/core/types';

const page = (id: string, extra: Partial<ScanPage> = {}): ScanPage => ({
  id,
  source: new Blob([id]),
  width: 100,
  height: 200,
  corners: null,
  rotation: 0,
  filter: 'color',
  ...extra,
});
const ids = (pages: ScanPage[]) => pages.map((p) => p.id).join('');

describe('moveCorner', () => {
  const quad = fullQuad(100, 200);

  it('keeps the corner inside the photo', () => {
    expect(moveCorner(quad, 0, { x: -50, y: 30 }, 100, 200)[0]).toEqual({ x: 0, y: 30 });
    expect(moveCorner(quad, 2, { x: 500, y: 500 }, 100, 200)[2]).toEqual({ x: 100, y: 200 });
  });

  it('refuses to cross or flatten the outline', () => {
    expect(moveCorner(quad, 0, { x: 100, y: 200 }, 100, 200)).toBe(quad);
    expect(moveCorner(quad, 0, { x: 50, y: 100 }, 100, 200)).toBe(quad);
    expect(isFullPhoto(quad, 100, 200)).toBe(true);
  });
});

describe('page list', () => {
  const list = ['a', 'b', 'c', 'd'].map((id) => page(id));

  it('moves within the ends', () => {
    expect(ids(movePage(list, 'c', 0))).toBe('cabd');
    expect(ids(movePage(list, 'a', 99))).toBe('bcda');
    expect(movePage(list, 'a', -1)).toBe(list);
  });

  it('restores next to its neighbours after other changes', () => {
    const removal = removalOf(list, 'b')!;
    const rest = list.filter((p) => p.id !== 'b');
    expect(ids(restorePage(rest, removal))).toBe('abcd');
    expect(ids(restorePage(movePage(rest, 'a', 2), removal))).toBe('cdab');
    expect(ids(restorePage([rest[1]!, rest[2]!], removal))).toBe('bcd');
    expect(ids(restorePage([page('z')], removal))).toBe('zb');
    expect(restorePage(list, removal)).toBe(list);
  });
});

describe('image cache', () => {
  let created: string[];
  let revoked: string[];
  beforeEach(() => {
    created = [];
    revoked = [];
    URL.createObjectURL = () => created[created.push(`blob:${created.length}`) - 1]!;
    URL.revokeObjectURL = (url) => void revoked.push(url);
  });

  const setup = () => {
    let running = 0;
    let most = 0;
    const answers: (() => void)[] = [];
    const render = vi.fn(async () => {
      most = Math.max(most, ++running);
      await new Promise<void>((resolve) => answers.push(resolve));
      running--;
      return new Blob();
    });
    const cache = createImageCache({ render, onError: () => {} });
    const settle = async () => {
      while (answers.length) {
        answers.shift()!();
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    };
    const sync = (pages: ScanPage[]) =>
      cache.sync(
        pages.map((p) => ({ page: p, size: 240 })),
        new Set(pages.map((p) => p.id)),
      );
    return { cache, render, settle, sync, most: () => most };
  };

  it('renders one at a time and only what changed', async () => {
    const { render, settle, sync, most } = setup();
    const [a, b] = [page('a'), page('b')];
    sync([a, b]);
    await settle();
    sync([a, { ...b, rotation: 90 }]);
    await settle();
    expect(render).toHaveBeenCalledTimes(3);
    expect(most()).toBe(1);
    expect(revoked).toEqual(['blob:1']);
  });

  it('drops late results of old settings and frees every URL', async () => {
    const { cache, settle, sync } = setup();
    const a = page('a');
    sync([a]);
    sync([{ ...a, filter: 'bw' }]);
    await settle();
    expect(created).toHaveLength(1);
    expect(cache.getUrls().get(slotOf('a', 240))).toBe('blob:0');
    sync([]);
    sync([page('b')]);
    cache.clear();
    await settle();
    expect(revoked).toEqual(created);
  });

  it('does not retry a page that cannot be rendered', async () => {
    const render = vi.fn(() => Promise.reject(new Error('broken')));
    const onError = vi.fn();
    const cache = createImageCache({ render, onError });
    const request = [{ page: page('a'), size: 240 }];
    cache.sync(request, new Set(['a']));
    await new Promise((resolve) => setTimeout(resolve, 0));
    cache.sync(request, new Set(['a']));
    expect(render).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
  });
});
