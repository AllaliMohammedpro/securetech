import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ShieldCheck, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import './auth.css';

/**
 * Page de Connexion — SecureTech Electronics Store
 * Dégradé vibrant haute fidélité adapté au commerce d'électronique et gadgets haute performance :
 * - In-Memory token storage (aucune fuite XSS)
 * - Anti-énumération & gestion HTTP 429
 * - Normalisation et assainissement des entrées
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
          {/* Left Column: Electronics Store Hero Presentation */}
          <section className="educore-hero-section">
            <h1 className="educore-hero-title">
              Welcome To SecureTech
            </h1>
            <div className="educore-hero-text">
              <p className="educore-hero-paragraph">
                Your Premier Destination For Cutting-Edge Electronics, Smart Devices & High-Performance Hardware.
              </p>
              <p className="educore-hero-paragraph">
                Explore Flagship Tech, Upgrade Your Digital Setup, And Track Your Orders In Real Time.
              </p>
              <p className="educore-hero-paragraph">
                Certified Authentic Products. Express Delivery. Power Up With Every Click.
              </p>
            </div>
          </section>

          {/* Right Column: Login Card */}
          <section className="educore-form-section">
            <h2 className="educore-form-title">Login</h2>

            {/* Error Feedback */}
            {serverError && (
              <div className="educore-alert-error" role="alert">
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontWeight: 600 }}>{serverError.message}</div>
                  {serverError.correlationId && (
                    <div style={{ fontSize: '0.72rem', fontFamily: 'monospace', marginTop: '2px', opacity: 0.85 }}>
                      ID Corrélation : {serverError.correlationId}
                    </div>
                  )}
                  {serverError.status === 429 && (
                    <div style={{ fontSize: '0.72rem', marginTop: '4px' }}>
                      ⏳ Trop de tentatives. Veuillez patienter avant de réessayer.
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
                          color: '#4f46e5',
                          fontWeight: 600,
                          fontSize: '0.82rem',
                          cursor: 'pointer',
                          textDecoration: 'underline',
                          padding: 0
                        }}
                      >
                        {resendingVerification ? 'Envoi en cours...' : "Renvoyer l'email d'activation (abdoachehrour@gmail.com)"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Notification de renvoi d'email réussi */}
            {verificationResent && (
              <div className="educore-alert-success" role="status">
                <ShieldCheck size={18} style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ fontWeight: 600 }}>Email d'activation expédié !</div>
                  <div style={{ fontSize: '0.75rem' }}>
                    Vérifiez votre boîte de réception (expédié depuis abdoachehrour@gmail.com).
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              {/* Email Input Box */}
              <div className="educore-input-card">
                <label className="educore-field-label" htmlFor="email">
                  Email
                </label>
                <div className="educore-input-row">
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); setServerError(null); }}
                    placeholder="alex.tech@gmail.com"
                    required
                    autoComplete="email"
                    className="educore-text-input"
                  />
                </div>
              </div>

              {/* Password Input Box */}
              <div className="educore-input-card">
                <label className="educore-field-label" htmlFor="password">
                  Password
                </label>
                <div className="educore-input-row">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setServerError(null); }}
                    placeholder="••••••••"
                    required
                    maxLength={64}
                    autoComplete="current-password"
                    className="educore-text-input"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    className="educore-eye-toggle"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* Remember Me */}
              <div className="educore-options-bar">
                <label className="educore-checkbox-container">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="educore-custom-checkbox"
                  />
                  <span>Remember Me</span>
                </label>
              </div>

              {/* Navy Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="educore-submit-button"
              >
                {loading ? (
                  <>
                    <div className="educore-spinner" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  'Login'
                )}
              </button>
            </form>

            {/* Switch to Signup */}
            <div className="educore-switch-mode">
              <span>Don't have an account?</span>
              <Link to="/register" className="educore-switch-anchor">
                Sign Up
              </Link>
            </div>

            {/* Electronics Store Security & Protection Footnote */}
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

export default Login;
