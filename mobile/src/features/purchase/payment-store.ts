import { AuthFailure } from '../account/auth-api';
import { type Outcome, type Payment, verifyPayment } from './payment-api';
import type { Order } from './purchase-api';

type Entry = {
  key?: string; payment?: Payment; order?: Order; busy: boolean; uncertain: boolean;
};
const empty: Entry = { busy: false, uncertain: false };
type Api = {
  create(id: string, key: string): Promise<Payment>;
  get(id: string): Promise<Payment>;
  complete(id: string, outcome: Outcome): Promise<void>;
  order(id: string): Promise<Order>;
};

export function createPaymentStore(api: Api, current: () => boolean, makeKey: () => string) {
  const entries = new Map<string, Entry>();
  const observers = new Set<() => void>();
  const state = (id: string) => entries.get(id) ?? empty;

  function update(id: string, fields: Partial<Entry>) {
    if (!current()) return;
    entries.set(id, { ...state(id), ...fields });
    observers.forEach(call => call());
  }

  async function exclusive<T>(id: string, operation: () => Promise<T>) {
    if (!current()) throw new AuthFailure(401);
    if (state(id).busy) throw new AuthFailure(409);
    update(id, { busy: true });
    try {
      const result = await operation();
      if (!current()) throw new AuthFailure(401);
      return result;
    } finally {
      update(id, { busy: false });
    }
  }

  async function reconcile(id: string, known: Payment) {
    const [payment, order] = await Promise.all([api.get(known.id), api.order(id)]);
    verifyPayment(payment, order);
    const confirmed = payment.status === 'SUCCEEDED' && ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'].includes(order.status);
    const refused = payment.status === 'FAILED' && ['AWAITING_PAYMENT', 'CANCELLED'].includes(order.status);
    const pending = payment.status === 'PENDING' && order.status === 'AWAITING_PAYMENT' && !state(id).uncertain;
    update(id, { payment, order, uncertain: !(confirmed || refused || pending) });
    return order;
  }

  return {
    state,
    subscribe(call: () => void) { observers.add(call); return () => { observers.delete(call); }; },
    blocksCancellation: (id: string) => {
      const entry = state(id);
      return entry.busy || entry.uncertain || entry.payment?.status === 'PENDING';
    },
    cancel: (id: string, action: () => Promise<Order>) => exclusive(id, async () => {
      const entry = state(id);
      if (entry.uncertain || entry.payment?.status === 'PENDING') throw new AuthFailure(409);
      return action();
    }),
    start: (id: string) => exclusive(id, async () => {
      const entry = state(id);
      if (entry.uncertain || (entry.payment && entry.payment.status !== 'FAILED')) throw new AuthFailure(409);
      const order = await api.order(id);
      if (!current() || order.status !== 'AWAITING_PAYMENT') throw new AuthFailure(409);
      const key = makeKey();
      update(id, { key, order, payment: undefined });
      let payment: Payment;
      try {
        payment = await api.create(id, key);
      } catch (error) {
        const refused = error instanceof AuthFailure && [400, 401, 403, 404, 409, 429].includes(error.status ?? 0);
        update(id, refused ? { key: undefined } : { uncertain: true });
        throw error;
      }
      try {
        verifyPayment(payment, order);
        update(id, { payment, uncertain: payment.status !== 'PENDING' });
        if (payment.status !== 'PENDING') await reconcile(id, payment);
      } catch (error) {
        // Si aucun identifiant n'est revenu, le contrat n'offre pas de lecture par clé.
        update(id, { uncertain: true });
        throw error;
      }
    }),
    verify: (id: string) => exclusive(id, async () => {
      try {
        const payment = state(id).payment;
        if (payment) return await reconcile(id, payment);
        const order = await api.order(id);
        update(id, { order });
        return order;
      } catch (error) {
        update(id, { uncertain: true });
        throw error;
      }
    }),
    complete: (id: string, outcome: Outcome) => exclusive(id, async () => {
      const { payment, uncertain } = state(id);
      if (!payment || payment.status !== 'PENDING' || uncertain) throw new AuthFailure(409);
      const order = await api.order(id);
      verifyPayment(payment, order);
      if (!current() || order.status !== 'AWAITING_PAYMENT') {
        update(id, { order, uncertain: true });
        throw new AuthFailure(409);
      }
      update(id, { uncertain: true });
      try {
        await api.complete(payment.id, outcome);
      } catch {
        // Le POST peut avoir abouti malgré l'erreur réseau.
      }
      return reconcile(id, payment);
    }),
  };
}

export type PaymentStore = ReturnType<typeof createPaymentStore>;
