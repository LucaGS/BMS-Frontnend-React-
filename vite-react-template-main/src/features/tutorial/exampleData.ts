import type { Language } from '@/shared/settings/settingsStore';
import { VITALITY_OPTIONS } from '@/entities/inspection';

/**
 * Beispieldaten der Tour. Bewusst realistisch, damit die Einführung zeigt, wie eine echte Kontrolle
 * aussieht: Linde am Spielplatzweg, Totholz über dem Weg, Maßnahme Totholzentfernung.
 * Alles ist mit "Beispiel" gekennzeichnet und wird am Ende wieder gelöscht.
 */
export type TutorialExampleData = {
  greenAreaName: string;
  greenAreaLatitude: string;
  greenAreaLongitude: string;
  species: string;
  treeLatitude: string;
  treeLongitude: string;
  treeHeight: string;
  crownDiameter: string;
  numberOfTrunks: string;
  trafficSafetyExpectation: 'Keine' | 'Höher' | 'Niedriger';
  trunkDiameter: string;
  inspectionInterval: string;
  developmentalStage: string;
  vitality: string;
  crownNotes: string;
  deadwoodDescription: string;
  trunkWoundDescription: string;
  measureName: string;
  measureDescription: string;
  inspectionDescription: string;
  photoCaption: string;
  photoFileName: string;
};

const shared = {
  greenAreaLatitude: '48.1642',
  greenAreaLongitude: '11.6056',
  treeLatitude: '48.164418',
  treeLongitude: '11.605912',
  treeHeight: '18',
  crownDiameter: '12',
  numberOfTrunks: '1',
  trafficSafetyExpectation: 'Höher' as const,
  trunkDiameter: '54',
  inspectionInterval: '12',
  developmentalStage: 'Reifungsphase',
  vitality: VITALITY_OPTIONS[1],
  photoFileName: 'beispiel-linde.jpg',
};

const byLanguage: Record<Language, TutorialExampleData> = {
  de: {
    ...shared,
    greenAreaName: 'Beispiel · Kurpark Lindenhof',
    species: 'Winter-Linde (Tilia cordata)',
    crownNotes: 'Krone gut entwickelt, im Südteil einzelne trockene Äste.',
    deadwoodDescription: 'Totholz Ø ca. 6 cm über dem Spielplatzweg',
    trunkWoundDescription: 'Alte Schnittwunde in 2 m Höhe, Kallus gut ausgebildet',
    measureName: 'Totholzentfernung (Beispiel)',
    measureDescription: 'Totholz ab 3 cm Ø über Wegen und Spielflächen entfernen',
    inspectionDescription:
      'Beispielkontrolle aus der Einführung. Totholz über dem Spielplatzweg innerhalb von 4 Wochen entfernen, danach ist der Baum wieder verkehrssicher.',
    photoCaption: 'Beispielfoto · Winter-Linde Nr.',
  },
  en: {
    ...shared,
    greenAreaName: 'Example · Linden Spa Gardens',
    species: 'Small-leaved lime (Tilia cordata)',
    crownNotes: 'Crown well developed, a few dry branches on the south side.',
    deadwoodDescription: 'Deadwood approx. 6 cm Ø above the playground path',
    trunkWoundDescription: 'Old pruning wound at 2 m, callus well formed',
    measureName: 'Deadwood removal (example)',
    measureDescription: 'Remove deadwood from 3 cm Ø above paths and play areas',
    inspectionDescription:
      'Example inspection from the introduction. Remove the deadwood above the playground path within 4 weeks; afterwards the tree is safe again.',
    photoCaption: 'Example photo · Small-leaved lime no.',
  },
};

export const getExampleData = (language: Language) => byLanguage[language] ?? byLanguage.de;
