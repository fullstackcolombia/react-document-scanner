/** Corner review (DS-09): the photo with four handles, a magnifier and the actions. */
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { fullQuad } from '../../core/geometry';
import type { Quad, ScanPage } from '../../core/types';
import { useCornerEditor } from '../hooks/useCornerEditor';
import { format, type Labels } from '../labels';
import { Button } from './Button';
import { Loupe } from './Loupe';

const CORNERS = ['topLeft', 'topRight', 'bottomRight', 'bottomLeft'] as const;

interface Props {
  page: ScanPage;
  labels: Labels;
  detect: (page: ScanPage) => Promise<Quad | null>;
  announce: (message: string) => void;
  /** The whole photo is confirmed as a full quad, not as `null`. */
  onConfirm: (corners: Quad) => void;
  onCancel: () => void;
}

export function CornerEditor({ page, labels, detect, announce, onConfirm, onCancel }: Props) {
  const { quad, replace, stage, dragging, spoken, handlers, onKeyDown } = useCornerEditor(
    page,
    onCancel,
  );
  const { width, height, source } = page;
  const photo = useRef<HTMLImageElement>(null);
  const [busy, setBusy] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Set on the element, without state: the URL lives exactly as long as this effect.
  useEffect(() => {
    const url = URL.createObjectURL(source);
    if (photo.current) photo.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [source]);

  useEffect(() => {
    if (!spoken) return;
    announce(
      format(labels.cornerPosition, {
        corner: labels[CORNERS[spoken.index]!],
        x: Math.round(spoken.point.x),
        y: Math.round(spoken.point.y),
      }),
    );
    // Only a new position is announced, not a change of language or of callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spoken]);

  async function detectAgain() {
    setBusy(true);
    const found = await detect(page);
    if (!alive.current) return;
    setBusy(false);
    setNotFound(!found);
    if (!found) announce(labels.noSheet);
    if (found) replace(found);
  }

  const percent = (value: number, size: number) => `${(value / size) * 100}%`;

  return (
    <div className="rds-editor" onKeyDown={onKeyDown}>
      <div
        className="rds-editor-fit"
        // The stylesheet fits a box of the photo's proportion, so percentages are photo coordinates.
        style={{ '--rds-photo-ratio': width / height } as CSSProperties}
      >
        <div ref={stage} className="rds-editor-stage">
          <img ref={photo} className="rds-editor-photo" alt="" draggable={false} />
          <svg className="rds-editor-outline" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            <polygon points={quad.map((p) => `${p.x},${p.y}`).join(' ')} />
          </svg>
          {quad.map((point, i) => (
            <button
              key={CORNERS[i]}
              data-rds-focus={i === 0 ? '' : undefined}
              type="button"
              className="rds-handle"
              style={{ left: percent(point.x, width), top: percent(point.y, height) }}
              aria-label={labels[CORNERS[i]!]}
              {...handlers(i)}
            />
          ))}
          {dragging !== null && (
            <Loupe point={quad[dragging]!} width={width} height={height} stage={stage} />
          )}
        </div>
      </div>
      {notFound && <p className="rds-note">{labels.noSheet}</p>}
      <div className="rds-toolbar">
        <Button
          compact="narrow"
          icon="search"
          label={labels.detectAgain}
          disabled={busy}
          onClick={() => void detectAgain()}
        />
        <Button
          compact="narrow"
          icon="full"
          label={labels.useFullPhoto}
          onClick={() => replace(fullQuad(width, height))}
        />
        <span className="rds-spacer" />
        <Button icon="close" label={labels.cancel} onClick={onCancel} />
        <Button
          variant="primary"
          icon="check"
          label={labels.confirm}
          disabled={busy}
          onClick={() => onConfirm(quad)}
        />
      </div>
    </div>
  );
}
