import api from './api';

const cartApi = {
  async getCart() {
    const { data } = await api.get('/cart');
    return data;
  },
  async setItem(productId, quantity) {
    const { data } = await api.put('/cart/items', { productId, quantity });
    return data;
  },
  async removeItem(productId) {
    const { data } = await api.delete('/cart/items', { params: { productId } });
    return data;
  },
  async clearCart() {
    const { data } = await api.delete('/cart');
    return data;
  },
};

export default cartApi;
