import { Ionicons } from '@expo/vector-icons';
import type { Job } from '@revo-fix/shared';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, View } from 'react-native';
import { CancelReasonModal } from '../../src/components/CancelReasonModal';
import { JobPhotoStrip } from '../../src/components/JobPhotoStrip';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { useConfirmPaymentReceived, useDisputePayment } from '../../src/hooks/usePayments';
import { useLocale } from '../../src/hooks/useLocale';
import { useUnreadJobIds } from '../../src/hooks/useMessages';
import { useActiveJobs, useCompleteJobWithPrice, useUpdateJobStatus } from '../../src/hooks/useWorkerJobs';

const STEP_COUNT = 4;

function currentStepIndex(job: Job): number {
  if (job.status === 'assigned') return 0;
  if (job.status === 'on_the_way') return 1;
  if (job.status === 'arrived') return 2;
  if (job.status === 'in_progress') return 3;
  return STEP_COUNT; // 'completed' — the payment section below takes over
}

export default function ActiveWork() {
  const { t } = useLocale();
  const { data: jobs, isLoading } = useActiveJobs();
  const { data: unreadJobIds, refetch: refetchUnread } = useUnreadJobIds();

  // The realtime subscription only catches messages sent while this screen is
  // mounted — refetch on every focus so switching back to this tab always
  // reflects messages that arrived while it wasn't (e.g. the app was on
  // another tab, or was fully closed).
  useFocusEffect(
    useCallback(() => {
      refetchUnread();
    }, [refetchUnread])
  );

  return (
    <ScrollView className="flex-1 bg-white px-5 pt-4" contentContainerStyle={{ paddingBottom: 24 }}>
      <Text className="text-2xl font-bold text-gray-900">{t('activeWork.title')}</Text>
      <Text className="mb-4 text-sm text-gray-500">{t('activeWork.subtitle')}</Text>

      {!isLoading && jobs?.length === 0 ? (
        <View className="mt-16 items-center">
          <Text className="text-gray-400">{t('activeWork.emptyState')}</Text>
        </View>
      ) : null}

      {jobs?.map((job: Job) => (
        <JobCard key={job.id} job={job} hasUnreadMessages={unreadJobIds?.has(job.id) ?? false} />
      ))}
    </ScrollView>
  );
}

