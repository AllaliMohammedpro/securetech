import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle, CheckCircle, ArrowRight, Check } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import './auth.css';

/**
 * Page de Connexion — Style Officiel Adidas.
 * - Structure épurée à fort contraste noir et blanc.
 * - Typographie majuscule percutante (AdihausDIN / Helvetica / Inter).
 * - Section membre "Rejoignez le Club SecureTech" avec liste des privilèges.
 */
export const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState(null);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [verificationResent, setVerificationResent] = useState(false);

  const from = location.state?.from?.pathname || '/';

  const handleResendVerification = async () => {
    if (!email.trim()) {
      alert('Veuillez renseigner votre adresse email pour recevoir le lien.');
      return;
    }
    setResendingVerification(true);
    try {
      await api.post('/auth/resend-verification', { email: email.trim().toLowerCase() });
      setVerificationResent(true);
    } catch (e) {
      setVerificationResent(true);
    } finally {
      setResendingVerification(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError(null);
    setVerificationResent(false);

    if (!email.trim() || !password) {
      setServerError({ message: 'Veuillez renseigner votre email et votre mot de passe.' });
      return;
    }

    setLoading(true);
    try {
      await login({
        email: email.trim().toLowerCase(),
        password,
      });
      navigate(from, { replace: true });
    } catch (err) {
      setServerError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="adidas-auth-page">
      {/* 1. Ticker Promo Noir Supérieur */}
      <div className="adidas-auth-ticker">
        <span>LIVRAISON GRATUITE SUR TOUTES LES COMMANDES &bull; RETOURS SOUS 30 JOURS</span>
      </div>

      {/* 2. En-tête Monochrome */}
      <header className="adidas-auth-header">
        <Link to="/" className="adidas-auth-logo" title="Accueil SecureTech">
          <span>SECURETECH</span>
        </Link>
        <span className="adidas-auth-slogan">Électronique &bull; Performance &bull; Sécurité</span>
      </header>

      {/* 3. Contenu Principal en Écran Divisé (Formulaire + Avantages Club) */}
      <main className="adidas-auth-main">
        <div className="adidas-auth-grid">
          
          {/* Colonne Gauche : Formulaire de Connexion */}
          <section className="adidas-form-section">
            <h1 className="adidas-form-title">
              CONNECTEZ-VOUS
            </h1>
            <p className="adidas-form-subtitle">
              Saisissez votre adresse email et votre mot de passe pour accéder à votre espace SecureTech et suivre vos commandes.
            </p>

            {/* Alerte Erreur */}
            {serverError && (
              <div className="adidas-alert-error" role="alert">
                <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    {serverError.message}
                  </div>
                  {serverError.status === 429 && (
                    <div style={{ fontSize: '0.75rem', marginTop: '4px' }}>
                      Trop de tentatives. Veuillez patienter quelques instants avant de réessayer.
                    </div>
                  )}
                  {serverError.message?.toLowerCase().includes('vérifi') && (
                    <div style={{ marginTop: '8px' }}>
                      <button
                        type="button"
                        onClick={handleResendVerification}
                        disabled={resendingVerification}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#000000',
                          fontWeight: 700,
                          fontSize: '0.8rem',
                          cursor: 'pointer',
                          textDecoration: 'underline',
                          padding: 0
                        }}
                      >
                        {resendingVerification ? 'Envoi en cours...' : `Renvoyer l'email d'activation à ${email.trim().toLowerCase() || 'mon adresse'}`}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Notification de renvoi d'email réussi */}
            {verificationResent && (
              <div className="adidas-alert-success" role="status">
                <CheckCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Email d'activation expédié !
                  </div>
                  <div style={{ fontSize: '0.78rem', marginTop: '2px' }}>
                    Un email a été envoyé à <strong>{email.trim().toLowerCase()}</strong>. Vérifiez votre boîte de réception (et vos spams).
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              {/* Champ Email */}
              <div className="adidas-input-group">
                <label className="adidas-label" htmlFor="email">
                  ADRESSE EMAIL *
                </label>
                <div className="adidas-input-row">
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); setServerError(null); }}
                    placeholder="exemple@email.com"
                    required
                    autoComplete="email"
                    className="adidas-input"
                  />
                </div>
              </div>

              {/* Champ Mot de Passe */}
              <div className="adidas-input-group">
                <label className="adidas-label" htmlFor="password">
                  MOT DE PASSE *
                </label>
                <div className="adidas-input-row">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setServerError(null); }}
                    placeholder="••••••••••••"
                    required
                    maxLength={64}
                    autoComplete="current-password"
                    className="adidas-input"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    className="adidas-eye-btn"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* Se souvenir de moi */}
              <label className="adidas-checkbox-container">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="adidas-checkbox"
                />
                <span>Se souvenir de moi</span>
              </label>

              <p style={{ margin: '0 0 16px' }}>
                <Link to="/forgot-password" style={{ color: '#000', fontWeight: 700, fontSize: '0.85rem', textDecoration: 'underline' }}>
                  Mot de passe oublié ?
                </Link>
              </p>

              {/* Bouton de Soumission Adidas Noir Rectangulaire */}
              <button
                type="submit"
                disabled={loading}
                className="adidas-submit-btn"
              >
                <span>{loading ? 'Connexion en cours...' : 'Se connecter'}</span>
                <ArrowRight size={18} />
              </button>
            </form>
          </section>

          {/* Colonne Droite : Espace "Rejoignez le Club SecureTech" (Style adiClub) */}
          <section className="adidas-club-box">
            <h2 className="adidas-club-title">
              REJOIGNEZ LE CLUB SECURETECH. DÉCOUVREZ LE MEILLEUR DU HIGH-TECH.
            </h2>
            <p className="adidas-club-text">
              Créez votre compte gratuitement et accédez à des privilèges exclusifs réservés aux membres :
            </p>

            <ul className="adidas-club-checklist">
              <li className="adidas-club-item">
                <Check className="adidas-club-check" size={18} />
                <div><strong>Livraison standard gratuite</strong> sur tous les smartphones, ordinateurs et imprimantes.</div>
              </li>
              <li className="adidas-club-item">
                <Check className="adidas-club-check" size={18} />
                <div><strong>Accès anticipé</strong> aux lancements de nouveaux produits et aux ventes privées.</div>
              </li>
              <li className="adidas-club-item">
                <Check className="adidas-club-check" size={18} />
                <div><strong>Remises exclusives membres</strong> et offres flash hebdomadaires.</div>
              </li>
              <li className="adidas-club-item">
                <Check className="adidas-club-check" size={18} />
                <div><strong>Garantie constructeur officielle de 2 ans</strong> et assistance prioritaire 7j/7.</div>
              </li>
              <li className="adidas-club-item">
                <Check className="adidas-club-check" size={18} />
                <div><strong>Suivi temps réel</strong> de l'expédition et historique de commandes sécurisé.</div>
              </li>
            </ul>

            <Link to="/register" className="adidas-secondary-btn">
              <span>Créer un compte</span>
              <ArrowRight size={18} />
            </Link>
          </section>

        </div>
      </main>

      {/* 4. Pied de page Monochrome */}
      <footer className="adidas-auth-footer">
        &copy; 2026 SecureTech Electronics. Tous droits réservés. Conforme aux standards OWASP ASVS v4.0.
      </footer>
    </div>
  );
};

export default Login;
