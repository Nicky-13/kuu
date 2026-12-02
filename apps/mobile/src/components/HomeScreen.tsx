import { Ionicons } from '@expo/vector-icons';
import {
  SERVICE_CATEGORIES,
  type JobStatus,
  type JobWithProfiles,
  type ServiceCategoryId,
  type TechnicianDirectoryEntry,
} from '@revo-fix/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { Avatar } from './Avatar';
import { GuestSignInButton } from './GuestSignInButton';
import { CallIconButton } from './JobContact';
import { LanguageSwitch } from './LanguageSwitch';
import { Text, TextInput } from './LocalizedText';
import { Reveal } from './Reveal';
import { useAuth } from '../hooks/useAuth';
import { useContentWidth } from '../hooks/useContentWidth';
import { useCustomerJobs } from '../hooks/useJobs';
import { useTechnicians } from '../hooks/useDirectory';
import { useLocale } from '../hooks/useLocale';
import { useUnreadJobIds } from '../hooks/useMessages';
import { useSavedAddresses } from '../hooks/useSavedAddresses';
import { useSupportContact } from '../hooks/useSupportContact';
import { SERVICE_CATEGORY_COLORS } from '../lib/categoryColors';
import { JOB_STATUS_PILL } from '../lib/jobStatusColors';

type IconName = keyof typeof Ionicons.glyphMap;

const ACTIVE_STATUSES: JobStatus[] = ['requested', 'assigned', 'on_the_way', 'arrived', 'in_progress'];

/** Categories shown in the collapsed "Book a service" strip before "View all". */
const COLLAPSED_TILE_WIDTH = 92;

