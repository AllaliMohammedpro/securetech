import { useRouter } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../../theme/theme';
import { getCategories } from './catalog-api';
import { CatalogShell, Feedback } from './catalog-ui';
import { useResource } from './use-catalog';

export function CategoriesScreen() {
  const router = useRouter();
  const categories = useResource(getCategories);
  return (
    <CatalogShell>
      <FlatList
        data={categories.data ?? []}
        keyExtractor={(category) => category.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={<Text accessibilityRole="header" style={styles.title}>Catégories</Text>}
        ListEmptyComponent={categories.loading ? <Feedback title="Chargement des catégories" loading /> :
          categories.error ? <Feedback title="Catégories indisponibles" detail={categories.error} onRetry={categories.reload} /> :
          <Feedback title="Aucune catégorie disponible" />}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push({ pathname: '/catalogue', params: { category: item.name } })}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            <View style={styles.accent} />
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.arrow} accessible={false}>→</Text>
          </Pressable>
        )}
        refreshing={categories.loading && categories.data !== null}
        onRefresh={categories.reload}
      />
    </CatalogShell>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.sm, width: '100%', maxWidth: 760, alignSelf: 'center' },
  title: { fontSize: 36, fontWeight: '900', letterSpacing: -1.2, color: colors.black, paddingVertical: spacing.sm },
  card: {
    minHeight: 62, flexDirection: 'row', gap: spacing.md, alignItems: 'center',
    backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: spacing.md,
  },
  accent: { width: 4, height: 22, backgroundColor: colors.red },
  name: { flex: 1, fontSize: 17, fontWeight: '800', color: colors.black },
  arrow: { color: colors.red, fontSize: 18, fontWeight: '800' },
  pressed: { opacity: 0.68 },
});
