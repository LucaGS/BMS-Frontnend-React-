import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppModal from '@/shared/components/AppModal';
import type { GreenArea } from '@/features/green-areas/types';
import GreenAreaForm from '../forms/GreenAreaForm';
import { translate as t } from '@/shared/i18n';
import { ChevronRightIcon } from '@/shared/ui/icons';
import { useTreesAndAreas } from '@/features/trees/hooks/useTreesAndAreas';
import { getDueCategory } from '@/features/trees/utils/dueTrees';
import { showToast } from '@/shared/lib/toast';

const areaPath = (greenArea: GreenArea) => `/green-areas/${greenArea.id}/${encodeURIComponent(greenArea.name)}`;

const GreenAreaList: React.FC = () => {
  const navigate = useNavigate();
  const { trees, greenAreas: loadedAreas, isLoading } = useTreesAndAreas();
  const [greenAreas, setGreenAreas] = useState<GreenArea[]>([]);
  const [showGreenAreaForm, setShowGreenAreaForm] = useState(false);

  useEffect(() => {
    setGreenAreas(loadedAreas);
  }, [loadedAreas]);

  const stats = useMemo(() => {
    const result = new Map<number, { total: number; due: number }>();
    trees.forEach((tree) => {
      const entry = result.get(tree.greenAreaId) ?? { total: 0, due: 0 };
      entry.total += 1;
      const category = getDueCategory(tree);
      if (category === 'overdue' || category === 'never') {
        entry.due += 1;
      }
      result.set(tree.greenAreaId, entry);
    });
    return result;
  }, [trees]);

  const sortedAreas = useMemo(
    () => [...greenAreas].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })),
    [greenAreas],
  );

  const openGreenArea = (greenArea: GreenArea) => navigate(areaPath(greenArea));

  const describe = (greenArea: GreenArea) => {
    const entry = stats.get(greenArea.id) ?? { total: 0, due: 0 };
    const count = entry.total === 1 ? t('1 Baum') : t('{count} Bäume', { count: entry.total });
    return entry.due > 0 ? `${count} · ${t('{count} jetzt fällig', { count: entry.due })}` : count;
  };

  return (
    <section className="app-page">
      <div className="app-page__header">
        <div>
          <h1 className="h3 mb-1">{t('Grünflächen')}</h1>
          <p className="text-muted small mb-0">
            {greenAreas.length === 1 ? t('1 Fläche') : t('{count} Flächen', { count: greenAreas.length })}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-success d-none d-md-inline-block"
          data-tour="green-area-add"
          onClick={() => setShowGreenAreaForm(true)}
        >
          {t('Grünfläche anlegen')}
        </button>
      </div>

      {showGreenAreaForm && (
        <AppModal title={t('Grünfläche anlegen')} onClose={() => setShowGreenAreaForm(false)} dismissOnBackdrop={false}>
          <GreenAreaForm
            greenAreas={greenAreas}
            onChange={setGreenAreas}
            onCancel={() => setShowGreenAreaForm(false)}
            onSubmitted={(created) => {
              setShowGreenAreaForm(false);
              showToast(t('Grünfläche „{name}“ angelegt.', { name: created.name }), {
                action: { label: t('Öffnen'), to: areaPath(created) },
              });
            }}
          />
        </AppModal>
      )}

      {isLoading && <div className="text-center text-muted py-4">{t('Grünflächen werden geladen...')}</div>}

      {!isLoading && greenAreas.length === 0 && (
        <div className="text-center text-muted py-4">
          <p className="mb-3">{t('Noch keine Grünflächen vorhanden.')}</p>
          <button type="button" className="btn btn-success" onClick={() => setShowGreenAreaForm(true)}>
            {t('Erste Grünfläche anlegen')}
          </button>
        </div>
      )}

      {!isLoading && greenAreas.length > 0 && (
        <ul className="tree-row-list list-unstyled mb-0 green-area-results">
          {sortedAreas.map((greenArea) => (
            <li className="tree-row" key={greenArea.id}>
              <button
                type="button"
                className="tree-row__main"
                data-tour="green-area-card"
                data-tour-id={greenArea.id}
                data-tour-name={greenArea.name}
                onClick={() => openGreenArea(greenArea)}
              >
                <span className="tree-row__species">{greenArea.name}</span>
                <span className="tree-row__meta">{describe(greenArea)}</span>
              </button>
              <ChevronRightIcon className="tree-row__chevron" />
            </li>
          ))}
        </ul>
      )}

      <div className="d-md-none app-sticky-primary-bar">
        <button
          type="button"
          className="btn btn-success w-100"
          data-tour="green-area-add"
          onClick={() => setShowGreenAreaForm(true)}
        >
          {t('Grünfläche anlegen')}
        </button>
      </div>
    </section>
  );
};

export default GreenAreaList;
