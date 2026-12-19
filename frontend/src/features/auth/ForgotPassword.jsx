import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle, ArrowRight } from 'lucide-react';
import api from '../../services/api';
import './auth.css';

/**
 * Mot de passe oublié : demande d'un lien de réinitialisation par email.
 * La réponse du serveur est identique que le compte existe ou non (anti-énumération).
 */
export const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!email.trim()) {
      setError({ message: 'Veuillez renseigner votre adresse email.' });
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email: email.trim().toLowerCase() });
      setSent(true);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="adidas-auth-page">
      <header className="adidas-auth-header">
        <Link to="/" className="adidas-auth-logo" title="Accueil SecureTech"><span>SECURETECH</span></Link>
      </header>

      <main className="adidas-auth-main">
        <div className="adidas-auth-grid">
          <section className="adidas-form-section">
            <h1 className="adidas-form-title">MOT DE PASSE OUBLIÉ</h1>
            <p className="adidas-form-subtitle">
              Saisissez votre adresse email. Si un compte actif correspond, vous recevrez un lien pour choisir un nouveau mot de passe.
            </p>

            {error && (
              <div className="adidas-alert-error" role="alert">
                <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{error.message}</div>
              </div>
            )}

            {sent ? (
              <div className="adidas-alert-success" role="status">
                <CheckCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Demande enregistrée</div>
                  <div style={{ fontSize: '0.78rem', marginTop: '2px' }}>
                    Si un compte actif est associé à cette adresse, un email de réinitialisation vient d'être envoyé (valable 30 minutes).
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate>
                <div className="adidas-input-group">
                  <label className="adidas-label" htmlFor="forgot-email">ADRESSE EMAIL *</label>
                  <div className="adidas-input-row">
                    <input
                      id="forgot-email"
                      type="email"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); setError(null); }}
                      placeholder="exemple@email.com"
                      required
                      autoComplete="email"
                      className="adidas-input"
                    />
                  </div>
                </div>
                <button type="submit" disabled={loading} className="adidas-submit-btn">
                  <span>{loading ? 'Envoi en cours...' : 'Envoyer le lien'}</span>
                  <ArrowRight size={18} />
                </button>
              </form>
            )}

            <p style={{ marginTop: '24px' }}>
              <Link to="/login" style={{ color: '#000', fontWeight: 700, textDecoration: 'underline' }}>Retour à la connexion</Link>
            </p>
          </section>
        </div>
      </main>
    </div>
  );
};

export default ForgotPassword;
