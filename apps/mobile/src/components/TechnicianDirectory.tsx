import { Ionicons } from '@expo/vector-icons';
import {
  MANDALAY_TOWNSHIPS,
  SERVICE_CATEGORIES,
  type MandalayTownship,
  type ServiceCategoryId,
  type TechnicianDirectoryEntry,
} from '@revo-fix/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Text } from './LocalizedText';
import { Reveal } from './Reveal';
import { SERVICE_CATEGORY_COLORS } from '../lib/categoryColors';
import { useTechnicians } from '../hooks/useDirectory';
import { useLocale } from '../hooks/useLocale';

/**
 * The verified-technician browse list — filters + cards. Shared by the
 * signed-in customer's directory tab and the signed-out guest browse screen;
 * both show exactly the same public data (see supabase/schema.sql section
 * 15b for what's actually granted to an unauthenticated `anon` session).
 */
export function TechnicianDirectory({ headerAction }: { headerAction?: React.ReactNode }) {
  const { t } = useLocale();
  const [category, setCategory] = useState<ServiceCategoryId | null>(null);
  const [township, setTownship] = useState<MandalayTownship | null>(null);
  const { data: technicians, isLoading, isRefetching, refetch } = useTechnicians(category ?? undefined, township ?? undefined);

  return (
    <View className="flex-1 bg-cream">
      <View className="px-5 pb-3 pt-16">
        <View className="flex-row items-start justify-between">
          <View className="flex-1 pr-3">
            <Text className="text-2xl font-bold text-gray-900">{t('directory.title')}</Text>
            <Text className="mt-0.5 text-sm text-gray-500">{t('directory.subtitle')}</Text>
          </View>
          {headerAction}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5 mt-4" contentContainerStyle={{ paddingHorizontal: 20 }}>
          <CategoryChip
            label={t('directory.filterAll')}
            isActive={category === null}
            onPress={() => setCategory(null)}
          />
          {SERVICE_CATEGORIES.map((cat) => (
            <CategoryChip
              key={cat.id}
              label={t(`serviceCategory.${cat.id}`)}
              icon={cat.icon as keyof typeof Ionicons.glyphMap}
              isActive={category === cat.id}
              onPress={() => setCategory(category === cat.id ? null : cat.id)}
            />
          ))}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="-mx-5 mt-2.5"
          contentContainerStyle={{ paddingHorizontal: 20 }}
        >
          <TownshipChip label={t('directory.anyTownship')} isActive={township === null} onPress={() => setTownship(null)} />
          {MANDALAY_TOWNSHIPS.map((tw) => (
            <TownshipChip
              key={tw.id}
              label={t(`township.${tw.id}`)}
              isActive={township === tw.id}
              onPress={() => setTownship(township === tw.id ? null : (tw.id as MandalayTownship))}
            />
          ))}
        </ScrollView>
      </View>

      <FlatList
        className="flex-1"
        contentContainerStyle={{ padding: 20, paddingBottom: 32, flexGrow: 1 }}
        data={technicians}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
        ItemSeparatorComponent={() => <View className="h-3" />}
        ListEmptyComponent={
          !isLoading ? (
            <View className="flex-1 items-center justify-center py-16">
              <View className="mb-3 h-14 w-14 items-center justify-center rounded-full bg-gray-100">
                <Ionicons name="search-outline" size={24} color="#9ca3af" />
              </View>
              <Text className="text-base font-semibold text-gray-700">{t('directory.emptyState')}</Text>
              {category || township ? (
                <Text className="mt-1 text-sm text-gray-400">{t('directory.adjustFilters')}</Text>
              ) : null}
            </View>
          ) : null
        }
        renderItem={({ item, index }) => (
          <Reveal index={index}>
            <TechnicianCard technician={item} />
          </Reveal>
        )}
      />
    </View>
  );
}

