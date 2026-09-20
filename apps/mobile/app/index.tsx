import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { useAuth } from '../src/hooks/useAuth';
import { hasSeenOnboarding } from '../src/lib/onboarding';

export default function Index() {
  const { session, profile, isLoading } = useAuth();
  // The intro carousel is a first-launch thing for the native apps; a web
  // visitor goes straight to browsing.
  const [seenOnboarding, setSeenOnboarding] = useState<boolean | null>(Platform.OS === 'web' ? true : null);

  useEffect(() => {
    if (Platform.OS !== 'web') hasSeenOnboarding().then(setSeenOnboarding);
  }, []);

  // Wait for the profile fetch too — it's what decides which role's tabs to
  // show, and it resolves slightly after the session does.
  if (isLoading || (session && !profile) || (!session && seenOnboarding === null)) {
    return (
      <View className="flex-1 items-center justify-center bg-cream">
        <ActivityIndicator color="#1d5aa8" />
      </View>
    );
  }

  if (!session) return <Redirect href={seenOnboarding ? '/(guest)' : '/onboarding'} />;
  if (profile?.role === 'admin') return <Redirect href="/(admin)" />;
  if (profile?.role === 'worker') return <Redirect href="/(worker)" />;
  return <Redirect href="/(customer)" />;
}
