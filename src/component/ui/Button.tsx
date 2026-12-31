/**
 * Every button of the interface. A disabled button stays focusable (`aria-disabled`), so the
 * focus is not dropped on the page while something is being processed.
 */
import type { ButtonHTMLAttributes } from 'react';
import { Icon, type IconName } from './icons';

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string;
  icon?: IconName;
  variant?: 'primary' | 'hud';
  /** `always` hides the text; `narrow` hides it in small containers. It stays the name. */
  compact?: 'always' | 'narrow';
}

export function Button({
  label,
  icon,
  variant,
  compact,
  disabled,
  onClick,
  className,
  ...props
}: Props) {
  const classes = [
    'rds-button',
    variant && `rds-button-${variant}`,
    compact && `rds-compact-${compact}`,
    className,
  ];
  return (
    <button
      type="button"
      className={classes.filter(Boolean).join(' ')}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
      title={compact ? label : undefined}
      {...props}
    >
      {icon && <Icon name={icon} />}
      <span className="rds-button-label">{label}</span>
    </button>
  );
}
