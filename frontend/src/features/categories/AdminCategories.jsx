import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import productsApi from '../../services/productsApi';
import { apiErrorMessage } from '../../utils/format';
import '../products/catalog-pages.css';

/**
 * Gestion des catégories (F2.5), réservée au rôle ADMIN (contrôle serveur sur /api/admin/categories).
 * Le serveur refuse de renommer ou supprimer une catégorie encore utilisée par des produits.
 */
export const AdminCategories = () => {
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const load = useCallback(async () => {
    try {
      setCategories(await productsApi.getCategories());
    } catch (err) {
      setError(apiErrorMessage(err, 'Impossible de charger les catégories.'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const reset = () => {
    setName('');
    setEditingId(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      if (editingId) {
        await productsApi.renameCategory(editingId, name.trim());
        setSuccess('Catégorie renommée.');
      } else {
        await productsApi.createCategory(name.trim());
        setSuccess('Catégorie créée.');
      }
      reset();
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, "Impossible d'enregistrer la catégorie."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (category) => {
    if (!window.confirm(`Supprimer la catégorie « ${category.name} » ?`)) return;
    setError(null);
    setSuccess(null);
    try {
      await productsApi.deleteCategory(category.id);
      setSuccess('Catégorie supprimée.');
      if (editingId === category.id) reset();
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, 'Impossible de supprimer la catégorie.'));
    }
  };

  return (
    <div className="catalog-page">
      <h1>Gestion des catégories</h1>
      <p className="catalog-muted">
        <Link to="/admin/products" className="catalog-btn">Gérer les produits</Link>
      </p>

      <form onSubmit={handleSubmit} className="catalog-form" aria-label="Formulaire catégorie">
        <label className="catalog-label" htmlFor="c-name">
          {editingId ? 'Nouveau nom' : 'Nom de la catégorie'}
        </label>
        <input
          id="c-name"
          className="catalog-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={50}
          required
        />
        <div className="admin-actions">
          <button type="submit" className="catalog-btn" disabled={saving}>
            {saving ? 'Enregistrement...' : editingId ? 'Renommer' : 'Ajouter'}
          </button>
          {editingId && (
            <button type="button" className="catalog-btn catalog-btn-secondary" onClick={reset}>Annuler</button>
          )}
        </div>
      </form>

      {error && <p role="alert" className="catalog-error">{error}</p>}
      {success && <p role="status" className="catalog-success">{success}</p>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr><th>Catégorie</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td>
                  <div className="admin-actions">
                    <button type="button" className="catalog-btn catalog-btn-secondary" onClick={() => { setEditingId(c.id); setName(c.name); }}>Renommer</button>
                    <button type="button" className="catalog-btn catalog-btn-danger" onClick={() => handleDelete(c)}>Supprimer</button>
                  </div>
                </td>
              </tr>
            ))}
            {categories.length === 0 && (
              <tr><td colSpan={2} className="catalog-muted">Aucune catégorie.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AdminCategories;