function JobCard({ job, hasUnreadMessages }: { job: Job; hasUnreadMessages: boolean }) {
  const { t } = useLocale();
  const updateStatus = useUpdateJobStatus();
  const completeJob = useCompleteJobWithPrice();
  const confirmPayment = useConfirmPaymentReceived();
  const disputePayment = useDisputePayment();
  const [priceInput, setPriceInput] = useState('');
  const [materialsInput, setMaterialsInput] = useState('');
  const [showCancelReason, setShowCancelReason] = useState(false);

  // Cancelling after arriving/starting needs a reason (schema.sql section 23) — earlier stages don't.
  const needsCancelReason = job.status === 'arrived' || job.status === 'in_progress';

  const activeStep = currentStepIndex(job);
  const steps = [
    t('activeWork.stepOnTheWay'),
    t('activeWork.stepArrived'),
    t('activeWork.stepStart'),
    t('activeWork.stepMarkCompleted'),
  ];

  const handleGetDirections = async () => {
    const url = job.location_coords
      ? `https://maps.google.com/?q=${job.location_coords.y},${job.location_coords.x}`
      : `https://maps.google.com/?q=${encodeURIComponent(job.location_address)}`;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(t('activeWork.couldNotOpenMaps'));
    }
  };

  const handleStepAction = (stepIndex: number) => {
    if (stepIndex === 0) {
      updateStatus.mutate(
        { jobId: job.id, status: 'on_the_way' },
        { onError: (error) => Alert.alert(t('activeWork.couldNotHeadOut'), error.message) }
      );
    } else if (stepIndex === 1) {
      updateStatus.mutate(
        { jobId: job.id, status: 'arrived' },
        { onError: (error) => Alert.alert(t('activeWork.couldNotMarkArrived'), error.message) }
      );
    } else if (stepIndex === 2) {
      updateStatus.mutate(
        { jobId: job.id, status: 'in_progress' },
        { onError: (error) => Alert.alert(t('activeWork.couldNotStartJob'), error.message) }
      );
    }
    // stepIndex 3 ("Mark Completed") isn't a plain tap — see the price form below.
  };

  const handleCompleteJob = () => {
    const amount = Number(priceInput);
    if (!priceInput.trim() || !Number.isFinite(amount) || amount <= 0) {
      Alert.alert(t('activeWork.enterPriceTitle'), t('activeWork.enterPriceMessage'));
      return;
    }
    const materialsAmount = materialsInput.trim() ? Number(materialsInput) : 0;
    if (!Number.isFinite(materialsAmount) || materialsAmount < 0) {
      Alert.alert(t('activeWork.enterPriceTitle'), t('activeWork.invalidMaterialsAmount'));
      return;
    }
    const total = amount + materialsAmount;
    Alert.alert(
      t('activeWork.markCompletedTitle'),
      t('activeWork.markCompletedMessage', { amount: total.toLocaleString() }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.confirm'),
          onPress: () =>
            completeJob.mutate(
              { jobId: job.id, amount, materialsAmount },
              { onError: (error) => Alert.alert(t('activeWork.couldNotMarkCompleted'), error.message) }
            ),
        },
      ]
    );
  };

  const handleConfirmPayment = () => {
    Alert.alert(
      t('activeWork.confirmPaymentTitle'),
      t('activeWork.confirmPaymentMessage', { amount: Number(job.estimated_amount).toLocaleString() }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.confirm'),
          onPress: () =>
            confirmPayment.mutate(
              { jobId: job.id },
              { onError: (error) => Alert.alert(t('activeWork.couldNotConfirmPayment'), error.message) }
            ),
        },
      ]
    );
  };

  const handleDeclineJob = () => {
    if (needsCancelReason) {
      setShowCancelReason(true);
      return;
    }
    Alert.alert(t('activeWork.declineJobTitle'), t('activeWork.declineJobMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('activeWork.declineJobButton'),
        style: 'destructive',
        onPress: () =>
          updateStatus.mutate(
            { jobId: job.id, status: 'cancelled' },
            { onError: (error) => Alert.alert(t('activeWork.couldNotDeclineJob'), error.message) }
          ),
      },
    ]);
  };

  const handleDeclineWithReason = (reason: string) => {
    updateStatus.mutate(
      { jobId: job.id, status: 'cancelled', cancellationReason: reason },
      {
        onSuccess: () => setShowCancelReason(false),
        onError: (error) => Alert.alert(t('activeWork.couldNotDeclineJob'), error.message),
      }
    );
  };

  const handleDisputePayment = () => {
    Alert.alert(t('activeWork.disputeTitle'), t('activeWork.disputeMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('activeWork.reportIssue'),
        style: 'destructive',
        onPress: () =>
          disputePayment.mutate(
            { jobId: job.id },
            { onError: (error) => Alert.alert(t('activeWork.couldNotReportIssue'), error.message) }
          ),
      },
    ]);
  };

  return (
    <View className="mb-4 rounded-2xl border border-gray-100 bg-gray-50 p-4">
      <View className="flex-row">
        <JobPhotoStrip photoUrls={job.photo_urls} photoUrl={job.photo_url} size={64} />
        <View className="flex-1">
          <Text className="text-base font-semibold capitalize text-gray-900">{job.category}</Text>
          <Text className="mt-1 text-sm text-gray-500">{job.location_address}</Text>
          {job.scheduled_date ? (
            <Text className="mt-1 text-xs font-medium text-brand-600">
              {t('schedule.scheduledFor', {
                date: job.scheduled_date,
                window: job.scheduled_window ? t(`schedule.window.${job.scheduled_window}`) : '',
              })}
            </Text>
          ) : null}
        </View>
        <Pressable
          onPress={() => router.push(`/chat/${job.id}`)}
          className="h-9 w-9 items-center justify-center rounded-full bg-brand-50 active:opacity-70"
        >
          <Ionicons name="chatbubble-outline" size={16} color="#1d5aa8" />
          {hasUnreadMessages ? <View className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-red-500" /> : null}
        </Pressable>
      </View>

      {activeStep < STEP_COUNT ? (
        <View className="mt-3 flex-row items-center justify-between">
          <Pressable
            onPress={handleGetDirections}
            className="flex-row items-center self-start rounded-full bg-white px-3 py-1.5"
          >
            <Ionicons name="navigate-outline" size={14} color="#1d5aa8" />
            <Text className="ml-1.5 text-xs font-semibold text-brand-600">{t('activeWork.getDirections')}</Text>
          </Pressable>
          <Pressable onPress={handleDeclineJob} className="px-2 py-1.5">
            <Text className="text-xs font-medium text-gray-400 underline">{t('activeWork.declineJobButton')}</Text>
          </Pressable>
        </View>
      ) : null}

      <CancelReasonModal
        visible={showCancelReason}
        onDismiss={() => setShowCancelReason(false)}
        onSubmit={handleDeclineWithReason}
        isSubmitting={updateStatus.isPending}
      />

      <View className="mt-4">
        {steps.map((label, index) => {
          const isDone = index < activeStep;
          const isCurrent = index === activeStep;
          const isTappable = isCurrent && index !== 3;
          return (
            <Pressable
              key={label}
              disabled={!isTappable}
              onPress={() => handleStepAction(index)}
              className="mb-2 flex-row items-center"
            >
              <Ionicons
                name={isDone ? 'checkmark-circle' : isCurrent ? 'radio-button-on' : 'ellipse-outline'}
                size={20}
                color={isDone ? '#1d5aa8' : isCurrent ? '#1d5aa8' : '#d1d5db'}
              />
              <Text
                className={`ml-2 text-sm ${
                  isDone ? 'text-gray-400 line-through' : isCurrent ? 'font-semibold text-gray-900' : 'text-gray-400'
                }`}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {activeStep === 3 ? (
        <View className="mt-1">
          <Text className="mb-1 text-xs font-medium text-gray-500">{t('activeWork.finalPrice')}</Text>
          <TextInput
            value={priceInput}
            onChangeText={setPriceInput}
            keyboardType="number-pad"
            placeholder={t('activeWork.finalPricePlaceholder')}
            className="mb-2 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-base"
          />
          <Text className="mb-1 text-xs font-medium text-gray-500">{t('activeWork.materialsCost')}</Text>
          <TextInput
            value={materialsInput}
            onChangeText={setMaterialsInput}
            keyboardType="number-pad"
            placeholder={t('activeWork.materialsCostPlaceholder')}
            className="mb-2 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-base"
          />
          {priceInput.trim() || materialsInput.trim() ? (
            <Text className="mb-2 text-xs text-gray-500">
              {t('activeWork.totalToCharge', {
                total: (
                  (Number(priceInput) || 0) + (Number(materialsInput) || 0)
                ).toLocaleString(),
              })}
            </Text>
          ) : null}
          <Pressable
            onPress={handleCompleteJob}
            disabled={completeJob.isPending}
            className="rounded-xl bg-brand-500 py-2.5 active:opacity-80 disabled:opacity-50"
          >
            <Text className="text-center text-sm font-semibold text-white">{t('activeWork.confirmPriceButton')}</Text>
          </Pressable>
        </View>
      ) : null}

      {job.status === 'completed' ? (
        <View className="mt-1 border-t border-gray-200 pt-3">
          {job.payment_status === 'unpaid' ? (
            <View className="flex-row items-center">
              <Ionicons name="time-outline" size={18} color="#9ca3af" />
              <Text className="ml-2 text-sm text-gray-400">{t('activeWork.waitingForPayment')}</Text>
            </View>
          ) : null}

          {job.payment_status === 'pending_confirmation' ? (
            <View>
              <View className="mb-2 flex-row items-center">
                <Ionicons name="cash-outline" size={18} color="#1d5aa8" />
                <Text className="ml-2 text-sm font-semibold text-gray-900">
                  {t('activeWork.customerSaysPaid', { amount: Number(job.estimated_amount).toLocaleString() })}
                </Text>
              </View>
              {Number(job.materials_amount) > 0 ? (
                <Text className="mb-2 text-xs text-gray-400">
                  {t('activeWork.priceBreakdown', {
                    materials: Number(job.materials_amount).toLocaleString(),
                  })}
                </Text>
              ) : null}
              <Pressable
                onPress={handleConfirmPayment}
                disabled={confirmPayment.isPending}
                className="rounded-xl bg-brand-500 py-2.5 active:opacity-80 disabled:opacity-50"
              >
                <Text className="text-center text-sm font-semibold text-white">
                  {t('activeWork.confirmPaymentReceived')}
                </Text>
              </Pressable>
              <Pressable onPress={handleDisputePayment} className="mt-2 py-1">
                <Text className="text-center text-xs text-gray-400 underline">{t('activeWork.didntReceiveIt')}</Text>
              </Pressable>
            </View>
          ) : null}

          {job.payment_status === 'disputed' ? (
            <View className="flex-row items-center rounded-xl bg-amber-50 px-3 py-2">
              <Ionicons name="alert-circle" size={18} color="#d97706" />
              <Text className="ml-2 text-sm font-medium text-amber-700">{t('activeWork.paymentDisputed')}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
