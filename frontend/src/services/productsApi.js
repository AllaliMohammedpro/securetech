import api from './api';

/**
 * Service API du catalogue SecureTech (produits, catégories, avis, administration).
 * Aucune donnée locale de secours : si l'API est indisponible, l'erreur remonte à l'interface,
 * qui l'affiche (jamais de faux catalogue présenté comme réel).
 */

/** Convertit le DTO du backend en modèle d'affichage. */
export function normalizeProduct(dto) {
  return {
    id: dto.id,
    name: dto.name,
    description: dto.description,
    brand: dto.brand,
    category: dto.category,
    price: Number(dto.price),
    originalPrice: dto.originalPrice != null ? Number(dto.originalPrice) : null,
    stock: dto.stock,
    inStock: dto.stock > 0,
    ratingAverage: Number(dto.ratingAverage) || 0,
    ratingCount: Number(dto.ratingCount) || 0,
    imageUrl: dto.imageUrl || '',
  };
}

/** Retire les paramètres vides pour ne pas envoyer de filtres inutiles. */
function cleanParams(params) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
  );
}

export const productsApi = {
  /**
   * Liste paginée par curseur. Filtres : q (préfixe du nom), category, brand, minPrice, maxPrice.
   * @returns {{products: object[], nextCursor: string|null, hasMore: boolean}}
   */
  async getProducts({ q, category, brand, minPrice, maxPrice, limit = 12, cursor } = {}) {
    const response = await api.get('/products', {
      params: cleanParams({ q, category, brand, minPrice, maxPrice, limit, cursor }),
    });
    const data = response.data;
    return {
      products: (data.products || []).map(normalizeProduct),
      nextCursor: data.nextCursor || null,
      hasMore: Boolean(data.hasMore),
    };
  },

  async getProductById(id) {
    const response = await api.get(`/products/${encodeURIComponent(id)}`);
    return normalizeProduct(response.data);
  },

  /** Catégories publiques : [{ id, name }]. */
  async getCategories() {
    const response = await api.get('/categories');
    return Array.isArray(response.data) ? response.data : [];
  },

  /** Marques présentes au catalogue : ["Apple", "Dell", ...]. */
  async getBrands() {
    const response = await api.get('/products/brands');
    return Array.isArray(response.data) ? response.data : [];
  },

  // --- Avis ---------------------------------------------------------------

  /** @returns {{count: number, averageRating: number, reviews: object[]}} */
  async getReviews(productId) {
    const response = await api.get(`/reviews/${encodeURIComponent(productId)}`);
    return response.data;
  },

  async createReview(productId, { rating, comment }) {
    const response = await api.post(`/reviews/${encodeURIComponent(productId)}`, { rating, comment });
    return response.data;
  },

  async deleteMyReview(productId) {
    await api.delete(`/reviews/${encodeURIComponent(productId)}`);
  },

  // --- Administration (rôle ADMIN contrôlé côté serveur) -----------------------

  async createProduct(payload) {
    const response = await api.post('/admin/products', payload);
    return normalizeProduct(response.data);
  },

  async updateProduct(id, payload) {
    const response = await api.put(`/admin/products/${encodeURIComponent(id)}`, payload);
    return normalizeProduct(response.data);
  },

  async deleteProduct(id) {
    await api.delete(`/admin/products/${encodeURIComponent(id)}`);
  },

  async createCategory(name) {
    const response = await api.post('/admin/categories', { name });
    return response.data;
  },

  async renameCategory(id, name) {
    const response = await api.put(`/admin/categories/${encodeURIComponent(id)}`, { name });
    return response.data;
  },

  async deleteCategory(id) {
    await api.delete(`/admin/categories/${encodeURIComponent(id)}`);
  },
};

export default productsApi;
