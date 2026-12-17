import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { useT } from '@/shared/i18n';
import { getCurrentUserName } from '@/shared/lib/auth';
import { buildMailtoUrl } from '@/features/green-areas/utils/reminderMail';
import { beginWorkflow, getTutorialState, openTutorialWelcome } from '@/features/tutorial/tutorialStore';
import { useTutorialState } from '@/features/tutorial/useTutorial';
import { closeHelpChat, openHelpChat, useHelpChatOpen } from '../helpStore';
import { HELP_TOPICS, searchHelpTopics, suggestHelpTopics, SUPPORT_EMAIL, type HelpTopic } from '../helpTopics';
import '../help.css';

type Entry =
  | { id: number; kind: 'bot'; text: string; vars?: Record<string, string> }
  | { id: number; kind: 'user'; topicId?: string; text?: string }
  | { id: number; kind: 'suggestions'; topicIds: string[] }
  | { id: number; kind: 'answer'; topicId: string; feedback?: 'yes' | 'no' }
  | { id: number; kind: 'mail'; draft: string; sent?: boolean };

const topicById = (id: string) => HELP_TOPICS.find((topic) => topic.id === id) as HelpTopic;

let nextId = 1;
const entry = <T extends Omit<Entry, 'id'>>(value: T) => ({ ...value, id: nextId++ }) as unknown as Entry;

const HelpIcon: React.FC = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M4.5 18.5V6.75A2.25 2.25 0 0 1 6.75 4.5h10.5a2.25 2.25 0 0 1 2.25 2.25v7.5a2.25 2.25 0 0 1-2.25 2.25H8.25L4.5 19.5Z" />
    <path d="M10 9a2 2 0 1 1 2.8 1.83c-.48.22-.8.68-.8 1.2v.22" />
    <path d="M12 14.6h.01" />
  </svg>
);

/**
 * Hilfe-Button mit Chat. Schlägt Fragen passend zur aktuellen Seite vor, beantwortet sie und führt den
 * Ablauf auf Wunsch Schritt für Schritt mit Beispieldaten vor. Passt nichts, schreibt der Nutzer eine
 * E-Mail an den Support (über sein eigenes Mailprogramm).
 */
