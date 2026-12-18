import React from 'react';
import { useNavigate } from 'react-router-dom';
import type { Tree } from '@/features/trees/types';
import type { GreenArea } from '@/features/green-areas/types';
import DueBadge from './DueBadge';
import { openTree } from '@/features/trees/utils/treeNavigation';
import { formatDateDisplay } from '@/shared/lib/dateFormatting';
import { formatDistance } from '@/shared/lib/geo';
import { translate as t } from '@/shared/i18n';

export type LastInspectionSummary = { performedAt: string; isSafeForTraffic: boolean };

type DueTreeListProps = {
  trees: Tree[];
  greenAreas?: GreenArea[];
  /** Grünfläche in der Zeile weglassen, z. B. wenn die Liste schon nach Fläche gefiltert ist. */
  hideArea?: boolean;
  /** Letzte Kontrolle je Baum-Id; ohne Eintrag: "Noch nie kontrolliert". */
  lastInspections?: Record<number, LastInspectionSummary | null | undefined>;
  /** Entfernung je Baum-Id in Metern ("Baum in meiner Nähe"). */
  distances?: Record<number, number>;
  /** Zeigt pro Zeile den Button "Kontrollieren". Standard: an. */
  showInspectAction?: boolean;
};

/** Die eine Baumzeile der App: Nummer, Fälligkeit, Art, letzte Kontrolle, Fläche und "Kontrollieren". */
const DueTreeList: React.FC<DueTreeListProps> = ({
  trees,
  greenAreas = [],
  hideArea = false,
  lastInspections,
  distances,
  showInspectAction = true,
}) => {
  const navigate = useNavigate();
  const areaNames = new Map(greenAreas.map((area) => [area.id, area.name]));

  return (
    <ul className="tree-row-list list-unstyled mb-0">
      {trees.map((tree) => {
        const areaName = hideArea ? undefined : areaNames.get(tree.greenAreaId);
        const last = lastInspections?.[tree.id];
        const meta: string[] = [];
        if (lastInspections) {
          meta.push(
            last
              ? t('Zuletzt {date} · {result}', {
                  date: formatDateDisplay(last.performedAt),
                  result: last.isSafeForTraffic ? t('Verkehrssicher') : t('Nicht verkehrssicher'),
                })
              : t('Noch nie kontrolliert'),
          );
        }
        if (areaName) {
          meta.push(areaName);
        }
        if (distances?.[tree.id] != null) {
          meta.push(t('{distance} entfernt', { distance: formatDistance(distances[tree.id]) }));
        }
        return (
          <li
            key={tree.id}
            className="tree-row"
            data-tour="tree-card"
            data-tour-id={tree.id}
            data-tour-number={tree.number ?? tree.id}
          >
            <button type="button" className="tree-row__main" onClick={() => openTree(navigate, tree)}>
              <span className="tree-row__top">
                <span className="tree-row__number">
                  {t('Nr.')} {tree.number ?? tree.id}
                </span>
                <DueBadge tree={tree} />
              </span>
              <span className="tree-row__species">{tree.species || t('Unbekannte Art')}</span>
              {meta.length > 0 && <span className="tree-row__meta">{meta.join(' · ')}</span>}
            </button>
            {showInspectAction && (
              <button
                type="button"
                className="btn btn-outline-success btn-sm tree-row__action"
                data-tour="tree-inspect"
                data-tour-id={tree.id}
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
