import React, { useEffect, useState, useRef } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { ShieldCheck, CheckCircle, AlertCircle, Mail, ArrowRight } from 'lucide-react';
import api from '../../services/api';
import './auth.css';

/**
 * Page de Vérification d'Email — SecureTech Electronics
 * Valide le jeton envoyé par email (expéditeur : abdoachehrour@gmail.com).
 * Propose également le renvoi du lien en cas d'expiration.
 */
export const VerifyEmail = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();

  const [loading, setLoading] = useState(Boolean(token));
  const [verified, setVerified] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState(token ? null : 'Aucun jeton de vérification fourni.');
  
  // Verrou anti-double requête (essentiel pour React StrictMode et doubles clics)
  const hasRequested = useRef(false);

  // États pour le renvoi d'email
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
        // Si le lien a déjà été utilisé / compte déjà validé, afficher le statut positif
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
      setResendSuccess(true); // Toujours confirmer pour anti-énumération
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="educore-auth-page">
      {/* Background electronics showcase overlay & ambient glow */}
      <div className="educore-auth-bg-overlay" />
      <div className="educore-auth-glow-tl" />
      <div className="educore-auth-glow-br" />

      {/* Top Header */}
      <header className="educore-auth-header">
        <Link to="/" className="educore-auth-logo" title="Accueil SecureTech Electronics">
          <span>SECURETECH</span>
        </Link>
        <span className="educore-auth-slogan">Discover. Connect. Upgrade.</span>
      </header>

      {/* Main Split-Screen Content */}
      <main className="educore-auth-main">
        <div className="educore-auth-grid">
          {/* Left Column: Hero Information */}
          <section className="educore-hero-section">
            <h1 className="educore-hero-title">
              Activation du Compte
            </h1>
            <div className="educore-hero-text">
              <p className="educore-hero-paragraph">
                Pour garantir la sécurité de vos transactions et l'authenticité de votre profil, la vérification par email est obligatoire.
              </p>
              <p className="educore-hero-paragraph">
                Tous les liens d'activation sont expédiés depuis notre adresse officielle : <strong>abdoachehrour@gmail.com</strong>.
              </p>
              <p className="educore-hero-paragraph">
                Une fois votre email confirmé, profitez d'un accès immédiat à notre catalogue d'électronique et à vos commandes.
              </p>
            </div>
          </section>

          {/* Right Column: Status Card */}
          <section className="educore-form-section">
            <h2 className="educore-form-title">Vérification</h2>

            {/* État 1 : Chargement */}
            {loading && (
              <div style={{
                background: 'rgba(255, 255, 255, 0.95)',
                padding: '32px 24px',
                borderRadius: '12px',
                textAlign: 'center',
                boxShadow: '0 8px 30px rgba(0,0,0,0.15)',
                color: '#1e293b'
              }}>
                <div className="educore-spinner" style={{ margin: '0 auto 16px auto', width: '32px', height: '32px', borderColor: '#6366f1', borderTopColor: '#16184f' }} />
                <h3 style={{ margin: '0 0 8px 0', fontSize: '1.2rem', fontWeight: 600 }}>Validation en cours...</h3>
                <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem' }}>
                  Nous vérifions votre jeton de sécurité avec le serveur.
                </p>
              </div>
            )}

            {/* État 2 : Succès */}
            {!loading && verified && (
              <div style={{
                background: 'rgba(255, 255, 255, 0.98)',
                padding: '32px 26px',
                borderRadius: '12px',
                textAlign: 'center',
                boxShadow: '0 8px 30px rgba(0,0,0,0.15)',
                color: '#1e293b'
              }}>
                <div style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '50%',
                  background: '#dcfce7',
                  color: '#16a34a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 18px auto'
                }}>
                  <CheckCircle size={36} />
                </div>
                <h3 style={{ margin: '0 0 10px 0', fontSize: '1.35rem', fontWeight: 700, color: '#0f172a' }}>
                  Compte Vérifié
                </h3>
                <p style={{ margin: '0 0 24px 0', color: '#475569', fontSize: '0.95rem', lineHeight: '1.6' }}>
                  {successMessage || "Votre compte SecureTech Electronics est désormais actif. Vous pouvez vous connecter pour accéder à votre espace client."}
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="educore-submit-button"
                  style={{ textDecoration: 'none' }}
                >
                  <span>Accéder à la connexion</span>
                  <ArrowRight size={18} />
                </button>
              </div>
            )}

            {/* État 3 : Erreur ou Token absent */}
            {!loading && !verified && (
              <div style={{
                background: 'rgba(255, 255, 255, 0.98)',
                padding: '28px 24px',
                borderRadius: '12px',
                boxShadow: '0 8px 30px rgba(0,0,0,0.15)',
                color: '#1e293b'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px', color: '#dc2626' }}>
                  <AlertCircle size={28} />
                  <h3 style={{ margin: 0, fontSize: '1.18rem', fontWeight: 700, color: '#991b1b' }}>
                    Lien invalide ou expiré
                  </h3>
                </div>

                <p style={{ margin: '0 0 20px 0', color: '#475569', fontSize: '0.92rem', lineHeight: '1.5' }}>
                  {errorMessage || "Le jeton fourni ne correspond à aucune session valide ou a déjà été consommé."}
                </p>

                {resendSuccess ? (
                  <div style={{
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    color: '#166534',
                    padding: '12px 14px',
                    borderRadius: '8px',
                    fontSize: '0.88rem',
                    marginBottom: '16px'
                  }}>
                    Si un compte non vérifié est associé à cette adresse, un nouvel email de vérification a été transmis depuis <strong>abdoachehrour@gmail.com</strong>.
                  </div>
                ) : (
                  <form onSubmit={handleResend} style={{ marginTop: '16px' }}>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                      Renvoyer un nouveau lien de vérification :
                    </label>
                    <div className="educore-input-card compact" style={{ border: '1px solid #cbd5e1', marginBottom: '12px' }}>
                      <div className="educore-input-row">
                        <Mail size={16} color="#94a3b8" style={{ marginRight: '8px' }} />
                        <input
                          type="email"
                          value={resendEmail}
                          onChange={(e) => setResendEmail(e.target.value)}
                          placeholder="Votre adresse email"
                          required
                          className="educore-text-input"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={resending}
                      className="educore-submit-button"
                      style={{ height: '44px', fontSize: '0.95rem' }}
                    >
                      {resending ? 'Envoi en cours...' : 'Renvoyer le lien'}
                    </button>
                  </form>
                )}

                <div style={{ marginTop: '18px', textAlign: 'center', borderTop: '1px solid #f1f5f9', paddingTop: '14px' }}>
                  <Link to="/login" style={{ color: '#4f46e5', fontSize: '0.88rem', fontWeight: 600, textDecoration: 'none' }}>
                    &larr; Retour à la page de connexion
                  </Link>
                </div>
              </div>
            )}

            {/* Electronics Store Security Footnote */}
            <div className="educore-security-footnote">
              <ShieldCheck size={15} color="#ffffff" style={{ opacity: 0.9 }} />
              <span>100% Genuine Electronics • Secure Checkout • Buyer Protection</span>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};

export default VerifyEmail;
