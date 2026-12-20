import { useCallback, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { ActionButton } from '../../components/ActionButton';
import { AuthFailure, configuredSessionOrigin, createSessionTransport } from '../account/auth-api';
import { useOptionalPurchase } from '../purchase/PurchaseProvider';
import { Alert, styles } from '../purchase/purchase-ui';
import { purchaseError } from '../purchase/purchase-api';
import { isProductId, parseReview } from './contracts';
import { useResource } from './use-catalog';

export function OwnReview({ productId, onChanged }: { productId: string; onChanged: () => void }) {
  const purchase = useOptionalPurchase();
  if (!purchase?.signedIn || !isProductId(productId)) return null;
  return <Editor key={purchase.revision + ':' + productId} productId={productId}
    authorize={purchase.authorized} onChanged={onChanged} />;
}

type Authorize = NonNullable<ReturnType<typeof useOptionalPurchase>>['authorized'];

function Editor({ productId, authorize, onChanged }: {
  productId: string; authorize: Authorize; onChanged: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const path = '/api/reviews/' + productId;
  const loader = useCallback(async () => {
    const request = createSessionTransport(configuredSessionOrigin());
    const data = await authorize(token => request(path + '/mine', { token }));
    return data === null ? null : parseReview(data, productId);
  }, [authorize, path, productId]);
  const own = useResource(loader, purchaseError);

  function submit(removing: boolean) {
    if (active.current || own.loading || own.error) return;
    if (!removing && (!Number.isInteger(rating) || rating < 1 || rating > 5 || comment.length > 2000)) {
      setError('Choisis une note de 1 à 5.');
      return;
    }
    const request = createSessionTransport(configuredSessionOrigin());
    active.current = true;
    setConfirm(false);
    setBusy(true);
    setError('');
    void authorize(token => request(path, removing ? { method: 'DELETE', token } : {
      method: 'POST', token, body: { rating, comment: comment.trim() },
    }), false).then(() => {
      setRating(0);
      setComment('');
    }).catch(reason => {
      setError(reason instanceof AuthFailure && reason.status === 403
        ? 'Un avis est réservé aux clients qui ont reçu ce produit.'
        : purchaseError(reason));
    }).finally(() => {
      active.current = false;
      setBusy(false);
      own.reload();
      onChanged();
    });
  }

  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Mon avis</Text>
      <Alert message={error} />
      {own.loading ? <Text style={styles.muted}>Vérification de ton avis…</Text>
        : own.error ? <ActionButton label="Actualiser mon avis" onPress={own.reload} />
          : own.data ? (
            <>
              <Text style={styles.strong} accessibilityLabel={`Ta note : ${own.data.rating} sur 5`}>
                {'★'.repeat(own.data.rating)}{'☆'.repeat(5 - own.data.rating)}
              </Text>
              {own.data.comment ? <Text style={styles.muted}>{own.data.comment}</Text> : null}
              {confirm ? (
                <>
                  <ActionButton label="Confirmer la suppression" disabled={busy} onPress={() => submit(true)} />
                  <ActionButton label="Conserver mon avis" disabled={busy} onPress={() => setConfirm(false)} />
                </>
              ) : <ActionButton label="Supprimer mon avis" disabled={busy} onPress={() => setConfirm(true)} />}
            </>
          ) : (
            <>
              <Text style={styles.muted}>Tu peux publier un avis après avoir reçu ce produit.</Text>
              <View style={styles.controls}>
                {[1, 2, 3, 4, 5].map(value => (
                  <Pressable key={value} style={styles.control} accessibilityRole="radio"
                    accessibilityLabel={`${value} sur 5`} accessibilityState={{ checked: value === rating, disabled: busy }}
                    disabled={busy} onPress={() => setRating(value)}>
                    <Text style={styles.strong}>{value <= rating ? '★' : '☆'}</Text>
                  </Pressable>
                ))}
              </View>
              <TextInput style={styles.input} accessibilityLabel="Commentaire facultatif" placeholder="Commentaire facultatif"
                multiline maxLength={2000} editable={!busy} value={comment} onChangeText={setComment} />
              <ActionButton label="Publier mon avis" disabled={busy} onPress={() => submit(false)} />
            </>
          )}
    </View>
  );
}