export function HomeScreen({ guest = false }: { guest?: boolean }) {
  const { t } = useLocale();
  const { profile } = useAuth();
  const { data: savedAddresses } = useSavedAddresses();
  const { data: allTechnicians } = useTechnicians();
  const technicians = allTechnicians?.slice(0, 8);
  const { data: activeJobs } = useCustomerJobs(ACTIVE_STATUSES);
  const { data: unreadJobIds } = useUnreadJobIds();
  const { callSupport } = useSupportContact();
  const contentWidth = useContentWidth();
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);

  // 8 categories + "Other" = 9 tiles: one row on a desktop-width window.
  const columns = contentWidth >= 1100 ? 9 : contentWidth >= 600 ? 5 : 4;
  const query = search.trim().toLowerCase();
  const filteredCategories = query
    ? SERVICE_CATEGORIES.filter((category) =>
        t(`serviceCategory.${category.id as ServiceCategoryId}`).toLowerCase().includes(query)
      )
    : SERVICE_CATEGORIES;
  const expanded = showAll || !!query;

  const primaryAddress = savedAddresses?.[0];
  const firstName = profile?.full_name?.trim().split(' ')[0];
  const activeJob = activeJobs?.[0];
  const hasUnread = (unreadJobIds?.size ?? 0) > 0;

  // Guests can browse everything here, but booking needs an account — send
  // them through sign-in and back to the booking screen they were headed for.
  const startBooking = (category?: string) => {
    const target = category ? `/job/new?category=${category}` : '/job/new';
    if (guest) router.push({ pathname: '/(auth)/sign-in', params: { redirectTo: target } });
    else router.push(category ? { pathname: '/job/new', params: { category } } : '/job/new');
  };

  return (
    <ScrollView className="flex-1 bg-cream" contentContainerStyle={{ paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
      <View className="px-5 pt-14">
        {guest ? (
          <>
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center">
            <View className="h-10 w-10 items-center justify-center rounded-full bg-brand-500">
              <Ionicons name="construct" size={18} color="#ffffff" />
            </View>
            <Text className="ml-2.5 text-xl font-bold text-brand-700">{t('auth.appName')}</Text>
          </View>
          <View className="flex-row items-center gap-2">
            <LanguageSwitch />
            <GuestSignInButton />
          </View>
        </View>

          </>
        ) : (
          <>
        <View className="flex-row items-center">
          <Pressable onPress={() => router.push('/(customer)/profile')} className="flex-1 flex-row items-center active:opacity-80">
            <View className="h-10 w-10 items-center justify-center rounded-full bg-white shadow-sm shadow-gray-300">
              <Ionicons name="location-sharp" size={18} color="#1d5aa8" />
            </View>
            <View className="ml-2.5 flex-1">
              <View className="flex-row items-center">
                <Text className="text-base font-bold text-gray-900" numberOfLines={1}>
                  {primaryAddress?.label || t('home.locationDefaultCity')}
                </Text>
                <Ionicons name="chevron-down" size={14} color="#6b7280" style={{ marginLeft: 3 }} />
              </View>
              <Text className="text-xs text-gray-500" numberOfLines={1}>
                {primaryAddress?.address || t('home.locationAddPrompt')}
              </Text>
            </View>
          </Pressable>

          <Pressable
            onPress={() => router.push('/(customer)/my-jobs')}
            className="h-11 w-11 items-center justify-center rounded-full bg-white shadow-sm shadow-gray-300 active:opacity-80"
          >
            <Ionicons name="chatbubble-ellipses-outline" size={20} color="#374151" />
            {hasUnread ? (
              <View className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-red-500" />
            ) : null}
          </Pressable>
          <Pressable onPress={() => router.push('/(customer)/profile')} className="ml-2.5 active:opacity-80">
            <View className="rounded-full bg-white p-0.5 shadow-sm shadow-gray-300">
              <Avatar uri={profile?.avatar_url} name={profile?.full_name} size={40} />
            </View>
          </Pressable>
        </View>

          </>
        )}

        <Text className="mt-5 text-sm text-gray-500">
          {t('home.welcome')}
          {!guest && firstName ? `, ${firstName}` : ''}
        </Text>
        <Text className="text-2xl font-bold text-gray-900">{t('home.headline')}</Text>

        <View className="mt-4 flex-row items-center rounded-full bg-white px-4 py-1.5 shadow-sm shadow-gray-300">
          <Ionicons name="search-outline" size={18} color="#9ca3af" />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t('home.searchPlaceholder')}
            className="ml-2 flex-1 py-1.5 text-base"
          />
          {search ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color="#9ca3af" />
            </Pressable>
          ) : null}
        </View>

        {!guest && activeJob ? (
          <Reveal index={0}>
            <ActiveBookingCard job={activeJob} />
          </Reveal>
        ) : null}

        <Reveal index={1}>
          <HeroBanner
            title={t('home.heroTitle')}
            subtitle={t('home.heroSubtitle')}
            cta={t('home.heroBook')}
            onBook={() => startBooking()}
            onCall={callSupport}
          />
        </Reveal>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="-mx-5 mt-4"
          contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}
        >
          <TrustChip icon="shield-checkmark" color="#4f46e5" label={t('home.trustVerified')} />
          <TrustChip icon="flash" color="#ea580c" label={t('home.trustSameDay')} />
          <TrustChip icon="wallet" color="#059669" label={t('home.trustPayAfter')} />
        </ScrollView>

        <SectionHeader
          title={t('home.bookService')}
          action={query ? undefined : expanded ? t('home.showLess') : t('home.viewAll')}
          onAction={() => setShowAll((v) => !v)}
        />
        {query && filteredCategories.length === 0 ? (
          <Text className="mb-3 text-sm text-gray-400">{t('home.noSearchResults')}</Text>
        ) : null}

        {expanded ? (
          <View className="-mx-1 flex-row flex-wrap">
            {filteredCategories.map((category, i) => (
              <Reveal key={category.id} index={i} style={{ width: `${100 / columns}%` }}>
                <View className="p-1">
                  <ServiceTile
                    fill
                    icon={category.icon as IconName}
                    label={t(`serviceCategory.${category.id as ServiceCategoryId}`)}
                    colors={SERVICE_CATEGORY_COLORS[category.id as ServiceCategoryId]}
                    onPress={() => startBooking(category.id)}
                  />
                </View>
              </Reveal>
            ))}
            <Reveal index={filteredCategories.length} style={{ width: `${100 / columns}%` }}>
              <View className="p-1">
                <ServiceTile fill icon="add-circle-outline" label={t('home.other')} muted onPress={() => startBooking()} />
              </View>
            </Reveal>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="-mx-5"
            contentContainerStyle={{ gap: 10, paddingHorizontal: 20, paddingVertical: 4 }}
          >
            {SERVICE_CATEGORIES.map((category, i) => (
              <Reveal key={category.id} index={i}>
                <ServiceTile
                  icon={category.icon as IconName}
                  label={t(`serviceCategory.${category.id as ServiceCategoryId}`)}
                  colors={SERVICE_CATEGORY_COLORS[category.id as ServiceCategoryId]}
                  onPress={() => startBooking(category.id)}
                />
              </Reveal>
            ))}
          </ScrollView>
        )}

        {technicians && technicians.length > 0 ? (
          <>
            <SectionHeader
              title={t('home.topRated')}
              action={t('home.viewAll')}
              onAction={() => router.push(guest ? '/(guest)/technicians' : '/(customer)/directory')}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="-mx-5"
              contentContainerStyle={{ gap: 12, paddingHorizontal: 20, paddingBottom: 12, paddingTop: 2 }}
            >
              {technicians.map((technician: TechnicianDirectoryEntry, i: number) => (
                <Reveal key={technician.id} index={i}>
                  <TechnicianMiniCard technician={technician} />
                </Reveal>
              ))}
            </ScrollView>
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View className="mb-3 mt-6 flex-row items-center justify-between">
      <Text className="flex-1 pr-3 text-lg font-bold text-gray-900">{title}</Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8} className="active:opacity-70">
          <Text className="text-sm font-semibold text-brand-600">{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function HeroBanner({
  title,
  subtitle,
  cta,
  onBook,
  onCall,
}: {
  title: string;
  subtitle: string;
  cta: string;
  onBook: () => void;
  onCall: () => void;
}) {
  return (
    <View className="mt-4 overflow-hidden rounded-3xl bg-brand-600 p-5 shadow-md shadow-brand-800">
      <View
        style={{ position: 'absolute', right: -50, top: -50, width: 190, height: 190, borderRadius: 95, backgroundColor: '#1d5aa8', opacity: 0.55 }}
      />
      <View
        style={{ position: 'absolute', right: 40, bottom: -70, width: 150, height: 150, borderRadius: 75, backgroundColor: '#0f2c54', opacity: 0.5 }}
      />
      <View className="flex-row items-center">
        <View className="flex-1 pr-3">
          <Text className="text-xl font-bold text-white">{title}</Text>
          <Text className="mt-1 text-xs text-brand-100">{subtitle}</Text>
          <View className="mt-4 flex-row items-center gap-2">
            <Pressable onPress={onBook} className="rounded-full bg-white px-5 py-2 active:opacity-90">
              <Text className="text-sm font-bold text-brand-700">{cta}</Text>
            </Pressable>
            <Pressable onPress={onCall} className="h-10 w-10 items-center justify-center rounded-full bg-white/20 active:opacity-80">
              <Ionicons name="call" size={17} color="#ffffff" />
            </Pressable>
          </View>
        </View>
        <View style={{ width: 96, height: 108 }}>
          <IconBubble style={{ right: 0, top: 0 }} size={62} bg="#fef3c7" fg="#d97706" icon="construct" />
          <IconBubble style={{ left: 0, top: 50 }} size={44} bg="#e0f2fe" fg="#0284c7" icon="water" />
          <IconBubble style={{ right: 8, bottom: 0 }} size={38} bg="#fce7f3" fg="#db2777" icon="flash" />
        </View>
      </View>
    </View>
  );
}

function IconBubble({
  style,
  size,
  bg,
  fg,
  icon,
}: {
  style: { left?: number; right?: number; top?: number; bottom?: number };
  size: number;
  bg: string;
  fg: string;
  icon: IconName;
}) {
  return (
    <View
      style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
        ...style,
      }}
    >
      <Ionicons name={icon} size={size * 0.45} color={fg} />
    </View>
  );
}

