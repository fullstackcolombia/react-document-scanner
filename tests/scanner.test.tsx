// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef, StrictMode, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentScanner } from '../src';
import type { DocumentScannerHandle, DocumentScannerProps, ScanPage } from '../src';
import { fakeCamera, fakeImaging, image, notImage, setVisibility } from './browser';

beforeEach(fakeImaging);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function mount(props: DocumentScannerProps = {}, strict = false) {
  const ref = createRef<DocumentScannerHandle>();
  const scanner = <DocumentScanner ref={ref} {...props} />;
  const view = render(strict ? <StrictMode>{scanner}</StrictMode> : scanner);
  return { ...view, handle: () => ref.current! };
}
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const click = (name: string | RegExp) => act(async () => void fireEvent.click(button(name)));
const alertCode = async () =>
  (await screen.findByRole('alert')).parentElement!.getAttribute('data-code');
const ready = () =>
  waitFor(() => expect(button('Take picture').getAttribute('aria-disabled')).toBeNull());

describe('camera errors', () => {
  it.each([
    ['NotAllowedError', 'permission-denied'],
    ['NotFoundError', 'camera-not-found'],
    ['NotReadableError', 'camera-in-use'],
    ['UnknownError', 'camera-failed'],
  ])('%s becomes %s, with a way out', async (name, code) => {
    const camera = fakeCamera();
    camera.getUserMedia.mockRejectedValue(Object.assign(new Error(), { name }));
    const onError = vi.fn();
    mount({ onError });
    await click('Open camera');
    expect(await alertCode()).toBe(code);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0]![0].code).toBe(code);
    expect(button('Try again')).toBeTruthy();
    expect(button('Choose images')).toBeTruthy();
    await click('Try again');
    expect(camera.getUserMedia).toHaveBeenCalledTimes(2);
  });

  it('reports a browser without camera access and an insecure page', async () => {
    vi.stubGlobal('navigator', {});
    const { handle } = mount();
    await act(() => expect(handle().startCamera()).rejects.toMatchObject({ code: 'unsupported' }));
    fakeCamera();
    vi.stubGlobal('isSecureContext', false);
    await act(() =>
      expect(handle().startCamera()).rejects.toMatchObject({ code: 'insecure-context' }),
    );
  });

  it('rejects a capture without camera', async () => {
    const { handle } = mount();
    await act(() => expect(handle().capture()).rejects.toMatchObject({ code: 'camera-not-ready' }));
  });

  it('reports a track that ends on its own', async () => {
    const camera = fakeCamera();
    const onError = vi.fn();
    mount({ onError, autoStart: true });
    await ready();
    act(() => void camera.tracks[0]!.dispatchEvent(new Event('ended')));
    expect(await alertCode()).toBe('camera-failed');
    expect(camera.live()).toHaveLength(0);
    expect(button('Open camera')).toBeTruthy();
  });
});

describe('camera regressions', () => {
  it('lets a retry pick another camera after the chosen one disconnects', async () => {
    const camera = fakeCamera({ cameras: 2 });
    mount({ autoStart: true });
    await ready();
    await click('Switch camera');
    await ready();
    act(() => void camera.tracks.at(-1)!.dispatchEvent(new Event('ended')));
    await click('Try again');
    await ready();
    expect(camera.getUserMedia.mock.calls.at(-1)![0].video.deviceId).toBeUndefined();
  });

  it('keeps a working camera when the device list cannot be read', async () => {
    const camera = fakeCamera({ cameras: 2 });
    navigator.mediaDevices.enumerateDevices = () => Promise.reject(new Error('denied'));
    const onError = vi.fn();
    mount({ autoStart: true, onError });
    await ready();
    expect(camera.live()).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Switch camera' })).toBeNull();
    expect(onError).not.toHaveBeenCalled();
  });

  it('offers a file in photo mode when the camera is denied', async () => {
    const camera = fakeCamera();
    camera.getUserMedia.mockRejectedValue(Object.assign(new Error(), { name: 'NotAllowedError' }));
    mount({ mode: 'photo', autoStart: true });
    expect(await alertCode()).toBe('permission-denied');
    expect(button('Choose images')).toBeTruthy();
  });
});

