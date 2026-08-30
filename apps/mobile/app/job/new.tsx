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
import { useState } from 'react';
import { Alert, Image, Pressable, ScrollView, View } from 'react-native';
import { ScheduleBookingPicker } from '../../src/components/ScheduleBookingPicker';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { useCreateJob } from '../../src/hooks/useJobs';
import { useLocale } from '../../src/hooks/useLocale';
import { useSavedAddresses } from '../../src/hooks/useSavedAddresses';

const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'kbzpay', 'wavepay', 'card'];

export default function NewJob() {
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
      Alert.alert(t('newJob.permissionNeededTitle'), t('newJob.permissionNeededMessage'));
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
        Alert.alert(t('newJob.jobPostedTitle'), t('newJob.jobPostedMessage'));
        router.replace('/(customer)/my-jobs');
      },
      onError: (error) => Alert.alert(t('newJob.couldNotPostJob'), error.message),
    });
  };

  return (
    <ScrollView className="flex-1 bg-white" contentContainerStyle={{ padding: 20 }}>
      <Text className="mb-2 text-sm font-semibold text-gray-700">{t('newJob.category')}</Text>
      <View className="mb-1 flex-row flex-wrap gap-2">
        {SERVICE_CATEGORIES.map((item) => {
          const isSelected = category === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setCategory(item.id)}
              className={`rounded-full border px-4 py-2.5 ${
                isSelected ? 'border-brand-500 bg-brand-500' : 'border-gray-200 bg-white'
              }`}
            >
              <Text className={isSelected ? 'font-semibold text-white' : 'text-gray-700'}>
                {t(`serviceCategory.${item.id as ServiceCategoryId}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {errors.category ? <Text className="mb-2 text-xs text-red-500">{errors.category}</Text> : null}

      <Text className="mb-1 mt-4 text-sm font-semibold text-gray-700">{t('newJob.describeIssue')}</Text>
      <TextInput
        value={description}
        onChangeText={setDescription}
        multiline
        numberOfLines={4}
        placeholder={t('newJob.describeIssuePlaceholder')}
        className="min-h-[100px] rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-base"
        textAlignVertical="top"
      />
      {errors.description ? <Text className="mt-1 text-xs text-red-500">{errors.description}</Text> : null}

      <Text className="mb-1 mt-4 text-sm font-semibold text-gray-700">{t('newJob.photoOptional')}</Text>
      <View className="flex-row flex-wrap gap-2">
        {photoUris.map((uri) => (
          <View key={uri} className="h-24 w-24 overflow-hidden rounded-xl bg-gray-100">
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
            className="h-24 w-24 items-center justify-center rounded-xl border border-dashed border-gray-300 bg-gray-50"
          >
            <Ionicons name="camera-outline" size={22} color="#9ca3af" />
            <Text className="mt-1 text-xs text-gray-400">{t('newJob.addPhoto')}</Text>
          </Pressable>
        ) : null}
      </View>
      {errors.photoUris ? <Text className="mt-1 text-xs text-red-500">{errors.photoUris}</Text> : null}

      <Text className="mb-1 mt-4 text-sm font-semibold text-gray-700">{t('newJob.township')}</Text>
      <View className="flex-row flex-wrap gap-2">
        {MANDALAY_TOWNSHIPS.map((item) => {
          const isSelected = township === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setTownship(item.id)}
              className={`rounded-full border px-4 py-2.5 ${
                isSelected ? 'border-brand-500 bg-brand-500' : 'border-gray-200 bg-white'
              }`}
            >
              <Text className={isSelected ? 'font-semibold text-white' : 'text-gray-700'}>
                {t(`township.${item.id}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {errors.township ? <Text className="mb-2 mt-1 text-xs text-red-500">{errors.township}</Text> : null}

      <Text className="mb-1 mt-4 text-sm font-semibold text-gray-700">{t('newJob.address')}</Text>
      {savedAddresses?.length ? (
        <View className="mb-2">
          <Text className="mb-1 text-xs text-gray-400">{t('newJob.savedAddresses')}</Text>
          <View className="flex-row flex-wrap gap-2">
            {savedAddresses.map((item: SavedAddress) => (
              <Pressable
                key={item.id}
                onPress={() => setAddress(item.address)}
                className={`rounded-full border px-3 py-2 ${
                  address === item.address ? 'border-brand-500 bg-brand-50' : 'border-gray-200 bg-white'
                }`}
              >
                <Text className="text-sm text-gray-700">{item.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      <TextInput
        value={address}
        onChangeText={setAddress}
        placeholder={t('newJob.addressPlaceholder')}
        className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-base"
      />
      {errors.locationAddress ? <Text className="mt-1 text-xs text-red-500">{errors.locationAddress}</Text> : null}

      <Text className="mb-2 mt-4 text-sm font-semibold text-gray-700">{t('newJob.paymentMethod')}</Text>
      <View className="flex-row flex-wrap gap-2">
        {PAYMENT_METHODS.map((method) => {
          const isSelected = paymentMethod === method;
          return (
            <Pressable
              key={method}
              onPress={() => setPaymentMethod(method)}
              className={`rounded-full border px-4 py-2.5 ${
                isSelected ? 'border-brand-500 bg-brand-500' : 'border-gray-200 bg-white'
              }`}
            >
              <Text className={isSelected ? 'font-semibold text-white' : 'text-gray-700'}>
                {t(`paymentMethod.${method}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text className="mb-1 mt-4 text-sm font-semibold text-gray-700">{t('schedule.when')}</Text>
      <ScheduleBookingPicker
        scheduledDate={scheduledDate}
        scheduledWindow={scheduledWindow}
        onChange={(date, window) => {
          setScheduledDate(date);
          setScheduledWindow(window);
        }}
      />

      <Pressable
        onPress={handleSubmit}
        disabled={createJob.isPending}
        className="mb-10 mt-8 rounded-xl bg-brand-500 py-3 active:opacity-80 disabled:opacity-50"
      >
        <Text className="text-center text-base font-semibold text-white">
          {createJob.isPending ? t('newJob.postingJob') : t('newJob.postJob')}
        </Text>
      </Pressable>
    </ScrollView>
  );
}
