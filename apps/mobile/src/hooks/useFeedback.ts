import type { SubmitFeedbackInput } from '@revo-fix/shared';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { supabase } from '../lib/supabase';

export function useSubmitFeedback() {
  const { session } = useAuth();

  return useMutation({
    mutationFn: async ({ category, message }: SubmitFeedbackInput) => {
      if (!session?.user.id) throw new Error('Not signed in');
      const { error } = await supabase
        .from('feedback')
        .insert({ user_id: session.user.id, category, message: message.trim() });
      if (error) throw error;
    },
  });
}
