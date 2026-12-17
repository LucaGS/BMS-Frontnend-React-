import React from 'react';
import { useNavigate } from 'react-router-dom';
import type { Tree } from '@/features/trees/types';
import type { GreenArea } from '@/features/green-areas/types';
import DueBadge from './DueBadge';
import { openTree } from '@/features/trees/utils/treeNavigation';
import { translate as t } from '@/shared/i18n';

type DueTreeListProps = {
  trees: Tree[];
  greenAreas?: GreenArea[];
  /** Zeigt pro Zeile einen Button, der direkt die Kontrolle startet. */
  showInspectAction?: boolean;
};


/** Einheitliche Baumzeile: Nummer, Art, Grünfläche, Fälligkeit und optional "Kontrollieren". */
const DueTreeList: React.FC<DueTreeListProps> = ({ trees, greenAreas = [], showInspectAction = false }) => {
  const navigate = useNavigate();
  const areaNames = new Map(greenAreas.map((area) => [area.id, area.name]));

  return (
    <ul className="tree-row-list list-unstyled mb-0">
      {trees.map((tree) => {
        const areaName = areaNames.get(tree.greenAreaId);
        return (
          <li key={tree.id} className="tree-row">
            <button type="button" className="tree-row__main" onClick={() => openTree(navigate, tree)}>
              <span className="tree-row__top">
                <span className="tree-row__number">
                  {t('Nr.')} {tree.number ?? tree.id}
                </span>
                <DueBadge tree={tree} />
              </span>
              <span className="tree-row__species">{tree.species || t('Unbekannte Art')}</span>
              {areaName && <span className="tree-row__meta">{areaName}</span>}
            </button>
            {showInspectAction && (
              <button
                type="button"
                className="btn btn-outline-success btn-sm tree-row__action"
                onClick={() => openTree(navigate, tree, true)}
                aria-label={t('Baum {number} jetzt kontrollieren', { number: tree.number ?? tree.id })}
              >
                {t('Kontrollieren')}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
};

export default DueTreeList;
