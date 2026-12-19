import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import api from '../../services/api';
import productsApi, { normalizeProduct } from '../../services/productsApi';
import { formatMAD, apiErrorMessage, apiErrorStatus } from '../../utils/format';
import ReviewList from '../reviews/ReviewList';
import { MemoryRouter } from 'react-router-dom';
import ProductCard from './ProductCard';

vi.mock('../../context/CartContext', () => ({ useCart: () => ({ addToCart: vi.fn() }) }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ isAdmin: false, isAuthenticated: false }) }));

vi.mock('../../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const dto = {
  id: '11111111-1111-1111-1111-111111111111',
  name: 'Laptop Pro',
  description: 'Ordinateur portable',
  category: 'Laptops',
  brand: 'Dell',
  price: 999.99,
  stock: 3,
  imageUrl: 'https://example.com/a.png',
};

describe('productsApi (contrat avec le backend)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('normalise un produit du backend', () => {
    const p = normalizeProduct(dto);
    expect(p).toMatchObject({ id: dto.id, name: 'Laptop Pro', price: 999.99, stock: 3, inStock: true });
    expect(normalizeProduct({ ...dto, stock: 0 }).inStock).toBe(false);
  });

  it('liste les produits avec pagination par curseur et ignore les filtres vides', async () => {
    api.get.mockResolvedValue({ data: { products: [dto], nextCursor: 'abc', hasMore: true, count: 1 } });

    const page = await productsApi.getProducts({ q: 'lap', category: '', minPrice: '10', cursor: 'xyz' });

    expect(api.get).toHaveBeenCalledWith('/products', {
      params: { q: 'lap', minPrice: '10', limit: 12, cursor: 'xyz' },
    });
    expect(page.products).toHaveLength(1);
    expect(page.nextCursor).toBe('abc');
    expect(page.hasMore).toBe(true);
  });

  it("n'utilise aucun catalogue de secours : l'erreur API remonte", async () => {
    api.get.mockRejectedValue(new Error('network'));
    await expect(productsApi.getProducts()).rejects.toThrow('network');
  });

  it("encode l'identifiant dans l'URL du détail", async () => {
    api.get.mockResolvedValue({ data: dto });
    await productsApi.getProductById('../users');
    expect(api.get).toHaveBeenCalledWith('/products/..%2Fusers');
  });

  it('récupère les marques et expose la note moyenne des produits', async () => {
    api.get.mockResolvedValue({ data: ['Apple', 'Dell'] });
    expect(await productsApi.getBrands()).toEqual(['Apple', 'Dell']);
    expect(api.get).toHaveBeenCalledWith('/products/brands');

    expect(normalizeProduct({ ...dto, ratingAverage: 4.5, ratingCount: 2 })).toMatchObject({
      ratingAverage: 4.5,
      ratingCount: 2,
    });
    expect(normalizeProduct(dto)).toMatchObject({ ratingAverage: 0, ratingCount: 0 });
  });

  it('crée un produit via la route admin', async () => {
    api.post.mockResolvedValue({ data: dto });
    await productsApi.createProduct({ name: 'x' });
    expect(api.post).toHaveBeenCalledWith('/admin/products', { name: 'x' });
  });
});

describe('formatage et messages', () => {
  it("n'applique aucune conversion implicite au prix", () => {
    expect(formatMAD(1479)).toBe('MAD 1,479.00');
    expect(formatMAD(129.9)).toBe('MAD 129.90');
    expect(formatMAD(undefined)).toBe('MAD 0.00');
  });

  it("extrait le message d'erreur de validation du backend", () => {
    const err = { response: { data: { message: 'Validation', validationErrors: { price: 'Prix trop élevé.' } } } };
    expect(apiErrorMessage(err)).toBe('Prix trop élevé.');
    expect(apiErrorMessage({ response: { data: { message: 'Interdit' } } })).toBe('Interdit');
    expect(apiErrorMessage(new Error('boom'), 'repli')).toBe('repli');
  });

  it("lit l'erreur normalisée par l'intercepteur Axios partagé (status, message, validationErrors)", () => {
    const normalized = Object.assign(new Error('Une catégorie portant ce nom existe déjà.'), { status: 409 });
    expect(apiErrorMessage(normalized)).toBe('Une catégorie portant ce nom existe déjà.');
    expect(apiErrorStatus(normalized)).toBe(409);

    const withValidation = Object.assign(new Error('Validation'), {
      status: 400,
      validationErrors: { name: 'Nom de catégorie invalide.' },
    });
    expect(apiErrorMessage(withValidation)).toBe('Nom de catégorie invalide.');
    expect(apiErrorStatus({ response: { status: 404 } })).toBe(404);
  });
});

describe('ReviewList (XSS : échappement à l\'affichage)', () => {
  it('affiche un commentaire malveillant comme texte, jamais comme HTML', () => {
    const summary = {
      count: 1,
      averageRating: 5,
      reviews: [{ id: 'r1', rating: 5, comment: '<img src=x onerror=alert(1)>', verifiedPurchase: true }],
    };
    const html = renderToStaticMarkup(<ReviewList summary={summary} />);
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('Achat vérifié');
  });

  it("indique l'absence d'avis", () => {
    expect(renderToStaticMarkup(<ReviewList summary={{ count: 0, averageRating: 0, reviews: [] }} />)).toContain(
      'Aucun avis'
    );
  });
});

describe('ProductCard (remise)', () => {
  const render = (product) =>
    renderToStaticMarkup(
      <MemoryRouter>
        <ProductCard product={{ ...normalizeProduct(dto), ...product }} />
      </MemoryRouter>
    );

  it("affiche le badge de remise et l'ancien prix barré quand l'API renvoie un ancien prix", () => {
    const html = render({ price: 80, originalPrice: 100 });
    expect(html).toContain('-20%');
    expect(html).toContain('adidas-price-sale');
    expect(html).toContain('adidas-price-original');
    expect(html).toContain('MAD 100.00');
  });

  it("n'affiche aucune remise sans ancien prix", () => {
    const html = render({ price: 80, originalPrice: null });
    expect(html).not.toContain('adidas-badge-discount');
    expect(html).toContain('adidas-price-regular');
  });

  it("normalise l'ancien prix du backend", () => {
    expect(normalizeProduct({ ...dto, originalPrice: 129.9 }).originalPrice).toBe(129.9);
    expect(normalizeProduct(dto).originalPrice).toBeNull();
  });
});
