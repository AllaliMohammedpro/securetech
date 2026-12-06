import React from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import './purchase.css';

const formatPrice = (amount, currency = 'MAD') => new Intl.NumberFormat('fr-MA', {
  style: 'currency', currency, minimumFractionDigits: 2,
}).format(Number(amount) || 0);

export const CartPage = () => {
  const { isAuthenticated, isAdmin } = useAuth();
  const { cartItems, cartTotal, setQuantity, removeFromCart, clearCart, isCartLoading, toast } = useCart();
  const navigate = useNavigate();

  // L'administrateur gère la boutique : il n'a pas de panier.
  if (isAdmin) return <Navigate to="/" replace />;

  return (
    <main className="purchase-page">
      <header className="purchase-header">
        <p className="purchase-eyebrow">VOTRE SÉLECTION SECURETECH</p>
        <h1>MON PANIER</h1>
        <p>{cartItems.length} référence{cartItems.length === 1 ? '' : 's'} · {cartItems.reduce((n, item) => n + item.quantity, 0)} article{cartItems.reduce((n, item) => n + item.quantity, 0) === 1 ? '' : 's'}</p>
      </header>
      {toast?.type === 'error' && <p className="purchase-error" role="alert">{toast.message}</p>}

      {isCartLoading ? <p className="purchase-loading">SYNCHRONISATION DU PANIER…</p> : cartItems.length === 0 ? (
        <section className="purchase-empty">
          <ShoppingBag size={38} strokeWidth={1.4} />
          <h2>VOTRE PANIER EST VIDE</h2>
          <p>Découvrez la sélection électronique SecureTech et ajoutez vos produits préférés.</p>
          <Link className="purchase-button purchase-button-primary" to="/">DÉCOUVRIR LE CATALOGUE <ArrowRight size={16} /></Link>
        </section>
      ) : (
        <div className="purchase-grid">
          <section className="purchase-list" aria-label="Articles du panier">
            {cartItems.map((item) => {
              const id = String(item.productId || item.id);
              return (
                <article className="purchase-cart-item" key={id}>
                  <div className="purchase-item-image">
                    {item.imageUrl ? <img src={item.imageUrl} alt="" /> : <ShoppingBag size={28} />}
                  </div>
                  <div className="purchase-item-info">
                    <p className="purchase-item-brand">{item.brand || 'SECURETECH'}</p>
                    <h2>{item.name}</h2>
                    <p className="purchase-item-price">{formatPrice(item.price)}</p>
                    <div className="purchase-item-controls">
                      <div className="purchase-quantity" aria-label={`Quantité ${item.quantity}`}>
                        <button type="button" aria-label="Diminuer la quantité" disabled={item.quantity <= 1} onClick={() => setQuantity(id, item.quantity - 1)}><Minus size={14} /></button>
                        <span>{item.quantity}</span>
                        <button type="button" aria-label="Augmenter la quantité" disabled={item.quantity >= 99} onClick={() => setQuantity(id, item.quantity + 1)}><Plus size={14} /></button>
                      </div>
                      <button className="purchase-remove" type="button" onClick={() => removeFromCart(id)}><Trash2 size={15} /> RETIRER</button>
                    </div>
                  </div>
                  <strong className="purchase-line-total">{formatPrice(item.price * item.quantity)}</strong>
                </article>
              );
            })}
            <button className="purchase-text-button" type="button" onClick={clearCart}>VIDER LE PANIER</button>
          </section>

          <aside className="purchase-summary">
            <p className="purchase-eyebrow">RÉCAPITULATIF</p>
            <h2>TOTAL ESTIMÉ</h2>
            <div className="purchase-summary-row"><span>Sous-total</span><strong>{formatPrice(cartTotal)}</strong></div>
            <div className="purchase-summary-row"><span>Livraison</span><strong>OFFERTE</strong></div>
            <div className="purchase-summary-total"><span>Total</span><strong>{formatPrice(cartTotal)}</strong></div>
            {isAuthenticated ? (
              <button className="purchase-button purchase-button-primary purchase-full" type="button" onClick={() => navigate('/checkout')}>
                PASSER LA COMMANDE <ArrowRight size={17} />
              </button>
            ) : (
              <Link className="purchase-button purchase-button-primary purchase-full" to="/login" state={{ from: { pathname: '/checkout' } }}>
                SE CONNECTER POUR COMMANDER <ArrowRight size={17} />
              </Link>
            )}
            <p className="purchase-small-note">Le total final est recalculé par le serveur à partir du catalogue.</p>
          </aside>
        </div>
      )}
    </main>
  );
};

export default CartPage;
