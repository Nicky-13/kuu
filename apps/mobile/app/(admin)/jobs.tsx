import { Ionicons } from '@expo/vector-icons';
import type { JobStatus, PaymentStatus } from '@revo-fix/shared';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { JobPhotoStrip } from '../../src/components/JobPhotoStrip';
import { Text } from '../../src/components/LocalizedText';
import {
  type AdminJob,
  type HighMaterialsFlag,
  type LateCancellationFlag,
  type LowPriceFlag,
  useAllJobs,
  useHighMaterialsFlags,
  useLateCancellationFlags,
  useLowPriceFlags,
} from '../../src/hooks/useAdmin';
import { useLocale } from '../../src/hooks/useLocale';
import { useResolvePaymentDispute } from '../../src/hooks/usePayments';

const STATUS_FILTERS: { labelKey: string; statuses?: JobStatus[]; flagged?: boolean }[] = [
  { labelKey: 'filterAll' },
  { labelKey: 'filterRequested', statuses: ['requested'] },
  { labelKey: 'filterAssigned', statuses: ['assigned'] },
  { labelKey: 'filterOnTheWay', statuses: ['on_the_way'] },
  { labelKey: 'filterArrived', statuses: ['arrived'] },
  { labelKey: 'filterInProgress', statuses: ['in_progress'] },
  { labelKey: 'filterCompleted', statuses: ['completed'] },
  { labelKey: 'filterCancelled', statuses: ['cancelled'] },
  { labelKey: 'filterFlagged', flagged: true },
];

/** Groups the 7 job statuses into 4 visual families so the badge color carries meaning at a glance. */
const JOB_STATUS_STYLE: Record<JobStatus, { bg: string; text: string }> = {
  requested: { bg: 'bg-gray-100', text: 'text-gray-600' },
  assigned: { bg: 'bg-blue-100', text: 'text-blue-700' },
  on_the_way: { bg: 'bg-blue-100', text: 'text-blue-700' },
  arrived: { bg: 'bg-blue-100', text: 'text-blue-700' },
  in_progress: { bg: 'bg-blue-100', text: 'text-blue-700' },
  completed: { bg: 'bg-brand-100', text: 'text-brand-700' },
  cancelled: { bg: 'bg-red-50', text: 'text-red-600' },
};

const PAYMENT_STATUS_STYLE: Record<PaymentStatus, { bg: string; text: string }> = {
  unpaid: { bg: 'bg-gray-100', text: 'text-gray-500' },
  escrow_held: { bg: 'bg-gray-100', text: 'text-gray-500' },
  pending_confirmation: { bg: 'bg-amber-100', text: 'text-amber-700' },
  disputed: { bg: 'bg-red-100', text: 'text-red-700' },
  paid: { bg: 'bg-brand-100', text: 'text-brand-700' },
  refunded: { bg: 'bg-gray-100', text: 'text-gray-500' },
};

