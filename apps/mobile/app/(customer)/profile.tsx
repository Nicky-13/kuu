import { Ionicons } from '@expo/vector-icons';
import type { SavedAddress } from '@revo-fix/shared';
import { SUPPORT_CONTACT } from '@revo-fix/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { alert } from '../../src/lib/alert';
import { AvatarPicker } from '../../src/components/AvatarPicker';
import { DeleteAccountSection } from '../../src/components/DeleteAccountSection';
import { LanguageSwitch } from '../../src/components/LanguageSwitch';
import { Text, TextInput } from '../../src/components/LocalizedText';
import { useAuth } from '../../src/hooks/useAuth';
import { useLocale } from '../../src/hooks/useLocale';
import { useUpdateProfile } from '../../src/hooks/useProfile';
import { useAddSavedAddress, useDeleteSavedAddress, useSavedAddresses } from '../../src/hooks/useSavedAddresses';
import { useSupportContact } from '../../src/hooks/useSupportContact';

export default function Profile() {
  const { profile, phoneNumber, signOut } = useAuth();
  const { t } = useLocale();
  const { callSupport, emailSupport } = useSupportContact();
  const { data: savedAddresses, isLoading } = useSavedAddresses();
  const addAddress = useAddSavedAddress();
  const deleteAddress = useDeleteSavedAddress();

  const [showAddForm, setShowAddForm] = useState(false);
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState('');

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

  const handleSaveAddress = () => {
    if (!label.trim() || !address.trim()) return;
    addAddress.mutate(
      { label: label.trim(), address: address.trim() },
      {
        onSuccess: () => {
          setLabel('');
          setAddress('');
          setShowAddForm(false);
        },
        onError: (error) => alert(t('profile.couldNotSaveAddress'), error.message),
      }
    );
  };

  const handleDeleteAddress = (item: SavedAddress) => {
    alert(t('profile.deleteAddressTitle'), t('profile.deleteAddressMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('profile.delete'),
        style: 'destructive',
        onPress: () =>
          deleteAddress.mutate(item.id, {
            onError: (error) => alert(t('profile.couldNotDeleteAddress'), error.message),
          }),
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

      <Section title={t('profile.savedLocations')}>
        {!isLoading && savedAddresses?.length === 0 && !showAddForm ? (
          <Text className="py-3 text-sm text-gray-400">{t('profile.noSavedAddresses')}</Text>
        ) : null}

        {savedAddresses?.map((item: SavedAddress) => (
          <View key={item.id} className="flex-row items-center justify-between border-b border-gray-100 py-3">
            <View className="flex-1 pr-2">
              <Text className="text-base font-medium text-gray-900">{item.label}</Text>
              <Text className="text-sm text-gray-500" numberOfLines={1}>
                {item.address}
              </Text>
            </View>
            <Pressable onPress={() => handleDeleteAddress(item)} className="p-1">
              <Ionicons name="trash-outline" size={18} color="#9ca3af" />
            </Pressable>
          </View>
        ))}

        {showAddForm ? (
          <View className="py-3">
            <TextInput
              value={label}
              onChangeText={setLabel}
              placeholder={t('profile.addressLabelPlaceholder')}
              className="mb-2 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-base"
            />
            <TextInput
              value={address}
              onChangeText={setAddress}
              placeholder={t('profile.addressValuePlaceholder')}
              className="mb-2 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-base"
            />
            <View className="flex-row gap-2">
              <Pressable
                onPress={handleSaveAddress}
                disabled={addAddress.isPending}
                className="flex-1 rounded-xl bg-brand-500 py-2.5 active:opacity-80 disabled:opacity-50"
              >
                <Text className="text-center text-sm font-semibold text-white">
                  {addAddress.isPending ? t('profile.saving') : t('profile.save')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setShowAddForm(false);
                  setLabel('');
                  setAddress('');
                }}
                className="flex-1 rounded-xl border border-gray-200 bg-white py-2.5 active:opacity-80"
              >
                <Text className="text-center text-sm font-semibold text-gray-700">{t('common.cancel')}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <Pressable
            onPress={() => setShowAddForm(true)}
            className="flex-row items-center justify-between py-3 active:opacity-70"
          >
            <View className="flex-row items-center">
              <Ionicons name="add-circle-outline" size={20} color="#1d5aa8" />
              <Text className="ml-2 text-base text-brand-600">{t('profile.addSavedAddress')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
          </Pressable>
        )}
      </Section>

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
  const { profile, phoneNumber } = useAuth();
  const { t } = useLocale();
  const [isEditing, setIsEditing] = useState(false);
  const [fullName, setFullName] = useState('');
  const updateProfile = useUpdateProfile();

  const startEditing = () => {
    setFullName(profile?.full_name ?? '');
    setIsEditing(true);
  };

  const handleSave = () => {
    if (!fullName.trim()) {
      alert(t('profile.couldNotUpdateProfile'), t('validation.fullNameRequired'));
      return;
    }
    updateProfile.mutate(
      { fullName: fullName.trim() },
      {
        onSuccess: () => setIsEditing(false),
        onError: (error) => alert(t('profile.couldNotUpdateProfile'), error.message),
      }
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
          <TextInput
            value={fullName}
            onChangeText={setFullName}
            placeholder={t('profile.fullNamePlaceholder')}
            className="mb-2 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-base"
          />
          <View className="flex-row gap-2">
            <Pressable
              onPress={handleSave}
              disabled={updateProfile.isPending}
              className="flex-1 rounded-xl bg-brand-500 py-2.5 active:opacity-80 disabled:opacity-50"
            >
              <Text className="text-center text-sm font-semibold text-white">
                {updateProfile.isPending ? t('profile.saving') : t('profile.save')}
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
        </>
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
