import { Ionicons } from '@expo/vector-icons';
import type { ServiceCategoryId } from '@revo-fix/shared';
import { router } from 'expo-router';
import { FlatList, Image, Pressable, RefreshControl, View } from 'react-native';
import { Text } from '../../src/components/LocalizedText';
import { GuestHeaderActions } from '../../src/components/GuestHeaderActions';
import { type GuestJob, useGuestOpenJobs } from '../../src/hooks/useGuest';
import { useLocale } from '../../src/hooks/useLocale';

export default function GuestJobs() {
  const { t } = useLocale();
  const { data: jobs, isLoading, isRefetching, refetch } = useGuestOpenJobs();

  return (
    <View className="flex-1 bg-cream px-5 pt-16">
      <View className="flex-row items-start justify-between">
        <View className="flex-1 pr-3">
          <Text className="text-2xl font-bold text-gray-900">{t('guest.jobsTitle')}</Text>
          <Text className="mt-0.5 text-sm text-gray-500">{t('guest.jobsSubtitle')}</Text>
        </View>
        <GuestHeaderActions />
      </View>

      <FlatList
        className="mt-4 flex-1"
        data={jobs}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
        ItemSeparatorComponent={() => <View className="h-3" />}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          !isLoading ? (
            <View className="mt-16 items-center">
              <Text className="text-gray-400">{t('guest.emptyJobs')}</Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => <GuestJobCard job={item} />}
      />
    </View>
  );
}

function GuestJobCard({ job }: { job: GuestJob }) {
  const { t } = useLocale();
  return (
    <Pressable
      onPress={() => router.push('/(auth)/sign-in')}
      className="rounded-3xl bg-white shadow-sm shadow-gray-300 p-4 active:opacity-80"
    >
      <View className="flex-row">
        {job.photo_url ? <Image source={{ uri: job.photo_url }} className="mr-3 h-16 w-16 rounded-xl bg-gray-200" /> : null}
        <View className="flex-1">
          <Text className="text-base font-semibold capitalize text-gray-900">
            {t(`serviceCategory.${job.category as ServiceCategoryId}`)}
          </Text>
          {job.township ? <Text className="mt-1 text-sm text-gray-500">{t(`township.${job.township}`)}</Text> : null}
          <View className="mt-2 flex-row items-center">
            <Ionicons name="lock-closed-outline" size={12} color="#9ca3af" />
            <Text className="ml-1 text-xs font-medium text-gray-400">{t('guest.signInToViewDetails')}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}
