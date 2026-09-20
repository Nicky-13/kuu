import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Text } from './LocalizedText';
import { dismissWebAlert, subscribeWebAlert, type AlertButton, type WebAlertRequest } from '../lib/alert';

/**
 * Renders the actual modal for alert() on web. Renders nothing on native —
 * Alert.alert already draws its own native dialog there. Mount once near
 * the app root (app/_layout.tsx).
 */
export function WebAlertHost() {
  const [request, setRequest] = useState<WebAlertRequest | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    return subscribeWebAlert(setRequest);
  }, []);

  if (Platform.OS !== 'web' || !request) return null;

  const handlePress = (button: AlertButton) => {
    dismissWebAlert();
    button.onPress?.();
  };

  const buttons = request.buttons?.length ? request.buttons : [{ text: 'OK' }];

  return (
    <View className="absolute inset-0 z-50 items-center justify-center bg-black/40 px-6">
      <View className="w-full max-w-sm rounded-2xl bg-white p-5">
        {request.title ? <Text className="text-lg font-bold text-gray-900">{request.title}</Text> : null}
        {request.message ? <Text className="mt-2 text-sm text-gray-600">{request.message}</Text> : null}
        <View className="mt-5 flex-row justify-end gap-2">
          {buttons.map((button, index) => (
            <Pressable
              key={index}
              onPress={() => handlePress(button)}
              className={`rounded-xl px-4 py-2.5 active:opacity-80 ${
                button.style === 'destructive'
                  ? 'bg-red-500'
                  : button.style === 'cancel'
                    ? 'bg-gray-100'
                    : 'bg-brand-500'
              }`}
            >
              <Text
                className={`text-sm font-semibold ${button.style === 'cancel' ? 'text-gray-700' : 'text-white'}`}
              >
                {button.text ?? 'OK'}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}
