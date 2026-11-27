import api from './api';

const ordersApi = {
  async create(shippingAddress) {
    const { data } = await api.post('/orders', { shippingAddress });
    return data;
  },
  async list(allForAdmin = false) {
    const { data } = await api.get(allForAdmin ? '/orders/admin' : '/orders');
    return data;
  },
  async get(id) {
    const { data } = await api.get(`/orders/${encodeURIComponent(id)}`);
    return data;
  },
  async cancel(id) {
    const { data } = await api.delete(`/orders/${encodeURIComponent(id)}`);
    return data;
  },
  async updateStatus(id, status) {
    const { data } = await api.patch(`/orders/${encodeURIComponent(id)}/status`, { status });
    return data;
  },
};

export default ordersApi;
