/** The icon set of the interface: 24 px strokes that follow the text colour. */
const PATHS = {
  camera: 'M4 8h3l2-3h6l2 3h3v11H4z M12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  cameraOff: 'M4 8h3l2-3h6l2 3h3v11H4z M3 3l18 18',
  images: 'M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4 M9 9h.01',
  switch: 'M4 9a8 8 0 0 1 14-3l2 2 M20 4v4h-4 M20 15a8 8 0 0 1-14 3l-2-2 M4 20v-4h4',
  torch: 'M13 2L5 14h6l-1 8 8-12h-6z',
  pages: 'M8 7h11v14H8z M5 17V3h11',
  crop: 'M6 2v16h16 M2 6h16v16',
  rotate: 'M20 12a8 8 0 1 1-3-6.2 M20 3v5h-5',
  retake: 'M4 8h3l2-3h6l2 3h3v11H4z M9 13a3 3 0 0 1 6 0 M15 13v-2 M15 13h-2',
  earlier: 'M15 5l-7 7 7 7',
  later: 'M9 5l7 7-7 7',
  trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 14h10l1-14',
  undo: 'M9 14L4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3',
  check: 'M4 12l5 5L20 6',
  close: 'M6 6l12 12 M18 6L6 18',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M20 20l-4-4',
  full: 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5',
  alert: 'M12 3l10 18H2z M12 10v4 M12 17h.01',
  document: 'M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6 M9 16h6',
  plus: 'M12 5v14 M5 12h14',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="rds-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
