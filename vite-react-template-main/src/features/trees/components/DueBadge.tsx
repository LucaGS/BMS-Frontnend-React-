import React from 'react';
import type { Tree } from '@/features/trees/types';
import { getNextInspectionStatus } from '@/features/trees/utils/nextInspection';
import { getDueCategory } from '@/features/trees/utils/dueTrees';
import { translate as t } from '@/shared/i18n';

type DueBadgeProps = {
  tree: Pick<Tree, 'nextInspection'>;
  className?: string;
};

/** Fälligkeit als farbiger Punkt mit Text: rot überfällig, orange bald/erstmalig, grün später. */
const DueBadge: React.FC<DueBadgeProps> = ({ tree, className = '' }) => {
  const status = getNextInspectionStatus(tree.nextInspection);
  const category = getDueCategory(tree);
  const label =
    category === 'never'
      ? t('Erstkontrolle offen')
      : status.relativeLabel ?? status.shortLabel;

  return (
    <span className={`due-pill due-pill--${category} ${className}`.trim()} title={status.hasValue ? status.label : undefined}>
      <span className="due-pill__dot" aria-hidden="true" />
      {label}
    </span>
  );
};

export default DueBadge;
