import api from './api';

const paymentsApi = {
  async create(orderId, method = 'SIMULATED') {
    const idempotencyKey = globalThis.crypto?.randomUUID?.();
    if (!idempotencyKey) {
      throw new Error('La génération sécurisée de la clé de paiement est indisponible.');
    }
    const { data } = await api.post('/payments', { orderId, method }, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
    return data;
  },
  async get(id) {
    const { data } = await api.get(`/payments/${encodeURIComponent(id)}`);
    return data;
  },
  async complete(id, outcome) {
    await api.post(`/payments/simulation/${encodeURIComponent(id)}/complete`, { outcome });
    return this.get(id);
  },
};

export default paymentsApi;
