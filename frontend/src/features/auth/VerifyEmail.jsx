import React, { useEffect, useState, useRef } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { ShieldCheck, CheckCircle, AlertCircle, ArrowRight, Check } from 'lucide-react';
import api from '../../services/api';
import './auth.css';

/**
 * Page de Vérification d'Email — Style Officiel Adidas.
 */
export const VerifyEmail = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();

  const [loading, setLoading] = useState(Boolean(token));
  const [verified, setVerified] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState(token ? null : 'Aucun jeton de vérification fourni.');
  
  const hasRequested = useRef(false);

  const [resendEmail, setResendEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }

    if (hasRequested.current) return;
    hasRequested.current = true;

    const verifyToken = async () => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const response = await api.get('/auth/verify-email', { params: { token } });
        setVerified(true);
        setSuccessMessage(
          response.data?.message ||
          'Votre adresse email a été confirmée avec succès ! Votre compte SecureTech Electronics est désormais actif.'
        );
      } catch (err) {
        const msg = err.message || '';
        if (msg.toLowerCase().includes('déjà été utilisé') || msg.toLowerCase().includes('déjà confirmé') || msg.toLowerCase().includes('déjà actif')) {
          setVerified(true);
          setSuccessMessage("Votre adresse email a déjà été confirmée ! Votre compte SecureTech Electronics est actif et prêt.");
        } else {
          setErrorMessage(msg || 'Le lien de confirmation est invalide ou a expiré.');
        }
      } finally {
        setLoading(false);
      }
    };

    verifyToken();
  }, [token]);

  const handleResend = async (e) => {
    e.preventDefault();
    if (!resendEmail.trim()) return;

    setResending(true);
    setResendSuccess(false);
    try {
      await api.post('/auth/resend-verification', { email: resendEmail.trim().toLowerCase() });
      setResendSuccess(true);
    } catch (err) {
      setResendSuccess(true);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="adidas-auth-page">
      {/* 1. Ticker Promo Noir */}
      <div className="adidas-auth-ticker">
        <span>LIVRAISON GRATUITE SUR TOUTES LES COMMANDES &bull; RETOURS SOUS 30 JOURS</span>
      </div>

      {/* 2. En-tête Monochrome */}
      <header className="adidas-auth-header">
        <Link to="/" className="adidas-auth-logo" title="Accueil SecureTech">
          <span>SECURETECH</span>
        </Link>
        <span className="adidas-auth-slogan">Activation & Sécurité</span>
      </header>

      {/* 3. Contenu Principal */}
      <main className="adidas-auth-main">
        <div className="adidas-auth-grid">
          
          <section className="adidas-form-section">
            <h1 className="adidas-form-title">
              ACTIVATION DU COMPTE
            </h1>
            <p className="adidas-form-subtitle">
              Pour des raisons de cybersécurité et de conformité aux normes bancaires, la vérification de votre adresse email est requise.
            </p>

            {loading && (
              <div style={{ padding: '40px 0', textAlign: 'center' }}>
                <div style={{
                  width: '32px',
                  height: '32px',
                  border: '3px solid #ebedee',
                  borderTopColor: '#000000',
                  borderRadius: '50%',
                  animation: 'spin 0.8s linear infinite',
                  margin: '0 auto 16px auto'
                }} />
                <p style={{ fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', fontSize: '0.85rem' }}>
                  Vérification du jeton en cours...
                </p>
                <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
              </div>
            )}

            {!loading && verified && (
              <div className="adidas-alert-success" style={{ flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <CheckCircle size={22} style={{ color: '#10b981' }} />
                  <div style={{ fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px' }}>
                    Compte validé avec succès
                  </div>
                </div>
                <p style={{ margin: 0, fontSize: '0.875rem', lineHeight: '1.5' }}>
                  {successMessage}
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="adidas-submit-btn"
                  style={{ marginTop: '8px' }}
                >
                  <span>Accéder à la connexion</span>
                  <ArrowRight size={18} />
                </button>
              </div>
            )}

            {!loading && !verified && (
              <div>
                <div className="adidas-alert-error">
                  <AlertCircle size={22} style={{ flexShrink: 0 }} />
                  <div>
                    <div style={{ fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      Lien invalide ou expiré
                    </div>
                    <div style={{ fontSize: '0.8rem', marginTop: '4px' }}>
                      {errorMessage || "Le jeton fourni ne correspond à aucune session valide ou a déjà été consommé."}
                    </div>
                  </div>
                </div>

                {resendSuccess ? (
                  <div className="adidas-alert-success">
                    <CheckCircle size={20} />
                    <span>Si un compte non vérifié existe avec cette adresse, un nouvel email vient d'être envoyé à <strong>cette adresse</strong>.</span>
                  </div>
                ) : (
                  <form onSubmit={handleResend} style={{ marginTop: '20px' }}>
                    <div className="adidas-input-group">
                      <label className="adidas-label" htmlFor="resendEmail">
                        Renvoyer un nouveau lien de vérification :
                      </label>
                      <input
                        id="resendEmail"
                        type="email"
                        value={resendEmail}
                        onChange={(e) => setResendEmail(e.target.value)}
                        placeholder="votre.email@gmail.com"
                        required
                        className="adidas-input"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={resending}
                      className="adidas-submit-btn"
                    >
                      <span>{resending ? 'Envoi...' : 'Renvoyer le lien'}</span>
                      <ArrowRight size={18} />
                    </button>
                  </form>
                )}

                <div style={{ marginTop: '24px' }}>
                  <Link to="/login" className="adidas-secondary-btn">
                    <span>Retour à la connexion</span>
                    <ArrowRight size={18} />
                  </Link>
                </div>
              </div>
            )}
          </section>

          <section className="adidas-club-box">
            <h2 className="adidas-club-title">
              PROTECTION & ENGAGEMENTS SECURETECH
            </h2>
            <p className="adidas-club-text">
              Plateforme e-commerce durcie conforme OWASP ASVS v4.0 :
            </p>

            <ul className="adidas-club-checklist">
              <li className="adidas-club-item">
                <Check className="adidas-club-check" size={18} />
                <div><strong>Envoi sécurisé</strong> : l'email de vérification est envoyé uniquement à l'adresse saisie lors de l'inscription.</div>
              </li>
              <li className="adidas-club-item">
                <Check className="adidas-club-check" size={18} />
                <div><strong>Zéro-Trust</strong> : authentification sans état avec cookies HttpOnly SameSite=Strict.</div>
              </li>
              <li className="adidas-club-item">
                <Check className="adidas-club-check" size={18} />
                <div><strong>Garantie 2 ans</strong> : couverture intégrale sur tous les smartphones, laptops et imprimantes.</div>
              </li>
            </ul>
          </section>

        </div>
      </main>

      <footer className="adidas-auth-footer">
        &copy; 2026 SecureTech Electronics. Tous droits réservés.
      </footer>
    </div>
  );
};

export default VerifyEmail;
