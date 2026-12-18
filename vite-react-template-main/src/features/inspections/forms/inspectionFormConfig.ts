import { DEFAULT_VITALITY_OPTION, type VitalityOption } from '@/entities/inspection';

type StringKeys<T> = Extract<keyof T, string>;
type DescriptionKey<T> = T extends Record<string, unknown> ? `${StringKeys<T>}Description` : never;
type ToggleableKey<T> = Exclude<keyof T, 'notes' | DescriptionKey<T>>;

export type ToggleField<T extends { notes: string }> = { key: ToggleableKey<T>; label: string };

type CrownInspectionFlags = {
  abioticDisturbance: boolean;
  dying: boolean;
  overloadedBranchOrCrown: boolean;
  branchBreak: boolean;
  branchBreakWound: boolean;
  pruningWound: boolean;
  exudation: boolean;
  treeInGroup: boolean;
  treeIsDead: boolean;
  foreignVegetation: boolean;
  bioticDisturbance: boolean;
  lightningDamage: boolean;
  deformed: boolean;
  compressionFork: boolean;
  dryBranches: boolean;
  includedBark: boolean;
  oneSidedCrown: boolean;
  foreignObject: boolean;
  topped: boolean;
  habitatStructure: boolean;
  resinFlow: boolean;
  cavity: boolean;
  competingBranch: boolean;
  competingTree: boolean;
  canker: boolean;
  crownSecured: boolean;
  longitudinalCrack: boolean;
  clearanceProfile2_50m: boolean;
  clearanceProfile4_50m: boolean;
  burl: boolean;
  openDecay: boolean;
  withoutLeaderShoot: boolean;
  fungalFruitingBody: boolean;
  rubbingBranches: boolean;
  slimeFlux: boolean;
  secondaryCrowns: boolean;
  woodpeckerHole: boolean;
  compressionDamage: boolean;
  torsionCrack: boolean;
  deadwood: boolean;
  widowmakerBranch: boolean;
  unfavorableCrownDevelopment: boolean;
  graftPoint: boolean;
  utilityLineConflict: boolean;
  topDieback: boolean;
  wound: boolean;
  woundWithCallusRidge: boolean;
  woundCallusClosed: boolean;
  tensionFork: boolean;
  forkedCrown: boolean;
  forkCrack: boolean;
};

type TrunkInspectionFlags = {
  abioticDisturbance: boolean;
  branchBreakWound: boolean;
  pruningWound: boolean;
  exudation: boolean;
  treeRemoved: boolean;
  bulgeOrSwelling: boolean;
  foreignVegetation: boolean;
  bioticDisturbance: boolean;
  lightningDamage: boolean;
  leavesBrokenOff: boolean;
  deformed: boolean;
  spiralGrain: boolean;
  compressionFork: boolean;
  includedBark: boolean;
  foreignObject: boolean;
  topped: boolean;
  habitatStructures: boolean;
  resinFlow: boolean;
  cavity: boolean;
  canker: boolean;
  longitudinalCrack: boolean;
  mowingDamage: boolean;
  burl: boolean;
  openDecay: boolean;
  fungalFruitingBody: boolean;
  leaning: boolean;
  slimeFlux: boolean;
  secondaryRadialGrowthMissing: boolean;
  woodpeckerHole: boolean;
  compressionDamage: boolean;
  torsionCrack: boolean;
  deadwood: boolean;
  widowmakerBranch: boolean;
  graftPoint: boolean;
  supplyShadow: boolean;
  wobbles: boolean;
  wound: boolean;
  woundCallusRidge: boolean;
  woundCallusClosed: boolean;
  tensionFork: boolean;
  forkedTrunk: boolean;
  forkCrack: boolean;
};

type StemBaseInspectionFlags = {
  excavation: boolean;
  adventitiousRootFormation: boolean;
  exudation: boolean;
  structuresAtStemBase: boolean;
  structuresNearTree: boolean;
  bulgeOrSwelling: boolean;
  foreignVegetation: boolean;
  boreDust: boolean;
  bottleneck: boolean;
  foreignObject: boolean;
  habitatStructures: boolean;
  treeOnSlope: boolean;
  resinFlow: boolean;
  cavity: boolean;
  canker: boolean;
  openDecay: boolean;
  fungalFruitingBody: boolean;
  slimeFlux: boolean;
  stemBaseThickened: boolean;
  compressionDamage: boolean;
  overfilled: boolean;
  graftPoint: boolean;
  girdlingRoot: boolean;
  rootDamage: boolean;
};

