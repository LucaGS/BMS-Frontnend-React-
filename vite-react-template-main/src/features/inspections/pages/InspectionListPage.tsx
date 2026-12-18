import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTreesAndAreas } from '@/features/trees/hooks/useTreesAndAreas';
import { useInspections } from '@/features/inspections/hooks/useInspections';
import { formatDateDisplay } from '@/shared/lib/dateFormatting';
import { translate as t } from '@/shared/i18n';
import { ChevronRightIcon } from '@/shared/ui/icons';

type Period = 'all' | '30' | 'year';

const isPeriod = (value: string | null): value is Period => value === 'all' || value === '30' || value === 'year';

/** Kontrollen = Protokoll: alle durchgeführten Kontrollen, neueste zuerst. */
const InspectionListPage: React.FC = () => {
  const { trees, greenAreas, isLoading: treesLoading } = useTreesAndAreas();
  const { inspections, isLoading, error } = useInspections();
  const [searchParams, setSearchParams] = useSearchParams();
  const periodParam = searchParams.get('period');
  const period: Period = isPeriod(periodParam) ? periodParam : 'all';
  const onlyUnsafe = searchParams.get('result') === 'unsafe';
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGreenAreaId, setSelectedGreenAreaId] = useState('all');

  const updateParam = (key: string, value: string | null) => {
    const params = new URLSearchParams(searchParams);
    if (value === null) {
      params.delete(key);
    } else {
      params.set(key, value);
    }
    setSearchParams(params, { replace: true });
  };

  const treesById = useMemo(() => new Map(trees.map((tree) => [tree.id, tree])), [trees]);
  const areaNames = useMemo(() => new Map(greenAreas.map((area) => [area.id, area.name])), [greenAreas]);

  const visible = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const now = new Date();
    const cutoff =
      period === '30' ? new Date(now.getTime() - 30 * 86_400_000) : period === 'year' ? new Date(now.getFullYear(), 0, 1) : null;
    return inspections.filter((inspection) => {
      const tree = treesById.get(inspection.treeId);
      if (cutoff && new Date(inspection.performedAt) < cutoff) {
        return false;
      }
      if (onlyUnsafe && inspection.isSafeForTraffic) {
        return false;
      }
      if (selectedGreenAreaId !== 'all' && tree?.greenAreaId !== Number(selectedGreenAreaId)) {
        return false;
      }
      if (term) {
        const haystack = `${tree?.number ?? ''} ${tree?.species ?? ''}`.toLowerCase();
        if (!haystack.includes(term)) {
          return false;
        }
      }
      return true;
    });
  }, [inspections, onlyUnsafe, period, searchTerm, selectedGreenAreaId, treesById]);

  const periodChips: Array<{ value: Period; label: string }> = [
    { value: 'all', label: t('Alle') },
    { value: '30', label: t('Letzte 30 Tage') },
    { value: 'year', label: t('Dieses Jahr') },
  ];

  const renderContent = () => {
    if (isLoading || treesLoading) {
      return <p className="text-muted mb-0">{t('Kontrollen werden geladen...')}</p>;
    }
    if (error) {
      return (
        <div className="alert alert-danger mb-0" role="alert">
          {t('Kontrollen konnten nicht geladen werden.')}
        </div>
      );
    }
    if (inspections.length === 0) {
      return (
        <div className="text-center text-muted py-4">
          <p className="mb-3">{t('Noch keine Kontrollen durchgeführt.')}</p>
          <Link to="/trees?filter=now" className="btn btn-success">
            {t('Fällige Bäume anzeigen')}
          </Link>
        </div>
      );
    }
    if (visible.length === 0) {
      return <p className="text-muted mb-0">{t('Keine Kontrollen für diese Auswahl.')}</p>;
    }
    return (
      <ul className="tree-row-list list-unstyled mb-0" data-tour="inspection-history">
        {visible.map((inspection) => {
          const tree = treesById.get(inspection.treeId);
          const areaName = tree ? areaNames.get(tree.greenAreaId) : undefined;
          const measureNames = inspection.measures.map((measure) => measure.name).filter(Boolean);
          return (
            <li key={inspection.id} className="tree-row">
              <Link to={`/inspections/${inspection.id}`} state={{ tree }} className="tree-row__main text-decoration-none">
                <span className="tree-row__top">
                  <span className="tree-row__number">{formatDateDisplay(inspection.performedAt)}</span>
                  <span className={`due-pill ${inspection.isSafeForTraffic ? 'due-pill--later' : 'due-pill--overdue'}`}>
                    <span className="due-pill__dot" aria-hidden="true" />
                    {inspection.isSafeForTraffic ? t('Verkehrssicher') : t('Nicht verkehrssicher')}
                  </span>
                </span>
                <span className="tree-row__species">
                  {tree ? `${t('Nr.')} ${tree.number ?? tree.id} · ${tree.species || t('Unbekannte Art')}` : t('Gelöschter Baum')}
                </span>
                <span className="tree-row__meta">
                  {[
                    areaName,
                    measureNames.length > 0
                      ? `${measureNames.join(', ')}${inspection.measureDeadline ? ` (${t(inspection.measureDeadline)})` : ''}`
                      : t('Keine Maßnahmen'),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </Link>
              <ChevronRightIcon className="tree-row__chevron" />
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <section className="app-page">
      <header className="app-page__header">
        <div>
          <h1 className="h3 mb-1">{t('Kontrollen')}</h1>
          <p className="text-muted small mb-0">
            {visible.length === 1 ? t('1 Kontrolle') : t('{count} Kontrollen', { count: visible.length })}
          </p>
        </div>
      </header>

      <div className="row g-2 mb-2">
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

      <div className="filter-chips mb-3" data-tour="inspection-filters" role="group" aria-label={t('Kontrollen filtern')}>
        {periodChips.map((chip) => (
          <button
            key={chip.value}
            type="button"
            className={`filter-chip${period === chip.value ? ' filter-chip--active' : ''}`}
            aria-pressed={period === chip.value}
            onClick={() => updateParam('period', chip.value === 'all' ? null : chip.value)}
          >
            {chip.label}
          </button>
        ))}
        <button
          type="button"
          className={`filter-chip${onlyUnsafe ? ' filter-chip--active filter-chip--alert' : ''}`}
          aria-pressed={onlyUnsafe}
          onClick={() => updateParam('result', onlyUnsafe ? null : 'unsafe')}
        >
          {t('Nicht verkehrssicher')}
        </button>
      </div>

      {renderContent()}
    </section>
  );
};

export default InspectionListPage;
