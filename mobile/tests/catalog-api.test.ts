import {
  emptyFilters,
  filterError,
  getBrands,
  getCategories,
  getProduct,
  getProducts,
  getReviews,
} from '../src/features/catalog/catalog-api';
import { parseProductPage } from '../src/features/catalog/contracts';
import { page, product, productId, reviews, secondId } from './catalog-fixtures';

const localOrigin = 'http://192.168.1.183:18080';
const oldOrigin = process.env.EXPO_PUBLIC_API_URL;

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = localOrigin;
});
afterEach(() => {
  if (oldOrigin === undefined) {
    delete process.env.EXPO_PUBLIC_API_URL;
  } else {
    process.env.EXPO_PUBLIC_API_URL = oldOrigin;
  }
  jest.restoreAllMocks();
});

it('encode la recherche, les filtres et le curseur de l’API publique', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(json(page));
  await expect(getProducts({
    ...emptyFilters,
    q: ' Écran ',
    minPrice: '1200,50',
    category: 'Moniteurs',
    brand: 'LG',
  }, 12, secondId)).resolves.toEqual(page);

  expect(fetch).toHaveBeenCalledWith(
    localOrigin + '/api/products?limit=12&q=%C3%89cran&category=Moniteurs&brand=LG&minPrice=1200.50&cursor=' + secondId,
    expect.objectContaining({ credentials: 'omit', method: 'GET' }),
  );
});

it('récupère la liste des catégories, les marques, la fiche et les avis publics', async () => {
  const cat = [{ id: 'moniteurs', name: 'Moniteurs' }];
  const fetch = jest.spyOn(global, 'fetch')
    .mockResolvedValueOnce(json(cat))
    .mockResolvedValueOnce(json(['LG']))
    .mockResolvedValueOnce(json(product))
    .mockResolvedValueOnce(json(reviews));
  await expect(getCategories()).resolves.toEqual(cat);
  await expect(getBrands()).resolves.toEqual(['LG']);
  await expect(getProduct(productId)).resolves.toEqual(product);
  await expect(getReviews(productId)).resolves.toEqual(reviews);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    localOrigin + '/api/categories',
    localOrigin + '/api/products/brands',
    localOrigin + '/api/products/' + productId,
    localOrigin + '/api/reviews/' + productId,
  ]);
});

it('refuse les UUID et filtres incorrects avant la requête', async () => {
  const fetch = jest.spyOn(global, 'fetch');
  expect(filterError({ ...emptyFilters, minPrice: '42', maxPrice: '41' })).toMatch(/minimum/);
  await expect(getProducts({ ...emptyFilters, brand: '///' }, 12)).rejects.toMatchObject({ kind: 'configuration' });
  await expect(getProducts(emptyFilters, 51)).rejects.toMatchObject({ kind: 'configuration' });
  await expect(getProduct('../api/admin')).rejects.toMatchObject({ status: 404 });
  expect(fetch).not.toHaveBeenCalled();
});

it.each([404, 429, 503])('préserve le statut HTTP %d sans afficher le contenu brut', async (status) => {
  jest.spyOn(global, 'fetch').mockResolvedValue(json({ debug: 'contenu interne' }, status));
  await expect(getProduct(productId)).rejects.toMatchObject({
    kind: 'http',
    status,
  });
});

it('rejette une réponse JSON invalide ou éloignée du contrat', async () => {
  jest.spyOn(global, 'fetch')
    .mockResolvedValueOnce(new Response('{"products"', { headers: { 'content-type': 'application/json' } }))
    .mockResolvedValueOnce(json({ ...page, nextCursor: 'invalide' }))
    .mockResolvedValueOnce(json({ ...product, id: secondId }));
  await expect(getProducts(emptyFilters, 12)).rejects.toMatchObject({ kind: 'response' });
  await expect(getProducts(emptyFilters, 12)).rejects.toMatchObject({ kind: 'response' });
  await expect(getProduct(productId)).rejects.toMatchObject({ kind: 'response' });
  expect(() => parseProductPage({ ...page, products: [{ ...product, price: '2000' }] })).toThrow();
});

it('accepte une page sans produit suivie d’une autre page', () => {
  expect(parseProductPage({ products: [], count: 0, hasMore: true, nextCursor: productId })).toEqual({
    products: [], count: 0, hasMore: true, nextCursor: productId,
  });
});