type WithDescriptions<T extends Record<string, boolean>> = T & {
  [K in StringKeys<T> as `${K}Description`]: string;
};

export type CrownInspectionState = { notes: string } & WithDescriptions<CrownInspectionFlags>;
export type TrunkInspectionState = { notes: string } & WithDescriptions<TrunkInspectionFlags>;
export type StemBaseInspectionState = { notes: string } & WithDescriptions<StemBaseInspectionFlags>;

const createInitialWithDescriptions = <T extends Record<string, boolean>>(flags: T): WithDescriptions<T> => {
  const descriptions = {} as { [K in StringKeys<T> as `${K}Description`]: string };
  (Object.keys(flags) as Array<StringKeys<T>>).forEach((key) => {
    (descriptions as Record<string, string>)[`${key}Description`] = '';
  });

  return {
    ...flags,
    ...descriptions,
  } as WithDescriptions<T>;
};

const CROWN_FLAGS: CrownInspectionFlags = {
  abioticDisturbance: false,
  dying: false,
  overloadedBranchOrCrown: false,
  branchBreak: false,
  branchBreakWound: false,
  pruningWound: false,
  exudation: false,
  treeInGroup: false,
  treeIsDead: false,
  foreignVegetation: false,
  bioticDisturbance: false,
  lightningDamage: false,
  deformed: false,
  compressionFork: false,
  dryBranches: false,
  includedBark: false,
  oneSidedCrown: false,
  foreignObject: false,
  topped: false,
  habitatStructure: false,
  resinFlow: false,
  cavity: false,
  competingBranch: false,
  competingTree: false,
  canker: false,
  crownSecured: false,
  longitudinalCrack: false,
  clearanceProfile2_50m: false,
  clearanceProfile4_50m: false,
  burl: false,
  openDecay: false,
  withoutLeaderShoot: false,
  fungalFruitingBody: false,
  rubbingBranches: false,
  slimeFlux: false,
  secondaryCrowns: false,
  woodpeckerHole: false,
  compressionDamage: false,
  torsionCrack: false,
  deadwood: false,
  widowmakerBranch: false,
  unfavorableCrownDevelopment: false,
  graftPoint: false,
  utilityLineConflict: false,
  topDieback: false,
  wound: false,
  woundWithCallusRidge: false,
  woundCallusClosed: false,
  tensionFork: false,
  forkedCrown: false,
  forkCrack: false,
};

const TRUNK_FLAGS: TrunkInspectionFlags = {
  abioticDisturbance: false,
  branchBreakWound: false,
  pruningWound: false,
  exudation: false,
  treeRemoved: false,
  bulgeOrSwelling: false,
  foreignVegetation: false,
  bioticDisturbance: false,
  lightningDamage: false,
  leavesBrokenOff: false,
  deformed: false,
  spiralGrain: false,
  compressionFork: false,
  includedBark: false,
  foreignObject: false,
  topped: false,
  habitatStructures: false,
  resinFlow: false,
  cavity: false,
  canker: false,
  longitudinalCrack: false,
  mowingDamage: false,
  burl: false,
  openDecay: false,
  fungalFruitingBody: false,
  leaning: false,
  slimeFlux: false,
  secondaryRadialGrowthMissing: false,
  woodpeckerHole: false,
  compressionDamage: false,
  torsionCrack: false,
  deadwood: false,
  widowmakerBranch: false,
  graftPoint: false,
  supplyShadow: false,
  wobbles: false,
  wound: false,
  woundCallusRidge: false,
  woundCallusClosed: false,
  tensionFork: false,
  forkedTrunk: false,
  forkCrack: false,
};

