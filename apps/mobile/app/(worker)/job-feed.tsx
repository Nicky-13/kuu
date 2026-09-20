import { Ionicons } from '@expo/vector-icons';
import { SERVICE_CATEGORIES, type JobWithProfiles, type ServiceCategoryId } from '@revo-fix/shared';
import { FlatList, Pressable, RefreshControl, Switch, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { Avatar } from '../../src/components/Avatar';
import { JobPhotoStrip } from '../../src/components/JobPhotoStrip';
import { Text } from '../../src/components/LocalizedText';
import { Reveal } from '../../src/components/Reveal';
import { StatCard } from '../../src/components/StatCard';
import { useAuth } from '../../src/hooks/useAuth';
import { useLocale } from '../../src/hooks/useLocale';
import { useUpdateWorkerProfile } from '../../src/hooks/useProfile';
import { useAcceptJob, useCustomerTrustInfo, useDeclineJob, useJobFeed } from '../../src/hooks/useWorkerJobs';
import { SERVICE_CATEGORY_COLORS } from '../../src/lib/categoryColors';

export default function JobFeed() {
  const { t } = useLocale();
  const { session, profile, workerProfile } = useAuth();
  const { data: jobs, isLoading, isRefetching, refetch } = useJobFeed();
  const updateWorkerProfile = useUpdateWorkerProfile();
  const isOnline = !!workerProfile?.is_available;
  const firstName = profile?.full_name?.trim().split(' ')[0] ?? '';
  const acceptJob = useAcceptJob();
  const declineJob = useDeclineJob();

  const handleAccept = (job: JobWithProfiles) => {
    if (!workerProfile?.is_verified) {
      alert(t('jobFeed.pendingApprovalTitle'), t('jobFeed.pendingApprovalMessage'));
      return;
    }
    alert(t('jobFeed.acceptJobTitle'), t('jobFeed.acceptJobMessage', { category: job.category }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('jobFeed.accept'),
        onPress: () =>
          acceptJob.mutate(job.id, {
            onError: (error) => alert(t('jobFeed.couldNotAcceptJob'), error.message),
          }),
      },
    ]);
  };

  const handleDecline = (job: JobWithProfiles) => {
    alert(t('jobFeed.declineJobTitle'), t('jobFeed.declineJobMessage', { category: job.category }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('jobFeed.decline'),
        style: 'destructive',
        onPress: () =>
          declineJob.mutate(job.id, {
            onError: (error) => alert(t('jobFeed.couldNotDeclineJob'), error.message),
          }),
      },
    ]);
  };

  const toggleOnline = (next: boolean) => {
    updateWorkerProfile.mutate(
      { isAvailable: next },
      { onError: (error) => alert(t('profile.couldNotUpdateProfile'), error.message) }
    );
  };

  const header = (
    <View className="mb-1">
      <View className="flex-row items-center">
        <View className="rounded-full bg-white p-0.5 shadow-sm shadow-gray-300">
          <Avatar uri={profile?.avatar_url} name={profile?.full_name} size={48} />
        </View>
        <View className="ml-3 flex-1">
          <Text className="text-lg font-bold text-gray-900" numberOfLines={1}>
            {t('jobFeed.greeting', { name: firstName })}
          </Text>
          <Text className="text-xs text-gray-500" numberOfLines={1}>
            {t('jobFeed.subtitle')}
          </Text>
        </View>
      </View>

      <View className="mt-4 flex-row items-center rounded-3xl bg-white p-4 shadow-sm shadow-gray-300">
        <View className={`h-10 w-10 items-center justify-center rounded-full ${isOnline ? 'bg-emerald-100' : 'bg-gray-100'}`}>
          <View className={`h-3 w-3 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-gray-400'}`} />
        </View>
        <View className="ml-3 flex-1 pr-2">
          <Text className="text-base font-bold text-gray-900">{isOnline ? t('jobFeed.online') : t('jobFeed.offline')}</Text>
          <Text className="text-xs text-gray-500">{isOnline ? t('jobFeed.onlineHint') : t('jobFeed.offlineHint')}</Text>
        </View>
        <Switch
          value={isOnline}
          onValueChange={toggleOnline}
          disabled={!workerProfile || updateWorkerProfile.isPending}
          trackColor={{ false: '#d1d5db', true: '#34d399' }}
        />
      </View>

      <View className="mt-3 flex-row gap-3">
        <StatCard
          icon="star"
          color="#f59e0b"
          value={workerProfile?.rating_avg != null ? Number(workerProfile.rating_avg).toFixed(1) : '—'}
          label={t('jobFeed.statRating')}
        />
        <StatCard icon="checkmark-done" color="#1d5aa8" value={String(workerProfile?.total_jobs ?? 0)} label={t('jobFeed.statJobs')} />
        <StatCard icon="flash" color="#ea580c" value={String(jobs?.length ?? 0)} label={t('jobFeed.statOpen')} />
      </View>

      <Text className="mb-3 mt-6 text-lg font-bold text-gray-900">{t('jobFeed.title')}</Text>
    </View>
  );

  return (
    <View className="flex-1 bg-cream">
      <FlatList
        ListHeaderComponent={header}
        data={jobs}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
        ItemSeparatorComponent={() => <View className="h-3" />}
        contentContainerStyle={{ padding: 20, paddingBottom: 24 }}
        ListEmptyComponent={
          !isLoading ? (
            <View className="mt-16 items-center">
              <Text className="text-gray-400">{t('jobFeed.emptyState')}</Text>
            </View>
          ) : null
        }
        renderItem={({ item, index }) => (
          <Reveal index={index}>
            <JobFeedCard
              job={item}
              isTargeted={item.worker_id === session?.user.id}
              onAccept={() => handleAccept(item)}
              onDecline={() => handleDecline(item)}
              isAccepting={acceptJob.isPending}
              isDeclining={declineJob.isPending}
            />
          </Reveal>
        )}
      />
    </View>
  );
}

