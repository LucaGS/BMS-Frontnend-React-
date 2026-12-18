import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { API_BASE_URL } from '@/shared/config/appConfig';
import { mapInspectionFromApi } from '@/features/inspections';
import { mapTreesFromApi, type Tree } from '@/features/trees/types';
import TreeForm from '@/features/trees/forms/TreeForm';
import TreeLocationPicker from '@/features/trees/components/TreeLocationPicker';
import GreenAreaMap from '../maps/GreenAreaMap';
import ShareLinkDialog from '@/features/share-links/components/ShareLinkDialog';
import type { GreenArea } from '@/features/green-areas/types';
import type { LastInspectionDetail, TreeInspectionExport } from './GreenAreaPdfDocument';
import { mapMeasuresFromApi, type ArboriculturalMeasure } from '@/entities/arboriculturalMeasure';
import { formatCoordinateDisplay } from '@/shared/lib/coordinateFormatting';
import AppModal from '@/shared/components/AppModal';
import { EllipsisIcon } from '@/shared/ui/icons';
import GreenAreaActionSheet from './GreenAreaActionSheet';
import { authFetch } from '@/shared/lib/auth';
import { createExportDateStamp, createExportFileSlug } from '@/shared/lib/exportNaming';
import { translate as t } from '@/shared/i18n';
import ReminderMailDialog from './ReminderMailDialog';
import DueTreeList from '@/features/trees/components/DueTreeList';
import PageBackLink from '@/shared/components/PageBackLink';
import { showToast } from '@/shared/lib/toast';
import { getCurrentPosition, hasLocation } from '@/shared/lib/geo';
import { inspectionPathFor } from '@/features/trees/utils/treeNavigation';

type GreenAreaRouteParams = {
  greenAreaId: string;
  greenAreaName: string;
};

type GreenAreaLocationState = {
  longitude?: number;
  latitude?: number;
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
  latitude: hasLocation(area.latitude, area.longitude) ? String(area.latitude) : '',
  longitude: hasLocation(area.latitude, area.longitude) ? String(area.longitude) : '',
  contactName: area.contactName ?? '',
  contactEmail: area.contactEmail ?? '',
});

const DEFAULT_GREEN_AREA_CENTER: [number, number] = [49.659, 9.9962];

const LazyGreenAreaMapPrint = React.lazy(async () => {
  const module = await import('./GreenAreaPdfDocument');
  return { default: module.GreenAreaMapPrint };
});

const deriveCenterFromState = (state?: GreenAreaLocationState): [number, number] | null => {
  if (hasLocation(state?.latitude, state?.longitude)) {
    return [state!.latitude as number, state!.longitude as number];
  }
  return null;
};

