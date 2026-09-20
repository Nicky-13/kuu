import type { Job, UserRole } from '@revo-fix/shared';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

export interface JobContact {
  contact_id: string;
  full_name: string;
  phone_number: string;
  role: UserRole;
}

type ContactJob = Pick<Job, 'id' | 'status' | 'payment_status' | 'worker_id'>;

/** Mirrors get_job_contact's window (schema.sql section 30) — from acceptance until cancelled, or completed and paid. */
export function isJobContactAvailable(job: Pick<Job, 'status' | 'payment_status' | 'worker_id'>): boolean {
  return (
    !!job.worker_id &&
    job.status !== 'requested' &&
    job.status !== 'cancelled' &&
    !(job.status === 'completed' && job.payment_status === 'paid')
  );
}

/** The other party's name and phone number on an accepted job (customer sees the worker's, worker sees the customer's). */
export function useJobContact(job: ContactJob) {
  const enabled = isJobContactAvailable(job);

  return useQuery<JobContact | null>({
    queryKey: ['job-contact', job.id],
    enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_job_contact', { p_job_id: job.id });
      if (error) throw error;
      const contact = (data ?? [])[0] ?? null;
      // A deleted account's phone is anonymised to a non-numeric placeholder.
      return contact && /\d{6,}/.test(contact.phone_number) ? contact : null;
    },
  });
}
