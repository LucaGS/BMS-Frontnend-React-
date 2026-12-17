import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useT } from '@/shared/i18n';
import { deleteTutorialData, type CleanupTask } from '../cleanup';
import {
  bumpTutorialDataVersion,
  getTutorialState,
  hasTutorialData,
  resetTutorial,
  type TutorialCreated,
} from '../tutorialStore';
import { CHAPTERS } from '../tutorialSteps';
import { prefersReducedMotion } from '../director';
import ChapterIcon from './ChapterIcon';
import GrowingTree from './GrowingTree';
import { getWorkflow, type WorkflowId } from '../workflows';
import { openHelpChat } from '@/features/help/helpStore';

type CleanupState = 'running' | 'done' | 'error';

const TASK_LABELS: Record<CleanupTask, string> = {
  images: 'Beispielfoto',
  inspections: 'Beispielkontrolle',
  tree: 'Beispielbaum',
  measure: 'Beispielmaßnahme',
  greenArea: 'Beispiel-Grünfläche',
};

const tasksFor = (created: TutorialCreated): CleanupTask[] => {
  const tasks: CleanupTask[] = [];
  if (created.treeId != null) {
    tasks.push('images', 'inspections', 'tree');
  } else if (created.inspectionId != null) {
    tasks.push('inspections');
  }
  if (created.measureId != null) {
    tasks.push('measure');
  }
  if (created.greenAreaId != null) {
    tasks.push('greenArea');
  }
  return tasks;
};

/** Fallende Blätter zur Feier. Positionen fest, damit es bei jedem Rendern gleich aussieht. */
const LEAVES = Array.from({ length: 22 }, (_, index) => ({
  left: (index * 47) % 100,
  delay: (index % 7) * 0.35,
  duration: 3.6 + ((index * 13) % 10) / 4,
  hue: index % 3,
  size: 10 + ((index * 7) % 9),
}));

