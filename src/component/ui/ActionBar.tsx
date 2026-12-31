/** Bottom row: choosing files, moving between steps, saving and closing. */
import { useState } from 'react';
import { DocumentScannerError } from '../../core/errors';
import type { Scanner } from '../hooks/useScanner';
import { format, type Labels } from '../labels';
import type { DocumentScannerProps } from '../types';
import { Button } from './Button';
import { FilePicker } from './FilePicker';

interface Props {
  scanner: Scanner;
  labels: Labels;
  /** Files may be added at this point. */
  files: boolean;
  multiple: boolean;
  onSave: DocumentScannerProps['onSave'];
  onCancel: DocumentScannerProps['onCancel'];
}

export function ActionBar({ scanner, labels, files, multiple, onSave, onCancel }: Props) {
  const [saving, setSaving] = useState(false);
  const { flow, store, full, sources, importer, cameraState } = scanner;
  const { step, retakeId } = flow;
  const count = store.pages.length;
  // While the camera is on, the viewfinder already offers the list.
  const viewfinder = step === 'capture' && cameraState.status !== 'idle';

  async function save() {
    setSaving(true);
    try {
      await onSave?.(store.getPages());
    } catch (error) {
      scanner.report(new DocumentScannerError('export-failed', 'Saving failed.', error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rds-toolbar rds-bar">
      {files && (
        <FilePicker
          // Next to other buttons only the icon fits in a small container.
          compact={step === 'pages' || count > 0 ? 'narrow' : undefined}
          label={labels.chooseFiles}
          multiple={multiple}
          disabled={importer.busy}
          onFiles={(list) => void scanner.importFiles(list)}
        />
      )}
      {step === 'capture' && retakeId && (
        <Button icon="close" label={labels.cancel} onClick={() => flow.goTo('pages')} />
      )}
      {step === 'capture' && !viewfinder && !retakeId && count > 0 && (
        <Button
          icon="pages"
          label={format(labels.showPages, count)}
          onClick={() => flow.goTo('pages')}
        />
      )}
      {step === 'pages' && !full && sources.includes('camera') && (
        <Button icon="plus" label={labels.addPages} onClick={() => flow.goTo('capture')} />
      )}
      <span className="rds-spacer" />
      {onCancel && (
        <Button
          compact="narrow"
          icon="close"
          label={labels.close}
          onClick={() => {
            scanner.camera.stop();
            onCancel();
          }}
        />
      )}
      {onSave && sources.length > 0 && (
        <Button
          variant="primary"
          icon="check"
          label={saving ? labels.saving : labels.save}
          disabled={count === 0 || saving || importer.busy}
          onClick={() => void save()}
        />
      )}
    </div>
  );
}
