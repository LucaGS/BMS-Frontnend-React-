import type { PublicGreenArea, PublicInspection, PublicTree } from '../api';

export const inspection = (overrides: Partial<PublicInspection> = {}): PublicInspection => ({
  performedAt: '2026-06-01T10:00:00Z',
  isSafeForTraffic: true,
  vitality: '1 - Ohne Schadensmerkmale',
  developmentalStage: 'Reifungsphase',
  description: '',
  newInspectionIntervall: 12,
  measures: [],
  findings: [],
  ...overrides,
});

export const tree = (overrides: Partial<PublicTree> = {}): PublicTree => ({
  id: 1,
  number: 1,
  species: 'Linde',
  latitude: 0,
  longitude: 0,
  treeSizeMeters: 18,
  crownDiameterMeters: 9,
  numberOfTrunks: 1,
  trunkDiameter1: 45,
  nextInspection: '2099-06-01T00:00:00Z',
  imageIds: [],
  inspections: [inspection()],
  ...overrides,
});

export const area = (trees: PublicTree[]): PublicGreenArea => ({
  name: 'Kita Sonnenschein',
  latitude: 0,
  longitude: 0,
  generatedAt: '2026-12-17T12:00:00Z',
  expiresAt: '2027-12-17T12:00:00Z',
  trees,
});
