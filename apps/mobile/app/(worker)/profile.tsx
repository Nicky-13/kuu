import { Ionicons } from '@expo/vector-icons';
import { SERVICE_CATEGORIES, SUPPORT_CONTACT, submitNrcSchema, type ServiceCategoryId } from '@revo-fix/shared';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { AvatarPicker } from '../../src/components/AvatarPicker';
import { DeleteAccountSection } from '../../src/components/DeleteAccountSection';
import { LanguageSwitch } from '../../src/components/LanguageSwitch';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { useAuth } from '../../src/hooks/useAuth';
import { useLocale } from '../../src/hooks/useLocale';
import { useUpdateProfile, useUpdateWorkerProfile } from '../../src/hooks/useProfile';
import { useSupportContact } from '../../src/hooks/useSupportContact';
import { useMyNrcVerification, useNrcPhotoSignedUrl, useSubmitNrc } from '../../src/hooks/useWorkerVerification';

export default function WorkerProfile() {
  const { profile, phoneNumber, workerProfile, signOut } = useAuth();
  const { t } = useLocale();
  const { callSupport, emailSupport } = useSupportContact();

  const handleSignOut = () => {
    alert(t('common.signOutConfirmTitle'), t('common.signOutConfirmMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.signOut'),
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/(auth)/sign-in');
        },
      },
    ]);
  };

  return (
    <ScrollView className="flex-1 bg-cream" contentContainerStyle={{ padding: 20, paddingTop: 60 }}>
      <View className="mb-6 items-center">
        <AvatarPicker avatarUrl={profile?.avatar_url} fallbackLetter={(profile?.full_name ?? '?').charAt(0).toUpperCase()} />
        <Text className="mt-3 text-xl font-bold text-gray-900">{profile?.full_name ?? t('common.loading')}</Text>
        <Text className="text-sm text-gray-500">{phoneNumber}</Text>
      </View>

      <AccountSection />

      <NrcVerificationSection />

      <Section title={t('common.language')}>
        <View className="py-3">
          <LanguageSwitch />
        </View>
      </Section>

      <Section title={t('profile.support')}>
        <Pressable onPress={callSupport} className="flex-row items-center justify-between py-3 active:opacity-70">
          <Row icon="call-outline" label={t('profile.callSupport')} value={SUPPORT_CONTACT.phone} bare />
        </Pressable>
        <Pressable onPress={emailSupport} className="flex-row items-center justify-between py-3 active:opacity-70">
          <Row icon="mail-outline" label={t('profile.emailSupport')} value={SUPPORT_CONTACT.email} bare />
        </Pressable>
        <Pressable
          onPress={() => router.push('/feedback')}
          className="flex-row items-center justify-between py-3 active:opacity-70"
        >
          <View className="flex-1 flex-row items-center">
            <Ionicons name="chatbox-ellipses-outline" size={18} color="#6b7280" />
            <View className="ml-2 flex-1">
              <Text className="text-base text-gray-700">{t('profile.feedbackLink')}</Text>
              <Text className="text-xs text-gray-400">{t('profile.feedbackLinkSubtitle')}</Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={16} color="#9ca3af" />
        </Pressable>
      </Section>

      <Pressable
        onPress={handleSignOut}
        className="mt-6 rounded-xl border border-red-200 bg-red-50 py-3 active:opacity-80"
      >
        <Text className="text-center text-base font-semibold text-red-600">{t('common.signOut')}</Text>
      </Pressable>

      <DeleteAccountSection />
    </ScrollView>
  );
}

