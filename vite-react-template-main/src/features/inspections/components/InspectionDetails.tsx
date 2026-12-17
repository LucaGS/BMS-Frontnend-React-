import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { API_BASE_URL } from '@/shared/config/appConfig';
import { mapInspectionFromApi, type Inspection } from '@/features/inspections';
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
  const initialInspection = state?.inspection
    ? ({ ...state.inspection } as InspectionDetail)
    : null;
  const [inspection, setInspection] = useState<InspectionDetail | null>(initialInspection);
  const [isLoading, setIsLoading] = useState(!initialInspection);
  const [error, setError] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const tree = state?.tree;

  useEffect(() => {
    if (!inspectionId) {
      return;
    }

    const hasDetailedData = Boolean(
      initialInspection?.crownInspection ||
        initialInspection?.trunkInspection ||
        initialInspection?.stemBaseInspection,
    );

    if (state?.inspection && hasDetailedData) {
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
  }, [initialInspection?.crownInspection, initialInspection?.stemBaseInspection, initialInspection?.trunkInspection, inspectionId, state?.inspection]);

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

  return (
    <section>
      <div className="card shadow-sm border-0">
        <div className="card-body p-4">
          <button type="button" className="btn btn-link px-0 mb-2 d-md-none tree-detail__back" onClick={() => navigate(-1)}>
            ‹ {t('Zurück')}
          </button>
          <nav aria-label={t('breadcrumb')} className="mb-3 d-none d-md-block">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/">{t('Start')}</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/inspections">{t('Kontrollen')}</Link>
              </li>
              {inspection?.treeId ? (
                <li className="breadcrumb-item">
                  <Link to={`/trees/${inspection.treeId}`} state={{ tree }}>
                    {t('Baum')}{' '}{tree?.number ?? inspection.treeId}
                  </Link>
                </li>
              ) : null}
              <li className="breadcrumb-item active" aria-current="page">
                {t('Kontrolle')}
              </li>
            </ol>
          </nav>
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
            <div>
              {tree && (
                <div className="text-uppercase text-muted small fw-semibold mb-1">
                  {t('Baum Nr. {number}', { number: tree.number ?? tree.id })}
                  {tree.species ? ` · ${tree.species}` : ''}
                </div>
              )}
              <h1 className="h4 mb-1">{inspectionTitle}</h1>
              {inspection && (
                <span className={`due-pill ${inspection.isSafeForTraffic ? 'due-pill--later' : 'due-pill--overdue'}`}>
                  <span className="due-pill__dot" aria-hidden="true" />
                  {inspection.isSafeForTraffic ? t('Verkehrssicher') : t('Nicht verkehrssicher')}
                </span>
              )}
            </div>
            <div className="d-flex flex-wrap align-items-center gap-2 inspection-detail__actions">
              {inspection && (
                <button
                  type="button"
                  className="btn btn-outline-primary btn-sm"
                  data-tour="inspection-pdf"
                  onClick={handleDownloadPdf}
                  disabled={isExportingPdf}
                >
                  {isExportingPdf ? t('Erzeuge PDF...') : t('Kontrolle als PDF')}
                </button>
              )}
              {inspection?.treeId && (
                <Link
                  to={`/trees/${inspection.treeId}`}
                  className="btn btn-outline-secondary btn-sm"
                  data-tour="inspection-to-tree"
                  state={{ tree }}
                >
                  {t('Zum Baum')}
                </Link>
              )}
            </div>
          </div>

          {inspection && (
            <>
              <dl className="fact-list mb-4">
                {[
                  { label: t('Datum'), value: toDateLabel(inspection.performedAt) },
                  { label: t('Ergebnis'), value: inspection.isSafeForTraffic ? t('Verkehrssicher') : t('Nicht verkehrssicher') },
                  { label: t('Entwicklungsstadium'), value: inspection.developmentalStage ? t(inspection.developmentalStage) : '–' },
                  { label: t('Vitalität'), value: inspection.vitality ? t(inspection.vitality) : '–' },
                  {
                    label: t('Nächste Kontrolle in'),
                    value: inspection.newInspectionIntervall
                      ? t('{count} Monaten', { count: inspection.newInspectionIntervall })
                      : '–',
                  },
                ].map(({ label, value }) => (
                  <div className="fact-list__row" key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="inspection-section mb-4">
                <h2 className="inspection-section__title">{t('Beschreibung / Maßnahmen')}</h2>
                {inspection.description?.trim() ? (
                  <p className="mb-0">{inspection.description}</p>
                ) : (
                  <span className="text-muted">{t('Keine Beschreibung erfasst.')}</span>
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
                    'Stammfuss & Wurzelbereich',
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
        </div>
      </div>
    </section>
  );
};

export default InspectionDetails;
