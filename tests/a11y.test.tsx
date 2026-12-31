// @vitest-environment jsdom
/** Focus, speech and names (DS-12). Buttons are activated with the focus on them, as by keyboard. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentScanner } from '../src';
import type { DocumentScannerHandle, DocumentScannerProps, Quad } from '../src';
import { fakeCamera, fakeImaging, image } from './browser';

beforeEach(fakeImaging);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const found: Quad = [
  { x: 40, y: 40 },
  { x: 440, y: 40 },
  { x: 440, y: 320 },
  { x: 40, y: 320 },
];
const detector = () => found.map((p) => ({ ...p })) as Quad;

function mount(props: DocumentScannerProps = {}) {
  const ref = createRef<DocumentScannerHandle>();
  const view = render(<DocumentScanner ref={ref} {...props} />);
  return { ...view, handle: () => ref.current! };
}
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const focused = () => document.activeElement as HTMLElement;
const nameOf = () => focused().getAttribute('aria-label') ?? focused().textContent;
const press = (name: string | RegExp) =>
  act(async () => {
    button(name).focus();
    fireEvent.click(button(name));
  });
const spoken = () => screen.getByRole('status').textContent;
const ready = () =>
  waitFor(() => expect(button('Take picture').getAttribute('aria-disabled')).toBeNull());

describe('focus', () => {
  it('follows every step of the flow and never falls on the page', async () => {
    fakeCamera();
    mount();
    await press('Open camera');
    await ready();
    expect(nameOf()).toBe('Take picture');
    await press('Take picture');
    expect(nameOf()).toBe('Top left corner');
    await press('Confirm');
    await ready();
    expect(nameOf()).toBe('Take picture');
    await press('Review pages (1)');
    expect(nameOf()).toBe('Page 1');
    await press('Delete');
    expect(nameOf()).toBe('Undo');
    await press('Undo');
    expect(focused()).not.toBe(document.body);
    await press('Retake');
    await ready();
    expect(nameOf()).toBe('Take picture');
    await press('Turn camera off');
    expect(nameOf()).toBe('Open camera');
  });

  it('keeps the focus on the shutter while a shot is processed', async () => {
    fakeCamera();
    mount({ autoStart: true, detector });
    await ready();
    await press('Take picture');
    expect(nameOf()).toBe('Take picture');
  });

  it('moves on when an error is dismissed and never steals focus from outside', async () => {
    const camera = fakeCamera();
    camera.getUserMedia.mockRejectedValue(Object.assign(new Error(), { name: 'NotAllowedError' }));
    mount({ detector });
    await press('Open camera');
    await press('Dismiss');
    expect(focused()).not.toBe(document.body);
    const outside = document.createElement('input');
    document.body.append(outside);
    outside.focus();
    await act(async () => {
      fireEvent.change(document.querySelector('input[type=file]')!, {
        target: { files: [image('a')] },
      });
    });
    expect(focused()).toBe(outside);
    outside.remove();
  });
});

describe('speech', () => {
  it('has one live region, plus alerts for errors', async () => {
    const { container } = mount({ defaultValue: [] });
    await act(async () => {
      fireEvent.change(container.querySelector('input[type=file]')!, {
        target: { files: [new File(['x'], 'a.txt', { type: 'text/plain' })] },
      });
    });
    expect(container.querySelectorAll('[role=status], [aria-live]')).toHaveLength(1);
    expect(screen.getByRole('alert').textContent).toContain('not an image');
  });

  it('says the sheet is detected only when that changes, and which page was added', async () => {
    fakeCamera();
    let visible = true;
    mount({ autoStart: true, detector: () => (visible ? detector() : null) });
    await ready();
    const said: string[] = [];
    const region = screen.getByRole('status');
    new MutationObserver(() => said.push(region.textContent!)).observe(region, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
    await wait(600);
    visible = false;
    await wait(900);
    visible = true;
    await wait(300);
    expect(said.filter((text) => text.startsWith('Sheet detected'))).toHaveLength(2);
    await press('Take picture');
    expect(spoken()).toBe('Page 1 added');
    await press('Take picture');
    expect(spoken()).toBe('Page 2 added');
  }, 10_000);
});

describe('stale speech', () => {
  const region = () => screen.getByRole('status');
  const record = () => {
    const said: string[] = [];
    new MutationObserver(() => said.push(region().textContent!)).observe(region(), {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return said;
  };

  it('does not keep saying the camera is starting after a refusal', async () => {
    const camera = fakeCamera();
    camera.getUserMedia.mockRejectedValue(Object.assign(new Error(), { name: 'NotAllowedError' }));
    mount();
    await press('Open camera');
    expect(spoken()).toBe('');
  });

  it('says the countdown once and withdraws it when cancelled', async () => {
    fakeCamera();
    mount({ autoStart: true, autoCapture: true, detector });
    await ready();
    const said = record();
    await screen.findByRole('button', { name: 'Cancel' }, { timeout: 3000 });
    await act(() => new Promise((resolve) => setTimeout(resolve, 700)));
    await press('Cancel');
    expect(said.filter((text) => text.startsWith('Hold still'))).toHaveLength(1);
    expect(spoken()).not.toContain('Hold still');
  }, 10_000);
});

describe('names', () => {
  it.each(['en', 'es'] as const)('every control has one in %s', async (locale) => {
    fakeCamera({ cameras: 2, torch: true });
    const { container, handle } = mount({ locale, detector, onSave: () => {}, onCancel: () => {} });
    const named = () => {
      const controls = Array.from(container.querySelectorAll('button'));
      expect(controls.length).toBeGreaterThan(0);
      for (const control of controls) {
        expect(control.getAttribute('aria-label') ?? control.textContent).toBeTruthy();
      }
    };
    await act(() => handle().startCamera());
    named();
    await act(async () => void (await handle().addFiles([image('a'), image('b')])));
    named();
    await press(locale === 'es' ? /^Revisar/ : /^Review/);
    named();
  });
});
