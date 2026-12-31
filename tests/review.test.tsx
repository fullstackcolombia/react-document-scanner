// @vitest-environment jsdom
/** Corner review (DS-09) and page list (DS-10). The fake photos are 640x480. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentScanner } from '../src';
import type { DocumentScannerHandle, DocumentScannerProps, Quad, ScanPage } from '../src';
import { fakeCamera, fakeImaging, image } from './browser';

const surfaces: HTMLCanvasElement[] = [];

beforeEach(() => {
  fakeImaging();
  surfaces.length = 0;
  const create = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    const element = create(tag);
    if (tag === 'canvas') surfaces.push(element as HTMLCanvasElement);
    return element;
  });
  // The editor stage is shown at half the size of the photo.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 10,
    top: 20,
    width: 320,
    height: 240,
  } as DOMRect);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const found: Quad = [
  { x: 100, y: 100 },
  { x: 500, y: 100 },
  { x: 500, y: 400 },
  { x: 100, y: 400 },
];
const detector = () => found.map((p) => ({ ...p })) as Quad;
const page = (id: string, corners: Quad | null = null): ScanPage => ({
  id,
  source: new Blob([id], { type: 'image/jpeg' }),
  width: 640,
  height: 480,
  corners,
  rotation: 0,
  filter: 'color',
});

function mount(props: DocumentScannerProps = {}) {
  const ref = createRef<DocumentScannerHandle>();
  const view = render(<DocumentScanner ref={ref} {...props} />);
  return { ...view, pages: () => ref.current!.getPages(), handle: () => ref.current! };
}
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const query = (name: string | RegExp) => screen.queryByRole('button', { name });
/** Browsers focus a button that is activated; `fireEvent.click` alone does not. */
const click = (name: string | RegExp) =>
  act(async () => {
    button(name).focus();
    fireEvent.click(button(name));
  });
const handle = () => button('Top left corner');
const key = (name: string, shiftKey = false) =>
  act(async () => void fireEvent.keyDown(handle(), { key: name, shiftKey }));
/** jsdom has no PointerEvent, so the pointer fields are added to a plain event. */
const pointer = (type: string, clientX = 0, clientY = 0) =>
  act(async () => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY });
    Object.defineProperty(event, 'pointerId', { value: 1 });
    fireEvent(handle(), event);
  });
const thumbnails = () =>
  Array.from(document.querySelectorAll('.rds-thumbnail'), (t) => t.getAttribute('aria-label'));
const addFiles = (files: File[]) =>
  act(async () => {
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files } });
  });

const fullQuad: Quad = [
  { x: 0, y: 0 },
  { x: 640, y: 0 },
  { x: 640, y: 480 },
  { x: 0, y: 480 },
];

