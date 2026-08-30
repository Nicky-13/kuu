import { router } from 'expo-router';
import { Alert, Pressable } from 'react-native';
import { Text } from './LocalizedText';
import { useLocale } from '../hooks/useLocale';
import { useDeleteAccount } from '../hooks/useProfile';

/** Shared by both customer and worker profile screens. */
export function DeleteAccountSection() {
  const { t } = useLocale();
  const deleteAccount = useDeleteAccount();

  const handleDelete = () => {
    Alert.alert(t('profile.deleteAccountTitle'), t('profile.deleteAccountMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('profile.deleteAccountConfirm'),
        style: 'destructive',
        onPress: () =>
          deleteAccount.mutate(undefined, {
            onSuccess: () => {
              router.replace('/(guest)');
              Alert.alert(t('profile.accountDeletedTitle'), t('profile.accountDeletedMessage'));
            },
            onError: (error) => Alert.alert(t('profile.couldNotDeleteAccount'), error.message),
          }),
      },
    ]);
  };

  return (
    <Pressable onPress={handleDelete} disabled={deleteAccount.isPending} className="mt-3 py-2">
      <Text className="text-center text-sm font-medium text-red-400">{t('profile.deleteAccountButton')}</Text>
    </Pressable>
  );
}
