import type { Product, ProductPage, ReviewSummary } from '../src/features/catalog/contracts';

export const productId = '0c6d9d7a-1ec3-4a86-b99c-8fe248b81947';
export const secondId = '9f71ecbe-8244-4a00-b8e9-18cc1ae43e94';

export const product: Product = {
  id: productId,
  name: 'Écran de test',
  description: 'Une description de test.',
  category: 'Moniteurs',
  brand: 'LG',
  price: 2000,
  originalPrice: 2500,
  stock: 2,
  imageUrl: null,
  ratingAverage: 4.5,
  ratingCount: 1,
};

export const secondProduct: Product = { ...product, id: secondId, name: 'Deuxième écran' };

export const page: ProductPage = { products: [product], nextCursor: productId, hasMore: true, count: 1 };
export const emptyPage: ProductPage = { products: [], nextCursor: null, hasMore: false, count: 0 };
export const reviews: ReviewSummary = {
  productId,
  averageRating: 5,
  count: 1,
  reviews: [{
    id: 'avis-fixture',
    productId,
    rating: 5,
    comment: 'Excellent écran de test.',
    verifiedPurchase: true,
    createdAt: '2026-12-18T21:00:00Z',
    updatedAt: null,
  }],
};
