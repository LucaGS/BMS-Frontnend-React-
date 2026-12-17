import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useT } from '@/shared/i18n';
import { useSettings } from '@/shared/settings/useSettings';
import {
  findVisible,
  isVisible,
  prefersReducedMotion,
  TutorialAbortedError,
  TutorialDirector,
  type ElementQuery,
  type Point,
} from '../director';
import { CHAPTERS, createStepContext, syncStepMemory } from '../tutorialSteps';
import { getStepsFor, type WorkflowId } from '../workflows';
import {
  finishTutorial,
  getTutorialState,
  recordTutorialData,
  setTutorialStep,
} from '../tutorialStore';
import ChapterIcon from './ChapterIcon';
import { getExampleData } from '../exampleData';

type Rect = { top: number; left: number; width: number; height: number };
type Mode = 'working' | 'ready' | 'error';

const SPOTLIGHT_PADDING = 8;
const VIEWPORT_MARGIN = 10;

const resolveTarget = (query?: ElementQuery): Element | null => {
  if (!query) {
    return null;
  }
  if (typeof query === 'string') {
    return findVisible(query);
  }
  const element = query();
  return isVisible(element) ? element : null;
};

/** Rechteck ums Element, auf den sichtbaren Bereich begrenzt (lange Formulare sprengen sonst alles). */
const measure = (element: Element): Rect | null => {
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    return null;
  }
  const top = Math.max(VIEWPORT_MARGIN, rect.top - SPOTLIGHT_PADDING);
  const left = Math.max(VIEWPORT_MARGIN, rect.left - SPOTLIGHT_PADDING);
  const bottom = Math.min(window.innerHeight - VIEWPORT_MARGIN, rect.bottom + SPOTLIGHT_PADDING);
  const right = Math.min(window.innerWidth - VIEWPORT_MARGIN, rect.right + SPOTLIGHT_PADDING);
  if (bottom <= top || right <= left) {
    return null;
  }
  return { top, left, width: right - left, height: bottom - top };
};

const sameRect = (a: Rect | null, b: Rect | null) =>
  a === b ||
  (a != null &&
    b != null &&
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5);

type CardPosition = { top: number; left: number; width: number; docked: 'top' | 'bottom' | 'float' | 'center' };

const computeCardPosition = (rect: Rect | null, cardHeight: number): CardPosition => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gap = 14;

  if (vw < 640) {
    const side = 8;
    const width = vw - side * 2;
    // Unten andocken (Daumenbereich), außer das Ziel liegt selbst unten: dann oben, damit nichts verdeckt wird.
    const targetCenter = rect ? rect.top + rect.height / 2 : 0;
    if (rect && targetCenter > vh * 0.55) {
      return { top: side, left: side, width, docked: 'top' };
    }
    return { top: vh - cardHeight - side, left: side, width, docked: 'bottom' };
  }

  const width = Math.min(400, vw - 32);
  if (!rect) {
    return { top: Math.max(16, (vh - cardHeight) / 2), left: (vw - width) / 2, width, docked: 'center' };
  }

  const clampLeft = (value: number) => Math.min(Math.max(16, value), vw - width - 16);
  const centeredLeft = clampLeft(rect.left + rect.width / 2 - width / 2);

  if (rect.top + rect.height + gap + cardHeight <= vh - 16) {
    return { top: rect.top + rect.height + gap, left: centeredLeft, width, docked: 'float' };
  }
  if (rect.top - gap - cardHeight >= 16) {
    return { top: rect.top - gap - cardHeight, left: centeredLeft, width, docked: 'float' };
  }
  // Seitlich: rechts, sonst links vom Ziel.
  const top = Math.min(Math.max(16, rect.top + rect.height / 2 - cardHeight / 2), vh - cardHeight - 16);
  if (rect.left + rect.width + gap + width <= vw - 16) {
    return { top, left: rect.left + rect.width + gap, width, docked: 'float' };
  }
  if (rect.left - gap - width >= 16) {
    return { top, left: rect.left - gap - width, width, docked: 'float' };
  }
  return { top: vh - cardHeight - 16, left: vw - width - 16, width, docked: 'float' };
};

