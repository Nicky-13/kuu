import type { Profile, SignInInput, SignUpInput, WorkerProfile } from '@revo-fix/shared';
import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { supabase } from '../lib/supabase';

interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  /** The signed-in user's own number (profile_private, owner-only) — not on Profile because profiles is readable by every user. */
  phoneNumber: string | null;
  workerProfile: WorkerProfile | null;
  isLoading: boolean;
  signUp: (input: SignUpInput, captchaToken?: string) => Promise<{ error: string | null }>;
  signIn: (input: SignInInput, captchaToken?: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** Sign-in only: resolves a bare phone number to the synthetic address older
 * accounts were created with, back when signup didn't require a real email.
 * New signups always supply a real email now (see signUp below), so this
 * only exists for those pre-existing accounts to keep signing in. */
function toEmail(identifier: string): string {
  return identifier.includes('@') ? identifier : `${identifier.replace(/\D/g, '')}@revofix.local`;
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [phoneNumber, setPhoneNumber] = useState<string | null>(null);
  const [workerProfile, setWorkerProfile] = useState<WorkerProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchProfile = async (userId: string) => {
    const [{ data: profileData }, { data: privateData }, { data: workerData }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).single(),
      supabase.from('profile_private').select('phone_number').eq('id', userId).maybeSingle(),
      supabase.from('worker_profiles').select('*').eq('id', userId).maybeSingle(),
    ]);
    setProfile(profileData ?? null);
    setPhoneNumber(privateData?.phone_number ?? null);
    setWorkerProfile(workerData ?? null);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session?.user) fetchProfile(data.session.user.id);
      setIsLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        // Supabase-js can deadlock if a new request is fired synchronously
        // from inside this callback (it's still holding the auth lock) —
        // defer to the next tick so the query runs after the lock releases.
        setTimeout(() => fetchProfile(nextSession.user.id), 0);
      } else {
        setProfile(null);
        setPhoneNumber(null);
        setWorkerProfile(null);
      }
    });

    return () => subscription.subscription.unsubscribe();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile,
      phoneNumber,
      workerProfile,
      isLoading,
      signUp: async ({ fullName, phoneNumber, email, password, role }, captchaToken) => {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName, phone_number: phoneNumber, role },
            captchaToken,
          },
        });
        return { error: error?.message ?? null };
      },
      signIn: async ({ identifier, password }, captchaToken) => {
        const { error } = await supabase.auth.signInWithPassword({
          email: toEmail(identifier),
          password,
          options: { captchaToken },
        });
        return { error: error?.message ?? null };
      },
      signOut: async () => {
        await supabase.auth.signOut();
      },
      refreshProfile: async () => {
        // Read the live session rather than the closed-over one, so a caller
        // that only just signed in (e.g. right after verifyOtp) isn't a no-op.
        const { data } = await supabase.auth.getSession();
        if (data.session?.user) await fetchProfile(data.session.user.id);
      },
    }),
    [session, profile, phoneNumber, workerProfile, isLoading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
