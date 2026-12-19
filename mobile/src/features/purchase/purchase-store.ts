import { AuthFailure } from '../account/auth-api';
import type { Product } from '../catalog/contracts';
import { CartChanged, normalizeAddress, type CartItem, type Order, type ShippingAddress, validAddress, validQuantity } from './purchase-api';

export type CartLine = CartItem & { product: Product | null };
type Attempt = { key: string; address: ShippingAddress; items: CartItem[]; estimatedMinor: number; uncertain: boolean };
type Snapshot = {
  lines: CartLine[]; loaded: boolean; busy: boolean; attempt: Attempt | null; confirmed: Order | null;
};
type Services = {
  cart: () => Promise<CartItem[]>;
  setQuantity: (id: string, quantity: number) => Promise<CartItem[]>;
  remove: (id: string) => Promise<CartItem[]>;
  product: (id: string) => Promise<Product>;
  create: (address: ShippingAddress, key: string) => Promise<Order>;
};

export function estimateCart(lines: CartLine[]) {
  let total = 0;
  for (const line of lines) {
    if (!line.product || line.quantity > line.product.stock) return null;
    total += Math.round(line.product.price * 100) * line.quantity;
  }
  return total;
}

function sameCart(first: CartItem[], second: CartItem[]) {
  const quantities = new Map(first.map(row => [row.productId, row.quantity]));
  return first.length === second.length && second.every(row => quantities.get(row.productId) === row.quantity);
}

export function createPurchaseStore(api: Services, isCurrent: () => boolean, makeKey: () => string) {
  let snapshot: Snapshot = { lines: [], loaded: false, busy: false, attempt: null, confirmed: null };
  const listeners = new Set<() => void>();
  function publish(update: Partial<Snapshot>) {
    if (!isCurrent()) return;
    snapshot = { ...snapshot, ...update };
    listeners.forEach(listener => listener());
  }

  async function exclusive<T>(operation: () => Promise<T>) {
    if (!isCurrent()) throw new AuthFailure(401);
    if (snapshot.busy) throw new AuthFailure(409);
    publish({ busy: true });
    try { return await operation(); }
    finally { publish({ busy: false }); }
  }

  async function hydrate(rows: CartItem[]) {
    const lines: CartLine[] = [];
    // Keep catalogue requests bounded even when the cart has many lines.
    for (let offset = 0; offset < rows.length && isCurrent(); offset += 4) {
      lines.push(...await Promise.all(rows.slice(offset, offset + 4).map(async row => ({
        ...row, product: await api.product(row.productId).catch(() => null),
      }))));
    }
    publish({ lines, loaded: true });
  }

  function mutation(operation: () => Promise<CartItem[]>) {
    return exclusive(async () => {
      if (snapshot.attempt) throw new AuthFailure(409);
      try {
        await hydrate(await operation());
      } catch (error) {
        publish({ loaded: false });
        throw error;
      }
    });
  }

  function place(address?: ShippingAddress) {
    return exclusive(async () => {
      let attempt = snapshot.attempt;
      if (attempt) {
        if (address && JSON.stringify(normalizeAddress(address)) !== JSON.stringify(attempt.address)) {
          throw new AuthFailure(409);
        }
        const current = await api.cart();
        if (current.length && !sameCart(attempt.items, current)) {
          throw new CartChanged('Le panier a changé. La tentative reste en attente de vérification.');
        }
      } else {
        const clean = address && normalizeAddress(address);
        const total = estimateCart(snapshot.lines);
        if (!clean || !validAddress(clean) || !snapshot.loaded || !snapshot.lines.length || total === null) {
          throw new AuthFailure(400);
        }
        const items = snapshot.lines.map(({ productId, quantity }) => ({ productId, quantity }));
        const current = await api.cart();
        if (!sameCart(items, current)) {
          publish({ loaded: false });
          throw new CartChanged('Le panier a changé. Actualise-le avant de confirmer.');
        }
        if (!isCurrent()) throw new AuthFailure(401);
        attempt = { key: makeKey(), address: clean, items, estimatedMinor: total, uncertain: false };
        publish({ attempt, confirmed: null });
      }
      let order: Order;
      try {
        order = await api.create(attempt.address, attempt.key);
        if (JSON.stringify(normalizeAddress(order.shippingAddress)) !== JSON.stringify(attempt.address)) {
          throw new AuthFailure();
        }
      } catch (error) {
        const definite = error instanceof AuthFailure && [400, 403, 409, 422].includes(error.status ?? 0);
        if (definite && !attempt.uncertain) publish({ attempt: null, loaded: false });
        else publish({ attempt: { ...attempt, uncertain: true } });
        throw error;
      }
      if (!isCurrent()) throw new AuthFailure(401);
      publish({ attempt: null, confirmed: order, loaded: false, lines: [] });
      return { order, estimatedMinor: attempt.estimatedMinor };
    });
  }

  return {
    snapshot: () => snapshot,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    load: () => exclusive(async () => { await hydrate(await api.cart()); }),
    add: (product: Product) => mutation(async () => {
      // Read current quantities first; a PUT sets an absolute value.
      const current = await api.cart();
      if (!isCurrent()) throw new AuthFailure(401);
      const quantity = (current.find(row => row.productId === product.id)?.quantity ?? 0) + 1;
      const available = await api.product(product.id);
      if (!isCurrent()) throw new AuthFailure(401);
      if (!validQuantity(quantity) || quantity > available.stock) throw new AuthFailure(409);
      return api.setQuantity(product.id, quantity);
    }),
    quantity: (line: CartLine, quantity: number) => mutation(() => {
      if (!validQuantity(quantity) || quantity > (line.product?.stock ?? 0)) throw new AuthFailure(400);
      return api.setQuantity(line.productId, quantity);
    }),
    remove: (id: string) => mutation(() => api.remove(id)),
    place,
    forgetConfirmation: () => publish({ confirmed: null }),
  };
}

export type PurchaseStore = ReturnType<typeof createPurchaseStore>;
