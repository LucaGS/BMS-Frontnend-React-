import type { Tree } from '@/features/trees/types';
import { getNextInspectionStatus } from './nextInspection';

/** Ab wie vielen Tagen vor dem Termin ein Baum als "bald fällig" gilt. */
export const DUE_SOON_DAYS = 30;

export type DueCategory = 'overdue' | 'never' | 'soon' | 'later';

export const getDueCategory = (tree: Pick<Tree, 'nextInspection'>): DueCategory => {
  const status = getNextInspectionStatus(tree.nextInspection);
  if (!status.hasValue || status.daysDifference === null) {
    return 'never';
  }
  if (status.isOverdue) {
    return 'overdue';
  }
  return status.daysDifference <= DUE_SOON_DAYS ? 'soon' : 'later';
};

/** Überfällig, noch nie kontrolliert oder in den nächsten 30 Tagen fällig. */
export const isDueSoonOrOverdue = (tree: Pick<Tree, 'nextInspection'>) => getDueCategory(tree) !== 'later';

const categoryRank: Record<DueCategory, number> = { overdue: 0, never: 1, soon: 2, later: 3 };

const dueTime = (tree: Pick<Tree, 'nextInspection'>) => {
  const status = getNextInspectionStatus(tree.nextInspection);
  return status.parsedDate ? status.parsedDate.getTime() : Number.POSITIVE_INFINITY;
};

/** Dringendste zuerst: Überfällige (älteste zuerst), nie kontrollierte, dann nach Termin. */
export const compareByUrgency = (a: Tree, b: Tree) => {
  const rankDiff = categoryRank[getDueCategory(a)] - categoryRank[getDueCategory(b)];
  if (rankDiff !== 0) {
    return rankDiff;
  }
  const timeDiff = dueTime(a) - dueTime(b);
  if (timeDiff !== 0 && Number.isFinite(timeDiff)) {
    return timeDiff;
  }
  return (a.number ?? a.id) - (b.number ?? b.id);
};

export const compareByNumber = (a: Tree, b: Tree) => (a.number ?? a.id) - (b.number ?? b.id);
