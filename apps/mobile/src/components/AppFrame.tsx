import type { PropsWithChildren } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';
import { MAX_CONTENT_WIDTH } from '../hooks/useContentWidth';

/**
 * On a wide browser window the app would otherwise stretch a phone layout
 * across the whole screen. Centre it in a capped column over a slightly
 * darker page ground instead. A pass-through everywhere else (native, and
 * web windows no wider than the column).
 */
export function AppFrame({ children }: PropsWithChildren) {
  const { width } = useWindowDimensions();

  if (Platform.OS !== 'web' || width <= MAX_CONTENT_WIDTH) {
    return <View style={{ flex: 1 }}>{children}</View>;
  }

  return (
    <View style={{ flex: 1, alignItems: 'center', backgroundColor: '#ece7de' }}>
      <View
        style={{
          flex: 1,
          width: '100%',
          maxWidth: MAX_CONTENT_WIDTH,
          backgroundColor: '#faf7f2',
          shadowColor: '#0f2c54',
          shadowOpacity: 0.14,
          shadowRadius: 28,
          shadowOffset: { width: 0, height: 0 },
        }}
      >
        {children}
      </View>
    </View>
  );
}
