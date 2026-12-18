import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { API_BASE_URL } from '@/shared/config/appConfig';
import { mapInspectionFromApi, type Inspection } from '@/features/inspections';
import { isInspectionEditableToday } from '@/entities/inspection';
import { useTreesAndAreas } from '@/features/trees/hooks/useTreesAndAreas';
import PageBackLink from '@/shared/components/PageBackLink';
import AppModal from '@/shared/components/AppModal';
import { ActionRow, ActionSheet } from '@/shared/components/ActionSheet';
import { EllipsisIcon } from '@/shared/ui/icons';
import { showToast } from '@/shared/lib/toast';
import type { Tree } from '@/features/trees/types';
import {
  CrownInspectionState,
  StemBaseInspectionState,
  TrunkInspectionState,
  crownCheckboxes,
  stemBaseCheckboxes,
  trunkCheckboxes,
} from '@/features/inspections/forms/inspectionFormConfig';
import { formatDateDisplay } from '@/shared/lib/dateFormatting';
import { authFetch } from '@/shared/lib/auth';
import { mapMeasuresFromApi, type ArboriculturalMeasure } from '@/entities/arboriculturalMeasure';
import { createExportDateStamp, createExportFileSlug } from '@/shared/lib/exportNaming';
import { translate as t } from '@/shared/i18n';

type InspectionDetail = Inspection & {
  crownInspection?: Partial<CrownInspectionState>;
  trunkInspection?: Partial<TrunkInspectionState>;
  stemBaseInspection?: Partial<StemBaseInspectionState>;
};

type LocationState = { inspection?: Inspection; tree?: Tree | null };

const toDateLabel = (value: string) => {
  return formatDateDisplay(value, value);
};

