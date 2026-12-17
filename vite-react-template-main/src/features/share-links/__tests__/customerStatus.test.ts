import { describe, expect, it } from 'vitest';
import { compareTreesForCustomer, getCustomerStatus, summarizeArea } from '../customerStatus';
import { getFindingLabel, describeVitality } from '../findingLabels';
import { buildShareUrl } from '../api';
import { area, inspection, tree } from './fixtures';

const NOW = Date.parse('2026-12-17T12:00:00Z');

describe('customer status', () => {
  it('rates trees from the latest inspection', () => {
    expect(getCustomerStatus(tree(), NOW).status).toBe('ok');
    expect(getCustomerStatus(tree({ inspections: [] }), NOW).status).toBe('pending');
    expect(getCustomerStatus(tree({ inspections: [inspection({ isSafeForTraffic: false })] }), NOW).status).toBe('action');
    expect(
      getCustomerStatus(tree({ inspections: [inspection({ measures: [{ name: 'Totholz entfernen', description: '' }] })] }), NOW),
    ).toMatchObject({ status: 'attention', hasMeasures: true });
    expect(getCustomerStatus(tree({ nextInspection: '2026-01-01T00:00:00Z' }), NOW)).toMatchObject({
      status: 'attention',
      isOverdue: true,
    });
  });

  it('only uses the newest inspection', () => {
    const recovered = tree({ inspections: [inspection(), inspection({ isSafeForTraffic: false, performedAt: '2025-01-01T00:00:00Z' })] });
    expect(getCustomerStatus(recovered, NOW).status).toBe('ok');
  });

  it('sorts urgent trees first and summarizes the area', () => {
    const ok = tree({ id: 1, number: 1 });
    const unsafe = tree({ id: 2, number: 5, inspections: [inspection({ isSafeForTraffic: false })] });
    const pending = tree({ id: 3, number: 2, inspections: [], nextInspection: null });
    const sorted = [ok, pending, unsafe].sort((a, b) => compareTreesForCustomer(a, b, NOW));
    expect(sorted.map((t) => t.number)).toEqual([5, 2, 1]);

    const summary = summarizeArea(area([ok, unsafe, pending]), NOW);
    expect(summary.counts).toEqual({ action: 1, attention: 0, pending: 1, ok: 1 });
    expect(summary.nextInspection).toBe('2099-06-01T00:00:00Z');
    expect(summary.lastInspection).toBe('2026-06-01T10:00:00Z');
  });

  it('maps finding keys and vitality to readable text', () => {
    expect(getFindingLabel({ section: 'crown', key: 'deadwood' })).toBe('Totholz');
    expect(getFindingLabel({ section: 'stemBase', key: 'somethingNew' })).toBe('Something New');
    expect(describeVitality('2 - Schwach geschädigt, kränkelnd')).toBe('Schwach geschädigt, kränkelnd');
  });

  it('builds the public link', () => {
    expect(buildShareUrl('abc_DEF-1', 'https://bms.example')).toBe('https://bms.example/freigabe/abc_DEF-1');
  });
});
