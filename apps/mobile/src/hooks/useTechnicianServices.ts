import type { MandalayTownship, TechnicianService, TechnicianServiceInsert, TechnicianServiceUpdate } from '@revo-fix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { supabase } from '../lib/supabase';

/** All of the signed-in worker's rate-card rows — regular services and diagnostic-fee rows alike. */
export function useMyServices() {
  const { session } = useAuth();
  const workerId = session?.user.id;

  return useQuery<TechnicianService[]>({
    queryKey: ['technician-services', 'mine', workerId],
    enabled: !!workerId,
    queryFn: async (): Promise<TechnicianService[]> => {
      const { data, error } = await supabase
        .from('technician_services')
        .select('*')
        .eq('worker_id', workerId as string)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateService() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    // Takes a list so one submit can create the same service under several
    // categories — a single insert, so it's all-or-nothing.
    mutationFn: async (inputs: Omit<TechnicianServiceInsert, 'worker_id'>[]) => {
      if (!session?.user.id) throw new Error('Not signed in');
      const workerId = session.user.id;
      const { error } = await supabase
        .from('technician_services')
        .insert(inputs.map((input) => ({ ...input, worker_id: workerId })));
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['technician-services'] }),
  });
}

export function useUpdateService() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...updates }: TechnicianServiceUpdate & { id: string }) => {
      const { error } = await supabase.from('technician_services').update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['technician-services'] }),
  });
}

/** The technician's own home_township — separate from technician_services, this is a plain worker_profiles field. */
export function useUpdateHomeTownship() {
  const { session, refreshProfile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (township: MandalayTownship) => {
      if (!session?.user.id) throw new Error('Not signed in');
      const { error } = await supabase.from('worker_profiles').update({ home_township: township }).eq('id', session.user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      refreshProfile();
      queryClient.invalidateQueries({ queryKey: ['technician-services'] });
    },
  });
}

export function useDeleteService() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('technician_services').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['technician-services'] }),
  });
}
