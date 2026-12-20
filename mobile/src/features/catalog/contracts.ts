import { ApiError } from '../../services/api-client';

export type Product = {
  id: string;
  name: string;
  description: string;
  category: string;
  brand: string;
  price: number;
  originalPrice: number | null;
  stock: number;
  imageUrl: string | null;
  ratingAverage: number;
  ratingCount: number;
};

export type Category = { id: string; name: string };
export type ProductPage = {
  products: Product[];
  nextCursor: string | null;
  hasMore: boolean;
  count: number;
};
export type Review = {
  id: string;
  productId: string;
  rating: number;
  comment: string | null;
  verifiedPurchase: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};
export type ReviewSummary = {
  productId: string;
  count: number;
  averageRating: number;
  reviews: Review[];
};

export function isProductId(input: unknown): input is string {
  return typeof input === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(input);
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown, max: number, min = 0): value is string {
  return typeof value === 'string' && value.length >= min && value.length <= max;
}

function numberBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function count(value: unknown): value is number {
  return numberBetween(value, 0, Number.MAX_SAFE_INTEGER) && Number.isInteger(value);
}

function nullableText(value: unknown, max: number): value is string | null {
  return value === null || text(value, max);
}

export function parseProduct(data: unknown): Product {
  if (
    !record(data) || !isProductId(data.id) ||
    !text(data.name, 200, 1) || !text(data.description, 5000) ||
    !text(data.category, 50, 1) || !text(data.brand, 50, 1) ||
    !numberBetween(data.price, 0, 1_000_000) ||
    !(data.originalPrice === null || numberBetween(data.originalPrice, 0, 1_000_000)) ||
    !count(data.stock) || !nullableText(data.imageUrl, 1024) ||
    !numberBetween(data.ratingAverage, 0, 5) || !count(data.ratingCount)
  ) {
    throw new ApiError('response');
  }
  return {
    id: data.id,
    name: data.name,
    description: data.description,
    category: data.category,
    brand: data.brand,
    price: data.price,
    originalPrice: data.originalPrice,
    stock: data.stock,
    imageUrl: data.imageUrl,
    ratingAverage: data.ratingAverage,
    ratingCount: data.ratingCount,
  };
}

export function parseProductPage(data: unknown): ProductPage {
  if (!record(data) || !Array.isArray(data.products) || data.products.length > 50 ||
      !count(data.count) || data.count !== data.products.length ||
      typeof data.hasMore !== 'boolean' ||
      !(data.nextCursor === null || isProductId(data.nextCursor)) ||
      data.hasMore !== (data.nextCursor !== null)) {
    throw new ApiError('response');
  }
  return {
    products: data.products.map(parseProduct),
    count: data.count,
    hasMore: data.hasMore,
    nextCursor: data.nextCursor,
  };
}

export function parseCategories(data: unknown): Category[] {
  if (!Array.isArray(data) || data.length > 1000) {
    throw new ApiError('response');
  }
  return data.map((category: unknown) => {
    if (!record(category) || !text(category.id, 128, 1) || !text(category.name, 50, 1)) {
      throw new ApiError('response');
    }
    return { id: category.id, name: category.name };
  });
}

export function parseBrands(data: unknown): string[] {
  if (!Array.isArray(data) || data.length > 1000) {
    throw new ApiError('response');
  }
  return data.map((brand: unknown) => {
    if (!text(brand, 50, 1)) {
      throw new ApiError('response');
    }
    return brand;
  });
}

export function parseReviews(data: unknown, productId: string): ReviewSummary {
  if (!record(data) || data.productId !== productId ||
      !Array.isArray(data.reviews) || data.reviews.length > 100 ||
      !count(data.count) || data.count !== data.reviews.length ||
      !numberBetween(data.averageRating, 0, 5)) {
    throw new ApiError('response');
  }
  const reviews = data.reviews.map(entry => parseReview(entry, productId));
  return { productId, count: data.count, averageRating: data.averageRating, reviews };
}

export function parseReview(entry: unknown, productId: string): Review {
  if (!record(entry) || !text(entry.id, 300, 1) || entry.productId !== productId ||
      !numberBetween(entry.rating, 1, 5) || !Number.isInteger(entry.rating) ||
      !nullableText(entry.comment, 2000) || typeof entry.verifiedPurchase !== 'boolean' ||
      !nullableText(entry.createdAt, 50) || !nullableText(entry.updatedAt, 50)) {
    throw new ApiError('response');
  }
  return {
    id: entry.id,
    productId,
    rating: entry.rating,
    comment: entry.comment,
    verifiedPurchase: entry.verifiedPurchase,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}