describe('corner review', () => {
  const open = async (props: DocumentScannerProps = {}) => {
    const onChange = vi.fn();
    const view = mount({ defaultValue: [page('a', found)], onChange, maxPages: 1, ...props });
    await click('Adjust corners');
    return { ...view, onChange };
  };

  it('drags in photo pixels and confirms with a single change', async () => {
    const { pages, onChange, container } = await open();
    // The corner (100, 100) is shown at (60, 70); grab it a little off centre.
    await pointer('pointerdown', 63, 72);
    expect(container.querySelector('.rds-loupe')).not.toBeNull();
    await pointer('pointermove', 73, 92);
    await pointer('pointerup', 73, 92);
    expect(container.querySelector('.rds-loupe')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    await click('Confirm');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(pages()[0]!.corners![0]).toEqual({ x: 120, y: 140 });
  });

  it('undoes a cancelled drag, by the system or with Escape', async () => {
    const { pages } = await open();
    await pointer('pointerdown', 60, 70);
    await pointer('pointermove', 100, 100);
    await pointer('pointercancel');
    expect(handle().style.left).toBe('15.625%');
    await pointer('pointerdown', 60, 70);
    await pointer('pointermove', 100, 100);
    await key('Escape');
    expect(handle().style.left).toBe('15.625%');
    await key('Escape');
    expect(query('Confirm')).toBeNull();
    expect(pages()[0]!.corners).toEqual(found);
  });

  it('moves with arrows and announces the position once they stop', async () => {
    const { pages } = await open();
    expect(document.activeElement).toBe(handle());
    vi.useFakeTimers();
    await key('ArrowRight');
    await key('ArrowDown', true);
    const status = () => screen.getByRole('status').textContent;
    expect(status()).toBe('');
    await act(() => vi.advanceTimersByTimeAsync(600));
    expect(status()).toBe('Top left corner: 101, 110');
    vi.useRealTimers();
    await click('Confirm');
    expect(pages()[0]!.corners![0]).toEqual({ x: 101, y: 110 });
  });

  it('never leaves the photo or crosses the outline', async () => {
    const { pages } = await open();
    await pointer('pointerdown', 60, 70);
    await pointer('pointermove', -500, -500);
    expect(handle().style.left).toBe('0%');
    await pointer('pointermove', 900, 900);
    expect(handle().style.left).toBe('0%');
    await pointer('pointerup');
    await click('Confirm');
    expect(pages()[0]!.corners![0]).toEqual({ x: 0, y: 0 });
  });

  it('takes the full photo, detects again and can cancel', async () => {
    const { pages, onChange } = await open({ detector });
    await click('Use full photo');
    await click('Cancel');
    expect(onChange).not.toHaveBeenCalled();
    await click('Adjust corners');
    await click('Use full photo');
    await click('Detect again');
    expect(handle().style.left).toBe('15.625%');
    await click('Use full photo');
    await click('Confirm');
    expect(pages()[0]!.corners).toEqual(fullQuad);
    expect(thumbnails()).toEqual(['Page 1']);
  });

  it('says so when detecting again finds nothing', async () => {
    await open();
    await click('Detect again');
    expect(screen.getByText(/No sheet was found/, { selector: 'p' })).toBeTruthy();
  });
});

describe('flow', () => {
  it('opens the review only when a shot has no sheet', async () => {
    fakeCamera();
    const blind = mount({ autoStart: true });
    await waitFor(() => expect(button('Take picture').getAttribute('aria-disabled')).toBeNull());
    await click('Take picture');
    expect(button('Top left corner')).toBeTruthy();
    cleanup();
    expect(blind).toBeTruthy();
    mount({ autoStart: true, detector });
    await waitFor(() => expect(button('Take picture').getAttribute('aria-disabled')).toBeNull());
    await click('Take picture');
    expect(query('Top left corner')).toBeNull();
    await click('Adjust last page');
    expect(button('Top left corner')).toBeTruthy();
    await click('Confirm');
    expect(button('Take picture')).toBeTruthy();
  });

  it('marks pages without a sheet instead of reviewing several imports', async () => {
    mount();
    await addFiles([image('a'), image('b')]);
    expect(query('Top left corner')).toBeNull();
    expect(thumbnails()).toEqual(['Page 1, Sheet not detected', 'Page 2, Sheet not detected']);
    await click('Adjust corners');
    await click('Confirm');
    expect(thumbnails()).toEqual(['Page 1, Sheet not detected', 'Page 2']);
  });

  it('keeps a confirmed full photo unmarked after reopening', async () => {
    const first = mount();
    await addFiles([image('a')]);
    await click('Confirm');
    const saved = first.pages();
    expect(saved[0]!.corners).toEqual(fullQuad);
    cleanup();
    mount({ defaultValue: saved });
    expect(thumbnails()).toEqual(['Page 1']);
  });

  it('has no corners in photo mode', async () => {
    mount({ mode: 'photo' });
    await addFiles([image('a')]);
    await click('Review pages (1)');
    expect(query('Adjust corners')).toBeNull();
    expect(thumbnails()).toEqual(['Page 1']);
  });
});

describe('page list', () => {
  const three = () => [page('a', found), page('b', found), page('c', found)];
  const order = (pages: ScanPage[]) => pages.map((p) => p.id).join('');
  const select = (n: number) => click(`Page ${n}`);

  it('edits filter and rotation of reopened pages', async () => {
    const { pages } = mount({ defaultValue: three(), maxPages: 3 });
    await select(2);
    await click('Black and white');
    await click('Rotate');
    expect(pages()[1]).toMatchObject({ filter: 'bw', rotation: 90 });
    expect(button('Black and white').getAttribute('aria-pressed')).toBe('true');
  });

  it('offers the given filters in their order, and none if there is one', async () => {
    mount({ defaultValue: three(), maxPages: 3, filters: ['bw', 'original'] });
    const group = screen.getByRole('group', { name: 'Filter' });
    expect(Array.from(group.children, (c) => c.textContent)).toEqual([
      'Black and white',
      'Original',
    ]);
    cleanup();
    const single = mount({ filters: ['gray'], sources: ['file'] });
    await addFiles([image('a'), image('b')]);
    expect(screen.queryByRole('group', { name: 'Filter' })).toBeNull();
    expect(single.pages()[0]!.filter).toBe('gray');
  });

  it('reorders with the buttons and by dragging', async () => {
    const { pages } = mount({ defaultValue: three(), maxPages: 3 });
    await click('Move later');
    expect(order(pages())).toBe('bac');
    await click('Move later');
    expect(order(pages())).toBe('bca');
    // The button stays in place (only marked as disabled), and so does the focus.
    expect(document.activeElement).toBe(button('Move later'));
    const data = new Map<string, string>();
    const dataTransfer = {
      setData: (type: string, value: string) => data.set(type, value),
      getData: (type: string) => data.get(type) ?? '',
      types: ['application/x-rds-page'],
    };
    const items = document.querySelectorAll('.rds-pages li');
    fireEvent.dragStart(items[2]!, { dataTransfer });
    await act(async () => void fireEvent.drop(items[0]!, { dataTransfer }));
    expect(order(pages())).toBe('abc');
    expect(screen.getByRole('status').textContent).toBe('Page moved to position 1');
  });

  it('deletes keeping a selection and focus, and undoes in place', async () => {
    const { pages, handle: api } = mount({ defaultValue: three(), maxPages: 4 });
    await select(2);
    await click('Delete');
    expect(order(pages())).toBe('ac');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Page 2');
    await click('Move earlier');
    await click('Undo');
    expect(order(pages())).toBe('cab');
    await click('Delete');
    await click('Delete');
    await click('Delete');
    expect(pages()).toEqual([]);
    expect(document.activeElement).toBe(button('Undo'));
    await click('Undo');
    expect(pages()).toHaveLength(1);
    act(() => api().clear());
    expect(query('Undo')).toBeNull();
  });

  it('retakes in place, also with a single page allowed', async () => {
    fakeCamera();
    const { pages } = mount({ defaultValue: three(), maxPages: 3, detector });
    await select(2);
    await click('Black and white');
    await click('Retake');
    await waitFor(() => expect(button('Take picture').getAttribute('aria-disabled')).toBeNull());
    await click('Take picture');
    expect(pages().map((p) => p.id === 'b')).toEqual([false, false, false]);
    expect([pages()[0]!.id, pages()[2]!.id]).toEqual(['a', 'c']);
    expect(pages()[1]!.filter).toBe('bw');
    cleanup();
    const single = mount({ defaultValue: [page('a', found)], maxPages: 1, detector });
    await click('Retake');
    await addFiles([image('new')]);
    expect(single.pages()).toHaveLength(1);
    expect(single.pages()[0]!.id).not.toBe('a');
  });

  it('cancels a retake without changes', async () => {
    fakeCamera();
    const { pages } = mount({ defaultValue: three(), maxPages: 3 });
    await click('Retake');
    await click('Cancel');
    expect(order(pages())).toBe('abc');
    expect(button('Retake')).toBeTruthy();
  });

  it('shows pages without any editing when read only', () => {
    mount({ defaultValue: three(), readOnly: true });
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Page 1',
      'Page 2',
      'Page 3',
    ]);
    expect(document.querySelector('[draggable=true]')).toBeNull();
  });

  it('follows a controlled value', async () => {
    const onChange = vi.fn();
    mount({ value: three(), onChange, maxPages: 3 });
    await click('Rotate');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]![0][0].rotation).toBe(90);
  });

  it('frees every object URL and canvas', async () => {
    const { unmount } = mount({ defaultValue: three(), maxPages: 3, detector });
    const urls = vi.mocked(URL.createObjectURL);
    await waitFor(() => expect(urls.mock.calls.length).toBeGreaterThanOrEqual(4));
    await click('Rotate');
    await click('Adjust corners');
    await click('Detect again');
    await click('Cancel');
    await click('Delete');
    await click('Undo');
    await waitFor(() => expect(urls.mock.calls.length).toBeGreaterThan(5));
    unmount();
    // A render still in flight finishes and releases its canvas shortly after.
    await waitFor(() => expect(surfaces.filter((canvas) => canvas.width > 0)).toEqual([]));
    const revoked = vi.mocked(URL.revokeObjectURL).mock.calls.map(([url]) => url);
    expect(revoked).toHaveLength(urls.mock.calls.length);
    expect(surfaces.length).toBeGreaterThan(0);
  });
});
