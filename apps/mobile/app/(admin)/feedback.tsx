import { Ionicons } from '@expo/vector-icons';
import type { FeedbackCategory } from '@revo-fix/shared';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { Text } from '../../src/components/LocalizedText';
import { type AdminFeedback, useAllFeedback, useMarkFeedbackReviewed } from '../../src/hooks/useAdmin';
import { useLocale } from '../../src/hooks/useLocale';

const FILTERS = ['New', 'All'] as const;

const CATEGORY_STYLES: Record<FeedbackCategory, { icon: keyof typeof Ionicons.glyphMap; bg: string; fg: string }> = {
  bug: { icon: 'bug-outline', bg: 'bg-red-100', fg: '#dc2626' },
  suggestion: { icon: 'bulb-outline', bg: 'bg-amber-100', fg: '#d97706' },
  compliment: { icon: 'heart-outline', bg: 'bg-pink-100', fg: '#db2777' },
  other: { icon: 'chatbox-ellipses-outline', bg: 'bg-gray-100', fg: '#6b7280' },
};

export default function AdminFeedback() {
  const { t } = useLocale();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('New');
  const { data: feedback, isLoading, isRefetching, refetch } = useAllFeedback();
  const markReviewed = useMarkFeedbackReviewed();

  const visible = useMemo(() => {
    const all: AdminFeedback[] = feedback ?? [];
    return filter === 'New' ? all.filter((f) => !f.reviewed_at) : all;
  }, [feedback, filter]);

  const categoryLabel = (c: FeedbackCategory) =>
    c === 'bug'
      ? t('adminFeedback.categoryBug')
      : c === 'suggestion'
        ? t('adminFeedback.categorySuggestion')
        : c === 'compliment'
          ? t('adminFeedback.categoryCompliment')
          : t('adminFeedback.categoryOther');

  const roleLabel = (role?: string) => (role === 'customer' ? t('adminUsers.roleCustomer') : t('adminUsers.roleWorker'));

  return (
    <View className="flex-1 bg-cream px-5 pt-16">
      <Text className="text-2xl font-bold text-gray-900">{t('adminFeedback.title')}</Text>
      <Text className="mb-4 text-sm text-gray-500">{t('adminFeedback.subtitle', { count: feedback?.length ?? 0 })}</Text>

      <View className="mb-4 flex-row gap-2">
        {FILTERS.map((f) => {
          const isActive = filter === f;
          return (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              className={`rounded-full px-4 py-2.5 ${isActive ? 'bg-brand-500' : 'bg-gray-100'}`}
            >
              <Text className={`text-sm font-medium ${isActive ? 'text-white' : 'text-gray-600'}`}>
                {f === 'New' ? t('adminFeedback.filterNew') : t('adminFeedback.filterAll')}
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
              <Text className="text-gray-400">{t('adminFeedback.emptyState')}</Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <FeedbackCard
            item={item}
            categoryLabel={categoryLabel}
            roleLabel={roleLabel}
            isMarking={markReviewed.isPending}
            onMarkReviewed={() =>
              markReviewed.mutate(item.id, {
                onError: (error) => alert(t('adminFeedback.couldNotMarkReviewed'), error.message),
              })
            }
          />
        )}
      />
    </View>
  );
}

function FeedbackCard({
  item,
  categoryLabel,
  roleLabel,
  isMarking,
  onMarkReviewed,
}: {
  item: AdminFeedback;
  categoryLabel: (c: FeedbackCategory) => string;
  roleLabel: (role?: string) => string;
  isMarking: boolean;
  onMarkReviewed: () => void;
}) {
  const { t } = useLocale();
  const style = CATEGORY_STYLES[item.category];
  const isNew = !item.reviewed_at;

  return (
    <View className={`rounded-2xl border border-gray-100 p-4 ${isNew ? 'bg-white shadow-sm shadow-gray-200' : 'bg-gray-50 opacity-70'}`}>
      <View className="flex-row items-center justify-between">
        <View className={`flex-row items-center gap-1.5 rounded-full px-3 py-1.5 ${style.bg}`}>
          <Ionicons name={style.icon} size={14} color={style.fg} />
          <Text className="text-xs font-semibold" style={{ color: style.fg }}>
            {categoryLabel(item.category)}
          </Text>
        </View>
        {isNew ? (
          <View className="rounded-full bg-brand-500 px-2.5 py-1">
            <Text className="text-[10px] font-bold text-white">{t('adminFeedback.newBadge')}</Text>
          </View>
        ) : null}
      </View>

      <Text className="mt-3 text-sm text-gray-800">{item.message}</Text>

      <View className="mt-3 flex-row items-center justify-between">
        <Text className="text-xs text-gray-400">
          {item.profile?.full_name ?? t('adminFeedback.fromRole', { role: roleLabel(item.profile?.role) })} ·{' '}
          {new Date(item.created_at).toLocaleDateString()}
        </Text>
        {isNew ? (
          <Pressable onPress={onMarkReviewed} disabled={isMarking} className="active:opacity-70">
            <Text className="text-xs font-semibold text-brand-600">
              {isMarking ? t('adminFeedback.markingReviewed') : t('adminFeedback.markReviewed')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
