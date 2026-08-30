import { forwardRef } from 'react';
import { Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps } from 'react-native';
import { useLocale } from '../hooks/useLocale';

/**
 * Explicit lineHeight per Tailwind text-size class, read directly out of the
 * className string and applied as an inline style. Myanmar script needs
 * roughly ~1.9-2x font-size in line-height (stacked consonants + vowel signs
 * extend well above/below where Latin glyphs do), which is far more than
 * Tailwind's default ~1.2-1.5x — and setting it via tailwind.config.js's
 * fontSize scale turned out not to reliably take effect (NativeWind resolves
 * className at a layer this component can't confirm/inspect, and the result
 * was inconsistent). Reading the raw className string ourselves and applying
 * an inline style sidesteps that entirely: inline style always wins in RN
 * regardless of how className got resolved.
 */
const MYANMAR_LINE_HEIGHT: [RegExp, number][] = [
  [/\btext-xs\b/, 24],
  [/\btext-sm\b/, 27],
  [/\btext-base\b/, 30],
  [/\btext-lg\b/, 34],
  [/\btext-xl\b/, 38],
  [/\btext-2xl\b/, 45],
  [/\btext-3xl\b/, 56],
];

function myanmarLineHeight(className?: string): number | undefined {
  if (!className) return undefined;
  for (const [pattern, lineHeight] of MYANMAR_LINE_HEIGHT) {
    if (pattern.test(className)) return lineHeight;
  }
  return 26; // no known size class present (e.g. size set via a custom style) — reasonable default
}

/**
 * Drop-in replacements for RN's Text/TextInput that apply Noto Sans Myanmar
 * and a Myanmar-appropriate line-height when the app is in Burmese. RN has
 * no CSS-style inheritance, so there's no way to set this once "at the
 * root" — every Text/TextInput needs it, which is why these exist as
 * swap-in replacements (see the import in each screen:
 * `import { Text, TextInput } from '../../src/components/LocalizedText'`
 * instead of importing them from 'react-native').
 */
export const Text = forwardRef<RNText, TextProps>(function Text({ style, className, ...props }, ref) {
  const { locale } = useLocale();
  if (locale !== 'my') {
    return <RNText ref={ref} className={className} {...props} style={style} />;
  }
  const lineHeight = myanmarLineHeight(className);
  return (
    <RNText
      ref={ref}
      className={className}
      {...props}
      style={[style, { fontFamily: 'NotoSansMyanmar', lineHeight }]}
    />
  );
});

export const TextInput = forwardRef<RNTextInput, TextInputProps>(function TextInput(
  { style, className, ...props },
  ref
) {
  const { locale } = useLocale();
  if (locale !== 'my') {
    return <RNTextInput ref={ref} className={className} {...props} style={style} />;
  }
  const lineHeight = myanmarLineHeight(className);
  return (
    <RNTextInput
      ref={ref}
      className={className}
      {...props}
      style={[style, { fontFamily: 'NotoSansMyanmar', lineHeight }]}
    />
  );
});
