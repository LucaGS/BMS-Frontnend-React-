import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Tree } from '@/features/trees/types';
import { useTreesAndAreas } from '@/features/trees/hooks/useTreesAndAreas';
import { compareByNumber, compareByUrgency, getDueCategory, type DueCategory } from '@/features/trees/utils/dueTrees';
import DueTreeList from './DueTreeList';
import AddTreeDialog from './AddTreeDialog';
import AppBottomSheet from '@/shared/components/AppBottomSheet';
import { translate as t } from '@/shared/i18n';
import { useInspections } from '@/features/inspections/hooks/useInspections';
import { getCurrentPosition, distanceMeters, hasLocation } from '@/shared/lib/geo';
import { showToast } from '@/shared/lib/toast';
import { inspectionPathFor } from '@/features/trees/utils/treeNavigation';

/** "now" = überfällig oder noch nie kontrolliert (dieselbe Zahl wie "Jetzt fällig" auf der Startseite). */
type DueFilter = 'all' | 'now' | 'soon' | 'never';
type SortMode = 'urgency' | 'number' | 'distance';

type SavedFilterProfile = {
  id: string;
  name: string;
  searchTerm: string;
  selectedGreenAreaId: string;
  dueFilter?: DueFilter;
};

const isDueFilter = (value: string | null): value is DueFilter =>
  value === 'all' || value === 'now' || value === 'soon' || value === 'never';

const FILTER_STORAGE_KEY = 'bms-tree-filter-profiles';

const dueFilterMatches: Record<DueFilter, (category: DueCategory) => boolean> = {
  all: () => true,
  now: (category) => category === 'overdue' || category === 'never',
  soon: (category) => category === 'soon',
  never: (category) => category === 'never',
};

