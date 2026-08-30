import { decode } from 'base64-arraybuffer';
import * as FileSystem from 'expo-file-system';
import { supabase } from './supabase';

/**
 * Uploads a locally-picked photo to the job-photos bucket and returns its
 * public URL. React Native's fetch().blob() doesn't reliably serialize into
 * the upload request body (Supabase Storage sees an empty body and rejects
 * it with "No content provided") — reading the file as base64 and decoding
 * to an ArrayBuffer is the approach that actually works cross-platform.
 *
 * Shared by both ways a customer can create a job (useCreateJob's freeform
 * post, useBookService's targeted technician booking) so photo handling
 * doesn't drift between the two forms.
 */
export async function uploadJobPhoto(customerId: string, photoUri: string): Promise<string> {
  const extension = photoUri.split('.').pop()?.toLowerCase() ?? 'jpg';
  const contentType = extension === 'png' ? 'image/png' : 'image/jpeg';
  const path = `${customerId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;

  const base64 = await FileSystem.readAsStringAsync(photoUri, { encoding: FileSystem.EncodingType.Base64 });

  const { error: uploadError } = await supabase.storage
    .from('job-photos')
    .upload(path, decode(base64), { contentType });
  if (uploadError) throw uploadError;

  return supabase.storage.from('job-photos').getPublicUrl(path).data.publicUrl;
}
