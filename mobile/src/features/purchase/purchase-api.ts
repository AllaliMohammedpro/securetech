import { AuthFailure, configuredSessionOrigin, createSessionTransport } from '../account/auth-api';
import { isProductId } from '../catalog/contracts';

export type CartItem = { productId: string; quantity: number };
export type ShippingAddress = {
  recipient: string; line1: string; line2?: string; city: string; postalCode: string; countryCode: string;
};
export type OrderItem = CartItem & { name: string; unitPriceMinor: number; lineTotalMinor: number };
export type Order = {
  id: string; status: string; currency: string; totalMinor: number;
  items: OrderItem[]; shippingAddress: ShippingAddress; createdAt: string | null;
};

export class CartChanged extends Error {}

const orderIdPattern = /^(?:[A-Za-z0-9]{20}|[a-f0-9]{64})$/;
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const money = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const statuses = ['AWAITING_PAYMENT', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'];

export function validQuantity(quantity: unknown): quantity is number {
  return typeof quantity === 'number' && Number.isInteger(quantity) && quantity >= 1 && quantity <= 99;
}

export function normalizeAddress(input: ShippingAddress): ShippingAddress {
  const line2 = input.line2?.trim();
  return {
    recipient: input.recipient.trim(), line1: input.line1.trim(), ...(line2 && { line2 }),
    city: input.city.trim(), postalCode: input.postalCode.trim(), countryCode: input.countryCode.trim().toUpperCase(),
  };
}

export function validAddress(address: ShippingAddress) {
  return !!address.recipient && address.recipient.length <= 100 && !!address.line1 && address.line1.length <= 180 &&
    (address.line2?.length ?? 0) <= 180 && !!address.city && address.city.length <= 100 &&
    !!address.postalCode && address.postalCode.length <= 24 && /^[A-Z]{2}$/.test(address.countryCode);
}

function cart(data: unknown): CartItem[] {
  if (!record(data) || !Array.isArray(data.items)) throw new AuthFailure();
  const ids = new Set<string>();
  return data.items.map(row => {
    if (!record(row) || typeof row.productId !== 'string' || !isProductId(row.productId) ||
        !validQuantity(row.quantity) || ids.has(row.productId)) throw new AuthFailure();
    ids.add(row.productId);
    return { productId: row.productId, quantity: row.quantity };
  });
}

function order(data: unknown, id?: string): Order {
  if (!record(data) || typeof data.id !== 'string' || !orderIdPattern.test(data.id) || (id && id !== data.id) ||
      typeof data.status !== 'string' || !statuses.includes(data.status) ||
      typeof data.currency !== 'string' || !/^[A-Z]{3}$/.test(data.currency) ||
      !money(data.totalMinor) || !Array.isArray(data.items) || !record(data.shippingAddress)) throw new AuthFailure();
  const a = data.shippingAddress;
  if (typeof a.recipient !== 'string' || typeof a.line1 !== 'string' || typeof a.city !== 'string' ||
      typeof a.postalCode !== 'string' || typeof a.countryCode !== 'string') throw new AuthFailure();
  return {
    id: data.id, status: data.status, currency: data.currency, totalMinor: data.totalMinor,
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : null,
    shippingAddress: {
      recipient: a.recipient, line1: a.line1, city: a.city, postalCode: a.postalCode, countryCode: a.countryCode,
      ...(typeof a.line2 === 'string' && { line2: a.line2 }),
    },
    items: data.items.map(row => {
      if (!record(row) || typeof row.productId !== 'string' || typeof row.name !== 'string' ||
          !validQuantity(row.quantity) || !money(row.unitPriceMinor) || !money(row.lineTotalMinor)) throw new AuthFailure();
      return { productId: row.productId, name: row.name, quantity: row.quantity,
        unitPriceMinor: row.unitPriceMinor, lineTotalMinor: row.lineTotalMinor };
    }),
  };
}

function pathForOrder(id: string) {
  if (!orderIdPattern.test(id)) throw new AuthFailure(404);
  return '/api/orders/' + id;
}

export function createPurchaseApi(origin = configuredSessionOrigin()) {
  const request = createSessionTransport(origin);
  return {
    cart: async (token: string) => cart(await request('/api/cart', { token })),
    setQuantity: async (token: string, productId: string, quantity: number) => {
      if (!isProductId(productId) || !validQuantity(quantity)) throw new AuthFailure(400);
      return cart(await request('/api/cart/items', { method: 'PUT', token, body: { productId, quantity } }));
    },
    remove: async (token: string, productId: string) => {
      if (!isProductId(productId)) throw new AuthFailure(400);
      return cart(await request('/api/cart/items?productId=' + encodeURIComponent(productId), { method: 'DELETE', token }));
    },
    orders: async (token: string) => {
      const data = await request('/api/orders', { token });
      if (!Array.isArray(data)) throw new AuthFailure();
      return data.map(value => order(value)).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
    },
    order: async (token: string, id: string) => order(await request(pathForOrder(id), { token }), id),
    cancel: async (token: string, id: string) => order(await request(pathForOrder(id), { token, method: 'DELETE' }), id),
    create: async (token: string, shippingAddress: ShippingAddress, idempotencyKey: string) => {
      if (!validAddress(shippingAddress) || !/^[A-Za-z0-9-]{16,128}$/.test(idempotencyKey)) throw new AuthFailure(400);
      return order(await request('/api/orders', { method: 'POST', token, idempotencyKey, body: { shippingAddress } }));
    },
  };
}

export function purchaseError(error: unknown) {
  if (error instanceof CartChanged) return error.message;
  if (!(error instanceof AuthFailure)) return 'Connexion interrompue. Actualise avant de réessayer.';
  switch (error.status) {
    case 400: return 'Vérifie les informations saisies.';
    case 401: return 'Connecte-toi ou réessaie après le renouvellement de la session.';
    case 403: return 'Tu ne peux pas effectuer cette action.';
    case 404: return 'Cette information est introuvable.';
    case 409: return 'Le stock ou le statut a changé. Actualise avant de continuer.';
    case 422: return 'Le panier est vide. Actualise-le avant de continuer.';
    case 429: return error.retryAfter ? `Réessaie dans ${error.retryAfter} s.` : 'Trop de demandes. Réessaie dans un instant.';
    default: return 'Service indisponible. Actualise avant de réessayer.';
  }
}
