import type { Job } from '@revo-fix/shared';
import { useMemo } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { Text } from '../../src/components/LocalizedText';
import { useLocale } from '../../src/hooks/useLocale';
import { useJobHistory, useMyPayouts, type MyPayout } from '../../src/hooks/useWorkerJobs';

export default function Earnings() {
  const { t } = useLocale();
  const { data: jobs, isLoading, isRefetching, refetch } = useJobHistory();
  const { data: myPayouts } = useMyPayouts();

  const summary = useMemo(() => {
    const totalJobs = jobs?.length ?? 0;
    const totalCollected =
      jobs
        ?.filter((job: Job) => job.payment_status === 'paid')
        .reduce((sum: number, job: Job) => sum + Number(job.estimated_amount), 0) ?? 0;
    const payouts: Record<string, MyPayout> = myPayouts ?? {};
    const commissionOwed = Object.values(payouts)
      .filter((p) => !p.paid_out_at)
      .reduce((sum, p) => sum + Number(p.platform_fee_amount), 0);
    return { totalJobs, totalCollected, commissionOwed };
  }, [jobs, myPayouts]);

  return (
    <View className="flex-1 bg-white px-5 pt-4">
      <Text className="text-2xl font-bold text-gray-900">{t('earnings.title')}</Text>
      <Text className="mb-4 text-sm text-gray-500">{t('earnings.subtitle')}</Text>

      <View className="mb-3 flex-row gap-3">
        <View className="flex-1 rounded-2xl bg-brand-50 p-4">
          <Text className="text-xs font-medium text-brand-700">{t('earnings.completedJobs')}</Text>
          <Text className="mt-1 text-2xl font-bold text-brand-800">{summary.totalJobs}</Text>
        </View>
        <View className="flex-1 rounded-2xl bg-brand-50 p-4">
          <Text className="text-xs font-medium text-brand-700">{t('earnings.totalCollected')}</Text>
          <Text className="mt-1 text-2xl font-bold text-brand-800">
            {summary.totalCollected.toLocaleString()} MMK
          </Text>
        </View>
      </View>

      <View className={`mb-4 rounded-2xl p-4 ${summary.commissionOwed > 0 ? 'bg-amber-50' : 'bg-gray-50'}`}>
        <Text className={`text-xs font-medium ${summary.commissionOwed > 0 ? 'text-amber-700' : 'text-gray-500'}`}>
          {t('earnings.commissionOwed')}
        </Text>
        <Text className={`mt-1 text-2xl font-bold ${summary.commissionOwed > 0 ? 'text-amber-800' : 'text-gray-700'}`}>
          {summary.commissionOwed.toLocaleString()} MMK
        </Text>
        {summary.commissionOwed > 0 ? (
          <Text className="mt-1 text-xs text-amber-600">{t('earnings.commissionOwedNote')}</Text>
        ) : null}
      </View>

      <Text className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-400">
        {t('earnings.jobHistory')}
      </Text>

      <FlatList
        data={jobs}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
        ItemSeparatorComponent={() => <View className="h-3" />}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          !isLoading ? (
            <View className="mt-16 items-center">
              <Text className="text-gray-400">{t('earnings.emptyState')}</Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => <JobHistoryRow job={item} payout={myPayouts?.[item.id]} />}
      />
    </View>
  );
}

function JobHistoryRow({ job, payout }: { job: Job; payout?: MyPayout }) {
  const { t } = useLocale();
  const owesCommission = payout && !payout.paid_out_at && Number(payout.platform_fee_amount) > 0;
  return (
    <View className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
      <View className="flex-row items-center justify-between">
        <View className="flex-1">
          <Text className="text-base font-semibold capitalize text-gray-900">{job.category}</Text>
          <Text className="mt-1 text-xs text-gray-400">
            {t(`jobStatus.${job.status}`)} · {t(`paymentMethod.${job.payment_method}`)}
          </Text>
        </View>
        <Text className="text-base font-semibold text-gray-900">
          {Number(job.estimated_amount).toLocaleString()} MMK
        </Text>
      </View>
      {owesCommission ? (
        <Text className="mt-1 text-right text-xs font-medium text-amber-600">
          {t('earnings.youOweCommission', { amount: Number(payout.platform_fee_amount).toLocaleString() })}
        </Text>
      ) : null}
    </View>
  );
}
