import { Ionicons } from '@expo/vector-icons';
import type { UserRole } from '@revo-fix/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { LanguageSwitch } from '../../src/components/LanguageSwitch';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { type AdminUser, useAllUsers } from '../../src/hooks/useAdmin';
import { useAuth } from '../../src/hooks/useAuth';
import { useLocale } from '../../src/hooks/useLocale';

const ROLE_COLORS: Record<UserRole, string> = {
  customer: 'bg-blue-100 text-blue-700',
  worker: 'bg-brand-100 text-brand-700',
  admin: 'bg-purple-100 text-purple-700',
};

export default function AdminUsers() {
  const { t } = useLocale();
  const { signOut } = useAuth();
  const [search, setSearch] = useState('');
  const [showDeleted, setShowDeleted] = useState(false);
  const { data: users, isLoading, isRefetching, refetch } = useAllUsers(showDeleted);

  const roleLabel = (role: UserRole) =>
    role === 'customer' ? t('adminUsers.roleCustomer') : role === 'worker' ? t('adminUsers.roleWorker') : t('adminUsers.roleAdmin');

  const handleSignOut = () => {
    alert(t('common.signOutConfirmTitle'), t('common.signOutConfirmMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.signOut'),
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/(auth)/sign-in');
        },
      },
    ]);
  };

  const filtered = useMemo(() => {
    if (!users) return [];
    const query = search.trim().toLowerCase();
    if (!query) return users;
    return users.filter(
      (u: AdminUser) => u.full_name.toLowerCase().includes(query) || (u.private?.phone_number ?? '').includes(query)
    );
  }, [users, search]);

  return (
    <View className="flex-1 bg-cream px-5 pt-16">
      <View className="mb-1 flex-row items-center justify-between">
        <Text className="text-2xl font-bold text-gray-900">{t('adminUsers.title')}</Text>
        <View className="flex-row items-center gap-2">
          <LanguageSwitch />
          <Pressable onPress={handleSignOut} className="p-1">
            <Ionicons name="log-out-outline" size={22} color="#6b7280" />
          </Pressable>
        </View>
      </View>
      <Text className="mb-4 text-sm text-gray-500">
        {t('adminUsers.subtitle', { count: users?.length ?? 0 })}
      </Text>

      <View className="mb-3 flex-row items-center rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
        <Ionicons name="search-outline" size={18} color="#9ca3af" />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={t('adminUsers.searchPlaceholder')}
          className="ml-2 flex-1 text-base"
        />
      </View>

      <View className="mb-4 flex-row gap-2">
        {[false, true].map((deleted) => {
          const isActive = showDeleted === deleted;
          return (
            <Pressable
              key={String(deleted)}
              onPress={() => setShowDeleted(deleted)}
              className={`rounded-full px-4 py-2.5 ${isActive ? 'bg-brand-500' : 'bg-gray-100'}`}
            >
              <Text className={`text-sm font-medium ${isActive ? 'text-white' : 'text-gray-600'}`}>
                {deleted ? t('adminUsers.filterShowDeleted') : t('adminUsers.filterActive')}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
        ItemSeparatorComponent={() => <View className="h-3" />}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          !isLoading ? (
            <View className="mt-16 items-center">
              <Text className="text-gray-400">{t('adminUsers.emptyState')}</Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => <UserCard user={item} roleLabel={roleLabel} />}
      />
    </View>
  );
}

function UserCard({ user, roleLabel }: { user: AdminUser; roleLabel: (role: UserRole) => string }) {
  const { t } = useLocale();
  const isDeleted = Boolean(user.deleted_at);
  return (
    <View className={`rounded-3xl bg-white shadow-sm shadow-gray-300 p-4 ${isDeleted ? 'opacity-60' : ''}`}>
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-semibold text-gray-900">{user.full_name}</Text>
        <View className="flex-row items-center gap-1.5">
          {isDeleted ? (
            <View className="rounded-full bg-gray-200 px-3 py-1.5">
              <Text className="text-xs font-semibold text-gray-600">{t('adminUsers.deletedBadge')}</Text>
            </View>
          ) : null}
          <View className={`rounded-full px-3 py-1.5 ${ROLE_COLORS[user.role].split(' ')[0]}`}>
            <Text className={`text-xs font-semibold ${ROLE_COLORS[user.role].split(' ')[1]}`}>
              {roleLabel(user.role)}
            </Text>
          </View>
        </View>
      </View>
      <Text className="mt-1 text-sm text-gray-500">{user.private?.phone_number}</Text>
      {user.worker_profile ? (
        <Text className="mt-1 text-xs text-gray-400">
          {user.worker_profile.is_verified ? t('adminUsers.verified') : t('adminUsers.pendingVerification')} ·{' '}
          {t('adminUsers.jobsCompleted', { count: user.worker_profile.total_jobs ?? 0 })}
        </Text>
      ) : null}
    </View>
  );
}
