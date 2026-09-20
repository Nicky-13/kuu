import { Ionicons } from '@expo/vector-icons';
import {
  MANDALAY_TOWNSHIPS,
  type BookingWindow,
  type MandalayTownship,
  type ServiceCategoryId,
  type TechnicianService,
} from '@revo-fix/shared';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { Avatar } from '../../src/components/Avatar';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { useAuth } from '../../src/hooks/useAuth';
import { useBookService } from '../../src/hooks/useBookings';
import { useTechnicianDetail, useTechnicianServicesPublic } from '../../src/hooks/useDirectory';
import { useLocale } from '../../src/hooks/useLocale';
import { useWorkerReviews, type WorkerReview } from '../../src/hooks/useRatings';
import { ScheduleBookingPicker } from '../../src/components/ScheduleBookingPicker';
import { StatCard } from '../../src/components/StatCard';
import { SERVICE_CATEGORY_COLORS } from '../../src/lib/categoryColors';

/** What the booking sheet is for: a specific published service, or a diagnostic-visit request. */
type BookingTarget = { kind: 'service'; service: TechnicianService } | { kind: 'diagnostic' };

export default function TechnicianProfile() {
  const { t } = useLocale();
  const { session } = useAuth();
  const { id, prefillAddress, prefillTownship } = useLocalSearchParams<{
    id: string;
    prefillAddress?: string;
    prefillTownship?: string;
  }>();
  const { data: technician, isLoading } = useTechnicianDetail(id);
  const { data: services } = useTechnicianServicesPublic(id);
  const { data: reviews } = useWorkerReviews(id);
  const [booking, setBooking] = useState<BookingTarget | null>(null);

  const diagnosticFees = (services ?? []).filter((s: TechnicianService) => s.is_diagnostic_fee);
  const regularServices = (services ?? []).filter((s: TechnicianService) => !s.is_diagnostic_fee);

  /** Guests can view this whole screen, but starting a booking needs an account.
   * redirectTo threads back through sign-in/sign-up/verify-email (see those
   * screens) so finishing auth returns here instead of dropping the guest
   * onto the generic home tab and losing which technician they were booking. */
  const startBooking = (target: BookingTarget) => {
    if (!session) {
      alert(t('guest.signInRequiredTitle'), t('guest.signInRequiredMessage'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('guest.signInButton'),
          onPress: () => router.push({ pathname: '/(auth)/sign-in', params: { redirectTo: `/technician/${technician.id}` } }),
        },
      ]);
      return;
    }
    setBooking(target);
  };

  if (isLoading || !technician) {
    return (
      <View className="flex-1 items-center justify-center bg-cream">
        <ActivityIndicator color="#1d5aa8" />
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: technician.profile.full_name }} />
      <ScrollView className="flex-1 bg-cream" contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <View className="items-center">
          <View className="rounded-full bg-white p-1 shadow-md shadow-gray-400">
            <Avatar uri={technician.profile.avatar_url} name={technician.profile.full_name} size={96} />
          </View>
          <View className="mt-3 flex-row items-center">
            <Text className="text-xl font-bold text-gray-900">{technician.profile.full_name}</Text>
            <Ionicons name="checkmark-circle" size={18} color="#1d5aa8" style={{ marginLeft: 5 }} />
          </View>
          <View className="mt-2 flex-row flex-wrap justify-center gap-1.5">
            {technician.skills.map((skillId: string) => {
              const colors = SERVICE_CATEGORY_COLORS[skillId as ServiceCategoryId];
              return (
                <View key={skillId} className={`rounded-full px-3 py-1 ${colors?.bg ?? 'bg-brand-100'}`}>
                  <Text className="text-xs font-semibold" style={{ color: colors?.fg ?? '#12386c' }}>
                    {t(`serviceCategory.${skillId as ServiceCategoryId}`)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        <View className="mt-5 flex-row gap-3">
          <StatCard
            icon="star"
            color="#f59e0b"
            value={technician.rating_avg != null ? Number(technician.rating_avg).toFixed(1) : '—'}
            label={t('technicianProfile.statRating')}
          />
          <StatCard icon="briefcase" color="#1d5aa8" value={String(technician.total_jobs ?? 0)} label={t('technicianProfile.statJobs')} />
          <StatCard
            icon={technician.is_available ? 'checkmark-circle' : 'time'}
            color={technician.is_available ? '#059669' : '#9ca3af'}
            value={technician.is_available ? t('technicianProfile.available') : t('technicianProfile.unavailable')}
            label={t('technicianProfile.statStatus')}
          />
        </View>

        <View className="mt-6 rounded-3xl bg-white shadow-sm shadow-gray-300 p-4">
          <Text className="text-sm font-semibold uppercase tracking-wide text-gray-400">
            {t('technicianProfile.diagnosticFeeSection')}
          </Text>
          {diagnosticFees.length === 0 ? (
            <Text className="mt-2 text-sm text-gray-400">{t('technicianProfile.diagnosticFeeNotSet')}</Text>
          ) : (
            <View className="mt-2">
              {diagnosticFees.map((fee: TechnicianService) => (
                <View key={fee.id} className="flex-row items-center justify-between py-1.5">
                  <Text className="text-sm text-gray-700">
                    {fee.zone_tier === 'same_township' ? t('rates.sameTownship') : t('rates.otherTownship')}
                  </Text>
                  <Text className="text-sm font-semibold text-gray-900">{Number(fee.price).toLocaleString()} MMK</Text>
                </View>
              ))}
              <Pressable
                onPress={() => startBooking({ kind: 'diagnostic' })}
                className="mt-3 rounded-xl bg-brand-500 py-2.5 active:opacity-80"
              >
                <Text className="text-center text-sm font-semibold text-white">
                  {t('technicianProfile.requestDiagnosticVisit')}
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        <View className="mt-4">
          <Text className="text-sm font-semibold uppercase tracking-wide text-gray-400">
            {t('technicianProfile.servicesSection')}
          </Text>
          {regularServices.length === 0 ? (
            <Text className="mt-2 text-sm text-gray-400">{t('technicianProfile.noServicesListed')}</Text>
          ) : (
            <View className="mt-2">
              {regularServices.map((service: TechnicianService) => (
                <View key={service.id} className="mb-3 rounded-3xl bg-white shadow-sm shadow-gray-300 p-4">
                  <View className="flex-row items-start justify-between">
                    <View className="flex-1 pr-2">
                      {service.category ? (
                        <Text className="text-xs font-semibold uppercase tracking-wide text-brand-600">
                          {t(`serviceCategory.${service.category as ServiceCategoryId}`)}
                        </Text>
                      ) : null}
                      <Text className="mt-0.5 text-base font-semibold text-gray-900">{service.title}</Text>
                      {service.description ? <Text className="mt-1 text-sm text-gray-500">{service.description}</Text> : null}
                      <Text className="mt-2 text-base font-bold text-gray-900">{Number(service.price).toLocaleString()} MMK</Text>
                    </View>
                    <Pressable
                      onPress={() => startBooking({ kind: 'service', service })}
                      className="rounded-xl bg-brand-500 px-4 py-2.5 active:opacity-80"
                    >
                      <Text className="text-sm font-semibold text-white">{t('technicianProfile.bookButton')}</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        <View className="mt-6">
          <Text className="text-sm font-semibold uppercase tracking-wide text-gray-400">
            {t('technicianProfile.reviewsSection')}
          </Text>
          {!reviews || reviews.length === 0 ? (
            <Text className="mt-2 text-sm text-gray-400">{t('technicianProfile.noReviewsYet')}</Text>
          ) : (
            <View className="mt-2">
              {reviews.map((review: WorkerReview) => (
                <View key={review.id} className="mb-3 rounded-3xl bg-white shadow-sm shadow-gray-300 p-4">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-sm font-semibold text-gray-900">
                      {review.customer?.full_name ?? '—'}
                    </Text>
                    <View className="flex-row">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Ionicons
                          key={n}
                          name={n <= review.stars ? 'star' : 'star-outline'}
                          size={13}
                          color="#f59e0b"
                        />
                      ))}
                    </View>
                  </View>
                  {review.comment ? (
                    <Text className="mt-1.5 text-sm text-gray-600">{review.comment}</Text>
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      <BookingSheet
        technicianId={technician.id}
        homeTownship={technician.home_township}
        fallbackCategory={technician.skills[0] ?? ''}
        diagnosticFees={diagnosticFees}
        target={booking}
        onClose={() => setBooking(null)}
        initialAddress={prefillAddress}
        initialTownship={prefillTownship as MandalayTownship | undefined}
      />
    </>
  );
}

function BookingSheet({
  technicianId,
  homeTownship,
  fallbackCategory,
  diagnosticFees,
  target,
  onClose,
  initialAddress,
  initialTownship,
}: {
  technicianId: string;
  homeTownship: MandalayTownship | null;
  fallbackCategory: string;
  diagnosticFees: TechnicianService[];
  target: BookingTarget | null;
  onClose: () => void;
  initialAddress?: string;
  initialTownship?: MandalayTownship;
}) {
  const { t } = useLocale();
  const bookService = useBookService();
  const [township, setTownship] = useState<MandalayTownship | null>(initialTownship ?? null);
  const [address, setAddress] = useState(initialAddress ?? '');
  const [notes, setNotes] = useState('');
  const [photoUris, setPhotoUris] = useState<string[]>([]);
  const [scheduledDate, setScheduledDate] = useState<string | null>(null);
  const [scheduledWindow, setScheduledWindow] = useState<BookingWindow | null>(null);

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

  const reset = () => {
    setTownship(null);
    setAddress('');
    setNotes('');
    setPhotoUris([]);
    setScheduledDate(null);
    setScheduledWindow(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  if (!target) return null;

  const matchedFee =
    target.kind === 'diagnostic' && township
      ? diagnosticFees.find((f) => f.zone_tier === (township === homeTownship ? 'same_township' : 'other_township'))
      : null;

  const handleConfirm = () => {
    if (!township) {
      alert(t('technicianProfile.couldNotBook'), t('technicianProfile.selectTownshipFirst'));
      return;
    }
    if (!address.trim()) {
      alert(t('technicianProfile.couldNotBook'), t('technicianProfile.enterAddress'));
      return;
    }

    let serviceId: string;
    let category: string;
    let estimatedAmount: number;
    let description: string;

    if (target.kind === 'service') {
      serviceId = target.service.id;
      category = target.service.category ?? fallbackCategory;
      estimatedAmount = Number(target.service.price);
      description = notes.trim() || target.service.description || target.service.title;
    } else {
      if (!matchedFee) {
        alert(t('technicianProfile.couldNotBook'), t('technicianProfile.diagnosticFeeNotSet'));
        return;
      }
      serviceId = matchedFee.id;
      category = fallbackCategory;
      estimatedAmount = Number(matchedFee.price);
      description = notes.trim() || t('technicianProfile.requestDiagnosticVisit');
    }

    bookService.mutate(
      {
        workerId: technicianId,
        serviceId,
        category,
        description,
        locationAddress: address.trim(),
        township,
        estimatedAmount,
        photoUris: photoUris.length ? photoUris : undefined,
        scheduledDate: scheduledDate ?? undefined,
        scheduledWindow: scheduledWindow ?? undefined,
      },
      {
        onSuccess: () => {
          handleClose();
          alert(t('technicianProfile.bookingConfirmedTitle'), t('technicianProfile.bookingConfirmedMessage'));
        },
        onError: (error) => alert(t('technicianProfile.couldNotBook'), error.message),
      }
    );
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={handleClose}>
      <View className="flex-1 justify-end bg-black/40">
        <View className="rounded-t-3xl bg-white pb-8" style={{ maxHeight: '85%' }}>
          <View className="flex-row items-center justify-between p-5 pb-0">
            <Text className="text-lg font-bold text-gray-900">{t('technicianProfile.bookingTitle')}</Text>
            <Pressable onPress={handleClose}>
              <Ionicons name="close" size={22} color="#6b7280" />
            </Pressable>
          </View>

          <ScrollView className="px-5" keyboardShouldPersistTaps="handled">
            <Text className="mb-1 mt-4 text-sm font-semibold text-gray-700">{t('technicianProfile.township')}</Text>
            <View className="flex-row flex-wrap gap-2">
              {MANDALAY_TOWNSHIPS.map((tw) => {
                const isSelected = township === tw.id;
                return (
                  <Pressable
                    key={tw.id}
                    onPress={() => setTownship(tw.id as MandalayTownship)}
                    className={`rounded-full border px-3 py-2 ${
                      isSelected ? 'border-brand-500 bg-brand-500' : 'border-gray-200 bg-white'
                    }`}
                  >
                    <Text className={`text-xs ${isSelected ? 'font-semibold text-white' : 'text-gray-700'}`}>
                      {t(`township.${tw.id}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {target.kind === 'diagnostic' && township ? (
              <Text className={`mt-2 text-sm ${matchedFee ? 'text-gray-600' : 'text-red-500'}`}>
                {matchedFee
                  ? `${t('technicianProfile.diagnosticFeeSection')}: ${Number(matchedFee.price).toLocaleString()} MMK`
                  : t('technicianProfile.diagnosticFeeNotSet')}
              </Text>
            ) : null}

            <Text className="mb-1 mt-4 text-sm font-semibold text-gray-700">{t('newJob.address')}</Text>
            <TextInput
              value={address}
              onChangeText={setAddress}
              placeholder={t('technicianProfile.enterAddress')}
              className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-base"
            />

            <Text className="mb-1 mt-4 text-sm font-semibold text-gray-700">{t('technicianProfile.notes')}</Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              multiline
              numberOfLines={3}
              placeholder={t('technicianProfile.notesPlaceholder')}
              className="min-h-[80px] rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-base"
              textAlignVertical="top"
            />

            <Text className="mb-1 mt-4 text-sm font-semibold text-gray-700">{t('newJob.photoOptional')}</Text>
            <View className="flex-row flex-wrap gap-2">
              {photoUris.map((uri) => (
                <View key={uri} className="h-20 w-20 overflow-hidden rounded-xl bg-gray-100">
                  <Image source={{ uri }} className="h-full w-full" />
                  <Pressable
                    onPress={() => removePhoto(uri)}
                    className="absolute right-1 top-1 h-5 w-5 items-center justify-center rounded-full bg-black/60"
                  >
                    <Ionicons name="close" size={12} color="#ffffff" />
                  </Pressable>
                </View>
              ))}
              {photoUris.length < MAX_PHOTOS ? (
                <Pressable
                  onPress={pickPhotos}
                  className="h-20 w-20 items-center justify-center rounded-xl border border-dashed border-gray-300 bg-gray-50"
                >
                  <Ionicons name="camera-outline" size={20} color="#9ca3af" />
                  <Text className="mt-1 text-xs text-gray-400">{t('newJob.addPhoto')}</Text>
                </Pressable>
              ) : null}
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
              onPress={handleConfirm}
              disabled={bookService.isPending}
              className="mb-2 mt-6 rounded-xl bg-brand-500 py-3 active:opacity-80 disabled:opacity-50"
            >
              <Text className="text-center text-base font-semibold text-white">{t('technicianProfile.confirmBooking')}</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
