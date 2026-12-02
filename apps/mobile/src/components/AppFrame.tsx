import type { PropsWithChildren } from 'react';
import { View } from 'react-native';

/**
 * Root frame for every screen. The app fills the whole window on web as
 * well as on phones; individual screens decide how to use the extra width
 * (more grid columns, capped forms) rather than the whole app sitting in a
 * narrow centred column.
 */
export function AppFrame({ children }: PropsWithChildren) {
  return <View style={{ flex: 1, backgroundColor: '#faf7f2' }}>{children}</View>;
}
