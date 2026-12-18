import React from 'react';
import { X, ShoppingBag, ArrowRight, ShieldCheck, Truck, RotateCcw } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import ProductReviews from '../reviews/ProductReviews';

export const ProductSpecsModal = ({ product, onClose }) => {
  const { addToCart } = useCart();
  const { isAdmin } = useAuth();

  if (!product) return null;

  const formatMAD = (amount) => {
    if (!amount) return 'MAD 0.00';
    return 'MAD ' + Number(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const discount = product.discountPercentage || 
    (product.originalPrice && product.originalPrice > product.price 
      ? Math.round((1 - product.price / product.originalPrice) * 100) 
      : null);

  return (
    <div className="adidas-modal-overlay" onClick={onClose}>
      <div className="adidas-modal-box" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="adidas-modal-header">
          <div>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1.5px', color: '#767677' }}>
              {product.brand} &bull; {product.category}
            </span>
            <h3 style={{ margin: '4px 0 0 0', fontSize: '1.25rem', fontWeight: 900, textTransform: 'uppercase', color: '#000000', letterSpacing: '-0.01em' }}>
              {product.name}
            </h3>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: '#000000',
              padding: '6px'
            }}
            aria-label="Fermer"
          >
            <X size={24} />
          </button>
        </div>

        {/* Body */}
        <div className="adidas-modal-body">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: '24px', alignItems: 'center' }}>
            <div style={{
              backgroundColor: '#ebedee',
              aspectRatio: '1 / 1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px',
              position: 'relative'
            }}>
              {discount && (
                <span className="adidas-badge-discount">
                  -{discount}%
                </span>
              )}
              <img
                src={product.imageUrl}
                alt={product.name}
                style={{ maxHeight: '85%', maxWidth: '85%', objectFit: 'contain' }}
              />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', marginBottom: '8px' }}>
                <span style={{ fontSize: '1.65rem', fontWeight: 800, color: discount ? '#e32b2b' : '#000000' }}>
                  {formatMAD(product.price)}
                </span>
                {discount && (
                  <span style={{ fontSize: '1rem', textDecoration: 'line-through', color: '#767677' }}>
                    {formatMAD(product.originalPrice || product.price * 1.15)}
                  </span>
                )}
              </div>

              <p style={{ fontSize: '0.875rem', color: '#333333', lineHeight: '1.6', margin: '0 0 16px 0' }}>
                {product.description}
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.78rem', color: '#555555' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldCheck size={16} color="#000000" />
                  <span>{product.warranty || 'Garantie Constructeur 2 Ans Incluse'}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Truck size={16} color="#000000" />
                  <span>Livraison Standard Gratuite & Suivie</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <RotateCcw size={16} color="#000000" />
                  <span>Retours Gratuits sous 30 Jours</span>
                </div>
              </div>
            </div>
          </div>

          {/* Specifications Table */}
          <div style={{ marginTop: '24px' }}>
            <h4 style={{
              fontSize: '0.85rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '1px',
              color: '#000000',
              margin: '0 0 8px 0'
            }}>
              Spécifications Techniques
            </h4>
            <table className="adidas-specs-table">
              <tbody>
                {product.specs && Object.entries(product.specs).map(([k, v]) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ProductReviews productId={product.id} />
        </div>

        {/* Footer with Adidas Black Block Button */}
        <div style={{
          padding: '16px 24px',
          borderTop: '1px solid #ebedee',
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '12px',
          backgroundColor: '#fafafa'
        }}>
          {!isAdmin && (
          <button
            onClick={() => {
              addToCart(product);
              onClose();
            }}
            className="adidas-btn-primary"
            style={{ backgroundColor: '#000000', color: '#ffffff', borderColor: '#000000', width: '100%', justifyContent: 'center' }}
          >
            <ShoppingBag size={16} />
            <span>Ajouter au panier &bull; {formatMAD(product.price)}</span>
            <ArrowRight size={16} />
          </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductSpecsModal;
