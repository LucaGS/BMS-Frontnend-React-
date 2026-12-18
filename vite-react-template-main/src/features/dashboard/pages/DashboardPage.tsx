import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '@/shared/config/appConfig';
import { mapInspectionsFromApi, type Inspection } from '@/features/inspections';
import type { Tree } from '@/features/trees/types';
import { useTreesAndAreas } from '@/features/trees/hooks/useTreesAndAreas';
import { compareByUrgency, DUE_SOON_DAYS, getDueCategory } from '@/features/trees/utils/dueTrees';
import DueTreeList from '@/features/trees/components/DueTreeList';
import { inspectionPathFor, openTree } from '@/features/trees/utils/treeNavigation';
import { showToast } from '@/shared/lib/toast';
import AddTreeDialog from '@/features/trees/components/AddTreeDialog';
import { authFetch } from '@/shared/lib/auth';
import { formatDateDisplay } from '@/shared/lib/dateFormatting';
import { getLocale, translate as t } from '@/shared/i18n';

const MAX_DUE_ROWS = 5;
const MAX_RECENT_INSPECTIONS = 5;

/** Startseite für eingeloggte Nutzer: Was ist heute zu tun? */
const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { trees, greenAreas, isLoading, error, reload } = useTreesAndAreas();
  const [recentInspections, setRecentInspections] = useState<Inspection[]>([]);
  const [showAddTree, setShowAddTree] = useState(false);

  useEffect(() => {
    let isActive = true;
    const loadInspections = async () => {
      try {
        const response = await authFetch(`${API_BASE_URL}/api/Inspections/GetAll`);
        if (!response.ok) {
          return;
        }
        const data = await response.json();
        if (!isActive || !Array.isArray(data)) {
          return;
        }
        const sorted = mapInspectionsFromApi(data).sort(
          (a, b) => new Date(b.performedAt).getTime() - new Date(a.performedAt).getTime(),
        );
        setRecentInspections(sorted.slice(0, MAX_RECENT_INSPECTIONS));
      } catch {
        // Letzte Kontrollen sind nur Zusatzinfo auf der Startseite.
      }
    };
    void loadInspections();
    return () => {
      isActive = false;
    };
  }, []);

  const { overdueCount, soonCount, dueTrees } = useMemo(() => {
    let overdue = 0;
    let soon = 0;
    const due: Tree[] = [];
    trees.forEach((tree) => {
      const category = getDueCategory(tree);
      if (category === 'overdue' || category === 'never') {
        overdue += 1;
      } else if (category === 'soon') {
        soon += 1;
      }
      if (category !== 'later') {
        due.push(tree);
      }
    });
    return { overdueCount: overdue, soonCount: soon, dueTrees: due.sort(compareByUrgency) };
  }, [trees]);

  const treesById = useMemo(() => new Map(trees.map((tree) => [tree.id, tree])), [trees]);

  const today = new Intl.DateTimeFormat(getLocale(), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  const handleTreeCreated = (tree?: Tree) => {
    setShowAddTree(false);
    reload();
    showToast(
      tree ? t('Baum {number} angelegt.', { number: tree.number ?? tree.id }) : t('Baum angelegt.'),
      tree ? { action: { label: t('Kontrolle starten'), to: inspectionPathFor(tree.id) } } : {},
    );
  };

  const mostUrgent = dueTrees[0];

  const isEmpty = !isLoading && !error && trees.length === 0;

  return (
    <section className="dashboard">
      <header className="mb-3" data-tour="dashboard-header">
        <div className="text-muted small fw-semibold text-uppercase">{today}</div>
        <h1 className="h2 mb-0">{t('Heute')}</h1>
      </header>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      {isEmpty ? (
        <div className="card border-0 shadow-sm mb-4">
          <div className="card-body p-4">
            <h2 className="h5 mb-3">{t('So legen Sie los')}</h2>
            <ol className="dashboard-onboarding mb-0">
              <li>
                <Link to="/green-areas">{t('Grünfläche anlegen')}</Link>
                <span className="text-muted small d-block">{t('z. B. ein Park, ein Friedhof oder eine Straße Ihres Kunden.')}</span>
              </li>
              <li>
                <button type="button" className="btn btn-link p-0 align-baseline" onClick={() => setShowAddTree(true)}>
                  {t('Bäume erfassen')}
                </button>
                <span className="text-muted small d-block">{t('Standort per GPS übernehmen, Art und Maße eintragen.')}</span>
              </li>
              <li>
                <span>{t('Kontrolle durchführen')}</span>
                <span className="text-muted small d-block">{t('Im Baum auf „Kontrolle starten“ tippen.')}</span>
              </li>
            </ol>
          </div>
        </div>
      ) : (
        <>
          <div className="dashboard-stats mb-3" data-tour="dashboard-stats">
            <Link to="/trees?filter=now" className={`dashboard-stat${overdueCount > 0 ? ' dashboard-stat--alert' : ''}`}>
              <span className="dashboard-stat__value">{isLoading ? '–' : overdueCount}</span>
              <span className="dashboard-stat__label">{t('Jetzt fällig')}</span>
            </Link>
            <Link to="/trees?filter=soon" className={`dashboard-stat${soonCount > 0 ? ' dashboard-stat--warning' : ''}`}>
              <span className="dashboard-stat__value">{isLoading ? '–' : soonCount}</span>
              <span className="dashboard-stat__label">{t('In {days} Tagen fällig', { days: DUE_SOON_DAYS })}</span>
            </Link>
            <Link to="/trees" className="dashboard-stat">
              <span className="dashboard-stat__value">{isLoading ? '–' : trees.length}</span>
              <span className="dashboard-stat__label">{t('Bäume')}</span>
            </Link>
            <Link to="/green-areas" className="dashboard-stat">
              <span className="dashboard-stat__value">{isLoading ? '–' : greenAreas.length}</span>
              <span className="dashboard-stat__label">{t('Grünflächen')}</span>
            </Link>
          </div>

          <div className="dashboard-actions mb-4">
            {mostUrgent ? (
              <button
                type="button"
                className="btn btn-success btn-lg"
                onClick={() => openTree(navigate, mostUrgent, true)}
                title={t('Nr. {number} · {species}', { number: mostUrgent.number ?? mostUrgent.id, species: mostUrgent.species || t('Unbekannte Art') })}
              >
                {t('Nächsten fälligen Baum kontrollieren')}
              </button>
            ) : null}
            <Link to="/trees?sort=distance" className="btn btn-outline-secondary btn-lg">
              {t('Baum in meiner Nähe')}
            </Link>
            <button type="button" className="btn btn-outline-secondary btn-lg" onClick={() => setShowAddTree(true)}>
              {t('Baum anlegen')}
            </button>
          </div>

          <div className="card border-0 shadow-sm mb-4">
            <div className="card-body p-4">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h2 className="h5 mb-0">{t('Als Nächstes fällig')}</h2>
                {dueTrees.length > MAX_DUE_ROWS && (
                  <Link to="/trees" className="small">
                    {t('Alle {count} anzeigen', { count: dueTrees.length })}
                  </Link>
                )}
              </div>
              {isLoading ? (
                <p className="text-muted mb-0">{t('Bäume werden geladen...')}</p>
              ) : dueTrees.length === 0 ? (
                <div className="empty-success text-center py-3">
                  <div className="fs-2 mb-1" aria-hidden="true">✓</div>
                  <p className="fw-semibold mb-1">{t('Alles erledigt.')}</p>
                  <p className="text-muted small mb-0">
                    {t('In den nächsten {days} Tagen ist keine Kontrolle fällig.', { days: DUE_SOON_DAYS })}
                  </p>
                </div>
              ) : (
                <DueTreeList trees={dueTrees.slice(0, MAX_DUE_ROWS)} greenAreas={greenAreas} />
              )}
            </div>
          </div>

          {recentInspections.length > 0 && (
            <div className="card border-0 shadow-sm mb-4">
              <div className="card-body p-4">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h2 className="h5 mb-0">{t('Zuletzt kontrolliert')}</h2>
                  <Link to="/inspections" className="small">
                    {t('Alle Kontrollen')}
                  </Link>
                </div>
                <ul className="list-unstyled mb-0 recent-inspections">
                  {recentInspections.map((inspection) => {
                    const tree = treesById.get(inspection.treeId);
                    return (
                      <li key={inspection.id}>
                        <Link to={`/inspections/${inspection.id}`} state={{ inspection, tree }} className="recent-inspections__item">
                          <span>
                            <span className="fw-semibold">
                              {tree ? `${t('Nr.')} ${tree.number} · ${tree.species || t('Unbekannte Art')}` : t('Baum')}
                            </span>
                            <span className="text-muted small d-block">{formatDateDisplay(inspection.performedAt)}</span>
                          </span>
                          <span className={`badge ${inspection.isSafeForTraffic ? 'bg-success' : 'bg-danger'}`}>
                            {inspection.isSafeForTraffic ? t('Verkehrssicher') : t('Nicht verkehrssicher')}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}
        </>
      )}

      {showAddTree && !isLoading && (
        <AddTreeDialog greenAreas={greenAreas} onClose={() => setShowAddTree(false)} onCreated={handleTreeCreated} />
      )}
    </section>
  );
};

export default DashboardPage;
