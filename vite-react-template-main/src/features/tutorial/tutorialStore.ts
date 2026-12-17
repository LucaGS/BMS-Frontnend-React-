import { isWorkflowId, type WorkflowId } from './workflowIds';

/**
 * Zustand der Einführungstour.
 *
 * Wie die Einstellungen ein kleiner Store ohne React-Provider, damit z. B. die Registrierung die Tour
 * anstoßen kann, ohne Teil des Komponentenbaums zu sein. Der Zustand liegt im localStorage, damit nach
 * einem Neuladen die angelegten Beispieldaten nicht "verwaisen": Sie werden beim nächsten Start sauber
 * wieder gelöscht.
 */

export type TutorialPhase =
  /** Nichts zu tun. */
  | 'idle'
  /** Begrüßung wird gezeigt (nach Registrierung oder manuell aus den Einstellungen). */
  | 'welcome'
  /** Tour läuft. */
  | 'running'
  /** Tour wurde unterbrochen (z. B. Neuladen) und kann fortgesetzt werden. */
  | 'interrupted'
  /** Abschluss: Beispieldaten werden gelöscht, Zusammenfassung wird gezeigt. */
  | 'finale';

/** IDs der Beispieldaten, die die Tour angelegt hat. Nur diese werden am Ende gelöscht. */
export type TutorialCreated = {
  greenAreaId?: number;
  greenAreaName?: string;
  treeId?: number;
  treeNumber?: number;
  inspectionId?: number;
  measureId?: number;
  photoUploaded?: boolean;
  pdfExported?: boolean;
};

export type TutorialState = {
  phase: TutorialPhase;
  stepIndex: number;
  created: TutorialCreated;
  /** true, wenn die Tour vollständig durchlaufen wurde (für die Abschlussmeldung). */
  completed: boolean;
  /** Gesetzt, wenn nur ein einzelner Ablauf aus dem Hilfe-Chat läuft statt der ganzen Tour. */
  workflow: WorkflowId | null;
};

export const TUTORIAL_STORAGE_KEY = 'bms-tutorial';

const INITIAL_STATE: TutorialState = { phase: 'idle', stepIndex: 0, created: {}, completed: false, workflow: null };

const readStoredState = (): TutorialState => {
  try {
    const raw = window.localStorage.getItem(TUTORIAL_STORAGE_KEY);
    if (!raw) {
      return INITIAL_STATE;
    }
    const parsed = JSON.parse(raw) as Partial<TutorialState>;
    const phase = parsed.phase ?? 'idle';
    return {
      // Eine laufende Tour kann nach dem Neuladen nicht einfach weiterklicken: erst nachfragen.
      phase: phase === 'running' ? 'interrupted' : phase,
      stepIndex: typeof parsed.stepIndex === 'number' ? parsed.stepIndex : 0,
      created: parsed.created ?? {},
      completed: Boolean(parsed.completed),
      workflow: isWorkflowId(parsed.workflow) ? parsed.workflow : null,
    };
  } catch {
    return INITIAL_STATE;
  }
};

let current: TutorialState = typeof window === 'undefined' ? INITIAL_STATE : readStoredState();
const listeners = new Set<() => void>();

const persist = () => {
  try {
    if (current.phase === 'idle') {
      window.localStorage.removeItem(TUTORIAL_STORAGE_KEY);
    } else {
      window.localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(current));
    }
  } catch {
    // Privater Modus: Tour funktioniert trotzdem, nur ohne Fortsetzen nach Neuladen.
  }
};

const setState = (patch: Partial<TutorialState>) => {
  current = { ...current, ...patch };
  persist();
  listeners.forEach((listener) => listener());
};

export const getTutorialState = () => current;

export const subscribeTutorial = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Begrüßung zeigen. Wird nach der Registrierung und aus den Einstellungen aufgerufen. */
export const openTutorialWelcome = () => {
  // Reste einer abgebrochenen Tour behalten, damit sie beim Abschluss mit gelöscht werden.
  setState({ phase: 'welcome', stepIndex: 0, completed: false, workflow: null });
};

export const beginTutorial = () => setState({ phase: 'running', stepIndex: 0, completed: false, workflow: null });

/** Einzelnen Ablauf aus dem Hilfe-Chat vorführen. Startet ohne Begrüßung direkt mit dem ersten Schritt. */
export const beginWorkflow = (workflow: WorkflowId) =>
  setState({ phase: 'running', stepIndex: 0, completed: false, workflow });

export const resumeTutorial = (stepIndex: number) => setState({ phase: 'running', stepIndex });

export const setTutorialStep = (stepIndex: number) => setState({ stepIndex });

export const recordTutorialData = (patch: Partial<TutorialCreated>) =>
  setState({ created: { ...current.created, ...patch } });

export const finishTutorial = (completed: boolean) => setState({ phase: 'finale', completed });

/** Nach erfolgreichem Aufräumen: alles vergessen. */
export const resetTutorial = () => {
  current = INITIAL_STATE;
  persist();
  listeners.forEach((listener) => listener());
};

/**
 * Zähler, der nach dem Löschen der Beispieldaten hochgezählt wird. Die App baut damit ihre Seiten neu
 * auf, damit keine gelöschten Beispieldaten mehr angezeigt werden.
 */
let dataVersion = 0;
const dataListeners = new Set<() => void>();
export const getTutorialDataVersion = () => dataVersion;
export const subscribeTutorialDataVersion = (listener: () => void) => {
  dataListeners.add(listener);
  return () => {
    dataListeners.delete(listener);
  };
};
export const bumpTutorialDataVersion = () => {
  dataVersion += 1;
  dataListeners.forEach((listener) => listener());
};

export const hasTutorialData = (created: TutorialCreated) =>
  created.greenAreaId != null || created.treeId != null || created.measureId != null || created.inspectionId != null;
