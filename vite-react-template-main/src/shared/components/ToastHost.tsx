import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { dismissToast, subscribeToast, type ToastMessage } from '@/shared/lib/toast';
import { useT } from '@/shared/i18n';

const TOAST_DURATION_MS = 4500;

/** Zeigt den aktuellen Hinweis aus shared/lib/toast. Einmal in der App eingebunden. */
const ToastHost: React.FC = () => {
  const t = useT();
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => subscribeToast(setToast), []);

  useEffect(() => {
    if (!toast) {
      return undefined;
    }
    const timer = window.setTimeout(dismissToast, toast.action ? TOAST_DURATION_MS * 1.6 : TOAST_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (!toast) {
    return null;
  }

  return (
    <div
      key={toast.id}
      className={`app-toast app-toast--${toast.kind}`}
      role={toast.kind === 'error' ? 'alert' : 'status'}
      aria-live={toast.kind === 'error' ? 'assertive' : 'polite'}
    >
      <div className="app-toast__content">
        <div className="app-toast__message">{toast.text}</div>
        {toast.action && (
          <Link to={toast.action.to} className="app-toast__action" onClick={dismissToast}>
            {toast.action.label}
          </Link>
        )}
      </div>
      <button type="button" className="app-toast__close" onClick={dismissToast} aria-label={t('Hinweis schließen')}>
        ×
      </button>
    </div>
  );
};

export default ToastHost;
