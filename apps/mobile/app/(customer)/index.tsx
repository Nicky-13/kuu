import { Ionicons } from '@expo/vector-icons';
import { SERVICE_CATEGORIES, type ServiceCategoryId } from '@revo-fix/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { useAuth } from '../../src/hooks/useAuth';
import { useLocale } from '../../src/hooks/useLocale';

export default function Home() {
  const { profile } = useAuth();
  const { t } = useLocale();
  const [search, setSearch] = useState('');

  const query = search.trim().toLowerCase();
  const filteredCategories = query
    ? SERVICE_CATEGORIES.filter((category) =>
        t(`serviceCategory.${category.id as ServiceCategoryId}`).toLowerCase().includes(query)
      )
    : SERVICE_CATEGORIES;

  return (
    <ScrollView className="flex-1 bg-white" contentContainerStyle={{ padding: 20, paddingTop: 60 }}>
      <Text className="text-sm text-gray-500">{t('home.welcome')}{profile?.full_name ? ',' : ''}</Text>
      <Text className="mb-6 text-2xl font-bold text-gray-900">{profile?.full_name ?? t('home.guest')}</Text>

      <View className="mb-6 flex-row items-center rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
        <Ionicons name="search-outline" size={18} color="#9ca3af" />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={t('home.searchPlaceholder')}
          className="ml-2 flex-1 text-base"
        />
      </View>

      <Text className="mb-3 text-lg font-semibold text-gray-900">{t('home.bookService')}</Text>
      {query && filteredCategories.length === 0 ? (
        <Text className="mb-3 text-sm text-gray-400">{t('home.noSearchResults')}</Text>
      ) : null}
      <View className="flex-row flex-wrap gap-3">
        {filteredCategories.map((category) => (
          <Pressable
            key={category.id}
            onPress={() => router.push({ pathname: '/job/new', params: { category: category.id } })}
            className="w-[47%] items-center rounded-2xl border border-gray-100 bg-brand-50 py-6 active:opacity-80"
          >
            <Ionicons name={category.icon as any} size={32} color="#1d5aa8" />
            <Text className="mt-2 text-base font-semibold text-gray-800">
              {t(`serviceCategory.${category.id as ServiceCategoryId}`)}
            </Text>
          </Pressable>
        ))}
        <Pressable
          onPress={() => router.push('/job/new')}
          className="w-[47%] items-center justify-center rounded-2xl border border-dashed border-gray-300 py-6 active:opacity-80"
        >
          <Ionicons name="add-circle-outline" size={32} color="#9ca3af" />
          <Text className="mt-2 text-base font-semibold text-gray-500">{t('home.other')}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
