import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { useAuth } from '../hooks/useAuth';
import { Text } from './LocalizedText';
import { useLocale } from '../hooks/useLocale';

export function VerificationBanner() {
  const { workerProfile } = useAuth();
  const { t } = useLocale();

  if (!workerProfile || workerProfile.is_verified) return null;

  return (
    <View className="flex-row items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-3">
      <Ionicons name="time-outline" size={18} color="#b45309" />
      <Text className="flex-1 text-sm font-medium text-amber-800">{t('verification.pendingMessage')}</Text>
    </View>
  );
}
