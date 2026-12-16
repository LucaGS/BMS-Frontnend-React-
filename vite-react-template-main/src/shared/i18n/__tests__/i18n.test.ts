import { afterEach, describe, expect, it } from 'vitest';
import { translate } from '@/shared/i18n';
import { en } from '@/shared/i18n/en';
import { formatDateDisplay } from '@/shared/lib/dateFormatting';
import { getSettings, resetSettings, SETTINGS_STORAGE_KEY, updateSettings } from '@/shared/settings/settingsStore';

const sources = import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/__tests__/**', '!/src/**/*Pdf*'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

describe('i18n', () => {
  afterEach(() => resetSettings());

  it('falls back to German and interpolates', () => {
    expect(translate('Bäume')).toBe('Bäume');
    updateSettings({ language: 'en' });
    expect(translate('Bäume')).toBe('Trees');
    expect(translate('Nicht übersetzt')).toBe('Nicht übersetzt');
    expect(translate('Bild {current} von {total}', { current: 2, total: 5 })).toBe('Photo 2 of 5');
    expect(translate('Totholz ')).toBe('Deadwood');
  });

  it('persists settings and applies them to the document', () => {
    updateSettings({ theme: 'dark', language: 'en' });
    expect(JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}')).toEqual({ theme: 'dark', language: 'en' });
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('dark');
    expect(document.documentElement.getAttribute('lang')).toBe('en');
    updateSettings({ theme: 'light' });
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('light');
    expect(getSettings().language).toBe('en');
  });

  it('formats dates in the UI language unless a language is forced', () => {
    updateSettings({ language: 'en' });
    expect(formatDateDisplay('2026-03-04T12:00:00Z')).toBe('04/03/2026');
    expect(formatDateDisplay('2026-03-04T12:00:00Z', '-', 'de')).toBe('04.03.2026');
  });

  it('has an English translation for every literal UI text', () => {
    const missing = new Set<string>();
    const pattern = /\bt\(\s*'((?:[^'\\]|\\.)+)'/g;
    for (const [file, code] of Object.entries(sources)) {
      for (const match of code.matchAll(pattern)) {
        const key = match[1].replace(/\\'/g, "'");
        if (!(key in en) && !(key.trim() in en)) {
          missing.add(`${file}: ${key}`);
        }
      }
    }
    expect([...missing]).toEqual([]);
  });
});
