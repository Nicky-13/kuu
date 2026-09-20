import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform } from 'react-native';

/**
 * Small fade-up-on-mount stagger, used for list/grid items on the customer
 * home screen and the worker job feed so both feel equally "alive" instead
 * of popping in all at once. Core Animated (not reanimated) so it behaves
 * the same on web as native — reanimated's layout animations have limited
 * web support.
 */
export function Reveal({
  index,
  children,
  style,
}: {
  index: number;
  children: ReactNode;
  style?: { width: `${number}%` };
}) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 320,
      delay: Math.min(index, 12) * 45,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
