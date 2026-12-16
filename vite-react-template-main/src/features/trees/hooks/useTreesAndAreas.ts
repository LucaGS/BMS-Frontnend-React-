import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '@/shared/config/appConfig';
import { mapTreesFromApi, type Tree } from '@/features/trees/types';
import type { GreenArea } from '@/features/green-areas/types';
import { authFetch } from '@/shared/lib/auth';
import { translate as t } from '@/shared/i18n';

/** Lädt alle Bäume und Grünflächen des Nutzers (für Listen, Fälligkeiten und Startseite). */
export const useTreesAndAreas = () => {
  const [trees, setTrees] = useState<Tree[]>([]);
  const [greenAreas, setGreenAreas] = useState<GreenArea[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadIndex, setReloadIndex] = useState(0);

  useEffect(() => {
    let isActive = true;
    const fetchData = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const [treesResponse, greenAreasResponse] = await Promise.all([
          authFetch(`${API_BASE_URL}/api/Trees/GetAll`),
          authFetch(`${API_BASE_URL}/api/GreenAreas/GetAll`),
        ]);
        if (!treesResponse.ok) {
          throw new Error('Failed to fetch trees');
        }
        const treesData = await treesResponse.json();
        const greenAreasData = greenAreasResponse.ok ? await greenAreasResponse.json() : [];
        if (!isActive) {
          return;
        }
        setTrees(Array.isArray(treesData) ? mapTreesFromApi(treesData) : []);
        setGreenAreas(Array.isArray(greenAreasData) ? greenAreasData : []);
      } catch (fetchError) {
        console.error('Error fetching trees:', fetchError);
        if (isActive) {
          setError(t('Bäume konnten nicht geladen werden.'));
        }
      } finally {
        if (isActive) {
          setIsLoading(false);
        }
      }
    };
    void fetchData();
    return () => {
      isActive = false;
    };
  }, [reloadIndex]);

  const reload = useCallback(() => setReloadIndex((current) => current + 1), []);

  return { trees, greenAreas, isLoading, error, reload };
};
