import type { Job } from '@revo-fix/shared';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

/**
 * Open jobs visible to a signed-out visitor — deliberately fewer columns
 * than useJobFeed's `select('*')`: no customer_id, location_address, or
 * description, since those are only granted to `anon` in trimmed form (see
 * supabase/schema.sql section 15a). Once someone signs in, the real job feed
 * (useJobFeed) takes over with full detail.
 */
export type GuestJob = Pick<Job, 'id' | 'category' | 'township' | 'photo_url' | 'status' | 'created_at'>;

export function useGuestOpenJobs() {
  return useQuery<GuestJob[]>({
    queryKey: ['jobs', 'guest-open'],
    queryFn: async (): Promise<GuestJob[]> => {
      const { data, error } = await supabase
        .from('jobs')
        .select('id, category, township, photo_url, status, created_at')
        .eq('status', 'requested')
        .is('worker_id', null)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}
