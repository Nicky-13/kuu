import type { Rating } from '@revo-fix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { supabase } from '../lib/supabase';

/** job_id -> { stars, comment }, for every job this customer has already rated. */
export function useCustomerRatings() {
  const { session } = useAuth();
  const customerId = session?.user.id;

  return useQuery<Record<string, { stars: number; comment: string | null }>>({
    queryKey: ['ratings', 'customer', customerId],
    enabled: !!customerId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ratings')
        .select('job_id, stars, comment')
        .eq('customer_id', customerId as string);
      if (error) throw error;

      const byJobId: Record<string, { stars: number; comment: string | null }> = {};
      for (const row of data ?? []) byJobId[row.job_id] = { stars: row.stars, comment: row.comment };
      return byJobId;
    },
  });
}

export type WorkerReview = Pick<Rating, 'id' | 'stars' | 'comment' | 'created_at'> & {
  customer: { full_name: string } | null;
};

/** Public reviews for a technician's profile page — anyone can read these (see
 * ratings_select_verified_worker in schema.sql), not just the job's own customer/worker. */
export function useWorkerReviews(workerId: string | undefined) {
  return useQuery<WorkerReview[]>({
    queryKey: ['ratings', 'worker', workerId],
    enabled: !!workerId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ratings')
        .select('id, stars, comment, created_at, customer:profiles!ratings_customer_id_fkey(full_name)')
        .eq('worker_id', workerId as string)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as WorkerReview[];
    },
  });
}

export function useRateJob() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ jobId, stars, comment }: { jobId: string; stars: number; comment?: string }) => {
      const { error } = await supabase.rpc('rate_job', {
        p_job_id: jobId,
        p_stars: stars,
        p_comment: comment ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ratings', 'customer'] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });
}
