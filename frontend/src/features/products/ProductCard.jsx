import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShoppingBag, ArrowRight, Eye } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';

export const ProductCard = ({ product }) => {
  const { addToCart } = useCart();
  const { isAdmin } = useAuth();
  const [isWishlisted, setIsWishlisted] = useState(false);

  // Les prix du catalogue sont déjà exprimés dans la devise retournée par l'API.
  const formatMAD = (amount) => {
    if (!amount) return 'MAD 0.00';
    return 'MAD ' + Number(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  // Remise : pourcentage fourni, sinon calculé à partir de l'ancien prix (renvoyé par l'API si le produit est en promotion).
  const discount = product.discountPercentage ||
    (product.originalPrice && product.originalPrice > product.price
      ? Math.round((1 - product.price / product.originalPrice) * 100)
      : null);

  return (
    <article className={`adidas-card${product.inStock ? '' : ' adidas-card-soldout'}`}>
      <div className="adidas-card-img-box">
        {!product.inStock && (
          <span className="adidas-badge-soldout" role="status">Rupture de stock</span>
        )}
        {discount && (
          <span className="adidas-badge-discount">
            -{discount}%
          </span>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setIsWishlisted(!isWishlisted);
          }}
          className="adidas-wishlist-btn"
          aria-label="Ajouter aux favoris"
          title="Ajouter aux favoris"
        >
          <Heart
            size={18}
            fill={isWishlisted ? '#000000' : 'none'}
            stroke="#000000"
            strokeWidth={1.75}
          />
        </button>

        <Link to={`/products/${product.id}`} aria-label={`Voir ${product.name}`}>
          {product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt={product.name}
              className="adidas-card-img"
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="adidas-card-img catalog-no-image">Image indisponible</div>
          )}
        </Link>

        {product.inStock && !isAdmin && (
          <button
            onClick={() => addToCart(product)}
            className="adidas-hover-action"
            title="Ajouter directement au panier"
          >
            <ShoppingBag size={14} />
            <span>Ajouter au panier</span>
            <ArrowRight size={14} />
          </button>
        )}
      </div>

      <div className="adidas-card-info">
        <h3 className="adidas-card-title" title={product.name}>
          {product.name}
        </h3>

        <div className="adidas-card-pricing">
          {discount ? (
            <>
              <span className="adidas-price-sale">{formatMAD(product.price)}</span>
              <span className="adidas-price-original">
                {formatMAD(product.originalPrice || product.price * 1.15)}
              </span>
            </>
          ) : (
            <span className="adidas-price-regular">{formatMAD(product.price)}</span>
          )}
        </div>

        <p className="adidas-card-subtitle">
          {product.brand} • {product.category}
          {!product.inStock && ' • Rupture de stock'}
        </p>

        {product.ratingCount > 0 && (
          <p className="adidas-card-subtitle" aria-label={`Note moyenne ${product.ratingAverage.toFixed(1)} sur 5`}>
            ★ {product.ratingAverage.toFixed(1)} ({product.ratingCount} avis)
          </p>
        )}

        <div className="adidas-card-actions">
          <Link to={`/products/${product.id}`} className="adidas-card-btn-spec">
            <Eye size={12} />
            <span>Voir la fiche</span>
          </Link>
        </div>
      </div>
    </article>
  );
};

export default ProductCard;
