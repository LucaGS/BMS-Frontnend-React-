import React from 'react';

type IconProps = React.SVGProps<SVGSVGElement>;

const base = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false,
};

/** Markenzeichen: Jahresringe eines Baumstamms */
export const TreeRingsIcon: React.FC<IconProps> = (props) => (
  <svg {...base} {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="5.25" />
    <circle cx="12" cy="12" r="2" />
  </svg>
);

export const HomeIcon: React.FC<IconProps> = (props) => (
  <svg {...base} {...props}>
    <path d="M3.5 10.5 12 4l8.5 6.5" />
    <path d="M5.5 9v10.5h13V9" />
    <path d="M10 19.5v-5h4v5" />
  </svg>
);

export const TreeIcon: React.FC<IconProps> = (props) => (
  <svg {...base} {...props}>
    <path d="M12 3c3.6 0 6 2.6 6 5.6 0 3.3-2.7 5.9-6 5.9s-6-2.6-6-5.9C6 5.6 8.4 3 12 3Z" />
    <path d="M12 9.5v11" />
    <path d="m12 13 2.5-2" />
  </svg>
);

export const AreaIcon: React.FC<IconProps> = (props) => (
  <svg {...base} {...props}>
    <path d="m3.5 6.5 5-2 7 2 5-2v13l-5 2-7-2-5 2Z" />
    <path d="M8.5 4.5v13M15.5 6.5v13" />
  </svg>
);

export const ChecklistIcon: React.FC<IconProps> = (props) => (
  <svg {...base} {...props}>
    <rect x="4.5" y="3.5" width="15" height="17" rx="3" />
    <path d="m8 9 1.5 1.5L12 8" />
    <path d="M14 9.5h2.5" />
    <path d="m8 15 1.5 1.5L12 14" />
    <path d="M14 15.5h2.5" />
  </svg>
);

export const EllipsisIcon: React.FC<IconProps> = (props) => (
  <svg {...base} {...props}>
    <circle cx="6" cy="12" r="1" fill="currentColor" />
    <circle cx="12" cy="12" r="1" fill="currentColor" />
    <circle cx="18" cy="12" r="1" fill="currentColor" />
  </svg>
);

export const GearIcon: React.FC<IconProps> = (props) => (
  <svg {...base} {...props}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
  </svg>
);

/** Zeilen-Pfeil für Listen, die zu einer Detailseite führen */
export const ChevronRightIcon: React.FC<IconProps> = (props) => (
  <svg {...base} width={16} height={16} strokeWidth={2.2} {...props}>
    <path d="m9 5 7 7-7 7" />
  </svg>
);
