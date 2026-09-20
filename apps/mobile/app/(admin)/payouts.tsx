import type { JobPayoutWithDetails } from '@revo-fix/shared';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { Text } from '../../src/components/LocalizedText';
import { useAllPayouts, useMarkPayoutPaid } from '../../src/hooks/useAdmin';
import { useLocale } from '../../src/hooks/useLocale';

const FILTERS = ['Unpaid', 'All'] as const;

export default function AdminPayouts() {
  const { t } = useLocale();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('Unpaid');
  const { data: payouts, isLoading, isRefetching, refetch } = useAllPayouts();
  const markPaid = useMarkPayoutPaid();

  const visible = useMemo(() => {
    const all: JobPayoutWithDetails[] = payouts ?? [];
    return filter === 'Unpaid' ? all.filter((p) => !p.paid_out_at) : all;
  }, [payouts, filter]);

  const totalOwed = useMemo(() => {
    const all: JobPayoutWithDetails[] = payouts ?? [];
    return all.filter((p) => !p.paid_out_at).reduce((sum, p) => sum + Number(p.platform_fee_amount), 0);
  }, [payouts]);

  // Runs independently of the Unpaid/All filter above and of totalOwed — a
  // payout leaving totalOwed once marked paid shouldn't mean the money it
  // represents stops being visible anywhere, so this keeps a running total
  // of everything ever actually collected.
  const totalReceived = useMemo(() => {
    const all: JobPayoutWithDetails[] = payouts ?? [];
    return all.filter((p) => p.paid_out_at).reduce((sum, p) => sum + Number(p.platform_fee_amount), 0);
  }, [payouts]);

  const handleMarkPaid = (payout: JobPayoutWithDetails) => {
    alert(
      t('adminPayouts.markPaidOutTitle'),
      t('adminPayouts.markPaidOutMessage', {
        name: payout.worker?.full_name ?? t('adminPayouts.unknownWorker'),
        amount: Number(payout.platform_fee_amount).toLocaleString(),
      }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('adminPayouts.markPaidOutButton'),
          onPress: () =>
            markPaid.mutate(payout.id, {
              onError: (error) => alert(t('adminPayouts.couldNotUpdate'), error.message),
            }),
        },
      ]
    );
  };

  return (
    <View className="flex-1 bg-cream px-5 pt-16">
      <Text className="text-2xl font-bold text-gray-900">{t('adminPayouts.title')}</Text>
      <Text className="mb-4 text-sm text-gray-500">{t('adminPayouts.subtitle')}</Text>

      <View className="mb-4 flex-row gap-3">
        <View className="flex-1 rounded-2xl bg-brand-50 px-4 py-3">
          <Text className="text-xs font-medium text-brand-700">{t('adminPayouts.totalOwed')}</Text>
          <Text className="mt-1 text-xl font-bold text-brand-700">{totalOwed.toLocaleString()} MMK</Text>
        </View>
        <View className="flex-1 rounded-2xl bg-gray-100 px-4 py-3">
          <Text className="text-xs font-medium text-gray-600">{t('adminPayouts.totalReceived')}</Text>
          <Text className="mt-1 text-xl font-bold text-gray-900">{totalReceived.toLocaleString()} MMK</Text>
        </View>
      </View>

      <View className="mb-4 flex-row gap-2">
        {FILTERS.map((option) => {
          const isActive = filter === option;
          return (
            <Pressable
              key={option}
              onPress={() => setFilter(option)}
              className={`rounded-full px-4 py-2.5 ${isActive ? 'bg-brand-500' : 'bg-gray-100'}`}
            >
              <Text className={`text-sm font-medium ${isActive ? 'text-white' : 'text-gray-600'}`}>
                {option === 'Unpaid' ? t('adminPayouts.filterUnpaid') : t('adminPayouts.filterAll')}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <FlatList
        data={visible}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
        ItemSeparatorComponent={() => <View className="h-3" />}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          !isLoading ? (
            <View className="mt-16 items-center">
              <Text className="text-gray-400">
                {filter === 'Unpaid' ? t('adminPayouts.emptyUnpaid') : t('adminPayouts.emptyAll')}
              </Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <View className="rounded-3xl bg-white shadow-sm shadow-gray-300 p-4">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-semibold text-gray-900">
                {item.worker?.full_name ?? t('adminPayouts.unknownWorker')}
              </Text>
              <View className={`rounded-full px-3 py-1.5 ${item.paid_out_at ? 'bg-brand-100' : 'bg-amber-100'}`}>
                <Text className={`text-xs font-semibold ${item.paid_out_at ? 'text-brand-700' : 'text-amber-700'}`}>
                  {item.paid_out_at ? t('adminPayouts.paidOut') : t('adminPayouts.owed')}
                </Text>
              </View>
            </View>
            <Text className="mt-1 text-xs text-gray-400 capitalize">
              {t('adminPayouts.jobLabel', { category: item.job?.category ?? '' })}
            </Text>

            <View className="mt-3 rounded-xl bg-gray-50 px-3 py-2.5">
              {Number(item.job?.materials_amount ?? 0) > 0 ? (
                <>
                  <Text className="text-xs text-gray-500">
                    {t('adminPayouts.serviceAndMaterials', {
                      service: (Number(item.gross_amount) - Number(item.job?.materials_amount ?? 0)).toLocaleString(),
                      materials: Number(item.job?.materials_amount ?? 0).toLocaleString(),
                      total: Number(item.gross_amount).toLocaleString(),
                    })}
                  </Text>
                  <Text className="text-xs text-gray-500">
                    {t('adminPayouts.commissionNote', {
                      rate: (Number(item.commission_rate) * 100).toString(),
                      fee: Number(item.platform_fee_amount).toLocaleString(),
                    })}
                  </Text>
                </>
              ) : (
                <Text className="text-xs text-gray-500">
                  {t('adminPayouts.grossFee', {
                    gross: Number(item.gross_amount).toLocaleString(),
                    worker: Number(item.worker_payout_amount).toLocaleString(),
                  })}
                </Text>
              )}
              <Text className="mt-1 text-xl font-bold text-gray-900">
                {Number(item.platform_fee_amount).toLocaleString()} MMK
              </Text>
            </View>

            {!item.paid_out_at ? (
              <Pressable
                onPress={() => handleMarkPaid(item)}
                disabled={markPaid.isPending}
                className="mt-3 rounded-xl bg-brand-500 py-2.5 active:opacity-80 disabled:opacity-50"
              >
                <Text className="text-center text-sm font-semibold text-white">
                  {t('adminPayouts.markPaidOutButton')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}
      />
    </View>
  );
}
