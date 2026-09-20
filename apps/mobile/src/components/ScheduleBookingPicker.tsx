import { Ionicons } from '@expo/vector-icons';
import type { BookingWindow } from '@revo-fix/shared';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from './LocalizedText';
import { useLocale } from '../hooks/useLocale';

const WINDOWS: BookingWindow[] = ['morning', 'afternoon', 'evening'];

const WINDOW_ICONS: Record<BookingWindow, keyof typeof Ionicons.glyphMap> = {
  morning: 'sunny-outline',
  afternoon: 'partly-sunny-outline',
  evening: 'moon-outline',
};

function toDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * ASAP vs a future date + time-of-day window — deliberately not an exact
 * timestamp picker (no native date/time picker dependency, and it matches
 * how home-repair scheduling actually works: a window, not a promised
 * minute). scheduledDate/scheduledWindow are always set or unset together.
 */
export function ScheduleBookingPicker({
  scheduledDate,
  scheduledWindow,
  onChange,
}: {
  scheduledDate: string | null;
  scheduledWindow: BookingWindow | null;
  onChange: (date: string | null, window: BookingWindow | null) => void;
}) {
  const { t } = useLocale();
  const isAsap = !scheduledDate;

  const upcomingDays = useMemo(() => {
    const days: { key: string; label: string }[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      days.push({
        key: toDateKey(d),
        label:
          i === 0
            ? t('schedule.today')
            : i === 1
              ? t('schedule.tomorrow')
              : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' }),
      });
    }
    return days;
  }, [t]);

  return (
    <View>
      <View className="flex-row gap-2">
        <Pressable
          onPress={() => onChange(null, null)}
          className={`flex-1 flex-row items-center justify-center rounded-full border py-2.5 ${
            isAsap ? 'border-brand-500 bg-brand-500' : 'border-gray-200 bg-white'
          }`}
        >
          <Ionicons name="flash-outline" size={15} color={isAsap ? '#ffffff' : '#6b7280'} style={{ marginRight: 5 }} />
          <Text className={`text-center text-sm ${isAsap ? 'font-semibold text-white' : 'text-gray-700'}`}>
            {t('schedule.asap')}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => onChange(upcomingDays[1].key, 'morning')}
          className={`flex-1 flex-row items-center justify-center rounded-full border py-2.5 ${
            !isAsap ? 'border-brand-500 bg-brand-500' : 'border-gray-200 bg-white'
          }`}
        >
          <Ionicons name="calendar-outline" size={15} color={!isAsap ? '#ffffff' : '#6b7280'} style={{ marginRight: 5 }} />
          <Text className={`text-center text-sm ${!isAsap ? 'font-semibold text-white' : 'text-gray-700'}`}>
            {t('schedule.scheduleForLater')}
          </Text>
        </Pressable>
      </View>

      {!isAsap ? (
        <>
          <View className="mt-3 flex-row flex-wrap gap-2">
            {upcomingDays.map((day) => {
              const isSelected = scheduledDate === day.key;
              return (
                <Pressable
                  key={day.key}
                  onPress={() => onChange(day.key, scheduledWindow ?? 'morning')}
                  className={`rounded-full border px-3 py-2 ${
                    isSelected ? 'border-brand-500 bg-brand-500' : 'border-gray-200 bg-white'
                  }`}
                >
                  <Text className={`text-xs ${isSelected ? 'font-semibold text-white' : 'text-gray-700'}`}>
                    {day.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View className="mt-2 flex-row gap-2">
            {WINDOWS.map((w) => {
              const isSelected = scheduledWindow === w;
              return (
                <Pressable
                  key={w}
                  onPress={() => onChange(scheduledDate ?? upcomingDays[1].key, w)}
                  className={`flex-1 items-center rounded-2xl border py-2.5 ${
                    isSelected ? 'border-brand-500 bg-brand-500' : 'border-gray-200 bg-white'
                  }`}
                >
                  <Ionicons name={WINDOW_ICONS[w]} size={18} color={isSelected ? '#ffffff' : '#6b7280'} />
                  <Text className={`mt-0.5 text-center text-xs ${isSelected ? 'font-semibold text-white' : 'text-gray-700'}`}>
                    {t(`schedule.window.${w}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
    </View>
  );
}
