import type { NavigateFunction } from 'react-router-dom';
import type { Tree } from '@/features/trees/types';

/** Öffnet das Baumdetail; mit startInspection direkt das Kontrollformular. */
export const openTree = (navigate: NavigateFunction, tree: Tree, startInspection = false) =>
  navigate(`/trees/${tree.id}`, {
    state: startInspection ? { tree, openInspectionForm: true, treeView: 'inspections' } : { tree },
  });
