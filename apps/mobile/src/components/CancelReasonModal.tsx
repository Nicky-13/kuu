import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { Text, TextInput } from './LocalizedText';
import { useLocale } from '../hooks/useLocale';

/** Required when cancelling a job that's already 'arrived'/'in_progress' — see schema.sql section 23. */
export function CancelReasonModal({
  visible,
  onDismiss,
  onSubmit,
  isSubmitting,
}: {
  visible: boolean;
  onDismiss: () => void;
  onSubmit: (reason: string) => void;
  isSubmitting: boolean;
}) {
  const { t } = useLocale();
  const [reason, setReason] = useState('');

  const handleSubmit = () => {
    if (!reason.trim()) return;
    onSubmit(reason.trim());
    setReason('');
  };

  const handleDismiss = () => {
    setReason('');
    onDismiss();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleDismiss}>
      <View className="flex-1 items-center justify-center bg-black/40 px-6">
        <View className="w-full rounded-2xl bg-white p-5">
          <Text className="text-lg font-bold text-gray-900">{t('cancelReason.title')}</Text>
          <Text className="mt-1 text-sm text-gray-500">{t('cancelReason.subtitle')}</Text>
          <TextInput
            value={reason}
            onChangeText={setReason}
            multiline
            numberOfLines={3}
            placeholder={t('cancelReason.placeholder')}
            className="mt-3 min-h-[80px] rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-base"
            textAlignVertical="top"
          />
          <View className="mt-4 flex-row gap-2">
            <Pressable
              onPress={handleDismiss}
              className="flex-1 rounded-xl border border-gray-200 py-2.5 active:opacity-80"
            >
              <Text className="text-center text-sm font-semibold text-gray-600">{t('common.cancel')}</Text>
            </Pressable>
            <Pressable
              onPress={handleSubmit}
              disabled={isSubmitting || !reason.trim()}
              className="flex-1 rounded-xl bg-red-500 py-2.5 active:opacity-80 disabled:opacity-50"
            >
              <Text className="text-center text-sm font-semibold text-white">
                {isSubmitting ? t('cancelReason.submitting') : t('cancelReason.submit')}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
