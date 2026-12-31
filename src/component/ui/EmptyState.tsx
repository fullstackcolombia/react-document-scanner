/** Placeholder of an area with nothing to show yet: waiting, empty or switched off. */
import type { ReactNode } from 'react';
import { Icon, type IconName } from './icons';

interface Props {
  text: string;
  icon?: IconName;
  /** Shows a spinner instead of the icon. */
  busy?: boolean;
  children?: ReactNode;
}

export function EmptyState({ text, icon = 'document', busy = false, children }: Props) {
  return (
    <div className="rds-empty">
      {busy ? <span className="rds-spinner" aria-hidden="true" /> : <Icon name={icon} />}
      <p>{text}</p>
      {children}
    </div>
  );
}