const STEM_BASE_FLAGS: StemBaseInspectionFlags = {
  excavation: false,
  adventitiousRootFormation: false,
  exudation: false,
  structuresAtStemBase: false,
  structuresNearTree: false,
  bulgeOrSwelling: false,
  foreignVegetation: false,
  boreDust: false,
  bottleneck: false,
  foreignObject: false,
  habitatStructures: false,
  treeOnSlope: false,
  resinFlow: false,
  cavity: false,
  canker: false,
  openDecay: false,
  fungalFruitingBody: false,
  slimeFlux: false,
  stemBaseThickened: false,
  compressionDamage: false,
  overfilled: false,
  graftPoint: false,
  girdlingRoot: false,
  rootDamage: false,
};

export type FormFields = {
  performedAt: string;
  /** Bewusst ohne Vorgabe: null = noch nicht entschieden. */
  isSafeForTraffic: boolean | null;
  newInspectionIntervall: number;
  developmentalStage: string;
  vitality: VitalityOption;
  description: string;
  measureDeadline: string;
};

export type OpenSectionsState = { crown: boolean; trunk: boolean; stemBase: boolean };

export const crownCheckboxes: ToggleField<CrownInspectionState>[] = [
  { key: 'abioticDisturbance', label: 'Abiotische Störung' },
  { key: 'dying', label: 'Absterbend' },
  { key: 'overloadedBranchOrCrown', label: 'Überlastete Krone/Ast' },
  { key: 'branchBreak', label: 'Astbruch' },
  { key: 'branchBreakWound', label: 'Astbruchwunde' },
  { key: 'pruningWound', label: 'Schnittwunde' },
  { key: 'exudation', label: 'Exsudation' },
  { key: 'treeInGroup', label: 'Baum in Gruppe' },
  { key: 'treeIsDead', label: 'Baum tot' },
  { key: 'foreignVegetation', label: 'Fremdbewuchs' },
  { key: 'bioticDisturbance', label: 'Biotische Störung' },
  { key: 'lightningDamage', label: 'Blitzschaden' },
  { key: 'deformed', label: 'Verformt' },
  { key: 'compressionFork', label: 'Druckzwiesel' },
  { key: 'dryBranches', label: 'Trockenäste' },
  { key: 'includedBark', label: 'Eingewachsene Rinde' },
  { key: 'oneSidedCrown', label: 'Einseitige Krone' },
  { key: 'foreignObject', label: 'Fremdkörper' },
  { key: 'topped', label: 'Kappung' },
  { key: 'habitatStructure', label: 'Habitatstruktur' },
  { key: 'resinFlow', label: 'Harzfluss' },
  { key: 'cavity', label: 'Höhlung' },
  { key: 'competingBranch', label: 'Konkurrenzast'},
  { key: 'competingTree', label: 'Konkurrenzbaum' },
  { key: 'canker', label: 'Krebs' },
  { key: 'crownSecured', label: 'Krone gesichert' },
  { key: 'longitudinalCrack', label: 'Längsriss' },
  { key: 'clearanceProfile2_50m', label: 'Lichtraumprofil 2,50 m' },
  { key: 'clearanceProfile4_50m', label: 'Lichtraumprofil 4,50 m' },
  { key: 'burl', label: 'Maserknolle/Burl' },
  { key: 'openDecay', label: 'Offene Fäule' },
  { key: 'withoutLeaderShoot', label: 'Ohne Leittrieb' },
  { key: 'fungalFruitingBody', label: 'Fruchtkörper' },
  { key: 'rubbingBranches', label: 'Reibende Äste' },
  { key: 'slimeFlux', label: 'Schleimfluss' },
  { key: 'secondaryCrowns', label: 'Sekundärkronen' },
  { key: 'woodpeckerHole', label: 'Spechthöhle' },
  { key: 'compressionDamage', label: 'Druckschäden' },
  { key: 'torsionCrack', label: 'Torsionsriss' },
  { key: 'deadwood', label: 'Totholz' },
  { key: 'widowmakerBranch', label: 'Störerast/Widowmaker' },
  { key: 'unfavorableCrownDevelopment', label: 'Ungünstige Kronenentwicklung' },
  { key: 'graftPoint', label: 'Veredlungsstelle' },
  { key: 'utilityLineConflict', label: 'Konflikt mit Leitung' },
  { key: 'topDieback', label: 'Spitzendürre' },
  { key: 'wound', label: 'Wunde' },
  { key: 'woundWithCallusRidge', label: 'Wunde mit Kallusrand' },
  { key: 'woundCallusClosed', label: 'Wunde geschlossen' },
  { key: 'tensionFork', label: 'Zugzwiesel' },
  { key: 'forkedCrown', label: 'Gabelkrone' },
  { key: 'forkCrack', label: 'Zwieselriss' },
];

