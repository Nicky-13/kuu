import { Linking } from 'react-native';
import { alert } from '../lib/alert';
import { useLocale } from './useLocale';

/**
 * Opens the phone dialer. Where nothing can handle tel: (a desktop browser,
 * the iOS Simulator) it falls back to an alert showing the number so it can
 * still be read out and dialled by hand.
 */
export function usePhoneDialer() {
  const { t } = useLocale();

  return async (phone: string) => {
    const url = `tel:${phone.replace(/\s+/g, '')}`;
    try {
      if (!(await Linking.canOpenURL(url))) throw new Error('tel not supported');
      await Linking.openURL(url);
    } catch {
      alert(t('contact.couldNotCall'), t('contact.couldNotCallMessage', { phone }));
    }
  };
}
