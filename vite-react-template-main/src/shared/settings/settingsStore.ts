/**
 * Zentrale App-Einstellungen (Darstellung, Sprache).
 *
 * Die Werte liegen im localStorage dieses Geraets und gelten fuer alle Benutzer dieses Browsers.
 * Der Store ist absichtlich ohne React-Provider gebaut, damit auch Hilfsfunktionen ausserhalb von
 * Komponenten (z. B. Datumsformatierung) die aktuelle Sprache lesen koennen.
 * index.html liest denselben Schluessel vor dem ersten Rendern, damit es beim Laden nicht flackert.
 */

export type ThemePreference = 'system' | 'light' | 'dark';
export type Language = 'de' | 'en';

export type AppSettings = {
  theme: ThemePreference;
  language: Language;
};

export const SETTINGS_STORAGE_KEY = 'bms-settings';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  language: 'de',
};

const THEME_COLORS = { light: '#f2f2f7', dark: '#000000' } as const;

const isTheme = (value: unknown): value is ThemePreference =>
  value === 'system' || value === 'light' || value === 'dark';
const isLanguage = (value: unknown): value is Language => value === 'de' || value === 'en';

const readStoredSettings = (): AppSettings => {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_SETTINGS;
    }
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      theme: isTheme(parsed.theme) ? parsed.theme : DEFAULT_SETTINGS.theme,
      language: isLanguage(parsed.language) ? parsed.language : DEFAULT_SETTINGS.language,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
};

let currentSettings: AppSettings = typeof window === 'undefined' ? DEFAULT_SETTINGS : readStoredSettings();
const listeners = new Set<() => void>();

const systemPrefersDark = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-color-scheme: dark)').matches;

export const resolveTheme = (theme: ThemePreference): 'light' | 'dark' =>
  theme === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : theme;

const applyToDocument = (settings: AppSettings) => {
  if (typeof document === 'undefined') {
    return;
  }
  const root = document.documentElement;
  const resolved = resolveTheme(settings.theme);
  root.setAttribute('data-bs-theme', resolved);
  root.setAttribute('lang', settings.language);

  // Statusleisten-Farbe (iOS/Android) an die gewaehlte Darstellung koppeln.
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    if (settings.theme === 'system') {
      const media = meta.getAttribute('media') ?? '';
      meta.content = media.includes('dark') ? THEME_COLORS.dark : THEME_COLORS.light;
    } else {
      meta.content = THEME_COLORS[resolved];
    }
  });
};

const emit = () => listeners.forEach((listener) => listener());

export const getSettings = (): AppSettings => currentSettings;

export const subscribeSettings = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const updateSettings = (patch: Partial<AppSettings>) => {
  currentSettings = { ...currentSettings, ...patch };
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(currentSettings));
  } catch {
    // Privater Modus o. Ae.: Einstellung gilt dann nur fuer diese Sitzung.
  }
  applyToDocument(currentSettings);
  emit();
};

export const resetSettings = () => updateSettings(DEFAULT_SETTINGS);

if (typeof window !== 'undefined') {
  applyToDocument(currentSettings);

  if (typeof window.matchMedia === 'function') {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemChange = () => {
      if (currentSettings.theme === 'system') {
        applyToDocument(currentSettings);
        emit();
      }
    };
    media.addEventListener?.('change', handleSystemChange);
  }

  // Aenderungen aus anderen Tabs uebernehmen.
  window.addEventListener('storage', (event) => {
    if (event.key === SETTINGS_STORAGE_KEY) {
      currentSettings = readStoredSettings();
      applyToDocument(currentSettings);
      emit();
    }
  });
}
