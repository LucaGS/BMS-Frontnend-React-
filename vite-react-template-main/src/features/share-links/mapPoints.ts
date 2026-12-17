import { hasValidCoordinates } from '@/shared/maps/leafletUtils';
import type { PublicTree } from './api';

/** Bäume, die weiter als das von der Fläche entfernt stehen, sind fast sicher Tippfehler (z. B. vertauschte Koordinaten). */
export const MAX_DISTANCE_KM = 25;

const toRad = (deg: number) => (deg * Math.PI) / 180;

export const distanceKm = (a: [number, number], b: [number, number]) => {
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};

const median = (values: number[]) => {
  const sorted = [...values].sort((x, y) => x - y);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/**
 * Bäume, die auf dem Lageplan sinnvoll gezeigt werden können.
 * Bezugspunkt ist der Mittelpunkt der Grünfläche, sonst der Median aller Baumpositionen.
 */
export const getMappableTrees = (trees: PublicTree[], areaCenter: [number, number] | null): PublicTree[] => {
  const located = trees.filter((tree) => hasValidCoordinates(tree.latitude, tree.longitude, { allowZero: false }));
  if (located.length === 0) {
    return [];
  }
  const reference: [number, number] =
    areaCenter && hasValidCoordinates(areaCenter[0], areaCenter[1], { allowZero: false })
      ? areaCenter
      : [median(located.map((tree) => tree.latitude)), median(located.map((tree) => tree.longitude))];
  return located.filter((tree) => distanceKm(reference, [tree.latitude, tree.longitude]) <= MAX_DISTANCE_KM);
};
