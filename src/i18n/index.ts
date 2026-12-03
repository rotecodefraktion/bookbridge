/**
 * Minimal, dependency-free i18n for the plugin UI.
 *
 * - English is the reference and fallback locale.
 * - The `language` setting is either a supported locale or `auto`.
 * - `auto` uses the Obsidian interface language, then the system (OS /
 *   browser) language, and falls back to English when neither is supported.
 *
 * Only text shown in the Obsidian UI is translated. Content written into
 * notes or sent to BookStack is never localized, so that switching the
 * language does not change synced files.
 */
import * as obsidian from 'obsidian';
import { en, TranslationKey, Translations } from './locales/en';
import { de } from './locales/de';
import { it } from './locales/it';
import { fr } from './locales/fr';
import { es } from './locales/es';

export type { TranslationKey } from './locales/en';

export const SUPPORTED_LOCALES = ['en', 'de', 'it', 'fr', 'es'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export type LanguageSetting = 'auto' | Locale;

export const DEFAULT_LOCALE: Locale = 'en';

const TRANSLATIONS: Record<Locale, Translations> = { en, de, it, fr, es };

/** Native language names, shown in the language dropdown (never translated). */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  de: 'Deutsch',
  it: 'Italiano',
  fr: 'Français',
  es: 'Español',
};

let currentLocale: Locale = DEFAULT_LOCALE;

/** Map a language tag such as `de`, `de-AT` or `pt_BR` to a supported locale. */
export function matchLocale(tag: string | null | undefined): Locale | null {
  if (!tag) return null;
  const base = tag.trim().toLowerCase().split(/[-_]/)[0];
  return (SUPPORTED_LOCALES as readonly string[]).includes(base) ? (base as Locale) : null;
}

/** Language configured in Obsidian (Settings → General → Language), if known. */
function obsidianLanguage(): string | null {
  // `getLanguage()` exists since Obsidian 1.8.7; older versions keep the
  // choice in localStorage and set moment's locale accordingly.
  const api = obsidian as { getLanguage?: () => string };
  if (typeof api.getLanguage === 'function') {
    try {
      return api.getLanguage();
    } catch {
      // fall through
    }
  }
  try {
    const stored = globalThis.localStorage?.getItem('language');
    if (stored) return stored;
  } catch {
    // localStorage not available
  }
  return null;
}

/** Language of the operating system / browser runtime, if known. */
function systemLanguage(): string | null {
  const nav = (globalThis as { navigator?: { language?: string } }).navigator;
  return nav?.language ?? null;
}

/**
 * Locale picked by the `auto` setting: the Obsidian language when the plugin
 * supports it, otherwise the system language, otherwise English.
 */
export function detectLocale(
  sources: { obsidian?: string | null; system?: string | null } = {
    obsidian: obsidianLanguage(),
    system: systemLanguage(),
  },
): Locale {
  return matchLocale(sources.obsidian) ?? matchLocale(sources.system) ?? DEFAULT_LOCALE;
}

/** Resolve a `language` setting to the locale that will actually be used. */
export function resolveLocale(setting: LanguageSetting | string | undefined): Locale {
  if (!setting || setting === 'auto') return detectLocale();
  return matchLocale(setting) ?? DEFAULT_LOCALE;
}

/** Apply the `language` setting. Call on load and whenever the setting changes. */
export function setLanguage(setting: LanguageSetting | string | undefined): Locale {
  currentLocale = resolveLocale(setting);
  return currentLocale;
}

export function getLocale(): Locale {
  return currentLocale;
}

/**
 * Translate a key for the current locale, falling back to English.
 * `{name}` placeholders are replaced with the matching entry of `vars`;
 * unknown placeholders are left as they are.
 */
export function t(key: TranslationKey, vars?: Record<string, string | number>): string {
  const template = TRANSLATIONS[currentLocale][key] ?? en[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

/** All locale tables, exposed for tests. */
export const ALL_TRANSLATIONS: Readonly<Record<Locale, Translations>> = TRANSLATIONS;