const TutorialFinale: React.FC<{ completed: boolean; workflow?: WorkflowId | null }> = ({ completed, workflow = null }) => {
  const t = useT();
  const navigate = useNavigate();
  const [created] = useState<TutorialCreated>(() => getTutorialState().created);
  const tasks = useMemo(() => tasksFor(created), [created]);
  const [cleanup, setCleanup] = useState<CleanupState>(hasTutorialData(created) ? 'running' : 'done');
  const [currentTask, setCurrentTask] = useState<CleanupTask | null>(null);
  const [keptGreenArea, setKeptGreenArea] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const doneButtonRef = useRef<HTMLButtonElement | null>(null);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  useEffect(() => {
    // Weg von Seiten, deren Daten gleich gelöscht werden.
    navigate('/', { replace: true });
    document.body.classList.add('app-modal-open');
    return () => document.body.classList.remove('app-modal-open');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Ein Löschlauf pro Versuch, auch wenn React den Effekt im Entwicklungsmodus doppelt startet.
  const runRef = useRef<{ attempt: number; promise: ReturnType<typeof deleteTutorialData> } | null>(null);

  useEffect(() => {
    if (!hasTutorialData(created)) {
      return undefined;
    }
    let active = true;
    setCleanup('running');
    if (!runRef.current || runRef.current.attempt !== attempt) {
      runRef.current = { attempt, promise: deleteTutorialData(created, (task) => setCurrentTask(task)) };
    }
    runRef.current.promise
      .then((result) => {
        if (!active) {
          return;
        }
        setKeptGreenArea(result.keptGreenArea);
        setCurrentTask(null);
        setCleanup('done');
        bumpTutorialDataVersion();
      })
      .catch((error) => {
        console.error('Tutorial cleanup failed:', error);
        if (active) {
          setCleanup('error');
        }
      });
    return () => {
      active = false;
    };
  }, [attempt, created]);

  useEffect(() => {
    if (cleanup === 'done') {
      doneButtonRef.current?.focus({ preventScroll: true });
    }
  }, [cleanup]);

  const close = useCallback(() => {
    resetTutorial();
  }, []);

  const backToHelp = useCallback(() => {
    resetTutorial();
    openHelpChat();
  }, []);

  const workflowTitle = workflow ? t(getWorkflow(workflow).title) : '';

  const taskState = (task: CleanupTask) => {
    if (cleanup === 'done') {
      return 'done';
    }
    if (currentTask == null) {
      return 'pending';
    }
    const currentIndex = tasks.indexOf(currentTask);
    const index = tasks.indexOf(task);
    if (index < currentIndex) {
      return 'done';
    }
    return index === currentIndex ? (cleanup === 'error' ? 'error' : 'active') : 'pending';
  };

  return createPortal(
    <div className="tutorial-screen" role="dialog" aria-modal="true" aria-labelledby="tutorial-finale-title">
      <div className="tutorial-screen__backdrop" aria-hidden="true" />
      {completed && !reducedMotion && (
        <div className="tutorial-leaves" aria-hidden="true">
          {LEAVES.map((leaf, index) => (
            <span
              key={index}
              className={`tutorial-leaf tutorial-leaf--${leaf.hue}`}
              style={
                {
                  left: `${leaf.left}%`,
                  width: leaf.size,
                  height: leaf.size,
                  animationDelay: `${leaf.delay}s`,
                  animationDuration: `${leaf.duration}s`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}
      <div className="tutorial-screen__panel tutorial-finale">
        {completed ? (
          <GrowingTree className="tutorial-welcome__art" celebrate />
        ) : (
          <div className="tutorial-finale__badge" aria-hidden="true">
            ✓
          </div>
        )}
        <div className="tutorial-welcome__kicker">{completed ? t('Geschafft!') : t('Tour beendet')}</div>
        <h2 id="tutorial-finale-title" className="tutorial-welcome__title">
          {workflow
            ? completed
              ? t('So funktioniert: {title}', { title: workflowTitle })
              : t('Anleitung beendet')
            : completed
              ? t('Sie kennen jetzt den ganzen Ablauf')
              : t('Kein Problem – jederzeit wieder')}
        </h2>
        <p className="tutorial-welcome__lead">
          {workflow
            ? completed
              ? t('Jetzt können Sie es mit Ihren eigenen Daten machen. Bei weiteren Fragen hilft Ihnen der Hilfe-Chat.')
              : t('Alle Anleitungen finden Sie jederzeit wieder über den Hilfe-Button.')
            : completed
              ? t('Grünfläche anlegen, Baum erfassen, kontrollieren, fotografieren und als PDF berichten. Jetzt sind Ihre eigenen Bäume dran.')
              : t('Sie können die Einführung jederzeit in den Einstellungen unter „Hilfe“ erneut starten.')}
        </p>

        {completed && !workflow && (
          <ul className="tutorial-finale__recap">
            {CHAPTERS.filter((chapter) => chapter.id !== 'intro').map((chapter, index) => (
              <li key={chapter.id} style={{ ['--i' as string]: index } as React.CSSProperties}>
                <ChapterIcon chapter={chapter.id} />
                <span>{t(chapter.label)}</span>
                <span className="tutorial-finale__check" aria-label={t('erledigt')}>
                  ✓
                </span>
              </li>
            ))}
          </ul>
        )}

        {tasks.length > 0 && (
          <div className="tutorial-finale__cleanup" aria-live="polite">
            <div className="tutorial-finale__cleanup-title">
              {cleanup === 'done'
                ? t('Beispieldaten entfernt')
                : cleanup === 'error'
                  ? t('Beispieldaten konnten nicht vollständig gelöscht werden')
                  : t('Beispieldaten werden gelöscht …')}
            </div>
            <ul className="tutorial-finale__tasks">
              {tasks.map((task) => {
                const state = taskState(task);
                return (
                  <li key={task} className={`tutorial-finale__task tutorial-finale__task--${state}`}>
                    <span className="tutorial-finale__task-icon" aria-hidden="true">
                      {state === 'done' ? '✓' : state === 'error' ? '!' : ''}
                    </span>
                    {t(TASK_LABELS[task])}
                  </li>
                );
              })}
            </ul>
            {keptGreenArea && (
              <p className="tutorial-finale__hint">
                {t('Die Beispiel-Grünfläche bleibt erhalten, weil Sie darin inzwischen eigene Bäume angelegt haben.')}
              </p>
            )}
            {cleanup === 'error' && (
              <p className="tutorial-finale__hint">
                {t('Bitte prüfen Sie die Verbindung und versuchen Sie es erneut. Alternativ können Sie „{name}“ später selbst löschen.', {
                  name: created.greenAreaName ?? '',
                })}
              </p>
            )}
          </div>
        )}

        <div className="tutorial-welcome__actions">
          {cleanup === 'error' ? (
            <>
              <button type="button" className="btn btn-success btn-lg" onClick={() => setAttempt((value) => value + 1)}>
                {t('Erneut versuchen')}
              </button>
              <button type="button" className="btn btn-link" onClick={close}>
                {t('Später selbst löschen')}
              </button>
            </>
          ) : (
            <>
              <button
                ref={doneButtonRef}
                type="button"
                className="btn btn-success btn-lg"
                onClick={close}
                disabled={cleanup !== 'done'}
              >
                {cleanup === 'done' ? (completed ? t('Los geht’s') : t('Schließen')) : t('Einen Moment …')}
              </button>
              {workflow && cleanup === 'done' && (
                <button type="button" className="btn btn-link" onClick={backToHelp}>
                  {t('Zurück zum Hilfe-Chat')}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default TutorialFinale;
