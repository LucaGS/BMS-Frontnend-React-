import React from 'react';
import { AreaIcon, ChecklistIcon, HomeIcon, TreeIcon } from '@/shared/ui/icons';
import type { ChapterId } from '../tutorialSteps';

const iconProps = { width: 16, height: 16 };

const CameraIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...iconProps}>
    <path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4Z" />
    <circle cx="12" cy="13.2" r="3.4" />
  </svg>
);

const DocumentIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...iconProps}>
    <path d="M6 3.5h8l4 4v13H6Z" />
    <path d="M14 3.5v4h4" />
    <path d="M9 12.5h6M9 16h6" />
  </svg>
);

/** Kleines Symbol je Kapitel der Tour. */
const ChapterIcon: React.FC<{ chapter: ChapterId; className?: string }> = ({ chapter, className }) => {
  const content = (() => {
    switch (chapter) {
      case 'intro':
        return <HomeIcon {...iconProps} />;
      case 'area':
        return <AreaIcon {...iconProps} />;
      case 'tree':
        return <TreeIcon {...iconProps} />;
      case 'inspection':
        return <ChecklistIcon {...iconProps} />;
      case 'photo':
        return <CameraIcon />;
      default:
        return <DocumentIcon />;
    }
  })();
  return <span className={`tutorial-chapter-icon tutorial-chapter-icon--${chapter} ${className ?? ''}`}>{content}</span>;
};

export default ChapterIcon;
