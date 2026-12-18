import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '@/shared/config/appConfig';
import { mapInspectionsFromApi, type Inspection } from '@/features/inspections';
import type { Tree } from '@/features/trees/types';
import DueBadge from './DueBadge';
import { getNextInspectionStatus } from '@/features/trees/utils/nextInspection';
import { inspectionPathFor } from '@/features/trees/utils/treeNavigation';
import type { GreenArea } from '@/features/green-areas/types';
import TreeLocationMap from './TreeLocationMap';
import TreeImageUploader from './TreeImageUploader';
import TreeEditForm from '@/features/trees/forms/TreeEditForm';
import { formatCoordinateDisplay } from '@/shared/lib/coordinateFormatting';
import { formatDateDisplay } from '@/shared/lib/dateFormatting';
import { hasLocation } from '@/shared/lib/geo';
import { showToast } from '@/shared/lib/toast';
import AppModal from '@/shared/components/AppModal';
import PageBackLink from '@/shared/components/PageBackLink';
import { ActionRow, ActionSheet } from '@/shared/components/ActionSheet';
import { EllipsisIcon } from '@/shared/ui/icons';
import { authFetch } from '@/shared/lib/auth';
import { translate as t } from '@/shared/i18n';

type TreeView = 'overview' | 'inspections' | 'images';

type TreeDetailsProps = {
  tree?: Tree | null;
  embedded?: boolean;
  onClose?: () => void;
  onBack?: () => void;
  initialView?: TreeView;
};

/** Leere oder 0-Werte sind "nicht erfasst", nicht "0 Meter". */
const measured = (value: number | null | undefined, unit = '') =>
  typeof value === 'number' && value > 0 ? `${value.toLocaleString()}${unit}` : '–';

