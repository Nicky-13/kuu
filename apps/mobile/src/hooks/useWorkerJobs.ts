import type { Job, JobStatus, JobWithProfiles } from '@revo-fix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { supabase } from '../lib/supabase';

/** Open jobs ('requested', unassigned) — RLS already restricts this to jobs matching the worker's skills. */
export function useJobFeed() {
  return useQuery<JobWithProfiles[]>({
    queryKey: ['jobs', 'feed'],
    queryFn: async (): Promise<JobWithProfiles[]> => {
      const { data, error } = await supabase
        .from('jobs')
        .select('*, customer:profiles!jobs_customer_id_fkey(full_name, avatar_url, created_at)')
        .eq('status', 'requested')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as JobWithProfiles[];
    },
  });
}

export interface CustomerTrustInfo {
  completed_jobs: number;
  cancelled_jobs: number;
  member_since: string;
}

/**
 * Customers aren't identity-verified the way workers are (no NRC, no phone
 * OTP this launch — see profiles.email_verified) — this surfaces their job
 * track record instead, so a worker can judge risk before accepting.
 */
export function useCustomerTrustInfo(customerId: string | undefined) {
  return useQuery<CustomerTrustInfo | null>({
    queryKey: ['customer-trust', customerId],
    enabled: !!customerId,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<CustomerTrustInfo | null> => {
      const { data, error } = await supabase
        .rpc('get_customer_trust_info', { p_customer_id: customerId as string })
        .single();
      if (error) throw error;
      return data;
    },
  });
}

/**
 * Jobs assigned to the current worker that haven't been fully closed out yet —
 * includes 'completed' jobs still awaiting payment confirmation, since that's
 * the final step of the Active Work stepper.
 */
export function useActiveJobs() {
  const { session } = useAuth();
  const workerId = session?.user.id;

  return useQuery<Job[]>({
    queryKey: ['jobs', 'active', workerId],
    enabled: !!workerId,
    queryFn: async (): Promise<Job[]> => {
      const { data, error } = await supabase
        .from('jobs')
        .select('*')
        .eq('worker_id', workerId as string)
        .in('status', ['assigned', 'on_the_way', 'arrived', 'in_progress', 'completed'])
        .neq('payment_status', 'paid')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export interface MyPayout {
  job_id: string;
  platform_fee_amount: number;
  paid_out_at: string | null;
}

/**
 * The current worker's own commission rows, keyed by job_id — lets the
 * earnings screen show how much they still owe the platform per job (and in
 * total), which nothing surfaced before this (only the admin payouts screen
 * read job_payouts). RLS already allowed a worker to read their own rows
 * (job_payouts_select_worker_or_admin) — this was just never queried here.
 */
export function useMyPayouts() {
  const { session } = useAuth();
  const workerId = session?.user.id;

  return useQuery<Record<string, MyPayout>>({
    queryKey: ['job-payouts', 'mine', workerId],
    enabled: !!workerId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('job_payouts')
        .select('job_id, platform_fee_amount, paid_out_at')
        .eq('worker_id', workerId as string);
      if (error) throw error;
      const byJobId: Record<string, MyPayout> = {};
      for (const row of data ?? []) byJobId[row.job_id] = row;
      return byJobId;
    },
  });
}

/** Completed job history for the earnings ledger. */
export function useJobHistory() {
  const { session } = useAuth();
  const workerId = session?.user.id;

  return useQuery<Job[]>({
    queryKey: ['jobs', 'history', workerId],
    enabled: !!workerId,
    queryFn: async (): Promise<Job[]> => {
      const { data, error } = await supabase
        .from('jobs')
        .select('*')
        .eq('worker_id', workerId as string)
        .eq('status', 'completed')
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

/**
 * Accepts a job — either an open one (worker_id null, first-come-first-served,
 * hence the `.or` guard so two workers racing on the same job can't both
 * "win") or one already targeted at this worker via a catalog booking
 * (worker_id already = them, from useBookService). Both land on the same
 * 'assigned' status; the guard just decides which starting state is valid.
 */
export function useAcceptJob() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (jobId: string) => {
      if (!session?.user.id) throw new Error('Not signed in');
      const { error } = await supabase
        .from('jobs')
        .update({ worker_id: session.user.id, status: 'assigned' })
        .eq('id', jobId)
        .or(`worker_id.is.null,worker_id.eq.${session.user.id}`);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });
}

/** Releases a job that was booked directly at this worker but that they don't want to take. */
export function useDeclineJob() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (jobId: string) => {
      if (!session?.user.id) throw new Error('Not signed in');
      const { error } = await supabase
        .from('jobs')
        .update({ status: 'cancelled' })
        .eq('id', jobId)
        .eq('worker_id', session.user.id)
        .eq('status', 'requested');
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });
}

/**
 * Cancelling a job that's already 'arrived' or 'in_progress' needs a reason
 * (enforced server-side by jobs_enforce_status_transitions, schema.sql
 * section 23) — every other status change, including cancelling earlier
 * than that, doesn't.
 */
export function useUpdateJobStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      jobId,
      status,
      cancellationReason,
    }: {
      jobId: string;
      status: JobStatus;
      cancellationReason?: string;
    }) => {
      const { error } = await supabase
        .from('jobs')
        .update({ status, ...(status === 'cancelled' ? { cancellation_reason: cancellationReason ?? null } : {}) })
        .eq('id', jobId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });
}

/**
 * Sets the job's final price and marks it completed in one step. This is the
 * only way estimated_amount can change after creation — it's locked out of
 * direct client updates since it's what the payment split is computed from.
 */
export function useCompleteJobWithPrice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      jobId,
      amount,
      materialsAmount,
    }: {
      jobId: string;
      amount: number;
      materialsAmount?: number;
    }) => {
      const { error } = await supabase.rpc('complete_job_with_price', {
        p_job_id: jobId,
        p_amount: amount,
        p_materials_amount: materialsAmount ?? 0,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });
}
