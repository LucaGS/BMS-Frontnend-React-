import type { NavigateFunction } from 'react-router-dom';
import type { Tree } from '@/features/trees/types';

export const inspectionPathFor = (treeId: number) => `/trees/${treeId}/inspection`;

/** Öffnet das Baumdetail; mit startInspection direkt die Kontrollseite. */
export const openTree = (navigate: NavigateFunction, tree: Tree, startInspection = false) =>
  startInspection
    ? navigate(inspectionPathFor(tree.id), { state: { tree } })
    : navigate(`/trees/${tree.id}`, { state: { tree } });
