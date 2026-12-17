import { API_BASE_URL } from '@/shared/config/appConfig';
import { authFetch } from '@/shared/lib/auth';
import { mapTreeToApiPayload } from '@/entities/tree';
import { TutorialStepError } from './director';
import { TUTORIAL_STEPS, type StepContext, type TutorialStep } from './tutorialSteps';
import { bumpTutorialDataVersion } from './tutorialStore';

/**
 * Geführte Einzel-Abläufe für den Hilfe-Chat.
 *
 * Jeder Ablauf ist ein Ausschnitt der Einführungstour: dieselben Schritte, dieselbe Vorführung mit
 * Beispieldaten. Was ein Ablauf voraussetzt (z. B. einen Baum für die Kontrolle), wird vorher still über
 * die API angelegt, damit der Nutzer nur den Teil sieht, nach dem er gefragt hat. Alles landet in
 * `created` und wird am Ende wie bei der Tour wieder gelöscht.
 */
import { WORKFLOW_IDS, isWorkflowId, type WorkflowId } from './workflowIds';

export { WORKFLOW_IDS, isWorkflowId, type WorkflowId };

type Requirement = 'area' | 'tree';

type WorkflowDefinition = {
  id: WorkflowId;
  /** Kurzer Titel für den Abschluss („So funktioniert: …“). */
  title: string;
  requires?: Requirement;
  steps: (string | TutorialStep)[];
};

const tour = (name: string) => `[data-tour="${name}"]`;

const jsonPost = async (path: string, body: unknown) => {
  const response = await authFetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new TutorialStepError(`Beispieldaten konnten nicht angelegt werden (${response.status}).`);
  }
  return (await response.json()) as { id?: unknown; number?: unknown };
};

/** Legt still an, was der Ablauf voraussetzt. Bereits Angelegtes (z. B. nach „Erneut versuchen“) wird wiederverwendet. */
export const prepareRequirements = async (ctx: StepContext, requires: Requirement) => {
  let created = ctx.created();
  const before = { ...created };
  if (created.greenAreaId == null) {
    const area = await jsonPost('/api/GreenAreas/Create', {
      name: ctx.data.greenAreaName,
      latitude: Number(ctx.data.greenAreaLatitude),
      longitude: Number(ctx.data.greenAreaLongitude),
      contactName: null,
      contactEmail: null,
    });
    const greenAreaId = Number(area.id);
    if (!Number.isFinite(greenAreaId)) {
      throw new TutorialStepError('Beispiel-Grünfläche ohne ID.');
    }
    ctx.record({ greenAreaId, greenAreaName: ctx.data.greenAreaName });
    created = ctx.created();
  }

  if (requires === 'tree' && created.treeId == null) {
    const tree = await jsonPost(
      '/api/Trees/Create',
      mapTreeToApiPayload({
        greenAreaId: created.greenAreaId as number,
        number: 1,
        species: ctx.data.species,
        latitude: Number(ctx.data.treeLatitude),
        longitude: Number(ctx.data.treeLongitude),
        treeSizeMeters: Number(ctx.data.treeHeight),
        crownDiameterMeters: Number(ctx.data.crownDiameter),
        numberOfTrunks: Number(ctx.data.numberOfTrunks),
        trunkDiameter1: Number(ctx.data.trunkDiameter),
        trunkDiameter2: 0,
        trunkDiameter3: 0,
        trafficSafetyExpectation: ctx.data.trafficSafetyExpectation,
      }),
    );
    const treeId = Number(tree.id);
    if (!Number.isFinite(treeId)) {
      throw new TutorialStepError('Beispielbaum ohne ID.');
    }
    ctx.record({ treeId, treeNumber: Number(tree.number) || 1 });
  }

  // Die offene Seite kennt die neuen Beispieldaten noch nicht: Seiten neu aufbauen, damit sie sie laden.
  const after = ctx.created();
  if (after.greenAreaId !== before.greenAreaId || after.treeId !== before.treeId) {
    bumpTutorialDataVersion();
  }
};

