import type { JobMessage, JobStatus, PaymentStatus, Profile } from '@revo-fix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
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

/** Message history for a job, kept live via a Realtime subscription on INSERT
 * (RLS still applies per-subscriber — this doesn't bypass job_messages_select_participant). */
export function useJobMessages(jobId: string) {
  const queryClient = useQueryClient();
  const queryKey = ['job-messages', jobId];

  const query = useQuery<JobMessage[]>({
    queryKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('job_messages')
        .select('*')
        .eq('job_id', jobId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    const channel = supabase
      .channel(`job-messages-${jobId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'job_messages', filter: `job_id=eq.${jobId}` },
        (payload) => {
          const incoming = payload.new as JobMessage;
          queryClient.setQueryData<JobMessage[]>(queryKey, (current: JobMessage[] | undefined) => {
            if (current?.some((m: JobMessage) => m.id === incoming.id)) return current;
            return [...(current ?? []), incoming];
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  return query;
}

export function useSendMessage(jobId: string) {
  const { session } = useAuth();

  return useMutation({
    mutationFn: async (body: string) => {
      if (!session?.user.id) throw new Error('Not signed in');
      const trimmed = body.trim();
      if (!trimmed) throw new Error('Message is empty');
      const { error } = await supabase.from('job_messages').insert({ job_id: jobId, sender_id: session.user.id, body: trimmed });
      if (error) throw error;
    },
  });
}

/**
 * Job ids with at least one message from the other party that this user
 * hasn't read yet — powers the unread dot on job-list chat icons. RLS scopes
 * the underlying rows to jobs this user is a participant of, so no job_id
 * filter is needed here (unlike useJobMessages, which is for one job screen).
 */
export function useUnreadJobIds() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ['job-messages', 'unread', session?.user.id];

  const query = useQuery<Set<string>>({
    queryKey,
    enabled: !!session?.user.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('job_messages')
        .select('job_id')
        .is('read_at', null)
        .neq('sender_id', session?.user.id as string);
      if (error) throw error;
      return new Set((data ?? []).map((row: { job_id: string }) => row.job_id));
    },
  });

  useEffect(() => {
    if (!session?.user.id) return;
    const channel = supabase
      .channel(`unread-job-messages-${session.user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'job_messages' }, (payload) => {
        const incoming = payload.new as JobMessage;
        if (incoming.sender_id === session.user.id) return; // our own message doesn't count as unread
        queryClient.setQueryData<Set<string>>(queryKey, (current: Set<string> | undefined) => {
          const next = new Set(current ?? []);
          next.add(incoming.job_id);
          return next;
        });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id]);

  return query;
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
