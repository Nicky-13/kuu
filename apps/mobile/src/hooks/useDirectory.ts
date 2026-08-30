import type { MandalayTownship, ServiceCategoryId, TechnicianDirectoryEntry, TechnicianService } from '@revo-fix/shared';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

/** Verified technicians, optionally filtered by category (skill match) and/or township (coverage area). */
export function useTechnicians(category?: ServiceCategoryId, township?: MandalayTownship) {
  return useQuery<TechnicianDirectoryEntry[]>({
    queryKey: ['directory', 'technicians', category, township],
    queryFn: async (): Promise<TechnicianDirectoryEntry[]> => {
      let query = supabase
        .from('worker_profiles')
        .select(
          'id, skills, is_verified, is_available, rating_avg, total_jobs, coverage_townships, home_township, profile:profiles!worker_profiles_id_fkey(id, full_name, avatar_url)'
        )
        .eq('is_verified', true)
        .order('rating_avg', { ascending: false, nullsFirst: false });

      if (category) query = query.contains('skills', [category]);
      if (township) query = query.contains('coverage_townships', [township]);

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as unknown as TechnicianDirectoryEntry[];
    },
  });
}

/** A single technician's public profile, for the detail screen. */
export function useTechnicianDetail(workerId: string | undefined) {
  return useQuery<TechnicianDirectoryEntry | null>({
    queryKey: ['directory', 'technician', workerId],
    enabled: !!workerId,
    queryFn: async (): Promise<TechnicianDirectoryEntry | null> => {
      const { data, error } = await supabase
        .from('worker_profiles')
        .select(
          'id, skills, is_verified, is_available, rating_avg, total_jobs, coverage_townships, home_township, profile:profiles!worker_profiles_id_fkey(id, full_name, avatar_url)'
        )
        .eq('id', workerId as string)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as unknown as TechnicianDirectoryEntry | null;
    },
  });
}

/** A technician's published, active rate-card items — regular services and diagnostic fees alike. */
export function useTechnicianServicesPublic(workerId: string | undefined) {
  return useQuery<TechnicianService[]>({
    queryKey: ['directory', 'technician-services', workerId],
    enabled: !!workerId,
    queryFn: async (): Promise<TechnicianService[]> => {
      const { data, error } = await supabase
        .from('technician_services')
        .select('*')
        .eq('worker_id', workerId as string)
        .eq('is_active', true)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}
