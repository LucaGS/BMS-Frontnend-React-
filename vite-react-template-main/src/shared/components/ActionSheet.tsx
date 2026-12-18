import React from 'react';
import AppBottomSheet from '@/shared/components/AppBottomSheet';
import { translate as t } from '@/shared/i18n';

export type IconName = 'tree' | 'link' | 'mail' | 'pdf' | 'print' | 'edit' | 'trash' | 'chevron' | 'close' | 'image';

const ICON_PATHS: Record<IconName, React.ReactNode> = {
  tree: (
    <>
      <path d="M12 22v-6" />
      <path d="M8 16h8a4 4 0 0 0 1.5-7.7A5.5 5.5 0 0 0 6.6 8.3 4 4 0 0 0 8 16Z" />
    </>
  ),
  link: (
    <>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </>
  ),
  mail: (
    <>
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m22 7-10 6L2 7" />
    </>
  ),
  pdf: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8" />
      <path d="M8 17h5" />
    </>
  ),
  print: (
    <>
      <path d="M6 9V3h12v6" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="7" rx="1" />
    </>
  ),
  edit: (
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </>
  ),
  trash: (
    <>
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-5-5L5 21" />
    </>
  ),
  chevron: <path d="m9 18 6-6-6-6" />,
  close: <path d="M18 6 6 18M6 6l12 12" />,
};

export const Icon: React.FC<{ name: IconName; className?: string }> = ({ name, className }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    {ICON_PATHS[name]}
  </svg>
);

export type ActionRowProps = {
  icon: IconName;
  tone: 'green' | 'blue' | 'orange' | 'purple' | 'gray' | 'red';
  title: string;
  subtitle?: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  dataTour?: string;
};

export const ActionRow: React.FC<ActionRowProps> = ({ icon, tone, title, subtitle, onClick, disabled, danger, dataTour }) => (
  <button
    type="button"
    className={`action-row${danger ? ' action-row--danger' : ''}`}
    onClick={onClick}
    disabled={disabled}
    data-tour={dataTour}
  >
    <span className={`action-row__icon action-row__icon--${tone}`}>
      <Icon name={icon} />
    </span>
    <span className="action-row__body">
      <span className="action-row__text">
        <span className="action-row__title">{title}</span>
        {subtitle && <span className="action-row__subtitle">{subtitle}</span>}
      </span>
      <Icon name="chevron" className="action-row__chevron" />
    </span>
  </button>
);

type ActionSheetProps = {
  title: string;
  subtitle?: string;
  icon?: IconName;
  onClose: () => void;
  children: React.ReactNode;
  dataTour?: string;
};

/** Einheitliches ⋯-Menü der Detailseiten (Grünfläche, Baum, Kontrolle). */
export const ActionSheet: React.FC<ActionSheetProps> = ({ title, subtitle, icon = 'tree', onClose, children, dataTour }) => {
  const header = (
    <div className="action-sheet-header">
      <span className="action-sheet-header__icon">
        <Icon name={icon} />
      </span>
      <span className="action-sheet-header__text">
        <span className="action-sheet-header__title">{title}</span>
        {subtitle && <span className="action-sheet-header__subtitle">{subtitle}</span>}
      </span>
      <button type="button" className="action-sheet-header__close" onClick={onClose} aria-label={t('Schließen')}>
        <Icon name="close" />
      </button>
    </div>
  );
  return (
    <AppBottomSheet title={title} onClose={onClose} header={header} panelClassName="app-sheet__panel--actions">
      <div data-tour={dataTour}>{children}</div>
    </AppBottomSheet>
  );
};
