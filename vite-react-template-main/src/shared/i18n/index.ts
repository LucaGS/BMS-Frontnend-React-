import { useCallback } from "react";
import { getSettings, type Language } from "@/shared/settings/settingsStore";
import { useSettings } from "@/shared/settings/useSettings";
import { en } from "./en";

/**
 * Leichtgewichtige Uebersetzung der festen UI-Texte.
 *
 * Schluessel ist der deutsche Originaltext, damit der Code lesbar bleibt und fehlende
 * Uebersetzungen automatisch auf Deutsch zurueckfallen. Platzhalter: `{name}`.
 * Vom Benutzer erfasste Inhalte (Baumnamen, Notizen, Grünflächen ...) werden nie uebersetzt.
 */

export type TranslationVars = Record<string, string | number>;

const dictionaries: Record<Language, Record<string, string>> = {
  de: {},
  en,
};

const interpolate = (text: string, vars?: TranslationVars) =>
  vars
    ? text.replace(/\{(\w+)\}/g, (match, key: string) =>
        key in vars ? String(vars[key]) : match,
      )
    : text;

export const translate = (
  text: string,
  vars?: TranslationVars,
  language: Language = getSettings().language,
) => {
  const dictionary = dictionaries[language];
  // Manche Konfig-Labels enthalten Leerzeichen am Ende; die sollen nicht zu fehlenden Übersetzungen führen.
  return interpolate(dictionary[text] ?? dictionary[text.trim()] ?? text, vars);
};

export type TranslateFn = (text: string, vars?: TranslationVars) => string;

export const useT = (): TranslateFn => {
  const [{ language }] = useSettings();
  return useCallback(
    (text: string, vars?: TranslationVars) => translate(text, vars, language),
    [language],
  );
};

export const getLocale = (language: Language = getSettings().language) =>
  language === "en" ? "en-GB" : "de-DE";
