import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, LockKeyhole, MapPin } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import ordersApi from '../../services/ordersApi';
import paymentsApi from '../../services/paymentsApi';
import PaymentSimulation from '../payments/PaymentSimulation';
import '../cart/purchase.css';

const initialAddress = (user) => ({
  recipient: [user?.firstName, user?.lastName].filter(Boolean).join(' ') || '',
  line1: '', line2: '', city: '', postalCode: '', countryCode: 'MA',
});

const formatPrice = (amount, currency = 'MAD') => new Intl.NumberFormat('fr-MA', {
  style: 'currency', currency, minimumFractionDigits: 2,
}).format((Number(amount) || 0) / 100);

export const CheckoutPage = () => {
  const { user } = useAuth();
  const { cartItems, refreshCart, isCartLoading } = useCart();
  const [address, setAddress] = useState(() => initialAddress(user));
  const [order, setOrder] = useState(null);
  const [payment, setPayment] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Une seule clé par passage en caisse : un double clic ou un nouvel essai ne crée jamais deux commandes.
  // getRandomValues : hasard sécurisé, disponible aussi hors HTTPS (contrairement à randomUUID).
  const idempotencyKey = useRef(Array.from(
    globalThis.crypto.getRandomValues(new Uint8Array(16)),
    (byte) => byte.toString(16).padStart(2, '0'),
  ).join(''));

  const startPayment = async (orderId) => {
    setError('');
    const created = await paymentsApi.create(orderId, 'SIMULATED');
    setPayment(created);
  };

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const createdOrder = await ordersApi.create({
        ...address,
        line2: address.line2.trim() || undefined,
        countryCode: address.countryCode.trim().toUpperCase(),
      }, idempotencyKey.current);
      setOrder(createdOrder);
      await refreshCart();
      await startPayment(createdOrder.id);
    } catch (err) {
      setError(err.message || 'La commande n’a pas pu être créée.');
    } finally {
      setLoading(false);
    }
  };

  const onPaymentComplete = (updated) => {
    setPayment(updated);
    if (updated.status === 'SUCCEEDED') setOrder((current) => current ? { ...current, status: 'PAID' } : current);
  };

  if (!order && isCartLoading) {
    return <main className="purchase-page"><p className="purchase-loading">SYNCHRONISATION DU PANIER…</p></main>;
  }

  if (!order && cartItems.length === 0) {
    return <main className="purchase-page"><section className="purchase-empty"><h1>AUCUN ARTICLE À COMMANDER</h1><p>Ajoutez un produit au panier avant de continuer.</p><Link className="purchase-button purchase-button-primary" to="/">RETOURNER AU CATALOGUE</Link></section></main>;
  }

  return (
    <main className="purchase-page">
      <header className="purchase-header">
        <p className="purchase-eyebrow">FINALISER VOTRE ACHAT</p>
        <h1>COMMANDE & PAIEMENT</h1>
        <p>Les prix sont vérifiés côté serveur avant la création de la commande.</p>
      </header>

      {order ? (
        <section className="purchase-checkout-result">
          <div className="purchase-success-mark"><LockKeyhole size={24} /></div>
          <p className="purchase-eyebrow">COMMANDE {order.id}</p>
          <h2>{order.status === 'PAID' ? 'COMMANDE CONFIRMÉE' : 'COMMANDE CRÉÉE'}</h2>
          <p className="purchase-muted">Montant : <strong>{formatPrice(order.totalMinor, order.currency)}</strong></p>
          {payment ? (
            <PaymentSimulation payment={payment} onComplete={onPaymentComplete} />
          ) : (
            <div className="purchase-notice" role="alert">
              <p>{error || 'La commande est enregistrée, mais la session de paiement n’a pas pu être créée.'}</p>
              <button className="purchase-button purchase-button-primary" type="button" disabled={loading} onClick={() => startPayment(order.id)}>
                {loading ? 'CHARGEMENT…' : 'RÉESSAYER LE PAIEMENT'}
              </button>
            </div>
          )}
          {payment?.status === 'FAILED' && <button className="purchase-button purchase-button-primary" type="button" disabled={loading} onClick={() => startPayment(order.id)}>RÉESSAYER LE PAIEMENT</button>}
          <Link className="purchase-button purchase-button-outline" to={`/orders/${order.id}`}>VOIR MES COMMANDES <ArrowRight size={16} /></Link>
        </section>
      ) : (
        <div className="purchase-grid purchase-checkout-grid">
          <form className="purchase-form" onSubmit={submit}>
            <div className="purchase-section-kicker"><MapPin size={16} /> ADRESSE DE LIVRAISON</div>
            <div className="purchase-form-grid">
              <label className="purchase-field purchase-field-wide">NOM DU DESTINATAIRE *<input required maxLength="100" value={address.recipient} onChange={(e) => setAddress({ ...address, recipient: e.target.value })} autoComplete="name" /></label>
              <label className="purchase-field purchase-field-wide">ADRESSE *<input required maxLength="180" value={address.line1} onChange={(e) => setAddress({ ...address, line1: e.target.value })} autoComplete="address-line1" /></label>
              <label className="purchase-field purchase-field-wide">COMPLÉMENT D’ADRESSE<input maxLength="180" value={address.line2} onChange={(e) => setAddress({ ...address, line2: e.target.value })} autoComplete="address-line2" /></label>
              <label className="purchase-field">VILLE *<input required maxLength="100" value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} autoComplete="address-level2" /></label>
              <label className="purchase-field">CODE POSTAL *<input required maxLength="24" value={address.postalCode} onChange={(e) => setAddress({ ...address, postalCode: e.target.value })} autoComplete="postal-code" /></label>
              <label className="purchase-field">PAYS (CODE ISO) *<input required minLength="2" maxLength="2" value={address.countryCode} onChange={(e) => setAddress({ ...address, countryCode: e.target.value.toUpperCase() })} autoComplete="country" /></label>
            </div>
            {error && <p className="purchase-error" role="alert">{error}</p>}
            <button className="purchase-button purchase-button-primary purchase-full" type="submit" disabled={loading || !cartItems.length}>
              {loading ? 'CRÉATION EN COURS…' : 'CRÉER LA COMMANDE'} <ArrowRight size={17} />
            </button>
            <Link className="purchase-back-link" to="/cart"><ArrowLeft size={15} /> RETOUR AU PANIER</Link>
          </form>

          <aside className="purchase-summary">
            <p className="purchase-eyebrow">PAIEMENT SANS RISQUE</p>
            <h2>MODE SIMULÉ</h2>
            <p className="purchase-muted">Le projet ne réalise aucune transaction réelle. Vous choisirez ensuite de simuler un paiement accepté ou refusé.</p>
            <div className="purchase-security-note"><LockKeyhole size={18} /><span>Aucune donnée bancaire n’est demandée ni enregistrée.</span></div>
            <div className="purchase-order-mini">
              {cartItems.map((item) => <p key={item.id}><span>{item.name} × {item.quantity}</span><strong>{item.quantity}</strong></p>)}
            </div>
          </aside>
        </div>
      )}
    </main>
  );
};

export default CheckoutPage;
