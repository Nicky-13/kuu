import { Ionicons } from '@expo/vector-icons';
import { router, Tabs } from 'expo-router';
import { FloatingTabBar } from '../../src/components/FloatingTabBar';
import { RoleGate } from '../../src/components/RoleGate';
import { useLocale } from '../../src/hooks/useLocale';

export default function CustomerTabsLayout() {
  return (
    <RoleGate allow="customer">
      <CustomerTabsLayoutInner />
    </RoleGate>
  );
}

function CustomerTabsLayoutInner() {
  const { t } = useLocale();

  return (
    <Tabs
      tabBar={(props) => (
        <FloatingTabBar
          {...props}
          centerAction={{ icon: 'add', label: t('tabs.book'), onPress: () => router.push('/job/new') }}
        />
      )}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#1d5aa8',
        tabBarInactiveTintColor: '#9ca3af',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="my-jobs"
        options={{
          title: t('tabs.myJobs'),
          tabBarIcon: ({ color, size }) => <Ionicons name="briefcase-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="directory"
        options={{
          title: t('tabs.directory'),
          tabBarIcon: ({ color, size }) => <Ionicons name="search-outline" size={size} color={color} />,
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
  );
}
