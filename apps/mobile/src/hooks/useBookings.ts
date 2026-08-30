import type { BookingWindow, MandalayTownship } from '@revo-fix/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { supabase } from '../lib/supabase';
import { uploadJobPhoto } from '../lib/uploadJobPhoto';

/**
 * Books a specific published service (or a diagnostic visit) against a
 * chosen technician. Unlike the freeform "New Job" flow, worker_id and
 * service_id are set right away — the job still starts at 'requested' so
 * the technician can accept or decline, but it's targeted at them
 * specifically rather than open to whoever matches the category (the RLS
 * fix in schema.sql section 5 keeps this out of everyone else's open feed).
 */
export function useBookService() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      workerId: string;
      serviceId: string;
      category: string;
      description: string;
      locationAddress: string;
      township: MandalayTownship;
      estimatedAmount: number;
      photoUris?: string[];
      scheduledDate?: string;
      scheduledWindow?: BookingWindow;
    }) => {
      if (!session?.user.id) throw new Error('Not signed in');

      const photoUrls = input.photoUris?.length
        ? await Promise.all(input.photoUris.map((uri) => uploadJobPhoto(session.user.id, uri)))
        : [];

      const { data, error } = await supabase
        .from('jobs')
        .insert({
          customer_id: session.user.id,
          worker_id: input.workerId,
          service_id: input.serviceId,
          category: input.category,
          description: input.description,
          location_address: input.locationAddress,
          township: input.township,
          estimated_amount: input.estimatedAmount,
          payment_method: 'cash',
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
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });
}