const TutorialRunner: React.FC<{ stepIndex: number; workflow?: WorkflowId | null }> = ({ stepIndex, workflow = null }) => {
  const t = useT();
  const navigate = useNavigate();
  const [{ language }] = useSettings();
  const steps = getStepsFor(workflow);
  const step = steps[stepIndex];
  // Der Modus gehört immer zu einem bestimmten Schritt. Direkt nach "Weiter" ist der neue Schritt
  // sonst für einen Render schon "bereit", und ein schneller Doppeltipp würde ihn überspringen.
  const [modeState, setModeState] = useState<{ step: number; mode: Mode }>({ step: stepIndex, mode: 'working' });
  const mode: Mode = modeState.step === stepIndex ? modeState.mode : 'working';
  const [statusText, setStatusText] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [pointer, setPointer] = useState<Point | null>(null);
  const [pressKey, setPressKey] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const [cardHeight, setCardHeight] = useState(220);
  const focusElementRef = useRef<Element | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const primaryButtonRef = useRef<HTMLButtonElement | null>(null);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  const isLast = stepIndex === steps.length - 1;

  // Schritt ausführen: Der Regisseur bedient die echte Oberfläche.
  useEffect(() => {
    if (!step) {
      return undefined;
    }
    const setMode = (next: Mode) => setModeState({ step: stepIndex, mode: next });
    setMode('working');
    setErrorDetail(null);
    setStatusText(null);
    setConfirmExit(false);
    focusElementRef.current = null;
    syncStepMemory(getTutorialState().created, language);

    const director = new TutorialDirector({
      onPointer: setPointer,
      onPress: () => setPressKey((key) => key + 1),
      onFocusElement: (element) => {
        focusElementRef.current = element;
      },
    });
    const context = createStepContext({
      d: director,
      navigate,
      t,
      language,
      created: () => getTutorialState().created,
      record: recordTutorialData,
      status: setStatusText,
    });

    let active = true;
    void (async () => {
      try {
        await step.run?.(context);
        if (!active) {
          return;
        }
        director.hidePointer();
        focusElementRef.current = null;
        setMode('ready');
      } catch (error) {
        if (!active || error instanceof TutorialAbortedError) {
          return;
        }
        console.error('Tutorial step failed:', step.id, error);
        director.hidePointer();
        setErrorDetail(error instanceof Error ? error.message : String(error));
        setMode('error');
      }
    })();

    return () => {
      active = false;
      director.abort();
    };
    // retryToken startet denselben Schritt erneut.
  }, [stepIndex, retryToken]); // eslint-disable-line react-hooks/exhaustive-deps

  // Spotlight folgt dem Element (Scrollen, Layoutwechsel, Animationen).
  useEffect(() => {
    let frame = 0;
    let last: Rect | null = null;
    const tick = () => {
      const focusElement = focusElementRef.current;
      const element =
        mode === 'working' && focusElement && focusElement.isConnected
          ? focusElement
          : mode === 'working'
            ? null
            : resolveTarget(step?.target);
      const next = element ? measure(element) : null;
      if (!sameRect(next, last)) {
        last = next;
        setRect(next);
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [mode, step]);

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) {
      return undefined;
    }
    const observer = new ResizeObserver(() => setCardHeight(card.offsetHeight));
    observer.observe(card);
    setCardHeight(card.offsetHeight);
    return () => observer.disconnect();
  }, []);

  const [viewport, setViewport] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const position = useMemo(
    () => computeCardPosition(rect, cardHeight),
    // viewport ist Teil der Berechnung (window.innerWidth/Height)
    [rect, cardHeight, viewport], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const goNext = useCallback(() => {
    if (mode !== 'ready') {
      return;
    }
    if (isLast) {
      finishTutorial(true);
      return;
    }
    setTutorialStep(stepIndex + 1);
  }, [isLast, mode, stepIndex]);

  const skipStep = () => {
    if (isLast) {
      finishTutorial(true);
      return;
    }
    setTutorialStep(stepIndex + 1);
  };

  const exitTour = () => finishTutorial(false);

  useEffect(() => {
    if (mode === 'ready') {
      primaryButtonRef.current?.focus({ preventScroll: true });
    }
  }, [mode, stepIndex]);

  // Tastatur: Enter/→ weiter, Esc fragt nach dem Beenden. Esc darf keine Dialoge der App schließen.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        event.preventDefault();
        setConfirmExit((value) => !value);
        return;
      }
      if ((event.key === 'ArrowRight' || event.key === 'Enter') && mode === 'ready' && !confirmExit) {
        const activeIsButton = document.activeElement instanceof HTMLButtonElement && cardRef.current?.contains(document.activeElement);
        if (event.key === 'Enter' && activeIsButton) {
          return; // Button übernimmt selbst
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        goNext();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [confirmExit, goNext, mode]);

  if (!step) {
    return null;
  }

  // Ein einzelner Ablauf zeigt nur die Kapitel, die er tatsächlich berührt.
  const chapters = CHAPTERS.filter((entry) => steps.some((candidate) => candidate.chapter === entry.id));
  const chapterIndex = chapters.findIndex((chapter) => chapter.id === step.chapter);
  const chapter = chapters[chapterIndex];
  const vars = step.vars?.(getExampleData(language));

  const chapterProgress = chapters.map((entry) => {
    const indices = steps.map((candidate, index) => (candidate.chapter === entry.id ? index : -1)).filter(
      (index) => index >= 0,
    );
    const done = indices.filter((index) => index < stepIndex || (index === stepIndex && mode === 'ready')).length;
    return { id: entry.id, ratio: indices.length > 0 ? done / indices.length : 0 };
  });

  const spotlightStyle: React.CSSProperties | undefined = rect
    ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
    : undefined;

  return createPortal(
    <div className={`tutorial-layer${reducedMotion ? ' tutorial-layer--reduced' : ''}`}>
      {/* Fängt Klicks ab, damit die Vorführung nicht versehentlich gestört wird. */}
      <div className="tutorial-blocker" aria-hidden="true" />
      {rect ? (
        <div className={`tutorial-spotlight${mode === 'ready' ? ' tutorial-spotlight--settled' : ''}`} style={spotlightStyle} aria-hidden="true" />
      ) : (
        <div className="tutorial-dim" aria-hidden="true" />
      )}

      <div
        className={`tutorial-pointer${pointer ? ' tutorial-pointer--visible' : ''}`}
        style={pointer ? { transform: `translate3d(${pointer.x}px, ${pointer.y}px, 0)` } : undefined}
        aria-hidden="true"
      >
        <span key={pressKey} className="tutorial-pointer__ripple" />
        <span key={`dot-${pressKey}`} className="tutorial-pointer__dot" />
      </div>

      <div
        ref={cardRef}
        className={`tutorial-card tutorial-card--${position.docked}`}
        style={{ top: position.top, left: position.left, width: position.width }}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tutorial-card-title"
        aria-describedby="tutorial-card-body"
      >
        <div className="tutorial-card__progress" aria-hidden="true">
          {chapterProgress.map((entry) => (
            <span key={entry.id} className="tutorial-card__segment">
              <span className="tutorial-card__segment-fill" style={{ transform: `scaleX(${entry.ratio})` }} />
            </span>
          ))}
        </div>

        <div className="tutorial-card__chapter">
          <ChapterIcon chapter={step.chapter} />
          <span>
            {workflow
              ? t(chapter.label)
              : `${t('Kapitel {current} von {total}', { current: chapterIndex + 1, total: chapters.length })} · ${t(chapter.label)}`}
          </span>
          <span className="tutorial-card__count">
            {stepIndex + 1}/{steps.length}
          </span>
        </div>

        <div key={step.id} className="tutorial-card__content">
          <h2 id="tutorial-card-title" className="tutorial-card__title">
            {t(step.title)}
          </h2>
          <p id="tutorial-card-body" className="tutorial-card__body" aria-live="polite">
            {t(step.body, vars)}
          </p>
        </div>

        {mode === 'working' && (
          <div className="tutorial-card__status" role="status">
            <span className="tutorial-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            {statusText ?? t(step.working ?? 'Einen Moment …')}
          </div>
        )}

        {mode === 'error' && (
          <div className="tutorial-card__error" role="alert">
            <strong>{t('Dieser Schritt hat gerade nicht geklappt.')}</strong>
            <span>{t('Vielleicht war die Verbindung kurz weg. Sie können es erneut versuchen oder den Schritt überspringen.')}</span>
            {errorDetail && <small className="tutorial-card__error-detail">{errorDetail}</small>}
          </div>
        )}

        {confirmExit ? (
          <div className="tutorial-card__confirm">
            <p className="mb-2">
              {workflow
                ? t('Anleitung wirklich beenden? Die Beispieldaten werden dabei wieder gelöscht.')
                : t('Tour wirklich beenden? Die bisher angelegten Beispieldaten werden dabei wieder gelöscht.')}
            </p>
            <div className="tutorial-card__actions">
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setConfirmExit(false)}>
                {t('Weiter ansehen')}
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={exitTour}>
                {workflow ? t('Anleitung beenden') : t('Tour beenden')}
              </button>
            </div>
          </div>
        ) : (
          <div className="tutorial-card__actions">
            <button type="button" className="btn btn-link btn-sm tutorial-card__exit" onClick={() => setConfirmExit(true)}>
              {t('Beenden')}
            </button>
            {mode === 'error' ? (
              <>
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={skipStep}>
                  {t('Überspringen')}
                </button>
                <button type="button" className="btn btn-success btn-sm" onClick={() => setRetryToken((value) => value + 1)}>
                  {t('Erneut versuchen')}
                </button>
              </>
            ) : (
              <button
                ref={primaryButtonRef}
                type="button"
                className="btn btn-success tutorial-card__next"
                onClick={goNext}
                disabled={mode !== 'ready'}
              >
                {mode === 'working' ? t('Moment …') : isLast ? t('Abschließen') : t('Weiter')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};

export default TutorialRunner;
