import { ApiError, readApiJson } from '../../services/api-client';
import {
  isProductId,
  parseBrands,
  parseCategories,
  parseProduct,
  parseProductPage,
  parseReviews,
} from './contracts';

export type Filters = {
  q: string;
  category: string;
  brand: string;
  minPrice: string;
  maxPrice: string;
};

export const emptyFilters: Filters = { q: '', category: '', brand: '', minPrice: '', maxPrice: '' };
const pricePattern = /^(?:0|[1-9]\d{0,6})(?:[.,]\d{1,2})?$/;
const filterPattern = /^[\p{L}0-9 &'.-]{1,50}$/u;
const searchPattern = /^[^\p{Cc}<>]{1,50}$/u;

export function normalizeFilters(input: Filters): Filters {
  return {
    q: input.q.trim(),
    category: input.category.trim(),
    brand: input.brand.trim(),
    minPrice: input.minPrice.trim().replace(',', '.'),
    maxPrice: input.maxPrice.trim().replace(',', '.'),
  };
}

export function filterError(filters: Filters): string | null {
  if (filters.q && (filters.q.length > 50 || !searchPattern.test(filters.q))) {
    return 'Saisis une recherche de 50 caractères maximum.';
  }
  if ([filters.category, filters.brand].some((value) => value && !filterPattern.test(value))) {
    return 'Sélectionne une catégorie ou une marque du catalogue.';
  }
  if ([filters.minPrice, filters.maxPrice].some((value) =>
    value && (!pricePattern.test(value) || Number(value.replace(',', '.')) > 1_000_000))) {
    return 'Saisis un prix de 0 à 1 000 000 MAD, avec au plus deux décimales.';
  }
  if (filters.minPrice && filters.maxPrice &&
      Number(filters.minPrice.replace(',', '.')) > Number(filters.maxPrice.replace(',', '.'))) {
    return 'Le prix minimum doit être inférieur ou égal au prix maximum.';
  }
  return null;
}

function get(path: string, signal?: AbortSignal) {
  return readApiJson(path, process.env.EXPO_PUBLIC_API_URL, __DEV__, signal);
}

export async function getProducts(filters: Filters, limit: number, cursor?: string, signal?: AbortSignal) {
  const normalized = normalizeFilters(filters);
  if (filterError(normalized) || !Number.isInteger(limit) || limit < 1 || limit > 50 ||
      (cursor !== undefined && !isProductId(cursor))) {
    throw new ApiError('configuration');
  }
  const query = new URLSearchParams({ limit: String(limit) });
  for (const [key, value] of Object.entries(normalized)) {
    if (value) {
      query.set(key, value);
    }
  }
  if (cursor !== undefined) {
    query.set('cursor', cursor);
  }
  return parseProductPage(await get('/api/products?' + query.toString(), signal));
}

export async function getCategories(signal?: AbortSignal) {
  return parseCategories(await get('/api/categories', signal));
}

export async function getBrands(signal?: AbortSignal) {
  return parseBrands(await get('/api/products/brands', signal));
}

export async function getProduct(id: string, signal?: AbortSignal) {
  if (!isProductId(id)) {
    throw new ApiError('http', 404);
  }
  const product = parseProduct(await get('/api/products/' + id, signal));
  if (product.id !== id) {
    throw new ApiError('response');
  }
  return product;
}

export async function getReviews(id: string, signal?: AbortSignal) {
  if (!isProductId(id)) {
    throw new ApiError('http', 404);
  }
  return parseReviews(await get('/api/reviews/' + id, signal), id);
}

export function catalogErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 404) {
      return 'Ce produit est introuvable.';
    }
    if (error.status === 429) {
      return 'Beaucoup de requêtes ont été envoyées. Réessaie dans un instant.';
    }
    return error.message;
  }
  return 'Les données sont momentanément indisponibles.';
}