const HelpWidget: React.FC = () => {
  const t = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const open = useHelpChatOpen();
  const tutorial = useTutorialState();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [input, setInput] = useState('');
  const lastQuestionRef = useRef<string>('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fabRef = useRef<HTMLButtonElement | null>(null);
  const tutorialRunning = tutorial.phase !== 'idle';

  const greet = useCallback(
    () => [
      entry({ kind: 'bot', text: 'Hallo! Wobei kann ich helfen? Wählen Sie eine Frage oder schreiben Sie Ihre eigene.' }),
      entry({ kind: 'suggestions', topicIds: suggestHelpTopics(location.pathname).map((topic) => topic.id) }),
    ],
    [location.pathname],
  );

  // Beim ersten Öffnen begrüßen; der Verlauf bleibt danach erhalten (auch über eine Anleitung hinweg).
  useEffect(() => {
    if (open && entries.length === 0) {
      setEntries(greet());
    }
  }, [entries.length, greet, open]);

  useEffect(() => {
    const list = listRef.current;
    if (open && list) {
      list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
    }
  }, [entries, open]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    inputRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('.app-modal, .app-sheet')) {
        closeHelpChat();
        fabRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  // Während einer Anleitung ist der Chat zu, damit die Vorführung frei bleibt.
  useEffect(() => {
    if (tutorialRunning && open) {
      closeHelpChat();
    }
  }, [open, tutorialRunning]);

  const append = (...next: Entry[]) => setEntries((current) => [...current, ...next]);

  const update = (id: number, patch: Partial<Entry>) =>
    setEntries((current) => current.map((item) => (item.id === id ? ({ ...item, ...patch } as Entry) : item)));

  const mailEntry = (draft = '') => entry({ kind: 'mail', draft });

  const askTopic = (topic: HelpTopic) => {
    lastQuestionRef.current = t(topic.question);
    append(entry({ kind: 'user', topicId: topic.id }), entry({ kind: 'answer', topicId: topic.id }));
  };

  const notListed = () => {
    append(
      entry({ kind: 'user', text: t('Meine Frage ist nicht dabei') }),
      entry({
        kind: 'bot',
        text: 'Kein Problem. Schreiben Sie kurz, worum es geht – Luca meldet sich persönlich bei Ihnen.',
      }),
      mailEntry(),
    );
  };

  const submitQuestion = (event: React.FormEvent) => {
    event.preventDefault();
    const question = input.trim();
    if (!question) {
      return;
    }
    setInput('');
    lastQuestionRef.current = question;
    const matches = searchHelpTopics(question, (text) => t(text));
    if (matches.length > 0) {
      append(
        entry({ kind: 'user', text: question }),
        entry({ kind: 'bot', text: 'Meinen Sie eine dieser Fragen?' }),
        entry({ kind: 'suggestions', topicIds: matches.map((topic) => topic.id) }),
      );
    } else {
      append(
        entry({ kind: 'user', text: question }),
        entry({
          kind: 'bot',
          text: 'Dazu habe ich leider keine passende Anleitung. Schicken Sie Ihre Frage einfach per E-Mail – Luca hilft Ihnen persönlich weiter.',
        }),
        mailEntry(question),
      );
    }
  };

  const giveFeedback = (item: Extract<Entry, { kind: 'answer' }>, helped: boolean) => {
    update(item.id, { feedback: helped ? 'yes' : 'no' });
    if (helped) {
      append(
        entry({ kind: 'user', text: t('Ja, danke!') }),
        entry({ kind: 'bot', text: 'Freut mich! Haben Sie noch eine Frage?' }),
        entry({ kind: 'suggestions', topicIds: suggestHelpTopics(location.pathname).map((topic) => topic.id) }),
      );
    } else {
      append(
        entry({ kind: 'user', text: t('Nein, das passt nicht') }),
        entry({
          kind: 'bot',
          text: 'Schade. Beschreiben Sie kurz, wobei Sie nicht weiterkommen – die Nachricht geht per E-Mail an Luca.',
        }),
        mailEntry(),
      );
    }
  };

  const startWorkflow = (topic: HelpTopic) => {
    if (getTutorialState().phase !== 'idle') {
      return;
    }
    closeHelpChat();
    if (topic.fullTour) {
      openTutorialWelcome();
    } else if (topic.workflow) {
      beginWorkflow(topic.workflow);
    }
  };

  const sendMail = (item: Extract<Entry, { kind: 'mail' }>) => {
    const message = item.draft.trim();
    const userName = getCurrentUserName();
    const subject = `${t('BMS Hilfe')}: ${(message || lastQuestionRef.current || t('Frage')).slice(0, 60)}`;
    const body = [
      message || t('(Bitte beschreiben Sie hier Ihr Anliegen.)'),
      '',
      '---',
      lastQuestionRef.current ? `${t('Gestellte Frage')}: ${lastQuestionRef.current}` : null,
      `${t('Seite')}: ${location.pathname}`,
      userName ? `${t('Benutzer')}: ${userName}` : null,
    ]
      .filter((line) => line != null)
      .join('\n');
    window.location.href = buildMailtoUrl(SUPPORT_EMAIL, subject, body);
    update(item.id, { sent: true });
    append(
      entry({
        kind: 'bot',
        text: 'Ihr Mailprogramm sollte sich jetzt geöffnet haben. Falls nicht, schreiben Sie direkt an {email}.',
        vars: { email: SUPPORT_EMAIL },
      }),
    );
  };

  const restart = () => {
    lastQuestionRef.current = '';
    setEntries(greet());
  };

  const renderEntry = (item: Entry) => {
    switch (item.kind) {
      case 'bot':
        return (
          <div key={item.id} className="help-msg help-msg--bot">
            {t(item.text, item.vars)}
          </div>
        );
      case 'user':
        return (
          <div key={item.id} className="help-msg help-msg--user">
            {item.topicId ? t(topicById(item.topicId).question) : item.text}
          </div>
        );
      case 'suggestions':
        return (
          <div key={item.id} className="help-chips" role="group" aria-label={t('Vorgeschlagene Fragen')}>
            {item.topicIds.map((id) => {
              const topic = topicById(id);
              return (
                <button key={id} type="button" className="help-chip" onClick={() => askTopic(topic)}>
                  {t(topic.question)}
                </button>
              );
            })}
            <button type="button" className="help-chip help-chip--quiet" onClick={notListed}>
              {t('Meine Frage ist nicht dabei')}
            </button>
          </div>
        );
      case 'answer': {
        const topic = topicById(item.topicId);
        return (
          <div key={item.id} className="help-msg help-msg--bot help-answer">
            <p className="help-answer__text">{t(topic.answer)}</p>
            {(topic.workflow || topic.fullTour) && (
              <div className="help-answer__guide">
                <button
                  type="button"
                  className="btn btn-success btn-sm help-answer__start"
                  onClick={() => startWorkflow(topic)}
                  disabled={tutorialRunning}
                >
                  {topic.fullTour ? t('Einführung starten') : t('Schritt für Schritt zeigen')}
                </button>
                <span className="help-answer__hint">
                  {t('Mit Beispieldaten, die danach automatisch gelöscht werden.')}
                </span>
              </div>
            )}
            {topic.link && (
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                onClick={() => {
                  closeHelpChat();
                  navigate(topic.link!.to);
                }}
              >
                {t(topic.link.label)}
              </button>
            )}
            <div className="help-feedback">
              <span>{t('Hat das geholfen?')}</span>
              {item.feedback ? (
                <span className="help-feedback__given">{item.feedback === 'yes' ? '👍' : '👎'}</span>
              ) : (
                <>
                  <button type="button" className="help-feedback__btn" onClick={() => giveFeedback(item, true)}>
                    {t('Ja')}
                  </button>
                  <button type="button" className="help-feedback__btn" onClick={() => giveFeedback(item, false)}>
                    {t('Nein')}
                  </button>
                </>
              )}
            </div>
          </div>
        );
      }
      case 'mail':
        return (
          <form
            key={item.id}
            className="help-mail"
            onSubmit={(event) => {
              event.preventDefault();
              sendMail(item);
            }}
          >
            <label className="help-mail__label" htmlFor={`help-mail-${item.id}`}>
              {t('Nachricht an {email}', { email: SUPPORT_EMAIL })}
            </label>
            <textarea
              id={`help-mail-${item.id}`}
              className="form-control"
              rows={4}
              value={item.draft}
              placeholder={t('Was möchten Sie tun, und wo kommen Sie nicht weiter?')}
              onChange={(event) => update(item.id, { draft: event.target.value })}
            />
            <button type="submit" className="btn btn-success btn-sm">
              {item.sent ? t('E-Mail erneut öffnen') : t('E-Mail schreiben')}
            </button>
          </form>
        );
      default:
        return null;
    }
  };

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <>
      {!open && !tutorialRunning && (
        <button
          ref={fabRef}
          type="button"
          className="help-fab"
          onClick={openHelpChat}
          aria-label={t('Hilfe')}
          title={t('Hilfe')}
          data-help="fab"
        >
          <HelpIcon />
          <span className="help-fab__label">{t('Hilfe')}</span>
        </button>
      )}
      {open && (
        <div className="help-chat" role="dialog" aria-modal="false" aria-labelledby="help-chat-title">
          <div className="help-chat__header">
            <span className="help-chat__avatar" aria-hidden="true">
              <HelpIcon />
            </span>
            <div className="help-chat__heading">
              <h2 id="help-chat-title" className="help-chat__title">
                {t('Hilfe')}
              </h2>
              <span className="help-chat__subtitle">{t('Antworten und geführte Anleitungen')}</span>
            </div>
            <button type="button" className="help-chat__icon-btn" onClick={restart} title={t('Neu beginnen')} aria-label={t('Neu beginnen')}>
              ↺
            </button>
            <button
              type="button"
              className="help-chat__icon-btn"
              onClick={() => {
                closeHelpChat();
                fabRef.current?.focus({ preventScroll: true });
              }}
              title={t('Schließen')}
              aria-label={t('Schließen')}
            >
              ✕
            </button>
          </div>
          <div ref={listRef} className="help-chat__list" aria-live="polite">
            {entries.map(renderEntry)}
          </div>
          <form className="help-chat__composer" onSubmit={submitQuestion}>
            <input
              ref={inputRef}
              className="form-control"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={t('Eigene Frage eingeben …')}
              aria-label={t('Eigene Frage eingeben …')}
              enterKeyHint="send"
            />
            <button type="submit" className="btn btn-success" disabled={!input.trim()} aria-label={t('Senden')}>
              ↑
            </button>
          </form>
        </div>
      )}
    </>,
    document.body,
  );
};

export default HelpWidget;
