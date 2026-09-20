import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';
import { alert } from '../lib/alert';
import { Text } from './LocalizedText';
import { useUpdateAvatar } from '../hooks/useAvatar';
import { useLocale } from '../hooks/useLocale';

export function AvatarPicker({
  avatarUrl,
  fallbackLetter,
  size = 80,
}: {
  avatarUrl: string | null | undefined;
  fallbackLetter: string;
  size?: number;
}) {
  const { t } = useLocale();
  const updateAvatar = useUpdateAvatar();

  const pickPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      alert(t('newJob.permissionNeededTitle'), t('newJob.permissionNeededMessage'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      quality: 0.6,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (result.canceled) return;

    const uri = result.assets[0]?.uri;
    if (!uri) return;

    updateAvatar.mutate(uri, {
      onError: (error) => alert(t('profile.couldNotUploadPhoto'), error.message),
    });
  };

  return (
    <Pressable onPress={pickPhoto} disabled={updateAvatar.isPending} className="items-center">
      <View
        style={{ width: size, height: size, borderRadius: size / 2 }}
        className="items-center justify-center overflow-hidden bg-brand-100"
      >
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={{ width: size, height: size }} />
        ) : (
          <Text style={{ fontSize: size * 0.32 }} className="font-bold text-brand-700">
            {fallbackLetter}
          </Text>
        )}
        {updateAvatar.isPending ? (
          <View className="absolute inset-0 items-center justify-center bg-black/40">
            <ActivityIndicator color="#ffffff" />
          </View>
        ) : null}
      </View>
      <View className="mt-2 flex-row items-center">
        <Ionicons name="camera-outline" size={14} color="#1d5aa8" />
        <Text className="ml-1 text-xs font-medium text-brand-600">
          {updateAvatar.isPending ? t('profile.uploadingPhoto') : t('profile.changePhoto')}
        </Text>
      </View>
    </Pressable>
  );
}
