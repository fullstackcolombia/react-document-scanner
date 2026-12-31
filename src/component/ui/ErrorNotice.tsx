/** Explains a failure and offers a way out: try the camera again or pick a file. */
import type { DocumentScannerError } from '../../core/errors';
import type { Labels } from '../labels';
import { Button } from './Button';
import { Icon } from './icons';

interface Props {
  error: DocumentScannerError;
  labels: Labels;
  /** Absent when trying again makes no sense. */
  onRetry?: () => void;
  onDismiss: () => void;
}

export function ErrorNotice({ error, labels, onRetry, onDismiss }: Props) {
  return (
    <div className="rds-error" data-code={error.code}>
      <Icon name="alert" />
      <span role="alert">{labels[error.code]}</span>
      {onRetry && <Button compact="narrow" icon="rotate" label={labels.retry} onClick={onRetry} />}
      <Button icon="close" compact="always" label={labels.dismiss} onClick={onDismiss} />
    </div>
  );
}
