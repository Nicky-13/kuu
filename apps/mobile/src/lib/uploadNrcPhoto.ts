import { decode } from 'base64-arraybuffer';
import * as FileSystem from 'expo-file-system';
import { supabase } from './supabase';

/**
 * Uploads a worker's NRC photo to the private nrc-documents bucket and
 * returns the storage path (not a public URL — the bucket isn't public, see
 * schema.sql section 19). Use createNrcPhotoSignedUrl to actually view it.
 */
export async function uploadNrcPhoto(workerId: string, photoUri: string): Promise<string> {
  const extension = photoUri.split('.').pop()?.toLowerCase() ?? 'jpg';
  const contentType = extension === 'png' ? 'image/png' : 'image/jpeg';
  const path = `${workerId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;

  const base64 = await FileSystem.readAsStringAsync(photoUri, { encoding: FileSystem.EncodingType.Base64 });

  const { error: uploadError } = await supabase.storage
    .from('nrc-documents')
    .upload(path, decode(base64), { contentType });
  if (uploadError) throw uploadError;

  return path;
}

/** Short-lived signed URL for viewing a private NRC photo (owner or admin only, enforced by storage RLS). */
export async function createNrcPhotoSignedUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('nrc-documents').createSignedUrl(path, 300);
  if (error) throw error;
  return data.signedUrl;
}
