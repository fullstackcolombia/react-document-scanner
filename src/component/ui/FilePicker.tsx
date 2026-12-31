/** Button that opens the system file chooser; on phones it also offers the native camera. */
import { useRef } from 'react';
import { Button } from './Button';

interface Props {
  label: string;
  multiple: boolean;
  disabled: boolean;
  onFiles: (files: File[]) => void;
  compact?: 'narrow';
}

export function FilePicker({ label, multiple, disabled, onFiles, compact }: Props) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple={multiple}
        hidden
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          // Cleared so that choosing the same file again is noticed.
          event.target.value = '';
          if (files.length > 0) onFiles(files);
        }}
      />
      <Button
        icon="images"
        compact={compact}
        label={label}
        disabled={disabled}
        onClick={() => input.current?.click()}
      />
    </>
  );
}
