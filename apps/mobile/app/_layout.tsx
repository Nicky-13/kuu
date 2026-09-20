import '../global.css';
import 'react-native-url-polyfill/auto';

import { en, my } from '@revo-fix/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../src/hooks/useAuth';
import { LocaleProvider, useLocale } from '../src/hooks/useLocale';
import { usePushNotifications } from '../src/hooks/usePushNotifications';
import { queryClient } from '../src/lib/query-client';
import { AppFrame } from '../src/components/AppFrame';
import { WebAlertHost } from '../src/components/WebAlertHost';

// Rendered by expo-router in place of the whole app when a render error is
// thrown anywhere below this layout. It can't rely on LocaleProvider (the
// provider itself may be what threw), so text is pulled directly from the
// static dictionaries instead of the useLocale() hook, and shown in both
// languages since we can't know the user's locale here.
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  if (__DEV__) {
    console.error(error);
  }
  return (
    <SafeAreaProvider>
      <View className="flex-1 items-center justify-center bg-white px-6">
        <Text className="mb-1 text-center text-lg font-bold text-gray-900">{en.errorBoundary.title}</Text>
        <Text className="mb-4 text-center text-lg font-bold text-gray-900">{my.errorBoundary.title}</Text>
        <Text className="mb-1 text-center text-sm text-gray-500">{en.errorBoundary.message}</Text>
        <Text className="mb-6 text-center text-sm text-gray-500">{my.errorBoundary.message}</Text>
        <Pressable
          onPress={retry}
          className="w-full max-w-xs rounded-xl bg-brand-500 py-3 active:opacity-80"
        >
          <Text className="text-center font-semibold text-white">
            {en.errorBoundary.retry} / {my.errorBoundary.retry}
          </Text>
        </Pressable>
      </View>
    </SafeAreaProvider>
  );
}

function RootStack() {
  const { t } = useLocale();
  usePushNotifications();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(guest)" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(customer)" />
      <Stack.Screen name="(worker)" />
      <Stack.Screen name="(admin)" />
      <Stack.Screen
        name="job/new"
        options={{ presentation: 'modal', headerShown: true, title: t('tabs.newJob') }}
      />
      <Stack.Screen name="technician/[id]" options={{ headerShown: true, title: t('directory.viewProfile') }} />
      <Stack.Screen name="chat/[jobId]" options={{ headerShown: true, title: t('chat.messageButton') }} />
      <Stack.Screen name="feedback" options={{ presentation: 'modal', headerShown: true, title: t('feedback.title') }} />
      <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    NotoSansMyanmar: require('../assets/fonts/NotoSansMyanmar.ttf'),
  });

  if (!fontsLoaded) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator color="#1d5aa8" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <LocaleProvider>
          <AuthProvider>
            <StatusBar style="dark" />
            <View className="relative flex-1">
              <AppFrame>
                <RootStack />
              </AppFrame>
              <WebAlertHost />
            </View>
          </AuthProvider>
        </LocaleProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
