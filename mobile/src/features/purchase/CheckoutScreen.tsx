import { useState } from 'react';
import { Link } from 'expo-router';
import { Text, TextInput, View } from 'react-native';
import { ActionButton } from '../../components/ActionButton';
import { usePurchase } from './PurchaseProvider';
import { normalizeAddress, purchaseError, type ShippingAddress, validAddress } from './purchase-api';
import { estimateCart } from './purchase-store';
import { Alert, formatMinor, orderLabels, PurchaseGuest, PurchasePage, styles } from './purchase-ui';

const fields = [
  ['recipient', 'Destinataire', 100], ['line1', 'Adresse', 180], ['line2', 'Complément (facultatif)', 180],
  ['city', 'Ville', 100], ['postalCode', 'Code postal', 24], ['countryCode', 'Code pays', 2],
] as const;

export function CheckoutScreen() {
  const { signedIn, revision } = usePurchase();
  return signedIn ? <Checkout key={revision} /> : <PurchaseGuest title="Commande" />;
}

function Checkout() {
  const { store, data } = usePurchase();
  const [address, setAddress] = useState<ShippingAddress>({ recipient: '', line1: '', city: '', postalCode: '', countryCode: 'MA' });
  const [review, setReview] = useState(false);
  const [error, setError] = useState('');
  const [difference, setDifference] = useState(false);
  const estimate = estimateCart(data.lines);
  const displayedAddress = data.attempt?.address ?? normalizeAddress(address);

  function place() {
    if (store.snapshot().busy) return;
    setError('');
    void store.place(data.attempt ? undefined : address).then(({ order, estimatedMinor }) => {
      setDifference(order.currency !== 'MAD' || order.totalMinor !== estimatedMinor);
      setAddress({ recipient: '', line1: '', city: '', postalCode: '', countryCode: 'MA' });
    }).catch(reason => setError(purchaseError(reason)));
  }

  if (data.confirmed) {
    const order = data.confirmed;
    return (
      <PurchasePage title="Commande créée">
        <View style={styles.card}>
          <Text style={styles.heading}>{orderLabels[order.status]}</Text>
          <Text style={styles.strong}>{formatMinor(order.totalMinor, order.currency)}</Text>
          {difference && <Text style={styles.muted}>Le serveur a actualisé le montant estimé du panier.</Text>}
          <Link href={{ pathname: '/commandes/[id]', params: { id: order.id } }} style={styles.link}>Voir le détail</Link>
          <Link href="/commandes" style={styles.link}>Mes commandes</Link>
        </View>
      </PurchasePage>
    );
  }

  if (review || data.attempt) {
    const canPlace = !!data.attempt || (data.loaded && data.lines.length > 0 && estimate !== null);
    return (
      <PurchasePage title="Récapitulatif">
        {data.attempt?.uncertain && <Alert message="Résultat à vérifier. Réessaie cette même tentative pour retrouver la commande ou confirmer le refus." />}
        <Alert message={error} />
        <View style={styles.card}>
          <Text style={styles.heading}>Livraison</Text>
          <Text style={styles.muted}>{displayedAddress.recipient}{'\n'}{displayedAddress.line1}
            {displayedAddress.line2 ? '\n' + displayedAddress.line2 : ''}{'\n'}
            {displayedAddress.postalCode} {displayedAddress.city} · {displayedAddress.countryCode}</Text>
        </View>
        <View style={styles.card}>
          {!data.attempt && data.lines.map(line => <Text key={line.productId} style={styles.muted}>{line.quantity} × {line.product?.name ?? 'Article indisponible'}</Text>)}
          <Text style={styles.strong}>Total estimé {data.attempt ? formatMinor(data.attempt.estimatedMinor) : estimate === null ? 'indisponible' : formatMinor(estimate)}</Text>
          <Text style={styles.muted}>La commande restera en attente de paiement.</Text>
          <ActionButton label={data.attempt?.uncertain ? 'Réessayer la même commande' : 'Créer la commande'}
            disabled={!canPlace || data.busy} onPress={place} />
        </View>
        {!data.attempt && (!canPlace
          ? <Link href="/panier" style={styles.link}>Actualiser le panier</Link>
          : <ActionButton label="Modifier l’adresse" disabled={data.busy} onPress={() => { setReview(false); setError(''); }} />)}
      </PurchasePage>
    );
  }

  return (
    <PurchasePage title="Adresse de livraison">
      <Alert message={error} />
      {data.loaded && data.lines.length && estimate !== null ? (
        <View style={styles.card}>
          {fields.map(([key, label, maxLength]) => (
            <View key={key}>
              <Text style={styles.strong}>{label}</Text>
              <TextInput accessibilityLabel={label} style={styles.input} maxLength={maxLength} value={address[key] ?? ''}
                autoCapitalize={key === 'countryCode' ? 'characters' : 'words'}
                onChangeText={value => setAddress(current => ({ ...current, [key]: value }))} />
            </View>
          ))}
          <ActionButton label="Voir le récapitulatif" onPress={() => {
            const normalized = normalizeAddress(address);
            if (!validAddress(normalized)) {
              setError('Complète l’adresse et indique un code pays à deux lettres.');
              return;
            }
            setError('');
            setAddress(normalized);
            setReview(true);
          }} />
        </View>
      ) : <Link href="/panier" style={styles.link}>Revenir au panier</Link>}
    </PurchasePage>
  );
}
