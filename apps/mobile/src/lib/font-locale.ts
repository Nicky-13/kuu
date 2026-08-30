import type { Locale } from '@revo-fix/shared';

/**
 * Plain mutable ref (not React state) so the Text/TextInput font patch in
 * global-font.ts can read the current locale synchronously during render,
 * without every Text needing to call useLocale() itself.
 */
export const currentFontLocale: { value: Locale } = { value: 'my' };
