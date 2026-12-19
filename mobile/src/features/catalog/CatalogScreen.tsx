import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import {
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { ActionButton } from '../../components/ActionButton';
import { colors, spacing } from '../../theme/theme';
import { type Filters, emptyFilters, filterError, getBrands, getCategories, normalizeFilters } from './catalog-api';
import { CatalogShell, CategoryChips, Feedback, FilterChip, ProductCard } from './catalog-ui';
import { useCatalog, useResource } from './use-catalog';

export function CatalogScreen() {
  const { category, rechercher } = useLocalSearchParams<{ category?: string; rechercher?: string }>();
  const selected = { ...emptyFilters, category: typeof category === 'string' ? category : '' };
  const routeCategory = filterError(selected) ? '' : selected.category;
  return <CatalogContent key={routeCategory} routeCategory={routeCategory} focusSearch={rechercher === '1'} />;
}

function CatalogContent({ routeCategory, focusSearch }: { routeCategory: string; focusSearch: boolean }) {
  const [draft, setDraft] = useState<Filters>({ ...emptyFilters, category: routeCategory });
  const [filters, setFilters] = useState<Filters>({ ...emptyFilters, category: routeCategory });
  const [showFilters, setShowFilters] = useState(false);
  const [validation, setValidation] = useState<string | null>(null);
  const searchInput = useRef<ComponentRef<typeof TextInput>>(null);
  const { width, fontScale } = useWindowDimensions();
  const columns = width < 350 || fontScale > 1.35 ? 1 : width >= 700 ? 3 : 2;
  const columnWidth: `${number}%` = `${100 / columns}%`;
  const categories = useResource(getCategories);
  const brands = useResource(getBrands);
  const catalog = useCatalog(filters);

  useEffect(() => {
    if (focusSearch) {
      searchInput.current?.focus();
    }
  }, [focusSearch]);

  function apply(next: Filters) {
    const normalized = normalizeFilters(next);
    const error = filterError(normalized);
    setValidation(error);
    if (error) {
      return;
    }
    setDraft(normalized);
    setFilters(normalized);
    Keyboard.dismiss();
  }

  const filterCount = Number(!!filters.brand) + Number(!!filters.minPrice || !!filters.maxPrice);
  const showError = catalog.error && catalog.products.length === 0 && catalog.nextCursor === null;

  return (
    <CatalogShell>
      <FlatList
        key={columns}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? styles.row : undefined}
        data={catalog.products}
        keyExtractor={(product) => product.id}
        renderItem={({ item }) => (
          <View style={[styles.item, { maxWidth: columnWidth, flexBasis: columnWidth }]}>
            <ProductCard product={item} />
          </View>
        )}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshing={catalog.pending === 'refresh'}
        onRefresh={catalog.refresh}
        ListHeaderComponent={(
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>Catalogue</Text>
            <View style={styles.searchRow}>
              <TextInput
                ref={searchInput}
                accessibilityLabel="Rechercher un produit"
                placeholder="Nom du produit"
                placeholderTextColor={colors.muted}
                style={styles.search}
                value={draft.q}
                maxLength={50}
                returnKeyType="search"
                onChangeText={(q) => setDraft((current) => ({ ...current, q }))}
                onSubmitEditing={() => apply(draft)}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Lancer la recherche"
                onPress={() => apply(draft)}
                style={styles.searchButton}
              >
                <Text style={styles.searchButtonText}>Chercher</Text>
              </Pressable>
            </View>
            {categories.data && (
              <CategoryChips
                categories={categories.data}
                selected={filters.category}
                onChoose={(name) => apply({ ...draft, category: name })}
              />
            )}
            {categories.error && (
              <Feedback title="Catégories indisponibles" detail={categories.error} onRetry={categories.reload} />
            )}
            <View style={styles.controls}>
              <FilterChip
                label={filterCount ? 'Filtres (' + filterCount + ')' : 'Filtres'}
                active={showFilters}
                onPress={() => setShowFilters((current) => !current)}
              />
              {Object.values(filters).some(Boolean) && (
                <Pressable accessibilityRole="button" onPress={() => apply(emptyFilters)} style={styles.reset}>
                  <Text style={styles.resetText}>Réinitialiser</Text>
                </Pressable>
              )}
            </View>
            {showFilters && (
              <View style={styles.filters}>
                <Text style={styles.label}>Marque</Text>
                {brands.loading && <Text style={styles.muted}>Chargement des marques…</Text>}
                {brands.error && <Feedback title="Marques indisponibles" detail={brands.error} onRetry={brands.reload} />}
                {brands.data && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.brandList}>
                    <FilterChip label="Toutes" active={!draft.brand} onPress={() => setDraft((x) => ({ ...x, brand: '' }))} />
                    {brands.data.map((brand) => (
                      <FilterChip key={brand} label={brand} active={draft.brand === brand}
                        onPress={() => setDraft((x) => ({ ...x, brand }))} />
                    ))}
                  </ScrollView>
                )}
                <Text style={styles.label}>Fourchette de prix (MAD)</Text>
                <View style={styles.searchRow}>
                  <TextInput
                    accessibilityLabel="Prix minimum"
                    inputMode="decimal"
                    placeholder="Minimum"
                    placeholderTextColor={colors.muted}
                    maxLength={10}
                    style={styles.search}
                    value={draft.minPrice}
                    onChangeText={(minPrice) => setDraft((x) => ({ ...x, minPrice }))}
                  />
                  <TextInput
                    accessibilityLabel="Prix maximum"
                    inputMode="decimal"
                    placeholder="Maximum"
                    placeholderTextColor={colors.muted}
                    maxLength={10}
                    style={styles.search}
                    value={draft.maxPrice}
                    onChangeText={(maxPrice) => setDraft((x) => ({ ...x, maxPrice }))}
                  />
                </View>
                <ActionButton label="Appliquer les filtres" onPress={() => apply(draft)} />
              </View>
            )}
            {validation && <Text accessibilityRole="alert" style={styles.validation}>{validation}</Text>}
          </View>
        )}
        ListEmptyComponent={(
          <View style={styles.footer}>
            {catalog.pending ? <Feedback title="Chargement du catalogue" loading /> :
              showError ? <Feedback title="Catalogue indisponible" detail={catalog.error ?? undefined} onRetry={catalog.refresh} /> :
              catalog.nextCursor ? <Feedback title="Cette page est vide" detail="D’autres pages sont disponibles." /> :
              <Feedback title="Aucun produit trouvé" detail="Essaie une autre recherche ou ajuste les filtres." />}
          </View>
        )}
        ListFooterComponent={(
          <View style={styles.footer}>
            {catalog.error && !showError && (
              <Text accessibilityRole="alert" style={styles.validation}>{catalog.error}</Text>
            )}
            {catalog.nextCursor && (
              <ActionButton
                label={catalog.pending === 'more' ? 'Chargement…' : 'Charger plus'}
                disabled={catalog.pending !== null}
                onPress={catalog.loadMore}
              />
            )}
            {catalog.repeatedCursor && (
              <Text style={styles.muted}>La suite du catalogue est momentanément indisponible.</Text>
            )}
          </View>
        )}
      />
    </CatalogShell>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 11, paddingBottom: spacing.xl, width: '100%', maxWidth: 960, alignSelf: 'center' },
  header: { gap: spacing.sm, paddingHorizontal: 5, paddingTop: spacing.lg, paddingBottom: spacing.md },
  title: { fontSize: 36, letterSpacing: -1.2, fontWeight: '900', color: colors.black },
  searchRow: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.xs },
  search: {
    flex: 1, minHeight: 47, borderRadius: 6, borderWidth: 1, borderColor: colors.border,
    color: colors.black, backgroundColor: colors.white, paddingHorizontal: spacing.sm,
  },
  searchButton: { justifyContent: 'center', backgroundColor: colors.black, borderRadius: 6, paddingHorizontal: spacing.md },
  searchButtonText: { color: colors.white, fontWeight: '800', fontSize: 13 },
  reset: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm },
  resetText: { color: colors.red, fontWeight: '800', fontSize: 13 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  filters: { gap: spacing.sm, padding: spacing.md, borderRadius: 8, backgroundColor: colors.white, borderColor: colors.border, borderWidth: 1 },
  label: { color: colors.black, fontWeight: '800' },
  brandList: { gap: spacing.xs, paddingVertical: 2 },
  validation: { color: colors.red, fontWeight: '600', lineHeight: 20 },
  muted: { color: colors.muted, lineHeight: 20, fontSize: 14 },
  row: { alignItems: 'stretch' },
  item: { paddingHorizontal: 5, paddingBottom: spacing.sm },
  footer: { paddingHorizontal: 5, gap: spacing.sm },
});
