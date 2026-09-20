import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarButtonProps, BottomTabBarProps } from '@react-navigation/bottom-tabs';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MAX_CONTENT_WIDTH } from '../hooks/useContentWidth';
import { Text } from './LocalizedText';

export interface TabBarCenterAction {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}

const ACTIVE_COLOR = '#1d5aa8';
const INACTIVE_COLOR = '#9ca3af';

/**
 * Rounded, floating pill replacement for the stock bottom tab bar, shared by
 * every role's tab layout. An optional raised centre button (customer's
 * "Book") sits between the two halves of the tabs. Routes hidden with
 * `href: null` (the redirect-only `index` screens) are skipped.
 */
export function FloatingTabBar({
  state,
  descriptors,
  navigation,
  centerAction,
}: BottomTabBarProps & { centerAction?: TabBarCenterAction }) {
  const insets = useSafeAreaInsets();

  // expo-router rewrites `href: null` into a tabBarButton that renders
  // nothing, and drops `href` itself — so "hidden" has to be detected by
  // asking that button what it would render.
  const visibleRoutes = state.routes.filter((route) => {
    const { tabBarButton } = descriptors[route.key].options;
    return !(typeof tabBarButton === 'function' && tabBarButton({} as BottomTabBarButtonProps) === null);
  });
  const splitAt = centerAction ? Math.ceil(visibleRoutes.length / 2) : visibleRoutes.length;

  const renderTab = (route: (typeof state.routes)[number]): ReactNode => {
    const { options } = descriptors[route.key];
    const focused = state.routes[state.index]?.key === route.key;
    const label =
      typeof options.tabBarLabel === 'string' ? options.tabBarLabel : (options.title ?? route.name);

    const onPress = () => {
      const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
    };

    return (
      <Pressable
        key={route.key}
        onPress={onPress}
        onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
        accessibilityRole="button"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        className="flex-1 items-center py-1.5 active:opacity-70"
      >
        <View className={`h-8 w-14 items-center justify-center rounded-full ${focused ? 'bg-brand-50' : ''}`}>
          {options.tabBarIcon?.({ focused, color: focused ? ACTIVE_COLOR : INACTIVE_COLOR, size: 22 })}
        </View>
        <View style={{ height: 16, justifyContent: 'center' }}>
          <Text
            className={`text-[10px] ${focused ? 'font-semibold text-brand-600' : 'text-gray-400'}`}
            numberOfLines={1}
          >
            {label}
          </Text>
        </View>
      </Pressable>
    );
  };

  return (
    <View className="bg-cream px-3" style={{ paddingTop: centerAction ? 22 : 8, paddingBottom: Math.max(insets.bottom, 10) }}>
      <View
        style={{ maxWidth: MAX_CONTENT_WIDTH - 24, width: '100%', alignSelf: 'center' }}
        className="flex-row items-center rounded-3xl bg-white px-2 py-0.5 shadow-lg shadow-gray-400"
      >
        {visibleRoutes.slice(0, splitAt).map(renderTab)}
        {centerAction ? (
          <View className="items-center px-2" style={{ marginTop: -18 }}>
            <Pressable
              onPress={centerAction.onPress}
              accessibilityRole="button"
              accessibilityLabel={centerAction.label}
              className="h-14 w-14 items-center justify-center rounded-full bg-brand-500 shadow-lg shadow-brand-700 active:opacity-90"
              style={{ borderWidth: 4, borderColor: '#faf7f2' }}
            >
              <Ionicons name={centerAction.icon} size={26} color="#ffffff" />
            </Pressable>
            <View style={{ height: 16, justifyContent: 'center' }}>
              <Text className="text-[10px] font-semibold text-brand-600" numberOfLines={1}>
                {centerAction.label}
              </Text>
            </View>
          </View>
        ) : null}
        {visibleRoutes.slice(splitAt).map(renderTab)}
      </View>
    </View>
  );
}
