import { useEffect, useMemo, useState } from 'react';
import { API_BASE_URL } from '@/shared/config/appConfig';
import { authFetch } from '@/shared/lib/auth';
import { mapInspectionsFromApi, type Inspection } from '@/entities/inspection';
import type { LastInspectionSummary } from '@/features/trees/components/DueTreeList';

/** Alle Kontrollen des Nutzers, neueste zuerst, plus die letzte Kontrolle je Baum. */
export const useInspections = () => {
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await authFetch(`${API_BASE_URL}/api/Inspections/GetAll`);
        if (!response.ok) {
          throw new Error('Failed to load inspections');
        }
        const data = await response.json();
        if (!active) {
          return;
        }
        const mapped = Array.isArray(data) ? mapInspectionsFromApi(data) : [];
        mapped.sort((a, b) => new Date(b.performedAt).getTime() - new Date(a.performedAt).getTime() || b.id - a.id);
        setInspections(mapped);
      } catch {
        if (active) {
          setError(true);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const lastByTree = useMemo(() => {
    const result: Record<number, LastInspectionSummary> = {};
    inspections.forEach((inspection) => {
      if (!result[inspection.treeId]) {
        result[inspection.treeId] = { performedAt: inspection.performedAt, isSafeForTraffic: inspection.isSafeForTraffic };
      }
    });
    return result;
  }, [inspections]);

  return { inspections, lastByTree, isLoading, error };
};
