import { Ionicons } from '@expo/vector-icons';
import type { JobStatus, JobWithProfiles } from '@revo-fix/shared';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { CancelReasonModal } from '../../src/components/CancelReasonModal';
import { ContactRow } from '../../src/components/JobContact';
import { JobPhotoStrip } from '../../src/components/JobPhotoStrip';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { useClaimPaymentSent } from '../../src/hooks/usePayments';
import { useCancelJob, useCustomerJobs } from '../../src/hooks/useJobs';
import { useLocale } from '../../src/hooks/useLocale';
import { useUnreadJobIds } from '../../src/hooks/useMessages';
import { useCustomerRatings, useRateJob } from '../../src/hooks/useRatings';

const FILTERS: { key: string; labelKey: 'filterActive' | 'filterCompleted' | 'filterCancelled'; statuses: JobStatus[] }[] = [
  {
    key: 'active',
    labelKey: 'filterActive',
    statuses: ['requested', 'assigned', 'on_the_way', 'arrived', 'in_progress'],
  },
  { key: 'completed', labelKey: 'filterCompleted', statuses: ['completed'] },
  { key: 'cancelled', labelKey: 'filterCancelled', statuses: ['cancelled'] },
];

export default function MyJobs() {
  const { t } = useLocale();
  const [filterKey, setFilterKey] = useState<(typeof FILTERS)[number]['key']>('active');
  const activeFilter = FILTERS.find((f) => f.key === filterKey)!;
  const { data: jobs, isLoading, isRefetching, refetch } = useCustomerJobs(activeFilter.statuses);
  const { data: myRatings } = useCustomerRatings();
  const { data: unreadJobIds, refetch: refetchUnread } = useUnreadJobIds();

  // See active-work.tsx for why: realtime only catches messages sent while
  // this screen is mounted, so refetch on focus to cover the rest.
  useFocusEffect(
    useCallback(() => {
      refetchUnread();
    }, [refetchUnread])
  );

  return (
    <View className="flex-1 bg-cream pt-16">
      <Text className="px-5 text-2xl font-bold text-gray-900">{t('myJobs.title')}</Text>

      <View className="mt-4 flex-row px-5">
        {FILTERS.map((filter) => {
          const isActive = filter.key === filterKey;
          return (
            <Pressable
              key={filter.key}
              onPress={() => setFilterKey(filter.key)}
              className={`mr-2 rounded-full px-4 py-2.5 ${isActive ? 'bg-brand-500' : 'bg-gray-100'}`}
            >
              <Text className={`text-sm font-medium ${isActive ? 'text-white' : 'text-gray-600'}`}>
                {t(`myJobs.${filter.labelKey}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <FlatList
        className="mt-4 flex-1 px-5"
        data={jobs}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
        ItemSeparatorComponent={() => <View className="h-3" />}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          !isLoading ? (
            <View className="mt-16 items-center">
              <Text className="text-gray-400">
                {t('myJobs.emptyState', { filter: t(`myJobs.${activeFilter.labelKey}`) })}
              </Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <JobCard job={item} existingRating={myRatings?.[item.id]} hasUnreadMessages={unreadJobIds?.has(item.id) ?? false} />
        )}
      />
    </View>
  );
}

function JobCard({
  job,
  existingRating,
  hasUnreadMessages,
}: {
  job: JobWithProfiles;
  existingRating?: { stars: number; comment: string | null };
  hasUnreadMessages: boolean;
}) {
  const { t } = useLocale();
  const claimPayment = useClaimPaymentSent();
  const rateJob = useRateJob();
  const cancelJob = useCancelJob();
  const [selectedStars, setSelectedStars] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [showCancelReason, setShowCancelReason] = useState(false);

  // Cancelling after the worker's arrived/in_progress needs a reason
  // (schema.sql section 23) — earlier stages don't.
  const needsCancelReason = job.status === 'arrived' || job.status === 'in_progress';

  const handleCancel = () => {
    if (needsCancelReason) {
      setShowCancelReason(true);
      return;
    }
    alert(t('myJobs.cancelJobTitle'), t('myJobs.cancelJobMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('myJobs.cancelJobButton'),
        style: 'destructive',
        onPress: () =>
          cancelJob.mutate(
            { jobId: job.id },
            { onError: (error) => alert(t('myJobs.couldNotCancelJob'), error.message) }
          ),
      },
    ]);
  };

  const handleCancelWithReason = (reason: string) => {
    cancelJob.mutate(
      { jobId: job.id, reason },
      {
        onSuccess: () => setShowCancelReason(false),
        onError: (error) => alert(t('myJobs.couldNotCancelJob'), error.message),
      }
    );
  };

  const handleClaimPayment = () => {
    alert(
      t('myJobs.confirmPaymentTitle'),
      t('myJobs.confirmPaymentMessage', { amount: Number(job.estimated_amount).toLocaleString() }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('myJobs.ivePaidButton'),
          onPress: () =>
            claimPayment.mutate(
              { jobId: job.id, amount: Number(job.estimated_amount) },
              { onError: (error) => alert(t('myJobs.couldNotRecordPayment'), error.message) }
            ),
        },
      ]
    );
  };

  const handleSubmitRating = () => {
    if (!selectedStars) return;
    rateJob.mutate(
      { jobId: job.id, stars: selectedStars, comment: comment.trim() || undefined },
      { onError: (error) => alert(t('myJobs.couldNotSubmitRating'), error.message) }
    );
  };

  return (
    <View className="rounded-3xl bg-white shadow-sm shadow-gray-300 p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-semibold capitalize text-gray-900">{job.category}</Text>
        <View className="rounded-full bg-brand-100 px-3 py-1.5">
          <Text className="text-xs font-semibold text-brand-700">{t(`jobStatus.${job.status}`)}</Text>
        </View>
      </View>
      <View className="mt-1 flex-row">
        <JobPhotoStrip photoUrls={job.photo_urls} photoUrl={job.photo_url} size={56} />
        <View className="flex-1">
          <Text className="text-sm text-gray-500" numberOfLines={2}>
            {job.description}
          </Text>
          <Text className="mt-2 text-xs text-gray-400">{job.location_address}</Text>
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

      {job.worker ? (
        <View className="mt-3 flex-row items-center rounded-xl bg-gray-50 px-3 py-2">
          <View className="h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-brand-100">
            {job.worker.avatar_url ? (
              <Image source={{ uri: job.worker.avatar_url }} className="h-8 w-8" />
            ) : (
              <Text className="text-sm font-bold text-brand-700">{job.worker.full_name.charAt(0).toUpperCase()}</Text>
            )}
          </View>
          <View className="ml-2 flex-1">
            <Text className="text-sm font-semibold text-gray-900">{job.worker.full_name}</Text>
          </View>
          {job.worker.worker_profile?.rating_avg != null ? (
            <View className="mr-2 flex-row items-center">
              <Ionicons name="star" size={14} color="#f59e0b" />
              <Text className="ml-1 text-xs font-medium text-gray-600">
                {Number(job.worker.worker_profile.rating_avg).toFixed(1)}
              </Text>
            </View>
          ) : null}
          <Pressable
            onPress={() => router.push(`/chat/${job.id}`)}
            className="h-8 w-8 items-center justify-center rounded-full bg-brand-50 active:opacity-70"
          >
            <Ionicons name="chatbubble-outline" size={15} color="#1d5aa8" />
            {hasUnreadMessages ? (
              <View className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-red-500" />
            ) : null}
          </Pressable>
        </View>
      ) : null}

      <ContactRow job={job} label={t('contact.technician')} />

      {job.status === 'requested' ||
      job.status === 'assigned' ||
      job.status === 'on_the_way' ||
      job.status === 'arrived' ||
      job.status === 'in_progress' ? (
        <Pressable
          onPress={handleCancel}
          disabled={cancelJob.isPending}
          className="mt-3 self-start px-1 py-1"
        >
          <Text className="text-xs font-medium text-red-500 underline">{t('myJobs.cancelJobButton')}</Text>
        </Pressable>
      ) : null}

      <CancelReasonModal
        visible={showCancelReason}
        onDismiss={() => setShowCancelReason(false)}
        onSubmit={handleCancelWithReason}
        isSubmitting={cancelJob.isPending}
      />

      {job.status === 'completed' ? (
        <View className="mt-3 border-t border-gray-200 pt-3">
          {job.payment_status === 'unpaid' ? (
            <Pressable
              onPress={handleClaimPayment}
              disabled={claimPayment.isPending}
              className="rounded-xl bg-brand-500 py-2.5 active:opacity-80 disabled:opacity-50"
            >
              <Text className="text-center text-sm font-semibold text-white">
                {t('myJobs.ivePaid', { amount: Number(job.estimated_amount).toLocaleString() })}
              </Text>
            </Pressable>
          ) : (
            <Text className="text-xs font-medium text-gray-500">
              {t('myJobs.paymentLabel', { status: t(`paymentStatus.${job.payment_status}`) })}
            </Text>
          )}

          {Number(job.materials_amount) > 0 ? (
            <Text className="mt-1 text-xs text-gray-400">
              {t('myJobs.priceBreakdown', {
                materials: Number(job.materials_amount).toLocaleString(),
              })}
            </Text>
          ) : null}

          {job.worker_id ? (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: `/technician/${job.worker_id}`,
                  params: { prefillAddress: job.location_address, prefillTownship: job.township ?? undefined },
                })
              }
              className="mt-3 self-start"
            >
              <Text className="text-xs font-semibold text-brand-600 underline">{t('myJobs.bookAgain')}</Text>
            </Pressable>
          ) : null}

          {job.payment_status === 'paid' ? (
            <View className="mt-3 items-center">
              {existingRating ? (
                <View className="w-full items-center">
                  <View className="flex-row items-center">
                    <Text className="mr-2 text-xs text-gray-500">{t('myJobs.youRatedThisJob')}</Text>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Ionicons
                        key={n}
                        name={n <= existingRating.stars ? 'star' : 'star-outline'}
                        size={16}
                        color="#f59e0b"
                      />
                    ))}
                  </View>
                  {existingRating.comment ? (
                    <Text className="mt-1 text-center text-xs italic text-gray-500">"{existingRating.comment}"</Text>
                  ) : null}
                </View>
              ) : (
                <View className="w-full items-center">
                  <Text className="mb-1 text-xs text-gray-500">{t('myJobs.rateThisJob')}</Text>
                  <View className="flex-row">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Pressable key={n} onPress={() => setSelectedStars(n)} className="p-1">
                        <Ionicons
                          name={selectedStars && n <= selectedStars ? 'star' : 'star-outline'}
                          size={26}
                          color="#f59e0b"
                        />
                      </Pressable>
                    ))}
                  </View>
                  {selectedStars ? (
                    <View className="mt-2 w-full">
                      <TextInput
                        value={comment}
                        onChangeText={setComment}
                        placeholder={t('myJobs.commentPlaceholder')}
                        multiline
                        numberOfLines={2}
                        className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm"
                      />
                      <Pressable
                        onPress={handleSubmitRating}
                        disabled={rateJob.isPending}
                        className="mt-2 self-center rounded-xl bg-brand-500 px-5 py-2 active:opacity-80 disabled:opacity-50"
                      >
                        <Text className="text-center text-sm font-semibold text-white">
                          {rateJob.isPending ? t('myJobs.submittingRating') : t('myJobs.submitRating')}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              )}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
