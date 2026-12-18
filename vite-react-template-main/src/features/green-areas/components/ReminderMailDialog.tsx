import React, { useEffect, useMemo, useState } from 'react';
import AppModal from '@/shared/components/AppModal';
import type { Tree } from '@/features/trees/types';
import { useT } from '@/shared/i18n';
import { getCurrentUserName } from '@/shared/lib/auth';
import {
  buildMailtoUrl,
  buildReminderMail,
  MAILTO_SAFE_LENGTH,
  REMINDER_WINDOWS,
  selectTreesForReminder,
  type ReminderWindow,
} from '../utils/reminderMail';

type ReminderMailDialogProps = {
  greenAreaName: string;
  contactName?: string | null;
  contactEmail: string;
  trees: Tree[];
  onClose: () => void;
};

/**
 * Bereitet eine Erinnerungsmail mit den fälligen Bäumen vor. Verschickt wird über das
 * Mailprogramm des Benutzers (mailto), damit die Mail von seiner eigenen Adresse kommt.
 */
const ReminderMailDialog: React.FC<ReminderMailDialogProps> = ({
  greenAreaName,
  contactName,
  contactEmail,
  trees,
  onClose,
}) => {
  const t = useT();
  const [windowDays, setWindowDays] = useState<ReminderWindow>(30);
  const dueTrees = useMemo(() => selectTreesForReminder(trees, windowDays), [trees, windowDays]);
  const generated = useMemo(
    () => buildReminderMail({ greenAreaName, contactName, trees: dueTrees, senderName: getCurrentUserName() }),
    [contactName, dueTrees, greenAreaName],
  );
  const [subject, setSubject] = useState(generated.subject);
  const [body, setBody] = useState(generated.body);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setSubject(generated.subject);
    setBody(generated.body);
  }, [generated]);

  const mailtoUrl = buildMailtoUrl(contactEmail, subject, body);
  const isLong = mailtoUrl.length > MAILTO_SAFE_LENGTH;
  const hasTrees = dueTrees.length > 0;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${subject}\n\n${body}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (copyError) {
      console.error('Copy failed:', copyError);
    }
  };

  return (
    <AppModal title={t('Erinnerungsmail an Ansprechpartner')} onClose={onClose} size="wide" dismissOnBackdrop={false}>
      <div className="d-grid gap-3">
        <div className="small">
          <span className="text-muted">{t('An')}: </span>
          <span className="fw-semibold">{contactName ? `${contactName} <${contactEmail}>` : contactEmail}</span>
        </div>

        <div>
          <label htmlFor="reminder-window" className="form-label small fw-semibold">
            {t('Fällig innerhalb von')}
          </label>
          <select
            id="reminder-window"
            className="form-select form-select-sm"
            value={windowDays}
            onChange={(event) => setWindowDays(Number(event.target.value) as ReminderWindow)}
          >
            {REMINDER_WINDOWS.map((days) => (
              <option key={days} value={days}>
                {t('{days} Tagen', { days })}
              </option>
            ))}
          </select>
          <div className="form-text">
            {dueTrees.length === 1
              ? t('1 Baum in der Mail')
              : t('{count} Bäume in der Mail', { count: dueTrees.length })}
            {' · '}
            {t('Überfällige und noch nie kontrollierte Bäume sind immer dabei.')}
          </div>
        </div>

        {hasTrees ? (
          <>
            <div>
              <label htmlFor="reminder-subject" className="form-label small fw-semibold">
                {t('Betreff')}
              </label>
              <input
                id="reminder-subject"
                className="form-control form-control-sm"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="reminder-body" className="form-label small fw-semibold">
                {t('Text')}
              </label>
              <textarea
                id="reminder-body"
                className="form-control form-control-sm"
                rows={12}
                value={body}
                onChange={(event) => setBody(event.target.value)}
              />
              <div className="form-text">
                {t('Du kannst den Text hier anpassen. Gesendet wird erst aus deinem Mailprogramm.')}
              </div>
            </div>
            {isLong && (
              <div className="alert alert-warning py-2 small mb-0" role="status">
                {t('Die Mail ist sehr lang. Manche Mailprogramme kürzen den Text, kopiere ihn dann mit „Text kopieren“ und füge ihn ein.')}
              </div>
            )}
          </>
        ) : (
          <div className="alert alert-success py-2 small mb-0" role="status">
            {t('In diesem Zeitraum ist keine Kontrolle fällig.')}
          </div>
        )}

        <div className="d-flex flex-wrap gap-2">
          <a
            className={`btn btn-success btn-sm${hasTrees ? '' : ' disabled'}`}
            href={hasTrees ? mailtoUrl : undefined}
            aria-disabled={!hasTrees}
            onClick={() => {
              if (hasTrees) {
                window.setTimeout(onClose, 300);
              }
            }}
          >
            {t('Im Mailprogramm öffnen')}
          </a>
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={handleCopy} disabled={!hasTrees}>
            {copied ? t('Kopiert') : t('Text kopieren')}
          </button>
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onClose}>
            {t('Abbrechen')}
          </button>
        </div>
      </div>
    </AppModal>
  );
};

export default ReminderMailDialog;
