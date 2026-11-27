import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquareText, Star, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import reviewsApi from '../../services/reviewsApi';
import '../cart/purchase.css';

export const ProductReviews = ({ productId }) => {
  const { isAuthenticated } = useAuth();
  const [data, setData] = useState({ reviews: [], count: 0, averageRating: 0 });
  const [myReview, setMyReview] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!isAuthenticated) { setLoading(false); return; }
    setLoading(true);
    setError('');
    try {
      const [reviews, mine] = await Promise.all([reviewsApi.list(productId), reviewsApi.mine(productId)]);
      setData(reviews);
      setMyReview(mine?.id ? mine : null);
    } catch (err) {
      setError(err.message || 'Les avis ne peuvent pas être chargés.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, productId]);

  useEffect(() => { load(); }, [load]);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await reviewsApi.create(productId, { rating, comment: comment.trim() });
      setComment('');
      await load();
    } catch (err) {
      setError(err.message || 'Votre avis n’a pas pu être publié.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    setError('');
    try {
      await reviewsApi.remove(productId);
      setMyReview(null);
      await load();
    } catch (err) {
      setError(err.message || 'Votre avis n’a pas pu être supprimé.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="product-reviews" aria-labelledby="reviews-title">
      <div className="purchase-section-kicker"><MessageSquareText size={16} /> RETOURS DE LA COMMUNAUTÉ</div>
      <div className="reviews-heading">
        <h4 id="reviews-title">AVIS CLIENTS</h4>
        {!loading && <span><Star size={15} fill="currentColor" /> {Number(data.averageRating || 0).toFixed(1)} · {data.count || 0} avis</span>}
      </div>

      {!isAuthenticated ? (
        <p className="purchase-muted">Connectez-vous pour consulter et publier les avis clients. <Link to="/login">Se connecter</Link></p>
      ) : loading ? <p className="purchase-muted">CHARGEMENT DES AVIS…</p> : (
        <>
          {error && <p className="purchase-error" role="alert">{error}</p>}
          {myReview ? (
            <div className="review-own">
              <p className="review-stars" aria-label={`Votre note : ${myReview.rating} sur 5`}>{'★'.repeat(myReview.rating)}<span>{'★'.repeat(5 - myReview.rating)}</span></p>
              <p>{myReview.comment || 'Vous avez publié une note sans commentaire.'}</p>
              <small>ACHAT VÉRIFIÉ</small>
              <button type="button" className="purchase-text-button" disabled={saving} onClick={remove}><Trash2 size={14} /> SUPPRIMER MON AVIS</button>
            </div>
          ) : (
            <form className="review-form" onSubmit={submit}>
              <label>VOTRE NOTE
                <span className="review-rating-picker">
                  {[1, 2, 3, 4, 5].map((value) => <button type="button" key={value} aria-label={`${value} étoile${value > 1 ? 's' : ''}`} aria-pressed={rating === value} onClick={() => setRating(value)}><Star size={20} fill={value <= rating ? 'currentColor' : 'none'} /></button>)}
                </span>
              </label>
              <label>COMMENTAIRE (FACULTATIF)<textarea maxLength={2000} rows={3} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Partagez votre expérience après réception du produit." /></label>
              <button type="submit" className="purchase-button purchase-button-primary" disabled={saving}>{saving ? 'PUBLICATION…' : 'PUBLIER MON AVIS'}</button>
              <small>La publication est réservée aux commandes livrées.</small>
            </form>
          )}
          <div className="reviews-list">
            {data.reviews?.length ? data.reviews.map((review) => (
              <article className="review-card" key={review.id}>
                <div className="review-card-heading"><span className="review-stars">{'★'.repeat(review.rating)}<span>{'★'.repeat(5 - review.rating)}</span></span>{review.verifiedPurchase && <small>ACHAT VÉRIFIÉ</small>}</div>
                <p>{review.comment || 'Note attribuée sans commentaire.'}</p>
                <time>{review.createdAt ? new Date(review.createdAt).toLocaleDateString('fr-FR') : ''}</time>
              </article>
            )) : <p className="purchase-muted">Aucun avis publié pour le moment.</p>}
          </div>
        </>
      )}
    </section>
  );
};

export default ProductReviews;