const TreeDetails: React.FC<TreeDetailsProps> = ({ tree, embedded = false, onClose, initialView = 'overview' }) => {
  const navigate = useNavigate();
  const [activeTree, setActiveTree] = useState<Tree | null>(tree ?? null);
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [inspectionsLoading, setInspectionsLoading] = useState(false);
  const [inspectionsError, setInspectionsError] = useState<string | null>(null);
  const [showTreeEditForm, setShowTreeEditForm] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [greenArea, setGreenArea] = useState<GreenArea | null>(null);
  const [activeView, setActiveView] = useState<TreeView>(initialView);

  useEffect(() => {
    setActiveTree(tree ?? null);
  }, [tree]);

  useEffect(() => {
    setActiveView(initialView);
  }, [initialView, tree?.id]);

  useEffect(() => {
    if (!activeTree) {
      setInspections([]);
      setInspectionsError(null);
      setInspectionsLoading(false);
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
        if (isActive) {
          setInspections(Array.isArray(data) ? mapInspectionsFromApi(data) : []);
        }
      } catch (error) {
        if (isActive) {
          console.error('Error loading inspections:', error);
          setInspections([]);
          setInspectionsError(t('Kontrollen konnten nicht geladen werden.'));
        }
      } finally {
        if (isActive) {
          setInspectionsLoading(false);
        }
      }
    };
    void fetchInspections();
    return () => {
      isActive = false;
    };
  }, [activeTree]);

  useEffect(() => {
    if (!activeTree?.greenAreaId) {
      setGreenArea(null);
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
          setGreenArea(match ?? null);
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

  const sortedInspections = [...inspections].sort(
    (a, b) => new Date(b.performedAt).getTime() - new Date(a.performedAt).getTime(),
  );
  const latestInspection = sortedInspections[0];

  const startInspection = () => {
    if (activeTree) {
      navigate(inspectionPathFor(activeTree.id), { state: { tree: activeTree } });
    }
  };

  const formatTrunkDiameters = (current: Tree) => {
    const values = [current.trunkDiameter1, current.trunkDiameter2, current.trunkDiameter3].filter(
      (value): value is number => typeof value === 'number' && value > 0,
    );
    return values.length > 0 ? `${values.join(' / ')} cm` : '–';
  };

  const nextStatus = activeTree ? getNextInspectionStatus(activeTree.nextInspection) : null;
  const areaPath = greenArea ? `/green-areas/${greenArea.id}/${encodeURIComponent(greenArea.name)}` : null;
  const treeTitle = activeTree ? t('Baum {number}', { number: activeTree.number ?? activeTree.id }) : t('Baumdetails');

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
        { label: t('Baumhöhe'), value: measured(activeTree.treeSizeMeters, ' m') },
        { label: t('Kronendurchmesser'), value: measured(activeTree.crownDiameterMeters, ' m') },
        { label: t('Anzahl Stämme'), value: measured(activeTree.numberOfTrunks) },
        { label: t('Stammdurchmesser'), value: formatTrunkDiameters(activeTree) },
        {
          label: t('Sicherheitserwartung Verkehr'),
          value: activeTree.trafficSafetyExpectation ? t(activeTree.trafficSafetyExpectation) : '–',
        },
        {
          label: t('Koordinaten'),
          value: hasLocation(activeTree.latitude, activeTree.longitude)
            ? `${formatCoordinateDisplay(activeTree.latitude!)}, ${formatCoordinateDisplay(activeTree.longitude!)}`
            : '–',
        },
      ]
    : [];

  const handleDelete = async () => {
    if (!activeTree) {
      return;
    }
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const response = await authFetch(`${API_BASE_URL}/api/Trees/${activeTree.id}`, { method: 'DELETE' });
      if (!response.ok) {
        throw new Error('Delete failed');
      }
      showToast(t('Baum {number} gelöscht.', { number: activeTree.number ?? activeTree.id }));
      navigate(areaPath ?? '/trees', { replace: true });
    } catch (error) {
      console.error('Error deleting tree:', error);
      setDeleteError(t('Baum konnte nicht gelöscht werden.'));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <section className="app-page tree-detail">
      {embedded ? (
        onClose && (
          <button type="button" className="btn btn-link px-0 mb-2 app-back-link" onClick={onClose}>
            ‹ {t('Details schließen')}
          </button>
        )
      ) : (
        <>
          <nav aria-label={t('Brotkrumen')} className="mb-2 d-none d-md-block">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/green-areas">{t('Grünflächen')}</Link>
              </li>
              {greenArea && areaPath && (
                <li className="breadcrumb-item">
                  <Link to={areaPath}>{greenArea.name}</Link>
                </li>
              )}
              <li className="breadcrumb-item active" aria-current="page">
                {treeTitle}
              </li>
            </ol>
          </nav>
          <div className="d-md-none">
            <PageBackLink to={areaPath ?? '/trees'} label={greenArea?.name ?? t('Bäume')} />
          </div>
        </>
      )}

      {!activeTree && (
        <>
          <h1 className="h3 mb-2">{t('Baumdetails')}</h1>
          <p className="text-muted mb-0">{t('Kein Baum ausgewählt. Bitte wählen Sie einen Baum aus der Liste.')}</p>
        </>
      )}

      {activeTree && (
        <>
          <header className="tree-detail__header mb-3">
            <div className="flex-grow-1">
              <div className="app-page__eyebrow">
                {t('Baum Nr. {number}', { number: activeTree.number ?? activeTree.id })}
                {greenArea ? ` · ${greenArea.name}` : ''}
              </div>
              <h1 className="h3 mb-2">{activeTree.species || t('Unbekannte Art')}</h1>
              <DueBadge tree={activeTree} />
            </div>
          </header>

          <div className="detail-actions mb-4" data-tour="tree-actions">
            <button type="button" className="btn btn-success btn-lg detail-actions__primary" onClick={startInspection} data-tour="tree-start-inspection">
              {t('Kontrolle starten')}
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary btn-lg detail-actions__more"
              onClick={() => setShowActions(true)}
              aria-label={t('Weitere Aktionen')}
              title={t('Weitere Aktionen')}
              data-tour="tree-more"
            >
              <EllipsisIcon width={22} height={22} />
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
                <dl className="fact-list mb-0">
                  {treeFacts.map(({ label, value }) => (
                    <div className="fact-list__row" key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="col-lg-7 col-xl-8">
                <TreeLocationMap
                  latitude={hasLocation(activeTree.latitude, activeTree.longitude) ? activeTree.latitude ?? undefined : undefined}
                  longitude={hasLocation(activeTree.latitude, activeTree.longitude) ? activeTree.longitude ?? undefined : undefined}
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
                    <ul className="tree-row-list list-unstyled mb-0">
                      {sortedInspections.map((inspection) => (
                        <li className="tree-row" key={inspection.id}>
                          <Link
                            to={`/inspections/${inspection.id}`}
                            state={{ tree: activeTree }}
                            className="tree-row__main text-decoration-none"
                            data-tour="inspection-card"
                            data-tour-id={inspection.id}
                          >
                            <span className="tree-row__top">
                              <span className="tree-row__number">{formatDateDisplay(inspection.performedAt)}</span>
                              <span className={`due-pill ${inspection.isSafeForTraffic ? 'due-pill--later' : 'due-pill--overdue'}`}>
                                <span className="due-pill__dot" aria-hidden="true" />
                                {inspection.isSafeForTraffic ? t('Verkehrssicher') : t('Nicht verkehrssicher')}
                              </span>
                            </span>
                            <span className="tree-row__species">
                              {t('Vitalität')}: {t(inspection.vitality)}
                            </span>
                            <span className="tree-row__meta">
                              {[
                                inspection.developmentalStage
                                  ? `${t('Entwicklungsstadium')}: ${t(inspection.developmentalStage)}`
                                  : null,
                                inspection.measures.length > 0
                                  ? `${t('Maßnahmen')}: ${inspection.measures.map((measure) => measure.name).join(', ')}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="text-center text-muted py-4">
                      <p className="mb-3">{t('Für diesen Baum gibt es noch keine Kontrolle.')}</p>
                      <button type="button" className="btn btn-success" onClick={startInspection}>
                        {t('Erste Kontrolle starten')}
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {showActions && (
            <ActionSheet
              title={activeTree.species || t('Unbekannte Art')}
              subtitle={treeTitle}
              onClose={() => setShowActions(false)}
              dataTour="tree-sheet"
            >
              <div className="action-group">
                <ActionRow
                  icon="edit"
                  tone="gray"
                  title={t('Baum bearbeiten')}
                  subtitle={t('Art, Nummer, Standort und Maße')}
                  onClick={() => {
                    setShowActions(false);
                    setShowTreeEditForm(true);
                  }}
                />
                <ActionRow
                  icon="image"
                  tone="blue"
                  title={t('Bilder')}
                  subtitle={t('Fotos ansehen und hochladen')}
                  onClick={() => {
                    setShowActions(false);
                    setActiveView('images');
                  }}
                />
              </div>
              <div className="action-group">
                <ActionRow
                  icon="trash"
                  tone="red"
                  title={t('Baum löschen')}
                  danger
                  onClick={() => {
                    setShowActions(false);
                    setShowDeleteConfirm(true);
                  }}
                />
              </div>
            </ActionSheet>
          )}

          {showDeleteConfirm && (
            <AppModal title={t('Baum löschen')} onClose={() => setShowDeleteConfirm(false)}>
              <p className="mb-2">
                {t('Baum {number} ({species}) wirklich löschen?', {
                  number: activeTree.number ?? activeTree.id,
                  species: activeTree.species || t('Unbekannte Art'),
                })}
              </p>
              <p className="text-muted small mb-3">
                {inspections.length > 0
                  ? t('Dabei werden auch {count} Kontrollen und alle Bilder dieses Baums gelöscht. Das lässt sich nicht rückgängig machen.', {
                      count: inspections.length,
                    })
                  : t('Dabei werden auch alle Bilder dieses Baums gelöscht. Das lässt sich nicht rückgängig machen.')}
              </p>
              {deleteError && <div className="alert alert-danger py-2">{deleteError}</div>}
              <div className="app-modal__actions">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setShowDeleteConfirm(false)} disabled={isDeleting}>
                  {t('Abbrechen')}
                </button>
                <button type="button" className="btn btn-danger" onClick={() => void handleDelete()} disabled={isDeleting}>
                  {isDeleting ? t('Wird gelöscht...') : t('Baum löschen')}
                </button>
              </div>
            </AppModal>
          )}

          {showTreeEditForm && (
            <AppModal title={t('Baum bearbeiten')} onClose={() => setShowTreeEditForm(false)} size="wide" dismissOnBackdrop={false}>
              <TreeEditForm
                tree={activeTree}
                defaultCenter={[activeTree.latitude ?? 0, activeTree.longitude ?? 0]}
                onUpdated={(updated) => {
                  if (updated) {
                    setActiveTree(updated);
                    showToast(t('Änderungen gespeichert.'));
                  }
                  setShowTreeEditForm(false);
                }}
              />
            </AppModal>
          )}
        </>
      )}
    </section>
  );
};

export default TreeDetails;
