import { AuthFailure } from '../src/features/account/auth-api';
import type { Order, ShippingAddress } from '../src/features/purchase/purchase-api';
import { createPurchaseStore, estimateCart } from '../src/features/purchase/purchase-store';
import { product } from './catalog-fixtures';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

const address: ShippingAddress = { recipient: 'Client Test', line1: 'Adresse fictive',
  city: 'Rabat', postalCode: '10000', countryCode: 'MA' };
const order: Order = { id: 'a'.repeat(64), status: 'AWAITING_PAYMENT', totalMinor: 2310,
  currency: 'MAD', createdAt: null, shippingAddress: address, items: [] };

function setup() {
  const line = { productId: product.id, quantity: 1 };
  const api = {
    cart: jest.fn().mockResolvedValue([line]),
    setQuantity: jest.fn().mockResolvedValue([{ ...line, quantity: 2 }]),
    remove: jest.fn().mockResolvedValue([]),
    product: jest.fn().mockResolvedValue({ ...product, stock: 5 }),
    create: jest.fn().mockResolvedValue(order),
  };
  let active = true;
  const makeKey = jest.fn(() => 'fixture-attempt-key');
  const store = createPurchaseStore(api, () => active, makeKey);
  return { store, api, makeKey, switchSession: () => { active = false; } };
}

it('ajoute à la quantité serveur, modifie sans estimation locale et supprime', async () => {
  const { store, api } = setup();
  await store.add(product);
  expect(api.setQuantity).toHaveBeenNthCalledWith(1, product.id, 2);
  await store.quantity(store.snapshot().lines[0], 1);
  expect(api.setQuantity).toHaveBeenNthCalledWith(2, product.id, 1);
  await store.remove(product.id);
  expect(api.remove).toHaveBeenCalledWith(product.id);
  expect(store.snapshot().lines).toEqual([]);
});

it('refuse les quantités invalides et les produits en rupture', async () => {
  const { store, api } = setup();
  await store.load();
  await expect(store.quantity(store.snapshot().lines[0], 100)).rejects.toMatchObject({ status: 400 });
  api.product.mockResolvedValueOnce({ ...product, stock: 0 });
  await expect(store.add(product)).rejects.toMatchObject({ status: 409 });
  expect(api.setQuantity).not.toHaveBeenCalled();
});

it('invalide les lignes après une écriture dont le résultat est incertain', async () => {
  const { store, api } = setup();
  await store.load();
  api.remove.mockRejectedValueOnce(new AuthFailure());
  await expect(store.remove(product.id)).rejects.toBeInstanceOf(AuthFailure);
  expect(store.snapshot().loaded).toBe(false);
  expect(api.remove).toHaveBeenCalledTimes(1);
});

it('conserve adresse et clé à l’identique après perte réseau et refuse une autre adresse', async () => {
  const { store, api, makeKey } = setup();
  await store.load();
  api.create.mockRejectedValueOnce(new AuthFailure());
  await expect(store.place(address)).rejects.toBeInstanceOf(AuthFailure);
  expect(store.snapshot().attempt?.uncertain).toBe(true);
  await expect(store.place({ ...address, city: 'Autre ville' })).rejects.toMatchObject({ status: 409 });
  expect(api.create).toHaveBeenCalledTimes(1);
  await expect(store.place()).resolves.toMatchObject({ order });
  expect(api.create).toHaveBeenNthCalledWith(2, address, 'fixture-attempt-key');
  expect(makeKey).toHaveBeenCalledTimes(1);
  expect(store.snapshot().attempt).toBeNull();
  expect(store.snapshot().confirmed?.totalMinor).toBe(order.totalMinor);
});

it('écarte la seconde soumission et un résultat arrivé après changement de compte', async () => {
  const { store, api, switchSession } = setup();
  await store.load();
  let settle!: (value: Order) => void;
  api.create.mockReturnValueOnce(new Promise<Order>(resolve => { settle = resolve; }));
  const first = store.place(address);
  await expect(store.place(address)).rejects.toMatchObject({ status: 409 });
  await Promise.resolve();
  expect(api.create).toHaveBeenCalledTimes(1);
  switchSession();
  settle(order);
  await expect(first).rejects.toMatchObject({ status: 401 });
  expect(store.snapshot().confirmed).toBeNull();

  const other = setup();
  expect(other.store.snapshot().lines).toEqual([]);
  expect(other.store.snapshot().attempt).toBeNull();
});

it('retient une tentative incertaine même si son rejeu renvoie 422', async () => {
  const { store, api } = setup();
  await store.load();
  api.create.mockRejectedValueOnce(new AuthFailure(503)).mockRejectedValueOnce(new AuthFailure(422));
  await expect(store.place(address)).rejects.toMatchObject({ status: 503 });
  await expect(store.place()).rejects.toMatchObject({ status: 422 });
  expect(store.snapshot().attempt).toMatchObject({ key: 'fixture-attempt-key', uncertain: true });
});

it('renvoie une estimation absente quand une ligne du catalogue manque', () => {
  expect(estimateCart([{ productId: product.id, product: null, quantity: 1 }])).toBeNull();
});

it('ne confirme pas une réponse qui contient une autre adresse', async () => {
  const { store, api } = setup();
  await store.load();
  api.create.mockResolvedValueOnce({ ...order, shippingAddress: { ...address, city: 'Autre ville' } });
  await expect(store.place(address)).rejects.toBeInstanceOf(AuthFailure);
  expect(store.snapshot().confirmed).toBeNull();
  expect(store.snapshot().attempt?.uncertain).toBe(true);
});

it('bloque une mutation si le compte change pendant la lecture du produit', async () => {
  const { store, api, switchSession } = setup();
  api.product.mockImplementationOnce(async () => {
    switchSession();
    return { ...product, stock: 5 };
  });
  await expect(store.add(product)).rejects.toMatchObject({ status: 401 });
  expect(api.setQuantity).not.toHaveBeenCalled();
});


it('retient une reprise incertaine si le panier a été modifié depuis un autre client', async () => {
  const { store, api } = setup();
  await store.load();
  api.create.mockRejectedValueOnce(new AuthFailure(503));
  await expect(store.place(address)).rejects.toMatchObject({ status: 503 });
  api.cart.mockResolvedValueOnce([{ productId: product.id, quantity: 3 }]);
  await expect(store.place()).rejects.toThrow('Le panier a changé.');
  expect(api.create).toHaveBeenCalledTimes(1);
  expect(store.snapshot().attempt?.uncertain).toBe(true);
});
