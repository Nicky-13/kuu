import type { CreateJobInput, JobStatus, JobWithProfiles } from '@revo-fix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { supabase } from '../lib/supabase';
import { uploadJobPhoto } from '../lib/uploadJobPhoto';

/** Customer's own jobs, with the assigned worker's name/rating joined in for display once assigned. */
export function useCustomerJobs(statuses?: JobStatus[]) {
  const { session } = useAuth();
  const customerId = session?.user.id;

  return useQuery<JobWithProfiles[]>({
    queryKey: ['jobs', 'customer', customerId, statuses],
    enabled: !!customerId,
    queryFn: async (): Promise<JobWithProfiles[]> => {
      let query = supabase
        .from('jobs')
        .select('*, worker:profiles!jobs_worker_id_fkey(*, worker_profile:worker_profiles(*))')
        .eq('customer_id', customerId as string)
        .order('created_at', { ascending: false });

      if (statuses?.length) query = query.in('status', statuses);

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as unknown as JobWithProfiles[];
    },
  });
}

export function useCreateJob() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateJobInput) => {
      if (!session?.user.id) throw new Error('Not signed in');

      // photo_url (singular) is set to the first photo for backward
      // compatibility with every screen that only ever showed one thumbnail;
      // photo_urls carries the full set for screens that show the gallery.
      const photoUrls = input.photoUris?.length
        ? await Promise.all(input.photoUris.map((uri) => uploadJobPhoto(session.user.id, uri)))
        : [];

      const { data, error } = await supabase
        .from('jobs')
        .insert({
          customer_id: session.user.id,
          category: input.category,
          description: input.description,
          township: input.township,
          location_address: input.locationAddress,
          location_coords: input.locationCoords
            ? { x: input.locationCoords.longitude, y: input.locationCoords.latitude }
            : null,
          estimated_amount: input.estimatedAmount,
          payment_method: input.paymentMethod,
          photo_url: photoUrls[0] ?? null,
          photo_urls: photoUrls,
          scheduled_date: input.scheduledDate ?? null,
          scheduled_window: input.scheduledWindow ?? null,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs', 'customer'] });
    },
  });
}

/**
 * Cancelling a job that's already 'arrived' or 'in_progress' needs a reason
 * (enforced server-side by jobs_enforce_status_transitions, schema.sql
 * section 23) — earlier stages don't, same as before.
 */
export function useCancelJob() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ jobId, reason }: { jobId: string; reason?: string }) => {
      const { error } = await supabase
        .from('jobs')
        .update({ status: 'cancelled', cancellation_reason: reason ?? null })
        .eq('id', jobId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs', 'customer'] });
    },
  });
}
