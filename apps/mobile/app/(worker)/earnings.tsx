import { Ionicons } from '@expo/vector-icons';
import { SERVICE_CATEGORIES, type Job, type ServiceCategoryId } from '@revo-fix/shared';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Text } from '../../src/components/LocalizedText';
import { Reveal } from '../../src/components/Reveal';
import { useLocale } from '../../src/hooks/useLocale';
import { useJobHistory, useMyPayouts, type MyPayout } from '../../src/hooks/useWorkerJobs';
import { SERVICE_CATEGORY_COLORS } from '../../src/lib/categoryColors';

type Period = 'all' | '7days' | 'thisMonth' | 'lastMonth';

const PERIODS: { key: Period; labelKey: 'filterAll' | 'filter7Days' | 'filterThisMonth' | 'filterLastMonth' }[] = [
  { key: 'all', labelKey: 'filterAll' },
  { key: '7days', labelKey: 'filter7Days' },
  { key: 'thisMonth', labelKey: 'filterThisMonth' },
  { key: 'lastMonth', labelKey: 'filterLastMonth' },
];

/** A completed job's date is its last-updated time — the same timestamp the history is sorted by. */
function jobDate(job: Job): Date {
  return new Date(job.updated_at);
}

function isInPeriod(date: Date, period: Period, now: Date): boolean {
  if (period === 'all') return true;
  if (period === '7days') return date.getTime() >= now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  if (period === 'thisMonth') return date >= thisMonthStart;
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return date >= lastMonthStart && date < thisMonthStart;
}

export default function Earnings() {
  const { t, locale } = useLocale();
  const { data: jobs, isLoading, isRefetching, refetch } = useJobHistory();
  const { data: myPayouts } = useMyPayouts();
  const [period, setPeriod] = useState<Period>('all');
  const [category, setCategory] = useState<ServiceCategoryId | 'all'>('all');

  // Only offer categories the worker actually has history in.
  const categoriesInHistory = useMemo(() => {
    const ids = new Set((jobs ?? []).map((job: Job) => job.category));
    return SERVICE_CATEGORIES.filter((c) => ids.has(c.id));
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const now = new Date();
    return (jobs ?? []).filter(
      (job: Job) => isInPeriod(jobDate(job), period, now) && (category === 'all' || job.category === category)
    );
  }, [jobs, period, category]);

  const summary = useMemo(() => {
    const totalCollected = filteredJobs
      .filter((job: Job) => job.payment_status === 'paid')
      .reduce((sum: number, job: Job) => sum + Number(job.estimated_amount), 0);
    // Commission is an outstanding balance, not a period figure — it deliberately ignores the filters.
    const payouts: Record<string, MyPayout> = myPayouts ?? {};
    const commissionOwed = Object.values(payouts)
      .filter((p) => !p.paid_out_at)
      .reduce((sum, p) => sum + Number(p.platform_fee_amount), 0);
    return { totalJobs: filteredJobs.length, totalCollected, commissionOwed };
  }, [filteredJobs, myPayouts]);

  const isFiltered = period !== 'all' || category !== 'all';

  const header = (
    <View>
      <Text className="text-2xl font-bold text-gray-900">{t('earnings.title')}</Text>
      <Text className="mb-4 text-sm text-gray-500">{t('earnings.subtitle')}</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerStyle={{ paddingHorizontal: 20 }}>
        {PERIODS.map((p) => (
          <FilterChip key={p.key} label={t(`earnings.${p.labelKey}`)} isActive={period === p.key} onPress={() => setPeriod(p.key)} />
        ))}
      </ScrollView>

      {categoriesInHistory.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="-mx-5 mt-2"
          contentContainerStyle={{ paddingHorizontal: 20 }}
        >
          <FilterChip small label={t('earnings.allCategories')} isActive={category === 'all'} onPress={() => setCategory('all')} />
          {categoriesInHistory.map((c) => (
            <FilterChip
              small
              key={c.id}
              label={t(`serviceCategory.${c.id as ServiceCategoryId}`)}
              isActive={category === c.id}
              onPress={() => setCategory(category === c.id ? 'all' : (c.id as ServiceCategoryId))}
            />
          ))}
        </ScrollView>
      ) : null}

      <View className="mb-3 mt-4 flex-row gap-3">
        <View className="flex-[1.5] rounded-3xl bg-brand-600 p-4 shadow-md shadow-brand-800">
          <Text className="text-xs font-medium text-brand-100">{t('earnings.totalCollected')}</Text>
          <Text className="mt-1 text-2xl font-bold text-white" numberOfLines={1} adjustsFontSizeToFit>
            {summary.totalCollected.toLocaleString()} MMK
          </Text>
        </View>
        <View className="flex-1 rounded-3xl bg-white p-4 shadow-sm shadow-gray-300">
          <Text className="text-xs font-medium text-gray-500">{t('earnings.completedJobs')}</Text>
          <Text className="mt-1 text-2xl font-bold text-gray-900">{summary.totalJobs}</Text>
        </View>
      </View>

      <View className={`mb-2 rounded-3xl p-4 ${summary.commissionOwed > 0 ? 'bg-amber-50' : 'bg-white shadow-sm shadow-gray-300'}`}>
        <Text className={`text-xs font-medium ${summary.commissionOwed > 0 ? 'text-amber-700' : 'text-gray-500'}`}>
          {t('earnings.commissionOwed')}
        </Text>
        <Text className={`mt-1 text-2xl font-bold ${summary.commissionOwed > 0 ? 'text-amber-800' : 'text-gray-700'}`}>
          {summary.commissionOwed.toLocaleString()} MMK
        </Text>
        {summary.commissionOwed > 0 ? (
          <Text className="mt-1 text-xs text-amber-600">{t('earnings.commissionOwedNote')}</Text>
        ) : null}
        {isFiltered ? <Text className="mt-1 text-[11px] text-gray-400">{t('earnings.commissionAllTime')}</Text> : null}
      </View>

      <Text className="mb-2 mt-4 text-sm font-semibold uppercase tracking-wide text-gray-400">{t('earnings.jobHistory')}</Text>
    </View>
  );

  const dateFormat = new Intl.DateTimeFormat(locale === 'my' ? 'my-MM-u-nu-latn' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <View className="flex-1 bg-cream">
      <FlatList
        ListHeaderComponent={header}
        data={filteredJobs}
        keyExtractor={(item: Job) => item.id}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
        ItemSeparatorComponent={() => <View className="h-3" />}
        contentContainerStyle={{ padding: 20, paddingBottom: 24 }}
        ListEmptyComponent={
          !isLoading ? (
            <View className="mt-10 items-center">
              <Text className="text-gray-400">{isFiltered ? t('earnings.emptyFiltered') : t('earnings.emptyState')}</Text>
            </View>
          ) : null
        }
        renderItem={({ item, index }: { item: Job; index: number }) => (
          <Reveal index={index}>
            <JobHistoryRow job={item} payout={myPayouts?.[item.id]} dateLabel={dateFormat.format(jobDate(item))} />
          </Reveal>
        )}
      />
    </View>
  );
}

