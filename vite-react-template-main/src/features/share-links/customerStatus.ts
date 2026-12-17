import type { PublicGreenArea, PublicTree } from './api';

/**
 * Zustand eines Baums aus Sicht des Kunden, in absteigender Dringlichkeit.
 * - action: letzte Kontrolle "nicht verkehrssicher"
 * - attention: Maßnahmen empfohlen oder Kontrolle überfällig
 * - pending: noch nie kontrolliert
 * - ok: verkehrssicher, nichts zu tun
 */
export type CustomerStatus = 'action' | 'attention' | 'pending' | 'ok';

export type CustomerStatusDetail = {
  status: CustomerStatus;
  isOverdue: boolean;
  hasMeasures: boolean;
};

const rank: Record<CustomerStatus, number> = { action: 0, attention: 1, pending: 2, ok: 3 };

export const isOverdue = (nextInspection: string | null, now = Date.now()) => {
  if (!nextInspection) {
    return false;
  }
  const time = new Date(nextInspection).getTime();
  return !Number.isNaN(time) && time < now;
};

export const getCustomerStatus = (tree: PublicTree, now = Date.now()): CustomerStatusDetail => {
  const latest = tree.inspections[0];
  const overdue = isOverdue(tree.nextInspection, now);
  const hasMeasures = Boolean(latest && latest.measures.length > 0);

  if (!latest) {
    return { status: 'pending', isOverdue: overdue, hasMeasures: false };
  }
  if (!latest.isSafeForTraffic) {
    return { status: 'action', isOverdue: overdue, hasMeasures };
  }
  if (overdue || hasMeasures) {
    return { status: 'attention', isOverdue: overdue, hasMeasures };
  }
  return { status: 'ok', isOverdue: false, hasMeasures: false };
};

export const compareTreesForCustomer = (a: PublicTree, b: PublicTree, now = Date.now()) => {
  const diff = rank[getCustomerStatus(a, now).status] - rank[getCustomerStatus(b, now).status];
  return diff !== 0 ? diff : a.number - b.number;
};

export type AreaSummary = {
  total: number;
  counts: Record<CustomerStatus, number>;
  /** Nächster geplanter Kontrolltermin in der Zukunft. */
  nextInspection: string | null;
  lastInspection: string | null;
};

export const summarizeArea = (area: Pick<PublicGreenArea, 'trees'>, now = Date.now()): AreaSummary => {
  const counts: Record<CustomerStatus, number> = { action: 0, attention: 0, pending: 0, ok: 0 };
  let nextInspection: string | null = null;
  let lastInspection: string | null = null;

  for (const tree of area.trees) {
    counts[getCustomerStatus(tree, now).status] += 1;
    if (tree.nextInspection && !isOverdue(tree.nextInspection, now)) {
      if (!nextInspection || new Date(tree.nextInspection) < new Date(nextInspection)) {
        nextInspection = tree.nextInspection;
      }
    }
    const latest = tree.inspections[0];
    if (latest && (!lastInspection || new Date(latest.performedAt) > new Date(lastInspection))) {
      lastInspection = latest.performedAt;
    }
  }

  return { total: area.trees.length, counts, nextInspection, lastInspection };
};
