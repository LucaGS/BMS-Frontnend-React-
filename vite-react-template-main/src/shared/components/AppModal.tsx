import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/shared/i18n';

type AppModalProps = {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  size?: 'default' | 'wide';
  /**
   * Bei Formularen false: ein versehentlicher Tipp neben das Fenster (z. B. am Handy im Feld)
   * soll keine Eingaben verwerfen. Schließen dann nur über den Button oder Esc.
   */
  dismissOnBackdrop?: boolean;
};

const AppModal: React.FC<AppModalProps> = ({ title, onClose, children, size = 'default', dismissOnBackdrop = true }) => {
  const t = useT();
  useEffect(() => {
    if (typeof document === 'undefined') {
      return undefined;
    }

    document.body.classList.add('app-modal-open');
    const handleKeyDown = (event: KeyboardEvent) => {
      // Formulare (dismissOnBackdrop=false) nicht per Esc verwerfen: nur bewusst über "Schließen".
      if (event.key === 'Escape' && dismissOnBackdrop) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('app-modal-open');
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [dismissOnBackdrop, onClose]);

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div className="app-modal" role="dialog" aria-modal="true" aria-label={title}>
      <button
        type="button"
        className="app-modal__backdrop"
        aria-label={t('Dialog schließen')}
        tabIndex={dismissOnBackdrop ? undefined : -1}
        onClick={dismissOnBackdrop ? onClose : undefined}
      />
      <div className={`app-modal__panel${size === 'wide' ? ' app-modal__panel--wide' : ''}`}>
        <div className="app-modal__header">
          <h2 className="h5 mb-0">{title}</h2>
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onClose}>
            {t('Schließen')}
          </button>
        </div>
        <div className="app-modal__body">{children}</div>
      </div>
    </div>,
    document.body,
  );
};

export default AppModal;