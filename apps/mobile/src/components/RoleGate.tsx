import type { UserRole } from '@revo-fix/shared';
import { Redirect, type Href } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../hooks/useAuth';

const HOME: Record<UserRole, Href> = {
  admin: '/(admin)/workers',
  worker: '/(worker)/job-feed',
  customer: '/(customer)',
};

/**
 * Keeps a group of screens to the accounts it was built for. Route groups
 * don't appear in the URL, so without this anyone can type /workers or
 * /payouts and get the admin shell (empty, because RLS blocks the data, but
 * still the wrong screen). Signed-out visitors go to sign-in; a signed-in
 * account of another role goes to its own home.
 *
 * This is a convenience, not the security boundary: the database policies
 * are what actually protect the data.
 */
export function RoleGate({ allow, children }: PropsWithChildren<{ allow: UserRole | 'signedIn' }>) {
  const { session, profile, isLoading } = useAuth();

  if (isLoading || (session && !profile)) {
    return (
      <View className="flex-1 items-center justify-center bg-cream">
        <ActivityIndicator color="#1d5aa8" />
      </View>
    );
  }

  if (!session || !profile) return <Redirect href="/(auth)/sign-in" />;
  if (allow !== 'signedIn' && profile.role !== allow) return <Redirect href={HOME[profile.role]} />;
  return <>{children}</>;
}
