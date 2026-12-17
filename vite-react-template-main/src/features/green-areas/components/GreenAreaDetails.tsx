import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { API_BASE_URL } from '@/shared/config/appConfig';
import { mapTreesFromApi, type Tree } from '@/features/trees/types';
import TreeForm from '@/features/trees/forms/TreeForm';
import TreeLocationPicker from '@/features/trees/components/TreeLocationPicker';
import GreenAreaMap from '../maps/GreenAreaMap';
import ShareLinkDialog from '@/features/share-links/components/ShareLinkDialog';
import type { GreenArea } from '@/features/green-areas/types';
import type { LastInspectionDetail, TreeInspectionExport } from './GreenAreaPdfDocument';
import DueBadge from '@/features/trees/components/DueBadge';
import { mapMeasuresFromApi, type ArboriculturalMeasure } from '@/entities/arboriculturalMeasure';
import { formatCoordinateDisplay } from '@/shared/lib/coordinateFormatting';
import { formatDateDisplay } from '../../../shared/lib/dateFormatting';
import AppModal from '@/shared/components/AppModal';
import AppBottomSheet from '@/shared/components/AppBottomSheet';
import { authFetch } from '@/shared/lib/auth';
import { fetchLatestInspectionsForArea, type LatestInspectionsResult } from '../api/latestInspections';
import { buildTreeMarkers, loadTreePhotos, renderAreaMapImage } from '../api/exportImages';
import { getNextInspectionStatus } from '@/features/trees/utils/nextInspection';
import { createExportDateStamp, createExportFileSlug } from '@/shared/lib/exportNaming';
import { translate as t } from '@/shared/i18n';
import ReminderMailDialog from './ReminderMailDialog';

type GreenAreaRouteParams = {
  greenAreaId: string;
  greenAreaName: string;
};

type GreenAreaLocationState = {
  longitude?: number;
  latitude?: number;
};

class ExportDataError extends Error {
  constructor(public readonly failedCount: number) {
    super(`Missing inspections for ${failedCount} trees`);
  }
}

const describeExportError = (error: unknown, fallback: string) =>
  error instanceof ExportDataError
    ? t('Für {count} Bäume konnte die letzte Kontrolle nicht geladen werden. Bitte Verbindung prüfen und erneut versuchen.', {
        count: error.failedCount,
      })
    : fallback;

/** Tage im Voraus, ab denen ein Baum im Export als "fällig" gilt. */
const DUE_SOON_DAYS = 30;

type PdfExportOptions = {
  onlyDue: boolean;
  includeMap: boolean;
  includePhotos: boolean;
};

const isDueForInspection = (tree: Tree) => {
  const status = getNextInspectionStatus(tree.nextInspection);
  if (!status.hasValue) {
    return true;
  }
  return status.isOverdue || (status.daysDifference !== null && status.daysDifference <= DUE_SOON_DAYS);
};

type AreaDraft = {
  name: string;
  latitude: string;
  longitude: string;
  contactName: string;
  contactEmail: string;
};

const toAreaDraft = (area: GreenArea, fallbackName?: string): AreaDraft => ({
  name: area.name ?? fallbackName ?? '',
  latitude: area.latitude != null ? String(area.latitude) : '',
  longitude: area.longitude != null ? String(area.longitude) : '',
  contactName: area.contactName ?? '',
  contactEmail: area.contactEmail ?? '',
});

const DEFAULT_GREEN_AREA_CENTER: [number, number] = [49.659, 9.9962];

const LazyGreenAreaMapPrint = React.lazy(async () => {
  const module = await import('./GreenAreaPdfDocument');
  return { default: module.GreenAreaMapPrint };
});

const deriveCenterFromState = (state?: GreenAreaLocationState): [number, number] | null => {
  if (typeof state?.latitude === 'number' && typeof state?.longitude === 'number') {
    return [state.latitude, state.longitude];
  }
  return null;
};

