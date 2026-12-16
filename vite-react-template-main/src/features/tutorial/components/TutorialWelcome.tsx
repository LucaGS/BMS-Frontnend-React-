import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/shared/i18n';
import { CHAPTERS } from '../tutorialSteps';
import ChapterIcon from './ChapterIcon';
import GrowingTree from './GrowingTree';

const CHAPTER_HINTS: Record<string, string> = {
  intro: 'Startseite und Navigation',
  area: 'Park oder Straße anlegen',
  tree: 'Art, Maße und Standort',
  inspection: 'Befunde und Maßnahmen',
  photo: 'Zustand dokumentieren',
  report: 'PDF für den Kunden',
};

type TutorialWelcomeProps = {
  onStart: () => void;
  onLater: () => void;
  /** Bei einer unterbrochenen Tour: fortsetzen statt neu beginnen. */
  variant?: 'welcome' | 'resume';
};

const TutorialWelcome: React.FC<TutorialWelcomeProps> = ({ onStart, onLater, variant = 'welcome' }) => {
  const t = useT();
  const startRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    startRef.current?.focus({ preventScroll: true });
    document.body.classList.add('app-modal-open');
    return () => document.body.classList.remove('app-modal-open');
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        onLater();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onLater]);

  const isResume = variant === 'resume';

  return createPortal(
    <div className="tutorial-screen" role="dialog" aria-modal="true" aria-labelledby="tutorial-welcome-title">
      <div className="tutorial-screen__backdrop" aria-hidden="true" />
      <div className="tutorial-screen__panel tutorial-welcome">
        <GrowingTree className="tutorial-welcome__art" />
        <div className="tutorial-welcome__kicker">{isResume ? t('Einführung unterbrochen') : t('Willkommen bei BMS')}</div>
        <h2 id="tutorial-welcome-title" className="tutorial-welcome__title">
          {isResume ? t('Dort weitermachen, wo Sie aufgehört haben?') : t('Ihr erster Baum in fünf Minuten')}
        </h2>
        <p className="tutorial-welcome__lead">
          {isResume
            ? t('Die Tour wurde unterbrochen, zum Beispiel durch Neuladen der Seite. Sie können sie fortsetzen oder jetzt beenden.')
            : t('Ich zeige Ihnen einmal den ganzen Ablauf an einem Beispiel – von der Grünfläche über Baum, Kontrolle und Foto bis zum fertigen PDF-Bericht. Sie lehnen sich zurück und klicken nur auf „Weiter“.')}
        </p>

        {!isResume && (
          <ol className="tutorial-welcome__chapters">
            {CHAPTERS.map((chapter, index) => (
              <li key={chapter.id} style={{ ['--i' as string]: index } as React.CSSProperties}>
                <ChapterIcon chapter={chapter.id} />
                <span>
                  <span className="tutorial-welcome__chapter-title">{t(chapter.label)}</span>
                  <span className="tutorial-welcome__chapter-hint">{t(CHAPTER_HINTS[chapter.id])}</span>
                </span>
              </li>
            ))}
          </ol>
        )}

        <p className="tutorial-welcome__note">
          <span aria-hidden="true">ⓘ</span>{' '}
          {t('Dabei werden echte Beispieldaten angelegt, die am Ende automatisch wieder gelöscht werden. Ihre eigenen Daten bleiben unberührt.')}
        </p>

        <div className="tutorial-welcome__actions">
          <button ref={startRef} type="button" className="btn btn-success btn-lg" onClick={onStart}>
            {isResume ? t('Fortsetzen') : t('Tour starten')}
          </button>
          <button type="button" className="btn btn-link" onClick={onLater}>
            {isResume ? t('Tour beenden') : t('Später – ich finde sie in den Einstellungen')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default TutorialWelcome;