export const trunkCheckboxes: ToggleField<TrunkInspectionState>[] = [
  { key: 'abioticDisturbance', label: 'Abiotische Störung' },
  { key: 'branchBreakWound', label: 'Astbruchwunde' },
  { key: 'pruningWound', label: 'Schnittwunde' },
  { key: 'exudation', label: 'Exsudation' },
  { key: 'treeRemoved', label: 'Baum entfernt' },
  { key: 'bulgeOrSwelling', label: 'Beule/Schwellung' },
  { key: 'foreignVegetation', label: 'Fremdbewuchs' },
  { key: 'bioticDisturbance', label: 'Biotische Störung' },
  { key: 'lightningDamage', label: 'Blitzschaden' },
  { key: 'leavesBrokenOff', label: 'Blatt-/Nadelbruch' },
  { key: 'deformed', label: 'Verformt' },
  { key: 'spiralGrain', label: 'Drehwuchs' },
  { key: 'compressionFork', label: 'Druckzwiesel' },
  { key: 'includedBark', label: 'Eingewachsene Rinde' },
  { key: 'foreignObject', label: 'Fremdkörper' },
  { key: 'topped', label: 'Kappung' },
  { key: 'habitatStructures', label: 'Habitatstrukturen' },
  { key: 'resinFlow', label: 'Harzfluss' },
  { key: 'cavity', label: 'Höhlung' },
  { key: 'canker', label: 'Krebs' },
  { key: 'longitudinalCrack', label: 'Längsriss' },
  { key: 'mowingDamage', label: 'Mahdschäden' },
  { key: 'burl', label: 'Maserknolle/Burl' },
  { key: 'openDecay', label: 'Offene Fäule' },
  { key: 'fungalFruitingBody', label: 'Fruchtkörper' },
  { key: 'leaning', label: 'Geneigt' },
  { key: 'slimeFlux', label: 'Schleimfluss' },
  { key: 'secondaryRadialGrowthMissing', label: 'Sekundäres Dickenwachstum fehlt' },
  { key: 'woodpeckerHole', label: 'Spechthöhle' },
  { key: 'compressionDamage', label: 'Druckschäden' },
  { key: 'torsionCrack', label: 'Torsionsriss' },
  { key: 'deadwood', label: 'Totholz' },
  { key: 'widowmakerBranch', label: 'Störerast/Widowmaker' },
  { key: 'graftPoint', label: 'Veredlungsstelle' },
  { key: 'supplyShadow', label: 'Versorgungsschatten' },
  { key: 'wobbles', label: 'Wackelt' },
  { key: 'wound', label: 'Wunde' },
  { key: 'woundCallusRidge', label: 'Wunde mit Kallusrand' },
  { key: 'woundCallusClosed', label: 'Wunde geschlossen' },
  { key: 'tensionFork', label: 'Zugzwiesel' },
  { key: 'forkedTrunk', label: 'Gabelstamm' },
  { key: 'forkCrack', label: 'Zwieselriss' },
];

