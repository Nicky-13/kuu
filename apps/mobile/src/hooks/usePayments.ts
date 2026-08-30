import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

/** Customer asserts they paid the worker. Moves payment_status to 'pending_confirmation'. */
export function useClaimPaymentSent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ jobId, amount, note }: { jobId: string; amount: number; note?: string }) => {
      const { error } = await supabase.rpc('claim_payment_sent', {
        p_job_id: jobId,
        p_amount: amount,
        p_note: note ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });
}

/** Worker confirms the customer's claim. Server computes and logs the 80/20 split. */
export function useConfirmPaymentReceived() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ jobId, note }: { jobId: string; note?: string }) => {
      const { error } = await supabase.rpc('confirm_payment_received', {
        p_job_id: jobId,
        p_note: note ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });
}

/** Either party freezes a pending claim they disagree with. Requires admin resolution. */
export function useDisputePayment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ jobId, note }: { jobId: string; note?: string }) => {
      const { error } = await supabase.rpc('dispute_payment', {
        p_job_id: jobId,
        p_note: note ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });
}

/** Admin-only: settles a disputed job one way or the other. */
export function useResolvePaymentDispute() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      jobId,
      resolveAs,
      note,
    }: {
      jobId: string;
      resolveAs: 'paid' | 'unpaid';
      note?: string;
    }) => {
      const { error } = await supabase.rpc('admin_resolve_payment', {
        p_job_id: jobId,
        p_resolve_as: resolveAs,
        p_note: note ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'jobs'] });
    },
  });
}
