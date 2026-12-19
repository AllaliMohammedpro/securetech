import React, { useState } from 'react';
import productsApi from '../../services/productsApi';
import { apiErrorMessage } from '../../utils/format';

const MAX_COMMENT = 2000;

/**
 * Formulaire d'avis (utilisateur connecté). La validation ici n'est qu'une aide ergonomique :
 * le serveur contrôle la note (1-5), la taille, l'achat vérifié et nettoie le texte.
 */
export const ReviewForm = ({ productId, onSubmitted }) => {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    setSuccess(false);
    setSubmitting(true);
    try {
      await productsApi.createReview(productId, { rating: Number(rating), comment: comment.trim() });
      setComment('');
      setSuccess(true);
      if (onSubmitted) await onSubmitted();
    } catch (err) {
      setError(apiErrorMessage(err, "Impossible d'enregistrer votre avis."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="catalog-form" aria-label="Laisser un avis">
      <label className="catalog-label" htmlFor="review-rating">Note</label>
      <select
        id="review-rating"
        value={rating}
        onChange={(e) => setRating(e.target.value)}
        className="catalog-input"
      >
        {[5, 4, 3, 2, 1].map((n) => (
          <option key={n} value={n}>
            {n} / 5
          </option>
        ))}
      </select>

      <label className="catalog-label" htmlFor="review-comment">Commentaire</label>
      <textarea
        id="review-comment"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={MAX_COMMENT}
        rows={4}
        className="catalog-input"
        placeholder="Partagez votre expérience avec ce produit"
      />
      <small className="catalog-muted">{comment.length} / {MAX_COMMENT}</small>

      {error && <p role="alert" className="catalog-error">{error}</p>}
      {success && <p role="status" className="catalog-success">Merci, votre avis a été publié.</p>}

      <button type="submit" disabled={submitting} className="catalog-btn">
        {submitting ? 'Envoi...' : 'Publier mon avis'}
      </button>
    </form>
  );
};

export default ReviewForm;
