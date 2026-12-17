import { API_BASE_URL } from '@/shared/config/appConfig';
import { authFetch } from '@/shared/lib/auth';
import { mapInspectionFromApi } from '@/features/inspections';
import { mapMeasuresFromApi } from '@/entities/arboriculturalMeasure';
import type { Tree } from '@/features/trees/types';
import type { LastInspectionDetail } from '../components/GreenAreaPdfDocument';

export type LatestInspectionsResult = {
  lookup: Record<number, LastInspectionDetail | null>;
  /** Bäume mit Kontrolle, deren Daten nicht geladen werden konnten. */
  failedTreeIds: number[];
};

/** Maximal parallele Einzelanfragen im Fallback, damit das Backend nicht geflutet wird. */
const FALLBACK_CONCURRENCY = 6;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const mapInspectionDetailFromApi = (data: any): LastInspectionDetail => ({
  ...mapInspectionFromApi(data),
  crownInspection: data.crownInspection ?? data.crown ?? null,
  trunkInspection: data.trunkInspection ?? data.trunk ?? null,
  stemBaseInspection: data.stemBaseInspection ?? data.stemBase ?? data.root ?? null,
  arboriculturalMeasures: Array.isArray(data.arboriculturalMeasures)
    ? mapMeasuresFromApi(data.arboriculturalMeasures)
    : null,
});

const runWithConcurrency = async <T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>) => {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await worker(items[index]);
    }
  });
  await Promise.all(runners);
  return results;
};

const fetchPerTree = async (trees: Tree[]): Promise<LatestInspectionsResult> => {
  const lookup: Record<number, LastInspectionDetail | null> = {};
  const failedTreeIds: number[] = [];

  await runWithConcurrency(trees, FALLBACK_CONCURRENCY, async (tree) => {
    if (!tree.lastInspectionId) {
      lookup[tree.id] = null;
      return;
    }
    try {
      const response = await authFetch(`${API_BASE_URL}/api/Inspections/${tree.lastInspectionId}`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      lookup[tree.id] = mapInspectionDetailFromApi(await response.json());
    } catch (error) {
      console.error(`Error fetching last inspection for tree ${tree.id}:`, error);
      lookup[tree.id] = null;
      failedTreeIds.push(tree.id);
    }
  });

  return { lookup, failedTreeIds };
};

/**
 * Lädt die letzte Kontrolle aller Bäume einer Grünfläche.
 * Bevorzugt den Sammel-Endpunkt (eine Anfrage); fällt bei älteren Backends auf
 * begrenzt parallele Einzelanfragen zurück.
 */
export const fetchLatestInspectionsForArea = async (
  greenAreaId: string | number | undefined,
  trees: Tree[],
): Promise<LatestInspectionsResult> => {
  if (trees.length === 0) {
    return { lookup: {}, failedTreeIds: [] };
  }

  if (greenAreaId !== undefined && greenAreaId !== '') {
    try {
      const response = await authFetch(`${API_BASE_URL}/api/Inspections/LatestByGreenAreaId/${greenAreaId}`);
      if (response.ok) {
        const data = await response.json();
        const byId = new Map<number, LastInspectionDetail>();
        if (Array.isArray(data)) {
          data.forEach((item) => {
            const detail = mapInspectionDetailFromApi(item);
            byId.set(detail.id, detail);
          });
        }

        const lookup: Record<number, LastInspectionDetail | null> = {};
        const missing: Tree[] = [];
        trees.forEach((tree) => {
          if (!tree.lastInspectionId) {
            lookup[tree.id] = null;
            return;
          }
          const detail = byId.get(tree.lastInspectionId);
          if (detail) {
            lookup[tree.id] = detail;
          } else {
            missing.push(tree);
          }
        });

        // Z. B. Kontrolle wurde gerade erst angelegt: nur diese einzeln nachladen.
        if (missing.length === 0) {
          return { lookup, failedTreeIds: [] };
        }
        const rest = await fetchPerTree(missing);
        return {
          lookup: { ...lookup, ...rest.lookup },
          failedTreeIds: rest.failedTreeIds,
        };
      }
      if (response.status !== 404 && response.status !== 405) {
        console.warn(`Latest inspections endpoint returned ${response.status}, falling back to per-tree requests.`);
      }
    } catch (error) {
      console.warn('Latest inspections endpoint failed, falling back to per-tree requests.', error);
    }
  }

  return fetchPerTree(trees);
};
