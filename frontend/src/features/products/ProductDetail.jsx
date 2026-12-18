import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ShoppingBag, ArrowLeft } from 'lucide-react';
import productsApi from '../../services/productsApi';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { apiErrorMessage, apiErrorStatus, formatMAD } from '../../utils/format';
import ReviewList from '../reviews/ReviewList';
import ReviewForm from '../reviews/ReviewForm';
import './catalog-pages.css';

/**
 * Fiche produit publique : détail, avis clients et formulaire d'avis (connecté uniquement).
 */
export const ProductDetail = () => {
  const { id } = useParams();
  const { isAuthenticated, isAdmin } = useAuth();
  const { addToCart } = useCart();

  const [product, setProduct] = useState(null);
  const [reviews, setReviews] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reviewError, setReviewError] = useState(null);

  const loadReviews = useCallback(async () => {
    try {
      setReviews(await productsApi.getReviews(id));
    } catch {
      setReviews(null);
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    productsApi
      .getProductById(id)
      .then((p) => {
        if (!cancelled) setProduct(p);
      })
      .catch((err) => {
        if (!cancelled) {
          setProduct(null);
          setError(
            apiErrorStatus(err) === 404
              ? 'Ce produit est introuvable.'
              : apiErrorMessage(err, 'Le produit est momentanément indisponible.')
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    loadReviews();
    return () => {
      cancelled = true;
    };
  }, [id, loadReviews]);

  const handleDeleteReview = async () => {
    setReviewError(null);
    try {
      await productsApi.deleteMyReview(id);
      await loadReviews();
    } catch (err) {
      setReviewError(apiErrorMessage(err, 'Aucun avis de votre part à supprimer pour ce produit.'));
    }
  };

  if (loading) {
    return <p className="catalog-page catalog-muted">Chargement du produit...</p>;
  }

  if (error || !product) {
    return (
      <div className="catalog-page">
        <p role="alert" className="catalog-error">{error || 'Ce produit est introuvable.'}</p>
        <Link to="/" className="catalog-btn"><ArrowLeft size={14} /> Retour au catalogue</Link>
      </div>
    );
  }

  return (
    <div className="catalog-page">
      <Link to="/" className="catalog-btn catalog-btn-back"><ArrowLeft size={14} /> Retour au catalogue</Link>

      <section className="product-detail">
        <div className="product-detail-media">
          {product.imageUrl ? (
            <img src={product.imageUrl} alt={product.name} referrerPolicy="no-referrer" />
          ) : (
            <div className="catalog-no-image">Image indisponible</div>
          )}
        </div>

        <div className="product-detail-info">
          <p className="catalog-muted">{product.brand} • {product.category}</p>
          <h1>{product.name}</h1>
          <p className="product-detail-price">
            {formatMAD(product.price)}
            {product.originalPrice > product.price && (
              <>
                {' '}
                <span className="adidas-price-original">{formatMAD(product.originalPrice)}</span>
                {' '}
                <span className="adidas-price-sale">
                  -{Math.round((1 - product.price / product.originalPrice) * 100)}%
                </span>
              </>
            )}
          </p>
          <p className="product-detail-description">{product.description}</p>
          <p className={product.inStock ? 'catalog-success' : 'catalog-error'}>
            {product.inStock ? `En stock (${product.stock})` : 'Rupture de stock'}
          </p>
          {!isAdmin && (
            <button
              type="button"
              className="catalog-btn"
              disabled={!product.inStock}
              onClick={() => addToCart(product)}
            >
              <ShoppingBag size={14} /> Ajouter au panier
            </button>
          )}
        </div>
      </section>

      <section className="product-reviews" aria-labelledby="reviews-title">
        <h2 id="reviews-title">Avis clients</h2>
        <ReviewList summary={reviews} />

        {isAuthenticated ? (
          <>
            <h3>Laisser un avis</h3>
            <p className="catalog-muted">
              Seuls les clients ayant reçu ce produit peuvent publier un avis (un avis par produit).
            </p>
            <ReviewForm productId={id} onSubmitted={loadReviews} />
            <button type="button" className="catalog-link-btn" onClick={handleDeleteReview}>
              Supprimer mon avis
            </button>
            {reviewError && <p role="alert" className="catalog-error">{reviewError}</p>}
          </>
        ) : (
          <p className="catalog-muted">
            <Link to="/login" className="catalog-link">Connectez-vous</Link> pour laisser un avis.
          </p>
        )}
      </section>
    </div>
  );
};

export default ProductDetail;
