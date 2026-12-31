/** The canvas layer against a minimal stand-in of the browser. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPage, createPdf, renderPage } from '../src';
import type { Quad } from '../src';

const close = vi.fn();
const decode = vi.fn();
const encoded: { width: number; height: number; type: string; quality: number }[] = [];

function canvas() {
  const element = {
    width: 0,
    height: 0,
    getContext: (_kind: string, settings: unknown) => {
      contexts.push(settings);
      return {
        fillRect: () => {},
        drawImage: () => {},
        putImageData: () => {},
        getImageData: (_x: number, _y: number, width: number, height: number) =>
          blank(width, height),
        createImageData: blank,
      };
    },
    toBlob: (done: (blob: Blob) => void, type: string, quality: number) => {
      encoded.push({ width: element.width, height: element.height, type, quality });
      done(new Blob(['jpeg'], { type }));
    },
  };
  return element;
}
/** Settings each canvas was created with. */
const contexts: unknown[] = [];
const blank = (width: number, height: number) => ({
  data: new Uint8ClampedArray(width * height * 4),
  width,
  height,
});

beforeEach(() => {
  encoded.length = 0;
  contexts.length = 0;
  close.mockClear();
  decode.mockReset().mockResolvedValue({ width: 6000, height: 8000, close });
  vi.stubGlobal('createImageBitmap', decode);
  vi.stubGlobal('document', { createElement: canvas });
});
afterEach(() => vi.unstubAllGlobals());

const file = new Blob(['photo']);

describe('createPage', () => {
  it('stores an upright, size-capped copy and scales the detected corners to it', async () => {
    const found: Quad = [
      { x: 48, y: 64 },
      { x: 432, y: 64 },
      { x: 432, y: 576 },
      { x: 48, y: 576 },
    ];
    const page = await createPage(file, { detector: () => found });
    expect(decode).toHaveBeenCalledWith(file, { imageOrientation: 'from-image' });
    expect(page).toMatchObject({ width: 3072, height: 4096, rotation: 0, filter: 'color' });
    expect(page.corners![2]).toEqual({ x: 2764.8, y: 3686.4 });
    expect(encoded[0]).toMatchObject({ width: 3072, height: 4096, type: 'image/jpeg' });
    expect(page.source).not.toBe(file);
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('keeps the whole photo without detection or with crossed corners', async () => {
    const crossed: Quad = [
      { x: 0, y: 0 },
      { x: 9, y: 9 },
      { x: 9, y: 0 },
      { x: 0, y: 9 },
    ];
    expect((await createPage(file, { detect: false })).corners).toBeNull();
    expect((await createPage(file, { detector: () => crossed })).corners).toBeNull();
  });

  it('reports a failing custom detector with its own code', async () => {
    const detector = () => {
      throw new Error('boom');
    };
    await expect(createPage(file, { detector })).rejects.toMatchObject({ code: 'detector-failed' });
    // The photo and the reduced copy the detector looked at.
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('yields between steps and encodes off the main thread where it can', async () => {
    const turn = vi.fn(() => Promise.resolve());
    vi.stubGlobal('scheduler', { yield: turn });
    const convertToBlob = vi.fn(() => Promise.resolve(new Blob(['jpeg'])));
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        getContext = canvas().getContext;
        convertToBlob = convertToBlob;
        constructor(
          public width: number,
          public height: number,
        ) {}
      },
    );
    await createPage(file);
    expect(convertToBlob).toHaveBeenCalledWith({ type: 'image/jpeg', quality: 0.95 });
    expect(encoded).toHaveLength(0);
    expect(turn.mock.calls.length).toBeGreaterThanOrEqual(5);
  });

  it('stores a photo that needs no change as it is, and copies one with EXIF data', async () => {
    decode.mockResolvedValue({ width: 1920, height: 1080, close });
    const jpeg = (marker: number) =>
      new Blob([new Uint8Array([0xff, 0xd8, 0xff, marker, 0, 4, 1, 2, 0xff, 0xda, 0, 2])]);
    const plain = jpeg(0xe0);
    expect((await createPage(plain, { detect: false })).source).toBe(plain);
    expect(encoded).toHaveLength(0);
    const tagged = jpeg(0xe1);
    expect((await createPage(tagged, { detect: false })).source).not.toBe(tagged);
    expect(encoded).toHaveLength(1);
  });

  it('keeps every canvas out of the GPU, where encoding a large one blocks the page', async () => {
    await createPage(file);
    expect(contexts).toHaveLength(2);
    contexts.forEach((c) => expect(c).toMatchObject({ willReadFrequently: true }));
  });

  it('reports an unreadable file', async () => {
    decode.mockRejectedValue(new Error('bad'));
    await expect(createPage(file)).rejects.toMatchObject({ code: 'invalid-file' });
  });

  it('reports a missing browser', async () => {
    vi.unstubAllGlobals();
    await expect(createPage(file)).rejects.toMatchObject({ code: 'unsupported' });
  });
});

describe('renderPage and createPdf', () => {
  const page = async () => {
    const created = await createPage(file, { detect: false });
    decode.mockResolvedValue({ width: created.width, height: created.height, close });
    encoded.length = 0;
    return created;
  };

  it('defaults to JPEG at 0.9 with 2480 px and swaps sides when rotated', async () => {
    const source = await page();
    await renderPage(source);
    await renderPage({ ...source, rotation: 90 }, { maxSize: 800, type: 'image/png' });
    expect(encoded).toEqual([
      { width: 1860, height: 2480, type: 'image/jpeg', quality: 0.9 },
      { width: 800, height: 600, type: 'image/png', quality: 0.9 },
    ]);
    // A full-size page takes several seconds inside the test runner.
  }, 30_000);

  it('builds a PDF with one image per page', async () => {
    const source = await page();
    const pdf = await createPdf([source, source], { maxSize: 100 });
    expect(pdf.type).toBe('application/pdf');
    expect(await pdf.text()).toContain('/Count 2');
  });
});
