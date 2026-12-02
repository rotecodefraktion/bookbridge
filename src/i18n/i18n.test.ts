import { describe, it, expect, afterEach } from 'vitest';
import {
  ALL_TRANSLATIONS,
  SUPPORTED_LOCALES,
  detectLocale,
  matchLocale,
  resolveLocale,
  setLanguage,
  t,
} from './index';
import { en } from './locales/en';

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

describe('i18n: locale tables', () => {
  for (const locale of SUPPORTED_LOCALES) {
    it(`${locale} defines every English key with a non-empty string`, () => {
      const table = ALL_TRANSLATIONS[locale];
      expect(Object.keys(table).sort()).toEqual(Object.keys(en).sort());
      for (const [key, value] of Object.entries(table)) {
        expect(value.trim(), `${locale}.${key}`).not.toBe('');
      }
    });

    it(`${locale} uses the same placeholders as English`, () => {
      const table = ALL_TRANSLATIONS[locale];
      for (const key of Object.keys(en) as (keyof typeof en)[]) {
        expect(placeholders(table[key]), `${locale}.${key}`).toEqual(placeholders(en[key]));
      }
    });
  }
});

describe('i18n: locale detection', () => {
  it('matches language tags to supported locales', () => {
    expect(matchLocale('de')).toBe('de');
    expect(matchLocale('de-AT')).toBe('de');
    expect(matchLocale('it_IT')).toBe('it');
    expect(matchLocale('FR')).toBe('fr');
    expect(matchLocale('pt-BR')).toBeNull();
    expect(matchLocale('')).toBeNull();
    expect(matchLocale(undefined)).toBeNull();
  });

  it('prefers the Obsidian language, then the system language, then English', () => {
    expect(detectLocale({ obsidian: 'es', system: 'it-IT' })).toBe('es');
    expect(detectLocale({ obsidian: 'ja', system: 'it-IT' })).toBe('it');
    expect(detectLocale({ obsidian: null, system: 'fr-CA' })).toBe('fr');
    expect(detectLocale({ obsidian: 'ja', system: 'zh-CN' })).toBe('en');
    expect(detectLocale({})).toBe('en');
  });

  it('uses an explicit setting and ignores unknown values', () => {
    expect(resolveLocale('de')).toBe('de');
    expect(resolveLocale('xx')).toBe('en');
  });
});

describe('i18n: t()', () => {
  afterEach(() => {
    setLanguage('en');
  });

  it('translates into the selected language', () => {
    setLanguage('it');
    expect(t('status.ready')).toBe('Pronto');
    setLanguage('de');
    expect(t('status.ready')).toBe('Bereit');
  });

  it('fills placeholders and keeps unknown ones', () => {
    expect(t('notice.booksLoaded', { count: 3 })).toBe('Loaded 3 books');
    expect(t('status.pullingPage', { current: 1, total: 2 })).toBe('Pulling 1/2: {name}');
  });
});