function JobFeedCard({
  job,
  isTargeted,
  onAccept,
  onDecline,
  isAccepting,
  isDeclining,
}: {
  job: JobWithProfiles;
  isTargeted: boolean;
  onAccept: () => void;
  onDecline: () => void;
  isAccepting: boolean;
  isDeclining: boolean;
}) {
  const { t } = useLocale();
  const { data: trust } = useCustomerTrustInfo(job.customer_id);
  const accent = SERVICE_CATEGORY_COLORS[job.category as ServiceCategoryId];

  return (
    <View className="rounded-3xl bg-white p-4 shadow-sm shadow-gray-300">
      <View className="flex-row">
        <JobPhotoStrip photoUrls={job.photo_urls} photoUrl={job.photo_url} size={64} />
        <View className="flex-1">
          <View className="flex-row items-center justify-between">
            <View className="flex-shrink flex-row items-center gap-2 pr-2">
              <View className={`h-8 w-8 items-center justify-center rounded-xl ${accent?.bg ?? 'bg-brand-50'}`}>
                <Ionicons
                  name={(SERVICE_CATEGORIES.find((c) => c.id === job.category)?.icon ?? 'construct-outline') as keyof typeof Ionicons.glyphMap}
                  size={16}
                  color={accent?.fg ?? '#1d5aa8'}
                />
              </View>
              <Text className="flex-shrink text-base font-bold text-gray-900" numberOfLines={1}>
                {t(`serviceCategory.${job.category as ServiceCategoryId}`)}
              </Text>
            </View>
            {isTargeted ? (
              <View className="flex-row items-center gap-1 rounded-full bg-brand-100 px-2 py-0.5">
                <Ionicons name="star" size={10} color="#12386c" />
                <Text className="text-xs font-semibold text-brand-700">{t('jobFeed.requestedForYou')}</Text>
              </View>
            ) : null}
          </View>
          <Text className="mt-1 text-sm text-gray-500" numberOfLines={2}>
            {job.description}
          </Text>
          {isTargeted ? (
            <Text className="mt-2 text-xs text-gray-400">{job.location_address}</Text>
          ) : (
            <Text className="mt-2 text-xs text-gray-400">
              {job.township ? `${t(`township.${job.township}`)} · ` : ''}
              {t('jobFeed.addressHiddenUntilAccepted')}
            </Text>
          )}
          {job.scheduled_date ? (
            <Text className="mt-1 text-xs font-medium text-brand-600">
              {t('schedule.scheduledFor', {
                date: job.scheduled_date,
                window: job.scheduled_window ? t(`schedule.window.${job.scheduled_window}`) : '',
              })}
            </Text>
          ) : null}
        </View>
      </View>

      <View className="mt-3 flex-row items-center justify-between rounded-xl bg-gray-50 px-3 py-2">
        <Text className="text-xs font-medium text-gray-700" numberOfLines={1}>
          {job.customer?.full_name ?? t('jobFeed.customer')}
        </Text>
        <Text className="text-xs text-gray-400">
          {trust
            ? t('jobFeed.customerTrustSummary', {
                jobs: String(trust.completed_jobs),
                since: String(new Date(trust.member_since).getFullYear()),
              })
            : t('jobFeed.customerTrustLoading')}
        </Text>
      </View>
      {trust && trust.cancelled_jobs > 0 ? (
        <Text className="mt-1 text-xs text-amber-600">
          {t('jobFeed.customerCancelledWarning', { count: String(trust.cancelled_jobs) })}
        </Text>
      ) : null}

      <View className="mt-3 flex-row gap-2">
        <Pressable
          onPress={onAccept}
          disabled={isAccepting}
          className="flex-1 rounded-xl bg-brand-500 py-2.5 active:opacity-80 disabled:opacity-50"
        >
          <Text className="text-center text-sm font-semibold text-white">{t('jobFeed.acceptJobButton')}</Text>
        </Pressable>
        {isTargeted ? (
          <Pressable
            onPress={onDecline}
            disabled={isDeclining}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 active:opacity-80 disabled:opacity-50"
          >
            <Text className="text-center text-sm font-semibold text-gray-600">{t('jobFeed.decline')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
