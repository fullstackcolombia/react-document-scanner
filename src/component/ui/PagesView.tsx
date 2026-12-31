/** The list step (DS-10): large preview, thumbnails, actions and undo. */
import { useState } from 'react';
import type { ScanPage } from '../../core/types';
import { PREVIEW_SIZE, THUMBNAIL_SIZE, useImageCache } from '../hooks/useImageCache';
import type { Scanner } from '../hooks/useScanner';
import { format, type Labels } from '../labels';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { PageActions } from './PageActions';
import { PageStrip } from './PageStrip';

interface Props {
  scanner: Scanner;
  labels: Labels;
  imageOf: ReturnType<typeof useImageCache>;
}

export function PagesView({ scanner, labels, imageOf }: Props) {
  const { store, flow, actions, sources, photo, readOnly } = scanner;
  const { pages } = store;
  const index = Math.max(
    0,
    pages.findIndex((page) => page.id === scanner.activeId),
  );
  const active = pages[index];
  const [focusRequest, setFocusRequest] = useState(0);
  const unreviewed = (page: ScanPage) => !photo && !page.corners;
  const refocus = () => setFocusRequest((n) => n + 1);

  /** Buttons and drag and drop move and announce the same way. */
  const move = (id: string, to: number) => {
    actions.move(id, to);
    scanner.announce(format(labels.moved, to + 1));
  };

  const preview =
    active && (imageOf(active.id, PREVIEW_SIZE) ?? imageOf(active.id, THUMBNAIL_SIZE));

  return (
    <div className="rds-review">
      <div className="rds-preview-frame">
        {!active && <EmptyState text={labels.noPages} />}
        {active &&
          (preview ? (
            <img className="rds-preview" src={preview} alt={format(labels.page, index + 1)} />
          ) : (
            <EmptyState text={labels.processing} busy />
          ))}
        {actions.canUndo && !readOnly && (
          <div className="rds-toolbar rds-undo">
            <span>{labels.removed}</span>
            <Button
              icon="undo"
              label={labels.undo}
              data-rds-focus={pages.length === 0 ? '' : undefined}
              onClick={() => {
                actions.undo();
                scanner.announce(labels.restored);
              }}
            />
          </div>
        )}
      </div>
      <div className="rds-side">
        {active && (
          <PageStrip
            pages={pages}
            activeId={active.id}
            labels={labels}
            imageOf={imageOf}
            unreviewed={unreviewed}
            onSelect={flow.setActive}
            onMove={readOnly ? undefined : move}
            focusRequest={focusRequest}
          />
        )}
        {active && !readOnly && (
          <PageActions
            page={active}
            index={index}
            count={pages.length}
            labels={labels}
            filters={scanner.filters}
            onFilter={(filter) => actions.setFilter(active.id, filter)}
            onRotate={() => actions.rotate(active.id)}
            onAdjust={photo ? undefined : () => flow.openEditor(active.id, 'pages')}
            onRetake={sources.length > 0 ? () => scanner.retake(active.id) : undefined}
            onMove={(to) => move(active.id, to)}
            onRemove={() => {
              flow.goTo('pages');
              actions.remove(active.id);
              scanner.announce(labels.removed);
              refocus();
            }}
          />
        )}
      </div>
    </div>
  );
}
