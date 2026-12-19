import type { ReactNode } from 'react';
import { Link } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CatalogShell, Feedback } from '../catalog/catalog-ui';
import { colors, spacing } from '../../theme/theme';

export function PurchasePage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <CatalogShell>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
          <View style={styles.column}>
            <View style={styles.accent} />
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </CatalogShell>
  );
}

export function PurchaseGuest({ title }: { title: string }) {
  return (
    <PurchasePage title={title}>
      <Feedback title="Connecte-toi à SecureTech" detail="Retrouve ton panier et tes commandes dans ton espace." />
      <Link href="/compte" style={styles.link}>Ouvrir mon compte</Link>
      <Link href="/catalogue" style={styles.link}>Parcourir le catalogue</Link>
    </PurchasePage>
  );
}

export function Alert({ message }: { message: string }) {
  return message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null;
}

export function formatMinor(value: number, currency = 'MAD') {
  return new Intl.NumberFormat('fr-MA', { style: 'currency', currency }).format(value / 100);
}

export const orderLabels: Record<string, string> = {
  AWAITING_PAYMENT: 'En attente de paiement', PAID: 'Payée', PROCESSING: 'En préparation',
  SHIPPED: 'Expédiée', DELIVERED: 'Livrée', CANCELLED: 'Annulée',
};

export const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { padding: spacing.md, paddingBottom: spacing.xl, alignItems: 'center' },
  column: { width: '100%', maxWidth: 600, gap: spacing.md },
  accent: { width: 28, height: 4, backgroundColor: colors.red },
  title: { fontSize: 34, fontWeight: '900', color: colors.black, letterSpacing: -1 },
  heading: { fontSize: 19, fontWeight: '800', color: colors.black },
  strong: { fontSize: 17, color: colors.black, fontWeight: '800' },
  muted: { color: colors.muted, lineHeight: 21 },
  card: { backgroundColor: colors.white, borderRadius: 10, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  control: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.border, borderRadius: 6, paddingHorizontal: spacing.sm },
  disabled: { opacity: 0.48 },
  link: { color: colors.black, fontWeight: '800', textDecorationLine: 'underline', paddingVertical: spacing.sm },
  error: { color: colors.red, backgroundColor: colors.redSurface, padding: spacing.sm, borderRadius: 6 },
  success: { color: colors.green, backgroundColor: colors.greenSurface, padding: spacing.sm, borderRadius: 6 },
  input: { color: colors.black, borderWidth: 1, borderColor: colors.border, marginTop: spacing.xs,
    minHeight: 48, paddingHorizontal: spacing.sm, borderRadius: 6, fontSize: 16 },
});
