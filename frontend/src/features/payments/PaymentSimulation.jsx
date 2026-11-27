import React, { useState } from 'react';
import { CheckCircle2, CircleAlert, CreditCard, ShieldCheck } from 'lucide-react';
import paymentsApi from '../../services/paymentsApi';

const statusLabels = {
  PENDING: 'EN ATTENTE',
  SUCCEEDED: 'RÉUSSI',
  FAILED: 'REFUSÉ',
};

export const PaymentSimulation = ({ payment, onComplete }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const complete = async (outcome) => {
    setLoading(true);
    setError('');
    try {
      const updated = await paymentsApi.complete(payment.id, outcome);
      onComplete?.(updated);
    } catch (err) {
      setError(err.message || 'La simulation du paiement a échoué.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="purchase-payment" aria-labelledby="payment-simulation-title">
      <div className="purchase-section-kicker"><CreditCard size={16} /> PAIEMENT DU PROJET</div>
      <h2 id="payment-simulation-title">Simulation de paiement</h2>
      <p className="purchase-muted">Aucun paiement réel ne sera effectué et aucune donnée bancaire ne vous sera demandée.</p>
      <div className="purchase-payment-meta">
        <span>Référence <strong>{payment.id.slice(0, 12)}…</strong></span>
        <span>État <strong className={`purchase-status purchase-status-${payment.status?.toLowerCase()}`}>{statusLabels[payment.status] || payment.status}</strong></span>
      </div>
      {error && <p className="purchase-error" role="alert"><CircleAlert size={17} />{error}</p>}
      {payment.status === 'PENDING' ? (
        <div className="purchase-payment-actions">
          <button className="purchase-button purchase-button-primary" type="button" disabled={loading} onClick={() => complete('SUCCEEDED')}>
            <CheckCircle2 size={17} /> {loading ? 'TRAITEMENT…' : 'SIMULER UN PAIEMENT RÉUSSI'}
          </button>
          <button className="purchase-button purchase-button-outline" type="button" disabled={loading} onClick={() => complete('FAILED')}>
            SIMULER UN REFUS
          </button>
        </div>
      ) : (
        <p className={`purchase-result purchase-result-${payment.status?.toLowerCase()}`} role="status">
          {payment.status === 'SUCCEEDED' ? <ShieldCheck size={19} /> : <CircleAlert size={19} />}
          {payment.status === 'SUCCEEDED' ? 'Paiement simulé accepté. La commande est confirmée.' : 'Paiement simulé refusé. Vous pourrez réessayer.'}
        </p>
      )}
    </section>
  );
};

export default PaymentSimulation;