describe('camera lifecycle', () => {
  it('asks only on click unless autoStart, with a muted inline video', async () => {
    const camera = fakeCamera();
    const { container } = mount();
    expect(camera.getUserMedia).not.toHaveBeenCalled();
    await click('Open camera');
    await ready();
    const video = container.querySelector('video')!;
    expect(video.muted).toBe(true);
    expect(video.hasAttribute('playsinline')).toBe(true);
    await click('Turn camera off');
    expect(camera.live()).toHaveLength(0);
  });

  it('keeps a single stream in StrictMode and closes it on unmount', async () => {
    const camera = fakeCamera({ hold: true });
    const { unmount } = mount({ autoStart: true }, true);
    await act(async () => camera.answer());
    await ready();
    expect(camera.live()).toHaveLength(1);
    unmount();
    expect(camera.live()).toHaveLength(0);
  });

  it('closes a stream that arrives after unmounting', async () => {
    const camera = fakeCamera({ hold: true });
    const onError = vi.fn();
    const { unmount } = mount({ autoStart: true, onError });
    unmount();
    await act(async () => camera.answer());
    expect(camera.tracks).toHaveLength(1);
    expect(camera.live()).toHaveLength(0);
    expect(onError).not.toHaveBeenCalled();
  });

  it('switches camera and toggles the light', async () => {
    const camera = fakeCamera({ cameras: 2, torch: true });
    mount({ autoStart: true });
    await ready();
    await click('Turn light on');
    expect(camera.tracks[0]!.torch).toBe(true);
    await click('Switch camera');
    await ready();
    expect(camera.live().map((t) => t.deviceId)).toEqual(['cam-1']);
    expect(button('Turn light on')).toBeTruthy();
  });

  it('keeps one stream when switching before the previous answer', async () => {
    const camera = fakeCamera({ cameras: 2, hold: true });
    const { handle } = mount({ autoStart: true });
    await act(async () => camera.answer());
    await ready();
    await click('Switch camera');
    await click('Switch camera');
    await act(async () => camera.answer());
    await ready();
    expect(camera.live().map((track) => track.deviceId)).toEqual(['cam-0']);
    await click('Switch camera');
    await act(async () => void handle().stopCamera());
    await act(async () => camera.answer());
    expect(camera.live()).toHaveLength(0);
  });

  it('offers no light or switch when the device has neither', async () => {
    fakeCamera();
    mount({ autoStart: true });
    await ready();
    expect(screen.queryByRole('button', { name: /light|Switch/ })).toBeNull();
  });

  it('turns off in a hidden tab and comes back only if it was on', async () => {
    const camera = fakeCamera();
    mount({ autoStart: true });
    await ready();
    await act(async () => setVisibility('hidden'));
    expect(camera.live()).toHaveLength(0);
    await act(async () => setVisibility('visible'));
    await ready();
    expect(camera.live()).toHaveLength(1);
    await click('Turn camera off');
    await act(async () => setVisibility('hidden'));
    await act(async () => setVisibility('visible'));
    expect(camera.live()).toHaveLength(0);
  });

  it('turns off while reviewing pages and comes back', async () => {
    const camera = fakeCamera();
    mount({ autoStart: true });
    await ready();
    await click('Take picture');
    // Blank frames have no sheet, so the review opens and the camera rests.
    expect(camera.live()).toHaveLength(0);
    await click('Cancel');
    await ready();
    await click('Review pages (1)');
    expect(camera.live()).toHaveLength(0);
    expect(await screen.findByRole('img', { name: 'Page 1' })).toBeTruthy();
    await click('Add more');
    await ready();
    expect(camera.live()).toHaveLength(1);
  });

  it('turns off when closed and when the page limit is reached', async () => {
    const camera = fakeCamera();
    const onCancel = vi.fn();
    mount({ autoStart: true, onCancel });
    await ready();
    await click('Close');
    expect(onCancel).toHaveBeenCalled();
    expect(camera.live()).toHaveLength(0);
    cleanup();
    const { handle } = mount({ autoStart: true, maxPages: 1 });
    await ready();
    await click('Take picture');
    await waitFor(() => expect(handle().getPages()).toHaveLength(1));
    expect(camera.live()).toHaveLength(0);
    await act(() => expect(handle().capture()).rejects.toMatchObject({ code: 'max-pages' }));
  });
});

