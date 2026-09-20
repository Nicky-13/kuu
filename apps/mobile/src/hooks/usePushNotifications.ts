import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { alert } from '../lib/alert';
import { useAuth } from './useAuth';
import { useLocale } from './useLocale';
import { supabase } from '../lib/supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/**
 * Registers this device's Expo push token once signed in, and routes a
 * tapped notification to the relevant job/chat screen.
 *
 * Requires a physical device and, for reliable delivery, an EAS dev build —
 * Expo Go's remote push support is limited/removed on current SDKs, so this
 * may register a token that never actually receives anything there. Safe to
 * call regardless: every step below no-ops quietly (not signed in, no
 * device, permission denied, no EAS project id) rather than throwing.
 */
export function usePushNotifications() {
  const { session } = useAuth();
  const { t } = useLocale();

  useEffect(() => {
    if (!session?.user.id) return;
    const userId = session.user.id;

    const finishRegistration = async () => {
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('default', {
          name: 'default',
          importance: Notifications.AndroidImportance.DEFAULT,
        });
      }

      const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
      if (!projectId) return;

      const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });

      await supabase
        .from('push_tokens')
        .upsert({ user_id: userId, token, platform: Platform.OS }, { onConflict: 'user_id,token' });
    };

    const register = async () => {
      if (!Device.isDevice) return;

      const { status: existingStatus } = await Notifications.getPermissionsAsync();

      if (existingStatus === 'granted') {
        await finishRegistration();
        return;
      }

      // Already asked before (and declined) — the OS won't show its dialog
      // again either way, and re-prompting ourselves every launch would just
      // be nagging.
      if (existingStatus !== 'undetermined') return;

      // A cold OS permission dialog with zero context tends to just get
      // denied — show our own explanation first, and only ask the OS if
      // they actually want it.
      alert(t('notifications.primerTitle'), t('notifications.primerMessage'), [
        { text: t('notifications.primerNotNow'), style: 'cancel' },
        {
          text: t('notifications.primerEnable'),
          onPress: () => {
            Notifications.requestPermissionsAsync()
              .then(({ status }) => (status === 'granted' ? finishRegistration() : undefined))
              .catch(() => {
                // Best-effort — see the outer catch below.
              });
          },
        },
      ]);
    };

    register().catch(() => {
      // Best-effort — a failed registration just means no push for this
      // device until it succeeds later, not a broken app.
    });
  }, [session?.user.id, t]);

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const jobId = response.notification.request.content.data?.job_id as string | undefined;
      const type = response.notification.request.content.data?.type as string | undefined;
      if (!jobId) return;
      router.push(type === 'chat_message' ? `/chat/${jobId}` : '/');
    });
    return () => subscription.remove();
  }, []);
}
