import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, ClipboardList, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import ordersApi from '../../services/ordersApi';
import paymentsApi from '../../services/paymentsApi';
import PaymentSimulation from '../payments/PaymentSimulation';
import '../cart/purchase.css';

const labels = {
  AWAITING_PAYMENT: 'EN ATTENTE DE PAIEMENT', PAID: 'PAYÉE', PROCESSING: 'EN PRÉPARATION',
  SHIPPED: 'EXPÉDIÉE', DELIVERED: 'LIVRÉE', CANCELLED: 'ANNULÉE',
};
const adminTransitions = {
  AWAITING_PAYMENT: ['CANCELLED'],
  PAID: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
};
const formatPrice = (amount, currency = 'MAD') => new Intl.NumberFormat('fr-MA', {
  style: 'currency', currency, minimumFractionDigits: 2,
}).format((Number(amount) || 0) / 100);

export const OrdersPage = () => {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const [orders, setOrders] = useState([]);
  const [selected, setSelected] = useState(null);
  const [payment, setPayment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await ordersApi.list(isAdmin);
      setOrders(data);
      if (id) setSelected(await ordersApi.get(id));
      else setSelected(null);
    } catch (err) {
      setError(err.message || 'Les commandes ne sont pas disponibles.');
    } finally {
      setLoading(false);
    }
  }, [id, isAdmin]);

  useEffect(() => { loadOrders(); }, [loadOrders]);
  useEffect(() => { setPayment(null); }, [id]);

  const cancelOrder = async (orderId) => {
    setWorking(true);
    setError('');
    try {
      await ordersApi.cancel(orderId);
      setPayment(null);
      await loadOrders();
    } catch (err) {
      setError(err.message || 'La commande ne peut pas être annulée.');
    } finally {
      setWorking(false);
    }
  };

  const startPayment = async (order) => {
    setWorking(true);
    setError('');
    try { setPayment(await paymentsApi.create(order.id, 'SIMULATED')); }
    catch (err) { setError(err.message || 'Le paiement simulé ne peut pas être lancé.'); }
    finally { setWorking(false); }
  };

  const updateStatus = async (orderId, status) => {
    setWorking(true);
    setError('');
    try {
      await ordersApi.updateStatus(orderId, status);
      await loadOrders();
    } catch (err) {
      setError(err.message || 'Le statut de commande n’a pas pu être modifié.');
    } finally {
      setWorking(false);
    }
  };

  const onPaymentComplete = async (updatedPayment) => {
    setPayment(updatedPayment);
    if (updatedPayment.status === 'SUCCEEDED') await loadOrders();
  };

  const shownOrder = selected;

  return (
    <main className="purchase-page">
      <header className="purchase-header">
        <p className="purchase-eyebrow">ESPACE CLIENT SECURETECH</p>
        <h1>{id ? 'DÉTAIL DE LA COMMANDE' : 'MES COMMANDES'}</h1>
        <p>Consultez le suivi, le statut et le détail de vos achats.</p>
      </header>
      {error && <p className="purchase-error" role="alert">{error}</p>}
      {loading ? <p className="purchase-loading">CHARGEMENT DES COMMANDES…</p> : id && !shownOrder ? (
        <section className="purchase-empty"><h2>COMMANDE INTROUVABLE</h2><Link to="/orders" className="purchase-button purchase-button-primary">RETOUR À MES COMMANDES</Link></section>
      ) : id && shownOrder ? (
        <section className="purchase-order-detail">
          <div className="purchase-order-heading">
            <div><p className="purchase-eyebrow">RÉFÉRENCE {shownOrder.id}</p><h2>{labels[shownOrder.status] || shownOrder.status}</h2></div>
            <strong>{formatPrice(shownOrder.totalMinor, shownOrder.currency)}</strong>
          </div>
          <div className="purchase-order-items">
            {(shownOrder.items || []).map((item) => <div key={item.productId} className="purchase-summary-row"><span>{item.name} × {item.quantity}</span><strong>{formatPrice(item.lineTotalMinor, shownOrder.currency)}</strong></div>)}
          </div>
          <div className="purchase-address"><p className="purchase-eyebrow">LIVRÉ À</p><p>{shownOrder.shippingAddress?.recipient}<br />{shownOrder.shippingAddress?.line1}{shownOrder.shippingAddress?.line2 ? `, ${shownOrder.shippingAddress.line2}` : ''}<br />{shownOrder.shippingAddress?.postalCode} {shownOrder.shippingAddress?.city} · {shownOrder.shippingAddress?.countryCode}</p></div>
          {isAdmin && adminTransitions[shownOrder.status]?.length > 0 && (
            <div className="purchase-admin-status">
              <p className="purchase-eyebrow">GESTION ADMINISTRATEUR</p>
              <div>{adminTransitions[shownOrder.status].map((status) => <button key={status} type="button" className="purchase-button purchase-button-outline" disabled={working} onClick={() => updateStatus(shownOrder.id, status)}>{working ? 'MISE À JOUR…' : `PASSER À « ${labels[status] || status} »`}</button>)}</div>
            </div>
          )}
          {payment && <PaymentSimulation payment={payment} onComplete={onPaymentComplete} />}
          {shownOrder.status === 'AWAITING_PAYMENT' && (!payment || payment.status === 'FAILED') && <button type="button" className="purchase-button purchase-button-primary" disabled={working} onClick={() => startPayment(shownOrder)}>{working ? 'CHARGEMENT…' : 'REPRENDRE LE PAIEMENT SIMULÉ'} <ArrowRight size={16} /></button>}
          {shownOrder.status === 'AWAITING_PAYMENT' && !isAdmin && <button type="button" className="purchase-button purchase-button-outline" disabled={working} onClick={() => cancelOrder(shownOrder.id)}><XCircle size={16} /> ANNULER LA COMMANDE</button>}
          <Link to="/orders" className="purchase-back-link"><ArrowRight size={15} /> TOUTES MES COMMANDES</Link>
        </section>
      ) : orders.length ? (
        <section className="purchase-orders-list">
          {orders.map((order) => (
            <article className="purchase-order-card" key={order.id}>
              <div className="purchase-order-card-head">
                <div><p className="purchase-eyebrow">COMMANDE {order.id}</p><span className={`purchase-status purchase-status-${order.status?.toLowerCase()}`}>{labels[order.status] || order.status}</span></div>
                <strong>{formatPrice(order.totalMinor, order.currency)}</strong>
              </div>
              <p className="purchase-muted">{order.items?.length || 0} référence{order.items?.length === 1 ? '' : 's'} · {order.createdAt ? new Date(order.createdAt).toLocaleDateString('fr-FR') : 'Date indisponible'}</p>
              <div className="purchase-order-card-actions">
                <Link to={`/orders/${order.id}`} className="purchase-button purchase-button-outline">DÉTAIL <ArrowRight size={15} /></Link>
                {order.status === 'AWAITING_PAYMENT' && <button className="purchase-button purchase-button-primary" type="button" disabled={working} onClick={() => startPayment(order)}>PAYER (SIMULATION)</button>}
                {order.status === 'AWAITING_PAYMENT' && !isAdmin && <button className="purchase-text-button" type="button" disabled={working} onClick={() => cancelOrder(order.id)}>ANNULER</button>}
              </div>
            </article>
          ))}
          {payment && <PaymentSimulation payment={payment} onComplete={onPaymentComplete} />}
        </section>
      ) : (
        <section className="purchase-empty"><ClipboardList size={38} /><h2>AUCUNE COMMANDE POUR LE MOMENT</h2><p>Vos achats finalisés apparaîtront ici.</p><Link className="purchase-button purchase-button-primary" to="/">EXPLORER LE CATALOGUE</Link></section>
      )}
    </main>
  );
};

export default OrdersPage;
