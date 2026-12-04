import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { FloatingTabBar } from '../../src/components/FloatingTabBar';
import { View } from 'react-native';
import { VerificationBanner } from '../../src/components/VerificationBanner';
import { RoleGate } from '../../src/components/RoleGate';
import { useLocale } from '../../src/hooks/useLocale';

export default function WorkerTabsLayout() {
  return (
    <RoleGate allow="worker">
      <WorkerTabsLayoutInner />
    </RoleGate>
  );
}

function WorkerTabsLayoutInner() {
  const { t } = useLocale();

  return (
    <View className="flex-1 bg-cream">
      <View style={{ paddingTop: 50 }}>
        <VerificationBanner />
      </View>
      <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: '#1d5aa8',
          tabBarInactiveTintColor: '#9ca3af',
        }}
      >
        <Tabs.Screen name="index" options={{ href: null }} />
        <Tabs.Screen
          name="job-feed"
          options={{
            title: t('tabs.jobFeed'),
            tabBarIcon: ({ color, size }) => <Ionicons name="list-outline" size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="active-work"
          options={{
            title: t('tabs.activeWork'),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="hammer-outline" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="rates"
          options={{
            title: t('tabs.rates'),
            tabBarIcon: ({ color, size }) => <Ionicons name="pricetag-outline" size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="earnings"
          options={{
            title: t('tabs.earnings'),
            tabBarIcon: ({ color, size }) => <Ionicons name="wallet-outline" size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: t('tabs.profile'),
            tabBarIcon: ({ color, size }) => <Ionicons name="person-outline" size={size} color={color} />,
          }}
        />
      </Tabs>
    </View>
  );
}
