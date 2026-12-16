import React from 'react';

/**
 * Illustration für Begrüßung und Abschluss: Ein Baum wächst aus dem Boden –
 * Stamm zeichnet sich, Äste treiben aus, die Krone füllt sich Ballen für Ballen und wiegt sich dann leicht.
 */
const CROWN = [
  { cx: 100, cy: 70, r: 34 },
  { cx: 70, cy: 84, r: 28 },
  { cx: 130, cy: 84, r: 28 },
  { cx: 84, cy: 52, r: 26 },
  { cx: 118, cy: 50, r: 26 },
  { cx: 100, cy: 36, r: 24 },
  { cx: 56, cy: 104, r: 20 },
  { cx: 144, cy: 104, r: 20 },
  { cx: 100, cy: 98, r: 26 },
];

const GrowingTree: React.FC<{ className?: string; celebrate?: boolean }> = ({ className, celebrate = false }) => (
  <svg
    className={`growing-tree${celebrate ? ' growing-tree--celebrate' : ''} ${className ?? ''}`}
    viewBox="0 0 200 180"
    role="img"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <radialGradient id="growing-tree-leaf" cx="35%" cy="30%" r="75%">
        <stop offset="0%" stopColor="var(--tutorial-leaf-light)" />
        <stop offset="100%" stopColor="var(--tutorial-leaf)" />
      </radialGradient>
    </defs>
    <ellipse className="growing-tree__ground" cx="100" cy="166" rx="70" ry="7" />
    <g className="growing-tree__wood">
      <path className="growing-tree__trunk" d="M100 166 C 98 140, 101 120, 100 96" />
      <path className="growing-tree__branch growing-tree__branch--1" d="M100 122 C 90 112, 80 106, 68 96" />
      <path className="growing-tree__branch growing-tree__branch--2" d="M100 114 C 110 104, 122 98, 134 90" />
      <path className="growing-tree__branch growing-tree__branch--3" d="M100 100 C 99 86, 100 74, 101 62" />
    </g>
    <g className="growing-tree__crown">
      {CROWN.map((blob, index) => (
        <circle
          key={index}
          className="growing-tree__blob"
          cx={blob.cx}
          cy={blob.cy}
          r={blob.r}
          fill="url(#growing-tree-leaf)"
          style={{ ['--i' as string]: index, transformOrigin: `${blob.cx}px ${blob.cy}px` } as React.CSSProperties}
        />
      ))}
    </g>
    <g className="growing-tree__rings">
      <circle cx="100" cy="166" r="3" />
    </g>
  </svg>
);

export default GrowingTree;
