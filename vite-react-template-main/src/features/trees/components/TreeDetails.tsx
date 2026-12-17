import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { API_BASE_URL } from '@/shared/config/appConfig';
import { mapInspectionsFromApi, type Inspection } from '@/features/inspections';
import type { Tree } from '@/features/trees/types';
import InspectionForm, { type CreatedInspectionInfo } from '@/features/inspections/forms/InspectionForm';
import { calculateNextInspectionDate } from '@/features/inspections/utils/nextInspectionDate';
import DueBadge from './DueBadge';
import { getNextInspectionStatus } from '@/features/trees/utils/nextInspection';
import type { GreenArea } from '@/features/green-areas/types';
import TreeLocationMap from './TreeLocationMap';
import TreeImageUploader from './TreeImageUploader';
import TreeEditForm from '@/features/trees/forms/TreeEditForm';
import { formatCoordinateDisplay } from '@/shared/lib/coordinateFormatting';
import { formatDateDisplay } from '@/shared/lib/dateFormatting';
import AppModal from '@/shared/components/AppModal';
import { authFetch } from '@/shared/lib/auth';
import { translate as t } from '@/shared/i18n';

type TreeDetailsProps = {
  tree?: Tree | null;
  embedded?: boolean;
  onClose?: () => void;
  onBack?: () => void;
  initialView?: 'overview' | 'inspections' | 'images';
  autoOpenInspectionForm?: boolean;
};

