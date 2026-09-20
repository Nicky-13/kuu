import { SUPPORT_CONTACT } from '@revo-fix/shared';
import { Linking } from 'react-native';
import { alert } from '../lib/alert';
import { useLocale } from './useLocale';

/**
 * Linking.openURL rejects when nothing on the device can handle the URL —
 * e.g. tel: on the iOS Simulator (no telephony) or mailto: with no mail
 * account configured. Calling it bare, as both profile screens used to,
 * surfaces as an unhandled promise rejection instead of useful feedback.
 * canOpenURL + a fallback alert with the raw contact info fixes both.
 */
export function useSupportContact() {
  const { t } = useLocale();

  const callSupport = async () => {
    const url = `tel:${SUPPORT_CONTACT.phone}`;
    try {
      if (!(await Linking.canOpenURL(url))) throw new Error('tel not supported');
      await Linking.openURL(url);
    } catch {
      alert(t('profile.couldNotCall'), t('profile.couldNotCallMessage', { phone: SUPPORT_CONTACT.phone }));
    }
  };

  const emailSupport = async () => {
    const url = `mailto:${SUPPORT_CONTACT.email}`;
    try {
      if (!(await Linking.canOpenURL(url))) throw new Error('mailto not supported');
      await Linking.openURL(url);
    } catch {
      alert(t('profile.couldNotEmail'), t('profile.couldNotEmailMessage', { email: SUPPORT_CONTACT.email }));
    }
  };

  return { callSupport, emailSupport };
}
