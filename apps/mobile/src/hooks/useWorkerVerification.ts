import type { WorkerVerification } from '@revo-fix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { supabase } from '../lib/supabase';
import { createNrcPhotoSignedUrl, uploadNrcPhoto } from '../lib/uploadNrcPhoto';

/** The signed-in worker's own NRC submission, if any. */
export function useMyNrcVerification() {
  const { session } = useAuth();
  return useQuery<WorkerVerification | null>({
    queryKey: ['worker-verification', 'self', session?.user.id],
    enabled: !!session?.user.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('worker_verification')
        .select('*')
        .eq('worker_id', session!.user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/** Submits (or resubmits) the worker's own NRC number + photo. photoUri is optional on
 * resubmission — omit it to keep the previously uploaded photo and only update the number. */
export function useSubmitNrc() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { nrcNumber: string; photoUri?: string }) => {
      const userId = session?.user.id;
      if (!userId) throw new Error('Not signed in');

      const nrcPhotoPath = input.photoUri ? await uploadNrcPhoto(userId, input.photoUri) : undefined;

      const { error } = await supabase.from('worker_verification').upsert({
        worker_id: userId,
        nrc_number: input.nrcNumber,
        ...(nrcPhotoPath ? { nrc_photo_path: nrcPhotoPath } : {}),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['worker-verification'] });
    },
  });
}

/** Short-lived signed URL for a private NRC photo — used by both the worker (viewing their
 * own submission) and an admin (reviewing it), storage RLS enforces who's actually allowed. */
export function useNrcPhotoSignedUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ['worker-verification', 'signed-url', path],
    enabled: !!path,
    queryFn: () => createNrcPhotoSignedUrl(path as string),
    staleTime: 1000 * 60 * 4,
  });
}
