import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { ActionButton } from '../../components/ActionButton';
import { Feedback } from '../catalog/catalog-ui';
import { useResource } from '../catalog/use-catalog';
import { PaymentPanel } from './PaymentPanel';
import { usePurchase } from './PurchaseProvider';
import { type Order, purchaseError } from './purchase-api';
import { Alert, formatMinor, orderLabels, PurchaseGuest, PurchasePage, styles } from './purchase-ui';

export function OrdersScreen() {
  const { signedIn, revision } = usePurchase();
  return signedIn ? <Orders key={revision} /> : <PurchaseGuest title="Mes commandes" />;
}

function Orders() {
  const { orders } = usePurchase();
  const resource = useResource(orders, purchaseError);
  const reload = resource.reload;
  const seen = useRef(false);
  useFocusEffect(useCallback(() => {
    if (seen.current) reload();
    seen.current = true;
  }, [reload]));
  return (
    <PurchasePage title="Mes commandes">
      <Link href="/panier" style={styles.link}>Retour au panier</Link>
      {resource.loading ? <Feedback title="Chargement des commandes" loading /> : resource.error
        ? <Feedback title="Commandes indisponibles" detail={resource.error} onRetry={resource.reload} />
        : !resource.data?.length ? <Feedback title="Aucune commande" /> : resource.data.map(order => (
          <View key={order.id} style={styles.card}>
            <Text style={styles.heading}>{orderLabels[order.status]}</Text>
            {order.createdAt && <Text style={styles.muted}>{new Date(order.createdAt).toLocaleDateString('fr-MA')}</Text>}
            <Text style={styles.strong}>{formatMinor(order.totalMinor, order.currency)}</Text>
            <Link href={{ pathname: '/commandes/[id]', params: { id: order.id } }} style={styles.link}>Voir le détail</Link>
          </View>
        ))}
    </PurchasePage>
  );
}

export function OrderDetailScreen() {
  const { signedIn, revision } = usePurchase();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  return signedIn ? <OrderDetail key={revision + ':' + id} id={id} /> : <PurchaseGuest title="Commande" />;
}

function OrderDetail({ id }: { id: string }) {
  const { order, cancel, payments } = usePurchase();
  const blocked = useSyncExternalStore(payments.subscribe, () => payments.blocksCancellation(id));
  const load = useCallback(() => order(id), [id, order]);
  const resource = useResource(load, purchaseError);
  const [updated, setUpdated] = useState<Order | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(false);
  const result = updated ?? resource.data;

  function cancelOrder() {
    if (active.current) return;
    active.current = true;
    setConfirm(false);
    setBusy(true);
    setError('');
    void cancel(id).then(setUpdated).catch(reason => {
      setUpdated(null);
      setError(purchaseError(reason));
      resource.reload();
    }).finally(() => {
      active.current = false;
      setBusy(false);
    });
  }

  return (
    <PurchasePage title="Détail de commande">
      <Link href="/commandes" style={styles.link}>Mes commandes</Link>
      <Alert message={error} />
      {resource.loading ? <Feedback title="Chargement du détail" loading /> : resource.error || !result
        ? <Feedback title="Commande indisponible" detail={resource.error ?? undefined} onRetry={resource.reload} /> : (
          <>
            <View style={styles.card}>
              <Text style={styles.heading}>{orderLabels[result.status]}</Text>
              <Text style={styles.strong}>{formatMinor(result.totalMinor, result.currency)}</Text>
            </View>
            <View style={styles.card}>
              <Text style={styles.heading}>Articles</Text>
              {result.items.map(line => (
                <View key={line.productId} style={styles.row}>
                  <Text style={styles.muted}>{line.quantity} × {line.name}</Text>
                  <Text style={styles.strong}>{formatMinor(line.lineTotalMinor, result.currency)}</Text>
                </View>
              ))}
            </View>
            <View style={styles.card}>
              <Text style={styles.heading}>Livraison</Text>
              <Text style={styles.muted}>{result.shippingAddress.recipient}{'\n'}{result.shippingAddress.line1}
                {result.shippingAddress.line2 ? '\n' + result.shippingAddress.line2 : ''}{'\n'}
                {result.shippingAddress.postalCode} {result.shippingAddress.city} · {result.shippingAddress.countryCode}</Text>
            </View>
            <PaymentPanel order={result} payments={payments} onOrder={setUpdated} />
            {result.status === 'AWAITING_PAYMENT' && (confirm && !blocked ? (
              <View style={styles.card}>
                <Text style={styles.heading}>Annuler cette commande ?</Text>
                <ActionButton label="Confirmer l’annulation" disabled={busy} onPress={cancelOrder} />
                <ActionButton label="Conserver la commande" disabled={busy} onPress={() => setConfirm(false)} />
              </View>
            ) : <ActionButton label="Annuler la commande" disabled={busy || blocked} onPress={() => setConfirm(true)} />)}
          </>
        )}
    </PurchasePage>
  );
}