const GreenAreaDetails: React.FC = () => {
  const TOAST_AUTO_DISMISS_MS = 2800;
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as GreenAreaLocationState | undefined;
  const { greenAreaId, greenAreaName } = useParams<GreenAreaRouteParams>();
  const [error, setError] = useState<string | null>(null);
  const [trees, setTrees] = useState<Tree[]>([]);
  const [inspectionLookup, setInspectionLookup] = useState<Record<number, LastInspectionDetail | null>>({});
  const [showTreeForm, setShowTreeForm] = useState(false);
  const [activeView, setActiveView] = useState<'trees' | 'map'>('trees');
  const [showActionSheet, setShowActionSheet] = useState(false);
  const [isGeneratingMapPrint, setIsGeneratingMapPrint] = useState(false);
  const [isGeneratingDataPdf, setIsGeneratingDataPdf] = useState(false);
  const [pdfExportOptions, setPdfExportOptions] = useState<PdfExportOptions>({
    onlyDue: false,
    includeMap: true,
    includePhotos: true,
  });
  const [showMapPrint, setShowMapPrint] = useState(false);
  const [showShareLinks, setShowShareLinks] = useState(false);
  const [toast, setToast] = useState<{ id: number; kind: 'success' | 'error'; text: string } | null>(null);
  const [mapPrintData, setMapPrintData] = useState<{
    entries: TreeInspectionExport[];
    centerLabel: string;
  } | null>(null);
  const [mapCenter, setMapCenter] = useState<[number, number]>(
    deriveCenterFromState(locationState) ?? DEFAULT_GREEN_AREA_CENTER,
  );
  const [currentGreenArea, setCurrentGreenArea] = useState<GreenArea | null>(null);
  const [editAreaMode, setEditAreaMode] = useState(false);
  const [editAreaSaving, setEditAreaSaving] = useState(false);
  const [editAreaError, setEditAreaError] = useState<string | null>(null);
  const [showDeleteAreaConfirm, setShowDeleteAreaConfirm] = useState(false);
  const [showAreaLocationPicker, setShowAreaLocationPicker] = useState(false);
  const [showReminderMail, setShowReminderMail] = useState(false);
  const previousDocumentTitleRef = useRef<string | null>(null);
  const [areaDraft, setAreaDraft] = useState<AreaDraft>({
    name: greenAreaName ?? '',
    latitude: '',
    longitude: '',
    contactName: '',
    contactEmail: '',
  });
  const exportSlug = useMemo(
    () => createExportFileSlug(currentGreenArea?.name ?? greenAreaName, 'gruenflaeche'),
    [currentGreenArea?.name, greenAreaName],
  );
  const exportDateStamp = useMemo(() => createExportDateStamp(), []);
  const reportFileName = `baumbericht-${exportSlug}-${exportDateStamp}.pdf`;
  const mapPrintTitle = `kartenuebersicht-${exportSlug}-${exportDateStamp}`;

  const fetchLatestInspections = useCallback(
    (currentTrees: Tree[]): Promise<LatestInspectionsResult> =>
      fetchLatestInspectionsForArea(greenAreaId, currentTrees),
    [greenAreaId],
  );

  const fetchMeasuresLookup = useCallback(async (): Promise<Record<number, ArboriculturalMeasure>> => {
    const response = await authFetch(`${API_BASE_URL}/api/ArboriculturalMeasures/GetAll`);
    if (!response.ok) {
      throw new Error('Failed to load measures for export.');
    }
    const data = await response.json();
    const measures = mapMeasuresFromApi(data);
    return measures.reduce<Record<number, ArboriculturalMeasure>>((lookup, measure) => {
      lookup[measure.id] = measure;
      return lookup;
    }, {});
  }, []);

  const fetchTrees = useCallback(async () => {
    if (!greenAreaId) {
      setError(t('Keine Grünfläche ausgewählt.'));
      return;
    }
    try {
      const response = await authFetch(`${API_BASE_URL}/api/Trees/GetByGreenAreaId/${greenAreaId}`);
      if (!response.ok) {
        throw new Error('Failed to load trees for the selected green area.');
      }
      const data = await response.json();
      setTrees(Array.isArray(data) ? mapTreesFromApi(data) : []);
      setError(null);
    } catch (fetchError) {
      console.error('Error fetching trees:', fetchError);
      setError(fetchError instanceof Error ? fetchError.message : t('Unbekannter Fehler beim Laden der Bäume.'));
    }
  }, [greenAreaId]);

  useEffect(() => {
    fetchTrees();
  }, [fetchTrees]);

  useEffect(() => {
    if (!toast) {
      return;
    }

    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, TOAST_AUTO_DISMISS_MS);

    return () => window.clearTimeout(timer);
  }, [TOAST_AUTO_DISMISS_MS, toast]);

  useEffect(() => {
    let isCancelled = false;
    if (trees.length === 0) {
      setInspectionLookup({});
      return undefined;
    }

    fetchLatestInspections(trees)
      .then(({ lookup }) => {
        if (!isCancelled) {
          setInspectionLookup(lookup);
        }
      })
      .catch((lookupError) => {
        if (!isCancelled) {
          console.error('Error while loading latest inspections:', lookupError);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [trees, fetchLatestInspections]);

  useEffect(() => {
    const centerFromState = deriveCenterFromState(locationState);
    if (centerFromState) {
      setMapCenter(centerFromState);
    }
  }, [locationState]);

  useEffect(() => {
    if (!showMapPrint) {
      if (previousDocumentTitleRef.current !== null) {
        document.title = previousDocumentTitleRef.current;
        previousDocumentTitleRef.current = null;
      }
      return;
    }

    if (previousDocumentTitleRef.current === null) {
      previousDocumentTitleRef.current = document.title;
    }

    document.title = mapPrintTitle;

    return () => {
      if (previousDocumentTitleRef.current !== null) {
        document.title = previousDocumentTitleRef.current;
        previousDocumentTitleRef.current = null;
      }
    };
  }, [mapPrintTitle, showMapPrint]);

  useEffect(() => {
    if (editAreaMode && currentGreenArea) {
      setAreaDraft(toAreaDraft(currentGreenArea, greenAreaName));
    }
  }, [editAreaMode, currentGreenArea, greenAreaName]);

  useEffect(() => {
    const centerFromState = deriveCenterFromState(locationState);
    if (!greenAreaId) {
      return;
    }

    const numericGreenAreaId = Number.parseInt(greenAreaId, 10);
    if (Number.isNaN(numericGreenAreaId)) {
      return;
    }

    let isCancelled = false;

    const fetchGreenAreaCenter = async () => {
      try {
        const response = await authFetch(`${API_BASE_URL}/api/GreenAreas/GetAll`);

        if (!response.ok) {
          throw new Error('Failed to load green areas.');
        }

        const data = (await response.json()) as GreenArea[];
        if (!Array.isArray(data)) {
          return;
        }

        const currentGreenArea = data.find((area) => area.id === numericGreenAreaId);

        if (isCancelled || !currentGreenArea) {
          return;
        }
        setCurrentGreenArea(currentGreenArea);
        setAreaDraft(toAreaDraft(currentGreenArea, greenAreaName));
        if (
          !centerFromState &&
          typeof currentGreenArea.latitude === 'number' &&
          typeof currentGreenArea.longitude === 'number'
        ) {
          setMapCenter([currentGreenArea.latitude, currentGreenArea.longitude]);
        }
      } catch (centerError) {
        if (isCancelled || centerFromState) {
          return;
        }
        console.error('Error fetching green area coordinates:', centerError);
        setError(
          (existing) =>
            existing ?? t('Koordinaten der ausgewählten Grünfläche konnten nicht geladen werden.'),
        );
      }
    };

    fetchGreenAreaCenter();

    return () => {
      isCancelled = true;
    };
  }, [greenAreaId, locationState]);

  const handleTreeCreated = (createdTree?: Tree) => {
    if (createdTree) {
      setTrees((prev) => [...prev, createdTree]);
      setError(null);
      setShowTreeForm(false);
      setToast({ id: Date.now(), kind: 'success', text: t('Baum erfolgreich hinzugefügt.') });
      return;
    }

    fetchTrees();
    setShowTreeForm(false);
  };

  const handleOpenTree = (tree: Tree) => {
    navigate(`/trees/${tree.id}`, { state: { tree } });
  };

  const handleInspectTreeNow = (tree: Tree) => {
    navigate(`/trees/${tree.id}`, {
      state: {
        tree,
        treeView: 'inspections',
        openInspectionForm: true,
      },
    });
  };

  const buildExportEntries = useCallback(async (): Promise<TreeInspectionExport[]> => {
    const [{ lookup: latestInspections, failedTreeIds }, measuresLookup] = await Promise.all([
      fetchLatestInspections(trees),
      fetchMeasuresLookup().catch((measureError) => {
        console.error('Error fetching measures for export:', measureError);
        return {} as Record<number, ArboriculturalMeasure>;
      }),
    ]);
    if (failedTreeIds.length > 0) {
      // Lieber abbrechen als ein PDF mit fälschlich "Keine Kontrolle" erzeugen.
      throw new ExportDataError(failedTreeIds.length);
    }
    setInspectionLookup(latestInspections);

    const resolvedMeasuresLookup: Record<number, ArboriculturalMeasure> = measuresLookup ?? {};

    return trees.map((tree) => {
      const baseInspection = latestInspections[tree.id] ?? inspectionLookup[tree.id] ?? null;
      if (!baseInspection) {
        return {
          tree,
          inspection: null,
          mapImage: null,
        };
      }

      const resolvedMeasures =
        baseInspection.arboriculturalMeasures && baseInspection.arboriculturalMeasures.length > 0
          ? baseInspection.arboriculturalMeasures
          : baseInspection.arboriculturalMeasureIds && baseInspection.arboriculturalMeasureIds.length > 0
            ? baseInspection.arboriculturalMeasureIds
              .map((id: number) => resolvedMeasuresLookup[id])
                .filter(Boolean) as ArboriculturalMeasure[]
            : null;

      return {
        tree,
        inspection: { ...baseInspection, arboriculturalMeasures: resolvedMeasures ?? null },
        mapImage: null,
      };
    });
  }, [fetchLatestInspections, fetchMeasuresLookup, inspectionLookup, trees]);

  const handleOpenMapPrint = useCallback(async () => {
    if (!greenAreaId) {
      setError(t('Keine Grünfläche ausgewählt.'));
      return;
    }
    if (trees.length === 0) {
      setError(t('Keine Bäume zum Export vorhanden.'));
      return;
    }

    setIsGeneratingMapPrint(true);
    try {
      const entries = await buildExportEntries();
      setMapPrintData({
        entries,
        centerLabel: `${formatCoordinateDisplay(mapCenter[0])}, ${formatCoordinateDisplay(mapCenter[1])}`,
      });
      setShowMapPrint(true);
    } catch (exportError) {
      console.error('Error preparing map print:', exportError);
      setError(describeExportError(exportError, t('Druckansicht konnte nicht vorbereitet werden.')));
    } finally {
      setIsGeneratingMapPrint(false);
    }
  }, [buildExportEntries, greenAreaId, mapCenter, trees]);

  const handleDownloadDataPdf = useCallback(async () => {
    if (!greenAreaId) {
      setError(t('Keine Grünfläche ausgewählt.'));
      return;
    }
    if (trees.length === 0) {
      setError(t('Keine Bäume zum Export vorhanden.'));
      return;
    }

    const exportTrees = pdfExportOptions.onlyDue ? trees.filter(isDueForInspection) : trees;
    if (exportTrees.length === 0) {
      setToast({ id: Date.now(), kind: 'success', text: t('Keine fälligen Bäume in dieser Grünfläche.') });
      return;
    }

    setIsGeneratingDataPdf(true);
    try {
      const exportTreeIds = new Set(exportTrees.map((tree) => tree.id));
      const allEntries = await buildExportEntries();
      const selectedEntries = allEntries.filter((entry) => exportTreeIds.has(entry.tree.id));

      // Karte und Fotos sind optional: Fehler dort verhindern das PDF nicht.
      const [areaMapImage, photos, { pdf }, { default: GreenAreaDataPdfDocument }] = await Promise.all([
        pdfExportOptions.includeMap
          ? renderAreaMapImage(
              buildTreeMarkers(
                selectedEntries.map(({ tree, inspection }) => ({
                  tree,
                  highlight:
                    getNextInspectionStatus(tree.nextInspection).isOverdue ||
                    (inspection ? !inspection.isSafeForTraffic : false),
                })),
              ),
            ).catch((mapError) => {
              console.warn('Area map could not be rendered for the PDF.', mapError);
              return null;
            })
          : Promise.resolve(null),
        pdfExportOptions.includePhotos
          ? loadTreePhotos(selectedEntries.map((entry) => entry.tree.id))
          : Promise.resolve({} as Record<number, string | null>),
        import('@react-pdf/renderer'),
        import('./GreenAreaDataPdfDocument'),
      ]);

      const entries = selectedEntries.map((entry) => ({ ...entry, photo: photos[entry.tree.id] ?? null }));
      const blob = await pdf(
        <GreenAreaDataPdfDocument
          greenAreaId={greenAreaId}
          greenAreaName={greenAreaName}
          trees={entries}
          exportedAt={new Date()}
          areaMapImage={areaMapImage}
          selectionNote={
            pdfExportOptions.onlyDue
              ? `Auswahl: ${entries.length} von ${trees.length} Bäumen, die überfällig sind oder in den nächsten ${DUE_SOON_DAYS} Tagen kontrolliert werden müssen.`
              : null
          }
        />,
      ).toBlob();

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = reportFileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 500);
    } catch (exportError) {
      console.error('Error exporting green area PDF:', exportError);
      setError(describeExportError(exportError, t('PDF-Export fehlgeschlagen. Bitte erneut versuchen.')));
    } finally {
      setIsGeneratingDataPdf(false);
    }
  }, [buildExportEntries, greenAreaId, greenAreaName, pdfExportOptions, reportFileName, trees]);

  const parseNumber = (value: string) => {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const handleUpdateGreenArea = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!greenAreaId) return;
    setEditAreaSaving(true);
    setEditAreaError(null);
    try {
      const payload = {
        name: areaDraft.name.trim(),
        longitude: parseNumber(areaDraft.longitude),
        latitude: parseNumber(areaDraft.latitude),
        contactName: areaDraft.contactName.trim() || null,
        contactEmail: areaDraft.contactEmail.trim() || null,
      };
      const response = await authFetch(`${API_BASE_URL}/api/GreenAreas/${greenAreaId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        throw new Error(t('Aktualisierung fehlgeschlagen'));
      }
      const updated = (await response.json()) as GreenArea;
      setCurrentGreenArea(updated);
      setAreaDraft(toAreaDraft(updated, greenAreaName));
      if (typeof updated.latitude === 'number' && typeof updated.longitude === 'number') {
        setMapCenter([updated.latitude, updated.longitude]);
      }
      setEditAreaMode(false);
    } catch (updateError) {
      console.error('Error updating green area:', updateError);
      setEditAreaError(t('Grünfläche konnte nicht aktualisiert werden.'));
    } finally {
      setEditAreaSaving(false);
    }
  };

  const handleDeleteGreenArea = async () => {
    if (!greenAreaId) return;
    try {
      const response = await authFetch(`${API_BASE_URL}/api/GreenAreas/${greenAreaId}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error('Delete failed');
      }
      navigate('/green-areas');
    } catch (deleteError) {
      console.error('Error deleting green area:', deleteError);
      setEditAreaError(t('Grünfläche konnte nicht gelöscht werden.'));
    }
  };

  return (
    <div
      className="card shadow-sm border-0"
      data-tour="green-area-details"
      data-tour-exporting={isGeneratingDataPdf ? 'true' : 'false'}
    >
      <div className="card-body p-4">
        {toast && (
          <div
            className={`app-toast app-toast--${toast.kind}`}
            role="status"
            aria-live="polite"
            style={{ ['--toast-duration' as string]: `${TOAST_AUTO_DISMISS_MS}ms` } as React.CSSProperties}
          >
            <div className="app-toast__content">
              <div className="app-toast__title">{t('Hinweis')}</div>
              <div className="app-toast__message">{toast.text}</div>
            </div>
            <button type="button" className="app-toast__close" onClick={() => setToast(null)} aria-label={t('Hinweis schließen')}>
              ×
            </button>
            <div className="app-toast__progress" aria-hidden="true" />
          </div>
        )}

        <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
          <div>
            <div className="text-uppercase text-muted small fw-semibold mb-1">{t('Grünfläche')}</div>
            <h1 className="h4 mb-0">{currentGreenArea?.name ?? greenAreaName}</h1>
            {(currentGreenArea?.contactName || currentGreenArea?.contactEmail) && (
              <div className="text-muted small mt-1" data-testid="green-area-contact">
                {t('Ansprechpartner')}: {currentGreenArea.contactName}
                {currentGreenArea.contactName && currentGreenArea.contactEmail ? ' · ' : ''}
                {currentGreenArea.contactEmail && (
                  <a href={`mailto:${currentGreenArea.contactEmail}`}>{currentGreenArea.contactEmail}</a>
                )}
              </div>
            )}
          </div>
        </div>

     
        {editAreaMode && (
          <AppModal title={t('Grünfläche bearbeiten')} onClose={() => setEditAreaMode(false)}>
            <div className="border rounded-3 p-3 bg-light">
            <form className="row g-3" onSubmit={handleUpdateGreenArea}>
              <div className="col-12 col-md-4">
                <label className="form-label small">{t('Name')}</label>
                <input
                  className="form-control form-control-sm"
                  value={areaDraft.name}
                  onChange={(e) => setAreaDraft((prev) => ({ ...prev, name: e.target.value }))}
                  required
                />
              </div>
              <div className="col-12 col-md-4">
                <label className="form-label small">{t('Breitengrad')}</label>
                <input
                  className="form-control form-control-sm"
                  type="number"
                  step="any"
                  value={areaDraft.latitude}
                  onChange={(e) => setAreaDraft((prev) => ({ ...prev, latitude: e.target.value }))}
                />
              </div>
              <div className="col-12 col-md-4">
                <label className="form-label small">{t('Längengrad')}</label>
                <input
                  className="form-control form-control-sm"
                  type="number"
                  step="any"
                  value={areaDraft.longitude}
                  onChange={(e) => setAreaDraft((prev) => ({ ...prev, longitude: e.target.value }))}
                />
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label small" htmlFor="edit-area-contact-name">
                  {t('Ansprechpartner (optional)')}
                </label>
                <input
                  id="edit-area-contact-name"
                  className="form-control form-control-sm"
                  placeholder={t('Name des Ansprechpartners')}
                  autoComplete="off"
                  value={areaDraft.contactName}
                  onChange={(e) => setAreaDraft((prev) => ({ ...prev, contactName: e.target.value }))}
                />
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label small" htmlFor="edit-area-contact-email">
                  {t('E-Mail des Ansprechpartners')}
                </label>
                <input
                  id="edit-area-contact-email"
                  className="form-control form-control-sm"
                  type="email"
                  autoComplete="off"
                  value={areaDraft.contactEmail}
                  onChange={(e) => setAreaDraft((prev) => ({ ...prev, contactEmail: e.target.value }))}
                />
              </div>
              <div className="col-12">
                <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-2">
                  <div>
                    <span className="form-label d-block mb-1 small fw-semibold">{t('Koordinaten über Karte wählen')}</span>
                    <small className="text-muted">
                      {t('Optional: Marker verschieben oder auf die Karte klicken, um Breitengrad und Längengrad zu setzen.')}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm align-self-md-start"
                    onClick={() => setShowAreaLocationPicker((current) => !current)}
                  >
                    {showAreaLocationPicker ? t('Karte ausblenden') : t('Karte anzeigen')}
                  </button>
                </div>
                {showAreaLocationPicker && (
                  <TreeLocationPicker
                    value={{
                      latitude: parseNumber(areaDraft.latitude),
                      longitude: parseNumber(areaDraft.longitude),
                    }}
                    defaultCenter={mapCenter}
                    onChange={({ latitude, longitude }) =>
                      setAreaDraft((prev) => ({
                        ...prev,
                        latitude: String(latitude),
                        longitude: String(longitude),
                      }))
                    }
                    onClear={() =>
                      setAreaDraft((prev) => ({
                        ...prev,
                        latitude: '',
                        longitude: '',
                      }))
                    }
                  />
                )}
              </div>
              {editAreaError && (
                <div className="col-12">
                  <div className="alert alert-danger py-2 mb-0" role="alert">
                    {editAreaError}
                  </div>
                </div>
              )}
              <div className="col-12 d-flex gap-2">
                <button type="submit" className="btn btn-primary btn-sm" disabled={editAreaSaving}>
                  {editAreaSaving ? t('Speichere...') : t('Speichern')}
                </button>
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  onClick={() => setEditAreaMode(false)}
                  disabled={editAreaSaving}
                >
                  {t('Abbrechen')}
                </button>
              </div>
            </form>
            </div>
          </AppModal>
        )}

        <div className="quick-actions mt-4 mb-3 d-flex flex-wrap align-items-center gap-2" data-tour="green-area-actions">
          <button
            type="button"
            className={`btn btn-add${showTreeForm ? ' btn-add--open' : ''}`}
            data-tour="tree-add"
            onClick={() => setShowTreeForm((prev) => !prev)}
            aria-label={showTreeForm ? t('Formular verbergen') : t('Baum hinzufügen')}
            title={showTreeForm ? t('Formular verbergen') : t('Baum hinzufügen')}
          >
            {showTreeForm ? '×' : '+'}
          </button>
          <div className="view-toggle" role="tablist" aria-label={t('Ansicht umschalten')}>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'trees'}
              className={`view-toggle__button${activeView === 'trees' ? ' view-toggle__button--active' : ''}`}
              onClick={() => setActiveView('trees')}
            >
              {t('Bäume')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'map'}
              className={`view-toggle__button${activeView === 'map' ? ' view-toggle__button--active' : ''}`}
              onClick={() => setActiveView('map')}
            >
              {t('Karte')}
            </button>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            data-tour="green-area-more"
            onClick={() => setShowActionSheet(true)}
            aria-label={t('Weitere Optionen')}
            title={t('Weitere Optionen')}
            style={{ minWidth: '2.5rem', letterSpacing: '0.05em', fontWeight: 700 }}
          >
            &#8943;
          </button>
        </div>

        {showTreeForm && (
          <AppModal title={t('Baum hinzufügen')} onClose={() => setShowTreeForm(false)} size="wide" dismissOnBackdrop={false}>
            <div className="bg-light border rounded p-3">
            <TreeForm
              greenAreaId={Number.parseInt(greenAreaId ?? '0', 10)}
              defaultCenter={mapCenter}
              onTreeCreated={handleTreeCreated}
            />
            </div>
          </AppModal>
        )}

        {activeView === 'map' && (
          <div className="bg-light border rounded p-3 my-4">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h2 className="h6 mb-0">{t('Kartenansicht')}</h2>
              <span className="badge text-bg-light border">{t('Grünfläche')}</span>
            </div>
            <GreenAreaMap
              trees={trees}
              onError={setError}
              defaultCenter={mapCenter}
              greenAreaName={greenAreaName}
            />
          </div>
        )}

        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}

        {activeView === 'trees' && trees.length === 0 && !error && <p className="text-muted mb-0">{t('Noch keine Bäume in dieser Grünfläche.')}</p>}

        {activeView === 'trees' && trees.length > 0 && (
          <ul className="tree-row-list list-unstyled mb-0 mt-3">
            {trees.map((tree) => {
              const inspection = inspectionLookup[tree.id];
              const lastInspectionLabel = inspection
                ? t('Zuletzt {date} · {result}', {
                    date: formatDateDisplay(inspection.performedAt, inspection.performedAt),
                    result: inspection.isSafeForTraffic ? t('Verkehrssicher') : t('Nicht verkehrssicher'),
                  })
                : t('Noch nie kontrolliert');
              return (
                <li
                  className="tree-row"
                  key={tree.id}
                  data-tour="tree-card"
                  data-tour-id={tree.id}
                  data-tour-number={tree.number ?? ''}
                >
                  <button type="button" className="tree-row__main" onClick={() => handleOpenTree(tree)}>
                    <span className="tree-row__top">
                      <span className="tree-row__number">
                        {t('Nr.')} {tree.number ?? tree.id}
                      </span>
                      <DueBadge tree={tree} />
                    </span>
                    <span className="tree-row__species">{tree.species || t('Unbekannte Art')}</span>
                    <span className="tree-row__meta">{lastInspectionLabel}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-success btn-sm tree-row__action"
                    onClick={() => handleInspectTreeNow(tree)}
                    aria-label={t('Baum {number} jetzt kontrollieren', { number: tree.number ?? tree.id })}
                  >
                    {t('Kontrollieren')}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {showShareLinks && greenAreaId && (
          <ShareLinkDialog
            greenAreaId={Number(greenAreaId)}
            greenAreaName={currentGreenArea?.name ?? greenAreaName ?? ''}
            onClose={() => setShowShareLinks(false)}
          />
        )}

        {showActionSheet && (
          <AppBottomSheet title={t('Grünfläche Aktionen')} onClose={() => setShowActionSheet(false)}>
            <div className="d-grid gap-2" data-tour="green-area-sheet">
              <button
                type="button"
                className="btn btn-outline-primary"
                onClick={() => {
                  setShowActionSheet(false);
                  setEditAreaMode(true);
                }}
              >
                {t('Grünfläche bearbeiten')}
              </button>
              <button
                type="button"
                className="btn btn-outline-primary"
                onClick={() => {
                  setShowActionSheet(false);
                  setActiveView('map');
                }}
              >
                {t('Karte anzeigen')}
              </button>
              <button
                type="button"
                className="btn btn-outline-primary"
                data-tour="green-area-share"
                onClick={() => {
                  setShowActionSheet(false);
                  setShowShareLinks(true);
                }}
              >
                {t('Kunden-Link teilen')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setShowActionSheet(false);
                  void handleOpenMapPrint();
                }}
                disabled={isGeneratingMapPrint || trees.length === 0}
              >
                {isGeneratingMapPrint ? t('Bereite Karte vor...') : t('Druckansicht (Karte)')}
              </button>
              <fieldset className="border rounded-3 px-3 py-2">
                <legend className="small fw-semibold text-muted float-none w-auto px-1 mb-0">
                  {t('PDF-Export Optionen')}
                </legend>
                {(
                  [
                    ['onlyDue', t('Nur fällige Bäume (überfällig oder in 30 Tagen)')],
                    ['includeMap', t('Lageplan einfügen')],
                    ['includePhotos', t('Baumfotos einfügen')],
                  ] as Array<[keyof PdfExportOptions, string]>
                ).map(([key, label]) => (
                  <div className="form-check" key={key}>
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id={`pdf-option-${key}`}
                      checked={pdfExportOptions[key]}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setPdfExportOptions((prev) => ({ ...prev, [key]: checked }));
                      }}
                    />
                    <label className="form-check-label small" htmlFor={`pdf-option-${key}`}>
                      {label}
                    </label>
                  </div>
                ))}
              </fieldset>
              <button
                type="button"
                className="btn btn-outline-primary"
                data-tour="export-pdf"
                onClick={() => {
                  setShowActionSheet(false);
                  void handleDownloadDataPdf();
                }}
                disabled={isGeneratingDataPdf || trees.length === 0}
              >
                {isGeneratingDataPdf ? t('Exportiere PDF...') : t('PDF Export (Baumdaten)')}
              </button>
              <button
                type="button"
                className="btn btn-outline-primary"
                data-tour="green-area-reminder"
                onClick={() => {
                  setShowActionSheet(false);
                  if (currentGreenArea?.contactEmail) {
                    setShowReminderMail(true);
                  } else {
                    setEditAreaError(null);
                    setEditAreaMode(true);
                    setToast({
                      id: Date.now(),
                      kind: 'error',
                      text: t('Bitte zuerst eine E-Mail-Adresse des Ansprechpartners hinterlegen.'),
                    });
                  }
                }}
                disabled={trees.length === 0}
              >
                {t('Erinnerungsmail an Ansprechpartner')}
              </button>
              <button
                type="button"
                className="btn btn-outline-danger"
                onClick={() => {
                  setShowActionSheet(false);
                  setShowDeleteAreaConfirm(true);
                }}
              >
                {t('Grünfläche löschen')}
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={() => {
                  setShowActionSheet(false);
                  navigate('/green-areas');
                }}
              >
                {t('Zur Grünflächenliste')}
              </button>
            </div>
          </AppBottomSheet>
        )}

        {showReminderMail && currentGreenArea?.contactEmail && (
          <ReminderMailDialog
            greenAreaName={currentGreenArea.name ?? greenAreaName ?? ''}
            contactName={currentGreenArea.contactName}
            contactEmail={currentGreenArea.contactEmail}
            trees={trees}
            onClose={() => setShowReminderMail(false)}
          />
        )}

        {showDeleteAreaConfirm && (
          <AppModal title={t('Grünfläche löschen')} onClose={() => setShowDeleteAreaConfirm(false)}>
            <p className="mb-3">{t('Diese Grünfläche wirklich löschen? Alle zugehörigen Bäume könnten betroffen sein.')}</p>
            <div className="d-flex gap-2">
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => {
                  setShowDeleteAreaConfirm(false);
                  void handleDeleteGreenArea();
                }}
              >
                {t('Ja, löschen')}
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                onClick={() => setShowDeleteAreaConfirm(false)}
              >
                {t('Abbrechen')}
              </button>
            </div>
          </AppModal>
        )}

        {showMapPrint && mapPrintData && (
          <div className="mt-4">
            <div className="alert alert-info">
              <div className="fw-semibold">{t('Karten-Druckansicht')}</div>
              <div className="small mb-2">
                {t('Diese Ansicht ist nur für Karte und Ausdruck gedacht. Der separate Button "Baumdaten als PDF laden" erzeugt den eigentlichen Baumdaten-Bericht.')}
              </div>
              <div className="d-flex gap-2">
                <button type="button" className="btn btn-sm btn-primary" onClick={() => window.print()}>
                  {t('Drucken oder als PDF sichern')}
                </button>
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setShowMapPrint(false)}>
                  {t('Vorschau schließen')}
                </button>
              </div>
            </div>
            <div className="border rounded p-3 bg-white">
              <Suspense fallback={<div className="text-muted small">{t('Druckansicht wird geladen...')}</div>}>
                <LazyGreenAreaMapPrint
                  greenAreaId={greenAreaId}
                  greenAreaName={greenAreaName}
                  trees={mapPrintData.entries}
                  mapCenterLabel={mapPrintData.centerLabel}
                />
              </Suspense>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default GreenAreaDetails;
