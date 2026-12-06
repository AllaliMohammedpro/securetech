import React from 'react';

const Stars = ({ rating }) => (
  <span className="review-stars" role="img" aria-label={`Note : ${rating} sur 5`}>
    {'★'.repeat(rating)}
    {'☆'.repeat(Math.max(0, 5 - rating))}
  </span>
);

/**
 * Liste des avis d'un produit.
 * Le commentaire est affiché comme TEXTE (JSX échappe le contenu) : aucun HTML brut n'est jamais injecté (S2.2).
 */
export const ReviewList = ({ summary }) => {
  if (!summary || summary.count === 0) {
    return <p className="catalog-muted">Aucun avis pour le moment.</p>;
  }

  return (
    <div>
      <p className="review-summary">
        <Stars rating={Math.round(summary.averageRating)} /> {summary.averageRating.toFixed(1)} / 5 —{' '}
        {summary.count} avis
      </p>
      <ul className="review-list">
        {summary.reviews.map((review) => (
          <li key={review.id} className="review-item">
            <Stars rating={review.rating} />
            {review.verifiedPurchase && <span className="review-badge">Achat vérifié</span>}
            {review.comment && <p className="review-comment">{review.comment}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default ReviewList;
