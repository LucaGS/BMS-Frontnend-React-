import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '@/shared/config/appConfig';
import { mapTreesFromApi, type Tree } from '@/features/trees/types';
import { getNextInspectionStatus } from '@/features/trees/utils/nextInspection';
import type { GreenArea } from '@/features/green-areas/types';

const TreeList: React.FC = () => {
  const [trees, setTrees] = useState<Tree[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [greenAreas, setGreenAreas] = useState<GreenArea[]>([]);
  const [selectedGreenAreaId, setSelectedGreenAreaId] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const [treesResponse, greenAreasResponse] = await Promise.all([
          fetch(`${API_BASE_URL}/api/Trees/GetAll`, {
            headers: {
              Authorization: `bearer ${localStorage.getItem('token') || ''}`,
            },
          }),
          fetch(`${API_BASE_URL}/api/GreenAreas/GetAll`, {
            headers: {
              Authorization: `bearer ${localStorage.getItem('token') || ''}`,
            },
          }),
        ]);

        if (!treesResponse.ok) {
          throw new Error('Failed to fetch trees');
        }
        if (!greenAreasResponse.ok) {
          throw new Error('Failed to fetch green areas');
        }

        const [treesData, greenAreasData] = await Promise.all([treesResponse.json(), greenAreasResponse.json()]);
        setTrees(Array.isArray(treesData) ? mapTreesFromApi(treesData) : []);
        setGreenAreas(Array.isArray(greenAreasData) ? greenAreasData : []);
      } catch (fetchError) {
        console.error('Error fetching trees:', fetchError);
        setError('Bäume konnten nicht geladen werden. Bitte Verbindung prüfen und Seite neu laden.');
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, []);

  const handleOpenTree = (tree: Tree) => {
    navigate(`/trees/${tree.id}`, { state: { tree } });
  };

  const filteredTrees = useMemo(() => {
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

  const renderContent = () => {
    if (isLoading) {
      return <p className="text-muted mb-0">Bäume werden geladen …</p>;
    }

    if (error) {
      return (
        <div className="alert alert-danger mb-0" role="alert">
          {error}
        </div>
      );
    }

    if (trees.length === 0) {
      return <div className="card"><div className="card-body p-5 text-center text-muted">Noch keine Bäume vorhanden. Legen Sie Bäume in einer Grünfläche an.</div></div>;
    }

    if (filteredTrees.length === 0) {
      return <p className="text-muted mb-0">Keine Treffer für diese Suche.</p>;
    }

    return (
      <div className="row row-cols-1 row-cols-md-2 row-cols-xl-3 g-3">
        {filteredTrees.map((tree) => {
          const nextInspectionStatus = getNextInspectionStatus(tree.nextInspection);
          const nextInspectionLabel = nextInspectionStatus.hasValue
            ? nextInspectionStatus.relativeLabel ?? nextInspectionStatus.shortLabel
            : 'Keine Kontrolle geplant';

          return (
            <div className="col" key={tree.id}>
              <button
                type="button"
                className="click-card w-100 text-start"
                onClick={() => handleOpenTree(tree)}
              >
                <div className="card h-100">
                  <div className="card-body p-3 p-md-4">
                    <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                      <span className="text-muted small fw-semibold" style={{ fontVariantNumeric: 'tabular-nums' }}>
                        Nr. {tree.number ?? tree.id}
                      </span>
                      <span
                        className={`app-status${
                          nextInspectionStatus.isOverdue
                            ? ' app-status--overdue'
                            : nextInspectionStatus.hasValue
                              ? ''
                              : ' app-status--none'
                        }`}
                        title={nextInspectionStatus.label}
                      >
                        {nextInspectionLabel}
                      </span>
                    </div>
                    <h2 className="h6 mb-1">{tree.species || 'Unbekannte Art'}</h2>
                    <p className="text-muted small mb-0">
                      {tree.crownDiameterMeters
                        ? `Kronendurchmesser ${tree.crownDiameterMeters} m`
                        : 'Keine Angaben'}
                    </p>
                  </div>
                </div>
              </button>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <section>
      <header className="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
        <div>
          <h1 className="app-page-title mb-1">Bäume</h1>
          <p className="text-muted mb-0">Wählen Sie einen Baum, um Details und Kontrollen zu öffnen.</p>
        </div>
        <span className="text-muted small fw-semibold" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {filteredTrees.length} von {trees.length} {trees.length === 1 ? 'Baum' : 'Bäumen'}
        </span>
      </header>

      <div className="row g-2 mb-4">
        <div className="col-12 col-md-6 col-lg-5">
          <input
            type="search"
            className="form-control"
            placeholder="Suche nach Nummer oder Art"
            aria-label="Bäume durchsuchen"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
        </div>
        <div className="col-12 col-md-6 col-lg-4">
          <select
            className="form-select"
            aria-label="Nach Grünfläche filtern"
            value={selectedGreenAreaId}
            onChange={(event) => setSelectedGreenAreaId(event.target.value)}
          >
            <option value="all">Alle Grünflächen</option>
            {greenAreas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {renderContent()}
    </section>
  );
};

export default TreeList;
