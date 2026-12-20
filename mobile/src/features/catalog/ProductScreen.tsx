import { useCallback, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton } from '../../components/ActionButton';
import { useOptionalPurchase } from '../purchase/PurchaseProvider';
import { purchaseError } from '../purchase/purchase-api';
import type { Product } from './contracts';
import { colors, spacing } from '../../theme/theme';
import { getProduct, getReviews } from './catalog-api';
import { Feedback, SectionTitle, formatPrice } from './catalog-ui';
import { OwnReview } from './OwnReview';
import { ProductImage } from './ProductImage';
import { useResource } from './use-catalog';

const dateFormat = new Intl.DateTimeFormat('fr-MA', { dateStyle: 'medium' });

function reviewDate(value: string | null) {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? dateFormat.format(date) : null;
}

export function ProductScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const productId = typeof id === 'string' ? id : '';
  const loadProduct = useCallback((signal: AbortSignal) => getProduct(productId, signal), [productId]);
  const loadReviews = useCallback((signal: AbortSignal) => getReviews(productId, signal), [productId]);
  const product = useResource(loadProduct);
  const reviews = useResource(loadReviews);
  const reloadProduct = product.reload;
  const reloadReviews = reviews.reload;
  const refreshRatings = useCallback(() => {
    reloadProduct();
    reloadReviews();
  }, [reloadProduct, reloadReviews]);

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.shell}>
      <ScrollView contentContainerStyle={styles.page}>
        {product.loading ? (
          <Feedback title="Chargement de la fiche" loading />
        ) : product.error || product.data === null ? (
          <Feedback
            title="Fiche indisponible"
            detail={product.error ?? undefined}
            onRetry={product.reload}
          />
        ) : (
          <>
            <ProductImage url={product.data.imageUrl} name={product.data.name} style={styles.image} />
            <View style={styles.productInfo}>
              <Text style={styles.eyebrow}>{product.data.brand} · {product.data.category}</Text>
              <Text accessibilityRole="header" style={styles.title}>{product.data.name}</Text>
              <View style={styles.priceRow}>
                <Text style={styles.price}>{formatPrice(product.data.price)}</Text>
                {product.data.originalPrice !== null && product.data.originalPrice > product.data.price && (
                  <Text style={styles.original}>{formatPrice(product.data.originalPrice)}</Text>
                )}
              </View>
              <Text style={[styles.stock, product.data.stock === 0 && styles.soldOut]}>
                {product.data.stock > 0 ? 'En stock' : 'Rupture de stock'}
              </Text>
              <Text style={styles.description}>{product.data.description}</Text>
              <AddToCart product={product.data} />
            </View>
            <View style={styles.reviews}>
              <SectionTitle title="Avis clients" />
              <OwnReview productId={productId} onChanged={refreshRatings} />
              {reviews.loading ? <Feedback title="Chargement des avis" loading /> :
                reviews.error ? <Feedback title="Avis indisponibles" detail={reviews.error} onRetry={reviews.reload} /> :
                reviews.data?.reviews.length ? (
                  <>
                    <Text style={styles.score}>★ {reviews.data.averageRating.toFixed(1)} · {reviews.data.count} avis</Text>
                    {reviews.data.reviews.map((review) => {
                      const date = reviewDate(review.createdAt);
                      return (
                        <View style={styles.reviewCard} key={review.id}>
                          <View style={styles.reviewHeader}>
                            <Text style={styles.score} accessibilityLabel={review.rating + ' sur 5'}>
                              {'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}
                            </Text>
                            {date && <Text style={styles.meta}>{date}</Text>}
                          </View>
                          {review.verifiedPurchase && <Text style={styles.meta}>Achat vérifié</Text>}
                          {review.comment && <Text style={styles.description}>{review.comment}</Text>}
                        </View>
                      );
                    })}
                  </>
                ) : <Feedback title="Aucun avis publié pour ce produit" />}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function AddToCart({ product }: { product: Product }) {
  const purchase = useOptionalPurchase();
  const router = useRouter();
  const [result, setResult] = useState<{ revision: number; text: string }>();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  if (!purchase) return null;

  function onAdd() {
    if (!purchase || pending.current) return;
    if (!purchase.signedIn) {
      router.push('/compte');
      return;
    }
    pending.current = true;
    setBusy(true);
    setResult(undefined);
    const revision = purchase.revision;
    void purchase.store.add(product)
      .then(() => setResult({ revision, text: 'Ajouté au panier.' }))
      .catch(error => setResult({ revision, text: purchaseError(error) }))
      .finally(() => { pending.current = false; setBusy(false); });
  }

  return (
    <>
      <ActionButton label={product.stock === 0 ? 'Article indisponible' : busy ? 'Ajout en cours…' : 'Ajouter au panier'}
        disabled={product.stock === 0 || busy} onPress={onAdd} />
      {result?.revision === purchase.revision && <Text accessibilityLiveRegion="polite" style={styles.meta}>{result.text}</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.paper },
  page: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  image: { borderRadius: 9, maxHeight: 460 },
  productInfo: { gap: spacing.sm },
  eyebrow: { color: colors.muted, textTransform: 'uppercase', fontWeight: '800', letterSpacing: 0.8, fontSize: 12 },
  title: { color: colors.black, fontWeight: '900', fontSize: 31, letterSpacing: -0.9 },
  priceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing.sm },
  price: { color: colors.black, fontSize: 24, fontWeight: '900' },
  original: { color: colors.muted, fontSize: 14, textDecorationLine: 'line-through' },
  stock: { color: colors.green, fontWeight: '800' },
  soldOut: { color: colors.red },
  description: { color: colors.black, fontSize: 15, lineHeight: 23 },
  reviews: { gap: spacing.sm },
  score: { color: colors.red, fontWeight: '800', fontSize: 15 },
  meta: { color: colors.muted, fontSize: 12 },
  reviewHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: spacing.xs },
  reviewCard: { padding: spacing.md, gap: spacing.xs, backgroundColor: colors.white, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
});