const prepareStep = (requires: Requirement): TutorialStep => ({
  id: `prepare-${requires}`,
  chapter: 'intro',
  title: 'Beispiel vorbereitet',
  body:
    requires === 'tree'
      ? 'Damit Sie direkt loslegen können, habe ich eine Beispiel-Grünfläche mit einer Linde angelegt. Beides wird am Ende automatisch wieder gelöscht.'
      : 'Damit Sie direkt loslegen können, habe ich eine Beispiel-Grünfläche angelegt. Sie wird am Ende automatisch wieder gelöscht.',
  working: 'Beispieldaten werden vorbereitet …',
  run: async (ctx) => {
    await prepareRequirements(ctx, requires);
    await ctx.d.beat(200);
  },
});

/** Fällige Kontrollen: Der Beispielbaum ist noch nie kontrolliert und steht deshalb in der Liste. */
const dueStep: TutorialStep = {
  id: 'due-help',
  chapter: 'report',
  title: 'Was ist fällig?',
  body: 'Unter „Kontrollen“ stehen alle fälligen Bäume, dringendste zuerst. Filtern Sie nach Fälligkeit oder Grünfläche oder suchen Sie direkt. Unsere Beispiel-Linde wurde noch nie kontrolliert und ist deshalb fällig.',
  working: 'Kontrollen werden geöffnet …',
  target: tour('inspection-filters'),
  run: async (ctx) => {
    const link = document.querySelector<HTMLElement>(`${tour('nav')} a[href="/inspections"]`);
    if (link && link.getBoundingClientRect().width > 0) {
      await ctx.d.tap(() => link, 'Kontrollen');
    } else {
      ctx.navigate('/inspections');
    }
    await ctx.d.waitFor(tour('inspection-filters'), { label: 'Kontrollen' });
  },
};

const WORKFLOWS: Record<WorkflowId, WorkflowDefinition> = {
  'green-area': {
    id: 'green-area',
    title: 'Grünfläche anlegen',
    steps: ['area-intro', 'area-form', 'area-created'],
  },
  tree: {
    id: 'tree',
    title: 'Baum erfassen',
    requires: 'area',
    steps: ['area-details', 'tree-basis', 'tree-gps', 'tree-data', 'tree-trunk', 'tree-created'],
  },
  inspection: {
    id: 'inspection',
    title: 'Kontrolle durchführen',
    requires: 'tree',
    steps: [
      'tree-open',
      'inspection-basis',
      'inspection-template',
      'inspection-crown',
      'inspection-trunk',
      'inspection-measure',
      'inspection-saved',
      'inspection-pdf',
    ],
  },
  photo: {
    id: 'photo',
    title: 'Foto hochladen',
    requires: 'tree',
    steps: ['photo-intro', 'photo-upload'],
  },
  report: {
    id: 'report',
    title: 'PDF-Bericht erstellen',
    requires: 'tree',
    steps: ['export-menu', 'export-done'],
  },
  due: {
    id: 'due',
    title: 'Fällige Kontrollen finden',
    requires: 'tree',
    steps: [dueStep],
  },
};

export const getWorkflow = (id: WorkflowId) => WORKFLOWS[id];

const stepById = (id: string) => {
  const step = TUTORIAL_STEPS.find((candidate) => candidate.id === id);
  if (!step) {
    throw new Error(`Unbekannter Tour-Schritt: ${id}`);
  }
  return step;
};

const cache = new Map<WorkflowId, TutorialStep[]>();

/** Schritte der ganzen Tour oder eines einzelnen Ablaufs. */
export const getStepsFor = (workflow: WorkflowId | null | undefined): TutorialStep[] => {
  if (!workflow) {
    return TUTORIAL_STEPS;
  }
  const cached = cache.get(workflow);
  if (cached) {
    return cached;
  }
  const definition = WORKFLOWS[workflow];
  const steps = [
    ...(definition.requires ? [prepareStep(definition.requires)] : []),
    ...definition.steps.map((entry) => (typeof entry === 'string' ? stepById(entry) : entry)),
  ];
  cache.set(workflow, steps);
  return steps;
};
