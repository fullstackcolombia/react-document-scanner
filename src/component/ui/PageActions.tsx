/** What can be done with the active page. */
import type { ScanFilter, ScanPage } from '../../core/types';
import type { Labels } from '../labels';
import { Button } from './Button';

interface Props {
  page: ScanPage;
  index: number;
  count: number;
  labels: Labels;
  filters: ScanFilter[];
  onFilter: (filter: ScanFilter) => void;
  onRotate: () => void;
  /** Absent in `photo` mode, which has no corners. */
  onAdjust?: () => void;
  /** Absent when no way of adding pages is offered. */
  onRetake?: () => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}

export function PageActions({ page, index, count, labels, filters, ...actions }: Props) {
  const { onFilter, onRotate, onAdjust, onRetake, onMove, onRemove } = actions;
  return (
    <div className="rds-actions">
      {filters.length > 1 && (
        <div className="rds-filters" role="group" aria-label={labels.filterGroup}>
          {filters.map((filter) => (
            <Button
              key={filter}
              label={labels[filter]}
              aria-pressed={page.filter === filter}
              onClick={() => onFilter(filter)}
            />
          ))}
        </div>
      )}
      <div className="rds-toolbar">
        <Button compact="narrow" icon="rotate" label={labels.rotate} onClick={onRotate} />
        {onAdjust && (
          <Button compact="narrow" icon="crop" label={labels.adjust} onClick={onAdjust} />
        )}
        {onRetake && (
          <Button compact="narrow" icon="retake" label={labels.retake} onClick={onRetake} />
        )}
        {count > 1 && (
          <>
            <Button
              compact="always"
              icon="earlier"
              label={labels.moveEarlier}
              disabled={index === 0}
              onClick={() => onMove(index - 1)}
            />
            <Button
              compact="always"
              icon="later"
              label={labels.moveLater}
              disabled={index === count - 1}
              onClick={() => onMove(index + 1)}
            />
          </>
        )}
        <Button compact="narrow" icon="trash" label={labels.remove} onClick={onRemove} />
      </div>
    </div>
  );
}
