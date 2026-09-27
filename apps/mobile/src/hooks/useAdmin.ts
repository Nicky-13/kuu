import type { Feedback, Job, PrivateContact, JobPayoutWithDetails, JobStatus, Profile, WorkerProfile, WorkerVerification } from '@revo-fix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

export type AdminWorker = WorkerProfile & { profile: Profile & { private: PrivateContact | null }; verification: WorkerVerification | null };
export type AdminUser = Profile & { private: PrivateContact | null; worker_profile: WorkerProfile | null };
export type AdminJob = Job & {
  customer: Pick<Profile, 'full_name'> | null;
  worker: Pick<Profile, 'full_name'> | null;
};
export type AdminFeedback = Feedback & { profile: Pick<Profile, 'full_name' | 'role'> | null };

/** Workers awaiting approval — RLS's is_admin() check is what actually gates this. */
// worker_verification and profiles are both nested embeds, so PostgREST
// can't take a `deleted_at is null` filter on the join — filtering it out
// client-side after the fetch instead. A deleted account has no business
// showing up in either the approval queue or the full worker list.
const excludeDeletedProfiles = (workers: AdminWorker[]) => workers.filter((w) => !w.profile.deleted_at);

export function usePendingWorkers() {
  return useQuery<AdminWorker[]>({
    queryKey: ['admin', 'workers', 'pending'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('worker_profiles')
        .select('*, profile:profiles(*, private:profile_private(phone_number)), verification:worker_verification(*)')
        .eq('is_verified', false);
      if (error) throw error;
      return excludeDeletedProfiles((data ?? []) as unknown as AdminWorker[]);
    },
  });
}

export function useAllWorkers() {
  return useQuery<AdminWorker[]>({
    queryKey: ['admin', 'workers', 'all'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('worker_profiles')
        .select('*, profile:profiles(*, private:profile_private(phone_number)), verification:worker_verification(*)')
        .order('is_verified', { ascending: true });
      if (error) throw error;
      return excludeDeletedProfiles((data ?? []) as unknown as AdminWorker[]);
    },
  });
}

export function useSetWorkerVerified() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ workerId, isVerified }: { workerId: string; isVerified: boolean }) => {
      const { error } = await supabase
        .from('worker_profiles')
        .update({ is_verified: isVerified })
        .eq('id', workerId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'workers'] });
    },
  });
}

/** Reverses an auto-suspension (schema.sql section 25 — 3+ auto-released jobs). Admin-only by RLS. */
export function useReinstateWorker() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (workerId: string) => {
      const { error } = await supabase
        .from('worker_profiles')
        .update({ suspended_at: null, is_available: true })
        .eq('id', workerId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'workers'] });
    },
  });
}

export function useAllJobs(statuses?: JobStatus[]) {
  return useQuery<AdminJob[]>({
    queryKey: ['admin', 'jobs', statuses],
    queryFn: async () => {
      let query = supabase
        .from('jobs')
        .select(
          '*, customer:profiles!jobs_customer_id_fkey(full_name), worker:profiles!jobs_worker_id_fkey(full_name)'
        )
        .order('created_at', { ascending: false });
      if (statuses?.length) query = query.in('status', statuses);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as unknown as AdminJob[];
    },
  });
}

/** Every settled job's commission row — worker owes platform_fee_amount to the platform (see
 * job_payouts comment in schema.sql). Worker name + job category joined in, uncollected ones first. */
export function useAllPayouts() {
  return useQuery<JobPayoutWithDetails[]>({
    queryKey: ['admin', 'payouts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('job_payouts')
        .select('*, worker:profiles!job_payouts_worker_id_fkey(full_name, private:profile_private(phone_number)), job:jobs(category, materials_amount)')
        .order('paid_out_at', { ascending: true, nullsFirst: true })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as JobPayoutWithDetails[];
    },
  });
}

export interface LowPriceFlag {
  job_id: string;
  category: string;
  worker_id: string;
  worker_name: string;
  labor_amount: number;
  category_avg_labor_amount: number;
  category_job_count: number;
  completed_at: string;
}

/**
 * Completed jobs priced well below their category average — a monitoring aid
 * for the "complete it but lowball the price to shrink commission" move
 * (see schema.sql section 24). Not proof of anything by itself, just worth a
 * look.
 */
export function useLowPriceFlags() {
  return useQuery<LowPriceFlag[]>({
    queryKey: ['admin', 'low-price-flags'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_low_price_flags');
      if (error) throw error;
      return data ?? [];
    },
  });
}

export interface LateCancellationFlag {
  person_id: string;
  person_name: string;
  person_role: 'customer' | 'worker' | 'admin';
  cancellation_count: number;
  last_cancelled_at: string;
}

/**
 * Anyone (worker or customer) with a repeated pattern of cancelling a job
 * after it was already 'arrived'/'in_progress' (see schema.sql section 23) —
 * the other half of the commission-dodge concern get_low_price_flags covers.
 * Same "surface it, don't gatekeep" approach: this doesn't block anything,
 * just gives you a list worth reviewing.
 */
export function useLateCancellationFlags() {
  return useQuery<LateCancellationFlag[]>({
    queryKey: ['admin', 'late-cancellation-flags'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_late_cancellation_flags');
      if (error) throw error;
      return data ?? [];
    },
  });
}

export interface HighMaterialsFlag {
  job_id: string;
  category: string;
  worker_id: string;
  worker_name: string;
  materials_amount: number;
  category_avg_materials_amount: number;
  category_job_count: number;
  completed_at: string;
}

/**
 * Completed jobs whose self-reported materials cost is well above the
 * category norm — the counterpart to useLowPriceFlags for the fact that
 * materials_amount is excluded from commission with no receipt check (see
 * schema.sql section 27). Same "surface it, don't gatekeep" approach.
 */
export function useHighMaterialsFlags() {
  return useQuery<HighMaterialsFlag[]>({
    queryKey: ['admin', 'high-materials-flags'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_high_materials_flags');
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useMarkPayoutPaid() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payoutId: string) => {
      const { error } = await supabase.rpc('mark_payout_paid', { p_payout_id: payoutId });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'payouts'] });
    },
  });
}

export function useAllUsers(includeDeleted = false) {
  return useQuery<AdminUser[]>({
    queryKey: ['admin', 'users', { includeDeleted }],
    queryFn: async () => {
      let query = supabase
        .from('profiles')
        .select('*, private:profile_private(phone_number), worker_profile:worker_profiles(*)')
        .order('created_at', { ascending: false });
      if (!includeDeleted) {
        query = query.is('deleted_at', null);
      }
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as unknown as AdminUser[];
    },
  });
}

export function useAllFeedback() {
  return useQuery<AdminFeedback[]>({
    queryKey: ['admin', 'feedback'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('feedback')
        .select('*, profile:profiles(full_name, role)')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as AdminFeedback[];
    },
  });
}

export function useMarkFeedbackReviewed() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (feedbackId: string) => {
      const { error } = await supabase
        .from('feedback')
        .update({ reviewed_at: new Date().toISOString() })
        .eq('id', feedbackId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'feedback'] });
    },
  });
}
