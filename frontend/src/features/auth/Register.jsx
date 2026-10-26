import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, Eye, EyeOff, AlertCircle, CheckCircle, Check, X, Mail, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { checkPasswordPolicy, isValidEmail } from '../../utils/security';
import './auth.css';

/**
 * Page d'Inscription — SecureTech Electronics Store
 * Dégradé vibrant haute fidélité adapté au commerce d'électronique et gadgets haute performance :
 * - Robustesse OWASP ASVS v4.0 (12 à 64 car., min/maj, chiffre, spécial)
 * - Validation instantanée et jauge discrète
 * - Stockage token zéro fuite (In-Memory)
 */
export const Register = () => {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  const [termsAgreed, setTermsAgreed] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState(null);
  const [success, setSuccess] = useState(false);

  const passwordStatus = checkPasswordPolicy(formData.password);

  const calculateStrengthScore = (pwd) => {
    if (!pwd) return 0;
    let score = 0;
    if (pwd.length >= 12) score += 1;
    if (pwd.length <= 64 && pwd.length >= 12) score += 1;
    if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score += 1;
    if (/[0-9]/.test(pwd)) score += 1;
    if (/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pwd)) score += 1;
    return score;
  };

  const strengthScore = calculateStrengthScore(formData.password);

  const getStrengthMeta = (score) => {
    switch (score) {
      case 0:
      case 1:
        return { label: 'Très faible', color: '#f87171', percent: 20 };
      case 2:
        return { label: 'Faible', color: '#fbbf24', percent: 40 };
      case 3:
        return { label: 'Moyen', color: '#38bdf8', percent: 60 };
      case 4:
        return { label: 'Bon', color: '#818cf8', percent: 80 };
      case 5:
        return { label: 'Robuste (OWASP)', color: '#4ade80', percent: 100 };
      default:
        return { label: '', color: 'transparent', percent: 0 };
    }
  };

  const strengthMeta = getStrengthMeta(strengthScore);

  const handleChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
    setServerError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError(null);

    if (!formData.firstName.trim() || !formData.lastName.trim()) {
      setServerError({ message: 'Veuillez renseigner votre prénom et votre nom.' });
      return;
    }

    if (!isValidEmail(formData.email)) {
      setServerError({ message: 'Veuillez saisir une adresse email valide.' });
      return;
    }

    if (!passwordStatus.isValid) {
      setServerError({ message: 'Le mot de passe ne respecte pas les critères de sécurité exigés (OWASP 12+ car.).' });
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setServerError({ message: 'Les mots de passe saisis ne sont pas identiques.' });
      return;
    }

    if (!termsAgreed) {
      setServerError({ message: 'Veuillez accepter les conditions générales de vente et de confidentialité.' });
      return;
    }

    setLoading(true);
    try {
      await register({
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
      });
      setSuccess(true);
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
          {/* Left Column: Hero Information */}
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

          {/* Right Column: Register Card */}
          <section className="educore-form-section">
            <h2 className="educore-form-title">Sign Up</h2>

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
                </div>
              </div>
            )}

            {/* Écran d'invitation à la vérification d'email */}
            {success ? (
              <div style={{
                background: 'rgba(255, 255, 255, 0.98)',
                padding: '32px 24px',
                borderRadius: '12px',
                textAlign: 'center',
                boxShadow: '0 8px 30px rgba(0,0,0,0.15)',
                color: '#1e293b'
              }}>
                <div style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '50%',
                  background: '#dbeafe',
                  color: '#2563eb',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 18px auto'
                }}>
                  <Mail size={36} />
                </div>
                <h3 style={{ margin: '0 0 10px 0', fontSize: '1.35rem', fontWeight: 700, color: '#0f172a' }}>
                  Vérifiez votre boîte de réception !
                </h3>
                <p style={{ margin: '0 0 12px 0', color: '#475569', fontSize: '0.95rem', lineHeight: '1.6' }}>
                  Un lien d'activation sécurisé a été expédié à <strong>{formData.email}</strong> depuis notre adresse :<br />
                  <span style={{ color: '#4f46e5', fontWeight: 600 }}>abdoachehrour@gmail.com</span>
                </p>
                <p style={{ margin: '0 0 24px 0', color: '#64748b', fontSize: '0.85rem' }}>
                  Veuillez cliquer sur ce lien pour finaliser l'activation de votre compte client avant de vous connecter.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="educore-submit-button"
                >
                  <span>Aller à la page de connexion</span>
                  <ArrowRight size={18} />
                </button>
              </div>
            ) : (

            <form onSubmit={handleSubmit} noValidate>
              {/* First Name & Last Name (2 columns) */}
              <div className="educore-input-grid-2">
                <div className="educore-input-card compact">
                  <label className="educore-field-label" htmlFor="firstName">
                    First Name
                  </label>
                  <div className="educore-input-row">
                    <input
                      id="firstName"
                      type="text"
                      name="firstName"
                      value={formData.firstName}
                      onChange={handleChange}
                      placeholder="Alex"
                      required
                      autoComplete="given-name"
                      className="educore-text-input"
                    />
                  </div>
                </div>

                <div className="educore-input-card compact">
                  <label className="educore-field-label" htmlFor="lastName">
                    Last Name
                  </label>
                  <div className="educore-input-row">
                    <input
                      id="lastName"
                      type="text"
                      name="lastName"
                      value={formData.lastName}
                      onChange={handleChange}
                      placeholder="Tech"
                      required
                      autoComplete="family-name"
                      className="educore-text-input"
                    />
                  </div>
                </div>
              </div>

              {/* Email */}
              <div className="educore-input-card compact">
                <label className="educore-field-label" htmlFor="register-email">
                  Email
                </label>
                <div className="educore-input-row">
                  <input
                    id="register-email"
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="alex.tech@gmail.com"
                    required
                    autoComplete="email"
                    className="educore-text-input"
                  />
                </div>
              </div>

              {/* Password */}
              <div className="educore-input-card compact">
                <label className="educore-field-label" htmlFor="register-password">
                  Password
                </label>
                <div className="educore-input-row">
                  <input
                    id="register-password"
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="••••••••••••"
                    required
                    maxLength={64}
                    autoComplete="new-password"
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

              {/* Password strength bar */}
              {formData.password && (
                <div className="educore-strength-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.85)' }}>Robustesse du mot de passe :</span>
                    <span style={{ fontSize: '0.72rem', fontWeight: 600, color: strengthMeta.color }}>
                      {strengthMeta.label}
                    </span>
                  </div>
                  <div className="educore-strength-track">
                    <div
                      className="educore-strength-fill"
                      style={{
                        width: `${strengthMeta.percent}%`,
                        backgroundColor: strengthMeta.color,
                      }}
                    />
                  </div>
                  <div className="educore-strength-rules">
                    <span className={`educore-rule-item ${formData.password.length >= 12 ? 'valid' : ''}`}>
                      {formData.password.length >= 12 ? <Check size={11} /> : <X size={11} />} 12-64 car.
                    </span>
                    <span className={`educore-rule-item ${(/[A-Z]/.test(formData.password) && /[a-z]/.test(formData.password)) ? 'valid' : ''}`}>
                      {(/[A-Z]/.test(formData.password) && /[a-z]/.test(formData.password)) ? <Check size={11} /> : <X size={11} />} Maj & Min
                    </span>
                    <span className={`educore-rule-item ${/[0-9]/.test(formData.password) ? 'valid' : ''}`}>
                      {/[0-9]/.test(formData.password) ? <Check size={11} /> : <X size={11} />} Un chiffre
                    </span>
                    <span className={`educore-rule-item ${/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(formData.password) ? 'valid' : ''}`}>
                      {/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(formData.password) ? <Check size={11} /> : <X size={11} />} Symbole
                    </span>
                  </div>
                </div>
              )}

              {/* Confirm Password */}
              <div className="educore-input-card compact">
                <label className="educore-field-label" htmlFor="confirmPassword">
                  Confirm Password
                </label>
                <div className="educore-input-row">
                  <input
                    id="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    name="confirmPassword"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    placeholder="••••••••••••"
                    required
                    maxLength={64}
                    autoComplete="new-password"
                    className="educore-text-input"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    aria-label={showConfirmPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    className="educore-eye-toggle"
                  >
                    {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* Terms Checkbox */}
              <div style={{ marginTop: '10px', marginBottom: '18px' }}>
                <label className="educore-checkbox-container">
                  <input
                    type="checkbox"
                    checked={termsAgreed}
                    onChange={(e) => setTermsAgreed(e.target.checked)}
                    required
                    className="educore-custom-checkbox"
                  />
                  <span style={{ fontSize: '0.82rem' }}>
                    I agree to{' '}
                    <span
                      style={{ textDecoration: 'underline', cursor: 'pointer' }}
                      onClick={(e) => {
                        e.preventDefault();
                        alert('Conditions générales de vente SecureTech : Produits certifiés authentiques, politique de confidentialité conforme RGPD.');
                      }}
                    >
                      terms of service & privacy policy
                    </span>
                  </span>
                </label>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading || (formData.password && !passwordStatus.isValid) || !termsAgreed}
                className="educore-submit-button"
              >
                {loading ? (
                  <>
                    <div className="educore-spinner" />
                    <span>Creating account...</span>
                  </>
                ) : (
                  'Sign Up'
                )}
              </button>
            </form>
            )}

            {/* Switch to Login */}
            <div className="educore-switch-mode">
              <span>Already have an account?</span>
              <Link to="/login" className="educore-switch-anchor">
                Login
              </Link>
            </div>

            {/* Security Footnote */}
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

export default Register;
