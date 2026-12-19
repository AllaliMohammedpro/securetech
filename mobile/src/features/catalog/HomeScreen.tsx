import { useRouter } from 'expo-router';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { ActionButton } from '../../components/ActionButton';
import { colors, spacing } from '../../theme/theme';
import { emptyFilters, getCategories } from './catalog-api';
import { CatalogShell, CategoryChips, Feedback, ProductCard, SectionTitle } from './catalog-ui';
import { useCatalog, useResource } from './use-catalog';

const showroom = require('../../../assets/electronics-showroom.jpg');

export function HomeScreen() {
  const router = useRouter();
  const categories = useResource(getCategories);
  const catalog = useCatalog(emptyFilters, 4);
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 350 || fontScale > 1.35;
  return (
    <CatalogShell>
      <ScrollView
        contentContainerStyle={styles.page}
        refreshControl={<RefreshControl
          refreshing={catalog.pending === 'refresh'}
          onRefresh={() => {
            catalog.refresh();
            categories.reload();
          }}
        />}
      >
        <View style={styles.content}>
          <View style={styles.hero}>
            <Image source={showroom} accessible={false} style={styles.heroImage} resizeMode="cover" />
            <View style={styles.heroBody}>
              <View style={styles.heroAccent} />
              <Text style={styles.heroTitle} accessibilityRole="header">Votre boutique électronique</Text>
              <Pressable
                accessibilityRole="link"
                onPress={() => router.push('/catalogue')}
                style={({ pressed }) => [styles.cta, pressed && styles.pressed]}
              >
                <Text style={styles.ctaText}>Explorer le catalogue</Text>
                <Text style={styles.ctaText} accessible={false}>→</Text>
              </Pressable>
            </View>
          </View>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Rechercher un produit dans le catalogue"
            onPress={() => router.push({ pathname: '/catalogue', params: { rechercher: '1' } })}
            style={styles.searchLink}
          >
            <Text style={styles.searchIcon} accessible={false}>⌕</Text>
            <Text style={styles.searchLabel}>Rechercher un produit</Text>
            <Text style={styles.searchLabel} accessible={false}>→</Text>
          </Pressable>

          <View style={styles.section}>
            <SectionTitle title="Catégories" action="Toutes" onPress={() => router.push('/categories')} />
            {categories.loading ? (
              <Feedback title="Chargement des catégories" loading />
            ) : categories.error ? (
              <Feedback title="Catégories indisponibles" detail={categories.error} onRetry={categories.reload} />
            ) : categories.data?.length ? (
              <CategoryChips
                categories={categories.data}
                selected=""
                onChoose={(category) => router.push({ pathname: '/catalogue', params: { category } })}
              />
            ) : (
              <Feedback title="Aucune catégorie disponible" />
            )}
          </View>

          <View style={styles.section}>
            <SectionTitle title="Produits du catalogue" />
            {catalog.pending === 'initial' && <Feedback title="Chargement des produits" loading />}
            {catalog.error && (
              <Feedback title="Produits indisponibles" detail={catalog.error} onRetry={catalog.refresh} />
            )}
            {!catalog.pending && !catalog.error && !catalog.products.length && (
              <Feedback title="Aucun produit disponible" />
            )}
            <View style={styles.grid}>
              {catalog.products.map((product) => (
                <View key={product.id} style={compact ? styles.fullWidth : styles.halfWidth}>
                  <ProductCard product={product} />
                </View>
              ))}
            </View>
            <ActionButton label="Voir tout le catalogue" onPress={() => router.push('/catalogue')} />
          </View>
          {__DEV__ && (
            <Pressable accessibilityRole="link" onPress={() => router.push('/diagnostic')} style={styles.diagnostic}>
              <Text style={styles.diagnosticText}>Diagnostic de connexion</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </CatalogShell>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', padding: spacing.md, paddingBottom: spacing.xl },
  content: { width: '100%', maxWidth: 760, gap: spacing.lg },
  hero: { borderRadius: 10, overflow: 'hidden', backgroundColor: colors.black },
  heroImage: { width: '100%', aspectRatio: 1.9 },
  heroBody: { padding: spacing.lg, gap: spacing.md },
  heroAccent: { width: 28, height: 4, borderRadius: 2, backgroundColor: colors.red },
  heroTitle: { fontSize: 33, letterSpacing: -1.2, fontWeight: '900', color: colors.white },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    backgroundColor: colors.white,
    borderRadius: 5,
    minHeight: 48,
    padding: spacing.sm,
  },
  ctaText: { color: colors.black, fontWeight: '800', fontSize: 15 },
  pressed: { opacity: 0.7 },
  searchLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 49,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.white,
  },
  searchIcon: { fontSize: 25, color: colors.black },
  searchLabel: { color: colors.muted, flexShrink: 1, fontWeight: '700', fontSize: 14 },
  section: { gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm },
  halfWidth: { width: '48.8%' },
  fullWidth: { width: '100%' },
  diagnostic: { minHeight: 44, justifyContent: 'center' },
  diagnosticText: { color: colors.muted, fontWeight: '600', textAlign: 'center', textDecorationLine: 'underline' },
});
