import React from 'react';
import { ActionRow, ActionSheet } from '@/shared/components/ActionSheet';
import { translate as t } from '@/shared/i18n';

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

  return (
    <ActionSheet title={areaName} subtitle={treeCountLabel} onClose={onClose} dataTour="green-area-sheet">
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
    </ActionSheet>
  );
};

export default GreenAreaActionSheet;
