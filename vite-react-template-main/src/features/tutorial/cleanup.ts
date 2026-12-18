import { API_BASE_URL } from '@/shared/config/appConfig';
import { authFetch } from '@/shared/lib/auth';
import type { TutorialCreated } from './tutorialStore';

export type CleanupTask = 'images' | 'inspections' | 'tree' | 'measure' | 'greenArea';

const readIds = async (url: string): Promise<number[]> => {
  const response = await authFetch(url);
  if (!response.ok) {
    return [];
  }
  const data: unknown = await response.json().catch(() => []);
  if (!Array.isArray(data)) {
    return [];
  }
  return data
    .map((entry) => {
      if (!entry || typeof entry !== 'object') {
        return NaN;
      }
      const { id, imageId } = entry as { id?: unknown; imageId?: unknown };
      return Number(id ?? imageId);
    })
    .filter((id) => Number.isFinite(id));
};

const remove = async (url: string) => {
  const response = await authFetch(url, { method: 'DELETE' });
  // 404: schon weg (z. B. vom Nutzer selbst gelöscht) ist für uns genauso gut.
  if (!response.ok && response.status !== 404) {
    throw new Error(`Löschen fehlgeschlagen: ${url}`);
  }
};

/**
 * Löscht ausschließlich die Beispieldaten, deren IDs die Tour selbst notiert hat.
 * Reihenfolge: Bilder und Kontrollen vor dem Baum, Maßnahme nach der Kontrolle, Grünfläche zuletzt.
 * Die Grünfläche bleibt stehen, falls inzwischen eigene Bäume darin erfasst wurden.
 */
export const deleteTutorialData = async (
  created: TutorialCreated,
  onProgress?: (task: CleanupTask) => void,
): Promise<{ keptGreenArea: boolean }> => {
  const base = API_BASE_URL;

  if (created.treeId != null) {
    onProgress?.('images');
    const imageIds = await readIds(`${base}/api/Images/GetImages/${created.treeId}`);
    for (const imageId of imageIds) {
      await remove(`${base}/api/Images/${imageId}`);
    }

    onProgress?.('inspections');
    const inspectionIds = await readIds(`${base}/api/Inspections/ByTreeId/${created.treeId}`);
    if (created.inspectionId != null && !inspectionIds.includes(created.inspectionId)) {
      inspectionIds.push(created.inspectionId);
    }
    // Ältere Kontrollen lassen sich nicht mehr einzeln löschen; das Löschen des Baums entfernt sie mit.
    for (const inspectionId of inspectionIds) {
      await remove(`${base}/api/Inspections/${inspectionId}`).catch(() => undefined);
    }

    onProgress?.('tree');
    await remove(`${base}/api/Trees/${created.treeId}`);

    try {
      localStorage.removeItem(`bms-inspection-draft-${created.treeId}`);
    } catch {
      // egal
    }
  } else if (created.inspectionId != null) {
    onProgress?.('inspections');
    await remove(`${base}/api/Inspections/${created.inspectionId}`);
  }

  if (created.measureId != null) {
    onProgress?.('measure');
    await remove(`${base}/api/ArboriculturalMeasures/${created.measureId}`);
  }

  let keptGreenArea = false;
  if (created.greenAreaId != null) {
    onProgress?.('greenArea');
    const remainingTrees = await readIds(`${base}/api/Trees/GetByGreenAreaId/${created.greenAreaId}`);
    if (remainingTrees.length === 0) {
      await remove(`${base}/api/GreenAreas/${created.greenAreaId}`);
    } else {
      keptGreenArea = true;
    }
  }

  return { keptGreenArea };
};
