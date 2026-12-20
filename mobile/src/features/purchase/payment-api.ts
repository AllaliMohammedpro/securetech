import { AuthFailure, configuredSessionOrigin, createSessionTransport } from '../account/auth-api';
import type { Order } from './purchase-api';

export type Outcome = 'SUCCEEDED' | 'FAILED';
export type Payment = {
  id: string; orderId: string; status: 'PENDING' | Outcome; currency: string; amountMinor: number;
};

const paymentId = /^[a-f0-9]{64}$/;
const orderId = /^(?:[A-Za-z0-9]{20}|[a-f0-9]{64})$/;

function payment(data: unknown): Payment {
  if (!data || typeof data !== 'object') throw new AuthFailure();
  const result = data as Record<string, unknown>;
  const { id, orderId: parent, status, currency, amountMinor } = result;
  if (typeof id !== 'string' || !paymentId.test(id) || typeof parent !== 'string' || !orderId.test(parent) ||
      (status !== 'PENDING' && status !== 'SUCCEEDED' && status !== 'FAILED') ||
      result.method !== 'SIMULATED' || result.provider !== 'SIMULATED' ||
      typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency) ||
      typeof amountMinor !== 'number' || !Number.isSafeInteger(amountMinor) || amountMinor < 0) throw new AuthFailure();
  return { id, orderId: parent, status, currency, amountMinor };
}

export function verifyPayment(payment: Payment, order: Order) {
  if (payment.orderId !== order.id || payment.amountMinor !== order.totalMinor || payment.currency !== order.currency) {
    throw new AuthFailure(409);
  }
}

export function createPaymentApi() {
  const request = createSessionTransport(configuredSessionOrigin());
  return {
    async create(token: string, id: string, idempotencyKey: string) {
      if (!orderId.test(id) || !/^[A-Za-z0-9-]{16,128}$/.test(idempotencyKey)) throw new AuthFailure(400);
      return payment(await request('/api/payments', {
        method: 'POST', token, idempotencyKey, body: { orderId: id, method: 'SIMULATED' },
      }));
    },
    async get(token: string, id: string) {
      if (!paymentId.test(id)) throw new AuthFailure(404);
      const result = payment(await request('/api/payments/' + id, { token }));
      if (result.id !== id) throw new AuthFailure();
      return result;
    },
    async complete(token: string, id: string, outcome: Outcome) {
      if (!paymentId.test(id)) throw new AuthFailure(404);
      await request('/api/payments/simulation/' + id + '/complete', {
        method: 'POST', token, body: { outcome }, emptySuccess: true,
      });
    },
  };
}
