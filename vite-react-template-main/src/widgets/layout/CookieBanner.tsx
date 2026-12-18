import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '@/shared/i18n';

const STORAGE_KEY = 'bms-cookie-consent';

const CookieBanner: React.FC = () => {
  const t = useT();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      setVisible(true);
    }
  }, []);

  const accept = () => {
    localStorage.setItem(STORAGE_KEY, 'accepted');
    setVisible(false);
  };

  // Platz unten freihalten, damit der Hinweis keine Buttons (z. B. "Konto erstellen") verdeckt.
  useEffect(() => {
    document.body.classList.toggle('has-cookie-banner', visible);
    return () => document.body.classList.remove('has-cookie-banner');
  }, [visible]);

  if (!visible) {
    return null;
  }

  return (
    <div
      className="position-fixed bottom-0 start-0 end-0 p-3 cookie-banner"
      style={{ zIndex: 1080, pointerEvents: 'none' }}
    >
      <div
        className="toast show app-cookie-card border-0"
        role="status"
        style={{ pointerEvents: 'auto' }}
      >
        <div className="toast-body d-flex flex-column flex-md-row align-items-md-center gap-3">
          <div>
            <div className="fw-semibold">{t('Speicherhinweis')}</div>
            <div className="small text-muted">
              {t(
                'Diese Anwendung verwendet nur technisch erforderliche Browser-Speicherungen für Anmeldestatus, Einstellungen und Hinweisbestätigung. Details finden Sie in der',
              )}{' '}
              <Link to="/privacy" className="cookie-banner-link">
                {t('Datenschutzerklärung')}
              </Link>
              .
            </div>
          </div>
          <div className="ms-md-auto d-flex gap-2">
            <button type="button" className="btn btn-success btn-sm" onClick={accept}>
              {t('Verstanden')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CookieBanner;
