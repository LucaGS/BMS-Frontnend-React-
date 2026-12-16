import { formatDateDisplay } from '@/shared/lib/dateFormatting';
import { translate } from '@/shared/i18n';
import type { Language } from '@/shared/settings/settingsStore';

export type NextInspectionStatus = {
  label: string;
  shortLabel: string;
  relativeLabel: string | null;
  daysDifference: number | null;
  isOverdue: boolean;
  hasValue: boolean;
  parsedDate: Date | null;
};

export const getNextInspectionStatus = (value?: string | null, language?: Language): NextInspectionStatus => {
  const t = (text: string, vars?: Record<string, number>) => translate(text, vars, language);
  if (!value) {
    return {
      label: t('Keine geplant'),
      shortLabel: t('Keine geplant'),
      relativeLabel: null,
      daysDifference: null,
      isOverdue: false,
      hasValue: false,
      parsedDate: null,
    };
  }

  const parsed = new Date(value);
  // Das Backend liefert fuer noch nie kontrollierte Baeume das Default-Datum 0001-01-01.
  if (!Number.isNaN(parsed.valueOf()) && parsed.getFullYear() < 1900) {
    return getNextInspectionStatus(null, language);
  }
  if (Number.isNaN(parsed.valueOf())) {
    return {
      label: value,
      shortLabel: value,
      relativeLabel: null,
      daysDifference: null,
      isOverdue: false,
      hasValue: true,
      parsedDate: null,
    };
  }

  const label = formatDateDisplay(parsed, value, language);
  const now = Date.now();
  const diffMs = parsed.getTime() - now;
  const daysDifference = Math.round(diffMs / (1000 * 60 * 60 * 24));
  const isOverdue = diffMs < 0;

  let relativeLabel: string | null = null;
  const absDays = Math.abs(daysDifference);
  if (absDays === 0) {
    relativeLabel = isOverdue ? t('Fällig seit heute') : t('Fällig heute');
  } else {
    relativeLabel = isOverdue
      ? t(absDays === 1 ? 'Fällig seit {days} Tag' : 'Fällig seit {days} Tagen', { days: absDays })
      : t(absDays === 1 ? 'Fällig in {days} Tag' : 'Fällig in {days} Tagen', { days: absDays });
  }

  return {
    label,
    shortLabel: formatDateDisplay(parsed, value, language),
    relativeLabel,
    daysDifference,
    isOverdue,
    hasValue: true,
    parsedDate: parsed,
  };
};

export const getNextInspectionDaysLabel = (status: NextInspectionStatus, language?: Language) => {
  const t = (text: string, vars?: Record<string, number>) => translate(text, vars, language);
  if (!status.hasValue) {
    return t('Keine geplant');
  }

  if (status.daysDifference === null) {
    return status.label;
  }

  if (status.daysDifference === 0) {
    return t('Heute fällig');
  }

  const absDays = Math.abs(status.daysDifference);
  return status.daysDifference < 0
    ? t(absDays === 1 ? 'Seit {days} Tag fällig' : 'Seit {days} Tagen fällig', { days: absDays })
    : t(absDays === 1 ? 'In {days} Tag' : 'In {days} Tagen', { days: absDays });
};
