import { SERVICE_CATEGORIES, type ServiceCategoryId } from '@revo-fix/shared';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { Text } from '../../src/components/LocalizedText';
import {
  type AdminWorker,
  useAllWorkers,
  usePendingWorkers,
  useReinstateWorker,
  useSetWorkerVerified,
} from '../../src/hooks/useAdmin';
import { useLocale } from '../../src/hooks/useLocale';
import { useNrcPhotoSignedUrl } from '../../src/hooks/useWorkerVerification';

const FILTERS = ['Pending', 'All'] as const;

export default function AdminWorkers() {
  const { t } = useLocale();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('Pending');
  const pending = usePendingWorkers();
  const all = useAllWorkers();
  const setVerified = useSetWorkerVerified();
  const reinstateWorker = useReinstateWorker();

  const active = filter === 'Pending' ? pending : all;
  const { data: workers, isLoading, isRefetching, refetch } = active;

  const skillLabel = (id: string) => t(`serviceCategory.${(SERVICE_CATEGORIES.find((c) => c.id === id)?.id ?? id) as ServiceCategoryId}`);

  const handleApprove = (worker: AdminWorker) => {
    if (!worker.verification?.nrc_number || !worker.verification?.nrc_photo_path) {
      alert(t('adminWorkers.nrcRequiredTitle'), t('adminWorkers.nrcRequiredMessage'));
      return;
    }
    setVerified.mutate(
      { workerId: worker.id, isVerified: true },
      { onError: (error) => alert(t('adminWorkers.couldNotApprove'), error.message) }
    );
  };

  const handleReject = (worker: AdminWorker) => {
    alert(t('adminWorkers.rejectTitle'), t('adminWorkers.rejectMessage', { name: worker.profile.full_name }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('adminWorkers.revoke'),
        style: 'destructive',
        onPress: () =>
          setVerified.mutate(
            { workerId: worker.id, isVerified: false },
            { onError: (error) => alert(t('adminWorkers.couldNotUpdate'), error.message) }
          ),
      },
    ]);
  };

  const handleReinstate = (worker: AdminWorker) => {
    alert(t('adminWorkers.reinstateTitle'), t('adminWorkers.reinstateMessage', { name: worker.profile.full_name }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('adminWorkers.reinstate'),
        onPress: () =>
          reinstateWorker.mutate(worker.id, {
            onError: (error) => alert(t('adminWorkers.couldNotUpdate'), error.message),
          }),
      },
    ]);
  };

  return (
    <View className="flex-1 bg-cream px-5 pt-16">
      <Text className="text-2xl font-bold text-gray-900">{t('adminWorkers.title')}</Text>
      <Text className="mb-4 text-sm text-gray-500">{t('adminWorkers.subtitle')}</Text>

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
                {option === 'Pending' ? t('adminWorkers.filterPending') : t('adminWorkers.filterAll')}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <FlatList
        data={workers}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
        ItemSeparatorComponent={() => <View className="h-3" />}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          !isLoading ? (
            <View className="mt-16 items-center">
              <Text className="text-gray-400">
                {filter === 'Pending' ? t('adminWorkers.emptyPending') : t('adminWorkers.emptyAll')}
              </Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <WorkerCard
            worker={item}
            skillLabel={skillLabel}
            onApprove={() => handleApprove(item)}
            onReject={() => handleReject(item)}
            onReinstate={() => handleReinstate(item)}
            isPending={setVerified.isPending}
            isReinstating={reinstateWorker.isPending}
          />
        )}
      />
    </View>
  );
}

function WorkerCard({
  worker,
  skillLabel,
  onApprove,
  onReject,
  onReinstate,
  isPending,
  isReinstating,
}: {
  worker: AdminWorker;
  skillLabel: (id: string) => string;
  onApprove: () => void;
  onReject: () => void;
  onReinstate: () => void;
  isPending: boolean;
  isReinstating: boolean;
}) {
  const { t } = useLocale();
  const { data: signedPhotoUrl, isLoading: isLoadingPhoto } = useNrcPhotoSignedUrl(worker.verification?.nrc_photo_path);

  return (
    <View className="rounded-3xl bg-white shadow-sm shadow-gray-300 p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-semibold text-gray-900">{worker.profile.full_name}</Text>
        <View className="flex-row items-center gap-1.5">
          {worker.suspended_at ? (
            <View className="rounded-full bg-red-100 px-3 py-1.5">
              <Text className="text-xs font-semibold text-red-700">{t('adminWorkers.suspended')}</Text>
            </View>
          ) : null}
          <View className={`rounded-full px-3 py-1.5 ${worker.is_verified ? 'bg-brand-100' : 'bg-amber-100'}`}>
            <Text className={`text-xs font-semibold ${worker.is_verified ? 'text-brand-700' : 'text-amber-700'}`}>
              {worker.is_verified ? t('adminWorkers.verified') : t('adminWorkers.pending')}
            </Text>
          </View>
        </View>
      </View>
      <Text className="mt-1 text-sm text-gray-500">{worker.profile.private?.phone_number}</Text>
      <Text className="mt-1 text-xs text-gray-400">
        {t('adminWorkers.skillsLabel', {
          skills: worker.skills.length ? worker.skills.map(skillLabel).join(', ') : t('adminWorkers.noneSelected'),
        })}
      </Text>

      <View className="mt-3 flex-row items-center gap-3 rounded-xl bg-gray-50 p-3">
        <View className="h-14 w-14 overflow-hidden rounded-lg bg-gray-100">
          {signedPhotoUrl ? (
            <Image source={{ uri: signedPhotoUrl }} className="h-full w-full" resizeMode="cover" />
          ) : (
            <View className="h-full w-full items-center justify-center">
              {isLoadingPhoto && worker.verification?.nrc_photo_path ? (
                <ActivityIndicator size="small" color="#9ca3af" />
              ) : null}
            </View>
          )}
        </View>
        <View className="flex-1">
          <Text className="text-xs font-medium text-gray-400">{t('adminWorkers.nrcNumber')}</Text>
          <Text className="text-sm text-gray-700">{worker.verification?.nrc_number ?? t('adminWorkers.nrcNotSubmitted')}</Text>
        </View>
      </View>

      <View className="mt-3 flex-row gap-2">
        {!worker.is_verified ? (
          <Pressable
            onPress={onApprove}
            disabled={isPending}
            className="flex-1 rounded-xl bg-brand-500 py-2.5 active:opacity-80 disabled:opacity-50"
          >
            <Text className="text-center text-sm font-semibold text-white">{t('adminWorkers.approve')}</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={onReject}
            disabled={isPending}
            className="flex-1 rounded-xl border border-red-200 bg-red-50 py-2.5 active:opacity-80 disabled:opacity-50"
          >
            <Text className="text-center text-sm font-semibold text-red-600">{t('adminWorkers.revoke')}</Text>
          </Pressable>
        )}
      </View>

      {worker.suspended_at ? (
        <Pressable
          onPress={onReinstate}
          disabled={isReinstating}
          className="mt-2 rounded-xl border border-red-200 bg-white py-2.5 active:opacity-80 disabled:opacity-50"
        >
          <Text className="text-center text-sm font-semibold text-red-600">{t('adminWorkers.reinstate')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