export const stemBaseCheckboxes: ToggleField<StemBaseInspectionState>[] = [
  { key: 'excavation', label: 'Freilegung' },
  { key: 'adventitiousRootFormation', label: 'Adventivwurzelbildung' },
  { key: 'exudation', label: 'Exsudation' },
  { key: 'structuresAtStemBase', label: 'Strukturen am Stammfuß' },
  { key: 'structuresNearTree', label: 'Strukturen in der Nähe' },
  { key: 'bulgeOrSwelling', label: 'Beule/Schwellung' },
  { key: 'foreignVegetation', label: 'Fremdbewuchs' },
  { key: 'boreDust', label: 'Bohrmehl' },
  { key: 'bottleneck', label: 'Engstelle' },
  { key: 'foreignObject', label: 'Fremdkörper' },
  { key: 'habitatStructures', label: 'Habitatstrukturen' },
  { key: 'treeOnSlope', label: 'Baum am Hang' },
  { key: 'resinFlow', label: 'Harzfluss' },
  { key: 'cavity', label: 'Höhlung' },
  { key: 'canker', label: 'Krebs' },
  { key: 'openDecay', label: 'Offene Fäule' },
  { key: 'fungalFruitingBody', label: 'Fruchtkörper' },
  { key: 'slimeFlux', label: 'Schleimfluss' },
  { key: 'stemBaseThickened', label: 'Stammfuß verdickt' },
  { key: 'compressionDamage', label: 'Druckschäden' },
  { key: 'overfilled', label: 'Aufgefüllt' },
  { key: 'graftPoint', label: 'Veredlungsstelle' },
  { key: 'girdlingRoot', label: 'Würgewurzel' },
  { key: 'rootDamage', label: 'Wurzelschäden' },
];

const getDefaultPerformedAt = () => {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
};

export const DEFAULT_INSPECTION_INTERVAL = 12;
export const DEVELOPMENTAL_STAGE_OPTIONS = ['Jugendphase', 'Reifungsphase', 'Alterungsphase'] as const;

export const createInitialFormFields = (): FormFields => ({
  performedAt: getDefaultPerformedAt(),
  isSafeForTraffic: null,
  newInspectionIntervall: DEFAULT_INSPECTION_INTERVAL,
  developmentalStage: DEVELOPMENTAL_STAGE_OPTIONS[0],
  vitality: DEFAULT_VITALITY_OPTION,
  description: '',
  measureDeadline: '',
});

/** Häufige Befunde je Bereich: stehen im Formular oben, der Rest folgt alphabetisch. */
export const COMMON_FINDINGS = {
  crown: ['deadwood', 'dryBranches', 'overloadedBranchOrCrown', 'branchBreak', 'includedBark', 'clearanceProfile4_50m', 'topped', 'bioticDisturbance'],
  trunk: ['wound', 'cavity', 'longitudinalCrack', 'fungalFruitingBody', 'openDecay', 'includedBark', 'leaning', 'woodpeckerHole'],
  stemBase: ['rootDamage', 'fungalFruitingBody', 'openDecay', 'cavity', 'excavation', 'overfilled', 'compressionDamage', 'girdlingRoot'],
} as const;

/**
 * Befunde, bei denen "verkehrssicher" eine Rückfrage auslöst. Keine Bewertung durch die App,
 * nur ein zweiter Blick, damit nichts aus Versehen als sicher gespeichert wird.
 */
export const CRITICAL_FINDINGS = {
  crown: ['treeIsDead', 'dying', 'widowmakerBranch', 'branchBreak', 'openDecay', 'forkCrack'],
  trunk: ['treeRemoved', 'openDecay', 'fungalFruitingBody', 'wobbles', 'forkCrack', 'torsionCrack'],
  stemBase: ['openDecay', 'fungalFruitingBody', 'rootDamage'],
} as const;

/** Mitgelieferte Maßnahmen, die per Antippen in den eigenen Katalog übernommen werden. */
export const STANDARD_MEASURES = [
  'Totholzentfernung',
  'Kronenpflege',
  'Kronenentlastung',
  'Kronensicherung',
  'Lichtraumprofil herstellen',
  'Fällung',
  'Eingehende Untersuchung',
  'Wiederholte Sichtkontrolle',
] as const;

export const createInitialCrownInspection = (): CrownInspectionState => ({
  notes: '',
  ...createInitialWithDescriptions(CROWN_FLAGS),
});

export const createInitialTrunkInspection = (): TrunkInspectionState => ({
  notes: '',
  ...createInitialWithDescriptions(TRUNK_FLAGS),
});

export const createInitialStemBaseInspection = (): StemBaseInspectionState => ({
  notes: '',
  ...createInitialWithDescriptions(STEM_BASE_FLAGS),
});
