import { AuthFailure } from '../src/features/account/auth-api';
import type { Payment } from '../src/features/purchase/payment-api';
import { createPaymentStore } from '../src/features/purchase/payment-store';
import type { Order } from '../src/features/purchase/purchase-api';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

const order: Order = { id: 'a'.repeat(64), status: 'AWAITING_PAYMENT', currency: 'MAD', totalMinor: 2000,
  items: [], createdAt: null, shippingAddress: { recipient: 'Test', line1: 'Rue de test', city: 'Rabat',
    postalCode: '10000', countryCode: 'MA' } };
const payment: Payment = { id: 'b'.repeat(64), orderId: order.id, status: 'PENDING', currency: 'MAD', amountMinor: 2000 };

function setup() {
  const api = {
    create: jest.fn().mockResolvedValue(payment), get: jest.fn().mockResolvedValue(payment),
    order: jest.fn().mockResolvedValue(order), complete: jest.fn().mockResolvedValue(undefined),
  };
  return { api, store: createPaymentStore(api, () => true, () => 'fixture-payment-attempt') };
}

it('bloque la création concurrente et l’annulation pendant un paiement en attente', async () => {
  const { api, store } = setup();
  const started = store.start(order.id);
  await expect(store.start(order.id)).rejects.toMatchObject({ status: 409 });
  await started;
  expect(api.create).toHaveBeenCalledTimes(1);
  const cancel = jest.fn();
  await expect(store.cancel(order.id, cancel)).rejects.toMatchObject({ status: 409 });
  expect(cancel).not.toHaveBeenCalled();
});

it('confirme un succès après relecture même si le retour du POST a été perdu', async () => {
  const { api, store } = setup();
  await store.start(order.id);
  api.complete.mockRejectedValueOnce(new AuthFailure());
  api.get.mockResolvedValueOnce({ ...payment, status: 'SUCCEEDED' });
  api.order.mockResolvedValueOnce(order).mockResolvedValueOnce({ ...order, status: 'PAID' });
  await expect(store.complete(order.id, 'SUCCEEDED')).resolves.toMatchObject({ status: 'PAID' });
  expect(store.state(order.id)).toMatchObject({ uncertain: false, payment: { status: 'SUCCEEDED' } });
  expect(api.complete).toHaveBeenCalledTimes(1);
});

it('conserve l’incertitude lorsque le paiement et la commande se contredisent', async () => {
  const { api, store } = setup();
  await store.start(order.id);
  api.get.mockResolvedValueOnce({ ...payment, status: 'SUCCEEDED' });
  await store.complete(order.id, 'SUCCEEDED');
  expect(store.state(order.id).uncertain).toBe(true);
  await expect(store.complete(order.id, 'FAILED')).rejects.toMatchObject({ status: 409 });
  expect(api.complete).toHaveBeenCalledTimes(1);
});

it('autorise une nouvelle tentative seulement après un refus serveur vérifié', async () => {
  const { api, store } = setup();
  await store.start(order.id);
  api.get.mockResolvedValueOnce({ ...payment, status: 'FAILED' });
  await store.complete(order.id, 'FAILED');
  expect(store.state(order.id)).toMatchObject({ uncertain: false, payment: { status: 'FAILED' } });
  await store.start(order.id);
  expect(api.create).toHaveBeenCalledTimes(2);
});

it('ne crée pas de doublon quand l’identifiant de paiement est inconnu après un timeout', async () => {
  const { api, store } = setup();
  api.create.mockRejectedValueOnce(new AuthFailure());
  await expect(store.start(order.id)).rejects.toBeInstanceOf(AuthFailure);
  await store.verify(order.id);
  await expect(store.start(order.id)).rejects.toMatchObject({ status: 409 });
  expect(api.create).toHaveBeenCalledTimes(1);
  expect(store.state(order.id)).toMatchObject({ uncertain: true, key: 'fixture-payment-attempt' });
});
