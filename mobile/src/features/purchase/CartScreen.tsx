import { useCallback, useState } from 'react';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { ActionButton } from '../../components/ActionButton';
import { Feedback } from '../catalog/catalog-ui';
import { usePurchase } from './PurchaseProvider';
import { purchaseError } from './purchase-api';
import { estimateCart } from './purchase-store';
import { Alert, formatMinor, PurchaseGuest, PurchasePage, styles } from './purchase-ui';

function QuantityButton({ label, symbol, disabled, onPress }: {
  label: string; symbol: string; disabled: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={[styles.control, disabled && styles.disabled]}><Text style={styles.strong}>{symbol}</Text></Pressable>;
}

export function CartScreen() {
  const { signedIn, revision } = usePurchase();
  return signedIn ? <PrivateCart key={revision} /> : <PurchaseGuest title="Panier" />;
}

function PrivateCart() {
  const { store, data } = usePurchase();
  const [error, setError] = useState('');
  const router = useRouter();

  const reload = useCallback(() => {
    if (store.snapshot().busy) return;
    setError('');
    void store.load().catch(reason => setError(purchaseError(reason)));
  }, [store]);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  function change(operation: () => Promise<void>) {
    setError('');
    void operation().catch(reason => setError(purchaseError(reason)));
  }

  const estimate = estimateCart(data.lines);
  return (
    <PurchasePage title="Panier">
      <Link href="/commandes" style={styles.link}>Mes commandes</Link>
      <Alert message={error} />
      {data.attempt && (
        <View style={styles.card}>
          <Text style={styles.heading}>Commande en cours de vérification</Text>
          <Link href="/checkout" style={styles.link}>Retrouver cette tentative</Link>
        </View>
      )}
      {!data.loaded && data.busy && <Feedback title="Chargement du panier" loading />}
      {!data.loaded && !data.busy && <ActionButton label="Actualiser le panier" onPress={reload} />}
      {data.loaded && !data.lines.length && <Feedback title="Ton panier est vide" />}
      {data.lines.map(line => {
        const name = line.product?.name ?? 'Article indisponible';
        const available = line.product && line.product.stock >= line.quantity;
        const disabled = data.busy || !data.loaded || !!data.attempt;
        return (
          <View key={line.productId} style={styles.card}>
            <Text style={styles.heading}>{name}</Text>
            {line.product && <Text style={styles.muted}>{formatMinor(Math.round(line.product.price * 100))} par article</Text>}
            {!available && <Text style={styles.error}>{line.product ? `Stock disponible : ${line.product.stock}` : 'Prix et stock indisponibles'}</Text>}
            <View style={styles.row}>
              <View style={styles.controls}>
                <QuantityButton label={`Diminuer la quantité de ${name}`} symbol="−"
                  disabled={disabled || line.quantity <= 1 || !line.product || line.product.stock === 0}
                  onPress={() => change(() => store.quantity(line, Math.min(line.quantity - 1, line.product!.stock)))} />
                <Text style={styles.strong} accessibilityLabel={`Quantité : ${line.quantity}`}>{line.quantity}</Text>
                <QuantityButton label={`Augmenter la quantité de ${name}`} symbol="+"
                  disabled={disabled || line.quantity >= Math.min(99, line.product?.stock ?? 0)}
                  onPress={() => change(() => store.quantity(line, line.quantity + 1))} />
              </View>
              <QuantityButton label={`Supprimer ${name}`} symbol="Supprimer" disabled={disabled}
                onPress={() => change(() => store.remove(line.productId))} />
            </View>
          </View>
        );
      })}
      {!!data.lines.length && (
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.heading}>Total estimé</Text>
            <Text style={styles.strong}>{estimate === null ? 'Indisponible' : formatMinor(estimate)}</Text>
          </View>
          <Text style={styles.muted}>Le prix et le stock sont vérifiés à la création de la commande.</Text>
          <ActionButton label="Adresse de livraison"
            disabled={data.busy || !data.loaded || estimate === null || !!data.attempt}
            onPress={() => { store.forgetConfirmation(); router.push('/checkout'); }} />
        </View>
      )}
    </PurchasePage>
  );
}
