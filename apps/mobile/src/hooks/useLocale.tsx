import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_LOCALE, translations, type Locale } from '@revo-fix/shared';
import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { currentFontLocale } from '../lib/font-locale';

const STORAGE_KEY = 'revo-fix-locale';

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (path: string, params?: Record<string, string | number>) => string;
}

const LocaleContext = createContext<LocaleContextValue | undefined>(undefined);

/** Reads a dot-path like "myJobs.emptyState" out of a nested dictionary object. */
function resolve(dict: unknown, path: string): string {
  const value = path
    .split('.')
    .reduce<unknown>((acc, key) => (acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[key] : undefined), dict);
  return typeof value === 'string' ? value : path;
}

function interpolate(text: string, params?: Record<string, string | number>): string {
  if (!params) return text;
  return Object.entries(params).reduce((acc, [key, value]) => acc.split(`{{${key}}}`).join(String(value)), text);
}

export function LocaleProvider({ children }: PropsWithChildren) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
      if (stored === 'my' || stored === 'en') {
        currentFontLocale.value = stored;
        setLocaleState(stored);
      }
    });
  }, []);

  const setLocale = (next: Locale) => {
    currentFontLocale.value = next;
    setLocaleState(next);
    AsyncStorage.setItem(STORAGE_KEY, next);
  };

  const value = useMemo<LocaleContextValue>(() => {
    const dict = translations[locale];
    return {
      locale,
      setLocale,
      t: (path, params) => interpolate(resolve(dict, path), params),
    };
  }, [locale]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useLocale must be used within a LocaleProvider');
  return ctx;
}
