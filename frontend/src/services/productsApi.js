import api from './api';

/**
 * Service API pour la consultation et la gestion des produits électroniques SecureTech
 * (Smartphones, Ordinateurs, Imprimantes, Casques & Accessoires).
 */

// Données de secours locales haute fidélité au cas où le backend est hors-ligne pendant le test frontend
const FALLBACK_PRODUCTS = [
  {
    id: 'prod-iphone-16-pro-max',
    name: 'Apple iPhone 16 Pro Max',
    brand: 'Apple',
    category: 'phones',
    description: 'Le smartphone ultime en titane grade aérospatial propulsé par la puce A18 Pro. Caméra 48 MP Fusion avec zoom optique 5x.',
    price: 1479.0,
    originalPrice: 1599.0,
    discountPercentage: 8,
    stockQuantity: 42,
    inStock: true,
    imageUrl: 'https://images.unsplash.com/photo-1695048133142-1a20484d2569?auto=format&fit=crop&w=800&q=80',
    rating: 4.9,
    reviewCount: 384,
    badge: 'Flagship 2026',
    featured: true,
    specs: {
      'Écran': '6.9" Super Retina XDR OLED 120Hz',
      'Processeur': 'Apple A18 Pro Bionic',
      'Stockage': '256 Go NVMe',
      'Appareil Photo': '48 MP Fusion + Zoom optique 5x',
      'Connectivité': '5G, Wi-Fi 7, USB-C 3.2'
    },
    warranty: '2 Ans Garantie Constructeur Apple'
  },
  {
    id: 'prod-macbook-pro-16-m4',
    name: 'Apple MacBook Pro 16" M4 Max',
    brand: 'Apple',
    category: 'computers',
    description: 'La station de travail portable ultime pour développeurs et créateurs. Puce M4 Max avec 36 Go de mémoire unifiée et écran Liquid Retina XDR.',
    price: 3499.0,
    originalPrice: 3899.0,
    discountPercentage: 10,
    stockQuantity: 19,
    inStock: true,
    imageUrl: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=800&q=80',
    rating: 5.0,
    reviewCount: 412,
    badge: 'Pro Choice',
    featured: true,
    specs: {
      'Puce': 'Apple M4 Max (16 cœurs CPU, 40 cœurs GPU)',
      'Mémoire': '36 Go Unifiée',
      'Stockage': '1 To SSD PCIe 4.0',
      'Écran': '16.2" Liquid Retina XDR 120Hz ProMotion',
      'Autonomie': 'Jusqu\'à 24h d\'autonomie'
    },
    warranty: '2 Ans Garantie Apple Hardware'
  },
  {
    id: 'prod-hp-laserjet-4301fdw',
    name: 'HP Color LaserJet Pro MFP 4301fdw',
    brand: 'HP',
    category: 'printers',
    description: 'Imprimante laser professionnelle haute productivité avec suite de cybersécurité HP Wolf Pro intégrée. Recto-verso automatique.',
    price: 549.0,
    originalPrice: 629.0,
    discountPercentage: 13,
    stockQuantity: 30,
    inStock: true,
    imageUrl: 'https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?auto=format&fit=crop&w=800&q=80',
    rating: 4.8,
    reviewCount: 144,
    badge: 'Enterprise Choice',
    featured: true,
    specs: {
      'Type': 'Multifonction Laser Couleur 4-en-1',
      'Vitesse': 'Jusqu\'à 33 ppm noir et couleur',
      'Résolution': '1200 x 1200 ppp',
      'Connectivité': 'Wi-Fi bi-bande sécurisé, Gigabit Ethernet',
      'Sécurité': 'HP Wolf Pro Security'
    },
    warranty: '3 Ans Garantie Commerciale HP'
  },
  {
    id: 'prod-samsung-s25-ultra',
    name: 'Samsung Galaxy S25 Ultra 5G',
    brand: 'Samsung',
    category: 'phones',
    description: 'Puissance brute avec Snapdragon 8 Elite, Galaxy AI génératif natif, capteur 200 MP et stylet S-Pen intégré dans un châssis en titane.',
    price: 1399.0,
    originalPrice: 1499.0,
    discountPercentage: 7,
    stockQuantity: 35,
    inStock: true,
    imageUrl: 'https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=800&q=80',
    rating: 4.8,
    reviewCount: 295,
    badge: 'Top Seller',
    featured: true,
    specs: {
      'Écran': '6.8" Dynamic AMOLED 2X QHD+ 120Hz',
      'Processeur': 'Qualcomm Snapdragon 8 Elite',
      'Stockage': '512 Go UFS 4.0',
      'Photo': '200 MP + S-Pen + Galaxy AI',
      'Batterie': '5000 mAh 45W'
    },
    warranty: '2 Ans Garantie Samsung Care+'
  },
  {
    id: 'prod-dell-xps-16-oled',
    name: 'Dell XPS 16 OLED Ultra 9',
    brand: 'Dell',
    category: 'computers',
    description: 'Design futuriste en aluminium CNC et verre Gorilla Glass. Dalle 4K+ OLED tactile, carte graphique NVIDIA RTX 4070 et processeur Intel Ultra 9.',
    price: 2799.0,
    originalPrice: 2999.0,
    discountPercentage: 7,
    stockQuantity: 15,
    inStock: true,
    imageUrl: 'https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?auto=format&fit=crop&w=800&q=80',
    rating: 4.8,
    reviewCount: 156,
    badge: 'OLED Master',
    featured: true,
    specs: {
      'Processeur': 'Intel Core Ultra 9 185H',
      'Carte Graphique': 'NVIDIA GeForce RTX 4070 8 Go',
      'Mémoire': '32 Go LPDDR5x',
      'Écran': '16.3" 4K+ OLED Tactile',
      'Stockage': '1 To SSD NVMe'
    },
    warranty: '3 Ans Garantie Dell ProSupport'
  },
  {
    id: 'prod-canon-maxify-gx7020',
    name: 'Canon MAXIFY GX7020 MegaTank',
    brand: 'Canon',
    category: 'printers',
    description: 'Solution d\'impression MegaTank économique sans cartouche à très grand volume. Encre pigmentée résistante à l\'eau et aux surligneurs.',
    price: 489.0,
    originalPrice: 559.0,
    discountPercentage: 12,
    stockQuantity: 25,
    inStock: true,
    imageUrl: 'https://images.unsplash.com/photo-1589492477829-5e65395b66cc?auto=format&fit=crop&w=800&q=80',
    rating: 4.7,
    reviewCount: 119,
    badge: 'Eco Save',
    featured: false,
    specs: {
      'Type': 'Multifonction Réservoirs Rechargeables MegaTank',
      'Économie': 'Jusqu\'à 85% d\'économie par page',
      'Capacité': '600 feuilles en 3 bacs',
      'Vitesse': '24 ipm noir, 15.5 ipm couleur'
    },
    warranty: '2 Ans Garantie Canon On-Site'
  },
  {
    id: 'prod-epson-ecotank-et5850',
    name: 'Epson EcoTank Pro ET-5850 Supertank',
    brand: 'Epson',
    category: 'printers',
    description: 'Imprimante tout-en-un révolutionnaire avec technologie zéro chaleur PrecisionCore. Vitesse instantanée dès la première page.',
    price: 699.0,
    originalPrice: 799.0,
    discountPercentage: 12,
    stockQuantity: 18,
    inStock: true,
    imageUrl: 'https://images.unsplash.com/photo-1563770660941-20978e870e26?auto=format&fit=crop&w=800&q=80',
    rating: 4.9,
    reviewCount: 97,
    badge: 'Heavy Duty',
    featured: true,
    specs: {
      'Technologie': 'PrecisionCore Heat-Free sans chaleur',
      'Vitesse': '25 ppm en noir et couleur',
      'Écran': 'Tactile couleur 10.9 cm (4.3")',
      'Bacs': '3 bacs papier (500 feuilles)'
    },
    warranty: '2 Ans Garantie Epson Pro'
  },
  {
    id: 'prod-sony-wh1000xm5',
    name: 'Sony WH-1000XM5 Noise Cancelling',
    brand: 'Sony',
    category: 'audio',
    description: 'La référence absolue de la réduction de bruit active. Son Haute Résolution certifié, appels d\'une clarté cristalline.',
    price: 349.0,
    originalPrice: 399.0,
    discountPercentage: 13,
    stockQuantity: 50,
    inStock: true,
    imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80',
    rating: 4.9,
    reviewCount: 520,
    badge: 'Audiophile #1',
    featured: true,
    specs: {
      'Réduction': 'Double processeur HD QN1 + 8 micros',
      'Autonomie': '30 heures avec charge ultra-rapide',
      'Audio': 'Hi-Res Audio Sans Fil, LDAC, DSEE Extreme',
      'Connectivité': 'Bluetooth 5.2 multipoint'
    },
    warranty: '2 Ans Garantie Constructeur Sony'
  }
];