export default function AdminJobs() {
  const { t } = useLocale();
  const [filterIndex, setFilterIndex] = useState(0);
  const activeFilter = STATUS_FILTERS[filterIndex];
  const { data: jobs, isLoading, isRefetching, refetch } = useAllJobs(activeFilter.flagged ? undefined : activeFilter.statuses);
  const {
    data: flags,
    isLoading: isLoadingFlags,
    isRefetching: isRefetchingFlags,
    refetch: refetchFlags,
  } = useLowPriceFlags();
  const {
    data: cancellationFlags,
    isLoading: isLoadingCancellationFlags,
    isRefetching: isRefetchingCancellationFlags,
    refetch: refetchCancellationFlags,
  } = useLateCancellationFlags();
  const {
    data: materialsFlags,
    isLoading: isLoadingMaterialsFlags,
    isRefetching: isRefetchingMaterialsFlags,
    refetch: refetchMaterialsFlags,
  } = useHighMaterialsFlags();

  if (activeFilter.flagged) {
    return (
      <View className="flex-1 bg-cream pt-16">
        <Text className="px-5 text-2xl font-bold text-gray-900">{t('adminJobs.title')}</Text>
        <Text className="mb-4 px-5 text-sm text-gray-500">{t('adminJobs.subtitle')}</Text>

        <FilterTabs filterIndex={filterIndex} setFilterIndex={setFilterIndex} />

        <ScrollView
          className="mt-4 flex-1 px-5"
          contentContainerStyle={{ paddingBottom: 24 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefetchingFlags || isRefetchingCancellationFlags || isRefetchingMaterialsFlags}
              onRefresh={() => {
                refetchFlags();
                refetchCancellationFlags();
                refetchMaterialsFlags();
              }}
            />
          }
        >
          <Text className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-400">
            {t('adminJobs.lowPriceSection')}
          </Text>
          <Text className="mb-3 text-xs text-gray-400">{t('adminJobs.flaggedExplain')}</Text>
          {!isLoadingFlags && (flags?.length ?? 0) === 0 ? (
            <Text className="mb-4 text-sm text-gray-400">{t('adminJobs.emptyFlagged')}</Text>
          ) : (
            flags?.map((flag: LowPriceFlag) => (
              <View key={flag.job_id} className="mb-3">
                <FlaggedJobCard flag={flag} />
              </View>
            ))
          )}

          <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-wide text-gray-400">
            {t('adminJobs.lateCancellationSection')}
          </Text>
          <Text className="mb-3 text-xs text-gray-400">{t('adminJobs.lateCancellationExplain')}</Text>
          {!isLoadingCancellationFlags && (cancellationFlags?.length ?? 0) === 0 ? (
            <Text className="text-sm text-gray-400">{t('adminJobs.emptyLateCancellations')}</Text>
          ) : (
            cancellationFlags?.map((flag: LateCancellationFlag) => (
              <View key={`${flag.person_id}-${flag.person_role}`} className="mb-3">
                <LateCancellationCard flag={flag} />
              </View>
            ))
          )}

          <Text className="mb-2 mt-2 text-sm font-semibold uppercase tracking-wide text-gray-400">
            {t('adminJobs.highMaterialsSection')}
          </Text>
          <Text className="mb-3 text-xs text-gray-400">{t('adminJobs.highMaterialsExplain')}</Text>
          {!isLoadingMaterialsFlags && (materialsFlags?.length ?? 0) === 0 ? (
            <Text className="text-sm text-gray-400">{t('adminJobs.emptyHighMaterials')}</Text>
          ) : (
            materialsFlags?.map((flag: HighMaterialsFlag) => (
              <View key={flag.job_id} className="mb-3">
                <HighMaterialsCard flag={flag} />
              </View>
            ))
          )}
        </ScrollView>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-cream pt-16">
      <Text className="px-5 text-2xl font-bold text-gray-900">{t('adminJobs.title')}</Text>
      <Text className="mb-4 px-5 text-sm text-gray-500">{t('adminJobs.subtitle')}</Text>

      <FilterTabs filterIndex={filterIndex} setFilterIndex={setFilterIndex} />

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
              <Text className="text-gray-400">{t('adminJobs.emptyState')}</Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => <AdminJobCard job={item} />}
      />
    </View>
  );
}

