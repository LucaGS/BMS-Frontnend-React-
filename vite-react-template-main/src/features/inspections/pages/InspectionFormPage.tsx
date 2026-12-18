import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import InspectionForm, { type CreatedInspectionInfo } from '@/features/inspections/forms/InspectionForm';
import { useTreesAndAreas } from '@/features/trees/hooks/useTreesAndAreas';
import { findNextDueTree } from '@/features/trees/utils/nextDueTree';
import { inspectionPathFor } from '@/features/trees/utils/treeNavigation';
import { calculateNextInspectionDate } from '@/features/inspections/utils/nextInspectionDate';
import { isInspectionEditableToday } from '@/entities/inspection';
import { API_BASE_URL } from '@/shared/config/appConfig';
import { authFetch } from '@/shared/lib/auth';
import { formatDateDisplay } from '@/shared/lib/dateFormatting';
import { formatDistance } from '@/shared/lib/geo';
import { showToast } from '@/shared/lib/toast';
import { translate as t } from '@/shared/i18n';
import PageBackLink from '@/shared/components/PageBackLink';

type Saved = { info: CreatedInspectionInfo };

/**
 * Kontrolle als eigene Seite statt als Dialog: die Zurück-Taste verhält sich wie erwartet,
 * und nach dem Speichern geht es direkt zum nächsten fälligen Baum der Fläche.
 */
