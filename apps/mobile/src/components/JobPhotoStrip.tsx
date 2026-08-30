import { Image, View } from 'react-native';

/**
 * Shows a job's photo(s) as a small thumbnail row. Falls back to the single
 * photo_url for jobs created before multi-photo support existed.
 */
export function JobPhotoStrip({
  photoUrls,
  photoUrl,
  size = 56,
}: {
  photoUrls?: string[] | null;
  photoUrl?: string | null;
  size?: number;
}) {
  const urls = photoUrls?.length ? photoUrls : photoUrl ? [photoUrl] : [];
  if (urls.length === 0) return null;

  return (
    <View className="mr-3 flex-row">
      {urls.slice(0, 3).map((url, index) => (
        <Image
          key={url}
          source={{ uri: url }}
          style={{
            width: size,
            height: size,
            borderRadius: 12,
            backgroundColor: '#e5e7eb',
            marginLeft: index === 0 ? 0 : -size * 0.35,
            borderWidth: index === 0 ? 0 : 2,
            borderColor: '#ffffff',
          }}
        />
      ))}
    </View>
  );
}