const TreeDetails: React.FC<TreeDetailsProps> = ({
  tree,
  embedded = false,
  onClose,
  onBack,
  initialView = 'overview',
  autoOpenInspectionForm = false,
}) => {
  const [activeTree, setActiveTree] = useState<Tree | null>(tree ?? null);
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [inspectionsLoading, setInspectionsLoading] = useState(false);
  const [inspectionsError, setInspectionsError] = useState<string | null>(null);
  const [inspectionsRefreshIndex, setInspectionsRefreshIndex] = useState(0);
  const [showInspectionForm, setShowInspectionForm] = useState(false);
  const [showTreeEditForm, setShowTreeEditForm] = useState(false);
  const [greenAreaName, setGreenAreaName] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<'overview' | 'inspections' | 'images'>(initialView);
  const [entryIntentApplied, setEntryIntentApplied] = useState(false);

  useEffect(() => {
    setActiveTree(tree ?? null);
  }, [tree]);

  useEffect(() => {
    setActiveView(initialView);
    setEntryIntentApplied(false);
  }, [initialView, tree?.id]);

  useEffect(() => {
    if (!activeTree || entryIntentApplied) {
      return;
    }

    if (initialView === 'inspections') {
      setActiveView('inspections');
    }

    if (autoOpenInspectionForm) {
      setActiveView('inspections');
      setShowInspectionForm(true);
    }

    setEntryIntentApplied(true);
  }, [activeTree, autoOpenInspectionForm, entryIntentApplied, initialView]);

  useEffect(() => {
    if (!activeTree) {
      setInspections([]);
      setInspectionsError(null);
      setInspectionsLoading(false);
      setShowInspectionForm(false);
      return;
    }

    let isActive = true;

    const fetchInspections = async () => {
      setInspectionsLoading(true);
      setInspectionsError(null);

      try {
        const response = await authFetch(`${API_BASE_URL}/api/Inspections/ByTreeId/${activeTree.id}`);

        if (!response.ok) {
          throw new Error('Failed to load inspections.');
        }

        const data = await response.json();

        if (!isActive) {
          return;
        }

        setInspections(Array.isArray(data) ? mapInspectionsFromApi(data) : []);
      } catch (error) {
        if (!isActive) {
          return;
        }

        console.error('Error loading inspections:', error);
        setInspections([]);
        setInspectionsError(t('Kontrollen konnten nicht geladen werden.'));
      } finally {
        if (isActive) {
          setInspectionsLoading(false);
        }
      }
    };

    fetchInspections();

    return () => {
      isActive = false;
    };
  }, [activeTree, inspectionsRefreshIndex]);

  useEffect(() => {
    if (!activeTree?.greenAreaId) {
      setGreenAreaName(null);
      return undefined;
    }
    let isActive = true;
    const loadArea = async () => {
      try {
        const response = await authFetch(`${API_BASE_URL}/api/GreenAreas/GetAll`);
        if (!response.ok) {
          return;
        }
        const areas = (await response.json()) as GreenArea[];
        const match = Array.isArray(areas) ? areas.find((area) => area.id === activeTree.greenAreaId) : undefined;
        if (isActive) {
          setGreenAreaName(match?.name ?? null);
        }
      } catch {
        // Name der Grünfläche ist nur Zusatzinfo.
      }
    };
    void loadArea();
    return () => {
      isActive = false;
    };
  }, [activeTree?.greenAreaId]);

  useEffect(() => {
    if (!toast) {
      return undefined;
    }
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleInspectionCreated = (info?: CreatedInspectionInfo) => {
    setInspectionsRefreshIndex((current) => current + 1);
    setShowInspectionForm(false);
    setActiveView('inspections');
    if (info && info.newInspectionIntervall > 0) {
      // Backend setzt die nächste Kontrolle auf heute + Intervall; lokal spiegeln, damit die Fälligkeit sofort stimmt.
      setActiveTree((current) =>
        current
          ? { ...current, nextInspection: calculateNextInspectionDate(info.newInspectionIntervall).toISOString() }
          : current,
      );
    }
    setToast(t('Kontrolle gespeichert.'));
  };

  const sortedInspections = [...inspections].sort(
    (a, b) => new Date(b.performedAt).getTime() - new Date(a.performedAt).getTime(),
  );
  const latestInspection = sortedInspections[0];

  const openInspectionForm = () => setShowInspectionForm(true);

  const renderVitalityPill = (label: string, value: Inspection['vitality']) => (
    <span className="badge rounded-pill bg-light border text-dark">
      {label}: {value ? t(value) : '-'}
    </span>
  );

  const formatTrunkDiameters = (tree: Tree) => {
    const values = [tree.trunkDiameter1, tree.trunkDiameter2, tree.trunkDiameter3].filter(
      (value): value is number => typeof value === 'number' && value > 0,
    );
    return values.length > 0 ? values.join(' / ') : '-';
  };

  const nextStatus = activeTree ? getNextInspectionStatus(activeTree.nextInspection) : null;

  const treeFacts = activeTree
    ? [
        { label: t('Nächste Kontrolle'), value: nextStatus?.hasValue ? nextStatus.label : t('Noch keine geplant') },
        {
          label: t('Letzte Kontrolle'),
          value: inspectionsLoading
            ? '…'
            : latestInspection
              ? `${formatDateDisplay(latestInspection.performedAt)} · ${
                  latestInspection.isSafeForTraffic ? t('Verkehrssicher') : t('Nicht verkehrssicher')
                }`
              : t('Noch nie kontrolliert'),
        },
        { label: t('Baumhöhe (m)'), value: activeTree.treeSizeMeters ?? '-' },
        { label: t('Kronendurchmesser (m)'), value: activeTree.crownDiameterMeters ?? '-' },
        { label: t('Anzahl Stämme'), value: activeTree.numberOfTrunks ?? '-' },
        { label: t('Stammdurchmesser'), value: formatTrunkDiameters(activeTree) },
        {
          label: t('Sicherheitserwartung Verkehr'),
          value: activeTree.trafficSafetyExpectation ? t(activeTree.trafficSafetyExpectation) : '-',
        },
        {
          label: t('Koordinaten'),
          value:
            activeTree.latitude != null && activeTree.longitude != null
              ? `${formatCoordinateDisplay(activeTree.latitude)}, ${formatCoordinateDisplay(activeTree.longitude)}`
              : '-',
        },
      ]
    : [];

  const handleBack = embedded ? onClose : onBack;

  return (
    <section className="tree-detail">
      {toast && (
        <div className="app-toast app-toast--success" role="status" aria-live="polite">
          <div className="app-toast__content">
            <div className="app-toast__message">{toast}</div>
          </div>
          <button type="button" className="app-toast__close" onClick={() => setToast(null)} aria-label={t('Hinweis schließen')}>
            ×
          </button>
        </div>
      )}
      <div className="card shadow-sm border-0">
        <div className="card-body p-4">
          <nav aria-label={t('breadcrumb')} className="mb-3 d-none d-md-block">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/">{t('Start')}</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/trees">{t('Bäume')}</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {activeTree ? t('Baum {number}', { number: activeTree.number ?? activeTree.id }) : t('Baumdetails')}
              </li>
            </ol>
          </nav>
          {handleBack && (
            <button type="button" className="btn btn-link px-0 mb-2 d-md-none tree-detail__back" onClick={handleBack}>
              ‹ {embedded ? t('Details schließen') : t('Zurück')}
            </button>
          )}

          {!activeTree && (
            <>
              <h1 className="h4 mb-2">{t('Baumdetails')}</h1>
              <p className="text-muted mb-0">
                {t('Kein Baum ausgewählt. Bitte wählen Sie einen Baum aus der Liste.')}
              </p>
            </>
          )}

          {activeTree && (
            <>
              <header className="tree-detail__header mb-3">
                <div className="flex-grow-1">
                  <div className="text-uppercase text-muted small fw-semibold">
                    {t('Baum Nr. {number}', { number: activeTree.number ?? activeTree.id })}
                    {greenAreaName ? ` · ${greenAreaName}` : ''}
                  </div>
                  <h1 className="h3 mb-2">{activeTree.species || t('Unbekannte Art')}</h1>
                  <DueBadge tree={activeTree} />
                </div>
                {handleBack && embedded && (
                  <button type="button" className="btn btn-outline-secondary d-none d-md-inline-block" onClick={handleBack}>
                    {embedded ? t('Details schließen') : t('Zurück')}
                  </button>
                )}
              </header>

              <div className="tree-detail__actions mb-4" data-tour="tree-actions">
                <button type="button" className="btn btn-success btn-lg tree-detail__primary" onClick={openInspectionForm} data-tour="tree-start-inspection">
                  {t('Kontrolle starten')}
                </button>
                <button type="button" className="btn btn-outline-secondary btn-lg" onClick={() => setShowTreeEditForm(true)}>
                  {t('Bearbeiten')}
                </button>
              </div>

              <div className="view-toggle view-toggle--triple mb-3" role="tablist" aria-label={t('Baumansicht umschalten')}>
                {(
                  [
                    ['overview', t('Übersicht')],
                    ['inspections', inspections.length > 0 ? `${t('Kontrollen')} (${inspections.length})` : t('Kontrollen')],
                    ['images', t('Bilder')],
                  ] as const
                ).map(([view, label]) => (
                  <button
                    key={view}
                    type="button"
                    role="tab"
                    aria-selected={activeView === view}
                    data-tour={`tree-tab-${view}`}
                    className={`view-toggle__button${activeView === view ? ' view-toggle__button--active' : ''}`}
                    onClick={() => setActiveView(view)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {activeView === 'overview' && (
                <div className="row g-4 align-items-start">
                  <div className="col-lg-5 col-xl-4">
                    <div className="bg-light border rounded-3 p-3 h-100">
                      <div className="table-responsive">
                        <table className="table table-sm align-middle mb-0 tree-facts-table">
                          <tbody>
                            {treeFacts.map(({ label, value }) => (
                              <tr key={label}>
                                <th scope="row">{label}</th>
                                <td>{value}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                  <div className="col-lg-7 col-xl-8">
                    <TreeLocationMap
                      latitude={activeTree.latitude ?? undefined}
                      longitude={activeTree.longitude ?? undefined}
                      treeNumber={activeTree.number ?? activeTree.id}
                    />
                  </div>
                </div>
              )}

              {activeView === 'images' && <TreeImageUploader treeId={activeTree.id} />}

              {activeView === 'inspections' && (
                <>
                  {inspectionsLoading && <p className="text-muted mt-3 mb-0">{t('Kontrollen werden geladen...')}</p>}
                  {inspectionsError && (
                    <div className="alert alert-danger mt-3 mb-0" role="alert">
                      {inspectionsError}
                    </div>
                  )}
                  {!inspectionsLoading && !inspectionsError && (
                    <>
                      {sortedInspections.length > 0 ? (
                        <div className="row row-cols-1 row-cols-md-2 g-3 mt-1">
                          {sortedInspections.map((inspection) => {
                            const formattedDate = formatDateDisplay(inspection.performedAt, inspection.performedAt);

                            return (
                              <div className="col" key={inspection.id}>
                                <Link
                                  to={`/inspections/${inspection.id}`}
                                  state={{ inspection, tree: activeTree }}
                                  className="click-card w-100 text-start text-decoration-none text-dark"
                                  data-tour="inspection-card"
                                  data-tour-id={inspection.id}
                                >
                                  <div className="card h-100 shadow-sm border-0">
                                    <div className="card-body">
                                      <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                                        <div>
                                          <div className="fw-semibold">{formattedDate}</div>
                                          <div className="text-muted small">
                                            {t('Entwicklungsphase:')}{' '}{inspection.developmentalStage ? t(inspection.developmentalStage) : '-'}
                                          </div>
                                          <div className="text-muted small">
                                            {t('Intervall: {months} Monate', { months: inspection.newInspectionIntervall })}
                                          </div>
                                        </div>
                                        <span
                                          className={`badge ${inspection.isSafeForTraffic ? 'bg-success' : 'bg-danger'}`}
                                        >
                                          {inspection.isSafeForTraffic ? t('Verkehrssicher') : t('Nicht verkehrssicher')}
                                        </span>
                                      </div>
                                      <div className="d-flex flex-wrap gap-2 mt-2">
                                        {renderVitalityPill(t('Vitalität'), inspection.vitality)}
                                      </div>

                                      {inspection.description && (
                                        <p className="text-muted small mb-0 mt-3">{inspection.description}</p>
                                      )}
                                    </div>
                                  </div>
                                </Link>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-center text-muted py-4">
                          <p className="mb-3">{t('Für diesen Baum gibt es noch keine Kontrolle.')}</p>
                          <button type="button" className="btn btn-success" onClick={openInspectionForm}>
                            {t('Erste Kontrolle starten')}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}

              {showInspectionForm && (
                <AppModal
                  title={t('Kontrolle · Baum {number}', { number: activeTree.number ?? activeTree.id })}
                  onClose={() => setShowInspectionForm(false)}
                  size="wide"
                  dismissOnBackdrop={false}
                >
                  <InspectionForm treeId={activeTree.id} onInspectionCreated={handleInspectionCreated} />
                </AppModal>
              )}

              {showTreeEditForm && (
                <AppModal
                  title={t('Baum bearbeiten')}
                  onClose={() => setShowTreeEditForm(false)}
                  size="wide"
                  dismissOnBackdrop={false}
                >
                  <TreeEditForm
                    tree={activeTree}
                    defaultCenter={[activeTree.latitude ?? 0, activeTree.longitude ?? 0]}
                    onUpdated={(updated) => {
                      if (updated) {
                        setActiveTree(updated);
                      }
                      setShowTreeEditForm(false);
                    }}
                  />
                </AppModal>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
};

export default TreeDetails;