export const productsApi = {
  /**
   * Récupère les produits avec filtres, recherche et tri
   */
  async getProducts(params = {}) {
    try {
      const response = await api.get('/products', { params });
      if (Array.isArray(response.data) && response.data.length > 0) {
        return response.data;
      }
      return this.filterFallback(params);
    } catch (err) {
      console.warn('API backend non disponible, utilisation du catalogue local :', err.message);
      return this.filterFallback(params);
    }
  },

  /**
   * Récupère les produits vedettes pour le hero showcase
   */
  async getFeaturedProducts() {
    try {
      const response = await api.get('/products/featured');
      if (Array.isArray(response.data) && response.data.length > 0) {
        return response.data;
      }
      return FALLBACK_PRODUCTS.filter(p => p.featured);
    } catch (err) {
      return FALLBACK_PRODUCTS.filter(p => p.featured);
    }
  },

  /**
   * Récupère les catégories électroniques
   */
  async getCategories() {
    try {
      const response = await api.get('/products/categories');
      if (Array.isArray(response.data) && response.data.length > 0) {
        return response.data;
      }
      return this.getFallbackCategories();
    } catch (err) {
      return this.getFallbackCategories();
    }
  },

  /**
   * Récupère les détails d'un produit par ID
   */
  async getProductById(id) {
    try {
      const response = await api.get(`/products/${id}`);
      return response.data;
    } catch (err) {
      const found = FALLBACK_PRODUCTS.find(p => p.id === id);
      if (found) return found;
      throw err;
    }
  },

  filterFallback(params = {}) {
    let result = [...FALLBACK_PRODUCTS];
    if (params.category && params.category !== 'all') {
      result = result.filter(p => p.category.toLowerCase() === params.category.toLowerCase());
    }
    if (params.featured) {
      result = result.filter(p => p.featured);
    }
    if (params.search) {
      const q = params.search.toLowerCase().trim();
      result = result.filter(p =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    }
    if (params.sortBy === 'price_asc') {
      result.sort((a, b) => a.price - b.price);
    } else if (params.sortBy === 'price_desc') {
      result.sort((a, b) => b.price - a.price);
    } else if (params.sortBy === 'rating') {
      result.sort((a, b) => b.rating - a.rating);
    }
    return result;
  },

  getFallbackCategories() {
    return [
      { id: 'phones', name: 'Smartphones & Téléphones', icon: 'smartphone', description: 'Smartphones 5G haut de gamme, iPhone et Galaxy', productCount: 2 },
      { id: 'computers', name: 'Ordinateurs & Portables', icon: 'laptop', description: 'Laptops Pro, MacBooks et stations de travail', productCount: 2 },
      { id: 'printers', name: 'Imprimantes & Scanners', icon: 'printer', description: 'Imprimantes laser couleur et réservoirs MegaTank', productCount: 3 },
      { id: 'audio', name: 'Audio & Casques', icon: 'headphones', description: 'Casques à réduction de bruit et son haute fidélité', productCount: 1 }
    ];
  }
};

export default productsApi;