function FilterChip({ label, isActive, onPress, small }: { label: string; isActive: boolean; onPress: () => void; small?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      className={`mr-2 rounded-full active:opacity-80 ${small ? 'px-3 py-1.5' : 'px-4 py-2.5 shadow-sm shadow-gray-300'} ${
        isActive ? 'bg-brand-500' : small ? 'bg-white/70' : 'bg-white'
      }`}
    >
      <Text className={`${small ? 'text-xs' : 'text-sm'} font-medium ${isActive ? 'text-white' : 'text-gray-600'}`}>{label}</Text>
    </Pressable>
  );
}

function JobHistoryRow({ job, payout, dateLabel }: { job: Job; payout?: MyPayout; dateLabel: string }) {
  const { t } = useLocale();
  const owesCommission = payout && !payout.paid_out_at && Number(payout.platform_fee_amount) > 0;
  const category = SERVICE_CATEGORIES.find((c) => c.id === job.category);
  const colors = SERVICE_CATEGORY_COLORS[job.category as ServiceCategoryId];

  return (
    <View className="rounded-3xl bg-white p-4 shadow-sm shadow-gray-300">
      <View className="flex-row items-center">
        <View className={`h-11 w-11 items-center justify-center rounded-2xl ${colors?.bg ?? 'bg-brand-50'}`}>
          <Ionicons
            name={(category?.icon ?? 'construct-outline') as keyof typeof Ionicons.glyphMap}
            size={22}
            color={colors?.fg ?? '#1d5aa8'}
          />
        </View>
        <View className="ml-3 flex-1 pr-2">
          <Text className="text-base font-bold text-gray-900" numberOfLines={1}>
            {t(`serviceCategory.${job.category as ServiceCategoryId}`)}
          </Text>
          <View className="mt-0.5 flex-row items-center">
            <Ionicons name="calendar-outline" size={12} color="#9ca3af" />
            <Text className="ml-1 text-xs text-gray-500">{dateLabel}</Text>
          </View>
          <Text className="mt-0.5 text-xs text-gray-400">
            {t(`jobStatus.${job.status}`)} · {t(`paymentMethod.${job.payment_method}`)}
          </Text>
        </View>
        <Text className="text-base font-bold text-gray-900">{Number(job.estimated_amount).toLocaleString()} MMK</Text>
      </View>
      {owesCommission ? (
        <Text className="mt-2 text-right text-xs font-medium text-amber-600">
          {t('earnings.youOweCommission', { amount: Number(payout.platform_fee_amount).toLocaleString() })}
        </Text>
      ) : null}
    </View>
  );
}
