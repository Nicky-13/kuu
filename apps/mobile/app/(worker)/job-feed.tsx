import type { JobWithProfiles } from '@revo-fix/shared';
import { Alert, FlatList, Pressable, RefreshControl, View } from 'react-native';
import { JobPhotoStrip } from '../../src/components/JobPhotoStrip';
import { Text } from '../../src/components/LocalizedText';
import { useAuth } from '../../src/hooks/useAuth';
import { useLocale } from '../../src/hooks/useLocale';
import { useAcceptJob, useCustomerTrustInfo, useDeclineJob, useJobFeed } from '../../src/hooks/useWorkerJobs';

export default function JobFeed() {
  const { t } = useLocale();
  const { session, workerProfile } = useAuth();
  const { data: jobs, isLoading, isRefetching, refetch } = useJobFeed();
  const acceptJob = useAcceptJob();
  const declineJob = useDeclineJob();

  const handleAccept = (job: JobWithProfiles) => {
    if (!workerProfile?.is_verified) {
      Alert.alert(t('jobFeed.pendingApprovalTitle'), t('jobFeed.pendingApprovalMessage'));
      return;
    }
    Alert.alert(t('jobFeed.acceptJobTitle'), t('jobFeed.acceptJobMessage', { category: job.category }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('jobFeed.accept'),
        onPress: () =>
          acceptJob.mutate(job.id, {
            onError: (error) => Alert.alert(t('jobFeed.couldNotAcceptJob'), error.message),
          }),
      },
    ]);
  };

  const handleDecline = (job: JobWithProfiles) => {
    Alert.alert(t('jobFeed.declineJobTitle'), t('jobFeed.declineJobMessage', { category: job.category }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('jobFeed.decline'),
        style: 'destructive',
        onPress: () =>
          declineJob.mutate(job.id, {
            onError: (error) => Alert.alert(t('jobFeed.couldNotDeclineJob'), error.message),
          }),
      },
    ]);
  };

  return (
    <View className="flex-1 bg-white px-5 pt-4">
      <Text className="text-2xl font-bold text-gray-900">{t('jobFeed.title')}</Text>
      <Text className="mb-4 text-sm text-gray-500">{t('jobFeed.subtitle')}</Text>

      <FlatList
        data={jobs}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
        ItemSeparatorComponent={() => <View className="h-3" />}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          !isLoading ? (
            <View className="mt-16 items-center">
              <Text className="text-gray-400">{t('jobFeed.emptyState')}</Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <JobFeedCard
            job={item}
            isTargeted={item.worker_id === session?.user.id}
            onAccept={() => handleAccept(item)}
            onDecline={() => handleDecline(item)}
            isAccepting={acceptJob.isPending}
            isDeclining={declineJob.isPending}
          />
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

  return (
    <View className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
      <View className="flex-row">
        <JobPhotoStrip photoUrls={job.photo_urls} photoUrl={job.photo_url} size={64} />
        <View className="flex-1">
          <View className="flex-row items-center justify-between">
            <Text className="text-base font-semibold capitalize text-gray-900">{job.category}</Text>
            {isTargeted ? (
              <View className="rounded-full bg-brand-100 px-2 py-0.5">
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

      <View className="mt-3 flex-row items-center justify-between rounded-xl bg-white px-3 py-2">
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
