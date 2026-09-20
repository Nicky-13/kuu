import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { Text } from './LocalizedText';

/** Small white stat tile: tinted icon disc, bold value, muted label. Shared by the technician profile and the worker job feed. */
export function StatCard({
  icon,
  color,
  value,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  value: string;
  label: string;
}) {
  return (
    <View className="flex-1 items-center rounded-3xl bg-white px-2 py-3.5 shadow-sm shadow-gray-300">
      <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: `${color}1f` }}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <Text className="mt-1.5 text-base font-bold text-gray-900" numberOfLines={1}>
        {value}
      </Text>
      <Text className="text-[11px] text-gray-500" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}