describe('pages', () => {
  it('keeps every shot when controlled, even if they overlap', async () => {
    fakeCamera();
    const seen: number[] = [];
    function Host() {
      const [pages, setPages] = useState<ScanPage[]>([]);
      return (
        <>
          <output>{pages.length}</output>
          <DocumentScanner
            ref={ref}
            autoStart
            value={pages}
            onChange={(next) => {
              seen.push(next.length);
              // A parent that answers late, like one that saves first.
              setTimeout(() => setPages(next), 30);
            }}
          />
        </>
      );
    }
    const ref = createRef<DocumentScannerHandle>();
    render(<Host />);
    await ready();
    await act(async () => {
      await Promise.all([ref.current!.capture(), ref.current!.capture()]);
      await ref.current!.addFiles([image('a.jpg')]);
    });
    await waitFor(() => expect(screen.getByText('3', { selector: 'output' })).toBeTruthy());
    expect(seen).toEqual([1, 2, 3]);
    expect(ref.current!.getPages()).toHaveLength(3);
  });

  it('follows an external value', () => {
    const page = { id: 'a', source: new Blob(), width: 1, height: 1 } as ScanPage;
    const ref = createRef<DocumentScannerHandle>();
    const { rerender } = render(<DocumentScanner ref={ref} value={[page]} />);
    expect(ref.current!.getPages()).toEqual([page]);
    rerender(<DocumentScanner ref={ref} value={[]} />);
    expect(ref.current!.getPages()).toEqual([]);
  });

  it('skips an unreadable file and keeps the order of the others', async () => {
    const onError = vi.fn();
    const onChange = vi.fn();
    const { handle } = mount({ onError, onChange });
    await act(async () => {
      const added = await handle().addFiles([image('a'), notImage(), image('b')]);
      expect(added).toHaveLength(2);
    });
    expect(onError.mock.calls.map(([e]) => e.code)).toEqual(['invalid-file']);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(handle().getPages()).toHaveLength(2);
    act(() => handle().clear());
    expect(handle().getPages()).toEqual([]);
  });

  it('respects maxPages across overlapping imports', async () => {
    const onError = vi.fn();
    const { handle } = mount({ onError, maxPages: 2 });
    await act(async () => {
      await Promise.all([
        handle().addFiles([image('a')]),
        handle().addFiles([image('b'), image('c')]),
      ]);
    });
    expect(handle().getPages()).toHaveLength(2);
    expect(onError.mock.calls.map(([e]) => e.code)).toEqual(['max-pages']);
  });

  it('accepts chosen, dropped and pasted files, and leaves other pastes alone', async () => {
    const { handle, container } = mount();
    const root = screen.getByRole('group', { name: 'Document scanner' });
    const transfer = { files: [image('a')], types: ['Files'] };
    await act(async () => void fireEvent.drop(root, { dataTransfer: transfer }));
    await click('Cancel');
    await act(async () => void fireEvent.paste(root, { clipboardData: transfer }));
    await click('Cancel');
    await act(async () => {
      fireEvent.change(container.querySelector('input[type=file]')!, {
        target: { files: [image('c')] },
      });
    });
    await waitFor(() => expect(handle().getPages()).toHaveLength(3));
    expect(fireEvent.paste(root, { clipboardData: { files: [], types: ['text/plain'] } })).toBe(
      true,
    );
    expect(fireEvent.paste(document.body, { clipboardData: transfer })).toBe(true);
  });

  it('offers only what sources allows', () => {
    mount({ sources: ['file'] });
    expect(screen.queryByRole('button', { name: 'Open camera' })).toBeNull();
    cleanup();
    const { container } = mount({ sources: ['camera'] });
    expect(container.querySelector('input[type=file]')).toBeNull();
    cleanup();
    mount({ readOnly: true });
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('saves the pages, reports a failed save and frees the thumbnails', async () => {
    const onSave = vi.fn().mockRejectedValueOnce(new Error('offline'));
    const { handle, unmount } = mount({ onSave, sources: ['file'], maxPages: 1 });
    await act(async () => void (await handle().addFiles([image('a')])));
    expect(await screen.findByRole('img', { name: 'Page 1' })).toBeTruthy();
    await click('Save');
    expect(await alertCode()).toBe('export-failed');
    await click('Save');
    expect(onSave).toHaveBeenLastCalledWith(handle().getPages());
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(
      vi.mocked(URL.createObjectURL).mock.calls.length,
    );
  });

  it('speaks Spanish and accepts custom labels', () => {
    mount({ locale: 'es', labels: { chooseFiles: 'Subir' } });
    expect(button('Abrir cámara')).toBeTruthy();
    expect(button('Subir')).toBeTruthy();
  });

  it('reports a failing custom detector once and keeps working', async () => {
    fakeCamera();
    const onError = vi.fn();
    const detector = vi.fn(() => {
      throw new Error('boom');
    });
    const { handle } = mount({ autoStart: true, detector, onError });
    await ready();
    await waitFor(() => expect(detector.mock.calls.length).toBeGreaterThan(1), { timeout: 3000 });
    await act(async () => void (await handle().capture()));
    expect(handle().getPages()[0]!.corners).toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0]![0].code).toBe('detector-failed');
  });

  it('counts down, cancels and then shoots by itself only once', async () => {
    fakeCamera();
    const detector = () =>
      [
        { x: 40, y: 40 },
        { x: 440, y: 40 },
        { x: 440, y: 320 },
        { x: 40, y: 320 },
      ] as const;
    const { handle } = mount({
      autoStart: true,
      autoCapture: true,
      detector: () => [...detector()],
    });
    await screen.findByText(/Capturing in/, {}, { timeout: 3000 });
    await click('Cancel');
    await act(() => new Promise((resolve) => setTimeout(resolve, 2000)));
    expect(handle().getPages()).toHaveLength(0);
    cleanup();
    const second = mount({ autoStart: true, autoCapture: true, detector: () => [...detector()] });
    // Rendering must be allowed to happen first: React 18 holds it until `act` returns.
    await ready();
    await waitFor(() => expect(second.handle().getPages()).toHaveLength(1), { timeout: 5000 });
    await act(() => new Promise((resolve) => setTimeout(resolve, 2000)));
    expect(second.handle().getPages()).toHaveLength(1);
  }, 15_000);
});
