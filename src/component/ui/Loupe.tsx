/** Magnified view around the dragged corner, which the finger would otherwise hide. */
import { type RefObject, useLayoutEffect, useRef } from 'react';
import type { Point } from '../../core/types';

const SIZE = 120;
const ZOOM = 3;

interface Props {
  point: Point;
  width: number;
  height: number;
  /** Holds the photo being magnified. */
  stage: RefObject<HTMLDivElement | null>;
}

export function Loupe({ point, width, height, stage }: Props) {
  const loupe = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = loupe.current;
    const box = stage.current?.getBoundingClientRect();
    if (!element || !box) return;
    element.style.backgroundImage = `url("${stage.current?.querySelector('img')?.src}")`;
    const w = box.width * ZOOM;
    const h = box.height * ZOOM;
    element.style.backgroundSize = `${w}px ${h}px`;
    element.style.backgroundPosition = `${SIZE / 2 - (point.x / width) * w}px ${
      SIZE / 2 - (point.y / height) * h
    }px`;
  }, [height, point, stage, width]);
  // It sits on the side away from the corner.
  const side = point.x > width / 2 ? 'rds-loupe rds-loupe-left' : 'rds-loupe rds-loupe-right';
  return <div ref={loupe} className={side} aria-hidden="true" />;
}