function TrustChip({ icon, color, label }: { icon: IconName; color: string; label: string }) {
  return (
    <View className="flex-row items-center rounded-full bg-white px-3.5 py-2 shadow-sm shadow-gray-300">
      <Ionicons name={icon} size={15} color={color} />
      <Text className="ml-1.5 text-xs font-semibold text-gray-700">{label}</Text>
    </View>
  );
}

function ServiceTile({
  icon,
  label,
  colors,
  onPress,
  fill,
  muted,
}: {
  icon: IconName;
  label: string;
  colors?: { bg: string; fg: string };
  onPress: () => void;
  fill?: boolean;
  muted?: boolean;
}) {
  const { locale } = useLocale();
  return (
    <Pressable
      onPress={onPress}
      style={fill ? undefined : { width: COLLAPSED_TILE_WIDTH }}
      className={`items-center rounded-3xl px-1.5 pb-3 pt-4 shadow-sm shadow-gray-300 active:opacity-80 ${
        muted ? 'bg-gray-100' : (colors?.bg ?? 'bg-brand-50')
      }`}
    >
      <View className="h-12 w-12 items-center justify-center rounded-2xl bg-white/80">
        <Ionicons name={icon} size={24} color={muted ? '#9ca3af' : (colors?.fg ?? '#1d5aa8')} />
      </View>
      <View style={{ height: locale === 'my' ? 56 : 38, justifyContent: 'center', marginTop: 4 }}>
        <Text className="text-center text-[11px] font-semibold text-gray-800" numberOfLines={2}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

function ActiveBookingCard({ job }: { job: JobWithProfiles }) {
  const { t } = useLocale();
  const category = SERVICE_CATEGORIES.find((c) => c.id === job.category);
  const colors = SERVICE_CATEGORY_COLORS[job.category as ServiceCategoryId];
  const pill = JOB_STATUS_PILL[job.status];
  const workerName = job.worker?.full_name;

  return (
    <View className="mt-5">
      <Text className="mb-2 text-sm font-bold text-gray-900">{t('home.activeBooking')}</Text>
      <Pressable
        onPress={() => router.push('/(customer)/my-jobs')}
        className="flex-row items-center rounded-3xl bg-white p-3.5 shadow-sm shadow-gray-300 active:opacity-90"
      >
        <View className={`h-12 w-12 items-center justify-center rounded-2xl ${colors?.bg ?? 'bg-brand-50'}`}>
          <Ionicons name={(category?.icon ?? 'construct-outline') as IconName} size={24} color={colors?.fg ?? '#1d5aa8'} />
        </View>
        <View className="ml-3 flex-1">
          <View className="flex-row items-center">
            <Text className="flex-shrink text-base font-semibold text-gray-900" numberOfLines={1}>
              {t(`serviceCategory.${job.category as ServiceCategoryId}`)}
            </Text>
            <View className="ml-2 rounded-full px-2 py-0.5" style={{ backgroundColor: pill.bg }}>
              <Text className="text-[10px] font-bold" style={{ color: pill.fg }}>
                {t(`jobStatus.${job.status}`)}
              </Text>
            </View>
          </View>
          <Text className="mt-0.5 text-xs text-gray-500" numberOfLines={1}>
            {workerName ?? t('home.waitingForTechnician')}
          </Text>
        </View>
        {job.worker_id ? (
          <View className="flex-row items-center gap-2">
            <CallIconButton job={job} />
            <Pressable
              onPress={() => router.push({ pathname: '/chat/[jobId]', params: { jobId: job.id } })}
              className="h-10 w-10 items-center justify-center rounded-full bg-brand-50 active:opacity-80"
            >
              <Ionicons name="chatbubble-ellipses" size={18} color="#1d5aa8" />
            </Pressable>
          </View>
        ) : (
          <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
        )}
      </Pressable>
    </View>
  );
}

function TechnicianMiniCard({ technician }: { technician: TechnicianDirectoryEntry }) {
  const { t } = useLocale();
  const skill = technician.skills[0] as ServiceCategoryId | undefined;
  const colors = skill ? SERVICE_CATEGORY_COLORS[skill] : undefined;

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/technician/[id]', params: { id: technician.id } })}
      style={{ width: 168 }}
      className="overflow-hidden rounded-3xl bg-white shadow-sm shadow-gray-300 active:opacity-90"
    >
      <View className={`h-32 items-center justify-center ${colors?.bg ?? 'bg-brand-50'}`}>
        {technician.profile.avatar_url ? (
          <Image source={{ uri: technician.profile.avatar_url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        ) : (
          <Avatar name={technician.profile.full_name} size={64} bg="#ffffffcc" fg={colors?.fg ?? '#12386c'} />
        )}
        {technician.rating_avg != null ? (
          <View className="absolute right-2 top-2 flex-row items-center rounded-full bg-white px-2 py-0.5 shadow-sm shadow-gray-400">
            <Ionicons name="star" size={11} color="#f59e0b" />
            <Text className="ml-1 text-[11px] font-bold text-gray-800">{Number(technician.rating_avg).toFixed(1)}</Text>
          </View>
        ) : null}
      </View>
      <View className="p-3">
        <Text className="text-sm font-bold text-gray-900" numberOfLines={1}>
          {technician.profile.full_name}
        </Text>
        <Text className="text-xs text-gray-500" numberOfLines={1}>
          {skill ? t(`serviceCategory.${skill}`) : '\u00a0'}
        </Text>
        <View className="mt-2 flex-row items-center justify-between">
          <Text className="flex-1 pr-2 text-[11px] text-gray-400" numberOfLines={1}>
            {t('home.jobsShort', { count: technician.total_jobs ?? 0 })}
          </Text>
          <View className="h-8 w-8 items-center justify-center rounded-full bg-brand-500">
            <Ionicons name="arrow-forward" size={15} color="#ffffff" />
          </View>
        </View>
      </View>
    </Pressable>
  );
}
