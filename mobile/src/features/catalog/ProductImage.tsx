import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { colors, spacing } from '../../theme/theme';
import { approvedImageUrl, getImageDataUri } from './product-image';

const cache = new Map<string, string>();
const maxCachedImages = 12;

function cacheImage(url: string, dataUri: string) {
  if (cache.size >= maxCachedImages) {
    const first = cache.keys().next().value;
    if (first !== undefined) {
      cache.delete(first);
    }
  }
  cache.set(url, dataUri);
}

export function ProductImage({ url, name, style }: { url: string | null; name: string; style?: ViewStyle }) {
  const approvedUrl = approvedImageUrl(url);
  const cached = approvedUrl === null ? undefined : cache.get(approvedUrl);
  const [image, setImage] = useState<{ url: string; src: string | null } | null>(null);
  const source = image?.url === approvedUrl ? image.src : cached;
  const pending = approvedUrl !== null && source === undefined;

  useEffect(() => {
    if (approvedUrl === null || cache.has(approvedUrl)) {
      return;
    }
    const request = new AbortController();
    const timer = setTimeout(() => request.abort(), 8000);
    let disposed = false;

    void getImageDataUri(approvedUrl, request.signal)
      .then((src) => {
        if (!disposed) {
          cacheImage(approvedUrl, src);
          setImage({ url: approvedUrl, src });
        }
      })
      .catch(() => {
        if (!disposed) {
          setImage({ url: approvedUrl, src: null });
        }
      })
      .finally(() => clearTimeout(timer));

    return () => {
      disposed = true;
      clearTimeout(timer);
      request.abort();
    };
  }, [approvedUrl]);

  return (
    <View style={[styles.frame, style]}>
      {source ? (
        <Image
          accessibilityLabel={name}
          source={{ uri: source }}
          style={styles.image}
          resizeMode="cover"
          onError={() => {
            if (approvedUrl !== null) {
              cache.delete(approvedUrl);
              setImage({ url: approvedUrl, src: null });
            }
          }}
        />
      ) : pending ? (
        <ActivityIndicator color={colors.muted} accessibilityLabel="Chargement de l’image" />
      ) : (
        <Text style={styles.placeholder}>Image indisponible</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    aspectRatio: 1,
    backgroundColor: colors.neutralSurface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
  placeholder: { color: colors.muted, fontSize: 12, textAlign: 'center', padding: spacing.sm },
});
