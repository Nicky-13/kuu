import { Ionicons } from '@expo/vector-icons';
import {
  createJobSchema,
  MANDALAY_TOWNSHIPS,
  SERVICE_CATEGORIES,
  type BookingWindow,
  type MandalayTownship,
  type PaymentMethod,
  type SavedAddress,
  type ServiceCategoryId,
} from '@revo-fix/shared';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { ScheduleBookingPicker } from '../../src/components/ScheduleBookingPicker';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { useCreateJob } from '../../src/hooks/useJobs';
import { useLocale } from '../../src/hooks/useLocale';
import { useSavedAddresses } from '../../src/hooks/useSavedAddresses';
import { SERVICE_CATEGORY_COLORS } from '../../src/lib/categoryColors';
import { RoleGate } from '../../src/components/RoleGate';

const PAYMENT_METHODS: { id: PaymentMethod; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'cash', icon: 'cash-outline' },
  { id: 'kbzpay', icon: 'phone-portrait-outline' },
  { id: 'wavepay', icon: 'wallet-outline' },
  { id: 'card', icon: 'card-outline' },
];

export default function NewJob() {
  return (
    <RoleGate allow="signedIn">
      <NewJobScreen />
    </RoleGate>
  );
}

function NewJobScreen() {
  const { t } = useLocale();
  const params = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(params.category ?? '');
  const [description, setDescription] = useState('');
  const [township, setTownship] = useState<MandalayTownship | ''>('');
  const [address, setAddress] = useState('');
  const [photoUris, setPhotoUris] = useState<string[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [scheduledDate, setScheduledDate] = useState<string | null>(null);
  const [scheduledWindow, setScheduledWindow] = useState<BookingWindow | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const createJob = useCreateJob();
  const { data: savedAddresses } = useSavedAddresses();

  const MAX_PHOTOS = 5;

  const pickPhotos = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      alert(t('newJob.permissionNeededTitle'), t('newJob.permissionNeededMessage'));
      return;
    }
    const remaining = MAX_PHOTOS - photoUris.length;
    if (remaining <= 0) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      quality: 0.6,
      allowsMultipleSelection: true,
      selectionLimit: remaining,
    });
    if (!result.canceled) {
      setPhotoUris((prev) => [...prev, ...result.assets.map((asset) => asset.uri)].slice(0, MAX_PHOTOS));
    }
  };

  const removePhoto = (uri: string) => setPhotoUris((prev) => prev.filter((u) => u !== uri));

  const handleSubmit = () => {
    const result = createJobSchema.safeParse({
      category,
      description,
      township,
      locationAddress: address,
      photoUris: photoUris.length ? photoUris : undefined,
      paymentMethod,
      scheduledDate: scheduledDate ?? undefined,
      scheduledWindow: scheduledWindow ?? undefined,
    });
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) fieldErrors[String(issue.path[0])] = t(`validation.${issue.message}`);
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    createJob.mutate(result.data, {
      onSuccess: () => {
        alert(t('newJob.jobPostedTitle'), t('newJob.jobPostedMessage'));
        router.replace('/(customer)/my-jobs');
      },
      onError: (error) => alert(t('newJob.couldNotPostJob'), error.message),
    });
  };

  return (
    <View className="flex-1 bg-cream">
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 20, paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
        <FormCard icon="apps-outline" title={t('newJob.category')} error={errors.category}>
          <View className="flex-row flex-wrap gap-2">
            {SERVICE_CATEGORIES.map((item) => {
              const isSelected = category === item.id;
              const colors = SERVICE_CATEGORY_COLORS[item.id as ServiceCategoryId];
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setCategory(item.id)}
                  className={`flex-row items-center rounded-2xl px-3 py-2.5 active:opacity-80 ${isSelected ? '' : colors.bg}`}
                  style={isSelected ? { backgroundColor: colors.fg } : undefined}
                >
                  <Ionicons
                    name={item.icon as keyof typeof Ionicons.glyphMap}
                    size={16}
                    color={isSelected ? '#ffffff' : colors.fg}
                  />
                  <Text className={`ml-1.5 text-sm font-semibold ${isSelected ? 'text-white' : 'text-gray-800'}`}>
                    {t(`serviceCategory.${item.id as ServiceCategoryId}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </FormCard>

        <FormCard icon="create-outline" title={t('newJob.describeIssue')} error={errors.description}>
          <TextInput
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={4}
            placeholder={t('newJob.describeIssuePlaceholder')}
            className="min-h-[100px] rounded-2xl bg-gray-50 px-4 py-3 text-base"
            textAlignVertical="top"
          />
          <Text className="mb-2 mt-4 text-sm font-semibold text-gray-700">{t('newJob.photoOptional')}</Text>
          <View className="flex-row flex-wrap gap-2">
            {photoUris.map((uri) => (
              <View key={uri} className="h-24 w-24 overflow-hidden rounded-2xl bg-gray-100">
                <Image source={{ uri }} className="h-full w-full" />
                <Pressable
                  onPress={() => removePhoto(uri)}
                  className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-black/60"
                >
                  <Ionicons name="close" size={14} color="#ffffff" />
                </Pressable>
              </View>
            ))}
            {photoUris.length < MAX_PHOTOS ? (
              <Pressable
                onPress={pickPhotos}
                className="h-24 w-24 items-center justify-center rounded-2xl border border-dashed border-gray-300 bg-gray-50"
              >
                <Ionicons name="camera-outline" size={22} color="#9ca3af" />
                <Text className="mt-1 text-xs text-gray-400">{t('newJob.addPhoto')}</Text>
              </Pressable>
            ) : null}
          </View>
          {errors.photoUris ? <Text className="mt-1 text-xs text-red-500">{errors.photoUris}</Text> : null}
        </FormCard>

        <FormCard icon="location-outline" title={t('newJob.township')} error={errors.township}>
          <View className="flex-row flex-wrap gap-2">
            {MANDALAY_TOWNSHIPS.map((item) => {
              const isSelected = township === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setTownship(item.id)}
                  className={`rounded-full px-4 py-2.5 active:opacity-80 ${isSelected ? 'bg-brand-500' : 'bg-gray-100'}`}
                >
                  <Text className={`text-sm ${isSelected ? 'font-semibold text-white' : 'text-gray-700'}`}>
                    {t(`township.${item.id}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text className="mb-1 mt-4 text-sm font-semibold text-gray-700">{t('newJob.address')}</Text>
          {savedAddresses?.length ? (
            <View className="mb-2">
              <Text className="mb-1 text-xs text-gray-400">{t('newJob.savedAddresses')}</Text>
              <View className="flex-row flex-wrap gap-2">
                {savedAddresses.map((item: SavedAddress) => (
                  <Pressable
                    key={item.id}
                    onPress={() => setAddress(item.address)}
                    className={`flex-row items-center rounded-full border px-3 py-2 ${
                      address === item.address ? 'border-brand-500 bg-brand-50' : 'border-gray-200 bg-white'
                    }`}
                  >
                    <Ionicons name="bookmark-outline" size={13} color="#1d5aa8" />
                    <Text className="ml-1 text-sm text-gray-700">{item.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
          <TextInput
            value={address}
            onChangeText={setAddress}
            placeholder={t('newJob.addressPlaceholder')}
            className="rounded-2xl bg-gray-50 px-4 py-3 text-base"
          />
          {errors.locationAddress ? <Text className="mt-1 text-xs text-red-500">{errors.locationAddress}</Text> : null}
        </FormCard>

        <FormCard icon="time-outline" title={t('schedule.when')}>
          <ScheduleBookingPicker
            scheduledDate={scheduledDate}
            scheduledWindow={scheduledWindow}
            onChange={(date, window) => {
              setScheduledDate(date);
              setScheduledWindow(window);
            }}
          />
        </FormCard>

        <FormCard icon="wallet-outline" title={t('newJob.paymentMethod')}>
          <View className="gap-2">
            {PAYMENT_METHODS.map((method) => {
              const isSelected = paymentMethod === method.id;
              return (
                <Pressable
                  key={method.id}
                  onPress={() => setPaymentMethod(method.id)}
                  className={`flex-row items-center rounded-2xl border-2 px-4 py-3 active:opacity-80 ${
                    isSelected ? 'border-brand-500 bg-brand-50' : 'border-gray-100 bg-white'
                  }`}
                >
                  <View className={`h-9 w-9 items-center justify-center rounded-full ${isSelected ? 'bg-white' : 'bg-gray-100'}`}>
                    <Ionicons name={method.icon} size={18} color={isSelected ? '#1d5aa8' : '#6b7280'} />
                  </View>
                  <Text className={`ml-3 flex-1 text-base ${isSelected ? 'font-semibold text-brand-700' : 'text-gray-700'}`}>
                    {t(`paymentMethod.${method.id}`)}
                  </Text>
                  <View
                    className={`h-6 w-6 items-center justify-center rounded-full ${
                      isSelected ? 'bg-brand-500' : 'border-2 border-gray-200'
                    }`}
                  >
                    {isSelected ? <Ionicons name="checkmark" size={14} color="#ffffff" /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </FormCard>
      </ScrollView>

      <View className="border-t border-gray-100 bg-cream px-5 pb-6 pt-3">
        <Pressable
          onPress={handleSubmit}
          disabled={createJob.isPending}
          className="rounded-full bg-brand-500 py-3.5 shadow-md shadow-brand-700 active:opacity-80 disabled:opacity-50"
        >
          <Text className="text-center text-base font-bold text-white">
            {createJob.isPending ? t('newJob.postingJob') : t('newJob.postJob')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function FormCard({
  icon,
  title,
  error,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <View className="mb-4 rounded-3xl bg-white p-4 shadow-sm shadow-gray-300">
      <View className="mb-3 flex-row items-center">
        <View className="h-8 w-8 items-center justify-center rounded-full bg-brand-50">
          <Ionicons name={icon} size={16} color="#1d5aa8" />
        </View>
        <Text className="ml-2 flex-1 text-base font-bold text-gray-900">{title}</Text>
      </View>
      {children}
      {error ? <Text className="mt-2 text-xs text-red-500">{error}</Text> : null}
    </View>
  );
}