const InspectionFormPage: React.FC = () => {
  const navigate = useNavigate();
  const { treeId: treeIdParam, inspectionId: inspectionIdParam } = useParams<{ treeId?: string; inspectionId?: string }>();
  const isEditing = Boolean(inspectionIdParam);
  const { trees, greenAreas, isLoading, error } = useTreesAndAreas();
  const [editInspection, setEditInspection] = useState<any | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);

  useEffect(() => {
    if (!inspectionIdParam) {
      return undefined;
    }
    let active = true;
    const load = async () => {
      try {
        const response = await authFetch(`${API_BASE_URL}/api/Inspections/${inspectionIdParam}`);
        if (!response.ok) {
          throw new Error('Inspection not found');
        }
        const data = await response.json();
        if (!active) {
          return;
        }
        if (!isInspectionEditableToday(data)) {
          setEditError(t('Kontrollen können nur am Tag ihrer Erstellung geändert werden.'));
          return;
        }
        setEditInspection(data);
      } catch {
        if (active) {
          setEditError(t('Kontrolle konnte nicht geladen werden.'));
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [inspectionIdParam]);

  const treeId = isEditing ? editInspection?.treeId : Number.parseInt(treeIdParam ?? '', 10);
  const tree = useMemo(() => trees.find((entry) => entry.id === treeId) ?? null, [trees, treeId]);
  const area = useMemo(() => greenAreas.find((entry) => entry.id === tree?.greenAreaId) ?? null, [greenAreas, tree]);
  const treeLabel = tree ? t('Baum {number}', { number: tree.number ?? tree.id }) : t('Baum');

  const nextDue = useMemo(() => {
    if (!saved || !tree) {
      return null;
    }
    // Der gerade kontrollierte Baum ist nicht mehr fällig.
    const updated = trees.map((entry) =>
      entry.id === tree.id
        ? { ...entry, nextInspection: calculateNextInspectionDate(saved.info.newInspectionIntervall).toISOString() }
        : entry,
    );
    return findNextDueTree(updated, tree);
  }, [saved, tree, trees]);

  const handleSaved = (info: CreatedInspectionInfo) => {
    if (info.edited) {
      showToast(t('Änderungen gespeichert.'));
      navigate(`/inspections/${inspectionIdParam}`, { replace: true });
      return;
    }
    setSaved({ info });
    window.scrollTo({ top: 0 });
  };

  if ((isLoading && !tree) || (isEditing && !editInspection && !editError)) {
    return <div className="text-center text-muted py-5">{t('Kontrolle wird vorbereitet...')}</div>;
  }

  if (editError || error || !tree || Number.isNaN(treeId)) {
    return (
      <section className="app-page">
        <PageBackLink to={isEditing ? `/inspections/${inspectionIdParam}` : '/trees'} label={isEditing ? t('Kontrolle') : t('Bäume')} />
        <div className="alert alert-warning">{editError ?? error ?? t('Baum konnte nicht geladen werden.')}</div>
      </section>
    );
  }

  if (saved) {
    return (
      <section className="app-page inspection-done" data-tour="inspection-done">
        <div className="inspection-done__icon" aria-hidden="true">
          ✓
        </div>
        <h1 className="h3 mb-1">{t('Kontrolle gespeichert')}</h1>
        <p className="text-muted mb-4">
          {treeLabel} · {tree.species || t('Unbekannte Art')} ·{' '}
          {saved.info.isSafeForTraffic ? t('Verkehrssicher') : t('Nicht verkehrssicher')} ·{' '}
          {t('Nächste Kontrolle am {date}.', {
            date: formatDateDisplay(calculateNextInspectionDate(saved.info.newInspectionIntervall)),
          })}
        </p>

        {nextDue ? (
          <div className="app-group mb-3">
            <div className="app-group__header">{t('Nächster fälliger Baum in {area}', { area: area?.name ?? t('dieser Grünfläche') })}</div>
            <div>
              <div className="fw-semibold">
                {t('Nr.')} {nextDue.tree.number ?? nextDue.tree.id} · {nextDue.tree.species || t('Unbekannte Art')}
              </div>
              {nextDue.distance != null && (
                <div className="text-muted small">{t('{distance} entfernt', { distance: formatDistance(nextDue.distance) })}</div>
              )}
              <button
                type="button"
                className="btn btn-success btn-lg w-100 mt-3"
                data-tour="inspection-next-tree"
                onClick={() => {
                  setSaved(null);
                  navigate(inspectionPathFor(nextDue.tree.id), { state: { tree: nextDue.tree } });
                }}
              >
                {t('Nächsten Baum kontrollieren')}
              </button>
            </div>
          </div>
        ) : (
          <p className="mb-3">{t('In {area} ist kein weiterer Baum fällig.', { area: area?.name ?? t('dieser Grünfläche') })}</p>
        )}

        <div className="d-grid gap-2 d-sm-flex">
          {saved.info.inspectionId ? (
            <Link
              to={`/inspections/${saved.info.inspectionId}`}
              className="btn btn-outline-secondary"
              data-tour="inspection-view"
              data-tour-id={saved.info.inspectionId}
            >
              {t('Kontrolle ansehen')}
            </Link>
          ) : null}
          <Link to={`/trees/${tree.id}`} state={{ tree, treeView: 'inspections' }} className="btn btn-outline-secondary">
            {t('Zum Baum')}
          </Link>
          {area && (
            <Link to={`/green-areas/${area.id}/${encodeURIComponent(area.name)}`} className="btn btn-outline-secondary">
              {t('Zur Grünfläche')}
            </Link>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="app-page">
      <PageBackLink
        to={isEditing ? `/inspections/${inspectionIdParam}` : `/trees/${tree.id}`}
        label={isEditing ? t('Kontrolle') : treeLabel}
      />
      <header className="mb-3">
        <div className="app-page__eyebrow">
          {treeLabel}
          {area ? ` · ${area.name}` : ''}
        </div>
        <h1 className="h3 mb-0">
          {isEditing ? t('Kontrolle bearbeiten') : t('Kontrolle')} · {tree.species || t('Unbekannte Art')}
        </h1>
        {isEditing && (
          <p className="text-muted small mb-0 mt-1">{t('Änderungen sind nur heute möglich, danach ist die Kontrolle abgeschlossen.')}</p>
        )}
      </header>
      <InspectionForm
        key={`${tree.id}-${inspectionIdParam ?? 'new'}`}
        treeId={tree.id}
        editInspection={editInspection ?? undefined}
        onInspectionCreated={handleSaved}
        onCancel={() => navigate(isEditing ? `/inspections/${inspectionIdParam}` : `/trees/${tree.id}`)}
      />
    </section>
  );
};

export default InspectionFormPage;
