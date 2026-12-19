import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton } from '../../components/ActionButton';
import { colors, spacing } from '../../theme/theme';
import type { Category, Product } from './contracts';
import { ProductImage } from './ProductImage';

const money = new Intl.NumberFormat('fr-MA', {
  style: 'currency',
  currency: 'MAD',
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
});

export function formatPrice(value: number) {
  return money.format(value);
}

export function CatalogShell({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.shell}>
      <View style={styles.brandBar}>
        <View style={styles.brandAccent} />
        <Text style={styles.brand} accessibilityLabel="SecureTech">SECURETECH</Text>
      </View>
      {children}
    </SafeAreaView>
  );
}

export function SectionTitle({ title, action, onPress }: {
  title: string;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View style={styles.titleRow}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
      {action && onPress && (
        <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={styles.textAction}>
          <Text style={styles.actionText}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function Feedback({ title, detail, loading, onRetry }: {
  title: string;
  detail?: string;
  loading?: boolean;
  onRetry?: () => void;
}) {
  return (
    <View style={styles.feedback} accessibilityLiveRegion="polite">
      {loading && <ActivityIndicator color={colors.red} />}
      <Text style={styles.feedbackTitle}>{title}</Text>
      {detail && <Text style={styles.feedbackText}>{detail}</Text>}
      {onRetry && <ActionButton label="Réessayer" onPress={onRetry} />}
    </View>
  );
}

export function FilterChip({ label, active = false, onPress }: {
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}
    >
      <Text style={[styles.chipLabel, active && styles.chipLabelActive]}>{label}</Text>
    </Pressable>
  );
}

export function CategoryChips({ categories, selected, onChoose }: {
  categories: Category[];
  selected: string;
  onChoose: (name: string) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      <FilterChip label="Toutes" active={!selected} onPress={() => onChoose('')} />
      {categories.map((category) => (
        <FilterChip
          key={category.id}
          label={category.name}
          active={selected === category.name}
          onPress={() => onChoose(category.name)}
        />
      ))}
    </ScrollView>
  );
}

export function ProductCard({ product }: { product: Product }) {
  const router = useRouter();
  const discounted = product.originalPrice !== null && product.originalPrice > product.price;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={product.name + ', ' + formatPrice(product.price)}
      onPress={() => router.push({ pathname: '/produits/[id]', params: { id: product.id } })}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <ProductImage url={product.imageUrl} name={product.name} />
      <View style={styles.cardBody}>
        <Text numberOfLines={1} style={styles.brandLabel}>{product.brand}</Text>
        <Text numberOfLines={2} style={styles.productName}>{product.name}</Text>
        <View style={styles.priceRow}>
          <Text style={[styles.price, discounted && styles.discount]}>{formatPrice(product.price)}</Text>
          {discounted && product.originalPrice !== null && (
            <Text style={styles.originalPrice}>{formatPrice(product.originalPrice)}</Text>
          )}
        </View>
        {product.ratingCount > 0 && (
          <Text style={styles.rating} accessibilityLabel={product.ratingAverage + ' sur 5'}>
            ★ {product.ratingAverage.toFixed(1)} · {product.ratingCount} avis
          </Text>
        )}
        {product.stock === 0 && <Text style={styles.outOfStock}>Rupture de stock</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.paper },
  brandBar: {
    minHeight: 53,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.paper,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  brandAccent: { width: 4, height: 19, backgroundColor: colors.red },
  brand: { color: colors.black, fontSize: 21, fontWeight: '900', letterSpacing: 1.15 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  sectionTitle: { flexShrink: 1, fontWeight: '900', color: colors.black, fontSize: 22, letterSpacing: -0.5 },
  textAction: { minHeight: 44, justifyContent: 'center' },
  actionText: { color: colors.red, fontWeight: '800', fontSize: 13 },
  feedback: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 8,
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
  },
  feedbackTitle: { color: colors.black, fontWeight: '800', fontSize: 15 },
  feedbackText: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  chipRow: { gap: spacing.xs, paddingVertical: 2 },
  chip: {
    minHeight: 44,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.black, borderColor: colors.black },
  chipLabel: { color: colors.black, fontWeight: '700', fontSize: 13 },
  chipLabelActive: { color: colors.white },
  pressed: { opacity: 0.72 },
  card: { flex: 1, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, borderRadius: 8, overflow: 'hidden' },
  cardBody: { padding: spacing.sm, gap: spacing.xs },
  brandLabel: { color: colors.muted, textTransform: 'uppercase', fontWeight: '700', fontSize: 10, letterSpacing: 0.6 },
  productName: { color: colors.black, fontWeight: '800', fontSize: 15 },
  priceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: spacing.xs },
  price: { color: colors.black, fontWeight: '900', fontSize: 15 },
  discount: { color: colors.red },
  originalPrice: { color: colors.muted, fontSize: 11, textDecorationLine: 'line-through' },
  rating: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  outOfStock: { color: colors.red, fontSize: 11, fontWeight: '700' },
});
