import { normalizeVitality, type ApiInspection, type Inspection } from './model';

export const mapInspectionFromApi = (inspection: ApiInspection): Inspection => ({
  id: inspection.id,
  treeId: inspection.treeId,
  performedAt: inspection.performedAt ?? (inspection as any).date ?? '',
  isSafeForTraffic:
    typeof inspection.isSafeForTraffic === 'boolean'
      ? inspection.isSafeForTraffic
      : Boolean((inspection as any).trafficSafe),
  userId: inspection.userId ?? null,
  newInspectionIntervall: inspection.newInspectionIntervall ?? 0,
  developmentalStage: inspection.developmentalStage ?? '',
  vitality: normalizeVitality(inspection.vitality),
  description: inspection.description ?? '',
  measureDeadline: inspection.measureDeadline ?? '',
  arboriculturalMeasureIds: Array.isArray(inspection.arboriculturalMeasureIds)
    ? inspection.arboriculturalMeasureIds
    : Array.isArray(inspection.arboriculturalMeasures)
      ? inspection.arboriculturalMeasures.map((measure) => measure.id)
      : [],
  measures: Array.isArray(inspection.arboriculturalMeasures)
    ? inspection.arboriculturalMeasures.map((measure) => ({ id: measure.id, name: measure.measureName ?? '' }))
    : [],
});

export const mapInspectionsFromApi = (inspections: ApiInspection[]): Inspection[] =>
  inspections.map(mapInspectionFromApi);
