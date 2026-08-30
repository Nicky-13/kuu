import { useMutation } from '@tanstack/react-query';
import { decode } from 'base64-arraybuffer';
import * as FileSystem from 'expo-file-system';
import { useAuth } from './useAuth';
import { supabase } from '../lib/supabase';

/** Uploads a locally-picked photo to the avatars bucket and updates the
 * signed-in user's profile row. Same base64-decode approach as job photos —
 * fetch().blob() doesn't reliably serialize into the Supabase upload request
 * on React Native. */
export function useUpdateAvatar() {
  const { session, refreshProfile } = useAuth();

  return useMutation({
    mutationFn: async (photoUri: string) => {
      const userId = session?.user.id;
      if (!userId) throw new Error('Not signed in');

      const extension = photoUri.split('.').pop()?.toLowerCase() ?? 'jpg';
      const contentType = extension === 'png' ? 'image/png' : 'image/jpeg';
      const path = `${userId}/avatar-${Date.now()}.${extension}`;

      const base64 = await FileSystem.readAsStringAsync(photoUri, { encoding: FileSystem.EncodingType.Base64 });

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(path, decode(base64), { contentType });
      if (uploadError) throw uploadError;

      const avatarUrl = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;

      const { error: updateError } = await supabase.from('profiles').update({ avatar_url: avatarUrl }).eq('id', userId);
      if (updateError) throw updateError;

      return avatarUrl;
    },
    onSuccess: () => refreshProfile(),
  });
}
