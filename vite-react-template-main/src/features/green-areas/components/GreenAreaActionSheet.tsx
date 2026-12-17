import React from 'react';
import AppBottomSheet from '@/shared/components/AppBottomSheet';
import { translate as t } from '@/shared/i18n';

type IconName = 'tree' | 'link' | 'mail' | 'pdf' | 'print' | 'edit' | 'trash' | 'chevron' | 'close';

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
  chevron: <path d="m9 18 6-6-6-6" />,
  close: <path d="M18 6 6 18M6 6l12 12" />,
};

const Icon: React.FC<{ name: IconName; className?: string }> = ({ name, className }) => (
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

type ActionRowProps = {
  icon: IconName;
  tone: 'green' | 'blue' | 'orange' | 'purple' | 'gray' | 'red';
  title: string;
  subtitle?: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  dataTour?: string;
};

const ActionRow: React.FC<ActionRowProps> = ({ icon, tone, title, subtitle, onClick, disabled, danger, dataTour }) => (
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

type GreenAreaActionSheetProps = {
  areaName: string;
  treeCount: number;
  contactEmail?: string | null;
  isGeneratingDataPdf: boolean;
  isGeneratingMapPrint: boolean;
  onClose: () => void;
  onShare: () => void;
  onReminder: () => void;
  onExportPdf: () => void;
  onPrintMap: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

const GreenAreaActionSheet: React.FC<GreenAreaActionSheetProps> = ({
  areaName,
  treeCount,
  contactEmail,
  isGeneratingDataPdf,
  isGeneratingMapPrint,
  onClose,
  onShare,
  onReminder,
  onExportPdf,
  onPrintMap,
  onEdit,
  onDelete,
}) => {
  const hasTrees = treeCount > 0;
  const noTreesHint = t('Noch keine Bäume vorhanden');
  const treeCountLabel = treeCount === 1 ? t('1 Baum') : t('{count} Bäume', { count: treeCount });

  const header = (
    <div className="action-sheet-header">
      <span className="action-sheet-header__icon">
        <Icon name="tree" />
      </span>
      <span className="action-sheet-header__text">
        <span className="action-sheet-header__title">{areaName}</span>
        <span className="action-sheet-header__subtitle">{treeCountLabel}</span>
      </span>
      <button type="button" className="action-sheet-header__close" onClick={onClose} aria-label={t('Schließen')}>
        <Icon name="close" />
      </button>
    </div>
  );

  return (
    <AppBottomSheet
      title={t('Grünfläche Aktionen')}
      onClose={onClose}
      header={header}
      panelClassName="app-sheet__panel--actions"
    >
      <div data-tour="green-area-sheet">
        <div className="action-group__label">{t('Mit dem Kunden teilen')}</div>
        <div className="action-group">
          <ActionRow
            icon="link"
            tone="green"
            title={t('Kunden-Link teilen')}
            subtitle={t('Kunde sieht Bäume und Maßnahmen online')}
            onClick={onShare}
            dataTour="green-area-share"
          />
          <ActionRow
            icon="mail"
            tone="blue"
            title={t('Erinnerungsmail senden')}
            subtitle={
              !hasTrees
                ? noTreesHint
                : contactEmail
                  ? t('An {email}', { email: contactEmail })
                  : t('Zuerst E-Mail des Ansprechpartners hinterlegen')
            }
            onClick={onReminder}
            disabled={!hasTrees}
            dataTour="green-area-reminder"
          />
        </div>

        <div className="action-group__label">{t('Exportieren')}</div>
        <div className="action-group">
          <ActionRow
            icon="pdf"
            tone="orange"
            title={t('Baumdaten als PDF')}
            subtitle={
              isGeneratingDataPdf
                ? t('Exportiere PDF...')
                : hasTrees
                  ? t('Alle Bäume mit letzter Kontrolle')
                  : noTreesHint
            }
            onClick={onExportPdf}
            disabled={isGeneratingDataPdf || !hasTrees}
            dataTour="export-pdf"
          />
          <ActionRow
            icon="print"
            tone="purple"
            title={t('Karte drucken')}
            subtitle={
              isGeneratingMapPrint
                ? t('Bereite Karte vor...')
                : hasTrees
                  ? t('Lageplan mit allen Baumstandorten')
                  : noTreesHint
            }
            onClick={onPrintMap}
            disabled={isGeneratingMapPrint || !hasTrees}
          />
        </div>

        <div className="action-group">
          <ActionRow icon="edit" tone="gray" title={t('Grünfläche bearbeiten')} onClick={onEdit} />
          <ActionRow icon="trash" tone="red" title={t('Grünfläche löschen')} onClick={onDelete} danger />
        </div>
      </div>
    </AppBottomSheet>
  );
};

export default GreenAreaActionSheet;