const InspectionDetails: React.FC = () => {
  const navigate = useNavigate();
  const { state } = useLocation() as { state?: LocationState };
  const { inspectionId } = useParams<{ inspectionId?: string }>();
  const [inspection, setInspection] = useState<InspectionDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const { trees, greenAreas } = useTreesAndAreas();

  const tree = useMemo(
    () => trees.find((entry) => entry.id === inspection?.treeId) ?? state?.tree ?? null,
    [inspection?.treeId, state?.tree, trees],
  );
  const area = useMemo(() => greenAreas.find((entry) => entry.id === tree?.greenAreaId) ?? null, [greenAreas, tree]);
  const canEdit = inspection ? isInspectionEditableToday(inspection) : false;

  useEffect(() => {
    if (!inspectionId) {
      return;
    }

    let isCancelled = false;

    const loadInspection = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await authFetch(`${API_BASE_URL}/api/Inspections/${inspectionId}`);

        if (!response.ok) {
          throw new Error('Failed to load inspection.');
        }

        const data = await response.json();
        if (isCancelled) {
          return;
        }

        const base = mapInspectionFromApi(data);
        setInspection({
          ...base,
          crownInspection: data.crownInspection ?? data.crown ?? null,
          trunkInspection: data.trunkInspection ?? data.trunk ?? null,
          stemBaseInspection: data.stemBaseInspection ?? data.stemBase ?? data.root ?? null,
        });
      } catch (loadError) {
        if (isCancelled) {
          return;
        }
        console.error('Error loading inspection:', loadError);
        setError(t('Kontrolle konnte nicht geladen werden.'));
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    };
    
    loadInspection();

    return () => {
      isCancelled = true;
    };
  }, [inspectionId]);

  const handleDelete = async () => {
    if (!inspection) {
      return;
    }
    setIsDeleting(true);
    try {
      const response = await authFetch(`${API_BASE_URL}/api/Inspections/${inspection.id}`, { method: 'DELETE' });
      if (!response.ok) {
        throw new Error('Delete failed');
      }
      showToast(t('Kontrolle gelöscht.'));
      navigate(`/trees/${inspection.treeId}`, { replace: true, state: { tree, treeView: 'inspections' } });
    } catch (deleteError) {
      console.error('Error deleting inspection:', deleteError);
      setShowDeleteConfirm(false);
      setError(t('Kontrolle konnte nicht gelöscht werden. Kontrollen können nur am Tag ihrer Erstellung gelöscht werden.'));
    } finally {
      setIsDeleting(false);
    }
  };

  /** Titel im PDF-Bericht bleibt wie bisher: Entwicklungsstadium und Datum. */
  const pdfTitle = useMemo(() => {
    if (!inspection) {
      return t('Kontrolle');
    }
    const dateLabel = toDateLabel(inspection.performedAt);
    return inspection.developmentalStage
      ? `${t(inspection.developmentalStage)} – ${dateLabel}`
      : dateLabel;
  }, [inspection]);

  const inspectionTitle = useMemo(() => {
    if (!inspection) {
      return t('Kontrolle');
    }
    return t('Kontrolle vom {date}', { date: toDateLabel(inspection.performedAt) });
  }, [inspection]);

  const exportFileName = useMemo(() => {
    const parts = [
      'kontrolle',
      tree?.number ? `baum-${tree.number}` : undefined,
      inspection ? toDateLabel(inspection.performedAt) : undefined,
    ].filter(Boolean).join('-');

    return `${createExportFileSlug(parts, 'kontrolle')}-${createExportDateStamp()}.pdf`;
  }, [inspection, tree?.number]);

  const handleDownloadPdf = async () => {
    if (!inspection) {
      return;
    }

    setIsExportingPdf(true);
    setError(null);

    try {
      const [{ pdf }, { default: InspectionPdfDocument }] = await Promise.all([
        import('@react-pdf/renderer'),
        import('./InspectionPdfDocument'),
      ]);

      let measures: ArboriculturalMeasure[] = [];
      if ((inspection.arboriculturalMeasureIds ?? []).length > 0) {
        const response = await authFetch(`${API_BASE_URL}/api/ArboriculturalMeasures/GetAll`);
        if (!response.ok) {
          throw new Error(t('Maßnahmen konnten nicht geladen werden.'));
        }
        const data = await response.json();
        measures = mapMeasuresFromApi(data);
      }

      const blob = await pdf(
        <InspectionPdfDocument
          inspection={inspection}
          title={pdfTitle}
          tree={tree}
          measures={measures}
        />,
      ).toBlob();

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = exportFileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 500);
    } catch (exportError) {
      console.error('Error exporting inspection PDF:', exportError);
      setError(t('PDF-Export der Kontrolle fehlgeschlagen.'));
    } finally {
      setIsExportingPdf(false);
    }
  };

  const renderBadgeList = <T extends Record<string, any>>(
    title: string,
    items: { key: keyof T; label: string }[],
    data?: Partial<T>,
  ) => {
    const active = items.filter(({ key }) => Boolean(data?.[key]));
    return (
      <div aria-label={t(title)}>
        {active.length > 0 ? (
          <div className="d-flex flex-wrap gap-2">
            {active.map(({ key, label }) => (
              <span key={String(key)} className="badge text-bg-light border">
                {t(label)}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-muted small">{t('Keine Auffälligkeiten markiert.')}</span>
        )}
      </div>
    );
  };

  const renderSection = <T extends Record<string, any>>(
    heading: string,
    notes?: string,
    items?: { key: keyof T; label: string }[],
    data?: Partial<T>,
  ) => (
    <div className="inspection-section h-100">
      <h2 className="inspection-section__title">{t(heading)}</h2>
      <p className={`mb-2${notes?.trim() ? '' : ' text-muted'}`}>
        {notes?.trim() ? notes : t('Keine Notizen erfasst.')}
      </p>
      {items && renderBadgeList('Befunde', items, data)}
    </div>
  );

  if (!inspectionId) {
    return (
      <section>
        <div className="alert alert-warning">{t('Keine Kontrolle ausgewählt.')}</div>
      </section>
    );
  }

  if (isLoading && !inspection) {
    return (
      <section>
        <div className="card shadow-sm border-0">
          <div className="card-body p-5 text-center text-muted">{t('Kontrolle wird geladen...')}</div>
        </div>
      </section>
    );
  }

  if (error && !inspection) {
    return (
      <section>
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      </section>
    );
  }

  const treeLabel = tree
    ? t('Baum {number}', { number: tree.number ?? tree.id })
    : inspection
      ? t('Baum {number}', { number: inspection.treeId })
      : t('Baum');

  return (
    <section className="app-page">
          <nav aria-label={t('Brotkrumen')} className="mb-2 d-none d-md-block">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/green-areas">{t('Grünflächen')}</Link>
              </li>
              {area && (
                <li className="breadcrumb-item">
                  <Link to={`/green-areas/${area.id}/${encodeURIComponent(area.name)}`}>{area.name}</Link>
                </li>
              )}
              {inspection?.treeId ? (
                <li className="breadcrumb-item">
                  <Link to={`/trees/${inspection.treeId}`} state={{ tree, treeView: 'inspections' }}>
                    {treeLabel}
                  </Link>
                </li>
              ) : null}
              <li className="breadcrumb-item active" aria-current="page">
                {inspectionTitle}
              </li>
            </ol>
          </nav>
          {inspection?.treeId ? (
            <div className="d-md-none">
              <PageBackLink to={`/trees/${inspection.treeId}`} state={{ tree, treeView: 'inspections' }} label={treeLabel} />
            </div>
          ) : null}
          <header className="mb-3">
            <div className="app-page__eyebrow">
              {treeLabel}
              {tree?.species ? ` · ${tree.species}` : ''}
            </div>
            <h1 className="h3 mb-2">{inspectionTitle}</h1>
            {inspection && (
              <span className={`due-pill ${inspection.isSafeForTraffic ? 'due-pill--later' : 'due-pill--overdue'}`}>
                <span className="due-pill__dot" aria-hidden="true" />
                {inspection.isSafeForTraffic ? t('Verkehrssicher') : t('Nicht verkehrssicher')}
              </span>
            )}
          </header>
          {inspection && (
            <div className="detail-actions mb-4">
              <button
                type="button"
                className="btn btn-success btn-lg detail-actions__primary"
                data-tour="inspection-pdf"
                onClick={handleDownloadPdf}
                disabled={isExportingPdf}
              >
                {isExportingPdf ? t('Erzeuge PDF...') : t('Als PDF herunterladen')}
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary btn-lg detail-actions__more"
                onClick={() => setShowActions(true)}
                aria-label={t('Weitere Aktionen')}
                title={t('Weitere Aktionen')}
              >
                <EllipsisIcon width={22} height={22} />
              </button>
            </div>
          )}

          {inspection && (
            <>
              <dl className="fact-list mb-4">
                {[
                  { label: t('Datum'), value: toDateLabel(inspection.performedAt) },
                  { label: t('Ergebnis'), value: inspection.isSafeForTraffic ? t('Verkehrssicher') : t('Nicht verkehrssicher') },
                  { label: t('Entwicklungsstadium'), value: inspection.developmentalStage ? t(inspection.developmentalStage) : '–' },
                  { label: t('Vitalität'), value: inspection.vitality ? t(inspection.vitality) : '–' },
                  {
                    label: t('Kontrollintervall'),
                    value: inspection.newInspectionIntervall
                      ? t('{count} Monate', { count: inspection.newInspectionIntervall })
                      : '–',
                  },
                ].map(({ label, value }) => (
                  <div className="fact-list__row" key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="inspection-section mb-3">
                <h2 className="inspection-section__title">{t('Maßnahmen')}</h2>
                {inspection.measures.length > 0 ? (
                  <>
                    <div className="d-flex flex-wrap gap-2">
                      {inspection.measures.map((measure) => (
                        <span key={measure.id} className="badge text-bg-light border">
                          {measure.name}
                        </span>
                      ))}
                    </div>
                    {inspection.measureDeadline && (
                      <p className="mb-0 mt-2">
                        <span className="text-muted">{t('Ausführungsfrist')}:</span> {t(inspection.measureDeadline)}
                      </p>
                    )}
                  </>
                ) : (
                  <span className="text-muted">{t('Keine Maßnahmen erforderlich.')}</span>
                )}
              </div>

              <div className="inspection-section mb-4">
                <h2 className="inspection-section__title">{t('Bemerkung')}</h2>
                {inspection.description?.trim() ? (
                  <p className="mb-0">{inspection.description}</p>
                ) : (
                  <span className="text-muted">{t('Keine Bemerkung erfasst.')}</span>
                )}
              </div>

              <div className="row g-3">
                <div className="col-12 col-lg-4">
                  {renderSection(
                    'Krone',
                    inspection.crownInspection?.notes,
                    crownCheckboxes,
                    inspection.crownInspection,
                  )}
                </div>
                <div className="col-12 col-lg-4">
                  {renderSection(
                    'Stamm',
                    inspection.trunkInspection?.notes,
                    trunkCheckboxes,
                    inspection.trunkInspection,
                  )}
                </div>
                <div className="col-12 col-lg-4">
                  {renderSection(
                    'Stammfuß & Wurzelbereich',
                    inspection.stemBaseInspection?.notes,
                    stemBaseCheckboxes,
                    inspection.stemBaseInspection,
                  )}
                </div>
              </div>
            </>
          )}

          {error && inspection && (
            <div className="alert alert-warning mt-3 mb-0" role="alert">
              {error}
            </div>
          )}

          {showActions && inspection && (
            <ActionSheet
              title={inspectionTitle}
              subtitle={treeLabel}
              icon="pdf"
              onClose={() => setShowActions(false)}
            >
              <div className="action-group">
                <ActionRow
                  icon="edit"
                  tone="gray"
                  title={t('Kontrolle bearbeiten')}
                  subtitle={canEdit ? t('Nur heute möglich') : t('Nur am Tag der Kontrolle möglich')}
                  disabled={!canEdit}
                  onClick={() => navigate(`/inspections/${inspection.id}/edit`)}
                />
                <ActionRow
                  icon="tree"
                  tone="green"
                  title={t('Zum Baum')}
                  dataTour="inspection-to-tree"
                  onClick={() => navigate(`/trees/${inspection.treeId}`, { state: { tree, treeView: 'inspections' } })}
                />
              </div>
              <div className="action-group">
                <ActionRow
                  icon="trash"
                  tone="red"
                  title={t('Kontrolle löschen')}
                  subtitle={canEdit ? undefined : t('Nur am Tag der Kontrolle möglich')}
                  danger
                  disabled={!canEdit}
                  onClick={() => {
                    setShowActions(false);
                    setShowDeleteConfirm(true);
                  }}
                />
              </div>
            </ActionSheet>
          )}

          {showDeleteConfirm && inspection && (
            <AppModal title={t('Kontrolle löschen')} onClose={() => setShowDeleteConfirm(false)}>
              <p className="mb-3">{t('Kontrolle vom {date} wirklich löschen? Das lässt sich nicht rückgängig machen.', { date: toDateLabel(inspection.performedAt) })}</p>
              <div className="app-modal__actions">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setShowDeleteConfirm(false)} disabled={isDeleting}>
                  {t('Abbrechen')}
                </button>
                <button type="button" className="btn btn-danger" onClick={() => void handleDelete()} disabled={isDeleting}>
                  {isDeleting ? t('Wird gelöscht...') : t('Kontrolle löschen')}
                </button>
              </div>
            </AppModal>
          )}
    </section>
  );
};

export default InspectionDetails;
