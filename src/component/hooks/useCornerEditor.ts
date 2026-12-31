/**
 * State of the corner review (DS-09): a draft that only reaches the page on confirmation,
 * dragging with mouse or finger, moving with arrows and a calm spoken position.
 */
import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { isUsableQuad, moveCorner } from '../../core/corners';
import { fullQuad } from '../../core/geometry';
import type { Point, Quad, ScanPage } from '../../core/types';

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
/** Quiet time before the position is announced, longer than the key repeat interval. */
const ANNOUNCE_MS = 500;

export interface Spoken {
  index: number;
  point: Point;
}

interface Drag {
  index: number;
  pointer: number;
  before: Quad;
  /** From the pointer to the corner, so that the corner does not jump when grabbed. */
  offset: Point;
}

export function useCornerEditor(page: ScanPage, onEscape: () => void) {
  const { width, height } = page;
  const [quad, setQuad] = useState<Quad>(() =>
    page.corners && isUsableQuad(page.corners) ? page.corners : fullQuad(width, height),
  );
  const current = useRef(quad);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [spoken, setSpoken] = useState<Spoken | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const replace = useCallback((next: Quad) => {
    current.current = next;
    setQuad(next);
  }, []);

  const move = (index: number, to: Point) => {
    replace(moveCorner(current.current, index, to, width, height));
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => setSpoken({ index, point: current.current[index]! }),
      ANNOUNCE_MS,
    );
  };

  /** Position of the pointer in photo pixels. */
  const locate = (event: PointerEvent): Point => {
    const box = stage.current!.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) * width) / box.width,
      y: ((event.clientY - box.top) * height) / box.height,
    };
  };

  const finish = (revert: boolean) => {
    const active = drag.current;
    if (!active) return;
    drag.current = null;
    setDragging(null);
    if (revert) replace(active.before);
  };

  const handlers = (index: number) => ({
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.button > 0 || drag.current) return;
      event.preventDefault();
      event.currentTarget.focus();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      const corner = current.current[index]!;
      const at = locate(event);
      drag.current = {
        index,
        pointer: event.pointerId,
        before: current.current,
        offset: { x: corner.x - at.x, y: corner.y - at.y },
      };
      setDragging(index);
    },
    onPointerMove(event: PointerEvent) {
      const active = drag.current;
      if (active?.pointer !== event.pointerId) return;
      const at = locate(event);
      move(active.index, { x: at.x + active.offset.x, y: at.y + active.offset.y });
    },
    onPointerUp: () => finish(false),
    onPointerCancel: () => finish(true),
    onKeyDown(event: KeyboardEvent) {
      const arrow = ARROWS[event.key];
      if (!arrow) return;
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      const corner = current.current[index]!;
      move(index, { x: corner.x + arrow[0] * step, y: corner.y + arrow[1] * step });
    },
  });

  /** Escape undoes the drag in progress, or leaves the review. */
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (drag.current) finish(true);
    else onEscape();
  };

  return { quad, replace, stage, dragging, spoken, handlers, onKeyDown };
}
