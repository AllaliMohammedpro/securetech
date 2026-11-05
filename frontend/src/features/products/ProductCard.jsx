import React, { useState } from 'react';
import { Heart, ShoppingBag, ArrowRight, Eye } from 'lucide-react';
import { useCart } from '../../context/CartContext';

export const ProductCard = ({ product, onQuickView }) => {
  const { addToCart } = useCart();
  const [isWishlisted, setIsWishlisted] = useState(false);

  // Formatage du prix au format Adidas MA (ex: MAD 864.00)
  const formatMAD = (amount) => {
    if (!amount) return 'MAD 0.00';
    const val = amount < 4000 ? amount * 10 : amount;
    return 'MAD ' + Number(val).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const discount = product.discountPercentage || 
    (product.originalPrice && product.originalPrice > product.price 
      ? Math.round((1 - product.price / product.originalPrice) * 100) 
      : null);

  const getSubtitle = () => {
    switch (product.category) {
      case 'phones':
        return 'Originals • Smartphones';
      case 'computers':
        return 'Performance • Laptops';
      case 'printers':
        return 'Multifonction • Imprimantes';
      case 'audio':
        return 'Originals • Audio';
      default:
        return 'Originals • Électronique';
    }
  };

  return (
    <article className="adidas-card">
      {/* 1. Image Container (Boîte grise #ebedee avec badge en bas à gauche et cœur en haut à droite) */}
      <div className="adidas-card-img-box">
        {/* Badge de remise en bas à gauche (style "-40%" ou "-30%" du screenshot) */}
        {discount && (
          <span className="adidas-badge-discount">
            -{discount}%
          </span>
        )}

        {/* Bouton Wishlist Coeur en haut à droite */}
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

        {/* Image du produit centrée */}
        <img
          src={product.imageUrl}
          alt={product.name}
          className="adidas-card-img"
          loading="lazy"
        />

        {/* Bouton d'action rapide Adidas au survol */}
        <button
          onClick={() => addToCart(product)}
          className="adidas-hover-action"
          title="Ajouter directement au panier"
        >
          <ShoppingBag size={14} />
          <span>Ajouter au panier</span>
          <ArrowRight size={14} />
        </button>
      </div>

      {/* 2. Informations Produit (Sous l'image, aligné à gauche, typographie Adidas majuscule) */}
      <div className="adidas-card-info">
        {/* Titre en majuscules (ex: CHAUSSURE SAMBA LT -> APPLE IPHONE 16 PRO MAX) */}
        <h3 className="adidas-card-title" title={product.name}>
          {product.name}
        </h3>

        {/* Ligne des Prix (Rouge pour le prix soldé, gris barré pour l'original) */}
        <div className="adidas-card-pricing">
          {discount ? (
            <>
              <span className="adidas-price-sale">
                {formatMAD(product.price)}
              </span>
              <span className="adidas-price-original">
                {formatMAD(product.originalPrice || product.price * 1.15)}
              </span>
            </>
          ) : (
            <span className="adidas-price-regular">
              {formatMAD(product.price)}
            </span>
          )}
        </div>

        {/* Sous-titre catégorie / gamme (ex: Originals, Hommes Running) */}
        <p className="adidas-card-subtitle">
          {getSubtitle()}
        </p>

        {/* Boutons d'action complémentaires discrets */}
        <div className="adidas-card-actions">
          <button
            onClick={() => onQuickView && onQuickView(product)}
            className="adidas-card-btn-spec"
          >
            <Eye size={12} />
            <span>Fiche Technique</span>
          </button>
        </div>
      </div>
    </article>
  );
};

export default ProductCard;
