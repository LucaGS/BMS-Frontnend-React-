import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '@/shared/config/appConfig';
import type { GreenArea } from '@/features/green-areas/types';
import GreenAreaForm from '../forms/GreenAreaForm';

const loadGreenAreas = async (): Promise<GreenArea[]> => {
  try {
    const response = await fetch(`${API_BASE_URL}/api/GreenAreas/GetAll`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `bearer ${localStorage.getItem('token') || ''}`,
      },
    });
    if (!response || !response.ok) {
      throw new Error('Failed to fetch green areas');
    }
    return response.json();
  } catch (error) {
    console.error('Error fetching green areas:', error);
    return Promise.resolve([]);
  }
};

const GreenAreaList: React.FC = () => {
  const navigate = useNavigate();
  const [showGreenAreaForm, setShowGreenAreaForm] = useState(false);
  const [greenAreas, setGreenAreas] = useState<GreenArea[]>([]);

  useEffect(() => {
    loadGreenAreas().then(setGreenAreas);
  }, []);

  return (
    <section>
      <header className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
        <div>
          <h1 className="app-page-title mb-1">Grünflächen</h1>
          <p className="text-muted mb-0">Alle verwalteten Grünflächen in Ihrem Bestand.</p>
        </div>
        <button
          type="button"
          className={`btn ${showGreenAreaForm ? 'btn-outline-secondary' : 'btn-success'}`}
          onClick={() => setShowGreenAreaForm((prev) => !prev)}
        >
          {showGreenAreaForm ? 'Formular verbergen' : 'Grünfläche hinzufügen'}
        </button>
      </header>

      {showGreenAreaForm && (
        <div className="card mb-4">
          <div className="card-body p-4">
            <GreenAreaForm greenAreas={greenAreas} onChange={setGreenAreas} />
          </div>
        </div>
      )}

      {greenAreas.length === 0 && (
        <div className="card">
          <div className="card-body p-5 text-center text-muted">
            Noch keine Grünflächen vorhanden. Legen Sie oben Ihre erste Fläche an.
          </div>
        </div>
      )}

      {greenAreas.length > 0 && (
        <div className="row row-cols-1 row-cols-md-2 row-cols-xl-3 g-3">
          {greenAreas.map((greenArea) => (
            <div className="col" key={greenArea.id}>
              <button
                type="button"
                className="click-card w-100 text-start"
                onClick={() =>
                  navigate(`/green-areas/${greenArea.id}/${greenArea.name}`, {
                    state: {
                      longitude: greenArea.longitude,
                      latitude: greenArea.latitude,
                    },
                  })
                }
              >
                <div className="card h-100">
                  <div className="card-body p-3 p-md-4 d-flex align-items-center gap-3">
                    <div className="flex-grow-1 min-w-0">
                      <h2 className="h6 mb-1 text-truncate">{greenArea.name}</h2>
                      <span className="text-muted small" style={{ fontVariantNumeric: 'tabular-nums' }}>
                        {greenArea.latitude.toFixed(3)}, {greenArea.longitude.toFixed(3)}
                      </span>
                    </div>
                    <span className="text-muted fs-4 lh-1" aria-hidden="true">›</span>
                  </div>
                </div>
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export default GreenAreaList;
