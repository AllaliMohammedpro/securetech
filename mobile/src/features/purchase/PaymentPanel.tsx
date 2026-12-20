import { useState, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import { ActionButton } from '../../components/ActionButton';
import { type Order, purchaseError } from './purchase-api';
import type { PaymentStore } from './payment-store';
import { Alert, formatMinor, styles } from './purchase-ui';

export function PaymentPanel({ order, payments, onOrder }: {
  order: Order; payments: PaymentStore; onOrder: (order: Order) => void;
}) {
  const entry = useSyncExternalStore(payments.subscribe, () => payments.state(order.id));
  const [error, setError] = useState('');
  const payment = entry.payment;
  if (order.status !== 'AWAITING_PAYMENT' && !payment && !entry.uncertain) return null;
  const successful = payment?.status === 'SUCCEEDED' && !entry.uncertain;
  const failed = payment?.status === 'FAILED' && !entry.uncertain;

  function run(action: () => Promise<Order | void>) {
    setError('');
    void action().then(result => { if (result) onOrder(result); }).catch(reason => setError(purchaseError(reason)));
  }

  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Paiement simulé</Text>
      <Text style={styles.strong}>{formatMinor(payment?.amountMinor ?? order.totalMinor, payment?.currency ?? order.currency)}</Text>
      <Alert message={error} />
      {successful && <Text accessibilityLiveRegion="polite" style={styles.success}>Paiement simulé confirmé par SecureTech.</Text>}
      {failed && <Text accessibilityLiveRegion="polite" style={styles.error}>Paiement simulé refusé.</Text>}
      {entry.uncertain && (
        <>
          <Text style={styles.muted}>Résultat à vérifier. La tentative est conservée.</Text>
          <ActionButton label="Vérifier le paiement" disabled={entry.busy} onPress={() => run(() => payments.verify(order.id))} />
        </>
      )}
      {!entry.uncertain && order.status === 'AWAITING_PAYMENT' && (!payment || failed) && (
        <ActionButton label={failed ? 'Nouvelle tentative de simulation' : 'Préparer la simulation'} disabled={entry.busy}
          onPress={() => run(() => payments.start(order.id))} />
      )}
      {!entry.uncertain && payment?.status === 'PENDING' && order.status === 'AWAITING_PAYMENT' && (
        <>
          <ActionButton label="Simuler une réussite" disabled={entry.busy}
            onPress={() => run(() => payments.complete(order.id, 'SUCCEEDED'))} />
          <ActionButton label="Simuler un refus" disabled={entry.busy}
            onPress={() => run(() => payments.complete(order.id, 'FAILED'))} />
        </>
      )}
    </View>
  );
}
