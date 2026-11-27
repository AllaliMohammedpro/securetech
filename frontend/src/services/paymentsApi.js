import api from './api';

const paymentsApi = {
  async create(orderId, method = 'SIMULATED') {
    const { data } = await api.post('/payments', { orderId, method }, {
      headers: { 'Idempotency-Key': globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}` },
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