function AccountSection() {
  const { profile, phoneNumber, workerProfile } = useAuth();
  const { t } = useLocale();
  const [isEditing, setIsEditing] = useState(false);
  const [fullName, setFullName] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const updateProfile = useUpdateProfile();
  const updateWorkerProfile = useUpdateWorkerProfile();
  const isPending = updateProfile.isPending || updateWorkerProfile.isPending;

  const startEditing = () => {
    setFullName(profile?.full_name ?? '');
    setSkills(workerProfile?.skills ?? []);
    setIsEditing(true);
  };

  const toggleSkill = (id: string) => {
    setSkills((current) => (current.includes(id) ? current.filter((s) => s !== id) : [...current, id]));
  };

  const handleSave = () => {
    if (!fullName.trim()) {
      alert(t('profile.couldNotUpdateProfile'), t('validation.fullNameRequired'));
      return;
    }
    if (skills.length === 0) {
      alert(t('profile.couldNotUpdateProfile'), t('validation.skillsRequired'));
      return;
    }
    updateProfile.mutate(
      { fullName: fullName.trim() },
      { onError: (error) => alert(t('profile.couldNotUpdateProfile'), error.message) }
    );
    updateWorkerProfile.mutate(
      { skills },
      {
        onSuccess: () => setIsEditing(false),
        onError: (error) => alert(t('profile.couldNotUpdateProfile'), error.message),
      }
    );
  };

  const toggleAvailability = () => {
    updateWorkerProfile.mutate(
      { isAvailable: !workerProfile?.is_available },
      { onError: (error) => alert(t('profile.couldNotUpdateProfile'), error.message) }
    );
  };

  return (
    <Section
      title={t('profile.account')}
      action={
        !isEditing ? (
          <Pressable onPress={startEditing} className="flex-row items-center py-1">
            <Ionicons name="pencil-outline" size={14} color="#1d5aa8" />
            <Text className="ml-1 text-xs font-semibold text-brand-600">{t('profile.editButton')}</Text>
          </Pressable>
        ) : null
      }
    >
      {isEditing ? (
        <View className="py-3">
          <Text className="mb-1 text-xs font-medium text-gray-500">{t('profile.fullName')}</Text>
          <TextInput
            value={fullName}
            onChangeText={setFullName}
            placeholder={t('profile.fullNamePlaceholder')}
            className="mb-3 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-base"
          />

          <Text className="mb-1 text-xs font-medium text-gray-500">{t('auth.skills')}</Text>
          <View className="mb-3 flex-row flex-wrap gap-2">
            {SERVICE_CATEGORIES.map((cat) => {
              const isSelected = skills.includes(cat.id);
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => toggleSkill(cat.id)}
                  className={`rounded-full border px-3 py-2 ${
                    isSelected ? 'border-brand-500 bg-brand-500' : 'border-gray-200 bg-white'
                  }`}
                >
                  <Text className={`text-sm ${isSelected ? 'font-semibold text-white' : 'text-gray-700'}`}>
                    {t(`serviceCategory.${cat.id as ServiceCategoryId}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View className="flex-row gap-2">
            <Pressable
              onPress={handleSave}
              disabled={isPending}
              className="flex-1 rounded-xl bg-brand-500 py-2.5 active:opacity-80 disabled:opacity-50"
            >
              <Text className="text-center text-sm font-semibold text-white">
                {isPending ? t('profile.saving') : t('profile.save')}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setIsEditing(false)}
              className="flex-1 rounded-xl border border-gray-200 bg-white py-2.5 active:opacity-80"
            >
              <Text className="text-center text-sm font-semibold text-gray-700">{t('common.cancel')}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <>
          <Row icon="person-outline" label={t('profile.fullName')} value={profile?.full_name ?? '—'} />
          <Row icon="call-outline" label={t('profile.phoneNumber')} value={phoneNumber ?? '—'} />
          <View className="flex-row items-start justify-between py-3">
            <View className="flex-1 pr-2">
              <View className="flex-row items-center">
                <Ionicons name="construct-outline" size={18} color="#6b7280" />
                <Text className="ml-2 text-base text-gray-700">{t('auth.skills')}</Text>
              </View>
              <View className="ml-6 mt-2 flex-row flex-wrap gap-1">
                {(workerProfile?.skills ?? []).map((skillId) => (
                  <View key={skillId} className="rounded-full bg-brand-100 px-2 py-0.5">
                    <Text className="text-xs font-medium text-brand-700">
                      {t(`serviceCategory.${skillId as ServiceCategoryId}`)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        </>
      )}

      <Pressable onPress={toggleAvailability} disabled={updateWorkerProfile.isPending} className="py-3">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center">
            <Ionicons name="checkmark-circle-outline" size={18} color="#6b7280" />
            <Text className="ml-2 text-base text-gray-700">
              {workerProfile?.is_available ? t('profile.availableForJobs') : t('profile.notAcceptingJobs')}
            </Text>
          </View>
          <View className={`h-6 w-10 rounded-full ${workerProfile?.is_available ? 'bg-brand-500' : 'bg-gray-300'}`}>
            <View
              className={`m-0.5 h-5 w-5 rounded-full bg-white ${workerProfile?.is_available ? 'ml-auto' : ''}`}
            />
          </View>
        </View>
      </Pressable>

      <View className="py-3">
        <View className="flex-row items-center">
          <Ionicons name="shield-checkmark-outline" size={18} color="#6b7280" />
          <Text className="ml-2 text-base text-gray-700">{t('profile.verificationStatus')}</Text>
        </View>
        <View
          className={`ml-6 mt-2 self-start rounded-full px-3 py-1.5 ${
            workerProfile?.is_verified ? 'bg-brand-100' : 'bg-amber-100'
          }`}
        >
          <Text className={`text-xs font-semibold ${workerProfile?.is_verified ? 'text-brand-700' : 'text-amber-700'}`}>
            {workerProfile?.is_verified ? t('profile.verified') : t('profile.pendingVerification')}
          </Text>
        </View>
      </View>
    </Section>
  );
}

function NrcVerificationSection() {
  const { t } = useLocale();
  const { data: verification, isLoading } = useMyNrcVerification();
  const { data: signedPhotoUrl } = useNrcPhotoSignedUrl(verification?.nrc_photo_path);
  const submitNrc = useSubmitNrc();

  const [isEditing, setIsEditing] = useState(false);
  const [nrcNumber, setNrcNumber] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const startEditing = () => {
    setNrcNumber(verification?.nrc_number ?? '');
    setPhotoUri(null);
    setErrors({});
    setIsEditing(true);
  };

  const pickPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      alert(t('newJob.permissionNeededTitle'), t('newJob.permissionNeededMessage'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.7, allowsEditing: true });
    if (result.canceled) return;
    const uri = result.assets[0]?.uri;
    if (uri) setPhotoUri(uri);
  };

  const handleSubmit = () => {
    const result = submitNrcSchema.safeParse({ nrcNumber, photoUri: photoUri ?? undefined });
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) fieldErrors[String(issue.path[0])] = t(`validation.${issue.message}`);
      setErrors(fieldErrors);
      return;
    }
    if (!photoUri && !verification?.nrc_photo_path) {
      setErrors({ photoUri: t('validation.nrcPhotoRequired') });
      return;
    }
    setErrors({});
    submitNrc.mutate(
      { nrcNumber: result.data.nrcNumber, photoUri: photoUri ?? undefined },
      {
        onSuccess: () => setIsEditing(false),
        onError: (error) => alert(t('profile.couldNotSubmitNrc'), error.message),
      }
    );
  };

  if (isLoading) return null;

  const showForm = isEditing || !verification;

  return (
    <Section
      title={t('profile.identityVerification')}
      action={
        !showForm ? (
          <Pressable onPress={startEditing} className="flex-row items-center py-1">
            <Ionicons name="pencil-outline" size={14} color="#1d5aa8" />
            <Text className="ml-1 text-xs font-semibold text-brand-600">{t('profile.editNrc')}</Text>
          </Pressable>
        ) : null
      }
    >
      <Text className="pt-3 text-xs text-gray-500">{t('profile.identityVerificationSubtitle')}</Text>

      {showForm ? (
        <View className="py-3">
          <Text className="mb-1 text-xs font-medium text-gray-500">{t('profile.nrcNumber')}</Text>
          <TextInput
            value={nrcNumber}
            onChangeText={setNrcNumber}
            placeholder={t('profile.nrcNumberPlaceholder')}
            className="mb-1 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-base"
          />
          {errors.nrcNumber ? <Text className="mb-2 text-xs text-red-500">{errors.nrcNumber}</Text> : null}

          <Text className="mb-1 mt-2 text-xs font-medium text-gray-500">{t('profile.nrcPhoto')}</Text>
          <Pressable
            onPress={pickPhoto}
            className="h-32 w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-gray-300 bg-white"
          >
            {photoUri || signedPhotoUrl ? (
              <Image source={{ uri: photoUri ?? signedPhotoUrl }} className="h-full w-full" resizeMode="cover" />
            ) : (
              <View className="items-center">
                <Ionicons name="camera-outline" size={22} color="#9ca3af" />
                <Text className="mt-1 text-xs text-gray-400">{t('profile.addNrcPhoto')}</Text>
              </View>
            )}
          </Pressable>
          {photoUri || signedPhotoUrl ? (
            <Pressable onPress={pickPhoto} className="mt-1 self-start">
              <Text className="text-xs font-semibold text-brand-600">{t('profile.replaceNrcPhoto')}</Text>
            </Pressable>
          ) : null}
          {errors.photoUri ? <Text className="mt-1 text-xs text-red-500">{errors.photoUri}</Text> : null}

          <View className="mt-3 flex-row gap-2">
            <Pressable
              onPress={handleSubmit}
              disabled={submitNrc.isPending}
              className="flex-1 rounded-xl bg-brand-500 py-2.5 active:opacity-80 disabled:opacity-50"
            >
              <Text className="text-center text-sm font-semibold text-white">
                {submitNrc.isPending ? t('profile.submittingNrc') : t('profile.submitNrc')}
              </Text>
            </Pressable>
            {verification ? (
              <Pressable
                onPress={() => setIsEditing(false)}
                className="flex-1 rounded-xl border border-gray-200 bg-white py-2.5 active:opacity-80"
              >
                <Text className="text-center text-sm font-semibold text-gray-700">{t('common.cancel')}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : (
        <View className="flex-row items-center gap-3 py-3">
          <View className="h-16 w-16 overflow-hidden rounded-lg bg-gray-200">
            {signedPhotoUrl ? (
              <Image source={{ uri: signedPhotoUrl }} className="h-full w-full" resizeMode="cover" />
            ) : (
              <View className="h-full w-full items-center justify-center">
                <ActivityIndicator size="small" color="#9ca3af" />
              </View>
            )}
          </View>
          <View className="flex-1">
            <Text className="text-sm text-gray-700">{verification?.nrc_number}</Text>
            <View className="mt-1 self-start rounded-full bg-gray-200 px-2 py-0.5">
              <Text className="text-xs font-medium text-gray-600">{t('profile.nrcSubmitted')}</Text>
            </View>
          </View>
        </View>
      )}
    </Section>
  );
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View className="mb-6">
      <View className="mb-2 flex-row items-center justify-between">
        <Text className="text-sm font-semibold uppercase tracking-wide text-gray-400">{title}</Text>
        {action}
      </View>
      <View className="rounded-3xl bg-white shadow-sm shadow-gray-300 px-4">{children}</View>
    </View>
  );
}

function Row({
  icon,
  label,
  value,
  bare,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  bare?: boolean;
}) {
  return (
    <View className="flex-row items-center justify-between py-3">
      <View className="flex-row items-center">
        <Ionicons name={icon} size={18} color="#6b7280" />
        <Text className="ml-2 text-base text-gray-700">{label}</Text>
      </View>
      {!bare && <Text className="text-sm text-gray-500">{value}</Text>}
    </View>
  );
}
