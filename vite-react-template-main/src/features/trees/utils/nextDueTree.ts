import type { Tree } from '@/features/trees/types';
import { compareByUrgency, getDueCategory } from './dueTrees';
import { distanceMeters, hasLocation } from '@/shared/lib/geo';

/**
 * Nächster Baum für die Kontrollrunde: fällige Bäume derselben Grünfläche,
 * der nächstgelegene zuerst (sonst der dringendste).
 */
export const findNextDueTree = (trees: Tree[], current: Tree): { tree: Tree; distance: number | null } | null => {
  const candidates = trees.filter(
    (tree) => tree.id !== current.id && tree.greenAreaId === current.greenAreaId && getDueCategory(tree) !== 'later',
  );
  if (candidates.length === 0) {
    return null;
  }
  if (hasLocation(current.latitude, current.longitude)) {
    const located = candidates
      .filter((tree) => hasLocation(tree.latitude, tree.longitude))
      .map((tree) => ({
        tree,
        distance: distanceMeters(current.latitude!, current.longitude!, tree.latitude!, tree.longitude!),
      }))
      .sort((a, b) => a.distance - b.distance);
    if (located.length > 0) {
      return located[0];
    }
  }
  return { tree: [...candidates].sort(compareByUrgency)[0], distance: null };
};

/** Nächstgelegener Baum zu einer Position (für "Baum in meiner Nähe"). */
export const findNearestTrees = (trees: Tree[], latitude: number, longitude: number, limit = 5) =>
  trees
    .filter((tree) => hasLocation(tree.latitude, tree.longitude))
    .map((tree) => ({ tree, distance: distanceMeters(latitude, longitude, tree.latitude!, tree.longitude!) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit);
