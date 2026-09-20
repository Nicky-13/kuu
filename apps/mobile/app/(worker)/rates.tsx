import { Ionicons } from '@expo/vector-icons';
import {
  MANDALAY_TOWNSHIPS,
  SERVICE_CATEGORIES,
  type MandalayTownship,
  type ServiceCategoryId,
  type TechnicianService,
  type ZoneTier,
} from '@revo-fix/shared';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { useAuth } from '../../src/hooks/useAuth';
import { useLocale } from '../../src/hooks/useLocale';
import {
  useCreateService,
  useDeleteService,
  useMyServices,
  useUpdateHomeTownship,
  useUpdateService,
} from '../../src/hooks/useTechnicianServices';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/** Returns the date price increases unlock, or null if there's no active lock. */
function lockedUntil(service: TechnicianService): Date | null {
  const unlockAt = new Date(new Date(service.rate_last_updated_at).getTime() + THIRTY_DAYS_MS);
  return unlockAt > new Date() ? unlockAt : null;
}

interface ServiceFormState {
  id: string | null;
  categories: ServiceCategoryId[];
  title: string;
  description: string;
  price: string;
}

const EMPTY_FORM: ServiceFormState = { id: null, categories: [], title: '', description: '', price: '' };

export default function ManageRates() {
  const { t } = useLocale();
  const { data: services, isLoading } = useMyServices();

  const diagnosticFees = (services ?? []).filter((s: TechnicianService) => s.is_diagnostic_fee);
  const regularServices = (services ?? []).filter((s: TechnicianService) => !s.is_diagnostic_fee);

  return (
    <ScrollView className="flex-1 bg-cream px-5 pt-16" contentContainerStyle={{ paddingBottom: 40 }}>
      <Text className="text-2xl font-bold text-gray-900">{t('rates.title')}</Text>
      <Text className="mb-4 text-sm text-gray-500">{t('rates.subtitle')}</Text>

      <HomeTownshipSection />

      <View className="h-4" />

      <DiagnosticFeeSection diagnosticFees={diagnosticFees} />

      <View className="mt-6 flex-row items-center justify-between">
        <Text className="text-sm font-semibold uppercase tracking-wide text-gray-400">{t('rates.myServices')}</Text>
      </View>

      {!isLoading && regularServices.length === 0 ? (
        <Text className="mt-3 py-3 text-sm text-gray-400">{t('rates.noServicesYet')}</Text>
      ) : null}

      <View className="mt-2">
        {regularServices.map((service: TechnicianService) => (
          <ServiceCard key={service.id} service={service} />
        ))}
      </View>

      <AddServiceForm />
    </ScrollView>
  );
}

