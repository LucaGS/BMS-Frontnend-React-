import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '@/shared/config/appConfig';
import { formatCoordinatePairDisplay } from '@/shared/lib/coordinateFormatting';
import AppModal from '@/shared/components/AppModal';
import { authFetch } from '@/shared/lib/auth';
import type { GreenArea } from '@/features/green-areas/types';
import GreenAreaForm from '../forms/GreenAreaForm';
import { translate as t } from '@/shared/i18n';
import { ChevronRightIcon } from '@/shared/ui/icons';

const loadGreenAreas = async (): Promise<GreenArea[]> => {
  try {
    const response = await authFetch(`${API_BASE_URL}/api/GreenAreas/GetAll`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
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
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setIsLoading(true);
    loadGreenAreas()
      .then(setGreenAreas)
      .finally(() => setIsLoading(false));
  }, []);

  const openGreenArea = (greenArea: GreenArea) =>
    navigate(`/green-areas/${greenArea.id}/${greenArea.name}`, {
      state: {
        longitude: greenArea.longitude,
        latitude: greenArea.latitude,
      },
    });

  return (
    <section>
      <div className="card shadow-sm border-0">
        <div className="card-body p-4">
          <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
            <div>
              <h1 className="h4 mb-1">{t('Grünflächen')}</h1>
              <p className="text-muted small mb-0">
                {greenAreas.length === 1 ? t('1 Fläche') : t('{count} Flächen', { count: greenAreas.length })}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-success d-none d-md-inline-block"
              data-tour="green-area-add"
              onClick={() => setShowGreenAreaForm(true)}
            >
              {t('+ Grünfläche hinzufügen')}
            </button>
          </div>

          {showGreenAreaForm && (
            <AppModal title={t('Grünfläche hinzufügen')} onClose={() => setShowGreenAreaForm(false)}>
              <GreenAreaForm
                greenAreas={greenAreas}
                onChange={setGreenAreas}
                onSubmitted={() => setShowGreenAreaForm(false)}
              />
            </AppModal>
          )}

          {isLoading && <div className="text-center text-muted py-4">{t('Grünflächen werden geladen...')}</div>}

          {!isLoading && greenAreas.length === 0 && (
            <div className="text-center text-muted py-4">{t('Keine Grünflächen vorhanden.')}</div>
          )}

          {!isLoading && greenAreas.length > 0 && (
            <ul className="tree-row-list list-unstyled mb-0 green-area-results">
              {greenAreas.map((greenArea) => {
                const coordinates = formatCoordinatePairDisplay(greenArea.latitude, greenArea.longitude);
                return (
                  <li className="tree-row" key={greenArea.id}>
                    <button
                      type="button"
                      className="tree-row__main"
                      data-tour="green-area-card"
                      data-tour-id={greenArea.id}
                      data-tour-name={greenArea.name}
                      onClick={() => openGreenArea(greenArea)}
                    >
                      <span className="tree-row__species">{greenArea.name}</span>
                      {coordinates && <span className="tree-row__meta">{coordinates}</span>}
                    </button>
                    <ChevronRightIcon className="tree-row__chevron" />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="d-md-none app-sticky-primary-bar">
        <button
          type="button"
          className="btn btn-success w-100"
          data-tour="green-area-add"
          onClick={() => setShowGreenAreaForm(true)}
        >
          {t('+ Grünfläche hinzufügen')}
        </button>
      </div>
    </section>
  );
};

export default GreenAreaList;
