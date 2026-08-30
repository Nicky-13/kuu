import type { SavedAddress } from '@revo-fix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { supabase } from '../lib/supabase';

export function useSavedAddresses() {
  const { session } = useAuth();
  const customerId = session?.user.id;

  return useQuery<SavedAddress[]>({
    queryKey: ['saved-addresses', customerId],
    enabled: !!customerId,
    queryFn: async (): Promise<SavedAddress[]> => {
      const { data, error } = await supabase
        .from('saved_addresses')
        .select('*')
        .eq('customer_id', customerId as string)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useAddSavedAddress() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ label, address }: { label: string; address: string }) => {
      if (!session?.user.id) throw new Error('Not signed in');
      const { error } = await supabase
        .from('saved_addresses')
        .insert({ customer_id: session.user.id, label, address });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['saved-addresses'] });
    },
  });
}

export function useDeleteSavedAddress() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('saved_addresses').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['saved-addresses'] });
    },
  });
}
