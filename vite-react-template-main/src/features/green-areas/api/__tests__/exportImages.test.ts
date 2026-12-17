import { describe, expect, it } from 'vitest';
import { buildTreeMarkers, computeMapViewport } from '../exportImages';
import type { Tree } from '@/features/trees/types';

describe('computeMapViewport', () => {
  it('wählt für eng beieinander stehende Bäume eine hohe Zoomstufe', () => {
    const viewport = computeMapViewport([
      { latitude: 49.659, longitude: 9.9962 },
      { latitude: 49.6595, longitude: 9.9971 },
    ]);
    expect(viewport?.zoom).toBeGreaterThanOrEqual(17);
  });

  it('zoomt heraus, wenn die Bäume weit verteilt sind', () => {
    const near = computeMapViewport([
      { latitude: 49.659, longitude: 9.9962 },
      { latitude: 49.6595, longitude: 9.9971 },
    ]);
    const far = computeMapViewport([
      { latitude: 49.659, longitude: 9.9962 },
      { latitude: 49.75, longitude: 10.2 },
    ]);
    expect(far!.zoom).toBeLessThan(near!.zoom);
  });

  it('liefert ohne Koordinaten keine Karte', () => {
    expect(computeMapViewport([])).toBeNull();
  });
});

describe('buildTreeMarkers', () => {
  it('überspringt Bäume ohne gültige Koordinaten', () => {
    const trees = [
      { id: 1, greenAreaId: 1, number: 1, latitude: 49.6, longitude: 9.9 },
      { id: 2, greenAreaId: 1, number: 2, latitude: 0, longitude: 0 },
    ] as Tree[];
    expect(buildTreeMarkers(trees.map((tree) => ({ tree }))).map((marker) => marker.label)).toEqual(['1']);
  });
});