function CategoryChip({
  label,
  icon,
  isActive,
  onPress,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  isActive: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={`mr-2 flex-row items-center rounded-full px-4 py-2.5 shadow-sm shadow-gray-300 active:opacity-80 ${
        isActive ? 'bg-brand-500' : 'bg-white'
      }`}
    >
      {icon ? (
        <Ionicons name={icon} size={15} color={isActive ? '#ffffff' : '#4b5563'} style={{ marginRight: 5 }} />
      ) : null}
      <Text className={`text-sm font-medium ${isActive ? 'text-white' : 'text-gray-600'}`}>{label}</Text>
    </Pressable>
  );
}

function TownshipChip({ label, isActive, onPress }: { label: string; isActive: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className={`mr-2 rounded-full border px-3 py-1.5 active:opacity-80 ${
        isActive ? 'border-brand-500 bg-brand-50' : 'border-transparent bg-white/70'
      }`}
    >
      <Text className={`text-xs ${isActive ? 'font-semibold text-brand-700' : 'text-gray-600'}`}>{label}</Text>
    </Pressable>
  );
}

function TechnicianCard({ technician }: { technician: TechnicianDirectoryEntry }) {
  const { t } = useLocale();
  const visibleSkills = technician.skills.slice(0, 3);
  const overflowCount = technician.skills.length - visibleSkills.length;
  const primary = SERVICE_CATEGORY_COLORS[technician.skills[0] as ServiceCategoryId];

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/technician/[id]', params: { id: technician.id } })}
      className="flex-row items-center rounded-3xl bg-white p-3.5 shadow-sm shadow-gray-300 active:opacity-90"
    >
      <View className={`h-16 w-16 items-center justify-center overflow-hidden rounded-2xl ${primary?.bg ?? 'bg-brand-50'}`}>
        {technician.profile.avatar_url ? (
          <Image source={{ uri: technician.profile.avatar_url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        ) : (
          <Text className="text-2xl font-bold" style={{ color: primary?.fg ?? '#12386c' }}>
            {technician.profile.full_name.charAt(0).toUpperCase()}
          </Text>
        )}
      </View>

      <View className="ml-3.5 flex-1">
        <View className="flex-row items-center justify-between">
          <View className="flex-shrink flex-row items-center pr-2">
            <Text className="flex-shrink text-base font-bold text-gray-900" numberOfLines={1}>
              {technician.profile.full_name}
            </Text>
            <Ionicons name="checkmark-circle" size={15} color="#1d5aa8" style={{ marginLeft: 4 }} />
          </View>
          {technician.rating_avg != null ? (
            <View className="flex-row items-center rounded-full bg-amber-50 px-2 py-0.5">
              <Ionicons name="star" size={12} color="#f59e0b" />
              <Text className="ml-1 text-xs font-bold text-amber-700">{Number(technician.rating_avg).toFixed(1)}</Text>
            </View>
          ) : null}
        </View>

        <View className="mt-1.5 flex-row flex-wrap gap-1">
          {visibleSkills.map((skillId) => {
            const colors = SERVICE_CATEGORY_COLORS[skillId as ServiceCategoryId];
            return (
              <View key={skillId} className={`rounded-full px-2 py-0.5 ${colors?.bg ?? 'bg-gray-100'}`}>
                <Text className="text-xs font-semibold" style={{ color: colors?.fg ?? '#4b5563' }}>
                  {t(`serviceCategory.${skillId as ServiceCategoryId}`)}
                </Text>
              </View>
            );
          })}
          {overflowCount > 0 ? (
            <View className="rounded-full bg-gray-100 px-2 py-0.5">
              <Text className="text-xs font-medium text-gray-500">+{overflowCount}</Text>
            </View>
          ) : null}
        </View>

        <Text className="mt-1.5 text-xs text-gray-400">{t('directory.jobsCompleted', { count: technician.total_jobs ?? 0 })}</Text>
      </View>

      <View className="ml-2 h-9 w-9 items-center justify-center rounded-full bg-brand-500">
        <Ionicons name="arrow-forward" size={16} color="#ffffff" />
      </View>
    </Pressable>
  );
}