const GreenAreaDetails: React.FC = () => {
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
  const [showMapPrint, setShowMapPrint] = useState(false);
  const [showShareLinks, setShowShareLinks] = useState(false);
  const [areaLocating, setAreaLocating] = useState(false);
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
    async (currentTrees: Tree[]): Promise<Record<number, LastInspectionDetail | null>> => {
      if (!currentTrees.length) {
        return {};
      }

      const results = await Promise.all(
        currentTrees.map(async (tree) => {
          if (!tree.lastInspectionId) {
            return { treeId: tree.id, inspection: null };
          }

          try {
            const response = await authFetch(`${API_BASE_URL}/api/Inspections/${tree.lastInspectionId}`);

            if (!response.ok) {
              throw new Error('Failed to load last inspection.');
            }

            const data = await response.json();
            const base = mapInspectionFromApi(data);
            const detailed: LastInspectionDetail = {
              ...base,
              crownInspection: data.crownInspection ?? data.crown ?? null,
              trunkInspection: data.trunkInspection ?? data.trunk ?? null,
              stemBaseInspection: data.stemBaseInspection ?? data.stemBase ?? data.root ?? null,
              arboriculturalMeasures: Array.isArray((data as any).arboriculturalMeasures)
                ? mapMeasuresFromApi((data as any).arboriculturalMeasures)
                : null,
            };
            return { treeId: tree.id, inspection: detailed };
          } catch (inspectionError) {
            console.error(`Error fetching last inspection for tree ${tree.id}:`, inspectionError);
            return { treeId: tree.id, inspection: null };
          }
        }),
      );

      return results.reduce<Record<number, LastInspectionDetail | null>>((acc, { treeId, inspection }) => {
        acc[treeId] = inspection;
        return acc;
      }, {});
    },
    [],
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
    let isCancelled = false;
    if (trees.length === 0) {
      setInspectionLookup({});
      return undefined;
    }

    fetchLatestInspections(trees)
      .then((lookup) => {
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
          hasLocation(currentGreenArea.latitude, currentGreenArea.longitude)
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

  /** Fläche ohne Standort (0/0): Standort des ersten Baums übernehmen, damit Karte und Kunden-Link stimmen. */
  const adoptLocationFromTree = async (createdTree: Tree) => {
    if (
      !currentGreenArea ||
      !greenAreaId ||
      hasLocation(currentGreenArea.latitude, currentGreenArea.longitude) ||
      !hasLocation(createdTree.latitude, createdTree.longitude)
    ) {
      return;
    }
    try {
      const response = await authFetch(`${API_BASE_URL}/api/GreenAreas/${greenAreaId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: currentGreenArea.name,
          latitude: createdTree.latitude,
          longitude: createdTree.longitude,
          contactName: currentGreenArea.contactName ?? null,
          contactEmail: currentGreenArea.contactEmail ?? null,
        }),
      });
      if (response.ok) {
        const updated = (await response.json()) as GreenArea;
        setCurrentGreenArea(updated);
        setAreaDraft(toAreaDraft(updated, greenAreaName));
        setMapCenter([updated.latitude, updated.longitude]);
      }
    } catch {
      // Standort der Fläche ist nur eine Komfortfunktion.
    }
  };

  const handleTreeCreated = (createdTree?: Tree) => {
    setShowTreeForm(false);
    if (createdTree) {
      setTrees((prev) => [...prev, createdTree]);
      setError(null);
      showToast(t('Baum {number} angelegt.', { number: createdTree.number ?? createdTree.id }), {
        action: { label: t('Kontrolle starten'), to: inspectionPathFor(createdTree.id) },
      });
      void adoptLocationFromTree(createdTree);
      return;
    }
    fetchTrees();
  };

  const handleUseCurrentAreaLocation = async () => {
    setAreaLocating(true);
    try {
      const position = await getCurrentPosition();
      setAreaDraft((prev) => ({
        ...prev,
        latitude: position.latitude.toFixed(6),
        longitude: position.longitude.toFixed(6),
      }));
    } catch {
      setEditAreaError(t('Standort nicht verfügbar. Bitte Standortfreigabe prüfen oder Karte verwenden.'));
    } finally {
      setAreaLocating(false);
    }
  };

  const buildExportEntries = useCallback(async (): Promise<TreeInspectionExport[]> => {
    const [latestInspections, measuresLookup] = await Promise.all([
      fetchLatestInspections(trees),
      fetchMeasuresLookup().catch((measureError) => {
        console.error('Error fetching measures for export:', measureError);
        return {} as Record<number, ArboriculturalMeasure>;
      }),
    ]);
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
      setError(t('Druckansicht konnte nicht vorbereitet werden.'));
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

    setIsGeneratingDataPdf(true);
    try {
      const entries = await buildExportEntries();
      const [{ pdf }, { default: GreenAreaDataPdfDocument }] = await Promise.all([
        import('@react-pdf/renderer'),
        import('./GreenAreaDataPdfDocument'),
      ]);

      const blob = await pdf(
        <GreenAreaDataPdfDocument
          greenAreaId={greenAreaId}
          greenAreaName={greenAreaName}
          trees={entries}
          exportedAt={new Date()}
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
      setError(t('PDF-Export fehlgeschlagen. Bitte erneut versuchen.'));
    } finally {
      setIsGeneratingDataPdf(false);
    }
  }, [buildExportEntries, greenAreaId, greenAreaName, mapCenter, reportFileName, trees]);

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
      if (hasLocation(updated.latitude, updated.longitude)) {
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
      showToast(t('Grünfläche gelöscht.'));
      navigate('/green-areas');
    } catch (deleteError) {
      console.error('Error deleting green area:', deleteError);
      setEditAreaError(t('Grünfläche konnte nicht gelöscht werden.'));
    }
  };

  const lastInspections = useMemo(() => {
    const result: Record<number, { performedAt: string; isSafeForTraffic: boolean } | null> = {};
    trees.forEach((tree) => {
      const inspection = inspectionLookup[tree.id];
      result[tree.id] = inspection ? { performedAt: inspection.performedAt, isSafeForTraffic: inspection.isSafeForTraffic } : null;
    });
    return result;
  }, [inspectionLookup, trees]);

  const sortedTrees = useMemo(() => [...trees].sort((a, b) => (a.number ?? a.id) - (b.number ?? b.id)), [trees]);

  return (
    <section
      className="app-page"
      data-tour="green-area-details"
      data-tour-exporting={isGeneratingDataPdf ? 'true' : 'false'}
    >
        <div className="mb-3">
          <PageBackLink to="/green-areas" label={t('Grünflächen')} />
          <h1 className="h3 mb-0">{currentGreenArea?.name ?? greenAreaName}</h1>
          <p className="text-muted small mb-0 mt-1">
            {trees.length === 1 ? t('1 Baum') : t('{count} Bäume', { count: trees.length })}
            {currentGreenArea && !hasLocation(currentGreenArea.latitude, currentGreenArea.longitude)
              ? ` · ${t('Kein Standort hinterlegt')}`
              : ''}
          </p>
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

     
        {editAreaMode && (
          <AppModal title={t('Grünfläche bearbeiten')} onClose={() => setEditAreaMode(false)} dismissOnBackdrop={false}>
            <form className="row g-3" onSubmit={handleUpdateGreenArea}>
              <div className="col-12">
                <label className="form-label" htmlFor="edit-area-name">{t('Name')}</label>
                <input
                  id="edit-area-name"
                  className="form-control"
                  value={areaDraft.name}
                  onChange={(e) => setAreaDraft((prev) => ({ ...prev, name: e.target.value }))}
                  required
                />
              </div>
              <div className="col-12">
                <button
                  type="button"
                  className="btn btn-outline-secondary w-100"
                  onClick={() => void handleUseCurrentAreaLocation()}
                  disabled={areaLocating}
                >
                  {areaLocating ? t('Standort wird ermittelt...') : t('Aktuellen Standort übernehmen')}
                </button>
              </div>
              <div className="col-6">
                <label className="form-label" htmlFor="edit-area-latitude">{t('Breitengrad')}</label>
                <input
                  id="edit-area-latitude"
                  className="form-control"
                  type="number"
                  step="any"
                  value={areaDraft.latitude}
                  onChange={(e) => setAreaDraft((prev) => ({ ...prev, latitude: e.target.value }))}
                />
              </div>
              <div className="col-6">
                <label className="form-label" htmlFor="edit-area-longitude">{t('Längengrad')}</label>
                <input
                  id="edit-area-longitude"
                  className="form-control"
                  type="number"
                  step="any"
                  value={areaDraft.longitude}
                  onChange={(e) => setAreaDraft((prev) => ({ ...prev, longitude: e.target.value }))}
                />
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label" htmlFor="edit-area-contact-name">
                  {t('Ansprechpartner (optional)')}
                </label>
                <input
                  id="edit-area-contact-name"
                  className="form-control"
                  placeholder={t('Name des Ansprechpartners')}
                  autoComplete="off"
                  value={areaDraft.contactName}
                  onChange={(e) => setAreaDraft((prev) => ({ ...prev, contactName: e.target.value }))}
                />
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label" htmlFor="edit-area-contact-email">
                  {t('E-Mail des Ansprechpartners')}
                </label>
                <input
                  id="edit-area-contact-email"
                  className="form-control"
                  type="email"
                  autoComplete="off"
                  value={areaDraft.contactEmail}
                  onChange={(e) => setAreaDraft((prev) => ({ ...prev, contactEmail: e.target.value }))}
                />
              </div>
              <div className="col-12">
                <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-2">
                  <div>
                    <span className="form-label d-block mb-1">{t('Standort auf der Karte wählen')}</span>
                    <small className="text-muted">
                      {t('Optional: Marker verschieben oder auf die Karte tippen.')}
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
              <div className="col-12 app-modal__actions">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setEditAreaMode(false)}
                  disabled={editAreaSaving}
                >
                  {t('Abbrechen')}
                </button>
                <button type="submit" className="btn btn-success" disabled={editAreaSaving}>
                  {editAreaSaving ? t('Wird gespeichert...') : t('Speichern')}
                </button>
              </div>
            </form>
          </AppModal>
        )}

        <div className="quick-actions area-actions mb-3 d-flex flex-wrap align-items-center gap-2" data-tour="green-area-actions">
          <button
            type="button"
            className="btn btn-success area-actions__add"
            data-tour="tree-add"
            onClick={() => setShowTreeForm(true)}
          >
            {t('Baum anlegen')}
          </button>
          <div className="view-toggle d-lg-none" role="tablist" aria-label={t('Ansicht umschalten')}>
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
            className="btn btn-outline-secondary detail-actions__more ms-auto"
            data-tour="green-area-more"
            onClick={() => setShowActionSheet(true)}
            aria-label={t('Weitere Aktionen')}
            title={t('Weitere Aktionen')}
          >
            <EllipsisIcon width={22} height={22} />
          </button>
        </div>

        {showTreeForm && (
          <AppModal title={t('Baum anlegen')} onClose={() => setShowTreeForm(false)} size="wide" dismissOnBackdrop={false}>
            <TreeForm
              greenAreaId={Number.parseInt(greenAreaId ?? '0', 10)}
              defaultCenter={mapCenter}
              onTreeCreated={handleTreeCreated}
            />
          </AppModal>
        )}

        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}

        <div className="area-split">
          <div className={`area-split__list${activeView === 'map' ? ' d-none d-lg-block' : ''}`}>
            {trees.length === 0 && !error && (
              <div className="text-center text-muted py-4">
                <p className="mb-3">{t('Noch keine Bäume in dieser Grünfläche.')}</p>
                <button type="button" className="btn btn-success" onClick={() => setShowTreeForm(true)}>
                  {t('Ersten Baum anlegen')}
                </button>
              </div>
            )}
            {trees.length > 0 && (
              <DueTreeList trees={sortedTrees} hideArea lastInspections={lastInspections} />
            )}
          </div>
          <div className={`area-split__map${activeView === 'trees' ? ' d-none d-lg-block' : ''}`}>
            <GreenAreaMap trees={trees} onError={setError} defaultCenter={mapCenter} greenAreaName={greenAreaName} />
          </div>
        </div>

        {showShareLinks && greenAreaId && (
          <ShareLinkDialog
            greenAreaId={Number(greenAreaId)}
            greenAreaName={currentGreenArea?.name ?? greenAreaName ?? ''}
            onClose={() => setShowShareLinks(false)}
          />
        )}

        {showActionSheet && (
          <GreenAreaActionSheet
            areaName={currentGreenArea?.name ?? greenAreaName ?? ''}
            treeCount={trees.length}
            contactEmail={currentGreenArea?.contactEmail}
            isGeneratingDataPdf={isGeneratingDataPdf}
            isGeneratingMapPrint={isGeneratingMapPrint}
            onClose={() => setShowActionSheet(false)}
            onShare={() => {
              setShowActionSheet(false);
              setShowShareLinks(true);
            }}
            onReminder={() => {
              setShowActionSheet(false);
              if (currentGreenArea?.contactEmail) {
                setShowReminderMail(true);
              } else {
                setEditAreaError(null);
                setEditAreaMode(true);
                showToast(t('Bitte zuerst eine E-Mail-Adresse des Ansprechpartners hinterlegen.'), { kind: 'error' });
              }
            }}
            onExportPdf={() => {
              setShowActionSheet(false);
              void handleDownloadDataPdf();
            }}
            onPrintMap={() => {
              setShowActionSheet(false);
              void handleOpenMapPrint();
            }}
            onEdit={() => {
              setShowActionSheet(false);
              setEditAreaMode(true);
            }}
            onDelete={() => {
              setShowActionSheet(false);
              setShowDeleteAreaConfirm(true);
            }}
          />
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
            <p className="mb-2">{t('Grünfläche „{name}“ wirklich löschen?', { name: currentGreenArea?.name ?? greenAreaName ?? '' })}</p>
            <p className="text-muted small mb-3">
              {trees.length > 0
                ? t('Dabei werden auch alle {count} Bäume mit ihren Kontrollen und Bildern gelöscht. Das lässt sich nicht rückgängig machen.', {
                    count: trees.length,
                  })
                : t('Das lässt sich nicht rückgängig machen.')}
            </p>
            <div className="app-modal__actions">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowDeleteAreaConfirm(false)}>
                {t('Abbrechen')}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  setShowDeleteAreaConfirm(false);
                  void handleDeleteGreenArea();
                }}
              >
                {t('Grünfläche löschen')}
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
                <button type="button" className="btn btn-sm btn-success" onClick={() => window.print()}>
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
    </section>
  );
};

export default GreenAreaDetails;
