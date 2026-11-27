import { describe, it, expect } from 'vitest';
import productsApi from '../../services/productsApi';

describe('Electronics Products API & Catalog', () => {
  it('doit récupérer le catalogue complet avec des téléphones, ordinateurs et imprimantes', async () => {
    const products = await productsApi.getProducts();

    expect(products).toBeDefined();
    expect(products.length).toBeGreaterThan(0);

    const categories = products.map(p => p.category);
    expect(categories).toContain('phones');
    expect(categories).toContain('computers');
    expect(categories).toContain('printers');
  });

  it('doit filtrer correctement par catégorie (ex: phones)', async () => {
    const phones = await productsApi.getProducts({ category: 'phones' });

    expect(phones.length).toBeGreaterThan(0);
    expect(phones.every(p => p.category === 'phones')).toBe(true);
    expect(phones.some(p => p.name.includes('iPhone') || p.name.includes('Galaxy'))).toBe(true);
  });

  it('doit filtrer correctement par catégorie (ex: printers / imprimantes)', async () => {
    const printers = await productsApi.getProducts({ category: 'printers' });

    expect(printers.length).toBeGreaterThan(0);
    expect(printers.every(p => p.category === 'printers')).toBe(true);
    expect(printers.some(p => p.brand === 'HP' || p.brand === 'Canon' || p.brand === 'Epson')).toBe(true);
  });

  it('doit filtrer correctement par mot-clé de recherche (ex: MacBook)', async () => {
    const results = await productsApi.getProducts({ search: 'MacBook' });

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].name).toContain('MacBook Pro');
  });

  it('doit retourner les catégories électroniques principales', async () => {
    const categories = await productsApi.getCategories();

    expect(categories.length).toBeGreaterThanOrEqual(4);
    const catIds = categories.map(c => c.id);
    expect(catIds).toContain('phones');
    expect(catIds).toContain('computers');
    expect(catIds).toContain('printers');
    expect(catIds).toContain('audio');
  });

  it('doit retourner les détails d\'un produit par ID', async () => {
    const product = await productsApi.getProductById('prod-iphone-16-pro-max');

    expect(product).toBeDefined();
    expect(product.name).toBe('Apple iPhone 16 Pro Max');
    expect(product.brand).toBe('Apple');
    expect(product.specs).toBeDefined();
    expect(product.specs['Processeur']).toContain('A18 Pro');
  });
});

