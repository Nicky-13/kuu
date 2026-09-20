import { Ionicons } from '@expo/vector-icons';
import type { Job } from '@revo-fix/shared';
import { Pressable, View } from 'react-native';
import { isJobContactAvailable, useJobContact } from '../hooks/useJobContact';
import { useLocale } from '../hooks/useLocale';
import { usePhoneDialer } from '../hooks/usePhoneDialer';
import { Text } from './LocalizedText';

type ContactJob = Pick<Job, 'id' | 'status' | 'payment_status' | 'worker_id'>;

/**
 * The other party's phone number with a Call button, shown once a job has
 * been accepted. Renders nothing until the number has loaded (or if it isn't
 * available — job not accepted yet, already over, or a deleted account).
 */
export function ContactRow({ job, label }: { job: ContactJob; label: string }) {
  const { t } = useLocale();
  const { data: contact } = useJobContact(job);
  const dial = usePhoneDialer();

  // A disabled query still returns whatever it cached while the job was open, so check the window here too.
  if (!contact || !isJobContactAvailable(job)) return null;

  return (
    <View className="mt-3 flex-row items-center rounded-2xl bg-brand-50 px-3 py-2.5">
      <View className="h-9 w-9 items-center justify-center rounded-full bg-white">
        <Ionicons name="call" size={16} color="#1d5aa8" />
      </View>
      <View className="ml-3 flex-1">
        <Text className="text-[11px] font-medium text-brand-700" numberOfLines={1}>
          {label}
        </Text>
        <Text className="text-sm font-bold text-gray-900" numberOfLines={1} selectable>
          {contact.phone_number}
        </Text>
      </View>
      <Pressable
        onPress={() => dial(contact.phone_number)}
        accessibilityRole="button"
        accessibilityLabel={t('contact.call')}
        className="rounded-full bg-brand-500 px-4 py-2 active:opacity-80"
      >
        <Text className="text-xs font-bold text-white">{t('contact.call')}</Text>
      </Pressable>
    </View>
  );
}

/** Compact round call button for tight spots (chat header, home booking card). Hidden until the number is available. */
export function CallIconButton({ job, size = 40 }: { job: ContactJob; size?: number }) {
  const { t } = useLocale();
  const { data: contact } = useJobContact(job);
  const dial = usePhoneDialer();

  // A disabled query still returns whatever it cached while the job was open, so check the window here too.
  if (!contact || !isJobContactAvailable(job)) return null;

  return (
    <Pressable
      onPress={() => dial(contact.phone_number)}
      accessibilityRole="button"
      accessibilityLabel={t('contact.call')}
      style={{ width: size, height: size, borderRadius: size / 2 }}
      className="items-center justify-center bg-emerald-50 active:opacity-80"
    >
      <Ionicons name="call" size={size * 0.45} color="#059669" />
    </Pressable>
  );
}
