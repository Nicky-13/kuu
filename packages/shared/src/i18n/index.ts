import { en } from './en';
import { my } from './my';

export type { Dictionary } from './types';
export { en } from './en';
export { my } from './my';

export type Locale = 'my' | 'en';

export const DEFAULT_LOCALE: Locale = 'my';

export const translations = { my, en } as const;

export const LOCALE_LABELS: Record<Locale, string> = {
  my: 'မြန်မာ',
  en: 'English',
};
