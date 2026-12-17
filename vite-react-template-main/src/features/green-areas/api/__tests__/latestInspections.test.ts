import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tree } from '@/features/trees/types';

const authFetch = vi.fn();
vi.mock('@/shared/lib/auth', () => ({ authFetch: (...args: unknown[]) => authFetch(...args) }));

import { fetchLatestInspectionsForArea } from '../latestInspections';

const jsonResponse = (body: unknown, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

const trees: Tree[] = [
  { id: 1, greenAreaId: 7, number: 1, lastInspectionId: 11 },
  { id: 2, greenAreaId: 7, number: 2, lastInspectionId: null },
  { id: 3, greenAreaId: 7, number: 3, lastInspectionId: 33 },
];

const inspection = (id: number, treeId: number) => ({
  id,
  treeId,
  performedAt: '2026-05-01T00:00:00Z',
  isSafeForTraffic: true,
  arboriculturalMeasures: [{ id: 1, measureName: 'Totholz', description: '' }],
});

describe('fetchLatestInspectionsForArea', () => {
  beforeEach(() => authFetch.mockReset());

  it('lädt alle Kontrollen mit einer einzigen Anfrage', async () => {
    authFetch.mockResolvedValueOnce(jsonResponse([inspection(11, 1), inspection(33, 3)]));

    const result = await fetchLatestInspectionsForArea('7', trees);

    expect(authFetch).toHaveBeenCalledTimes(1);
    expect(String(authFetch.mock.calls[0][0])).toContain('/api/Inspections/LatestByGreenAreaId/7');
    expect(result.failedTreeIds).toEqual([]);
    expect(result.lookup[1]?.id).toBe(11);
    expect(result.lookup[2]).toBeNull();
    expect(result.lookup[3]?.arboriculturalMeasures?.[0].measureName).toBe('Totholz');
  });

  it('fällt bei älterem Backend auf Einzelanfragen zurück und meldet Fehler', async () => {
    authFetch
      .mockResolvedValueOnce(jsonResponse(null, 404))
      .mockResolvedValueOnce(jsonResponse(inspection(11, 1)))
      .mockResolvedValueOnce(jsonResponse(null, 500));

    const result = await fetchLatestInspectionsForArea('7', trees);

    expect(authFetch).toHaveBeenCalledTimes(3);
    expect(result.lookup[1]?.id).toBe(11);
    expect(result.failedTreeIds).toEqual([3]);
  });
});
