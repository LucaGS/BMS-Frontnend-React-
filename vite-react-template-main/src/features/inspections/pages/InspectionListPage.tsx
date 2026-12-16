import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTreesAndAreas } from '@/features/trees/hooks/useTreesAndAreas';
import { compareByUrgency, DUE_SOON_DAYS, getDueCategory } from '@/features/trees/utils/dueTrees';
import DueTreeList from '@/features/trees/components/DueTreeList';
import { translate as t } from '@/shared/i18n';

type Filter = 'due' | 'overdue' | 'all';

const isFilter = (value: string | null): value is Filter => value === 'due' || value === 'overdue' || value === 'all';

/** Arbeitsliste: welche Bäume muss ich als Nächstes kontrollieren? */
const InspectionListPage: React.FC = () => {
  const { trees, greenAreas, isLoading, error } = useTreesAndAreas();
  const [searchParams, setSearchParams] = useSearchParams();
  const filterParam = searchParams.get('filter');
  const filter: Filter = isFilter(filterParam) ? filterParam : 'due';
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGreenAreaId, setSelectedGreenAreaId] = useState('all');

  const setFilter = (next: Filter) => {
    const params = new URLSearchParams(searchParams);
    params.set('filter', next);
    setSearchParams(params, { replace: true });
  };

  const scopedTrees = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return trees.filter((tree) => {
      const matchesArea = selectedGreenAreaId === 'all' || tree.greenAreaId === Number(selectedGreenAreaId);
      const matchesTerm =
        term.length === 0 ||
        String(tree.number).includes(term) ||
        (tree.species ?? '').toLowerCase().includes(term);
      return matchesArea && matchesTerm;
    });
  }, [searchTerm, selectedGreenAreaId, trees]);

  const counts = useMemo(() => {
    let overdue = 0;
    let due = 0;
    scopedTrees.forEach((tree) => {
      const category = getDueCategory(tree);
      if (category === 'overdue') {
        overdue += 1;
      }
      if (category !== 'later') {
        due += 1;
      }
    });
    return { overdue, due, all: scopedTrees.length };
  }, [scopedTrees]);

  const visibleTrees = useMemo(
    () =>
      scopedTrees
        .filter((tree) => {
          const category = getDueCategory(tree);
          if (filter === 'overdue') {
            return category === 'overdue';
          }
          if (filter === 'due') {
            return category !== 'later';
          }
          return true;
        })
        .sort(compareByUrgency),
    [filter, scopedTrees],
  );

  const chips: Array<{ value: Filter; label: string; count: number }> = [
    { value: 'due', label: t('Fällig'), count: counts.due },
    { value: 'overdue', label: t('Überfällig'), count: counts.overdue },
    { value: 'all', label: t('Alle Bäume'), count: counts.all },
  ];

  const renderContent = () => {
    if (isLoading) {
      return <p className="text-muted mb-0">{t('Bäume werden geladen...')}</p>;
    }
    if (error) {
      return (
        <div className="alert alert-danger mb-0" role="alert">
          {error}
        </div>
      );
    }
    if (trees.length === 0) {
      return (
        <div className="text-center text-muted py-4">
          <p className="mb-3">{t('Noch keine Bäume vorhanden. Legen Sie zuerst Bäume an.')}</p>
          <Link to="/trees?add=1" className="btn btn-success">
            {t('Baum anlegen')}
          </Link>
        </div>
      );
    }
    if (visibleTrees.length === 0) {
      return (
        <div className="empty-success text-center py-4">
          <div className="fs-2 mb-2" aria-hidden="true">✓</div>
          <p className="fw-semibold mb-1">
            {filter === 'overdue' ? t('Keine überfälligen Bäume.') : t('Alles erledigt.')}
          </p>
          <p className="text-muted small mb-0">
            {t('In den nächsten {days} Tagen ist keine Kontrolle fällig.', { days: DUE_SOON_DAYS })}
          </p>
        </div>
      );
    }
    return <DueTreeList trees={visibleTrees} greenAreas={greenAreas} showInspectAction />;
  };

  return (
    <section className="card shadow-sm border-0">
      <div className="card-body p-4">
        <div className="mb-3">
          <h1 className="h4 mb-1">{t('Kontrollen')}</h1>
          <p className="text-muted small mb-0">
            {t('Fällige Bäume, dringendste zuerst. Tippen Sie auf „Kontrollieren“, um direkt zu starten.')}
          </p>
        </div>

        <div className="filter-chips mb-2" data-tour="inspection-filters" role="group" aria-label={t('Nach Fälligkeit filtern')}>
          {chips.map((chip) => (
            <button
              key={chip.value}
              type="button"
              className={`filter-chip${filter === chip.value ? ' filter-chip--active' : ''}${
                chip.value === 'overdue' && chip.count > 0 ? ' filter-chip--alert' : ''
              }`}
              aria-pressed={filter === chip.value}
              onClick={() => setFilter(chip.value)}
            >
              {chip.label}
              <span className="filter-chip__count">{chip.count}</span>
            </button>
          ))}
        </div>

        <div className="row g-2 mb-3">
          <div className="col-12 col-md-6">
            <input
              type="search"
              className="form-control"
              placeholder={t('Suche nach Nummer oder Art')}
              aria-label={t('Suche nach Nummer oder Art')}
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </div>
          <div className="col-12 col-md-6">
            <select
              className="form-select"
              aria-label={t('Grünfläche')}
              value={selectedGreenAreaId}
              onChange={(event) => setSelectedGreenAreaId(event.target.value)}
            >
              <option value="all">{t('Alle Grünflächen')}</option>
              {greenAreas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {renderContent()}
      </div>
    </section>
  );
};

export default InspectionListPage;