const TreeList: React.FC = () => {
  const { trees, greenAreas, isLoading, error, reload } = useTreesAndAreas();
  const { lastByTree } = useInspections();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedGreenAreaId, setSelectedGreenAreaId] = useState<string>(() => searchParams.get('area') ?? 'all');
  const [searchTerm, setSearchTerm] = useState('');
  const filterParam = searchParams.get('filter');
  const dueFilter: DueFilter = isDueFilter(filterParam) ? filterParam : 'all';
  const setDueFilter = (next: DueFilter) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'all') {
      params.delete('filter');
    } else {
      params.set('filter', next);
    }
    setSearchParams(params, { replace: true });
  };
  const [sortMode, setSortMode] = useState<SortMode>(() => (searchParams.get('sort') === 'distance' ? 'distance' : 'urgency'));
  const [position, setPosition] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [showProfileSheet, setShowProfileSheet] = useState(false);
  const [showAddTree, setShowAddTree] = useState(() => searchParams.get('add') === '1');
  const [savedProfiles, setSavedProfiles] = useState<SavedFilterProfile[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(FILTER_STORAGE_KEY) ?? '[]') as SavedFilterProfile[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [profileName, setProfileName] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(savedProfiles));
    } catch (storageError) {
      console.error('Error storing filter profiles:', storageError);
    }
  }, [savedProfiles]);

  useEffect(() => {
    if (sortMode !== 'distance' || position || locating) {
      return;
    }
    setLocating(true);
    setLocationError(null);
    getCurrentPosition()
      .then((current) => setPosition(current))
      .catch(() => {
        setLocationError(t('Standort nicht verfügbar. Bitte Standortfreigabe prüfen.'));
        setSortMode('urgency');
      })
      .finally(() => setLocating(false));
  }, [locating, position, sortMode]);

  const distances = useMemo(() => {
    if (!position) {
      return undefined;
    }
    const result: Record<number, number> = {};
    trees.forEach((tree) => {
      if (hasLocation(tree.latitude, tree.longitude)) {
        result[tree.id] = distanceMeters(position.latitude, position.longitude, tree.latitude!, tree.longitude!);
      }
    });
    return result;
  }, [position, trees]);

  const resetFilters = () => {
    setSearchTerm('');
    setSelectedGreenAreaId('all');
    setDueFilter('all');
  };

  const applyProfile = (profile: SavedFilterProfile) => {
    setSearchTerm(profile.searchTerm);
    setSelectedGreenAreaId(profile.selectedGreenAreaId);
    setDueFilter(profile.dueFilter ?? 'all');
    setShowProfileSheet(false);
  };

  const saveCurrentProfile = () => {
    const trimmedName = profileName.trim();
    if (trimmedName.length === 0) {
      return;
    }
    const nextProfile: SavedFilterProfile = {
      id: crypto.randomUUID(),
      name: trimmedName,
      searchTerm,
      selectedGreenAreaId,
      dueFilter,
    };
    setSavedProfiles((prev) => [nextProfile, ...prev].slice(0, 8));
    setProfileName('');
  };

  const areaAndSearchFiltered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return trees.filter((tree) => {
      const matchesGreenArea = selectedGreenAreaId === 'all' || tree.greenAreaId === Number(selectedGreenAreaId);
      const matchesTerm =
        term.length === 0 ||
        String(tree.number).toLowerCase().includes(term) ||
        (tree.species ?? '').toLowerCase().includes(term);
      return matchesGreenArea && matchesTerm;
    });
  }, [searchTerm, selectedGreenAreaId, trees]);

  const dueCounts = useMemo(() => {
    const counts: Record<DueFilter, number> = { all: areaAndSearchFiltered.length, now: 0, soon: 0, never: 0 };
    areaAndSearchFiltered.forEach((tree) => {
      const category = getDueCategory(tree);
      (Object.keys(dueFilterMatches) as DueFilter[]).forEach((filter) => {
        if (filter !== 'all' && dueFilterMatches[filter](category)) {
          counts[filter] += 1;
        }
      });
    });
    return counts;
  }, [areaAndSearchFiltered]);

  const filteredTrees = useMemo(
    () =>
      areaAndSearchFiltered
        .filter((tree) => dueFilterMatches[dueFilter](getDueCategory(tree)))
        .sort((a, b) => {
          if (sortMode === 'distance' && distances) {
            return (distances[a.id] ?? Number.POSITIVE_INFINITY) - (distances[b.id] ?? Number.POSITIVE_INFINITY);
          }
          return sortMode === 'number' ? compareByNumber(a, b) : compareByUrgency(a, b);
        }),
    [areaAndSearchFiltered, distances, dueFilter, sortMode],
  );

  const hasActiveFilter = searchTerm.length > 0 || selectedGreenAreaId !== 'all' || dueFilter !== 'all';

  const handleTreeCreated = (tree?: Tree) => {
    setShowAddTree(false);
    reload();
    showToast(
      tree ? t('Baum {number} angelegt.', { number: tree.number ?? tree.id }) : t('Baum angelegt.'),
      tree ? { action: { label: t('Kontrolle starten'), to: inspectionPathFor(tree.id) } } : {},
    );
  };

  const chips: Array<{ value: DueFilter; label: string }> = [
    { value: 'all', label: t('Alle') },
    { value: 'now', label: t('Jetzt fällig') },
    { value: 'soon', label: t('In 30 Tagen fällig') },
    { value: 'never', label: t('Nie kontrolliert') },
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
          <p className="mb-3">{t('Noch keine Bäume vorhanden.')}</p>
          <button type="button" className="btn btn-success" onClick={() => setShowAddTree(true)}>
            {t('Ersten Baum anlegen')}
          </button>
        </div>
      );
    }
    if (filteredTrees.length === 0) {
      return (
        <div className="text-muted">
          <p className="mb-2">{t('Keine Treffer für die aktuelle Suche/Filter.')}</p>
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={resetFilters}>
            {t('Filter zurücksetzen')}
          </button>
        </div>
      );
    }
    return (
      <DueTreeList
        trees={filteredTrees}
        greenAreas={greenAreas}
        hideArea={selectedGreenAreaId !== 'all'}
        lastInspections={lastByTree}
        distances={sortMode === 'distance' ? distances : undefined}
      />
    );
  };

  return (
    <section className="app-page">
          <div className="app-page__header">
            <div>
              <h1 className="h3 mb-1">{t('Bäume')}</h1>
              <p className="text-muted small mb-0">
                {hasActiveFilter
                  ? t('{shown} von {total} Bäumen', { shown: filteredTrees.length, total: trees.length })
                  : trees.length === 1
                    ? t('1 Baum')
                    : t('{total} Bäume', { total: trees.length })}
              </p>
            </div>
            <button type="button" className="btn btn-success d-none d-md-inline-block" onClick={() => setShowAddTree(true)}>
              {t('Baum anlegen')}
            </button>
          </div>

          <div className="row g-2 mb-2">
            <div className="col-12 col-md-5">
              <input
                type="search"
                className="form-control"
                placeholder={t('Suche nach Nummer oder Art')}
                aria-label={t('Suche nach Nummer oder Art')}
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
            </div>
            <div className="col-6 col-md-4">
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
            <div className="col-6 col-md-3">
              <select
                className="form-select"
                aria-label={t('Sortierung')}
                value={sortMode}
                onChange={(event) => setSortMode(event.target.value as SortMode)}
              >
                <option value="urgency">{t('Nach Fälligkeit')}</option>
                <option value="number">{t('Nach Nummer')}</option>
                <option value="distance">{locating ? t('Standort wird ermittelt...') : t('In meiner Nähe')}</option>
              </select>
            </div>
          </div>
          {locationError && <div className="text-danger small mb-2">{locationError}</div>}

          <div className="filter-chips mb-3" role="group" data-tour="tree-filters" aria-label={t('Nach Fälligkeit filtern')}>
            {chips.map((chip) => (
              <button
                key={chip.value}
                type="button"
                className={`filter-chip${dueFilter === chip.value ? ' filter-chip--active' : ''}${
                  chip.value === 'now' && dueCounts.now > 0 ? ' filter-chip--alert' : ''
                }`}
                aria-pressed={dueFilter === chip.value}
                onClick={() => setDueFilter(chip.value)}
              >
                {chip.label}
                <span className="filter-chip__count">{dueCounts[chip.value]}</span>
              </button>
            ))}
            <button type="button" className="filter-chip filter-chip--ghost" onClick={() => setShowProfileSheet(true)}>
              {t('Gespeicherte Filter')}
            </button>
          </div>

          {renderContent()}

      <div className="d-md-none app-sticky-primary-bar">
        <button type="button" className="btn btn-success w-100" onClick={() => setShowAddTree(true)}>
          {t('Baum anlegen')}
        </button>
      </div>

      {showAddTree && !isLoading && (
        <AddTreeDialog
          greenAreas={greenAreas}
          initialGreenAreaId={selectedGreenAreaId !== 'all' ? Number(selectedGreenAreaId) : null}
          onClose={() => setShowAddTree(false)}
          onCreated={handleTreeCreated}
        />
      )}

      {showProfileSheet && (
        <AppBottomSheet title={t('Gespeicherte Filter')} onClose={() => setShowProfileSheet(false)}>
          <div className="d-grid gap-3">
            <div className="border rounded-3 p-3 bg-light">
              <div className="fw-semibold mb-2">{t('Aktuelle Suche, Grünfläche und Fälligkeit speichern')}</div>
              <div className="d-flex gap-2">
                <input
                  type="text"
                  className="form-control"
                  placeholder={t('Name des Profils')}
                  value={profileName}
                  onChange={(event) => setProfileName(event.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-success"
                  onClick={saveCurrentProfile}
                  disabled={profileName.trim().length === 0}
                >
                  {t('Speichern')}
                </button>
              </div>
            </div>

            {savedProfiles.length > 0 ? (
              <div className="d-grid gap-2">
                {savedProfiles.map((profile) => (
                  <div key={profile.id} className="d-flex align-items-center gap-2 border rounded-3 p-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary flex-grow-1 text-start"
                      onClick={() => applyProfile(profile)}
                    >
                      {profile.name}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => setSavedProfiles((prev) => prev.filter((entry) => entry.id !== profile.id))}
                    >
                      {t('Entfernen')}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted small mb-0">{t('Noch keine Filter gespeichert.')}</p>
            )}
          </div>
        </AppBottomSheet>
      )}
    </section>
  );
};

export default TreeList;
