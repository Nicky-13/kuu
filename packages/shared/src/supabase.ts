import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './types/database';

let client: SupabaseClient<Database> | null = null;

/**
 * Creates (or returns the cached) Supabase client for a mobile app.
 *
 * Each app (apps/customer, apps/worker) calls this once from its own
 * `src/lib/supabase.ts` with its own EXPO_PUBLIC_SUPABASE_URL /
 * EXPO_PUBLIC_SUPABASE_ANON_KEY env vars (both apps point at the same
 * Supabase project — the vars are duplicated per-app because Expo inlines
 * `EXPO_PUBLIC_*` at build time per bundle, not because the values differ).
 */
export function createSupabaseClient(url: string, anonKey: string): SupabaseClient<Database> {
  if (client) return client;

  if (!url || !anonKey) {
    throw new Error(
      'Missing Supabase config. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in your app .env file.'
    );
  }

  client = createClient<Database>(url, anonKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  return client;
}

export type { SupabaseClient };
export type { Database } from './types/database';
