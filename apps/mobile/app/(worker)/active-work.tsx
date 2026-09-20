import { Ionicons } from '@expo/vector-icons';
import { SERVICE_CATEGORIES, type Job, type ServiceCategoryId } from '@revo-fix/shared';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { CancelReasonModal } from '../../src/components/CancelReasonModal';
import { ContactRow } from '../../src/components/JobContact';
import { JobPhotoStrip } from '../../src/components/JobPhotoStrip';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { Reveal } from '../../src/components/Reveal';
import { useConfirmPaymentReceived, useDisputePayment } from '../../src/hooks/usePayments';
import { useLocale } from '../../src/hooks/useLocale';
import { useUnreadJobIds } from '../../src/hooks/useMessages';
import { useActiveJobs, useCompleteJobWithPrice, useUpdateJobStatus } from '../../src/hooks/useWorkerJobs';
import { SERVICE_CATEGORY_COLORS } from '../../src/lib/categoryColors';
import { JOB_STATUS_PILL } from '../../src/lib/jobStatusColors';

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
    <ScrollView className="flex-1 bg-cream px-5 pt-4" contentContainerStyle={{ paddingBottom: 24 }}>
      <Text className="text-2xl font-bold text-gray-900">{t('activeWork.title')}</Text>
      <Text className="mb-4 text-sm text-gray-500">{t('activeWork.subtitle')}</Text>

      {!isLoading && jobs?.length === 0 ? (
        <View className="mt-16 items-center">
          <View className="mb-3 h-16 w-16 items-center justify-center rounded-full bg-white shadow-sm shadow-gray-300">
            <Ionicons name="hammer-outline" size={28} color="#9ca3af" />
          </View>
          <Text className="text-gray-400">{t('activeWork.emptyState')}</Text>
        </View>
      ) : null}

      {jobs?.map((job: Job, index: number) => (
        <Reveal key={job.id} index={index}>
          <JobCard job={job} hasUnreadMessages={unreadJobIds?.has(job.id) ?? false} />
        </Reveal>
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
      alert(t('activeWork.couldNotOpenMaps'));
    }
  };

  const handleStepAction = (stepIndex: number) => {
    if (stepIndex === 0) {
      updateStatus.mutate(
        { jobId: job.id, status: 'on_the_way' },
        { onError: (error) => alert(t('activeWork.couldNotHeadOut'), error.message) }
      );
    } else if (stepIndex === 1) {
      updateStatus.mutate(
        { jobId: job.id, status: 'arrived' },
        { onError: (error) => alert(t('activeWork.couldNotMarkArrived'), error.message) }
      );
    } else if (stepIndex === 2) {
      updateStatus.mutate(
        { jobId: job.id, status: 'in_progress' },
        { onError: (error) => alert(t('activeWork.couldNotStartJob'), error.message) }
      );
    }
    // stepIndex 3 ("Mark Completed") isn't a plain tap — see the price form below.
  };

  const handleCompleteJob = () => {
    const amount = Number(priceInput);
    if (!priceInput.trim() || !Number.isFinite(amount) || amount <= 0) {
      alert(t('activeWork.enterPriceTitle'), t('activeWork.enterPriceMessage'));
      return;
    }
    const materialsAmount = materialsInput.trim() ? Number(materialsInput) : 0;
    if (!Number.isFinite(materialsAmount) || materialsAmount < 0) {
      alert(t('activeWork.enterPriceTitle'), t('activeWork.invalidMaterialsAmount'));
      return;
    }
    const total = amount + materialsAmount;
    alert(
      t('activeWork.markCompletedTitle'),
      t('activeWork.markCompletedMessage', { amount: total.toLocaleString() }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.confirm'),
          onPress: () =>
            completeJob.mutate(
              { jobId: job.id, amount, materialsAmount },
              { onError: (error) => alert(t('activeWork.couldNotMarkCompleted'), error.message) }
            ),
        },
      ]
    );
  };

  const handleConfirmPayment = () => {
    alert(
      t('activeWork.confirmPaymentTitle'),
      t('activeWork.confirmPaymentMessage', { amount: Number(job.estimated_amount).toLocaleString() }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.confirm'),
          onPress: () =>
            confirmPayment.mutate(
              { jobId: job.id },
              { onError: (error) => alert(t('activeWork.couldNotConfirmPayment'), error.message) }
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
    alert(t('activeWork.declineJobTitle'), t('activeWork.declineJobMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('activeWork.declineJobButton'),
        style: 'destructive',
        onPress: () =>
          updateStatus.mutate(
            { jobId: job.id, status: 'cancelled' },
            { onError: (error) => alert(t('activeWork.couldNotDeclineJob'), error.message) }
          ),
      },
    ]);
  };

  const handleDeclineWithReason = (reason: string) => {
    updateStatus.mutate(
      { jobId: job.id, status: 'cancelled', cancellationReason: reason },
      {
        onSuccess: () => setShowCancelReason(false),
        onError: (error) => alert(t('activeWork.couldNotDeclineJob'), error.message),
      }
    );
  };

  const handleDisputePayment = () => {
    alert(t('activeWork.disputeTitle'), t('activeWork.disputeMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('activeWork.reportIssue'),
        style: 'destructive',
        onPress: () =>
          disputePayment.mutate(
            { jobId: job.id },
            { onError: (error) => alert(t('activeWork.couldNotReportIssue'), error.message) }
          ),
      },
    ]);
  };

  const category = SERVICE_CATEGORIES.find((c) => c.id === job.category);
  const colors = SERVICE_CATEGORY_COLORS[job.category as ServiceCategoryId];
  const pill = JOB_STATUS_PILL[job.status];
  const amountLabel = `${Number(job.estimated_amount).toLocaleString()} MMK`;

  return (
    <View className="mb-4 rounded-3xl bg-white p-4 shadow-sm shadow-gray-300">
      <View className="flex-row items-center">
        <View className={`h-12 w-12 items-center justify-center rounded-2xl ${colors?.bg ?? 'bg-brand-50'}`}>
          <Ionicons
            name={(category?.icon ?? 'construct-outline') as keyof typeof Ionicons.glyphMap}
            size={24}
            color={colors?.fg ?? '#1d5aa8'}
          />
        </View>
        <View className="ml-3 flex-1">
          <Text className="text-base font-bold text-gray-900" numberOfLines={1}>
            {t(`serviceCategory.${job.category as ServiceCategoryId}`)}
          </Text>
          {job.status !== 'completed' ? (
            <View className="mt-1 self-start rounded-full px-2.5 py-0.5" style={{ backgroundColor: pill.bg }}>
              <Text className="text-[11px] font-bold" style={{ color: pill.fg }}>
                {t(`jobStatus.${job.status}`)}
              </Text>
            </View>
          ) : null}
        </View>
        <Pressable
          onPress={() => router.push(`/chat/${job.id}`)}
          className="h-11 w-11 items-center justify-center rounded-full bg-brand-50 active:opacity-70"
        >
          <Ionicons name="chatbubble-ellipses-outline" size={20} color="#1d5aa8" />
          {hasUnreadMessages ? (
            <View className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-white bg-red-500" />
          ) : null}
        </Pressable>
      </View>

      <View className="mt-4 flex-row rounded-2xl bg-gray-50 p-3">
        <JobPhotoStrip photoUrls={job.photo_urls} photoUrl={job.photo_url} size={56} />
        <View className="flex-1 justify-center">
          <View className="flex-row items-start">
            <Ionicons name="location-outline" size={16} color="#6b7280" style={{ marginTop: 3 }} />
            <Text className="ml-1.5 flex-1 text-sm text-gray-700">{job.location_address}</Text>
          </View>
          {job.scheduled_date ? (
            <View className="mt-1.5 flex-row items-center">
              <Ionicons name="calendar-outline" size={14} color="#1d5aa8" />
              <Text className="ml-1.5 flex-1 text-xs font-medium text-brand-600">
                {t('schedule.scheduledFor', {
                  date: job.scheduled_date,
                  window: job.scheduled_window ? t(`schedule.window.${job.scheduled_window}`) : '',
                })}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <ContactRow job={job} label={t('contact.customer')} />

      {activeStep < STEP_COUNT ? (
        <>
          <View className="mt-4 flex-row items-center justify-between">
            <Pressable
              onPress={handleGetDirections}
              className="flex-row items-center rounded-full bg-brand-50 px-3.5 py-2 active:opacity-70"
            >
              <Ionicons name="navigate" size={14} color="#1d5aa8" />
              <Text className="ml-1.5 text-xs font-semibold text-brand-600">{t('activeWork.getDirections')}</Text>
            </Pressable>
            <Pressable onPress={handleDeclineJob} className="px-2 py-1.5">
              <Text className="text-xs font-medium text-gray-400 underline">{t('activeWork.declineJobButton')}</Text>
            </Pressable>
          </View>

          <ProgressStepper labels={steps} activeStep={activeStep} />

          {activeStep < 3 ? (
            <Pressable
              onPress={() => handleStepAction(activeStep)}
              disabled={updateStatus.isPending}
              className="mt-4 flex-row items-center justify-center rounded-full bg-brand-500 py-3.5 shadow-md shadow-brand-700 active:opacity-80 disabled:opacity-50"
            >
              <Text className="text-base font-bold text-white">{steps[activeStep]}</Text>
              <Ionicons name="arrow-forward" size={18} color="#ffffff" style={{ marginLeft: 8 }} />
            </Pressable>
          ) : null}
        </>
      ) : (
        <View className="mt-4 flex-row items-center justify-between rounded-2xl bg-emerald-50 px-4 py-3">
          <View className="flex-row items-center">
            <Ionicons name="checkmark-circle" size={22} color="#059669" />
            <Text className="ml-2 text-sm font-bold text-emerald-800">{t('jobStatus.completed')}</Text>
          </View>
          <Text className="text-base font-bold text-emerald-800">{amountLabel}</Text>
        </View>
      )}

      <CancelReasonModal
        visible={showCancelReason}
        onDismiss={() => setShowCancelReason(false)}
        onSubmit={handleDeclineWithReason}
        isSubmitting={updateStatus.isPending}
      />

      {activeStep === 3 ? (
        <View className="mt-4 rounded-2xl bg-gray-50 p-3">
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
            <Text className="mb-2 text-sm font-bold text-brand-700">
              {t('activeWork.totalToCharge', {
                total: ((Number(priceInput) || 0) + (Number(materialsInput) || 0)).toLocaleString(),
              })}
            </Text>
          ) : null}
          <Pressable
            onPress={handleCompleteJob}
            disabled={completeJob.isPending}
            className="rounded-full bg-brand-500 py-3 shadow-md shadow-brand-700 active:opacity-80 disabled:opacity-50"
          >
            <Text className="text-center text-base font-bold text-white">{t('activeWork.confirmPriceButton')}</Text>
          </Pressable>
        </View>
      ) : null}

      {job.status === 'completed' ? (
        <View className="mt-3">
          {job.payment_status === 'unpaid' ? (
            <View className="flex-row items-center rounded-2xl bg-gray-50 px-4 py-3">
              <View className="h-9 w-9 items-center justify-center rounded-full bg-white">
                <Ionicons name="time-outline" size={18} color="#9ca3af" />
              </View>
              <Text className="ml-3 flex-1 text-sm font-medium text-gray-600">{t('activeWork.waitingForPayment')}</Text>
            </View>
          ) : null}

          {job.payment_status === 'pending_confirmation' ? (
            <View className="rounded-2xl bg-brand-50 p-4">
              <View className="mb-1 flex-row items-center">
                <Ionicons name="cash-outline" size={20} color="#1d5aa8" />
                <Text className="ml-2 flex-1 text-sm font-bold text-gray-900">
                  {t('activeWork.customerSaysPaid', { amount: Number(job.estimated_amount).toLocaleString() })}
                </Text>
              </View>
              {Number(job.materials_amount) > 0 ? (
                <Text className="mb-2 text-xs text-gray-500">
                  {t('activeWork.priceBreakdown', { materials: Number(job.materials_amount).toLocaleString() })}
                </Text>
              ) : null}
              <Pressable
                onPress={handleConfirmPayment}
                disabled={confirmPayment.isPending}
                className="mt-2 rounded-full bg-brand-500 py-3 shadow-md shadow-brand-700 active:opacity-80 disabled:opacity-50"
              >
                <Text className="text-center text-base font-bold text-white">{t('activeWork.confirmPaymentReceived')}</Text>
              </Pressable>
              <Pressable onPress={handleDisputePayment} className="mt-2 py-1">
                <Text className="text-center text-xs text-gray-500 underline">{t('activeWork.didntReceiveIt')}</Text>
              </Pressable>
            </View>
          ) : null}

          {job.payment_status === 'disputed' ? (
            <View className="flex-row items-center rounded-2xl bg-amber-50 px-4 py-3">
              <Ionicons name="alert-circle" size={20} color="#d97706" />
              <Text className="ml-2 flex-1 text-sm font-medium text-amber-700">{t('activeWork.paymentDisputed')}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Horizontal milestone tracker: filled check = done, ringed dot = current, empty = still to come. */
function ProgressStepper({ labels, activeStep }: { labels: string[]; activeStep: number }) {
  return (
    <View className="mt-4 flex-row">
      {labels.map((label, i) => {
        const isDone = i < activeStep;
        const isCurrent = i === activeStep;
        return (
          <View key={label} className="flex-1 items-center">
            <View className="w-full flex-row items-center">
              <View className={`h-0.5 flex-1 ${i === 0 ? 'bg-transparent' : i <= activeStep ? 'bg-brand-500' : 'bg-gray-200'}`} />
              <View
                className={`h-7 w-7 items-center justify-center rounded-full ${
                  isDone ? 'bg-brand-500' : isCurrent ? 'border-2 border-brand-500 bg-white' : 'border-2 border-gray-200 bg-white'
                }`}
              >
                {isDone ? <Ionicons name="checkmark" size={16} color="#ffffff" /> : null}
                {isCurrent ? <View className="h-2.5 w-2.5 rounded-full bg-brand-500" /> : null}
              </View>
              <View
                className={`h-0.5 flex-1 ${i === labels.length - 1 ? 'bg-transparent' : i < activeStep ? 'bg-brand-500' : 'bg-gray-200'}`}
              />
            </View>
            <Text
              className={`mt-1.5 px-0.5 text-center text-[11px] ${
                isCurrent ? 'font-bold text-gray-900' : isDone ? 'font-medium text-gray-500' : 'text-gray-400'
              }`}
              numberOfLines={2}
            >
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
