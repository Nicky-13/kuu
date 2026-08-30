import { useMutation } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { supabase } from '../lib/supabase';

/** Updates the signed-in user's display name. Phone number isn't editable here since it's
 * baked into the synthetic sign-in email (see useAuth's toEmail) — changing it would need
 * the auth email updated in lockstep to avoid locking the user out of their own account. */
export function useUpdateProfile() {
  const { session, refreshProfile } = useAuth();

  return useMutation({
    mutationFn: async (input: { fullName: string }) => {
      if (!session?.user.id) throw new Error('Not signed in');
      const { error } = await supabase.from('profiles').update({ full_name: input.fullName }).eq('id', session.user.id);
      if (error) throw error;
    },
    onSuccess: () => refreshProfile(),
  });
}

/** Anonymizes the account and blocks sign-in (see delete_own_account in schema.sql for why
 * this isn't a hard delete) then signs the device out locally. */
export function useDeleteAccount() {
  const { signOut } = useAuth();

  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('delete_own_account');
      if (error) throw error;
      await signOut();
    },
  });
}

export function useUpdateWorkerProfile() {
  const { session, refreshProfile } = useAuth();

  return useMutation({
    mutationFn: async (input: { skills?: string[]; isAvailable?: boolean }) => {
      if (!session?.user.id) throw new Error('Not signed in');
      const update: { skills?: string[]; is_available?: boolean } = {};
      if (input.skills) update.skills = input.skills;
      if (input.isAvailable !== undefined) update.is_available = input.isAvailable;
      const { error } = await supabase.from('worker_profiles').update(update).eq('id', session.user.id);
      if (error) throw error;
    },
    onSuccess: () => refreshProfile(),
  });
}
