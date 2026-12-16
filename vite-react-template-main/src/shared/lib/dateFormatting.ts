import { getLocale } from '@/shared/i18n';
import type { Language } from '@/shared/settings/settingsStore';

const formatters = new Map<string, Intl.DateTimeFormat>();

const getFormatter = (locale: string) => {
  let formatter = formatters.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
    formatters.set(locale, formatter);
  }
  return formatter;
};

/**
 * Formatiert ein Datum in der eingestellten App-Sprache.
 * PDF-Berichte geben `language: 'de'` mit, damit Dokumente fuer Kunden immer deutsch bleiben.
 */
export const formatDateDisplay = (value?: string | Date | null, fallback = '-', language?: Language) => {
  if (value == null || value === '') {
    return fallback;
  }

  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.valueOf())) {
    return typeof value === 'string' ? value : fallback;
  }

  return getFormatter(getLocale(language)).format(parsed);
};
