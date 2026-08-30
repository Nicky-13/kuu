import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { Text } from './LocalizedText';
import { useLocale } from '../hooks/useLocale';

/** Persistent sign-in affordance shown on every guest (signed-out) screen. */
export function GuestSignInButton() {
  const { t } = useLocale();
  return (
    <Pressable
      onPress={() => router.push('/(auth)/sign-in')}
      className="flex-row items-center rounded-full bg-brand-500 px-3.5 py-2 active:opacity-80"
    >
      <Ionicons name="log-in-outline" size={15} color="#ffffff" />
      <Text className="ml-1.5 text-xs font-semibold text-white">{t('guest.signInButton')}</Text>
    </Pressable>
  );
}
