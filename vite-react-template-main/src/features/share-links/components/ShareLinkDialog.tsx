import React, { useCallback, useEffect, useState } from 'react';
import AppModal from '@/shared/components/AppModal';
import { useT } from '@/shared/i18n';
import { formatDateDisplay } from '@/shared/lib/dateFormatting';
import { buildShareUrl, createShareLink, fetchShareLinks, revokeShareLink, type ShareLink } from '../api';

type ShareLinkDialogProps = {
  greenAreaId: number;
  greenAreaName: string;
  onClose: () => void;
};

const VALIDITY_OPTIONS: Array<{ days: number | null; label: string }> = [
  { days: 30, label: '30 Tage' },
  { days: 90, label: '3 Monate' },
  { days: 365, label: '1 Jahr' },
  { days: null, label: 'Unbegrenzt (bis zum Zurückziehen)' },
];

const copyText = async (text: string) => {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.appendChild(field);
  field.select();
  document.execCommand('copy');
  field.remove();
};

/** Kunden-Link für eine Grünfläche erzeugen, weitergeben und wieder zurückziehen. */
const ShareLinkDialog: React.FC<ShareLinkDialogProps> = ({ greenAreaId, greenAreaName, onClose }) => {
  const t = useT();
  const [links, setLinks] = useState<ShareLink[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [validity, setValidity] = useState<string>('365');
  const [isCreating, setIsCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [confirmRevokeId, setConfirmRevokeId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setLinks(await fetchShareLinks(greenAreaId));
    } catch (loadError) {
      console.error('Error loading share links:', loadError);
      setError(t('Kunden-Links konnten nicht geladen werden.'));
      setLinks([]);
    }
  }, [greenAreaId, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async () => {
    setIsCreating(true);
    setError(null);
    try {
      const created = await createShareLink(greenAreaId, validity === 'none' ? null : Number(validity));
      setLinks((current) => [created, ...(current ?? [])]);
    } catch (createError) {
      console.error('Error creating share link:', createError);
      setError(t('Der Link konnte nicht erstellt werden. Bitte erneut versuchen.'));
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopy = async (link: ShareLink) => {
    try {
      await copyText(buildShareUrl(link.token));
      setCopiedId(link.id);
      window.setTimeout(() => setCopiedId((current) => (current === link.id ? null : current)), 2000);
    } catch {
      setError(t('Kopieren nicht möglich. Bitte den Link markieren und manuell kopieren.'));
    }
  };

  const handleShare = async (link: ShareLink) => {
    try {
      await navigator.share({
        title: greenAreaName,
        text: t('Hier sehen Sie jederzeit den aktuellen Stand Ihrer Bäume: {name}', { name: greenAreaName }),
        url: buildShareUrl(link.token),
      });
    } catch {
      // Abgebrochen: nichts zu tun.
    }
  };

  const handleRevoke = async (link: ShareLink) => {
    setError(null);
    try {
      await revokeShareLink(link.id);
      setLinks((current) => (current ?? []).filter((item) => item.id !== link.id));
      setConfirmRevokeId(null);
    } catch (revokeError) {
      console.error('Error revoking share link:', revokeError);
      setError(t('Der Link konnte nicht zurückgezogen werden.'));
    }
  };

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <AppModal title={t('Kunden-Link')} onClose={onClose}>
      <p className="text-muted small mb-3">
        {t('Mit dem Link sieht Ihr Kunde ohne Anmeldung den aktuellen Zustand aller Bäume dieser Grünfläche, ihre Kontrollen und empfohlene Maßnahmen. Er kann nichts ändern und sieht keine anderen Flächen.')}
      </p>

      {error && (
        <div className="alert alert-danger py-2 small" role="alert">
          {error}
        </div>
      )}

      {links === null ? (
        <p className="text-muted small">{t('Lade Kunden-Links...')}</p>
      ) : (
        links.length > 0 && (
          <ul className="list-unstyled d-grid gap-3 mb-4" aria-label={t('Aktive Kunden-Links')}>
            {links.map((link) => {
              const url = buildShareUrl(link.token);
              return (
                <li key={link.id} className="p-3 rounded-3 bg-body-tertiary">
                  <label className="visually-hidden" htmlFor={`share-url-${link.id}`}>
                    {t('Link')}
                  </label>
                  <input
                    id={`share-url-${link.id}`}
                    className="form-control form-control-sm mb-2"
                    value={url}
                    readOnly
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  <div className="small text-muted mb-2">
                    {t('Erstellt am {date}', { date: formatDateDisplay(link.createdAt) })}
                    {', '}
                    {link.isExpired
                      ? t('abgelaufen am {date}', { date: formatDateDisplay(link.expiresAt) })
                      : link.expiresAt
                        ? t('gültig bis {date}', { date: formatDateDisplay(link.expiresAt) })
                        : t('unbegrenzt gültig')}
                    {'. '}
                    {link.accessCount > 0
                      ? t(link.accessCount === 1 ? '1-mal geöffnet, zuletzt am {date}.' : '{count}-mal geöffnet, zuletzt am {date}.', {
                          count: link.accessCount,
                          date: formatDateDisplay(link.lastAccessedAt),
                        })
                      : t('Noch nicht geöffnet.')}
                  </div>
                  <div className="d-flex flex-wrap gap-2">
                    {!link.isExpired && (
                      <>
                        <button type="button" className="btn btn-success btn-sm" onClick={() => void handleCopy(link)}>
                          {copiedId === link.id ? t('Kopiert') : t('Link kopieren')}
                        </button>
                        {canShare && (
                          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => void handleShare(link)}>
                            {t('Teilen')}
                          </button>
                        )}
                        <a className="btn btn-outline-secondary btn-sm" href={url} target="_blank" rel="noopener noreferrer">
                          {t('Kundenansicht öffnen')}
                        </a>
                      </>
                    )}
                    {confirmRevokeId === link.id ? (
                      <>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => void handleRevoke(link)}>
                          {t('Ja, zurückziehen')}
                        </button>
                        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setConfirmRevokeId(null)}>
                          {t('Abbrechen')}
                        </button>
                      </>
                    ) : (
                      <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => setConfirmRevokeId(link.id)}>
                        {link.isExpired ? t('Entfernen') : t('Zurückziehen')}
                      </button>
                    )}
                  </div>
                  {confirmRevokeId === link.id && (
                    <p className="small text-muted mt-2 mb-0">
                      {t('Danach funktioniert dieser Link nicht mehr. Ihr Kunde braucht dann einen neuen.')}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )
      )}

      <div className="d-grid gap-2">
        <label className="form-label small mb-0" htmlFor="share-validity">
          {links && links.length > 0 ? t('Weiteren Link erstellen, gültig für') : t('Gültig für')}
        </label>
        <select
          id="share-validity"
          className="form-select"
          value={validity}
          onChange={(event) => setValidity(event.target.value)}
        >
          {VALIDITY_OPTIONS.map((option) => (
            <option key={option.label} value={option.days === null ? 'none' : String(option.days)}>
              {t(option.label)}
            </option>
          ))}
        </select>
        <button type="button" className="btn btn-success" onClick={() => void handleCreate()} disabled={isCreating}>
          {isCreating ? t('Erstelle Link...') : t('Link erstellen')}
        </button>
      </div>
    </AppModal>
  );
};

export default ShareLinkDialog;
