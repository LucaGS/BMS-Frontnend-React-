import { describe, expect, it } from 'vitest';
import type { Tree } from '@/features/trees/types';
import { compareByUrgency, getDueCategory } from '../dueTrees';

const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const tree = (id: number, nextInspection: string | null): Tree => ({ id, number: id, greenAreaId: 1, nextInspection });

describe('dueTrees', () => {
  it('categorises trees by next inspection', () => {
    expect(getDueCategory(tree(1, daysFromNow(-3)))).toBe('overdue');
    expect(getDueCategory(tree(2, daysFromNow(10)))).toBe('soon');
    expect(getDueCategory(tree(3, daysFromNow(90)))).toBe('later');
    expect(getDueCategory(tree(4, null))).toBe('never');
    // Backend-Default fuer nie kontrollierte Baeume
    expect(getDueCategory(tree(5, '0001-01-01T00:00:00'))).toBe('never');
  });

  it('sorts the most urgent trees first', () => {
    const trees = [
      tree(1, daysFromNow(90)),
      tree(2, daysFromNow(5)),
      tree(3, null),
      tree(4, daysFromNow(-1)),
      tree(5, daysFromNow(-30)),
    ];
    expect([...trees].sort(compareByUrgency).map((entry) => entry.id)).toEqual([5, 4, 3, 2, 1]);
  });
});
