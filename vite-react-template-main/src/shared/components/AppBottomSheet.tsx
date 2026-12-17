import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { translate as t } from '@/shared/i18n';

type AppBottomSheetProps = {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Ersetzt die Standard-Kopfzeile (Titel + Schliessen-Button). */
  header?: React.ReactNode;
  panelClassName?: string;
};

const AppBottomSheet: React.FC<AppBottomSheetProps> = ({ title, onClose, children, header, panelClassName }) => {
  useEffect(() => {
    if (typeof document === 'undefined') {
      return undefined;
    }

    document.body.classList.add('app-modal-open');

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('app-modal-open');
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div className="app-sheet" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="app-sheet__backdrop" aria-label={t('Schließen')} onClick={onClose} />
      <div className={`app-sheet__panel${panelClassName ? ` ${panelClassName}` : ''}`}>
        {header ?? (
          <div className="app-sheet__header">
            <h2 className="h6 mb-0">{title}</h2>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onClose}>
              {t('Schließen')}
            </button>
          </div>
        )}
        <div className="app-sheet__body">{children}</div>
      </div>
    </div>,
    document.body,
  );
};

export default AppBottomSheet;