function FilterTabs({ filterIndex, setFilterIndex }: { filterIndex: number; setFilterIndex: (index: number) => void }) {
  const { t } = useLocale();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 20, alignItems: 'center' }}
      style={{ flexGrow: 0 }}
    >
      {STATUS_FILTERS.map((filterOption, index) => {
        const isActive = index === filterIndex;
        return (
          <Pressable
            key={filterOption.labelKey}
            onPress={() => setFilterIndex(index)}
            className={`mr-2 rounded-full px-3.5 py-2 active:opacity-80 ${isActive ? 'bg-brand-500' : 'bg-gray-100'}`}
          >
            <Text className={`text-xs font-medium ${isActive ? 'text-white' : 'text-gray-600'}`}>
              {t(`adminJobs.${filterOption.labelKey}`)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function FlaggedJobCard({ flag }: { flag: LowPriceFlag }) {
  const { t } = useLocale();
  return (
    <View className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-semibold capitalize text-gray-900">{flag.category}</Text>
        <Text className="text-sm font-bold text-amber-700">{Number(flag.labor_amount).toLocaleString()} MMK</Text>
      </View>
      <Text className="mt-1 text-xs font-medium text-gray-600">{flag.worker_name}</Text>
      <Text className="mt-2 text-xs text-amber-700">
        {t('adminJobs.flaggedVsAverage', {
          average: Number(flag.category_avg_labor_amount).toLocaleString(),
          count: String(flag.category_job_count),
        })}
      </Text>
    </View>
  );
}

function LateCancellationCard({ flag }: { flag: LateCancellationFlag }) {
  const { t } = useLocale();
  return (
    <View className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-semibold text-gray-900">{flag.person_name}</Text>
        <View className="rounded-full bg-amber-100 px-2 py-0.5">
          <Text className="text-xs font-semibold capitalize text-amber-700">
            {flag.person_role === 'worker' ? t('adminJobs.roleWorker') : t('adminJobs.roleCustomer')}
          </Text>
        </View>
      </View>
      <Text className="mt-2 text-xs text-amber-700">
        {t('adminJobs.lateCancellationCount', { count: String(flag.cancellation_count) })}
      </Text>
    </View>
  );
}

function HighMaterialsCard({ flag }: { flag: HighMaterialsFlag }) {
  const { t } = useLocale();
  return (
    <View className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-semibold capitalize text-gray-900">{flag.category}</Text>
        <Text className="text-sm font-bold text-amber-700">{Number(flag.materials_amount).toLocaleString()} MMK</Text>
      </View>
      <Text className="mt-1 text-xs font-medium text-gray-600">{flag.worker_name}</Text>
      <Text className="mt-2 text-xs text-amber-700">
        {t('adminJobs.highMaterialsVsAverage', {
          average: Number(flag.category_avg_materials_amount).toLocaleString(),
          count: String(flag.category_job_count),
        })}
      </Text>
    </View>
  );
}

function AdminJobCard({ job }: { job: AdminJob }) {
  const { t } = useLocale();
  const resolveDispute = useResolvePaymentDispute();
  const isDisputed = job.payment_status === 'disputed';
  const statusStyle = JOB_STATUS_STYLE[job.status];
  const paymentStyle = PAYMENT_STATUS_STYLE[job.payment_status];

  const handleResolve = (resolveAs: 'paid' | 'unpaid') => {
    alert(
      resolveAs === 'paid' ? t('adminJobs.markPaidTitle') : t('adminJobs.markUnpaidTitle'),
      resolveAs === 'paid' ? t('adminJobs.markPaidMessage') : t('adminJobs.markUnpaidMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.confirm'),
          onPress: () =>
            resolveDispute.mutate(
              { jobId: job.id, resolveAs },
              { onError: (error) => alert(t('adminJobs.couldNotResolve'), error.message) }
            ),
        },
      ]
    );
  };

  return (
    <View className={`rounded-2xl border p-4 ${isDisputed ? 'border-amber-300 bg-amber-50' : 'border-gray-100 bg-white shadow-sm shadow-gray-200'}`}>
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-semibold capitalize text-gray-900">{job.category}</Text>
        <View className={`rounded-full px-3 py-1 ${statusStyle.bg}`}>
          <Text className={`text-xs font-semibold ${statusStyle.text}`}>{t(`jobStatus.${job.status}`)}</Text>
        </View>
      </View>

      <View className="mt-2 flex-row items-center">
        <Ionicons name="person-outline" size={13} color="#6b7280" />
        <Text className="ml-1 text-xs font-medium text-gray-600" numberOfLines={1}>
          {job.customer?.full_name ?? '—'}
        </Text>
        <Ionicons name="arrow-forward" size={11} color="#9ca3af" style={{ marginHorizontal: 6 }} />
        <Ionicons name="construct-outline" size={13} color="#6b7280" />
        <Text className="ml-1 text-xs font-medium text-gray-600" numberOfLines={1}>
          {job.worker?.full_name ?? t('adminJobs.unassigned')}
        </Text>
      </View>

      <View className="mt-2 flex-row">
        <JobPhotoStrip photoUrls={job.photo_urls} photoUrl={job.photo_url} size={56} />
        <View className="flex-1">
          <Text className="text-sm text-gray-500" numberOfLines={2}>
            {job.description}
          </Text>
          <Text className="mt-2 text-xs text-gray-400">{job.location_address}</Text>
        </View>
      </View>

      <View className="mt-3 border-t border-gray-50 pt-3">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-1.5">
            <Text className="text-xs text-gray-400">{t(`paymentMethod.${job.payment_method}`)}</Text>
            <View className={`rounded-full px-2 py-0.5 ${paymentStyle.bg}`}>
              <Text className={`text-xs font-medium ${paymentStyle.text}`}>{t(`paymentStatus.${job.payment_status}`)}</Text>
            </View>
          </View>
          <Text className="text-sm font-semibold text-gray-900">
            {Number(job.estimated_amount).toLocaleString()} MMK
          </Text>
        </View>
        {Number(job.materials_amount) > 0 ? (
          <Text className="mt-1 text-right text-xs text-gray-400">
            {t('myJobs.priceBreakdown', {
              materials: Number(job.materials_amount).toLocaleString(),
            })}
          </Text>
        ) : null}
      </View>

      {isDisputed ? (
        <View className="mt-3 flex-row gap-2 border-t border-amber-200 pt-3">
          <Pressable
            onPress={() => handleResolve('paid')}
            disabled={resolveDispute.isPending}
            className="flex-1 rounded-xl bg-brand-500 py-2 active:opacity-80 disabled:opacity-50"
          >
            <Text className="text-center text-xs font-semibold text-white">{t('adminJobs.resolvePaid')}</Text>
          </Pressable>
          <Pressable
            onPress={() => handleResolve('unpaid')}
            disabled={resolveDispute.isPending}
            className="flex-1 rounded-xl border border-gray-300 bg-white py-2 active:opacity-80 disabled:opacity-50"
          >
            <Text className="text-center text-xs font-semibold text-gray-700">{t('adminJobs.resolveUnpaid')}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
