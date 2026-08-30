import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../src/hooks/useAuth';

export default function Index() {
  const { session, profile, isLoading } = useAuth();

  // Wait for the profile fetch too — it's what decides which role's tabs to
  // show, and it resolves slightly after the session does.
  if (isLoading || (session && !profile)) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator color="#1d5aa8" />
      </View>
    );
  }

  if (!session) return <Redirect href="/(guest)" />;
  if (profile?.role === 'admin') return <Redirect href="/(admin)" />;
  if (profile?.role === 'worker') return <Redirect href="/(worker)" />;
  return <Redirect href="/(customer)" />;
}