function HomeTownshipSection() {
  const { t } = useLocale();
  const { workerProfile } = useAuth();
  const updateHomeTownship = useUpdateHomeTownship();

  return (
    <View className="rounded-3xl bg-white shadow-sm shadow-gray-300 p-4">
      <Text className="text-sm font-semibold text-gray-900">{t('rates.homeTownship')}</Text>
      <Text className="mb-3 mt-1 text-xs text-gray-500">{t('rates.homeTownshipExplain')}</Text>
      <View className="flex-row flex-wrap gap-2">
        {MANDALAY_TOWNSHIPS.map((township) => {
          const isSelected = workerProfile?.home_township === township.id;
          return (
            <Pressable
              key={township.id}
              disabled={updateHomeTownship.isPending}
              onPress={() =>
                updateHomeTownship.mutate(township.id as MandalayTownship, {
                  onError: (error) => alert(t('rates.couldNotSaveTownship'), error.message),
                })
              }
              className={`rounded-full border px-3 py-2 ${
                isSelected ? 'border-brand-500 bg-brand-500' : 'border-gray-200 bg-white'
              }`}
            >
              <Text className={`text-xs ${isSelected ? 'font-semibold text-white' : 'text-gray-700'}`}>
                {t(`township.${township.id}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function DiagnosticFeeSection({ diagnosticFees }: { diagnosticFees: TechnicianService[] }) {
  const { t } = useLocale();
  return (
    <View className="rounded-3xl bg-white shadow-sm shadow-gray-300 p-4">
      <Text className="text-sm font-semibold text-gray-900">{t('rates.diagnosticFeeSection')}</Text>
      <Text className="mb-3 mt-1 text-xs text-gray-500">{t('rates.diagnosticFeeExplain')}</Text>

      <DiagnosticFeeInput
        zoneTier="same_township"
        label={t('rates.sameTownship')}
        existing={diagnosticFees.find((s) => s.zone_tier === 'same_township') ?? null}
      />
      <View className="h-3" />
      <DiagnosticFeeInput
        zoneTier="other_township"
        label={t('rates.otherTownship')}
        existing={diagnosticFees.find((s) => s.zone_tier === 'other_township') ?? null}
      />
    </View>
  );
}

function DiagnosticFeeInput({
  zoneTier,
  label,
  existing,
}: {
  zoneTier: ZoneTier;
  label: string;
  existing: TechnicianService | null;
}) {
  const { t } = useLocale();
  const [price, setPrice] = useState(existing ? String(existing.price) : '');
  const createService = useCreateService();
  const updateService = useUpdateService();
  const isPending = createService.isPending || updateService.isPending;
  const lockDate = existing ? lockedUntil(existing) : null;

  const handleSave = () => {
    const amount = Number(price);
    if (!price.trim() || !Number.isFinite(amount) || amount < 0) return;

    if (existing) {
      if (amount > Number(existing.price) && lockDate) {
        alert(t('rates.priceLockedTitle'), t('rates.priceLockedMessage', { date: lockDate.toLocaleDateString() }));
        return;
      }
      updateService.mutate(
        { id: existing.id, price: amount },
        { onError: (error) => alert(t('rates.couldNotSaveFee'), error.message) }
      );
    } else {
      createService.mutate(
        [{ is_diagnostic_fee: true, zone_tier: zoneTier, title: label, price: amount }],
        { onError: (error) => alert(t('rates.couldNotSaveFee'), error.message) }
      );
    }
  };

  return (
    <View>
      <Text className="mb-1 text-xs font-medium text-gray-500">{label}</Text>
      <View className="flex-row items-center gap-2">
        <TextInput
          value={price}
          onChangeText={setPrice}
          keyboardType="number-pad"
          placeholder={t('rates.feePlaceholder')}
          className="flex-1 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-base"
        />
        <Pressable
          onPress={handleSave}
          disabled={isPending}
          className="rounded-xl bg-brand-500 px-4 py-2.5 active:opacity-80 disabled:opacity-50"
        >
          <Text className="text-sm font-semibold text-white">{isPending ? t('rates.savingFee') : t('rates.saveFee')}</Text>
        </Pressable>
      </View>
      {lockDate ? (
        <Text className="mt-1 text-xs text-amber-600">{t('rates.lockedUntil', { date: lockDate.toLocaleDateString() })}</Text>
      ) : null}
    </View>
  );
}

function ServiceCard({ service }: { service: TechnicianService }) {
  const { t } = useLocale();
  const [isEditing, setIsEditing] = useState(false);
  const updateService = useUpdateService();
  const deleteService = useDeleteService();
  const lockDate = lockedUntil(service);

  const handleToggleActive = () => {
    updateService.mutate(
      { id: service.id, is_active: !service.is_active },
      { onError: (error) => alert(t('rates.couldNotSaveService'), error.message) }
    );
  };

  const handleDelete = () => {
    alert(t('rates.deleteServiceTitle'), t('rates.deleteServiceMessage'), [
      { text: t('rates.cancel'), style: 'cancel' },
      {
        text: t('rates.delete'),
        style: 'destructive',
        onPress: () =>
          deleteService.mutate(service.id, {
            onError: (error) => alert(t('rates.couldNotDeleteService'), error.message),
          }),
      },
    ]);
  };

  if (isEditing) {
    return <ServiceForm initial={service} onDone={() => setIsEditing(false)} />;
  }

  return (
    <View className="mb-3 rounded-3xl bg-white shadow-sm shadow-gray-300 p-4">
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
          {lockDate ? (
            <Text className="mt-1 text-xs text-amber-600">{t('rates.lockedUntil', { date: lockDate.toLocaleDateString() })}</Text>
          ) : null}
        </View>
        <View className="items-end">
          <Pressable
            onPress={handleToggleActive}
            className={`rounded-full px-3 py-1 ${service.is_active ? 'bg-brand-100' : 'bg-gray-200'}`}
          >
            <Text className={`text-xs font-semibold ${service.is_active ? 'text-brand-700' : 'text-gray-500'}`}>
              {service.is_active ? t('rates.active') : t('rates.inactive')}
            </Text>
          </Pressable>
          <View className="mt-3 flex-row gap-3">
            <Pressable onPress={() => setIsEditing(true)}>
              <Ionicons name="pencil-outline" size={18} color="#6b7280" />
            </Pressable>
            <Pressable onPress={handleDelete}>
              <Ionicons name="trash-outline" size={18} color="#9ca3af" />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

function AddServiceForm() {
  const { t } = useLocale();
  const [isAdding, setIsAdding] = useState(false);

  if (!isAdding) {
    return (
      <Pressable
        onPress={() => setIsAdding(true)}
        className="mt-2 flex-row items-center justify-center rounded-xl border border-dashed border-gray-300 py-3 active:opacity-70"
      >
        <Ionicons name="add-circle-outline" size={20} color="#1d5aa8" />
        <Text className="ml-2 text-base font-medium text-brand-600">{t('rates.addService')}</Text>
      </Pressable>
    );
  }

  return <ServiceForm initial={null} onDone={() => setIsAdding(false)} />;
}

function ServiceForm({ initial, onDone }: { initial: TechnicianService | null; onDone: () => void }) {
  const { t } = useLocale();
  const [form, setForm] = useState<ServiceFormState>(
    initial
      ? {
          id: initial.id,
          categories: initial.category ? [initial.category as ServiceCategoryId] : [],
          title: initial.title,
          description: initial.description ?? '',
          price: String(initial.price),
        }
      : EMPTY_FORM
  );
  const createService = useCreateService();
  const updateService = useUpdateService();
  const isPending = createService.isPending || updateService.isPending;
  const lockDate = initial ? lockedUntil(initial) : null;

  const handleSave = () => {
    const amount = Number(form.price);
    if (!form.title.trim() || !Number.isFinite(amount) || amount < 0) {
      alert(t('rates.couldNotSaveService'), t('rates.enterTitleAndPrice'));
      return;
    }
    if (form.categories.length === 0) {
      alert(t('rates.couldNotSaveService'), t('rates.selectCategory'));
      return;
    }

    if (initial) {
      if (amount > Number(initial.price) && lockDate) {
        alert(t('rates.priceLockedTitle'), t('rates.priceLockedMessage', { date: lockDate.toLocaleDateString() }));
        return;
      }
      updateService.mutate(
        {
          id: initial.id,
          category: form.categories[0],
          title: form.title.trim(),
          description: form.description.trim() || null,
          price: amount,
        },
        {
          onSuccess: onDone,
          onError: (error) => alert(t('rates.couldNotSaveService'), error.message),
        }
      );
    } else {
      createService.mutate(
        form.categories.map((category) => ({
          category,
          title: form.title.trim(),
          description: form.description.trim() || undefined,
          price: amount,
        })),
        {
          onSuccess: onDone,
          onError: (error) => alert(t('rates.couldNotSaveService'), error.message),
        }
      );
    }
  };

  return (
    <View className="mt-2 rounded-2xl border border-gray-200 bg-white p-4">
      <Text className="mb-2 text-sm font-semibold text-gray-900">
        {initial ? t('rates.editService') : t('rates.addService')}
      </Text>

      <Text className="mb-1 text-xs font-medium text-gray-500">{t('rates.serviceCategory')}</Text>
      {!initial ? <Text className="mb-2 text-xs text-gray-400">{t('rates.selectCategoriesHint')}</Text> : null}
      <View className="mb-3 flex-row flex-wrap gap-2">
        {SERVICE_CATEGORIES.map((cat) => {
          const isSelected = form.categories.includes(cat.id);
          return (
            <Pressable
              key={cat.id}
              onPress={() =>
                setForm((f) => ({
                  ...f,
                  // An existing service is one row = one category, so editing swaps it;
                  // adding can pick several and creates one service per category.
                  categories: initial
                    ? [cat.id]
                    : f.categories.includes(cat.id)
                      ? f.categories.filter((c) => c !== cat.id)
                      : [...f.categories, cat.id],
                }))
              }
              className={`rounded-full border px-3 py-2 ${
                isSelected ? 'border-brand-500 bg-brand-500' : 'border-gray-200 bg-white'
              }`}
            >
              <Text className={`text-sm ${isSelected ? 'font-semibold text-white' : 'text-gray-700'}`}>
                {t(`serviceCategory.${cat.id}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text className="mb-1 text-xs font-medium text-gray-500">{t('rates.serviceTitle')}</Text>
      <TextInput
        value={form.title}
        onChangeText={(v) => setForm((f) => ({ ...f, title: v }))}
        placeholder={t('rates.serviceTitlePlaceholder')}
        className="mb-3 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-base"
      />

      <Text className="mb-1 text-xs font-medium text-gray-500">{t('rates.serviceDescription')}</Text>
      <TextInput
        value={form.description}
        onChangeText={(v) => setForm((f) => ({ ...f, description: v }))}
        placeholder={t('rates.serviceDescriptionPlaceholder')}
        className="mb-3 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-base"
      />

      <Text className="mb-1 text-xs font-medium text-gray-500">{t('rates.servicePrice')}</Text>
      <TextInput
        value={form.price}
        onChangeText={(v) => setForm((f) => ({ ...f, price: v }))}
        keyboardType="number-pad"
        placeholder={t('rates.servicePricePlaceholder')}
        className="mb-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-base"
      />
      {lockDate ? (
        <Text className="mb-2 text-xs text-amber-600">{t('rates.lockedUntil', { date: lockDate.toLocaleDateString() })}</Text>
      ) : null}

      <View className="mt-2 flex-row gap-2">
        <Pressable
          onPress={handleSave}
          disabled={isPending}
          className="flex-1 rounded-xl bg-brand-500 py-2.5 active:opacity-80 disabled:opacity-50"
        >
          <Text className="text-center text-sm font-semibold text-white">
            {isPending ? t('rates.saving') : t('rates.save')}
          </Text>
        </Pressable>
        <Pressable onPress={onDone} className="flex-1 rounded-xl border border-gray-200 bg-white py-2.5 active:opacity-80">
          <Text className="text-center text-sm font-semibold text-gray-700">{t('rates.cancel')}</Text>
        </Pressable>
      </View>
    </View>
  );
}
