import type { JobMessage, JobStatus, PaymentStatus, Profile } from '@revo-fix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { supabase } from '../lib/supabase';

/** Just enough job context for the chat header: who the other party is, and whether the thread is still open. */
export interface JobChatInfo {
  id: string;
  category: string;
  customer_id: string;
  worker_id: string | null;
  status: JobStatus;
  payment_status: PaymentStatus;
  customer: Pick<Profile, 'full_name'> | null;
  worker: Pick<Profile, 'full_name'> | null;
}

/** Mirrors the job_messages_insert_participant RLS check — a job's chat closes once cancelled, or completed and paid. */
export function isJobChatClosed(job: Pick<JobChatInfo, 'status' | 'payment_status'>): boolean {
  return job.status === 'cancelled' || (job.status === 'completed' && job.payment_status === 'paid');
}

export function useJobChatInfo(jobId: string) {
  return useQuery<JobChatInfo>({
    queryKey: ['job-chat-info', jobId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('jobs')
        .select(
          'id, category, customer_id, worker_id, status, payment_status, customer:profiles!jobs_customer_id_fkey(full_name), worker:profiles!jobs_worker_id_fkey(full_name)'
        )
        .eq('id', jobId)
        .single();
      if (error) throw error;
      return data as unknown as JobChatInfo;
    },
  });
}

/**
 * Message history for a job. Bodies are encrypted at rest, so this goes
 * through get_job_messages (decrypts server-side, re-checks the caller is a
 * participant) rather than a direct select — there's no grant to select the
 * table anymore. That also means no postgres_changes subscription is
 * possible (it would only ever see ciphertext); a short poll while the
 * thread is open stands in for realtime instead. The sender's own message
 * still appears instantly, via the optimistic cache update in useSendMessage.
 */
export function useJobMessages(jobId: string) {
  return useQuery<JobMessage[]>({
    queryKey: ['job-messages', jobId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_job_messages', { p_job_id: jobId });
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: 4000,
  });
}

export function useSendMessage(jobId: string) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ['job-messages', jobId];

  return useMutation({
    mutationFn: async (body: string) => {
      if (!session?.user.id) throw new Error('Not signed in');
      const trimmed = body.trim();
      if (!trimmed) throw new Error('Message is empty');
      const { data, error } = await supabase.rpc('send_job_message', { p_job_id: jobId, p_body: trimmed }).single();
      if (error) throw error;
      return data as JobMessage;
    },
    onSuccess: (sent: JobMessage) => {
      queryClient.setQueryData<JobMessage[]>(queryKey, (current: JobMessage[] | undefined) => {
        if (current?.some((m: JobMessage) => m.id === sent.id)) return current;
        return [...(current ?? []), sent];
      });
    },
  });
}

/**
 * Job ids with at least one message from the other party that this user
 * hasn't read yet — powers the unread dot on job-list chat icons. Goes
 * through get_unread_job_ids (see useJobMessages for why: encrypted bodies
 * mean no direct select and no postgres_changes on job_messages anymore),
 * polled rather than pushed.
 */
export function useUnreadJobIds() {
  const { session } = useAuth();

  return useQuery<Set<string>>({
    queryKey: ['job-messages', 'unread', session?.user.id],
    enabled: !!session?.user.id,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_unread_job_ids');
      if (error) throw error;
      return new Set((data ?? []) as string[]);
    },
    refetchInterval: 15000,
  });
}

/** Marks every unread incoming message on a job's thread as read — call once the chat screen is open. */
export function useMarkJobRead(jobId: string) {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      if (!session?.user.id) return;
      const { error } = await supabase
        .from('job_messages')
        .update({ read_at: new Date().toISOString() })
        .eq('job_id', jobId)
        .is('read_at', null)
        .neq('sender_id', session.user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.setQueryData<Set<string>>(['job-messages', 'unread', session?.user.id], (current: Set<string> | undefined) => {
        if (!current?.has(jobId)) return current;
        const next = new Set(current);
        next.delete(jobId);
        return next;
      });
    },
  });
}
