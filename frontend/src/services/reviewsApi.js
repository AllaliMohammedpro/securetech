import api from './api';

const reviewsApi = {
  async list(productId) {
    const { data } = await api.get(`/reviews/${encodeURIComponent(productId)}`);
    return data;
  },
  async mine(productId) {
    const { data } = await api.get(`/reviews/${encodeURIComponent(productId)}/mine`);
    return data;
  },
  async create(productId, review) {
    const { data } = await api.post(`/reviews/${encodeURIComponent(productId)}`, review);
    return data;
  },
  async remove(productId) {
    await api.delete(`/reviews/${encodeURIComponent(productId)}`);
  },
};

export default reviewsApi;
