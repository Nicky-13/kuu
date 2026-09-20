import { Image, View } from 'react-native';
import { Text } from './LocalizedText';

/** Round profile photo, falling back to the person's initial on a tinted disc. */
export function Avatar({
  uri,
  name,
  size = 44,
  bg = '#d6e6f7',
  fg = '#12386c',
}: {
  uri?: string | null;
  name?: string | null;
  size?: number;
  bg?: string;
  fg?: string;
}) {
  if (uri) {
    return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg }} />;
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: size * 0.4, fontWeight: '700', color: fg }}>
        {(name ?? '?').trim().charAt(0).toUpperCase() || '?'}
      </Text>
    </View>
  );
}
