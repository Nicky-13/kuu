import type { Locale } from '@revo-fix/shared';
import { Pressable, View } from 'react-native';
import { useLocale } from '../hooks/useLocale';
import { Text } from './LocalizedText';

const OPTIONS: Locale[] = ['my', 'en'];

export function LanguageSwitch() {
  const { locale, setLocale, t } = useLocale();

  return (
    <View className="flex-row rounded-full bg-gray-100 p-1.5">
      {OPTIONS.map((option) => {
        const isActive = locale === option;
        return (
          <Pressable
            key={option}
            onPress={() => setLocale(option)}
            className={`rounded-full px-3 py-2 ${isActive ? 'bg-brand-500' : ''}`}
          >
            <Text
              className={`text-xs font-semibold ${isActive ? 'text-white' : 'text-gray-600'}`}
              // The Burmese label is always Burmese script, even while the app
              // itself is displaying English — force the font regardless of locale.
              style={option === 'my' ? { fontFamily: 'NotoSansMyanmar' } : undefined}
            >
              {option === 'my' ? t('common.burmese') : t('common.english')}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
