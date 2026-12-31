/** Thumbnails: select by click or keyboard, reorder by dragging. */
import { type DragEvent, useEffect, useRef } from 'react';
import type { ScanPage } from '../../core/types';
import { THUMBNAIL_SIZE } from '../hooks/useImageCache';
import { format, type Labels } from '../labels';

interface Props {
  pages: ScanPage[];
  activeId: string | undefined;
  labels: Labels;
  imageOf: (id: string, size: number) => string | undefined;
  /** Pages to mark as lacking a detected sheet. */
  unreviewed: (page: ScanPage) => boolean;
  onSelect: (id: string) => void;
  /** Absent when the order cannot be changed. */
  onMove?: (id: string, to: number) => void;
  /** Changes when the active thumbnail has to receive the focus. */
  focusRequest: number;
}

const DRAG_TYPE = 'application/x-rds-page';

export function PageStrip({ pages, activeId, labels, ...props }: Props) {
  const { imageOf, unreviewed, onSelect, onMove, focusRequest } = props;
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focusRequest > 0) active.current?.focus();
  }, [focusRequest]);

  const drag = (id: string, index: number) =>
    onMove && {
      draggable: true,
      onDragStart: (event: DragEvent) => event.dataTransfer.setData(DRAG_TYPE, id),
      onDragOver: (event: DragEvent) => {
        if (event.dataTransfer.types.includes(DRAG_TYPE)) event.preventDefault();
      },
      onDrop: (event: DragEvent) => {
        const dragged = event.dataTransfer.getData(DRAG_TYPE);
        if (!dragged) return;
        event.preventDefault();
        event.stopPropagation();
        onMove(dragged, index);
      },
    };

  return (
    <ol className="rds-pages" aria-label={labels.pageList}>
      {pages.map((page, i) => {
        const url = imageOf(page.id, THUMBNAIL_SIZE);
        const marked = unreviewed(page);
        return (
          <li key={page.id} {...drag(page.id, i)}>
            <button
              ref={page.id === activeId ? active : undefined}
              type="button"
              className="rds-thumbnail"
              aria-current={page.id === activeId}
              data-rds-focus={page.id === activeId ? '' : undefined}
              aria-label={[format(labels.page, i + 1), marked ? labels.notDetected : '']
                .filter(Boolean)
                .join(', ')}
              onClick={() => onSelect(page.id)}
            >
              {url ? (
                <img src={url} alt="" draggable={false} />
              ) : (
                <span className="rds-spinner" aria-hidden="true" />
              )}
              {marked && <span className="rds-badge">{labels.notDetected}</span>}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
