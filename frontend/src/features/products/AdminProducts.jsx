import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import productsApi from '../../services/productsApi';
import { apiErrorMessage, formatMAD } from '../../utils/format';
import './catalog-pages.css';

const EMPTY_FORM = { name: '', description: '', category: '', brand: '', price: '', originalPrice: '', stock: '0', imageUrl: '' };

/**
 * Espace admin de gestion des produits (F2.9). L'accès est protégé par ProtectedRoute (ROLE_ADMIN) pour
 * l'ergonomie ; l'autorisation réelle est appliquée par le serveur sur /api/admin/products (401/403).
 */
export const AdminProducts = () => {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const load = useCallback(async (cursor) => {
    setLoading(true);
    try {
      const page = await productsApi.getProducts({ limit: 20, cursor });
      setProducts((prev) => (cursor ? [...prev, ...page.products] : page.products));
      setNextCursor(page.hasMore ? page.nextCursor : null);
    } catch (err) {
      setError(apiErrorMessage(err, 'Impossible de charger les produits.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    productsApi.getCategories().then(setCategories).catch(() => setCategories([]));
  }, [load]);

  // Filtres de la liste (côté navigateur, sur tous les produits chargés)
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [stockFilter, setStockFilter] = useState('');
  const filtersActive = Boolean(search.trim() || categoryFilter || stockFilter);

  // Quand un filtre est actif, on charge automatiquement toutes les pages restantes pour ne rien manquer.
  useEffect(() => {
    if (filtersActive && nextCursor && !loading) load(nextCursor);
  }, [filtersActive, nextCursor, loading, load]);

  const filteredProducts = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (q && !`${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(q)) return false;
    if (categoryFilter && p.category !== categoryFilter) return false;
    if (stockFilter === 'out' && p.stock !== 0) return false;
    if (stockFilter === 'low' && !(p.stock > 0 && p.stock <= 5)) return false;
    if (stockFilter === 'in' && p.stock <= 0) return false;
    return true;
  });

  const setField = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  const startEdit = (product) => {
    setEditingId(product.id);
    setForm({
      name: product.name,
      description: product.description,
      category: product.category,
      brand: product.brand,
      price: String(product.price),
      originalPrice: product.originalPrice ? String(product.originalPrice) : '',
      stock: String(product.stock),
      imageUrl: product.imageUrl,
    });
    setError(null);
    setSuccess(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category,
      brand: form.brand.trim(),
      price: Number(form.price),
      originalPrice: form.originalPrice === '' ? null : Number(form.originalPrice),
      stock: Number(form.stock),
      imageUrl: form.imageUrl.trim(),
    };
    try {
      if (editingId) {
        await productsApi.updateProduct(editingId, payload);
        setSuccess('Produit modifié.');
      } else {
        await productsApi.createProduct(payload);
        setSuccess('Produit créé.');
      }
      resetForm();
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, "Impossible d'enregistrer le produit."));
    } finally {
      setSaving(false);
    }
  };

  const [restockQty, setRestockQty] = useState({});

  // Ajoute une quantité au stock d'un produit existant (même en rupture), sans le recréer.
  const handleRestock = async (product) => {
    const qty = Number(restockQty[product.id]);
    if (!Number.isInteger(qty) || qty < 1) {
      setError('Indiquez une quantité entière supérieure ou égale à 1.');
      return;
    }
    setError(null);
    setSuccess(null);
    try {
      await productsApi.updateProduct(product.id, {
        name: product.name,
        description: product.description,
        category: product.category,
        brand: product.brand,
        price: Number(product.price),
        originalPrice: product.originalPrice ? Number(product.originalPrice) : null,
        stock: product.stock + qty,
        imageUrl: product.imageUrl || '',
      });
      setRestockQty((prev) => ({ ...prev, [product.id]: '' }));
      setSuccess(`Stock de « ${product.name} » augmenté de ${qty} (nouveau stock : ${product.stock + qty}).`);
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, 'Impossible de réapprovisionner le produit.'));
    }
  };

  const handleDelete = async (product) => {
    if (!window.confirm(`Supprimer définitivement « ${product.name} » ?`)) return;
    setError(null);
    setSuccess(null);
    try {
      await productsApi.deleteProduct(product.id);
      setSuccess('Produit supprimé.');
      if (editingId === product.id) resetForm();
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, 'Impossible de supprimer le produit.'));
    }
  };

  return (
    <div className="catalog-page">
      <h1>Gestion des produits</h1>
      <p className="catalog-muted">
        <Link to="/admin/categories" className="catalog-btn">Gérer les catégories</Link>
      </p>

      <form onSubmit={handleSubmit} className="admin-grid-form" aria-label="Formulaire produit">
        <div className="admin-field">
          <label className="catalog-label" htmlFor="p-name">Nom</label>
          <input id="p-name" className="catalog-input" value={form.name} onChange={setField('name')} maxLength={120} required />
        </div>
        <div className="admin-field">
          <label className="catalog-label" htmlFor="p-brand">Marque</label>
          <input id="p-brand" className="catalog-input" value={form.brand} onChange={setField('brand')} maxLength={50} required />
        </div>
        <div className="admin-field">
          <label className="catalog-label" htmlFor="p-category">Catégorie</label>
          <select id="p-category" className="catalog-input" value={form.category} onChange={setField('category')} required>
            <option value="">— Choisir —</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>
          {categories.length === 0 && (
            <small className="catalog-muted">Créez d'abord une catégorie.</small>
          )}
        </div>
        <div className="admin-field">
          <label className="catalog-label" htmlFor="p-price">Prix (MAD)</label>
          <input id="p-price" className="catalog-input" type="number" min="0.01" max="1000000" step="0.01" value={form.price} onChange={setField('price')} required />
        </div>
        <div className="admin-field">
          <label className="catalog-label" htmlFor="p-original-price">Ancien prix (MAD, optionnel)</label>
          <input id="p-original-price" className="catalog-input" type="number" min="0.01" max="1000000" step="0.01" value={form.originalPrice} onChange={setField('originalPrice')} />
          <small className="catalog-muted">Doit être supérieur au prix : affiche la remise sur le catalogue.</small>
        </div>
        <div className="admin-field">
          <label className="catalog-label" htmlFor="p-stock">Stock</label>
          <input id="p-stock" className="catalog-input" type="number" min="0" max="100000" step="1" value={form.stock} onChange={setField('stock')} required />
        </div>
        <div className="admin-field">
          <label className="catalog-label" htmlFor="p-image">Image (URL https)</label>
          <input id="p-image" className="catalog-input" type="url" pattern="https://.*" value={form.imageUrl} onChange={setField('imageUrl')} maxLength={500} />
        </div>
        <div className="admin-field full">
          <label className="catalog-label" htmlFor="p-description">Description</label>
          <textarea id="p-description" className="catalog-input" rows={4} value={form.description} onChange={setField('description')} maxLength={2000} required />
        </div>
        <div className="full admin-actions">
          <button type="submit" className="catalog-btn" disabled={saving}>
            {saving ? 'Enregistrement...' : editingId ? 'Enregistrer les modifications' : 'Ajouter le produit'}
          </button>
          {editingId && (
            <button type="button" className="catalog-btn catalog-btn-secondary" onClick={resetForm}>Annuler</button>
          )}
        </div>
      </form>

      {error && <p role="alert" className="catalog-error">{error}</p>}
      {success && <p role="status" className="catalog-success">{success}</p>}

      <div className="admin-filters">
        <input
          type="search"
          className="catalog-input"
          placeholder="Rechercher un produit (nom, marque, catégorie)…"
          aria-label="Rechercher un produit"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="catalog-input" aria-label="Filtrer par catégorie" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="">Toutes les catégories</option>
          {categories.map((c) => {
            const name = typeof c === 'string' ? c : c.name;
            return <option key={name} value={name}>{name}</option>;
          })}
        </select>
        <select className="catalog-input" aria-label="Filtrer par stock" value={stockFilter} onChange={(e) => setStockFilter(e.target.value)}>
          <option value="">Tous les stocks</option>
          <option value="in">En stock</option>
          <option value="low">Stock faible (5 ou moins)</option>
          <option value="out">En rupture</option>
        </select>
        {filtersActive && (
          <button type="button" className="catalog-btn catalog-btn-secondary" onClick={() => { setSearch(''); setCategoryFilter(''); setStockFilter(''); }}>
            Effacer les filtres
          </button>
        )}
      </div>
      <p className="catalog-muted" role="status">
        {filteredProducts.length} produit{filteredProducts.length > 1 ? 's' : ''}
        {filtersActive ? ` sur ${products.length} chargé${products.length > 1 ? 's' : ''}` : ''}
        {filtersActive && nextCursor ? ' (chargement des autres produits…)' : ''}
      </p>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Nom</th><th>Marque</th><th>Catégorie</th><th>Prix</th><th>Stock</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredProducts.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td>{p.brand}</td>
                <td>{p.category}</td>
                <td>{formatMAD(p.price)}</td>
                <td>
                  {p.stock}
                  {p.stock === 0 && <strong className="catalog-error"> · Rupture</strong>}
                </td>
                <td>
                  <div className="admin-actions">
                    <input
                      type="number"
                      min="1"
                      max="100000"
                      step="1"
                      className="catalog-input admin-restock-input"
                      placeholder="Qté"
                      aria-label={`Quantité à ajouter au stock de ${p.name}`}
                      value={restockQty[p.id] ?? ''}
                      onChange={(e) => setRestockQty((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    />
                    <button type="button" className="catalog-btn" onClick={() => handleRestock(p)}>+ Stock</button>
                    <button type="button" className="catalog-btn catalog-btn-secondary" onClick={() => startEdit(p)}>Modifier</button>
                    <button type="button" className="catalog-btn catalog-btn-danger" onClick={() => handleDelete(p)}>Supprimer</button>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && filteredProducts.length === 0 && (
              <tr><td colSpan={6} className="catalog-muted">{filtersActive ? 'Aucun produit ne correspond à ces filtres.' : 'Aucun produit.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {nextCursor && (
        <p>
          <button type="button" className="catalog-btn catalog-btn-secondary" disabled={loading} onClick={() => load(nextCursor)}>
            {loading ? 'Chargement...' : 'Charger plus'}
          </button>
        </p>
      )}
    </div>
  );
};

export default AdminProducts;
